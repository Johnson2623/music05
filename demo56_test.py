"""Offline checks for the independent analysis → AI prompts → Suno walkthrough."""
import json
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
APP = 'http://127.0.0.1/index.html'
PRIVATE = ['workspace-only-lyrics-56', 'private-analysis-notes-56',
           'not-a-real-api-key-56', 'unsaved-title-56']


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    page = browser.new_page(offline=True, service_workers='block', reduced_motion='reduce')
    page.set_default_timeout(5000)
    errors, external = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda dialog: dialog.accept())
    page.add_init_script("""Object.defineProperty(navigator, 'clipboard', {
        value:{writeText: async s=>{window.copied=s}}
    })""")

    def intercept(route):
        if route.request.url == APP:
            return route.fulfill(path=ROOT / 'index.html', content_type='text/html; charset=utf-8')
        if not route.request.url.startswith(('blob:', 'data:')):
            external.append(route.request.url.split('?')[0])
        return route.abort()

    page.route('**/*', intercept)
    page.goto(APP)
    page.wait_for_function('!document.body.inert')

    def project():
        with page.expect_download() as download:
            page.evaluate('saveProject.click()')
        return json.loads(download.value.path().read_text())

    def stage(num):
        page.locator(f'[data-step56="{num}"]:visible').first.click()
        assert page.is_visible(f'[data-panel56="{num}"]')
        assert page.locator('[data-panel56]:visible').count() == 1

    def choose_platform(name):
        page.locator(f'[data-platform56="{name}"]:visible').first.click()

    def checked_prompt(name, copy=False):
        choose_platform(name)
        text = page.input_value('#prompt56')
        assert page.locator('#prompt56').evaluate('el=>el.readOnly')
        assert 'suno_reference' in text and name in text.lower()
        for item in PRIVATE + ['api_tier_context', 'quota_budget_note_zh', 'totalTokenCount']:
            assert item not in text, item
        refs = [json.loads(s.split('\n```', 1)[0]) for s in text.split('```json\n')[1:]]
        ref = next(r for r in refs if isinstance(r, dict) and 'sections' in r and 'track' in r)
        if copy:
            page.evaluate('window.copied=null')
            page.click('#copyAI56')
            assert page.evaluate('window.copied') == text
        return text, ref

    def open_panel():
        page.click('#open56')
        assert page.is_visible('#body56')

    def close_panel():
        page.click('#open56')
        assert not page.is_visible('#body56')

    def reply_test():
        stage(3)
        fields = ['#title56', '#style56', '#exclude56', '#lyrics56']
        for field in fields:
            assert page.locator(field).evaluate('el=>el.readOnly')
        before = [page.input_value(f) for f in fields]
        assert before[1] and '[' in before[3]
        reply = ['Demo', 'B here', 'X', '[Intro]']
        raw = dict(zip(['title_en', 'track_b_styles', 'exclude_styles', 'lyrics_with_tags'], reply))
        page.locator('#reply56').evaluate("""el=>{
            for(let e=el.parentElement;e;e=e.parentElement)if(e.tagName==='DETAILS')e.open=true
        }""")
        page.fill('#reply56', json.dumps(raw))
        page.click('#useReply56')
        assert [page.input_value(f) for f in fields] == reply
        stage(2)
        choose_platform('chatgpt')
        stage(3)
        assert page.input_value('#style56') != reply[1]
        stage(2)
        choose_platform('gemini')
        stage(3)
        assert page.input_value('#style56') == reply[1]
        page.locator('#reset56').evaluate('b=>b.click()')
        assert [page.input_value(f) for f in fields] == before

    import sys
    def audio(ext):
        return next((ROOT.parent/'attachments').glob('*/*.'+ext))
    f1,f2=sys.argv[1:3] if len(sys.argv)>=3 else (audio('m4a'),audio('mp4'))
    def load(slot,file):
        page.set_input_files('[data-slot56='+slot+'] input',file)
        page.wait_for_selector('#audio56 [data-stop]',state='hidden',timeout=90000)
        print(page.inner_text('#audio56 [role=status]'),errors)
    assert not page.is_visible('#body56')
    page.evaluate("""values=>{
        demoStyleSelect.value='2'
        loadDemoBtn.click()
        ;[userLyricsInput,userNotesInput,apiKeyInput,w53title].forEach((el,i)=>{
           el.value=values[i]
           el.dispatchEvent(new Event('input',{bubbles:true}))
        })
    }""", PRIVATE)
    current=project()
    open_panel()
    assert not page.is_visible('#flow56') and not page.is_visible('#workspace56')
    assert page.is_disabled('[data-slot56=b] [data-pick]')
    assert not page.input_value('#prompt56')
    load('a',f1)
    assert page.is_visible('#flow56')
    print(page.inner_text('#track56'))
    with page.expect_download() as download:
        page.click('#down56')
    data=json.loads(download.value.path().read_text())
    assert 'demo_meta' not in data
    assert data['sections'] and all(s['source']=='DSP' for s in data['sections'])
    stage(2)
    text,ref=checked_prompt('chatgpt',True)
    other,second=checked_prompt('gemini',True)
    assert '舊版報告' not in text
    assert text!=other and ref==second==data['suno_reference']
    assert Path(f1).name not in text and data['audio_source']['filename']==Path(f1).name
    reply_test()
    stage(4)
    assert page.is_visible('[data-wait]') and not page.is_visible('#bench56 table')
    load('b',f1)
    assert '完全相同' in page.inner_text('#audio56')
    assert not page.is_visible('#bench56 table')
    # Distinct user files as controls for data flow and local A/B switching only.
    load('b',f2)
    assert page.is_visible('#bench56 table')
    assert page.locator('.energy58 button').count()==64
    print(page.inner_text('#bench56 table'))
    page.click('.energy58 button:nth-child(18)')
    times=page.eval_on_selector_all('#audio56 audio','aa=>aa.map(a=>a.currentTime/a.duration)')
    assert all(abs(t-.5)<.01 for t in times),times
    page.click('[data-switch]')
    page.wait_for_function("!document.querySelector('[data-slot56=b] audio').paused")
    page.click('[data-switch]')
    page.wait_for_function("!document.querySelector('[data-slot56=a] audio').paused")
    assert page.eval_on_selector('[data-slot56=b] audio','a=>a.paused')
    page.click('[data-pause]')
    page.check('[data-lock]')
    page.eval_on_selector('[data-slot56=b] audio','a=>a.currentTime=5')
    page.click('[data-play=b]')
    page.wait_for_function("!document.querySelector('[data-slot56=b] audio').paused")
    assert page.eval_on_selector('[data-slot56=b] audio','a=>a.currentTime<8')
    page.click('[data-pause]')
    page.locator('.db56-checks select').first.select_option(label='有差異')
    with page.expect_download() as download:
        page.click('[data-export]')
    ab=json.loads(download.value.path().read_text())
    assert ab['A']['filename']==Path(f1).name and ab['B']['filename']==Path(f2).name
    assert ab['rows'][0][1]==ref['track']['estimated_bpm']
    assert '有差異' in ab['listening'].values()
    assert not any(x in json.dumps(ab) for x in PRIVATE)
    for width in [320,390,1280]:
        page.set_viewport_size({'width':width,'height':860})
        for step in range(1,5):
            stage(step)
            assert page.evaluate("""document.documentElement.scrollWidth<=innerWidth+1 &&
                 body56.scrollWidth<=body56.clientWidth+2"""),(width,step)
    page.locator('#demo56').screenshot(path='/tmp/ab58.png')
    page.click('[data-slot56=a] [data-remove]')
    assert not page.is_visible('#flow56') and not page.input_value('#prompt56')
    assert not page.locator('#audio56 audio[src]').count()
    assert not page.locator('#bench56 tr td').count()
    assert page.locator('.db56-checks select').first.input_value()=='未核對'
    load('a',dict(name='invalid.mp3',mimeType='audio/mpeg',buffer=b'invalid'))
    assert not page.is_visible('#flow56')
    close_panel()
    assert current==project()
    page.set_input_files('#audioFileInput',f2)
    page.wait_for_function("!workspace56.hidden",timeout=90000)
    open_panel()
    assert page.is_visible('#flow56')
    assert Path(f2).name in page.inner_text('#track56')
    assert not errors, errors
    assert not external, external
    print('PASS local original and independent B, both prompts, playback, 3 widths, export, reset, workspace, no network')
    browser.close()
