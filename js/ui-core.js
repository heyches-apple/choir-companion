'use strict';
/* ui-core.js — App shell: state, routing, tabs, menu, back, toast/undo, audio-resume banner, shared UI helpers.
   Depends on core.js, store.js, audio.js. Views register via App.register(name, view) in later ui-*.js files.
   VIEW CONTRACT: {root:bool (tab page), tab:'library'|'piano'|'count'|'warmups', title:string|fn(param),
                   render(el,param) (assign el.onclick/oninput/onchange — never addEventListener on el),
                   leave()?: return false to block navigation, unmount()?}
   ROUTES: library, song(id), edit(id|null) [ui-library/ui-editor]; count [ui-countin]; piano [ui-piano];
           share(ids[]), shareall, import, backup [ui-data]; settings, help, about, tests, warmups [ui-pages].
   CROSS-FILE HOOK (defined in ui-countin.js): App.startCountIn(songLike) — songLike needs timeSignature, tempoBpm, countIn. */
const App={songs:[],settings:Settings.defaults(),storeInfo:null,route:null,param:null,stack:[],views:{},
 mounted:false,dirty:false,query:'',selectMode:false,sel:new Set(),audioWasRunning:false};

App.register=function(name,view){App.views[name]=view;};
App.song=function(id){return App.songs.find(s=>s.id===id)||null;};
App.spell=function(m,key){return Pitch.pretty(Pitch.name(m,App.settings.spelling,key||''));};
App.sortSongs=function(){App.songs.sort((a,b)=>a.title.localeCompare(b.title));};
App.safe=function(fn){try{return fn();}catch(e){console.error(e);App.toast('Sound problem: '+e.message);}};
App.flash=function(el,ms){if(!el)return;el.classList.add('flash');setTimeout(()=>el.classList.remove('flash'),ms||180);};

/* ---------- data helpers (memory + Store kept in step) ---------- */
App.saveSong=async function(s){
 s.updatedAt=new Date().toISOString();
 const i=App.songs.findIndex(x=>x.id===s.id); if(i>=0)App.songs[i]=s; else App.songs.push(s); App.sortSongs();
 try{await Store.putSong(s);}catch(e){console.error(e);App.toast('Could not save on this device: '+e.message+' — export a backup.');throw e;}
 return s;
};
App.saveSongs=async function(list){
 list.forEach(s=>{const i=App.songs.findIndex(x=>x.id===s.id); if(i>=0)App.songs[i]=s; else App.songs.push(s);}); App.sortSongs();
 await Store.putSongs(list);
};
App.deleteSong=async function(id){
 const s=App.song(id); if(!s)return;
 App.songs=App.songs.filter(x=>x.id!==id); App.sel.delete(id);
 try{await Store.deleteSong(id);}catch(e){App.songs.push(s);App.sortSongs();App.toast('Could not delete: '+e.message);return;}
 App.toast('Deleted “'+s.title+'”','Undo',async()=>{
  App.songs.push(s);App.sortSongs();
  try{await Store.putSong(s);App.toast('Restored “'+s.title+'”');}catch(e){App.toast('Undo failed: '+e.message);}
  App.render(true);
 },7000);
};
App.saveSettings=async function(patch){
 Object.assign(App.settings,patch); AudioEngine.configure(App.settings);
 try{await Store.saveSettings(App.settings);}catch(e){App.toast('Settings not saved: '+e.message);}
};

/* ---------- toast with optional Undo ---------- */
let _toastTimer=0;
App.toast=function(msg,actLabel,actFn,ms){
 const t=$('#toast'); clearTimeout(_toastTimer);
 t.innerHTML='<span>'+esc(msg)+'</span>'+(actFn?'<button type="button">'+esc(actLabel||'Undo')+'</button>':'');
 t.hidden=false;
 if(actFn)t.querySelector('button').onclick=()=>{t.hidden=true;clearTimeout(_toastTimer);actFn();};
 _toastTimer=setTimeout(()=>{t.hidden=true;},ms||(actFn?7000:2600));
};

/* ---------- routing ---------- */
function _closeMenu(){const m=$('#menu'); if(m)m.hidden=true;}
App.go=function(route,param,opt){
 opt=opt||{}; const v=App.views[route];
 if(!v){_closeMenu();App.toast('That screen is not available yet in this build.');return false;}
 const cur=App.views[App.route];
 if(App.mounted&&cur&&!opt.force&&cur.leave&&cur.leave()===false)return false;
 if(App.mounted&&cur&&cur.unmount){try{cur.unmount();}catch(e){console.error(e);}}
 if(v.root)App.stack=[];
 else if(App.mounted&&!opt.noPush&&!opt.replace)App.stack.push({route:App.route,param:App.param});
 App.route=route; App.param=param; App.dirty=false; _closeMenu(); App.render(false);
 return true;
};
App.back=function(){
 if(!App.stack.length){const v=App.views[App.route]||{}; return App.go(v.tab||'library');}
 const p=App.stack[App.stack.length-1];
 if(App.go(p.route,p.param,{noPush:true}))App.stack.pop();
};
/* render(keepScroll): re-renders the current view (also used after data changes). */
App.render=function(keepScroll){
 const v=App.views[App.route], el=$('#view'); if(!v)return;
 const top=el.scrollTop;
 $('#title').textContent=(typeof v.title==='function'?v.title(App.param):v.title)||'Choir Companion';
 $('#backBtn').hidden=!!v.root;
 $$('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===(v.tab||App.route)));
 el.onclick=null; el.oninput=null; el.onchange=null;
 try{v.render(el,App.param); App.mounted=true;}
 catch(e){console.error(e); el.innerHTML='<div class="card err"><h3>Something went wrong on this screen</h3><p>'+esc(e.message)+'</p><p class="hint">Your songs are safe. Try another tab, or reload.</p></div>'; App.mounted=true;}
 el.scrollTop=keepScroll?top:0;
};

/* ---------- shell wiring (called once by main.js) ---------- */
App.updateBanner=function(){
 const st=AudioEngine.state();
 $('#audioBanner').hidden=document.hidden||!App.audioWasRunning||st==='running'||st==='none';
};
App.initShell=function(){
 $$('.tabs button').forEach(b=>{b.onclick=()=>App.go(b.dataset.tab);});
 $('#backBtn').onclick=()=>App.back();
 $('#menuBtn').onclick=()=>{const m=$('#menu'); m.hidden=!m.hidden;};
 $('#menu').onclick=e=>{
  const b=e.target.closest('button');
  if(e.target.id==='menu'||(b&&b.hasAttribute('data-close'))){_closeMenu();return;}
  if(b&&b.dataset.go){_closeMenu();App.go(b.dataset.go);}
 };
 $('#audioBanner').onclick=()=>{try{AudioEngine.resume().then(App.updateBanner,App.updateBanner);}catch(e){App.toast(e.message);}};
 AudioEngine.onState(st=>{if(st==='running')App.audioWasRunning=true; App.updateBanner();});
 document.addEventListener('visibilitychange',App.updateBanner);
 /* iOS: any tap counts as the gesture that unlocks audio, so the first note plays without delay. */
 const unlock=()=>{try{AudioEngine.ensure();}catch(_){}};
 document.addEventListener('touchend',unlock,{passive:true});
 document.addEventListener('click',unlock);
 window.addEventListener('beforeunload',e=>{if(App.dirty){e.preventDefault();e.returnValue='';}});
};