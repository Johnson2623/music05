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
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 files=sys.argv[1:]
 p.click('#proMode')
 for i,name in enumerate(files):
  p.locator('#audioFileInput').set_input_files(name)
  p.wait_for_function("!downloadJsonBtn.disabled && !deck.hidden",timeout=160000)
  p.locator('[data-view="overview"]').click()
  p.locator('.engineView').scroll_into_view_if_needed()
  p.locator('.engineView details').last.locator('summary').click()
  p.locator('.engineView details').last.locator('[data-seek-sec]').nth(1).click()
  p.wait_for_function('!audioPreviewPlayer.paused')
  p.click('#playToggle')
  with p.expect_download() as d:p.locator('#downloadJsonBtn').click()
  j=json.load(open(d.value.path()));e=j['engine4']
  print(name,j['track_overview']['estimated_bpm'],e['loudness'],e['methods'],len(e['chords']),e['tempo_changes'],e['key_changes'])
  out=pathlib.Path(sys.argv[0]).name
  pathlib.Path('/tmp/engine-result-'+str(i)+'.json').write_text(json.dumps(j,ensure_ascii=False,indent=2))
  for width in [390,1280]:
   p.set_viewport_size(dict(width=width,height=960))
   p.evaluate("window.scrollTo(0,document.querySelector('.engineView').getBoundingClientRect().top+scrollY-80)")
   assert p.evaluate('document.documentElement.scrollWidth')<=width
   if width==1280:p.screenshot(path='/tmp/v4-screen.png')
 assert not errors,errors
 print("SONGS PASS")
