import {$,state,els} from './state.js';
import {fmtMMSS,showToast} from './utils.js';
import {renderResults} from './dashboard.js';
import {saveState} from './preferences.js';

export function installStudio(){
  const audio=els.audioPreviewPlayer, deck=$('deck'), wave=$('wave'), body=$('waveBody'), view=$('waveViewport');
  const input=$('stepCard2'), tabs=$('quickTabs'), area=$('chapters'), note=$('positionInfo');
  const shelf=$('projectShelf'), launch=document.querySelector('#stepCard1 .card-title-actions');
  launch.className='launchpad';
  $('loadDemoBtn').textContent='載入範例';
  $('demoStyleSelect').options[0].text='隨機選擇範例曲風';
  launch.querySelector('label').firstChild.textContent='匯入 JSON';
  shelf.append($('dbState'));
  input.querySelector('.card-title')?.remove();
  const status=$('scanNote').parentElement;
  input.querySelector('#studioHead').after($('dropZone'),status,deck,$('statusBox'),$('errorBox'),launch);
  input.append(shelf);
  $('fileMetaBox').before($('reviewBox'),$('calibration'));
  const settings=document.createElement('dialog')
  settings.id='tierDialog'
  settings.setAttribute('aria-label','分析設定')
  settings.innerHTML='<button class="sm" type="button" autofocus>關閉設定 ✕</button>'
  document.body.append(settings)
  const source=$('stepCard1'), opener=$('simpleView')
  settings.firstChild.onclick=()=>settings.close()
  settings.onclose=()=>{
    settings.querySelector('section')?.remove()
    opener.setAttribute('aria-expanded','false')
  }
  opener.onclick=()=>{
    const copy=source.cloneNode(true)
    const originals=[...source.querySelectorAll('input,select,button')]
    const controls=[...copy.querySelectorAll('input,select,button')]
    for(const el of [copy,...copy.querySelectorAll('[id]')])el.id='mirror-'+el.id
    for(const el of copy.querySelectorAll('[for]'))el.htmlFor='mirror-'+el.htmlFor
    const sync=()=>{
      copy.dataset.tierStyle=source.dataset.tierStyle
      for(const id of ['privacyBanner','modelHint','paidUnlockNote','modelSelect']){
        const from=$(id),to=$('mirror-'+id)
        if(to.innerHTML!==from.innerHTML)to.innerHTML=from.innerHTML
      }
      for(const el of source.querySelectorAll('[id],.tier-option')){
        const target=el.id?$('mirror-'+el.id):copy.querySelector('[data-tier="'+el.dataset.tier+'"]')
        if(target)target.className=el.className
      }
      controls.forEach((el,i)=>{
        const ref=originals[i]
        el.disabled=ref.disabled
        if(el.type==='radio'||el.type==='checkbox')el.checked=ref.checked
        else if(el.tagName!=='BUTTON'&&el.value!==ref.value)el.value=ref.value
      })
    }
    controls.forEach((el,i)=>{
      const ref=originals[i]
      if(el.type==='radio')el.name='mirrorTier'
      if(ref===els.apiKeyInput)el.type='password'
      if(ref===els.toggleKeyBtn){
        el.textContent='顯示'
        el.onclick=()=>{
          const key=$('mirror-apiKeyInput')
          key.type=key.type==='password'?'text':'password'
          el.textContent=key.type==='password'?'顯示':'隱藏'
        }
      }else if(el.tagName==='BUTTON')el.onclick=()=>{ref.click();sync()}
      else {
        const event=ref===els.apiKeyInput?'input':'change'
        el.addEventListener(event,()=>{
          if(el.type==='radio'||el.type==='checkbox')ref.checked=el.checked
          else ref.value=el.value
          ref.dispatchEvent(new Event(event,{bubbles:true}))
          sync()
        })
      }
    })
    settings.append(copy)
    sync()
    settings.showModal()
    opener.setAttribute('aria-expanded','true')
  }
  function mode(pro,persist=true){
    document.body.classList.toggle('basic',!pro);
    $('basicMode').setAttribute('aria-pressed',!pro);
    $('proMode').setAttribute('aria-pressed',pro);
    state.studioPro=pro;
    if(persist)saveState();
    chapters();
  }
  $('basicMode').onclick=()=>mode(false);
  $('proMode').onclick=()=>mode(true);
  function selectTab(name){
    for(const button of tabs.querySelectorAll('[data-view]'))button.classList.toggle('active',button.dataset.view===name);
  }
  tabs.addEventListener('click',e=>{if(e.target.dataset.view)selectTab(e.target.dataset.view)});
  document.addEventListener('click',e=>{
    const tab=e.target.closest('.tab-btn');
    if(tab)selectTab(tab.dataset.tab);
  });
  selectTab('input');
  function layout(){
    const offline=state.tier==='no_key';
    input.classList.toggle('offline',offline);
    input.classList.toggle('idle',!state.file);
    $('engineTag').textContent=offline?'本機離線':state.tier==='free_key'?'Gemini 免費層':'Gemini 付費層';
    $('fileMetaBox').classList.toggle('errorMeta',!!state.file&&!state.localMeta);
    launch.hidden=!!state.file;
    if(state.file && !state.localMeta)deck.hidden=true;
  }
  new MutationObserver(layout).observe($('stepCard1'),{attributes:true,attributeFilter:['data-tier-style']});
  new MutationObserver(layout).observe($('dropZone'),{attributes:true,attributeFilter:['class']});
  new MutationObserver(layout).observe($('fileMetaBox'),{childList:true});
  let zoom=1,range=null,drag=null,history=[],rendering=false,frame=0,lastPart=-2;
  const duration=()=>Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:state.localMeta?.durationSec||1;
  const parts=()=>state.lastResult?.sections||state.localMeta?.sections||[];
  const pct=t=>100*Math.max(0,Math.min(1,t/duration()))+'%';
  const clamp=t=>Math.max(0,Math.min(t,duration()));
  const at=e=>clamp((e.clientX-body.getBoundingClientRect().left)/body.clientWidth*duration());
  const seek=t=>{
    if(audio.src)audio.currentTime=clamp(t);
    if(zoom>1){const x=body.clientWidth*t/duration();if(x<view.scrollLeft||x>view.scrollLeft+view.clientWidth)view.scrollLeft=x-view.clientWidth*.25}
    sync()
  };
  function stopLoop(){if($('loopPlay').textContent.includes('停止'))$('loopPlay').click()}
  function select(a,b){
    stopLoop();
    range=b-a>=.1?[a,b]:null;
    if(range){$('loopA').value=a.toFixed(2);$('loopB').value=b.toFixed(2)}
    $('region').style.left=pct(a);
    $('region').style.width=range?pct(b-a):'0';
    $('rangeSlice').disabled=!range||b-a<5;
    $('repeatRange').disabled=$('clearRange').disabled=!range;
    note.textContent=range?'A '+fmtMMSS(a)+'  →  B '+fmtMMSS(b)+'  ·  '+(b-a).toFixed(1)+' 秒':'全曲 · '+parts().length+' 個段落';
  }
  $('repeatRange').onclick=()=>{if(range){$('loopA').value=range[0];$('loopB').value=range[1];$('loopPlay').click()}};
  $('rangeSlice').onclick=()=>{
    if(!range||range[1]-range[0]<5)return;
    els.sliceStartInput.value=Math.floor(range[0]);
    els.sliceEndInput.value=Math.min(Math.round(duration()),Math.ceil(range[1]));
    els.sliceStartInput.dispatchEvent(new Event('change'));
    els.scopeSelect.value='sliced_highlight_segment';
    els.scopeSelect.dispatchEvent(new Event('change'));
    showToast('已設定 AI 切片 '+fmtMMSS(state.sliceStart)+'–'+fmtMMSS(state.sliceEnd)+'，尚未上傳');
  };
  $('clearRange').onclick=()=>select(0,0);
  new MutationObserver(()=>{$('repeatRange').textContent=$('loopPlay').textContent.includes('停止')?'停止循環':'循環選區'}).observe($('loopPlay'),{childList:true});
  function draw(){
    if(deck.hidden||!body.clientWidth)return;
    const w=body.clientWidth,h=wave.clientHeight,d=Math.min(2,devicePixelRatio,15000/w);
    wave.width=Math.round(w*d);wave.height=Math.round(h*d);
    const c=wave.getContext('2d');c.scale(d,d);
    const peaks=state.localMeta?.wavePeaks;
    const divisions=Math.max(1,Math.floor(w/90));
    c.font='11px monospace';c.fillStyle='#accac8';
    for(let i=0;i<divisions;i++){
      const x=i*w/divisions;
      c.fillText(fmtMMSS(duration()*i/divisions),x+3,h-6);
      c.fillStyle='#ffffff18';c.fillRect(x,0,1,h-23);c.fillStyle='#accac8';
    }
    if(!peaks?.length)return;
    const mid=(h-24)/2;
    for(let x=0;x<w;x+=3){
      let value=0;
      for(let i=Math.floor(x/w*peaks.length);i<Math.ceil((x+3)/w*peaks.length)&&i<peaks.length;i++)value=Math.max(value,peaks[i]);
      const height=Math.max(1,value*mid);
      c.fillStyle='#91e6c8';c.fillRect(x,mid-height,2,height);
      c.fillStyle='#4faaa2';c.fillRect(x,mid,2,height);
    }
  }
  function apply(report){
    rendering=true;
    try{renderResults(report)}finally{rendering=false}
  }
  function cut(index,t){
    if(!state.lastResult||state.abortCtrl)return;
    const report=structuredClone(state.lastResult),a=report.sections[index-1],b=report.sections[index];
    if(!a||!b||b.end_sec-a.start_sec<2)return;
    t=Math.min(b.end_sec-1,Math.max(+a.start_sec+1,Math.round(t)));
    if(t===+b.start_sec&&t===+a.end_sec)return;
    history.push(state.lastResult);if(history.length>20)history.shift();
    a.end_sec=b.start_sec=t;a.end_mmss=b.start_mmss=fmtMMSS(t);
    a.timing_edited=b.timing_edited=true;
    const point=report.emotion_arc?.curve_points?.[index];
    if(point)point.mmss=b.start_mmss;
    apply(report);
    showToast('分界已移至 '+fmtMMSS(t));
  }
  $('undoCut').onclick=()=>{if(history.length)apply(history.pop())};
  function chapters(){
    area.replaceChildren();lastPart=-2;$('undoCut').disabled=!history.length;
    if(deck.hidden)return;
    parts().forEach((s,i)=>{
      const b=document.createElement('button');
      b.textContent=s.label;b.title=fmtMMSS(s.start_sec)+' '+s.label;b.dataset.part=i;
      b.style.left=pct(s.start_sec);b.style.width='calc('+pct(s.end_sec-s.start_sec)+' - 2px)';
      b.onclick=()=>{stopLoop();seek(+s.start_sec)};
      area.append(b);
      if(!i||!state.studioPro||!state.lastResult||!Array.isArray(state.lastResult.sections))return;
      const handle=document.createElement('button');
      handle.className='cut';handle.style.left=pct(s.start_sec);
      handle.title='調整 '+s.label+' 起點，方向鍵微調一秒';
      handle.setAttribute('aria-label',handle.title);
      handle.onkeydown=e=>{
        if(['ArrowLeft','ArrowRight'].includes(e.key)){
          e.preventDefault();cut(i,+s.start_sec+(e.key==='ArrowLeft'?-1:1));
          area.querySelectorAll('.cut')[i-1]?.focus();
        }
      };
      handle.onpointerdown=e=>{
        if(e.button!==0)return;
        handle.setPointerCapture(e.pointerId);drag={index:i};
      };
      handle.onpointermove=e=>{
        if(!handle.hasPointerCapture(e.pointerId))return;
        const t=at(e);handle.style.left=pct(t);note.textContent='調整分界 · '+fmtMMSS(t);
      };
      handle.onpointercancel=()=>{drag=null;chapters()};
      handle.onpointerup=e=>{
        if(!handle.hasPointerCapture(e.pointerId))return;
        drag=null;handle.style.left=pct(s.start_sec);cut(i,at(e));sync();
        note.textContent=range?fmtMMSS(range[0])+' – '+fmtMMSS(range[1]):'全曲 · '+parts().length+' 個段落';
      };
      area.append(handle);
    });
    sync();
  }
  function sync(){
    if(deck.hidden)return;
    const t=audio.currentTime||0;
    $('needle').style.left=pct(t);$('scrub').max=duration();$('scrub').value=t;
    $('timecode').textContent=fmtMMSS(t)+' / '+fmtMMSS(duration());
    wave.setAttribute('aria-valuenow',Math.round(t));wave.setAttribute('aria-valuemax',Math.round(duration()));
    const index=parts().findIndex(s=>t>=s.start_sec&&t<s.end_sec);
    if(index!==lastPart){
      for(const b of area.querySelectorAll('[data-part]'))b.classList.toggle('current',+b.dataset.part===index);
      $('playingPart').textContent=parts()[index]?.label||'回到波形';lastPart=index;
    }
    const x=body.clientWidth*t/duration();
    if(zoom>1&&!drag&&!audio.paused&&(x<view.scrollLeft||x>view.scrollLeft+view.clientWidth))view.scrollLeft=x-view.clientWidth*.18;
  }
  function playState(){
    cancelAnimationFrame(frame);
    const active=!audio.paused;
    $('playToggle').textContent=active?'Ⅱ':'▶';
    $('playToggle').setAttribute('aria-label',active?'暫停':'播放');
    const tick=()=>{sync();if(!audio.paused)frame=requestAnimationFrame(tick)};
    tick();
  }
  $('playToggle').onclick=()=>audio.paused?audio.play().catch(()=>showToast('瀏覽器無法播放此音檔')):audio.pause();
  $('prev10').onclick=()=>seek(audio.currentTime-10);
  $('next10').onclick=()=>seek(audio.currentTime+10);
  $('toWave').onclick=()=>deck.scrollIntoView();
  $('rate').onchange=()=>{audio.preservesPitch=true;audio.playbackRate=+$('rate').value};
  $('scrub').oninput=e=>seek(+e.target.value);
  for(const type of ['play','pause','ended'])audio.addEventListener(type,playState);
  audio.addEventListener('seeked',sync);
  audio.addEventListener('loadedmetadata',()=>{draw();chapters();$('rate').onchange()});
  wave.onpointerdown=e=>{if(e.button!==0)return;wave.setPointerCapture(e.pointerId);drag={x:e.clientX,start:at(e)}};
  wave.onpointermove=e=>{
    if(!wave.hasPointerCapture(e.pointerId)||drag?.start==null||Math.abs(drag.x-e.clientX)<4)return;
    select(Math.min(at(e),drag.start),Math.max(at(e),drag.start));
  };
  wave.onpointerup=e=>{
    if(!wave.hasPointerCapture(e.pointerId)||drag?.start==null)return;
    if(Math.abs(drag.x-e.clientX)<4){select(0,0);seek(at(e))}
    else {wave.onpointermove(e);if(range)seek(range[0])}
    drag=null;
  };
  wave.onpointercancel=()=>{drag=null};
  wave.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(audio.currentTime+(e.key==='ArrowRight'?5:-5))}
  };
  document.addEventListener('keydown',e=>{
    if(e.code==='Space'&&!deck.hidden&&!e.repeat&&e.target===document.body&&!document.querySelector('[role=dialog]:not(.hidden)')){
      e.preventDefault();$('playToggle').click();
    }
  });
  function scale(n){
    zoom=n;body.style.width=n*100+'%';$('mag').value=n+'×';
    $('zMinus').disabled=n===1;$('zPlus').disabled=n===8;
    view.scrollLeft=body.clientWidth*audio.currentTime/duration()-view.clientWidth/2;
    draw();
  }
  $('zPlus').onclick=()=>scale(zoom*2);
  $('zMinus').onclick=()=>scale(zoom/2);
  new ResizeObserver(draw).observe(view);
  function update(){
    const m=state.localMeta;
    deck.hidden=!(m&&state.file&&audio.src);document.body.classList.toggle('loaded',!deck.hidden);
    if(!rendering)history=[];
    layout();
    if(deck.hidden){range=null;drag=null;zoom=1;return}
    $('trackName').textContent=state.file.name;
    $('trackInfo').textContent=[m.manualTempo||m.tempoConfidence>=35?m.estBpm+' BPM':'速度待確認',m.manualKey||m.keyConfidence>=35?m.estKey:'調性待確認',m.meter].join('  ·  ');
    if(!rendering){select(0,0);scale(zoom)}
    chapters();sync();
  }
  document.addEventListener('studio-update',update);
  mode(!!state.studioPro,false);update();
}
