'use strict';
/* ui-countin.js — Count-In: App.startCountIn(songLike) (full-screen #ciOv overlay synced to the audio clock via CountRunner)
   + standalone 'count' tab (meter, tempo, tap tempo, bars, pickup, sound, role options, live pattern).
   Standalone settings live in memory; last-used tempo/sound are saved as defaults (D-018). No template literals (D-015). */
const CI={cfg:null,ts:{numerator:4,denominator:4},bpm:80,taps:[],last:null};
const CI_ROLE={downbeat:'Downbeat',beat:'Beat',cue:'Cue — get ready',pickup:'Pickup beat',entry:'Choir enters'};
function ciInit(){if(!CI.cfg){CI.cfg={...CountIn.defaults(),sound:App.settings.countSound||'woodblock'}; CI.bpm=App.settings.defaultBpm||80;}}
function ciOpts(list,cur){return list.map(x=>'<option value="'+esc(x[0])+'"'+(String(x[0])===String(cur)?' selected':'')+'>'+esc(x[1])+'</option>').join('');}
function ciTog(cf,label,on){return '<label class="tog"><input type="checkbox" data-cf="'+cf+'"'+(on?' checked':'')+'> '+esc(label)+'</label>';}

/* ---------- overlay ---------- */
function ciShow(e){
 const ov=$('#ciOv');
 if(!e){ov.dataset.role='ready'; $('#ciBig').textContent='…'; $('#ciRole').textContent='Get ready'; $('#ciPos').textContent=''; return;}
 ov.dataset.role=e.role;
 $('#ciBig').textContent=e.label;
 $('#ciRole').textContent=CI_ROLE[e.role]||'';
 $('#ciPos').textContent=e.role==='entry'?'':'Bar '+e.bar+' · Beat '+e.beat;
}
function ciHide(){CountRunner.stop(); $('#ciOv').hidden=true;}
App.startCountIn=function(s){
 const bpm=s.tempoBpm||App.settings.defaultBpm||80, cfg={...CountIn.defaults(),...(s.countIn||{})};
 let plan; try{plan=CountIn.build(s.timeSignature,bpm,cfg);}catch(e){App.toast('Count-in error: '+e.message); return;}
 CI.last={timeSignature:clone(s.timeSignature),tempoBpm:bpm,countIn:clone(cfg)};
 AudioEngine.stopAll();
 $('#ciOv').hidden=false; ciShow(null);
 try{CountRunner.start(plan,cfg,ciShow,()=>{$('#ciOv').hidden=true;});}
 catch(e){ciHide(); App.toast('Sound problem: '+e.message);}
};
$('#ciStop').onclick=ciHide;
$('#ciRestart').onclick=()=>{if(CI.last)App.startCountIn(CI.last);};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#ciOv').hidden)ciHide();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)$('#ciOv').hidden=true;});

/* ---------- standalone tab ---------- */
function ciPattern(){
 const el=$('#ciPat'); if(!el)return;
 try{const p=CountIn.build(CI.ts,CI.bpm,CI.cfg);
  el.innerHTML=CountIn.describe(p)+(p.compound?'<div class="hint">Compound meter: '+p.beatsPerBar+' dotted-quarter beats per bar; BPM = dotted quarter.</div>':'');}
 catch(e){el.textContent=e.message;}
}
function ciSetBpm(v){
 CI.bpm=clamp(Math.round(Number(v)||80),20,400);
 const b=$('#bpmV'); if(b)b.textContent=CI.bpm;
 const r=$('#bpmR'); if(r)r.value=CI.bpm;
}
App.register('count',{root:true,tab:'count',title:'Count-In',
 render(el){
  ciInit(); const ts=CI.ts, c=CI.cfg, bpb=CountIn.beatsPerBar(ts,c);
  if(c.pickupBeats>bpb-1)c.pickupBeats=Math.max(0,bpb-1);
  const compound=CountIn.isCompound(ts.numerator,ts.denominator);
  const nums=[]; for(let i=1;i<=16;i++)nums.push([i,String(i)]);
  const pk=[]; for(let i=0;i<bpb;i++)pk.push([i,i?i+' beat'+(i>1?'s':''):'None']);
  el.innerHTML=
   '<div class="quick">'+['2/4','3/4','4/4','6/8'].map(m=>'<button class="btn sm'+(m===ts.numerator+'/'+ts.denominator?' on':'')+'" data-meter="'+m+'">'+m+'</button>').join('')+'</div>'+
   '<div class="grid2"><label>Beats per bar<select data-k="num">'+ciOpts(nums,ts.numerator)+'</select></label>'+
   '<label>Beat unit<select data-k="den">'+ciOpts([[2,'2'],[4,'4'],[8,'8'],[16,'16']],ts.denominator)+'</select></label></div>'+
   '<div class="tempo"><button class="btn sq" data-bpm="-5">−5</button><button class="btn sq" data-bpm="-1">−</button>'+
   '<div class="tbig"><b id="bpmV">'+CI.bpm+'</b><span>BPM'+(compound&&c.compoundFeel!=='eighths'?' (dotted quarter)':'')+'</span></div>'+
   '<button class="btn sq" data-bpm="1">+</button><button class="btn sq" data-bpm="5">+5</button></div>'+
   '<input id="bpmR" type="range" min="30" max="240" value="'+CI.bpm+'" aria-label="Tempo">'+
   '<div class="actions"><button class="btn big" data-act="tap">Tap tempo</button></div>'+
   '<div class="grid2">'+
   '<label>Bars<select data-cf="bars">'+ciOpts([[1,'1 bar'],[2,'2 bars'],[3,'3 bars'],[4,'4 bars']],c.bars)+'</select></label>'+
   '<label>Pickup<select data-cf="pickupBeats">'+ciOpts(pk,c.pickupBeats)+'</select></label>'+
   '<label>Sound<select data-cf="sound">'+ciOpts([['woodblock','Woodblock'],['click','Click'],['muted','Muted click'],['tone','Pitched tone']],c.sound)+'</select></label>'+
   '<label>Pickup beats sound<select data-cf="pickupSound">'+ciOpts([['normal','Normal'],['soft','Soft'],['silent','Silent']],c.pickupSound)+'</select></label></div>'+
   ciTog('cueAccent','Strong cue on the last beat before the entry/pickup',c.cueAccent)+
   ciTog('accentDownbeat','Accent the first beat of each bar',c.accentDownbeat)+
   ciTog('subdivide',compound?'Subdivide (three eighths per beat)':'Subdivide (“and” between beats)',c.subdivide)+
   (compound?ciTog('compoundFeel','Count every eighth note',c.compoundFeel==='eighths'):'')+
   (c.bars>=2?ciTog('firstBarHalf','First bar in half-time (“1 … 2 …”)',c.firstBarHalf):'')+
   ciTog('entrySound','Sound on the SING downbeat',c.entrySound==='click')+
   '<div class="pattern" id="ciPat"></div>'+
   '<button class="btn huge accent" data-act="start">▶ Start count-in</button>'+
   '<p class="hint">Each song keeps its own count-in settings: open a song and tap ♩ Count-In.</p>';
  ciPattern();
  $('#bpmR',el).oninput=e=>ciSetBpm(e.target.value);
  el.onchange=e=>{
   const t=e.target, k=t.dataset.k, f=t.dataset.cf;
   if(k==='num')CI.ts={numerator:parseInt(t.value,10),denominator:CI.ts.denominator};
   else if(k==='den')CI.ts={numerator:CI.ts.numerator,denominator:parseInt(t.value,10)};
   else if(f){
    if(t.type==='checkbox'){
     if(f==='entrySound')c.entrySound=t.checked?'click':'none';
     else if(f==='compoundFeel')c.compoundFeel=t.checked?'eighths':'auto';
     else c[f]=t.checked;}
    else if(f==='bars'||f==='pickupBeats')c[f]=parseInt(t.value,10)||0;
    else c[f]=t.value;}
   else return;
   App.render(true);
  };
  el.onclick=e=>{
   const m=e.target.closest('[data-meter]');
   if(m){const x=m.dataset.meter.split('/'); CI.ts={numerator:+x[0],denominator:+x[1]}; App.render(true); return;}
   const b=e.target.closest('[data-bpm]'); if(b){ciSetBpm(CI.bpm+parseInt(b.dataset.bpm,10)); return;}
   const a=e.target.closest('[data-act]'); if(!a)return;
   if(a.dataset.act==='tap'){
    const now=performance.now(); if(CI.taps.length&&now-CI.taps[CI.taps.length-1]>2000)CI.taps=[];
    CI.taps.push(now); if(CI.taps.length>6)CI.taps.shift();
    App.safe(()=>{const ctx=AudioEngine.ensure(); AudioEngine.click(c.sound,'beat',0.5,ctx.currentTime+0.005);});
    if(CI.taps.length>=2){const avg=(CI.taps[CI.taps.length-1]-CI.taps[0])/(CI.taps.length-1); ciSetBpm(60000/avg);}
    App.flash(a);
   }else if(a.dataset.act==='start'){
    App.saveSettings({defaultBpm:CI.bpm,countSound:c.sound});
    App.startCountIn({timeSignature:clone(CI.ts),tempoBpm:CI.bpm,countIn:clone(c)});
   }
  };
 }
});