import {escapeHtml as esc,fmtMMSS} from './utils.js';
export function engineView(report,playable){
 const {loudness:l={},methods:m={},tempo_changes:tempo=[],key_changes:key=[],chords=[],windows=[]}=report;
 const value=n=>Number.isFinite(n)?n.toFixed(1):'—';
 const item=(label,n,unit)=>`<div><small>${label}</small><strong>${value(n)}</strong> ${unit}</div>`;
 const seek=(t,text)=>playable&&Number.isFinite(t)?`<button class="sm" data-seek-sec="${t}">${esc(text)}</button>`:esc(text);
 const rows=(list,fn)=>Array.isArray(list)?list.map(fn).join(''):'';
 const change=(name,list)=>`<div><b>${name}</b>　${list?.length?rows(list,e=>seek(e.time,fmtMMSS(e.time)+'　'+e.from+' → '+e.to)+' '):'未偵測到持續變化'}</div>`;
 return `<section class="engineView">
 <h3>聲學分析 <small>STUDIO 4.0</small></h3>
 <div class="loudGrid">${item('整曲響度',l.integrated_lufs,'LUFS')}${item('最大瞬時 · 400 ms',l.momentary_max_lufs,'LUFS')}${item('最大短時 · 3 s',l.short_term_max_lufs,'LUFS')}${item('響度範圍',l.lra_lu,'LU')}</div>
 <div class="hint">${esc(l.reason||'K 加權與雙重門檻 · 全曲量測 · — 表示資料不足')}</div>
 <h4>交叉檢查</h4>
 <div>速度候選　自相關 ${value(m.acf)}　起音間距 ${value(m.interval)}　多拍週期 ${value(m.comb)} BPM</div>
 <div>主調候選　音級分布 ${esc(m.ks||'—')}　頻譜峰值 ${esc(m.peaks||'—')}</div>
 <h4>變化位置</h4>
 ${change('速度 BPM',tempo)}${change('轉調候選',key)}
 <p class="hint">約每 6 秒檢查一次。連續時間窗都支持才標記，半拍與倍拍切換不列為變速。短暫變化可能略過。</p>
 <details><summary>逐段速度與調性 · ${Array.isArray(windows)?windows.length:0} 個時間窗</summary>
 <div class="engineTable"><table><thead><tr><th>時間窗起點</th><th>BPM</th><th>調性</th></tr></thead><tbody>${rows(windows,w=>`<tr><td>${seek(w.time,fmtMMSS(w.time))}</td><td>${value(w.bpm)}</td><td>${esc(w.key||'待確認')}</td></tr>`)}</tbody></table></div></details>
 <details><summary>和弦時間軸 · ${Array.isArray(chords)?chords.length:0} 段</summary>
 <p class="hint">以大小三和弦近似。百分比是頻譜峰值與 Viterbi 判定相符的影格比例，不代表正確率。N.C. 表示和聲依據不足。取樣間隔 0.25 秒。</p>
 <div class="engineTable"><table><thead><tr><th>起點（秒）</th><th>和弦</th><th>一致率</th></tr></thead><tbody>${rows(chords,c=>`<tr><td>${seek(c.start,Number(c.start).toFixed(2))}</td><td>${esc(c.chord)}</td><td>${esc(String(c.agreement))}%</td></tr>`)}</tbody></table></div></details>
 </section>`;
}
