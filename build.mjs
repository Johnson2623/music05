import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
const read=name=>readFileSync('src/'+name,'utf8');
const bundle=await build({entryPoints:['src/main.js'],format:'iife',bundle:true,write:false,target:'es2022',charset:'utf8',legalComments:'inline'});
writeFileSync('index.html',read('page.html').replace('<!--deck-->',()=>read('deck.html')).replace('/*theme*/',()=>read('theme.css')+'\n'+read('studio.css')).replace('/*bundle*/',()=>bundle.outputFiles[0].text));
