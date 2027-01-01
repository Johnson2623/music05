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
 def show():
  print(p.evaluate("""()=>[document.documentElement.scrollWidth,document.body.scrollHeight,Array.from(document.querySelectorAll('button')).filter(e=>e.offsetWidth).length,...['analyzeBtn','downloadJsonBtn','fileMetaBox'].map(id=>{let e=document.getElementById(id);return [e.innerText.slice(0,120),e.disabled,e.offsetWidth]})]"""))
 import random
 with wave.open('test.wav','wb') as w:
  w.setparams((1,2,16000,0,'NONE',''));w.writeframes(random.Random(10).randbytes(320000))
 p.set_default_timeout(5000)
 p.on('dialog',lambda d:d.accept())
 p.locator('#audioFileInput').set_input_files(str(pathlib.Path('test.wav').resolve()))
 p.wait_for_function('!downloadJsonBtn.disabled && !deck.hidden',timeout=25000)
 p.evaluate('openOfflineModalBtn.click()')
 def tab(i):p.locator('#tabs52 button').nth(i).click()
 tab(1)
 p.check('#autosave53')
 p.select_option('#scope52',index=1)
 p.fill('#from52','2');p.fill('#to52','8')
 with p.expect_download() as d:p.click('#wav52')
 assert d.value.path().stat().st_size==192044
 tab(0)
 obj=json.loads(p.input_value('#exportedPromptArea').splitlines()[-1])
 raw={k:obj[k] for k in ['track_id','clip_id','duration_sec']}
 raw.update(audio_access='audio',track_overview={'estimated_bpm':107,'estimated_key':'G major'},sections=[{'label':'Verse','start_mmss':'00:01','end_mmss':'00:03','energy_level':6}])
 def check(o):
  tab(2);p.fill('#pasteJsonInput',json.dumps(o));p.click('#check52')
 check({})
 check(dict(raw,track_id='wrong'))
 tab(3);p.click('#applyPastedJsonBtn')
 assert p.is_visible('#tabs52')
 check(dict(raw,sections=raw['sections']*2))
 assert '重疊' in p.inner_text('#offlineModalError')
 p.fill('#pasteJsonInput',json.dumps(raw)[:-1]);p.click('#fix52')
 assert '修復' in p.inner_text('#preview52')
 check(raw)
 print(p.inner_text('#preview52'))
 tab(3);p.fill('#bpm52','108');p.click('#applyPastedJsonBtn')
 print(p.inner_text('#offlineModalError'))
 assert p.evaluate('!deck.hidden && audioFileInput.files.length===1')
 with p.expect_download() as d:p.evaluate('downloadJsonBtn.click()')
 report=json.loads(d.value.path().read_text())
 assert report['track_overview']['estimated_bpm']==108 and any(s['start_sec']==3 for s in report['sections'])
 assert '108 BPM' in report['suno_export']['style_long']
 p.set_viewport_size({'width':390,'height':844})
 p.evaluate('openOfflineModalBtn.click()')
 for i in range(5):
  tab(i)
  print(i,p.evaluate('[offlineModalBody.clientWidth,offlineModalBody.scrollWidth,document.documentElement.scrollWidth]'))
 p.fill('#target52','120');p.click('#recomputeOfflineBtn')
 assert p.input_value('[data-f=tempo]')=='120'
 p.reload();p.wait_for_function('!document.body.inert')
 p.locator('#audioFileInput').set_input_files(str(pathlib.Path('test.wav').resolve()))
 p.wait_for_function('!downloadJsonBtn.disabled && !deck.hidden',timeout=25000)
 p.evaluate('openOfflineModalBtn.click()');tab(1);p.click('#load53')
 p.wait_for_function('scope52.selectedIndex===3')
 tab(3);assert '108 BPM' in p.inner_text('#diff52')
 print('PASS')
