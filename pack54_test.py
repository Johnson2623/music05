"""Offline end-to-end checks for Suno instruction exports and preset persistence."""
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
    p.add_init_script("Object.defineProperty(navigator, 'clipboard',{value:{writeText:async t=>{window.copied=t}}})")
    p.goto(f'http://127.0.0.1:{server.server_port}/')
    def load():
        p.wait_for_function('!document.body.inert')
        p.evaluate("demoStyleSelect.value='0';loadDemoBtn.click()")
        assert not errors, errors
    def click(id):
        p.evaluate('(id)=>document.getElementById(id).click()',id)
    def put(id, value):
        p.evaluate('''([id,v])=>{
            const e=document.getElementById(id)
            if(e.type==='checkbox'){if(e.checked!==v)e.click()}
            else {e.value=v;e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}))}
        }''',[id,value])
    def mode(m):
        p.evaluate('m=>document.querySelector("[data-lyric-mode="+m+"]").click()',m)
    def preview():
        assert not errors, errors
        return p.input_value('#sunoPackPreviewArea')
    def parse():
        return json.loads(preview().split('```json\n')[-1].split('\n```')[0])
    load()
    mode('user_locked')
    downloads=[]
    p.on('download',lambda d: downloads.append(d))
    for btn in ['downloadSunoPackBtn','sunoPackTopCopyBtn','copySunoPackBtn','toggleSunoPackPreviewBtn']:
        click(btn)
    assert not preview() and not downloads and not p.evaluate("window.copied")
    put('userLyricsInput','[Verse]\n創作測試')
    for variant in ['user_locked','user_polish','ai_write']:
        mode(variant)
        for adapt in ['spirit','faithful','crossover']:
            put('sunoPackAdaptSelect',adapt)
            put('sunoPackCompactChk',True)
            compact=parse()
            put('sunoPackCompactChk',False)
            assert parse()==compact
            assert '完全沿用' not in preview()
    put('sunoPackLangSelect','instrumental')
    assert 'Instrumental' in preview() and 'Vocal Gender' not in preview() and 'lyric_blueprint' not in parse()
    mode('user_polish')
    assert p.input_value('#sunoPackLangSelect')=='auto'
    put('sunoPackPovSelect','duet')
    put('sunoPackClicheInput','unique_marker_54')
    assert '對唱' in preview() and 'unique_marker_54' in preview()
    mode('user_locked')
    assert 'unique_marker_54' not in preview()
    presets=p.evaluate('Array.from(sunoSkeletonSelect.options).map(o=>o.value).filter(Boolean)')
    assert len(presets)==16
    seen=set()
    for key in presets:
        put('sunoSkeletonSelect',key)
        assert p.input_value('#packSkeleton54')==key
        assert p.input_value('#userLyricsInput')=='[Verse]\n創作測試'
        seen.add(preview())
    assert len(seen)==16
    put('packSkeleton54','edm_drop')
    assert '[Drop]' in preview()
    with p.expect_download() as dl:
        click('downloadSunoPackBtn')
    assert dl.value.path().read_text()==preview()
    click('sunoPackTopCopyBtn')
    assert p.evaluate('window.copied')==preview()
    put('w53title','Unique title 54')
    click('capture54')
    assert 'Unique title 54' in preview()
    put('w53title','Later change')
    assert 'Unique title 54' in preview() and 'Later change' not in preview()
    click('release54')
    assert 'Unique title 54' not in preview()
    put('sunoPackProgressionInput','dynamic_sentence')
    put('sunoPackIncludeProgChk',True)
    assert 'dynamic_sentence' in preview()
    click('resetSunoRoundFieldsBtn')
    assert 'dynamic_sentence' not in preview()
    click('undoPack54')
    assert 'dynamic_sentence' in preview()
    p.reload()
    load()
    assert p.input_value('#sunoSkeletonSelect')=='edm_drop'
    put('packSkeleton54','')
    assert '[Drop]' not in preview()
    assert not errors, errors
    b.close()
    print('PASS 16 presets, compact JSON, mode rules, snapshot, export, persistence')
server.shutdown()
