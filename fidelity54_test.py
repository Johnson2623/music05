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
 calls=[]; errors=[]
 p.on('pageerror',lambda e:errors.append(e))
 p.set_default_timeout(6000)
 p.on('dialog',lambda d:d.accept())
 def mock(r):
  if r.request.method=='OPTIONS':return r.fulfill(status=204,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST'})
  body=r.request.post_data_json
  calls.append(body)
  if len(calls)==4:return r.fulfill(status=405)
  o={k:k+'_mock' for k in body['generationConfig']['responseSchema']['required']}
  if len(calls)==3:del o['title_zh']
  answer={'candidates':[{'content':{'parts':[{'text':json.dumps(o)}]},'finishReason':'MAX_TOKENS' if len(calls)==3 else 'STOP'}],'usageMetadata':{'totalTokenCount':567}}
  if 'streamGenerateContent' in r.request.url:r.fulfill(content_type='text/event-stream',body='data: '+json.dumps(answer)+'\n\n')
  else:r.fulfill(json=answer)
 p.route('**/v1beta/models/**',mock)
 p.click('[data-tier="paid_key"]')
 p.fill('#apiKeyInput','test')
 p.evaluate("""()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:s=>{window.copied=s;return Promise.resolve()}}});demoStyleSelect.value='1';loadDemoBtn.click();document.querySelector('[data-view=suno]').click()}""")
 p.evaluate("""()=>{document.querySelector('[data-lyric-mode=user_locked]').click();userLyricsInput.value='privateoriginal';userLyricsInput.dispatchEvent(new Event('input'));sunoPackLangSelect.value='ja';sunoPackLangSelect.dispatchEvent(new Event('change'));if(fidelityIncludeUserLyricsChk.checked)fidelityIncludeUserLyricsChk.click()}""")
 def run():
  p.evaluate('fidelityDirectBtn.click()')
  p.wait_for_function("!fidelityDirectBtn.disabled")
  print(p.text_content('#fidelityDirectStatus')[:80])
 run()
 assert 'privateoriginal' not in str(calls[-1])
 assert 'lyrics_with_tags_mock' in p.text_content('#fidelityDirectOutWrap')
 p.evaluate('fidelityIncludeUserLyricsChk.click()')
 for lang in ['ja','en','zh-TW']:
  p.evaluate("""l=>{sunoPackLangSelect.value=l;sunoPackLangSelect.dispatchEvent(new Event('change'))}""",lang)
  for name in ['fidelityAnchorPreview','excludePreview54']:
   p.evaluate('id=>document.querySelector("[data-copy-id54="+id+"]").click()',name)
   assert p.evaluate('copied')==p.text_content('#'+name)
 p.evaluate("""()=>document.querySelector('[data-lyric-mode=ai_write]').click()""")
 run()
 assert 'privateoriginal' in str(calls[-1])
 assert '逐字鎖定未通過' in p.text_content('#partial54')
 run()
 assert 'MAX_TOKENS' in p.text_content('#partial54') and 'title_zh' in p.text_content('#partial54')
 assert 'track_b_styles_mock' in p.text_content('#fidelityDirectOutWrap')
 p.evaluate("""()=>{fidelityIncludeUserLyricsChk.click();retryF54.value='1';capF54.value='4096'}""")
 run()
 assert len(calls)==5 and calls[-1]['generationConfig']['maxOutputTokens']==4096
 assert '567 tokens' in p.text_content('#fidelityDirectOutWrap')
 p.evaluate('()=>{fidelityDirectBtn.click();cancelF54.click()}')
 p.wait_for_function('!fidelityDirectBtn.disabled')
 assert '已取消' in p.text_content('#fidelityDirectStatus')
 p.evaluate("""()=>document.querySelector('[data-use-r1-track=B]').click()""")
 assert p.input_value('#benchR1StylesInput')=='track_b_styles_mock'
 assert p.input_value('#benchExclude54')=='exclude_styles_mock'
 import random
 with wave.open('test.wav','wb') as w:
  w.setparams((1,2,16000,0,'NONE',''));w.writeframes(random.Random(10).randbytes(320000))
 p.evaluate("""()=>{benchTarget54.value='2';benchTarget54.dispatchEvent(new Event('change',{bubbles:true}))}""")
 p.locator('#sunoEvalFileInput').set_input_files(str(pathlib.Path('test.wav').resolve()))
 p.wait_for_function('document.querySelector("#benchPatchPreview")',timeout=25000)
 assert '草稿 B' in p.text_content('#benchPatchPreview')
 assert 'exclude_styles_mock' in p.text_content('#benchPatchPreview')
 assert '基準不足' in p.text_content('#benchEvalBody')
 if os.environ.get('STUDIO_EXTENDED_TEST'):
  for n in range(2,12):
   p.locator('#sunoEvalFileInput').set_input_files(str(pathlib.Path('test.wav').resolve()))
   p.wait_for_function('n=>benchEvalStatus.textContent.includes("R"+n+"）")',arg=n,timeout=25000)
  assert p.locator('[data-round54]').evaluate_all('list=>list.map(el=>Number(el.dataset.round54))')==list(range(4,12))
  assert 'Round 11 → Round 12' in p.text_content('#benchPatchPreview')
 p.evaluate("""()=>document.querySelector('[data-action=clear-bench-eval]').click()""")
 assert p.input_value('#benchExclude54')==p.input_value('#benchR1StylesInput')==''
 assert not errors,errors
 print('PASS fidelity and benchmark')
