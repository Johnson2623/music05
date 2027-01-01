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
 calls=[]
 p.on('dialog',lambda d:d.accept())
 def mock(r):
  if r.request.method=='OPTIONS':return r.fulfill(status=204,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST'})
  body=r.request.post_data_json
  cfg=body['generationConfig']
  calls.append(cfg)
  keys=cfg['responseSchema']['required']
  if len(calls)==1:return r.fulfill(status=400,body='schema too many states')
  if len(calls)==2:return r.fulfill(status=405)
  o={'track_overview':{'time_signature':'4/4','estimated_bpm':96,'estimated_key':'D major','confidence':'medium','genre_primary':'pop'},'sections':[{'start_mmss':'00:01','end_mmss':'00:04','label':'Verse','energy_level':4}],'emotion_arc':{'overall_mood_en':'warm','climax_mmss':'00:02'},'instrumentation':{'core_instruments':[{'name_en':'piano'}]},'lyric_blueprint':{'rhyme_pattern_overall':'ABAB'},'suno_export':{'style_long':'quiet pop'}}
  if len(calls)==3:del o['instrumentation']
  obj={'candidates':[{'content':{'parts':[{'text':json.dumps({k:v for k,v in o.items() if k in keys})}]},'finishReason':'MAX_TOKENS' if len(calls)==3 else 'STOP'}],'usageMetadata':{'totalTokenCount':456,'promptTokenCount':400,'candidatesTokenCount':56}}
  if 'streamGenerateContent' in r.request.url:r.fulfill(content_type='text/event-stream',body='data: '+json.dumps(obj)+'\n\n')
  else:r.fulfill(json=obj)
 p.route('**/v1beta/models/**',mock)
 p.set_default_timeout(7000)
 p.click('[data-tier="paid_key"]')
 p.fill('#apiKeyInput','test')
 p.locator('#audioFileInput').set_input_files(str(pathlib.Path('test.wav').resolve()))
 p.wait_for_function('stopScan.classList.contains("hidden")',timeout=25000)
 p.select_option('#scopeSelect','sliced_highlight_segment')
 p.fill('#sliceStartInput','2')
 p.fill('#sliceEndInput','9')
 p.check('#localTrimChk')
 print(p.evaluate("""[engineTag.innerText,options51.hidden,mode51.outerHTML, getComputedStyle(options51).display, options51.parentElement.id, getComputedStyle(mode51).display]"""))
 p.select_option('#mode51','2')
 p.fill('#cap51','6200')
 p.click('#analyzeBtn')
 try:
  p.wait_for_selector('#audit51',state='attached')
  print(p.text_content('#audit51'))
  assert '00:02' in p.text_content('#audit51')
  assert '00:03' in p.text_content('#tab-overview')
  assert calls[1]==calls[2] and calls[2]['maxOutputTokens']==6200
  p.evaluate('repair51.click()')
  p.wait_for_function('!document.getElementById("repair51")')
  assert calls[-1]['responseSchema']['required']==['instrumentation']
  p.click('[data-tier="free_key"]')
  p.select_option('#goal53',index=1)
  p.select_option('#mode51','0')
  p.click('#analyzeBtn')
  p.wait_for_function('document.querySelector("#audit51").textContent.includes("極省")')
  assert calls[-1]['maxOutputTokens']==4096
  assert calls[-1]['responseSchema']['required']==['track_overview','emotion_arc']
  print('PASS')
 finally:print('requests',len(calls),p.text_content('#errorBox')[:350])
