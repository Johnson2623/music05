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
 import sys
 p.locator('#batchInput').set_input_files(sys.argv[1:])
 p.evaluate('batchStart.click()')
 p.wait_for_function('!batchStart.disabled && !batchExport.disabled',timeout=150000)
 print(p.inner_text('#batchStatus'))
 assert p.locator('#batchReport > *').count()==len(sys.argv)-1
 with p.expect_download() as d:p.evaluate('batchExport.click()')
 d.value.save_as('/tmp/compare-v4.json')
 print('PASS')
