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
 p.set_default_timeout(5000)
 p.set_viewport_size(dict(width=1280,height=910))
 song=pathlib.Path(sys.argv[1]).resolve() if pathlib.Path(sys.argv[1]).is_absolute() else root/sys.argv[1]
 p.locator('#audioFileInput').set_input_files(str(song))
 p.wait_for_function("!downloadJsonBtn.disabled",timeout=120000)
 p.click('#proMode')
 p.wait_for_selector('#statusBox',state='hidden')
 p.wait_for_selector('.toast.show',state='hidden')
 p.wait_for_timeout(400)
 p.screenshot(path='/tmp/pro.png')
 p.click('#playToggle');p.wait_for_function('audioPreviewPlayer.currentTime>.2')
 p.click('#playToggle');assert p.evaluate('audioPreviewPlayer.paused')
 p.select_option('#rate','1.25');assert p.evaluate('audioPreviewPlayer.playbackRate===1.25')
 def drag(id,fromX,toX):
  box=p.locator(id).first.bounding_box()
  y=box['y']+box['height']/2
  p.mouse.move(box['x']+box['width']*fromX,y);p.mouse.down()
  p.mouse.move(box['x']+box['width']*toX,y,steps=8);p.mouse.up()
 drag('#wave',.23,.31)
 print(p.inner_text('#positionInfo'));p.click('#repeatRange')
 p.wait_for_function("audioPreviewPlayer.currentTime>50 && !audioPreviewPlayer.paused")
 p.click('#repeatRange');p.click('#rangeSlice');assert p.evaluate('scopeSelect.value')=='sliced_highlight_segment';p.click('#clearRange')
 p.click('#zPlus');assert p.evaluate('waveBody.offsetWidth>waveViewport.offsetWidth');p.click('#zMinus')
 def report():
  with p.expect_download() as d:p.locator('#downloadJsonBtn').click()
  return json.load(open(d.value.path()))['sections']
 a=report()
 p.evaluate('window.scrollTo(0,0)')
 p.locator('#chapters .cut').first.scroll_into_view_if_needed()
 drag('#chapters .cut',.5,1.6)
 b=report();print("edit",a[0]['end_sec'],b[0]['end_sec'])
 assert a[0]['end_sec']!=b[0]['end_sec']==b[1]['start_sec']
 p.click('#undoCut');assert report()==a
 p.evaluate('window.scrollTo(0,0)')
 p.click('#basicMode')
 p.wait_for_selector('.toast.show',state='hidden');p.wait_for_timeout(400)
 for w in [390,320,1280]:
  p.set_viewport_size(dict(width=w,height=900))
  p.screenshot(path=f'/tmp/b{w}.png')
  assert p.evaluate('document.documentElement.scrollWidth')<=w
 p.click('#proMode')
 for theme in ['starry_dark','high_contrast','warm_sand']:
  p.click('[data-theme-set="'+theme+'"]')
  assert p.evaluate('document.documentElement.dataset.theme')==theme
 print("PLAYER PASS")
