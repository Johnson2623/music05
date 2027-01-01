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
 def scan(file,t=1200):
  p.locator('#audioFileInput').set_input_files(str(pathlib.Path(file+'.wav').resolve()))
  if t:p.wait_for_function('stopScan.classList.contains("hidden")',timeout=20000)
  print(p.locator('#scanNote').inner_text(),p.locator('#downloadJsonBtn').is_disabled())
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 def disabled():return p.locator('#downloadJsonBtn').is_disabled()
 def get(id):
  with p.expect_download(timeout=5000) as d:
   if id=="saveProject":p.locator("#saveProject").evaluate("e=>e.click()")
   else:p.locator("#"+id).click(timeout=4500)
  return pathlib.Path(d.value.path()).read_text()
 for w in [320,390,1280]:
  p.set_viewport_size(dict(width=w,height=844));assert p.evaluate('document.documentElement.scrollWidth')<=w
 assert disabled() and not p.is_checked('#rememberKeyChk')
 scan('silent',400);assert disabled() and '靜音' in p.inner_text('#scanNote')
 scan('test',0);p.evaluate('stopScan.click()');p.wait_for_timeout(700);assert disabled()
 scan('test',0)
 def bad():p.locator('#audioFileInput').set_input_files(dict(name='bad.wav',mimeType='audio/wav',buffer=b'bad'))
 bad();p.wait_for_timeout(900);assert disabled() and 'bad.wav' in p.inner_text('#fileMetaBox')
 scan('test');assert not disabled()
 assert p.locator("#tab-overview #deep5 .band-col").count()==6
 p.evaluate('reviewBox.open=true;editTempo.value=100;editKey.value="D major";editMeter.value="3/4";applyReview.click()')
 data=json.loads(get('downloadJsonBtn'));assert data['track_overview']['estimated_bpm']==100
 p.set_viewport_size(dict(width=390,height=844));show()
 project=json.loads(get('saveProject'));assert project['report']==data
 bad();p.wait_for_function('stopScan.classList.contains("hidden")');assert disabled()
 data['track_overview']['duration_sec']=60
 data['sections']=[dict(order=i,label="Chorus",energy_level=9,start_sec=t,end_sec=t+5) for i,t in enumerate([1,55])]
 p.on('dialog',lambda d:d.accept())
 p.locator('#projectFile').set_input_files(dict(name="p.json",mimeType="application/json",buffer=json.dumps(project|{'report':data}).encode()))
 p.wait_for_timeout(300)
 csv=get('downloadCsvBtn');print(csv[-340:]);assert '00:45' in csv and '01:00' in csv and '1.8s' in csv
 p.evaluate("partPicker.selectedIndex=1;partStart.value=54;partEnd.value=59;savePart.click()")
 assert json.loads(get("downloadJsonBtn"))["sections"][1]["start_sec"]==54
 assert p.evaluate("document.documentElement.scrollWidth")<=390
 assert not errors,errors
 p.evaluate('keepProject.click()')
 p.wait_for_function('library.options.length===1')
 def restart():
  p.reload()
  p.wait_for_function('!document.body.inert')
 restart()
 p.wait_for_function('library.options.length===1')
 p.evaluate("openProject.click()")
 p.wait_for_function("!downloadJsonBtn.disabled")
 assert json.loads(get("downloadJsonBtn"))["sections"][1]["start_sec"]==54
 for i in range(10):
  p.evaluate('(i)=>{demoStyleSelect.value=i;loadDemoBtn.click()}',str(i))
  print("Testing demo",i)
  # Pace the batch of 20 browser downloads.
  p.wait_for_timeout(700)
  demo=json.loads(get("downloadJsonBtn"))
  p.evaluate('(i)=>{referenceDemo.value=i;referenceDemo.onchange()}',str(i))
  assert demo['track_overview']['estimated_bpm']==p.evaluate('refBpm.valueAsNumber')
  assert demo['track_overview']['estimated_key']==p.evaluate('refKey.value')
  assert p.evaluate('refGenre.value')
  assert get("downloadCsvBtn").count("\n")>=1
 print("10 demo exports verified")
 scan("test",1800)
 p.evaluate('refBpm.value=110;refKey.value="G major";refGenre.value="worship";calSave.click()')
 p.wait_for_function("labelList.options.length===1")
 restart()
 assert p.evaluate('labelList.options.length')==1
 p.evaluate('calDelete.click()')
 p.wait_for_function("labelList.options.length===0")
 p.evaluate("""async()=>{
  localStorage.setItem("ai_song_analyzer_state_v1",JSON.stringify({theme:"starry_dark",apiKey:"discard",rememberKey:true}));
  localStorage.setItem("ai_song_analyzer_notebook_v1",JSON.stringify([{kind:"text",title:"legacy",content:"fixture"}]));
  const db=await new Promise(resolve=>{let req=indexedDB.open("SongStudio");req.onsuccess=()=>resolve(req.result)});
  await new Promise(resolve=>{const tx=db.transaction("settings","readwrite");tx.objectStore("settings").clear();tx.oncomplete=resolve});
  db.close();
 }""")
 restart()
 assert p.evaluate("document.documentElement.dataset.theme")=="starry_dark"
 assert p.evaluate("!rememberKeyChk.checked && !apiKeyInput.value")
 assert p.evaluate("""async()=>{
 const db=await new Promise(resolve=>{let r=indexedDB.open('SongStudio');r.onsuccess=()=>resolve(r.result)});
 const values=await new Promise(resolve=>{const r=db.transaction('settings').objectStore('settings').getAll();r.onsuccess=()=>resolve(r.result)});
 db.close();return values.join('').includes('fixture')&&!values.join('').includes('discard');
 }""")
 assert not errors,errors
 print('IndexedDB migration, snapshots and labels verified')
 print('PASS')
