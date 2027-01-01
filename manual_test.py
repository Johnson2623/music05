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
 p.set_default_timeout(3000)
 for width in [1280,390]:
  p.set_viewport_size({'width':width,'height':830})
  p.click('#create5')
  p.click('#guide5')
  assert p.locator('[data-manual-sec=creator]').is_visible()
  assert p.evaluate('manualBody.scrollWidth<=manualBody.clientWidth+1')
  p.evaluate('navigator.clipboard.writeText=async text=>window.copied=text')
  p.click('#copyManualBtn')
  assert p.evaluate('copied.includes("30 秒") && copied.includes("一、聲譜")')
  p.click('[data-manual-tab=all]')
  assert p.locator('#manualBody section:visible').count()==7
  p.click('#closeManualBtn')
 p.goto(f'http://127.0.0.1:{server.server_port}/manual.html')
 assert p.locator('nav a').count()==7
 p.click('a[href="#creator"]')
 assert p.evaluate('location.hash==="#creator" && document.documentElement.scrollWidth<=390')
 print('PASS')
