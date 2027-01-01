import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
const read=name=>readFileSync('src/'+name,'utf8');
const bundle=await build({entryPoints:['src/main.js'],format:'iife',bundle:true,write:false,target:'es2022',charset:'utf8',legalComments:'inline'});
writeFileSync('index.html',read('page.html').replace('<!--deck-->',()=>read('deck.html')).replace('/*theme*/',()=>read('theme.css')+'\n'+read('studio.css')+'\n'+read('demoBench56.css')+'\n'+read('demo56.css')).replace('/*bundle*/',()=>bundle.outputFiles[0].text));
const guide=read('page.html').split('<div id="manualBody" class="manual-body">')[1].split('<div class="manual-foot">')[0].trim().replace(/<\/div>$/,'')
const toc=[...guide.matchAll(/data-manual-sec="(.*?)">\s*<h3>(.*?)<\/h3>/g)].map(([,id,title])=>'<a href="#'+id+'">'+title+'</a>').join('')
writeFileSync('manual.html',`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>聲譜 Studio 5.4.2 · 操作手冊</title><style>
body{max-width:840px;margin:auto;padding:4vw;font:16px/1.85 system-ui;color:#173c40;background:#fffdf8;overflow-wrap:anywhere}h1,h3{line-height:1.4}h3{font-size:1.45em;border-top:2px solid #32756a;padding-top:1em}a{color:#11635f;display:block;padding:4px}nav,.manual-box,pre{background:#f1f5ee;padding:1em;border-radius:12px;margin:1em 0}.warn{background:#fff0dc}pre{white-space:pre-wrap}ul,ol{padding-left:1.5em}li{margin-bottom:.6em}table{border-collapse:collapse;width:100%}td,th{padding:6px;border:1px solid #abb} .table-wrap{overflow:auto}@media print{section{break-before:page}h3,h4{break-after:avoid}body{font-size:11pt;padding:0}}
</style><h1>聲譜 Studio 5.4.2 · 操作手冊</h1><a href="#creator">直接開始 30 秒配樂練習 ↓</a><nav>${toc}</nav>${guide.replaceAll('data-manual-sec=', 'id=' )}</html>`)
