'use strict';
/* ui-pages.js — Settings, Help, About (renders #project-memory), Self-tests (uses Tests.run from tests.js), Warm-Ups preview (D-020). */
function pgOpts(list,cur){return list.map(x=>'<option value="'+esc(x[0])+'"'+(String(x[0])===String(cur)?' selected':'')+'>'+esc(x[1])+'</option>').join('');}

/* ---------- settings ---------- */
App.register('settings',{tab:'library',title:'Settings',
 render(el){const s=App.settings, si=App.storeInfo||{};
  el.innerHTML='<h3>Notes &amp; sound</h3>'+
   '<label>Note spelling<select data-s="spelling">'+pgOpts([['auto','Automatic (from the song key)'],['sharps','Always sharps ♯'],['flats','Always flats ♭']],s.spelling)+'</select></label>'+
   '<label>Pitch sound<select data-s="instrument">'+pgOpts([['piano','Piano-like'],['tone','Pure reference tone']],s.instrument)+'</select></label>'+
   '<label>Volume<input type="range" data-s="volume" data-num min="0.1" max="1" step="0.05" value="'+s.volume+'"></label>'+
   '<label>Tuning: A4 = <b id="a4v">'+s.a4+'</b> Hz<input type="range" data-s="a4" data-num min="415" max="466" step="1" value="'+s.a4+'"></label>'+
   '<label>Note length (seconds)<select data-s="noteDur" data-num>'+pgOpts([[1.5,'1.5'],[2.5,'2.5'],[4,'4'],[6,'6']],s.noteDur)+'</select></label>'+
   '<h3>Arpeggio</h3>'+
   '<label>Order<select data-s="arpOrder">'+pgOpts([['low-high','Low to high (bass first)'],['high-low','High to low'],['as-listed','As listed in the song']],s.arpOrder)+'</select></label>'+
   '<label>Gap between notes (seconds)<select data-s="seqGap" data-num>'+pgOpts([[0.3,'0.3'],[0.5,'0.5'],[0.7,'0.7'],[1,'1.0'],[1.5,'1.5']],s.seqGap)+'</select></label>'+
   '<label class="tog"><input type="checkbox" data-s="arpSustain"'+(s.arpSustain?' checked':'')+'> Keep earlier notes ringing (builds the chord)</label>'+
   '<h3>Piano</h3><label class="tog"><input type="checkbox" data-s="showLabels"'+(s.showLabels?' checked':'')+'> Show note names on keys</label>'+
   '<h3>Defaults for new songs</h3>'+
   '<label>Tempo (BPM)<input type="number" inputmode="numeric" data-s="defaultBpm" data-num min="20" max="400" value="'+s.defaultBpm+'"></label>'+
   '<label>Count-in sound<select data-s="countSound">'+pgOpts([['woodblock','Woodblock'],['click','Click'],['muted','Muted click'],['tone','Pitched tone']],s.countSound)+'</select></label>'+
   '<div class="actions"><button class="btn" data-act="test">▶ Test sound (A4)</button><button class="btn" data-act="reset">Reset settings</button></div>'+
   '<p class="hint">Storage: '+(si.mode==='idb'?'IndexedDB':'basic (localStorage)')+(si.persisted?' · protected from automatic clearing':' · not protected — install to Home Screen and keep backups')+'</p>';
  el.oninput=e=>{const t=e.target;
   if(t.dataset.s==='a4')$('#a4v').textContent=t.value;
   if(t.dataset.s==='volume')AudioEngine.configure({volume:Number(t.value)});};
  el.onchange=e=>{const t=e.target,k=t.dataset.s; if(!k)return;
   let v=t.type==='checkbox'?t.checked:t.value; if(t.hasAttribute('data-num'))v=Number(v);
   if(k==='defaultBpm')v=clamp(Math.round(v)||80,20,400);
   const patch={}; patch[k]=v; App.saveSettings(patch);};
  el.onclick=async e=>{const a=e.target.closest('[data-act]'); if(!a)return;
   if(a.dataset.act==='test')App.safe(()=>AudioEngine.play(69,{dur:1.5}));
   else if(a.dataset.act==='reset'&&confirm('Reset all settings to their defaults? Songs are not affected.')){await App.saveSettings(Settings.defaults()); App.render(true);}};
 }});

/* ---------- help ---------- */
App.register('help',{tab:'library',title:'Help',
 render(el){el.onclick=null;
  el.innerHTML='<div class="card"><h3>Install on iPhone</h3><ol>'+
   '<li>Open the app’s web address in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (square with an arrow).</li>'+
   '<li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open it once from the new icon while online. After that it works without internet.</li></ol></div>'+
   '<div class="card"><h3>In rehearsal</h3><ul>'+
   '<li>Tap a song, then tap a voice part to hear its starting note.</li>'+
   '<li><b>Play chord</b> plays all parts together. <b>Arpeggio</b> plays them one after another.</li>'+
   '<li><b>Select parts</b> lets you choose a few parts and play them together.</li>'+
   '<li><b>♩ Count-In</b> counts the choir in. Orange = strong cue, purple = pickup, green SING = the choir enters.</li>'+
   '<li><b>Transpose</b> ± lets you try another key. Nothing is saved unless you choose Save as new or Overwrite.</li></ul></div>'+
   '<div class="card"><h3>Sharing &amp; backups</h3><p><b>Share</b> (⇪) creates a text message with your songs. The receiver uses ☰ → Import / paste songs. <b>Backup</b> (☰ → Backup &amp; restore) saves everything to a file for safekeeping. Export a backup regularly.</p></div>'+
   '<div class="card"><h3>If there is no sound</h3><ul><li>Check the volume and the ring/silent switch (on some iOS versions the silent switch mutes the app).</li>'+
   '<li>If a yellow “Sound was paused” bar appears, tap it.</li><li>Sound stops when you leave the app or lock the phone. That is an iPhone limitation.</li></ul></div>';}});

/* ---------- about ---------- */
App.register('about',{tab:'library',title:'About',
 render(el){el.onclick=null; const mem=$('#project-memory'), si=App.storeInfo||{};
  el.innerHTML='<div class="card"><h2>Choir Companion</h2><p>Version '+esc(APP_VERSION)+' · '+App.songs.length+' songs · storage: '+esc(si.mode||'?')+'</p>'+
   '<p>A rehearsal aid for choir conductors: starting pitches, count-ins and a reference piano. No account, no ads, works offline. Your songs stay on this device.</p></div>'+
   '<h3>Project status (for developers)</h3><pre class="mem">'+esc(mem?mem.textContent.trim():'Project memory not found.')+'</pre>';}});

/* ---------- self-tests ---------- */
App.register('tests',{tab:'library',title:'Self-tests',
 render(el){
  if(!window.Tests||typeof Tests.run!=='function'){el.innerHTML='<p class="warn">js/tests.js is not installed yet.</p>'; el.onclick=null; return;}
  let res; try{res=Tests.run();}catch(e){res=[{name:'Test runner crashed',pass:false,msg:e.message}];}
  const fail=res.filter(r=>!r.pass);
  el.innerHTML='<p class="'+(fail.length?'err':'ok')+'"><b>'+(res.length-fail.length)+' / '+res.length+' passed</b></p>'+
   '<button class="btn sm" data-act="copy">Copy results</button><ul class="res">'+
   fail.concat(res.filter(r=>r.pass)).map(r=>'<li class="'+(r.pass?'p':'f')+'">'+(r.pass?'✓ ':'✗ ')+esc(r.name)+(r.msg?' — '+esc(r.msg):'')+'</li>').join('')+'</ul>';
  el.onclick=e=>{if(!e.target.closest('[data-act]'))return;
   const txt='Choir Companion '+APP_VERSION+' self-tests '+new Date().toISOString()+'\n'+navigator.userAgent+'\n'+res.map(r=>(r.pass?'PASS ':'FAIL ')+r.name+(r.msg?' — '+r.msg:'')).join('\n');
   if(navigator.clipboard)navigator.clipboard.writeText(txt).then(()=>App.toast('Results copied.'),()=>App.toast('Copy blocked.'));};
 }});

/* ---------- warm-ups preview (Milestone 8 placeholder that is genuinely usable) ---------- */
const WU={pat:'scale5',start:60,bpm:100,raf:0,ev:null};
const WU_PATS={
 scale5:{name:'5-note scale (1-2-3-4-5-4-3-2-1)',st:[0,2,4,5,7,5,4,2,0],sy:['Do','Re','Mi','Fa','Sol','Fa','Mi','Re','Do']},
 scale8:{name:'Major scale up and down',st:[0,2,4,5,7,9,11,12,11,9,7,5,4,2,0],sy:['Do','Re','Mi','Fa','Sol','La','Ti','Do','Ti','La','Sol','Fa','Mi','Re','Do']},
 arp:{name:'Major arpeggio (1-3-5-8-5-3-1)',st:[0,4,7,12,7,4,0],sy:['Do','Mi','Sol','Do','Sol','Mi','Do']},
 minor5:{name:'Minor 5-note scale',st:[0,2,3,5,7,5,3,2,0],sy:['La','Ti','Do','Re','Mi','Re','Do','Ti','La']}};
function wuStop(){cancelAnimationFrame(WU.raf); WU.ev=null; AudioEngine.stopAll(); const d=$('#wuNow'); if(d)d.innerHTML='&nbsp;';}
function wuPlay(){
 wuStop(); const p=WU_PATS[WU.pat], ctx=AudioEngine.ensure(), beat=60/WU.bpm, t0=ctx.currentTime+0.1, start=t0+beat*2;
 const minor=WU.pat==='minor5'; [0,minor?3:4,7].forEach(s=>AudioEngine.play(WU.start+s,{when:t0,dur:beat*1.8,vel:0.45,key:'wc'+s}));
 const ev=p.st.map((s,i)=>({t:start+i*beat,m:WU.start+s,sy:p.sy[i]})).filter(e=>Pitch.inRange(e.m));
 ev.forEach((e,i)=>AudioEngine.play(e.m,{when:e.t,dur:beat*0.95,key:'w'+i}));
 WU.ev=ev;
 const tick=()=>{if(WU.ev!==ev)return; const now=ctx.currentTime-(ctx.outputLatency||0); let cur=null;
  for(const e of ev){if(e.t<=now)cur=e; else break;}
  const d=$('#wuNow'); if(d)d.innerHTML=cur?esc(cur.sy)+'<small>'+esc(App.spell(cur.m))+'</small>':(now<start?'Listen…':'&nbsp;');
  if(!ev.length||now>ev[ev.length-1].t+beat){WU.ev=null; if(d)d.innerHTML='&nbsp;'; return;}
  WU.raf=requestAnimationFrame(tick);};
 tick();
}
App.register('warmups',{root:true,tab:'warmups',title:'Warm-Ups',
 unmount:wuStop,
 render(el){
  const starts=[]; for(let m=79;m>=36;m--)starts.push([m,App.spell(m)+(m===60?' (middle C)':'')]);
  el.innerHTML='<p class="warn">Preview — the full warm-up builder (custom exercises, ranges, repetitions, saved sets) is planned for a later version.</p>'+
   '<label>Exercise<select data-w="pat">'+pgOpts(Object.keys(WU_PATS).map(k=>[k,WU_PATS[k].name]),WU.pat)+'</select></label>'+
   '<div class="grid2"><label>Starting note<select data-w="start">'+pgOpts(starts,WU.start)+'</select></label>'+
   '<label>Tempo<select data-w="bpm">'+pgOpts([[60,'60'],[80,'80'],[100,'100'],[120,'120'],[140,'140']],WU.bpm)+'</select></label></div>'+
   '<div class="wdisp" id="wuNow" aria-live="polite">&nbsp;</div>'+
   '<div class="actions"><button class="btn big primary" data-act="play">▶ Play</button><button class="btn big" data-act="stop">■ Stop</button></div>'+
   '<div class="actions"><button class="btn" data-act="down">↓ Half step &amp; play</button><button class="btn" data-act="up">↑ Half step &amp; play</button></div>'+
   '<p class="hint">A starting chord sounds first, then the pattern. The syllable shows each note as it plays.</p>';
  el.onchange=e=>{const k=e.target.dataset.w; if(!k)return; WU[k]=k==='pat'?e.target.value:Number(e.target.value);};
  el.onclick=e=>{const a=e.target.closest('[data-act]'); if(!a)return; const act=a.dataset.act;
   if(act==='play')App.safe(wuPlay);
   else if(act==='stop')wuStop();
   else{WU.start=clamp(WU.start+(act==='up'?1:-1),36,79); App.render(true); App.safe(wuPlay);}};
 }});