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

    def inspect_case(case, bpm):
        page.select_option('#song56', case)
        stage(1)
        bars = page.locator('#bars56 button')
        tags = []
        for bar in bars.all():
            bar.evaluate('b=>b.click()')
            tags.append(page.locator('#tag56').evaluate("el=>el.value||el.textContent"))
        assert len(tags) > 1 and len(set(tags)) > 1, (case, tags)
        stage(2)
        text, ref = checked_prompt('chatgpt', case in ['worship', 'current'])
        other, second = checked_prompt('gemini', case in ['worship', 'current'])
        assert text != other and ref == second
        assert ref['track']['estimated_bpm'] == bpm, (case, ref['track'])
        assert len(ref['sections']) == len(tags)
        for row, tag in zip(ref['sections'], tags):
            assert row['label'] in tag, (case, row['label'], tag)
        if case == 'worship':
            assert len(tags) == 10 and len(ref['instruments']) == 6
            assert ref['sections'][0]['start_sec'] == 0
            assert ref['sections'][-1]['end_sec'] == 240
            for row, tag in zip(ref['sections'], tags):
                assert row['timbre_en'] in tag, tag
        return ref

    def reply_test():
        stage(3)
        fields = ['#title56', '#style56', '#exclude56', '#lyrics56']
        for field in fields:
            assert page.locator(field).evaluate('el=>el.readOnly')
        before = [page.input_value(f) for f in fields]
        assert before[1] and '[Intro' in before[3]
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

    assert not page.is_visible('#body56')
    empty = project()
    open_panel()
    assert page.input_value('#song56') == 'worship'
    assert page.locator('#song56 option[value=current]:enabled').count() == 0
    inspect_case('worship', 80)
    reply_test()
    for width in [320, 390, 1280]:
        page.set_viewport_size({'width': width, 'height': 860})
        for step in range(1, 5):
            stage(step)
            assert page.evaluate("""document.documentElement.scrollWidth<=innerWidth+1 &&
                 body56.scrollWidth<=body56.clientWidth+2"""), (width, step)
    for idx, bpm in enumerate([72, 68, 104, 124, 84, 132, 78, 92, 164, 80]):
        inspect_case(str(idx), bpm)
    close_panel()
    assert empty == project()
    print('PASS offline walkthrough, 11 cases, full section tags, platform prompts, paste/reset, 3 widths')

    page.evaluate("""values=>{
        demoStyleSelect.value='2'
        loadDemoBtn.click()
        ;[userLyricsInput,userNotesInput,apiKeyInput,w53title].forEach((el,i)=>{
           el.value=values[i]
           el.dispatchEvent(new Event('input',{bubbles:true}))
        })
    }""", PRIVATE)
    current = project()
    assert current['workspace']['title'] == PRIVATE[3] and current['lyrics'] == PRIVATE[0]
    open_panel()
    assert page.locator('#song56 option[value=current]:enabled').count() == 1
    ref = inspect_case('current', 104)
    assert ref['track']['genre_primary'] == current['report']['track_overview']['genre_primary']
    inspect_case('worship', 80)
    close_panel()
    assert current == project()
    assert page.input_value('#apiKeyInput') == PRIVATE[2]
    assert not errors, errors
    assert not external, external
    print('PASS private workspace unchanged, current report opt-in, clipboard, no network')
    browser.close()
