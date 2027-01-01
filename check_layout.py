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
 for w in [1280,390]:
  p.set_viewport_size({'width':w,'height':850})
  p.click('.tier-option:last-child')
  p.wait_for_timeout(500)
  print(p.inner_text('#engineTag'),p.evaluate('[quickTabs,stepCard1,studioHead].map(e=>e.offsetTop)'),p.evaluate('document.documentElement.scrollWidth'))
  p.click('#simpleView')
  assert p.is_visible('#tierDialog') and p.is_visible('#stepCard1')
  p.fill('#mirror-apiKeyInput','test')
  assert p.input_value('#apiKeyInput')=='test'
  p.click('#mirror-clearKeyBtn')
  assert not p.input_value('#apiKeyInput')
  p.click('#tierDialog [data-tier=free_key]')
  p.click('#tierDialog > button')
  assert p.is_checked('#stepCard1 [value=free_key]')
  assert p.evaluate('quickTabs.nextElementSibling===stepCard1 && stepCard1.nextElementSibling===stepCard2')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print('PASS')
