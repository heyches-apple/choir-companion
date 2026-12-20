'use strict';
/* ui-editor.js — create/edit song: title, meter, tempo, key, voice parts (rename/add/remove/enable/reorder/pitch),
   count-in options with live pattern preview, optional metadata. Draft is a deep copy; nothing is saved until Save.
   Unsaved-change warning via leave() + App.dirty. */
const Editor={draft:null,isNew:false};
function edOpts(list,cur){return list.map(x=>'<option value="'+esc(x[0])+'"'+(String(x[0])===String(cur)?' selected':'')+'>'+esc(x[1])+'</option>').join('');}
function edPitchOpts(cur,key){let h='';
 for(let m=108;m>=21;m--)h+='<option value="'+m+'"'+(m===cur?' selected':'')+'>'+esc(App.spell(m,key))+(m===60?'  (middle C)':'')+'</option>';
 return h;}
function edTog(cf,label,on){return '<label class="tog"><input type="checkbox" data-cf="'+cf+'"'+(on?' checked':'')+'> '+esc(label)+'</label>';}
function edBpb(){const d=Editor.draft;return CountIn.beatsPerBar(d.timeSignature,d.countIn);}
function edClamp(){const c=Editor.draft.countIn,b=edBpb(); if(c.pickupBeats>b-1)c.pickupBeats=Math.max(0,b-1);}
function edPattern(){
 const el=$('#pat'); if(!el||!Editor.draft)return; const d=Editor.draft;
 try{const p=CountIn.build(d.timeSignature,d.tempoBpm||App.settings.defaultBpm,d.countIn);
  el.innerHTML=CountIn.describe(p)+'<div class="hint">'+
   (p.compound?'Compound meter: '+p.beatsPerBar+' dotted-quarter beats per bar. ':'')+
   (p.pickup?'Purple = pickup beat(s); the choir enters on SING (next downbeat). ':'')+
   (d.countIn.cueAccent?'Orange = strong cue.':'')+'</div>';}
 catch(e){el.textContent='Pattern unavailable: '+e.message;}
}
function edUpdate(t,isChange){
 const d=Editor.draft; if(!d)return; let rer=false;
 if(t.dataset.f){const f=t.dataset.f,v=t.value;
  if(f==='title')d.title=v;
  else if(f==='num'){d.timeSignature.numerator=parseInt(v,10);rer=true;}
  else if(f==='den'){d.timeSignature.denominator=parseInt(v,10);rer=true;}
  else if(f==='tempo')d.tempoBpm=v===''?null:Number(v);
  else if(f==='key'){d.referenceKey=v;rer=true;}
  else if(f==='tags')d.tags=v.split(',').map(x=>x.trim()).filter(Boolean);
  else d[f]=v;
 }else if(t.dataset.pf){const p=d.parts[parseInt(t.dataset.i,10)]; if(!p)return; const f=t.dataset.pf;
  if(f==='label')p.label=t.value;
  else if(f==='midi'){p.midiNote=parseInt(t.value,10); if(isChange)App.safe(()=>AudioEngine.play(p.midiNote,{dur:1.2}));}
  else if(f==='enabled'){p.enabled=t.checked;rer=true;}
 }else if(t.dataset.cf){const c=d.countIn,f=t.dataset.cf;
  if(t.type==='checkbox'){
   if(f==='entrySound')c.entrySound=t.checked?'click':'none';
   else if(f==='compoundFeel'){c.compoundFeel=t.checked?'eighths':'auto';rer=true;}
   else c[f]=t.checked;}
  else if(f==='bars'||f==='pickupBeats'){c[f]=parseInt(t.value,10)||0; if(f==='bars')rer=true;}
  else c[f]=t.value;
 }else return;
 App.dirty=true; edClamp(); edPattern(); if(rer&&isChange)App.render(true);
}

App.register('edit',{tab:'library',
 title(id){return id?'Edit song':'New song';},
 leave(){return !App.dirty||confirm('Discard your unsaved changes to this song?');},
 unmount(){Editor.draft=null;},
 render(el,id){
  if(!Editor.draft){
   const s=id?App.song(id):null; Editor.isNew=!s;
   Editor.draft=s?clone(s):Song.create({tempoBpm:App.settings.defaultBpm,countIn:{...CountIn.defaults(),sound:App.settings.countSound||'woodblock'}});
  }
  const d=Editor.draft, ts=d.timeSignature, c=d.countIn, key=d.referenceKey, bpb=edBpb();
  const nums=[]; for(let i=1;i<=Math.max(16,ts.numerator);i++)nums.push([i,String(i)]);
  const dens=[2,4,8,16]; if(dens.indexOf(ts.denominator)<0)dens.push(ts.denominator);
  const pk=[]; for(let i=0;i<bpb;i++)pk.push([i,i?i+' beat'+(i>1?'s':''):'None']);
  const parts=d.parts.map((p,i)=>'<div class="ped'+(p.enabled?'':' off')+'">'+
   '<input data-pf="label" data-i="'+i+'" value="'+esc(p.label)+'" aria-label="Part name" maxlength="40">'+
   '<select data-pf="midi" data-i="'+i+'" aria-label="Starting pitch for '+esc(p.label)+'">'+edPitchOpts(p.midiNote,key)+'</select>'+
   '<div class="pbtns"><button class="btn sm" data-act="ptest" data-i="'+i+'" aria-label="Play">▶</button>'+
   '<button class="btn sm" data-act="pup" data-i="'+i+'"'+(i?'':' disabled')+' aria-label="Move up">↑</button>'+
   '<button class="btn sm" data-act="pdown" data-i="'+i+'"'+(i<d.parts.length-1?'':' disabled')+' aria-label="Move down">↓</button>'+
   '<label class="tog"><input type="checkbox" data-pf="enabled" data-i="'+i+'"'+(p.enabled?' checked':'')+'> On</label>'+
   '<button class="btn sm danger" data-act="pdel" data-i="'+i+'" aria-label="Remove part">✕</button></div></div>').join('');
  const compound=CountIn.isCompound(ts.numerator,ts.denominator);
  el.innerHTML=
   '<label>Title (required)<input data-f="title" value="'+esc(d.title)+'" placeholder="Song title" maxlength="200"></label>'+
   '<div class="quick">'+['2/4','3/4','4/4','6/8'].map(m=>'<button class="btn sm'+(m===ts.numerator+'/'+ts.denominator?' on':'')+'" data-meter="'+m+'">'+m+'</button>').join('')+'</div>'+
   '<div class="grid2"><label>Beats per bar<select data-f="num">'+edOpts(nums,ts.numerator)+'</select></label>'+
   '<label>Beat unit<select data-f="den">'+edOpts(dens.map(x=>[x,String(x)]),ts.denominator)+'</select></label>'+
   '<label>Tempo (BPM, optional)<input data-f="tempo" type="number" inputmode="numeric" min="20" max="400" value="'+(d.tempoBpm==null?'':d.tempoBpm)+'"></label>'+
   '<label>Key (optional)<select data-f="key"><option value="">Not set</option>'+edOpts(Pitch.KEYS.map(k=>[k,k]),key)+'</select></label></div>'+
   '<h3>Voice parts &amp; starting pitches</h3><p class="hint">Choosing a pitch plays it. Turn a part off to hide it without deleting it.</p>'+parts+
   '<button class="btn" data-act="addpart">＋ Add part</button>'+
   '<h3>Count-in</h3><div class="grid2">'+
   '<label>Bars<select data-cf="bars">'+edOpts([[1,'1 bar'],[2,'2 bars'],[3,'3 bars'],[4,'4 bars']],c.bars)+'</select></label>'+
   '<label>Pickup<select data-cf="pickupBeats">'+edOpts(pk,c.pickupBeats)+'</select></label>'+
   '<label>Sound<select data-cf="sound">'+edOpts([['woodblock','Woodblock'],['click','Click'],['muted','Muted click'],['tone','Pitched tone']],c.sound)+'</select></label>'+
   '<label>Pickup beats sound<select data-cf="pickupSound">'+edOpts([['normal','Normal'],['soft','Soft'],['silent','Silent']],c.pickupSound)+'</select></label></div>'+
   edTog('cueAccent','Strong cue on the last beat before the entry/pickup',c.cueAccent)+
   edTog('accentDownbeat','Accent the first beat of each bar',c.accentDownbeat)+
   edTog('subdivide',compound?'Subdivide (three eighths per beat)':'Subdivide (“and” between beats)',c.subdivide)+
   (compound?edTog('compoundFeel','Count every eighth note instead of dotted-quarter beats',c.compoundFeel==='eighths'):'')+
   (c.bars>=2?edTog('firstBarHalf','First bar in half-time (“1 … 2 …”)',c.firstBarHalf):'')+
   edTog('entrySound','Sound on the SING downbeat',c.entrySound==='click')+
   '<div class="pattern" id="pat"></div><button class="btn" data-act="preview">▶ Preview count-in</button>'+
   '<details class="card"><summary>More details (optional)</summary>'+
   '<label>Composer<input data-f="composer" value="'+esc(d.composer)+'"></label>'+
   '<label>Arranger<input data-f="arranger" value="'+esc(d.arranger)+'"></label>'+
   '<label>Source / reference<input data-f="source" value="'+esc(d.source)+'"></label>'+
   '<label>Tags (comma-separated)<input data-f="tags" value="'+esc(d.tags.join(', '))+'"></label>'+
   '<label>Notes<textarea data-f="notes">'+esc(d.notes)+'</textarea></label></details>'+
   '<p id="edErr" class="err" role="alert"></p>'+
   '<div class="actions"><button class="btn big primary" data-act="save">Save</button><button class="btn big" data-act="cancel">Cancel</button></div>';
  edPattern();
  el.oninput=e=>edUpdate(e.target,false);
  el.onchange=e=>edUpdate(e.target,true);
  el.onclick=async e=>{
   const m=e.target.closest('[data-meter]');
   if(m){const x=m.dataset.meter.split('/'); d.timeSignature={numerator:+x[0],denominator:+x[1]}; App.dirty=true; edClamp(); App.render(true); return;}
   const a=e.target.closest('[data-act]'); if(!a)return; const act=a.dataset.act, i=parseInt(a.dataset.i,10);
   if(act==='addpart'){const last=d.parts[d.parts.length-1];
    d.parts.push({id:uid(),label:'Part '+(d.parts.length+1),midiNote:last?clamp(last.midiNote-5,21,108):60,enabled:true}); App.dirty=true; App.render(true);}
   else if(act==='pdel'){if(d.parts.length<=1){App.toast('A song needs at least one part.');return;} d.parts.splice(i,1); App.dirty=true; App.render(true);}
   else if(act==='pup'||act==='pdown'){const j=act==='pup'?i-1:i+1; if(j<0||j>=d.parts.length)return;
    const t=d.parts[i]; d.parts[i]=d.parts[j]; d.parts[j]=t; App.dirty=true; App.render(true);}
   else if(act==='ptest'){const p=d.parts[i]; if(p)App.safe(()=>AudioEngine.play(p.midiNote,{dur:App.settings.noteDur}));}
   else if(act==='preview'){if(typeof App.startCountIn==='function')App.startCountIn(d); else App.toast('Count-in player not installed yet (js/ui-countin.js pending).');}
   else if(act==='cancel')App.back();
   else if(act==='save'){
    let s; try{s=Song.normalize({...d,title:String(d.title||'').trim()});}
    catch(err){$('#edErr').textContent=err.message; $('#edErr').scrollIntoView({block:'center'}); return;}
    try{await App.saveSong(s);}catch(_){return;}
    App.dirty=false; App.toast('Saved “'+s.title+'”.');
    if(Editor.isNew)App.go('song',s.id,{replace:true,force:true}); else App.back();
   }
  };
 }
});