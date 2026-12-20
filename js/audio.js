'use strict';
/* audio.js — AudioEngine (synthesis, polyphony, retrigger, lifecycle) + CountRunner (audio-clock scheduling, D-004).
   Depends on core.js (Pitch, clamp). No UI code. Future: src/audio/*.ts */
const AudioEngine=(()=>{
 let ctx=null, master=null, unlocked=false, noiseBuf=null;
 const live=new Map(), held=new Map(), listeners=[], waves={};
 const cfg={instrument:'piano',volume:0.8,a4:440};
 function configure(s){
  if(s.instrument)cfg.instrument=s.instrument; if(s.volume!=null)cfg.volume=Number(s.volume); if(s.a4)cfg.a4=Number(s.a4);
  if(master)master.gain.setTargetAtTime(cfg.volume,ctx.currentTime,0.02);
 }
 /* Call ensure() inside every user-gesture handler that makes sound (iOS unlock). */
 function ensure(){
  if(!ctx){
   const AC=window.AudioContext||window.webkitAudioContext; if(!AC)throw new Error('This browser does not support Web Audio.');
   try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch(_){}   /* D-006: ignore silent switch where supported */
   ctx=new AC({latencyHint:'interactive'});
   const comp=ctx.createDynamicsCompressor(); comp.threshold.value=-12; comp.knee.value=8; comp.ratio.value=4; comp.attack.value=0.003; comp.release.value=0.2;
   master=ctx.createGain(); master.gain.value=cfg.volume; master.connect(comp); comp.connect(ctx.destination);
   ctx.onstatechange=()=>listeners.forEach(f=>{try{f(ctx.state);}catch(_){}});
  }
  if(ctx.state!=='running')ctx.resume().catch(()=>{});
  if(!unlocked){try{const b=ctx.createBuffer(1,1,22050),s=ctx.createBufferSource(); s.buffer=b; s.connect(ctx.destination); s.start(0); unlocked=true;}catch(_){}}
  return ctx;
 }
 function wave(kind){
  if(waves[kind])return waves[kind];
  const n=16,re=new Float32Array(n),im=new Float32Array(n);
  for(let h=1;h<n;h++)im[h]=kind==='piano'?(h===1?1:0.55/Math.pow(h,1.4)):(h===1?1:h===2?0.12:h===3?0.04:0);
  return (waves[kind]=ctx.createPeriodicWave(re,im));
 }
 function voice(midi,when,dur,vel,inst){
  const f=Pitch.freq(midi,cfg.a4), o=ctx.createOscillator(), g=ctx.createGain(); let filt=null;
  o.setPeriodicWave(wave(inst==='tone'?'tone':'piano')); o.frequency.value=f;
  const peak=0.3*vel; g.gain.setValueAtTime(0,when);
  if(inst==='tone'){
   g.gain.linearRampToValueAtTime(peak,when+0.02);
   if(dur!=null){const d=Math.max(dur,0.12); g.gain.setValueAtTime(peak,when+d-0.08); g.gain.linearRampToValueAtTime(0,when+d);}
   o.connect(g);
  }else{
   filt=ctx.createBiquadFilter(); filt.type='lowpass';
   filt.frequency.setValueAtTime(Math.min(16000,f*8+1500),when); filt.frequency.exponentialRampToValueAtTime(Math.max(f*2,400),when+1.5);
   const decay=clamp(4-(midi-21)*0.03,1.2,4);
   g.gain.linearRampToValueAtTime(peak,when+0.005); g.gain.setTargetAtTime(peak*0.2,when+0.005,decay*0.3);
   if(dur!=null)g.gain.setTargetAtTime(0,when+Math.max(0.05,dur-0.05),0.04);
   o.connect(filt); filt.connect(g);
  }
  g.connect(master); o.start(when); if(dur!=null)o.stop(when+Math.max(dur,0.12)+0.3);
  o.onended=()=>{try{o.disconnect(); g.disconnect(); if(filt)filt.disconnect();}catch(_){}};
  return {o,g,guard:0,stop(t,rel){t=Math.max(t||0,ctx.currentTime); rel=rel||0.04;
   try{g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0,t,Math.max(0.005,rel/3)); o.stop(t+rel+0.02);}catch(_){}}};
 }
 /* play(midi,{when,dur(null=held),vel,key,instrument}) — same key retriggers (cuts previous voice). */
 function play(midi,opts={}){
  ensure(); const t=opts.when!=null?opts.when:ctx.currentTime+0.005, key=opts.key||('n'+midi);
  const old=live.get(key); if(old)old.stop(t);
  const v=voice(midi,t,opts.dur===undefined?2.5:opts.dur,opts.vel!=null?opts.vel:0.9,opts.instrument||cfg.instrument);
  live.set(key,v); v.o.addEventListener('ended',()=>{if(live.get(key)===v)live.delete(key);});
  return v;
 }
 function chord(midis,dur){ensure(); const t=ctx.currentTime+0.01, vel=clamp(1.1/Math.sqrt(midis.length||1),0.35,0.9), group=uid();
  midis.forEach((m,i)=>play(m,{when:t,dur,vel,key:'chord-'+group+'-'+i}));}
 /* sequence: arpeggio; with sustain each note rings until the last ends (D-014). Returns start time (audio clock). */
 function sequence(midis,gap,dur,sustain){ensure(); const t=ctx.currentTime+0.02, n=midis.length, group=uid();
  midis.forEach((m,i)=>play(m,{when:t+i*gap,dur:sustain?dur+(n-1-i)*gap:dur,vel:0.8,key:'sequence-'+group+'-'+i})); return t;}
 function noteOn(midi,id){const v=play(midi,{dur:null,key:'h'+id}); held.set(id,v); v.guard=setTimeout(()=>noteOff(id),12000);} /* stuck-note guard D-009 */
 function noteOff(id){const v=held.get(id); if(!v)return; held.delete(id); clearTimeout(v.guard); v.stop(0,0.25); live.delete('h'+id);}
 function stopAll(){if(!ctx)return; live.forEach(v=>v.stop()); live.clear(); held.forEach(v=>clearTimeout(v.guard)); held.clear();}
 function noise(){ if(noiseBuf)return noiseBuf; const len=Math.floor(ctx.sampleRate*0.05);
  noiseBuf=ctx.createBuffer(1,len,ctx.sampleRate); const d=noiseBuf.getChannelData(0); for(let i=0;i<len;i++)d[i]=Math.random()*2-1; return noiseBuf;}
 /* click(sound,role,level,when) → [source nodes] (so a count-in can cancel them). */
 function click(sound,role,level,when){
  level=Math.max(0.001,level); const strong=role==='cue'||role==='downbeat'||role==='entry';
  const g=ctx.createGain(); g.connect(master); let src;
  if(sound==='click'){
   src=ctx.createBufferSource(); src.buffer=noise(); const hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=strong?2500:4000;
   src.connect(hp); hp.connect(g); g.gain.setValueAtTime(level,when); g.gain.exponentialRampToValueAtTime(0.001,when+0.03);
   src.start(when); src.stop(when+0.05);
  }else{
   src=ctx.createOscillator(); let f,dec;
   if(sound==='tone'){src.type='sine'; f=role==='cue'?1760:strong?1320:role==='sub'?660:880; dec=0.09;}
   else if(sound==='muted'){src.type='sine'; f=strong?700:500; dec=0.03; level*=0.6;}
   else{src.type='triangle'; f=role==='cue'?1250:strong?1050:role==='sub'?700:800; dec=0.06;}
   src.frequency.setValueAtTime(f,when);
   let node=src;
   if(sound==='woodblock'){src.frequency.exponentialRampToValueAtTime(f*0.85,when+dec);
    const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=f; bp.Q.value=4; src.connect(bp); node=bp; level=Math.min(1,level*1.6);}
   node.connect(g); g.gain.setValueAtTime(0.0001,when); g.gain.exponentialRampToValueAtTime(level,when+0.002);
   g.gain.exponentialRampToValueAtTime(0.0005,when+dec+0.02); src.start(when); src.stop(when+dec+0.05);
  }
  src.onended=()=>{try{g.disconnect();}catch(_){}};
  return [src];
 }
 return {configure,ensure,play,chord,sequence,noteOn,noteOff,stopAll,click,
  context:()=>ctx, state:()=>ctx?ctx.state:'none', onState:f=>listeners.push(f),
  resume:()=>{ensure(); return ctx.resume();}};
})();

const CountRunner=(()=>{
 let run=null;
 const LEVEL={cue:1,downbeat:0.8,beat:0.55,sub:0.25,pickup:0.55,entry:0.9};
 function level(e,cfg){
  if(e.role==='entry')return cfg.entrySound==='click'?LEVEL.entry:0;
  if(e.role==='pickup')return cfg.pickupSound==='silent'?0:cfg.pickupSound==='soft'?0.3:LEVEL.pickup;
  return LEVEL[e.role]||0.5;
 }
 /* start(plan from CountIn.build, countIn cfg, onTick(event|null), onEnd()) — cancels any running count-in first. */
 function start(plan,cfg,onTick,onEnd){
  stop(); const c=AudioEngine.ensure(), t0=c.currentTime+0.2, nodes=[];
  for(const e of plan.events){const l=level(e,cfg); if(l>0)nodes.push(...AudioEngine.click(cfg.sound,e.role,l,t0+e.t));}
  run={t0,plan,nodes,last:undefined,onTick,onEnd,raf:0}; tick();
 }
 function tick(){
  if(!run)return; const c=AudioEngine.context(), lat=c.outputLatency||c.baseLatency||0, now=c.currentTime-lat-run.t0;
  let cur=null; for(const e of run.plan.events){if(e.t<=now+0.005){if(e.role!=='sub')cur=e;}else break;}
  if(cur!==run.last){run.last=cur; if(run.onTick)run.onTick(cur);}
  if(now>run.plan.entryT+1.5){const f=run.onEnd; run=null; if(f)f(); return;}
  run.raf=requestAnimationFrame(tick);
 }
 function stop(){if(!run)return; cancelAnimationFrame(run.raf); run.nodes.forEach(n=>{try{n.stop();}catch(_){}}); run=null;}
 return {start,stop,level,get running(){return !!run;}};
})();

/* Lifecycle: iOS suspends audio in background — stop everything on hide (D-009). UI shows resume banner via AudioEngine.onState. */
document.addEventListener('visibilitychange',()=>{if(document.hidden){CountRunner.stop(); AudioEngine.stopAll();}});