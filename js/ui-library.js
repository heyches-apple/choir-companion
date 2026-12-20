'use strict';
/* ui-library.js — Song Library list (search, multi-select → share) and Song screen
   (play part / selected / chord / arpeggio, transpose audition D-010, count-in, edit, duplicate, share, delete D-011). */
const Lib={
 filtered(){
  const q=App.query.trim().toLowerCase(); if(!q)return App.songs;
  return App.songs.filter(s=>(s.title+' '+s.composer+' '+s.arranger+' '+s.tags.join(' ')).toLowerCase().indexOf(q)>=0);
 },
 row(s){
  const sel=App.sel.has(s.id);
  const meta=Song.meter(s)+(s.tempoBpm?' · '+s.tempoBpm+' BPM':'')+(s.referenceKey?' · Key '+s.referenceKey:'')+(s.countIn.pickupBeats?' · pickup':'');
  const parts=Song.enabledParts(s).map(p=>esc(p.label)+' '+esc(App.spell(p.midiNote,s.referenceKey))).join(' · ');
  return '<li><button class="songrow'+(sel?' sel':'')+'" data-id="'+esc(s.id)+'">'+
   (App.selectMode?'<span class="chk">'+(sel?'☑':'☐')+'</span>':'')+
   '<span class="st">'+esc(s.title)+'</span><span class="meta">'+esc(meta)+'</span><span class="pl">'+parts+'</span></button></li>';
 },
 list(){
  const ul=$('#songList'); if(!ul)return; const v=Lib.filtered();
  ul.innerHTML=v.length?v.map(Lib.row).join(''):
   '<li class="empty">'+(App.songs.length?'No songs match “'+esc(App.query)+'”.':'No songs yet. Tap ＋ New, or use ☰ → Import / paste songs.')+'</li>';
 }
};

App.register('library',{root:true,tab:'library',title:'Songs',
 render(el){
  const bar=App.selectMode
   ?'<button class="btn sm primary" data-act="sharesel">⇪ Share selected ('+App.sel.size+')</button><button class="btn sm" data-act="all">Select all / none</button><button class="btn sm" data-act="done">Done</button>'
   :'<button class="btn sm" data-act="select">Select songs to share…</button>';
  el.innerHTML='<div class="toolbar"><input id="q" type="search" placeholder="Search title, composer, tag" aria-label="Search songs" value="'+esc(App.query)+'">'+
   '<button class="btn primary" data-act="new">＋ New</button></div><div class="toolbar">'+bar+'</div><ul id="songList" class="songs"></ul>';
  Lib.list();
  $('#q',el).oninput=e=>{App.query=e.target.value;Lib.list();};
  el.onclick=e=>{
   const a=e.target.closest('[data-act]'), row=e.target.closest('[data-id]');
   if(a){const act=a.dataset.act;
    if(act==='new')App.go('edit',null);
    else if(act==='select'){App.selectMode=true;App.sel.clear();App.render(true);}
    else if(act==='done'){App.selectMode=false;App.sel.clear();App.render(true);}
    else if(act==='all'){const vis=Lib.filtered(), all=vis.length&&vis.every(s=>App.sel.has(s.id));
     vis.forEach(s=>{if(all)App.sel.delete(s.id);else App.sel.add(s.id);}); App.render(true);}
    else if(act==='sharesel'){if(!App.sel.size){App.toast('Select at least one song.');return;} App.go('share',Array.from(App.sel));}
    return;}
   if(row){const id=row.dataset.id;
    if(App.selectMode){if(App.sel.has(id))App.sel.delete(id);else App.sel.add(id); App.render(true);}
    else App.go('song',id);}
  };
 }
});

/* ---------- Song screen ---------- */
const SV={id:null,trans:0,selMode:false,sel:new Set()};
function svOrder(parts){
 const ps=parts.slice(), o=App.settings.arpOrder;
 if(o==='low-high')ps.sort((a,b)=>a.midiNote-b.midiNote); else if(o==='high-low')ps.sort((a,b)=>b.midiNote-a.midiNote);
 return ps;
}
App.register('song',{tab:'library',
 title(id){const s=App.song(id);return s?s.title:'Song';},
 render(el,id){
  const s0=App.song(id);
  if(!s0){el.innerHTML='<p class="empty">This song no longer exists.</p><button class="btn" data-act="lib">Back to songs</button>';
   el.onclick=()=>App.go('library');return;}
  if(SV.id!==id){SV.id=id;SV.trans=0;SV.selMode=false;SV.sel=new Set();}
  const rng=Song.transposeRange(s0); SV.trans=clamp(SV.trans,-rng.down,rng.up);
  const s=SV.trans?Song.transposed(s0,SV.trans):s0, parts=Song.enabledParts(s), tr=SV.trans;
  const trTxt=(tr>0?'+':'')+tr;
  const chips=(s.referenceKey?'<span class="chip">Key '+esc(s.referenceKey)+'</span>':'')+
   '<span class="chip">'+esc(Song.meter(s))+'</span>'+
   (s.tempoBpm?'<span class="chip">♩ = '+s.tempoBpm+'</span>':'<span class="chip">tempo not set</span>')+
   '<span class="chip">'+(s.countIn.pickupBeats?'pickup '+s.countIn.pickupBeats:'no pickup')+'</span>';
  const btns=parts.map(p=>{const on=SV.sel.has(p.id); const nm=App.spell(p.midiNote,s.referenceKey);
   return '<button class="part'+(on?' sel':'')+'" data-pid="'+esc(p.id)+'" aria-label="'+esc(p.label+' '+nm)+'">'+
    '<span class="pl">'+esc(p.label)+'</span><span class="pn">'+esc(nm)+'</span>'+
    (SV.selMode?'<span class="chk">'+(on?'☑':'☐')+'</span>':'')+'</button>';}).join('');
  const meta=[['Composer',s.composer],['Arranger',s.arranger],['Source',s.source]].filter(x=>x[1])
   .map(x=>'<div><span class="hint">'+x[0]+':</span> '+esc(x[1])+'</div>').join('')+
   (s.tags.length?'<div class="hint">Tags: '+esc(s.tags.join(', '))+'</div>':'')+(s.notes?'<p class="pre">'+esc(s.notes)+'</p>':'');
  el.innerHTML='<div class="songhead"><h2>'+esc(s.title)+'</h2><div class="chips">'+chips+'</div>'+
   (tr?'<p class="warn">Auditioning '+trTxt+' semitone'+(Math.abs(tr)===1?'':'s')+' — NOT saved.</p>':'')+'</div>'+
   (parts.length?'<div class="parts">'+btns+'</div>':'<p class="warn">All parts are turned off. Tap Edit to enable some.</p>')+
   '<div class="actions"><button class="btn big primary" data-act="chord">▶ Play chord</button><button class="btn big" data-act="arp">Arpeggio</button></div>'+
   '<div class="actions3"><button class="btn sm'+(SV.selMode?' on':'')+'" data-act="selmode">'+(SV.selMode?'Selecting… (tap parts)':'Select parts')+'</button>'+
   (SV.selMode?'<button class="btn sm primary" data-act="playsel"'+(SV.sel.size?'':' disabled')+'>▶ Play selected ('+SV.sel.size+')</button>':'')+
   '<button class="btn sm" data-act="stop">■ Stop sound</button></div>'+
   '<button class="btn huge accent" data-act="count">♩ Count-In'+(s.tempoBpm?' · '+s.tempoBpm+' BPM':'')+'</button>'+
   '<div class="card"><h3>Transpose</h3><div class="trow"><button class="btn sq" data-act="tdown"'+(tr<=-rng.down?' disabled':'')+' aria-label="Down a semitone">−</button>'+
   '<span class="tval">'+trTxt+'</span><button class="btn sq" data-act="tup"'+(tr>=rng.up?' disabled':'')+' aria-label="Up a semitone">+</button>'+
   '<span class="hint">semitones · intervals between parts are kept</span></div>'+
   (tr?'<div class="actions"><button class="btn sm" data-act="treset">Reset</button><button class="btn sm primary" data-act="tnew">Save as new song</button><button class="btn sm danger" data-act="tover">Overwrite this song</button></div>':'')+'</div>'+
   '<div class="actions"><button class="btn" data-act="edit">✎ Edit</button><button class="btn" data-act="dup">Duplicate</button><button class="btn" data-act="share">⇪ Share</button><button class="btn danger" data-act="del">Delete</button></div>'+
   (meta?'<div class="card">'+meta+'</div>':'');

  const partEl=p=>$$('.part',el).find(b=>b.dataset.pid===p.id);
  el.onclick=async e=>{
   const pb=e.target.closest('.part');
   if(pb){const p=parts.find(x=>x.id===pb.dataset.pid); if(!p)return;
    if(SV.selMode){if(SV.sel.has(p.id))SV.sel.delete(p.id);else SV.sel.add(p.id); App.render(true);}
    else{App.safe(()=>AudioEngine.play(p.midiNote,{dur:App.settings.noteDur})); App.flash(pb);}
    return;}
   const a=e.target.closest('[data-act]'); if(!a)return; const act=a.dataset.act;
   if(act==='chord'){if(!parts.length)return; App.safe(()=>AudioEngine.chord(parts.map(p=>p.midiNote),App.settings.noteDur+1)); parts.forEach(p=>App.flash(partEl(p),400));}
   else if(act==='arp'){if(!parts.length)return; const ord=svOrder(parts), gap=Number(App.settings.seqGap)||0.7;
    App.safe(()=>AudioEngine.sequence(ord.map(p=>p.midiNote),gap,App.settings.noteDur,App.settings.arpSustain));
    ord.forEach((p,i)=>setTimeout(()=>App.flash(partEl(p),Math.min(400,gap*900)),i*gap*1000+20));} /* visual only; audio is clock-scheduled */
   else if(act==='selmode'){SV.selMode=!SV.selMode; if(!SV.selMode)SV.sel.clear(); App.render(true);}
   else if(act==='playsel'){const ps=parts.filter(p=>SV.sel.has(p.id)); if(!ps.length)return;
    App.safe(()=>AudioEngine.chord(ps.map(p=>p.midiNote),App.settings.noteDur+1)); ps.forEach(p=>App.flash(partEl(p),400));}
   else if(act==='stop'){AudioEngine.stopAll(); if(window.CountRunner)CountRunner.stop();}
   else if(act==='count'){if(typeof App.startCountIn==='function')App.startCountIn(s); else App.toast('Count-in screen not installed yet (js/ui-countin.js pending).');}
   else if(act==='tup'||act==='tdown'){SV.trans+=act==='tup'?1:-1; App.render(true);
    const ps=Song.enabledParts(SV.trans?Song.transposed(s0,SV.trans):s0); if(ps.length)App.safe(()=>AudioEngine.chord(ps.map(p=>p.midiNote),1.5));}
   else if(act==='treset'){SV.trans=0; App.render(true);}
   else if(act==='tnew'){const t=Song.transposed(s0,SV.trans);
    const c=Song.duplicate(t,s0.title+' ('+(t.referenceKey?'in '+t.referenceKey:trTxt)+')');
    try{await App.saveSong(c);}catch(_){return;} SV.trans=0; App.go('song',c.id,{replace:true}); App.toast('Saved as a new song. The original is unchanged.');}
   else if(act==='tover'){
    if(!confirm('Permanently change the saved pitches of “'+s0.title+'” by '+trTxt+' semitones?\n\nTip: “Save as new song” keeps the original.'))return;
    const t=Song.transposed(s0,SV.trans); try{await App.saveSong(t);}catch(_){return;} SV.trans=0; App.render(true); App.toast('Song updated.');}
   else if(act==='edit')App.go('edit',id);
   else if(act==='dup'){const c=Song.duplicate(s0); try{await App.saveSong(c);}catch(_){return;} App.go('song',c.id,{replace:true}); App.toast('Duplicated. You are now viewing the copy.');}
   else if(act==='share')App.go('share',[id]);
   else if(act==='del'){if(!confirm('Delete “'+s0.title+'”? You can undo for a few seconds.'))return;
    await App.deleteSong(id); App.go('library',null,{force:true});}
  };
 }
});