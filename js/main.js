'use strict';
/* main.js — boot sequence + service-worker registration. Loaded LAST.
   SW is skipped on localhost (so development edits are never hidden by the cache) unless the URL has ?sw. */
(async function boot(){
 const el=$('#view');
 try{
  App.storeInfo=await Store.init();
  App.settings=await Store.loadSettings();
  AudioEngine.configure(App.settings);
  App.songs=await Store.allSongs();
  App.initShell();
  const q=new URLSearchParams(location.search);
  App.go(q.has('test')&&App.views.tests?'tests':'library');
  if(App.storeInfo.mode!=='idb')App.toast('Using basic storage in this browser — export backups regularly.');
 }catch(e){
  console.error(e);
  el.innerHTML='<div class="card err"><h3>Choir Companion could not start</h3><p>'+esc(e.message)+
   '</p><p class="hint">A file may be missing or damaged (see the file list in index.html). Saved songs are not deleted by this error.</p></div>';
 }
 const local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
 if('serviceWorker' in navigator&&(!local||location.search.indexOf('sw')>=0)){
  navigator.serviceWorker.register('sw.js').catch(err=>console.warn('Offline cache not installed yet:',err));
 }
})();