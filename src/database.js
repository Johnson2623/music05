import {STORAGE_KEY,NOTEBOOK_STORAGE_KEY} from './config.js';
const cache=new Map();
let db;
const status=msg=>document.getElementById('dbState').textContent=msg;
export function transaction(name,action,mode='readonly'){
  return new Promise((resolve,reject)=>{
    if(!db)return reject(Error("IndexedDB 不可用"));
    const tx=db.transaction(name,mode);
    const req=action(tx.objectStore(name));
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  });
}
export const put=(store,key,data)=>transaction(store,s=>s.put(data,key),'readwrite');
export const read=(store,key)=>transaction(store,s=>s.get(key));
export const all=store=>transaction(store,s=>s.getAll());
export const remove=(store,key)=>transaction(store,s=>s.delete(key),'readwrite');
export async function initialize(){
  try{
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('SongStudio',1);
      req.onupgradeneeded=()=>['settings','projects','labels'].forEach(name=>req.result.createObjectStore(name));
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
      req.onblocked=()=>reject(Error('blocked'));
    });
    db.onversionchange=()=>{db.close();status('資料庫已更新，請重新載入')};
    for(const key of [STORAGE_KEY,NOTEBOOK_STORAGE_KEY]){
      let value=await read('settings',key);
      if(value===undefined){
        let raw;
        try{raw=localStorage.getItem(key)}catch{}
        if(raw){
          let parsed;
          try{parsed=JSON.parse(raw)}catch{continue}
          if(!parsed||typeof parsed!=='object')continue;
          if(key===STORAGE_KEY&&!parsed.keyConsentV2)delete parsed.apiKey;
          value=JSON.stringify(parsed);
          await put('settings',key,value);
          if(await read('settings',key)===value && localStorage.getItem(key)===raw)localStorage.removeItem(key);
        }
      }
      if(value)cache.set(key,value);
    }
    status('IndexedDB 已連線 · 僅儲存於此瀏覽器');
  }catch{
    status('資料庫無法使用，請下載專案備份');
  }
}
export const storage={
 getItem(key){return cache.get(key)??localStorage.getItem(key)},
 setItem(key,value,onError){
   cache.set(key,value);
   if(!db){try{localStorage.setItem(key,value)}catch(e){if(onError)onError(e);else throw e}return}
   put('settings',key,value).catch(e=>{status('儲存失敗，請立即下載備份');onError?.(e)});
 }
};
export function projects(snapshot,restore){
 const el=id=>document.getElementById(id), list=el('library');
 async function refresh(){
   const keys=await transaction('projects',s=>s.getAllKeys());
   list.replaceChildren(...keys.reverse().map(k=>new Option(k,k)));
 }
 const wrap=fn=>async()=>{try{await fn()}catch{status('專案操作失敗，請下載備份')}};
 el('keepProject').onclick=wrap(async()=>{
   const project=snapshot();
   const key=new Date().toISOString()+' · '+(project.title||'未命名');
   await put('projects',key,project);await refresh();status('已儲存專案快照');
 });
 el('openProject').onclick=wrap(async()=>{if(list.value)restore(await read('projects',list.value))});
 el('forgetProject').onclick=wrap(async()=>{
   if(list.value&&confirm('永久刪除此快照？')){await remove('projects',list.value);await refresh()}
 });
 if(db)wrap(refresh)();
}
