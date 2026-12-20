'use strict';
/* store.js — local persistence (IndexedDB, localStorage fallback), settings defaults, starter songs. DECISIONS D-007.
   Depends on core.js. Future: src/data/store.ts */
const Settings={defaults:()=>({spelling:'auto',showLabels:true,instrument:'piano',volume:0.8,a4:440,
 seqGap:0.7,noteDur:2.5,arpOrder:'low-high',arpSustain:true,pianoOctaves:2,pianoStart:48,countSound:'woodblock',defaultBpm:80})};

function starterSongs(){
 const mk=(title,key,num,den,bpm,notes,ci)=>Song.normalize(Song.create({title,referenceKey:key,
  timeSignature:{numerator:num,denominator:den},tempoBpm:bpm,
  parts:notes.map(([label,n])=>({id:uid(),label,midiNote:Pitch.parse(n),enabled:true})),
  countIn:{...CountIn.defaults(),...ci},tags:['sample'],
  notes:'Sample song with ILLUSTRATIVE pitches — check against your own score before rehearsal.'}));
 return [
  mk('Amazing Grace (sample)','C',3,4,72,[['Soprano','G4'],['Alto','E4'],['Tenor','C4'],['Bass','C3']],{pickupBeats:0}),
  mk('Be Thou My Vision (sample)','D',4,4,84,[['Soprano','A4'],['Alto','F#4'],['Tenor','D4'],['Bass','D3']],{pickupBeats:1}),
  mk('6/8 Example (sample)','F',6,8,60,[['Soprano','C5'],['Alto','A4'],['Tenor','F4'],['Bass','F3']],{subdivide:true}),
  mk('SSATB Example (sample)','G',4,4,76,[['Soprano 1','D5'],['Soprano 2','B4'],['Alto','G4'],['Tenor','D4'],['Bass','G2']],{bars:2,firstBarHalf:true})
 ];
}

const Store=(()=>{
 const NAME='choir-companion', VER=1, LSP='choir-companion:'; let db=null, mode='idb';
 function openDb(){return new Promise(res=>{
  let done=false; const finish=m=>{if(done)return; done=true; mode=m; res();};
  if(!window.indexedDB)return finish('local');
  let req; try{req=indexedDB.open(NAME,VER);}catch(_){return finish('local');}
  req.onupgradeneeded=()=>{const d=req.result;
   if(!d.objectStoreNames.contains('songs'))d.createObjectStore('songs',{keyPath:'id'});
   if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv');};
  req.onsuccess=()=>{if(done){req.result.close();return;} db=req.result; db.onversionchange=()=>db.close(); finish('idb');};
  req.onerror=()=>finish('local');
  req.onblocked=()=>console.warn('IndexedDB open is blocked by another tab; waiting rather than switching storage systems.');
 });}
 function idb(store,rw,fn){return new Promise((res,rej)=>{let out;
  const t=db.transaction(store,rw?'readwrite':'readonly'); const r=fn(t.objectStore(store));
  if(r)r.onsuccess=()=>{out=r.result;};
  t.oncomplete=()=>res(out); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error||new Error('Storage transaction aborted'));});}
 const lsGet=k=>{try{const v=localStorage.getItem(LSP+k); return v==null?undefined:JSON.parse(v);}catch(_){return undefined;}};
 const lsSet=(k,v)=>localStorage.setItem(LSP+k,JSON.stringify(v));
 async function rawSongs(){ if(mode==='idb')return (await idb('songs',false,s=>s.getAll()))||[]; return Object.values(lsGet('songs')||{}); }
 async function allSongs(){const out=[];
  for(const r of await rawSongs()){try{out.push(Song.normalize(r));}catch(e){console.warn('Skipped unreadable song',e);}}
  return out.sort((a,b)=>a.title.localeCompare(b.title));}
 async function putSongs(list){
  if(mode==='idb')return idb('songs',true,s=>{list.forEach(x=>s.put(x));});
  const m=lsGet('songs')||{}; list.forEach(x=>{m[x.id]=x;}); lsSet('songs',m);}
 const putSong=s=>putSongs([s]);
 async function deleteSong(id){
  if(mode==='idb')return idb('songs',true,s=>{s.delete(id);});
  const m=lsGet('songs')||{}; delete m[id]; lsSet('songs',m);}
 async function replaceAll(list){
  if(mode==='idb')return idb('songs',true,s=>{s.clear(); list.forEach(x=>s.put(x));});
  const m={}; list.forEach(x=>{m[x.id]=x;}); lsSet('songs',m);}
 async function kvGet(k){ if(mode==='idb')return idb('kv',false,s=>s.get(k)); return lsGet('kv:'+k); }
 async function kvSet(k,v){ if(mode==='idb')return idb('kv',true,s=>{s.put(v,k);}); lsSet('kv:'+k,v); }
 async function loadSettings(){const s=await kvGet('settings'); return {...Settings.defaults(),...((s&&typeof s==='object')?s:{})};}
 const saveSettings=s=>kvSet('settings',s);
 async function init(){
  await openDb(); let persisted=false;
  try{if(navigator.storage&&navigator.storage.persist)persisted=await navigator.storage.persist();}catch(_){}
  if(!(await kvGet('seeded'))){ if(!(await rawSongs()).length)await putSongs(starterSongs()); await kvSet('seeded',true); }
  return {mode,persisted};
 }
 return {init,allSongs,putSong,putSongs,deleteSong,replaceAll,kvGet,kvSet,loadSettings,saveSettings,get mode(){return mode;}};
})();