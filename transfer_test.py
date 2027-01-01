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
 p.set_default_timeout(10000)
 assert not p.locator('#tab-music,[data-view=music],[data-tab=music]').count()
 p.evaluate('loadDemoBtn.click()')
 p.click('[data-view=deevid]')
 p.click('#transfer5')
 p.click('#cancel5')
 p.click('#transfer5')
 p.select_option('#dest5',index=1)
 assert p.locator('#options5 input').count()==12
 for k in ['genre','mood','instruments','tempo','key','form','playing','drums','bass','singing','mix','prosody']:
  p.check('#options5 input[value='+k+']')
 p.click('#apply5')
 assert p.input_value('[data-f=genre]') in p.input_value('#style5')
 assert 'Intro' in p.input_value('[data-f=form]')
 assert p.locator('#arrange5 .inst-card').count()>0
 p.click('#lyricPanel5 summary')
 assert p.locator('#lyricSource5 tbody tr').count()>0
 for k in ['playing','drums','bass','singing','mix','prosody']:
  value=p.input_value('[data-f='+k+']')
  assert value and value in p.input_value('#brief5'),k
 p.select_option('[data-f=voice]',label='Instrumental')
 assert p.input_value('[data-f=prosody]') not in p.input_value('#brief5')
 assert p.input_value('[data-f=singing]') not in p.input_value('#style5')
 p.click('[data-slot="0"]')
 assert p.input_value('[data-f=genre]')==''
 p.set_viewport_size({'width':390,'height':844})
 p.click('[data-view=deevid]')
 p.click('#transfer5')
 p.check('#options5 input[value=mood]')
 p.click('#apply5')
 assert p.input_value('[data-f=mood]') and p.input_value('[data-f=tempo]')=='82'
 assert p.evaluate('document.documentElement.scrollWidth<=390')
 print('PASS')
