/* sw.js — offline cache. BUMP CACHE ON EVERY RELEASE (D-012). ASSETS must list every app file. */
const CACHE='choir-companion-v0.3.2';
const ASSETS=['./','index.html','styles.css','manifest.webmanifest','icon.svg',
 'js/core.js','js/share.js','js/store.js','js/audio.js',
 'js/ui-core.js','js/ui-library.js','js/ui-editor.js','js/ui-countin.js','js/ui-piano.js','js/ui-data.js','js/ui-pages.js',
 'js/tests.js','js/main.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
 const req=e.request; if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 e.respondWith(caches.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).then(res=>{
  if(res&&res.ok){const copy=res.clone(); caches.open(CACHE).then(c=>c.put(req,copy));} return res;
 }).catch(()=>req.mode==='navigate'?caches.match('index.html'):Response.error())));
});