"""Offline Suno workspace integration, data consistency, recovery and responsive layout."""
import functools, http.server, json, pathlib, shutil, threading
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0),
    functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    p = b.new_page()
    errors = []
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    p.route('https://**/*',lambda r:r.abort())
    p.set_default_timeout(5000)
    p.goto(f'http://127.0.0.1:{server.server_port}/')
    p.wait_for_function("!document.body.inert")
    ev=p.evaluate
    def tab(name):
        p.click('[data-sub54='+name+']')
        assert p.is_visible('[data-pane54='+name+']')
        assert p.locator('[data-pane54]:visible').count()==1
    def backup():
        with p.expect_download() as d:
            ev("saveProject.click()")
        return json.loads(d.value.path().read_text())
    def restore(obj):
        p.locator('#projectFile').set_input_files(dict(name='p.json',mimeType='application/json',buffer=json.dumps(obj).encode()))
        p.wait_for_function("!projectFile.files.length")
        p.wait_for_timeout(200)
    if __import__('os').environ.get('STUDIO_EXTENDED_TEST'):
        initial=backup()
        assert initial['report'] is None
        for idx in range(1,ev('demoStyleSelect.options.length')):
            ev('i=>{demoStyleSelect.selectedIndex=i;loadDemoBtn.click()}',idx)
            sample=backup()
            assert sample['report']['demo_meta']['index']==idx-1
            restore(initial)
            assert backup()==initial
            restore(sample)
            assert backup()==sample,idx
        print('PASS bundled demo project round trips')
    ev('loadDemoBtn.click()')
    p.click('[data-view=suno]')
    for width in [1366,390,320]:
        p.set_viewport_size(dict(width=width,height=900))
        for sub in ['quick','style','lyrics','ai','materials','bench']:
            tab(sub)
            if sub=='lyrics':
                p.click('[data-lyric-mode=user_locked]')
            elif sub=='materials':
                ev("notebookDetails.open=true")
            elif sub=='bench':
                assert p.is_visible('#benchLabWrap')
            if ev('document.documentElement.scrollWidth>innerWidth||work53.scrollWidth>work53.clientWidth+2'):
                print('Overflow',width,sub,ev("""[...work53.querySelectorAll('*')].filter(a=>a.getBoundingClientRect().right>work53.getBoundingClientRect().right+1).map(a=>[a.tagName,a.id,a.className,a.clientWidth]).slice(0,7)"""))
                errors.append(sub+str(width))
        assert ev("!!document.querySelector('#refs54 #sourceFields54')")
    p.set_viewport_size(dict(width=1366,height=900))
    tab('lyrics')
    words='FIRST_DRAFT_54\n第二行'
    p.fill('#userLyricsInput',words)
    p.click('#keepOrig54')
    ev('userLyricsInput.setSelectionRange(1,8)')
    p.locator('[data-insert-tag]').first.click()
    assert words in p.input_value('#userLyricsInput')
    p.click('#undoOrig54')
    assert words==p.input_value('#userLyricsInput')
    p.click('#clearUserLyricsBtn')
    assert not p.input_value('#userLyricsInput') and 'FIRST_DRAFT_54' not in p.input_value('#sunoPackPreviewArea')
    p.click('#undoOrig54')
    assert words==p.input_value('#userLyricsInput')
    p.fill('#userLyricsInput',words+'\n第三行')
    p.select_option('#sunoSkeletonSelect',index=3)
    p.click('#w53pull')
    p.fill('#w53duration','4:12')
    p.select_option('#w53per','4')
    tab('style')
    p.fill('#w53voice','Warm custom voice')
    p.check('#lock54voice')
    p.fill('#w53style','bassoon, jazz')
    p.fill('#w53exclude','bass')
    assert '重疊' not in p.inner_text('#w53health')
    for i in range(3):
        p.select_option('#w53slot',index=i)
        p.fill('#w53title','V54-'+str(i))
        p.click('#w53save')
    p.fill('#w53title','WIP')
    ev("nbContentInput.value='Small note';nbAddBtn.click();apiKeyInput.value='do-not-include-test-key';apiKeyInput.dispatchEvent(new Event('input'))")
    project=backup()
    assert project['studioVersion']==2 and len(project['cards'])==1 and 'do-not-include-test-key' not in json.dumps(project)
    assert project['original']['origin']==words and project['lyrics'].endswith('第三行')
    assert [d['title53'] for d in project['versions']['items']]==['V54-0','V54-1','V54-2']
    assert project['workspace']['title']=='WIP' and project['workspace']['pins']==['voice']
    p.fill('#w53title','New')
    p.click('#w53save')
    restore(project|{'versions':{'items':[]}})
    assert p.input_value('#w53title')=='New'
    restore(project)
    again=backup()
    print('Differing fields:',[k for k in project if project[k]!=again[k]])
    assert again==project
    p.click('[data-view=suno]')
    tab('quick')
    p.click('#w53draft')
    assert p.input_value('#w53title')=='V54-2' and p.input_value('#w53voice')=='Warm custom voice'
    assert p.input_value('#w53duration')=='4:12'
    p.fill('#w53title','Live54')
    ev('loadDemoBtn.click()')
    p.click('[data-view=suno]')
    tab('quick')
    p.click('#w53recover')
    assert p.input_value('#w53title')=='Live54'
    p.reload()
    p.wait_for_function("!document.body.inert")
    p.click('[data-view=suno]')
    p.click('#w53recover')
    assert p.input_value('#w53title')=='Live54'
    ev("()=>{Storage.prototype.setItem=()=>{throw new Error('quota')}}")
    p.fill('#w53title','NoSpace')
    p.click('#w53save')
    assert '失敗' in p.inner_text('#protect54') and backup()['workspace']['title']=='NoSpace'
    p.reload()
    p.wait_for_function("!document.body.inert")
    restore(dict(studioVersion=1,report=None,lyrics='Legacy',title='Older',notes='Sample'))
    assert p.input_value('#userLyricsInput')=='Legacy'
    assert not errors,errors
    print('PASS 6 tabs, mobile, original/undo, A/B/C, project v1/v2, corrupt backup, recovery, quota failure')
