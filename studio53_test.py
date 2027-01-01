from playwright.sync_api import sync_playwright
import wave,pathlib,json,threading,http.server,functools,tempfile,os,shutil
root=pathlib.Path(__file__).resolve().parent
tmp=tempfile.TemporaryDirectory()
os.chdir(tmp.name)
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with wave.open('silent.wav','wb') as w:
 w.setparams((1,2,16000,0,'NONE',''));w.writeframes(bytes(640000))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
 p=b.new_page();p.route('https://**/*',lambda r:r.abort());p.on('pageerror',lambda e:print('err',e))
 p.goto(f'http://127.0.0.1:{server.server_port}/')
 p.wait_for_function("!document.body.inert")
 p.set_default_timeout(4500)
 p.on('dialog',lambda d:d.accept())
 p.evaluate('loadDemoBtn.click()')
 p.click('[data-view=suno]')
 p.wait_for_selector('#w53style')
 assert 'api_tier_context' not in p.input_value('#sunoPackPreviewArea')
 p.fill('#w53style','piano, Piano, slow, fast')
 p.fill('#w53exclude','piano, drums')
 assert '重疊' in p.inner_text('#w53health')
 p.click('#w53trim');p.click('#w53clean')
 assert p.input_value('#w53exclude')=='drums'
 p.fill('#w53tempo','72');p.fill('#w53meter','6/8')
 p.evaluate("""()=>{userLyricsInput.value='[Verse]\\n測試一\\n[Chorus]\\n測試二';userLyricsInput.dispatchEvent(new Event('input'))}""")
 p.click('#w53original')
 assert '逐字一致' in p.text_content('#w53plan') and '126' in p.text_content('#w53plan')
 assert not p.is_disabled('#w53two')
 p.fill('#w53words','修改')
 assert '有差異' in p.text_content('#w53plan')
 p.fill('#w53title','Test 53')
 p.select_option('#w53slot',index=1);p.click('#w53save')
 p.click('#w53source');p.click('#w53draft')
 assert p.input_value('#w53title')=='Test 53' and p.input_value('#w53words')=='修改'
 p.set_viewport_size({'width':390,'height':830})
 assert p.evaluate('work53.scrollWidth<=work53.clientWidth+2')
 print('PASS')
