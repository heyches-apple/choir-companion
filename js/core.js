'use strict';
/* core.js — constants, helpers, DOMAIN logic (Pitch, CountIn, Song, Share), Store, starter songs.
   Domain modules are framework-free (future: src/domain/*.ts). */
const APP_VERSION='0.3.2', SCHEMA_VERSION=1, SHARE_VERSION=1;
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>(window.crypto&&crypto.randomUUID)?crypto.randomUUID():'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const clone=o=>JSON.parse(JSON.stringify(o));

/* ---------- PITCH (canonical = MIDI 21..108) ---------- */
const Pitch=(()=>{
 const SH=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
 const FL=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
 const MIX=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
 const FLAT_KEYS=['F','Bb','Eb','Ab','Db','Gb','Cb','Dm','Gm','Cm','Fm','Bbm','Ebm','Abm'];
 const MAJ=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
 const MINR=['Cm','C#m','Dm','Ebm','Em','Fm','F#m','Gm','G#m','Am','Bbm','Bm'];
 const BASE={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
 const pcOf=m=>((m%12)+12)%12;
 function pcName(pc,sp,key){
  if(sp==='flats')return FL[pc]; if(sp==='sharps')return SH[pc];
  if(key){if(FLAT_KEYS.includes(key))return FL[pc]; if(key==='C'||key==='Am')return MIX[pc]; return SH[pc];}
  return MIX[pc];
 }
 const name=(m,sp='auto',key='')=>pcName(pcOf(m),sp,key)+(Math.floor(m/12)-1);
 const pretty=n=>String(n).replace(/^([A-G])#/,'$1♯').replace(/^([A-G])b/,'$1♭');
 const freq=(m,a4=440)=>a4*Math.pow(2,(m-69)/12);
 function parse(s){
  const r=/^\s*([A-Ga-g])\s*(##|bb|#|b|♯|♭|x)?\s*(-?\d{1,2})\s*$/.exec(String(s??'')); if(!r)return null;
  const a=r[2]||''; const acc=(a==='#'||a==='♯')?1:(a==='b'||a==='♭')?-1:(a==='##'||a==='x')?2:a==='bb'?-2:0;
  return (parseInt(r[3],10)+1)*12+BASE[r[1].toUpperCase()]+acc;
 }
 const isBlack=m=>[1,3,6,8,10].includes(pcOf(m));
 const inRange=m=>Number.isInteger(m)&&m>=21&&m<=108;
 function transposeKey(k,st){
  if(!k)return k; let list=MAJ,i=MAJ.indexOf(k);
  if(i<0){i=MINR.indexOf(k);list=MINR;}
  if(i<0)return k;
  return list[pcOf(i+st)];
 }
 return {MIN:21,MAX:108,name,pretty,freq,parse,isBlack,inRange,transposeKey,KEYS:[...MAJ,...MINR]};
})();

/* ---------- COUNT-IN (explicit musical roles) ---------- */
const CountIn=(()=>{
 const SOUNDS=['woodblock','click','muted','tone'];
 const defaults=()=>({bars:1,pickupBeats:0,sound:'woodblock',accentDownbeat:true,cueAccent:true,firstBarHalf:false,subdivide:false,compoundFeel:'auto',pickupSound:'normal',entrySound:'none'});
 const isCompound=(n,d)=>d===8&&n%3===0&&n>3;
 const beatsPerBar=(ts,cfg)=>isCompound(ts.numerator,ts.denominator)&&cfg.compoundFeel!=='eighths'?ts.numerator/3:ts.numerator;
 function build(ts,bpm,cfgIn){
  const cfg={...defaults(),...cfgIn}; const n=ts.numerator,d=ts.denominator;
  const compound=isCompound(n,d)&&cfg.compoundFeel!=='eighths';
  const bpb=compound?n/3:n, subs=compound?3:2, beat=60/clamp(Number(bpm)||80,20,400);
  const bars=clamp((cfg.bars|0)||1,1,8), pickup=clamp(cfg.pickupBeats|0,0,bpb-1), total=bars*bpb;
  const half=!!cfg.firstBarHalf&&bars>=2&&bpb>=4&&bpb%2===0;
  const cueIdx=cfg.cueAccent?total-pickup-1:-1; const ev=[];
  for(let i=0;i<total;i++){
   const bar=Math.floor(i/bpb)+1,b=i%bpb+1,t=i*beat;
   if(half&&bar===1){const step=bpb/2; if((b-1)%step!==0)continue;
    ev.push({t,role:(b===1&&cfg.accentDownbeat)?'downbeat':'beat',bar,beat:b,label:String((b-1)/step+1)}); continue;}
   const role=i>=total-pickup?'pickup':i===cueIdx?'cue':(b===1&&cfg.accentDownbeat)?'downbeat':'beat';
   ev.push({t,role,bar,beat:b,label:String(b)});
   if(cfg.subdivide)for(let k=1;k<subs;k++)ev.push({t:t+k*beat/subs,role:'sub',bar,beat:b,label:'·'});
  }
  const entryT=total*beat; ev.push({t:entryT,role:'entry',bar:bars+1,beat:1,label:'SING'});
  return {events:ev,entryT,beatSec:beat,beatsPerBar:bpb,compound,pickup,bars};
 }
 function describe(p){
  const out=[];let bar=0;
  for(const e of p.events){ if(e.role==='sub')continue;
   if(e.role==='entry'){out.push('→ <b class="sing">SING</b>');break;}
   if(e.bar!==bar){if(bar)out.push('|');bar=e.bar;}
   if(e.role==='cue')out.push('<b class="cue">'+e.label+'</b>');
   else if(e.role==='pickup')out.push('<i class="pk">('+e.label+')</i>');
   else out.push(e.label);
  }
  return out.join(' ');
 }
 return {SOUNDS,defaults,isCompound,beatsPerBar,build,describe};
})();

/* ---------- SONG ---------- */
const Song=(()=>{
 const DEFAULT_PARTS=[['Soprano',72],['Alto',67],['Tenor',64],['Bass',48]];
 function create(o={}){const now=new Date().toISOString();
  return {schema:SCHEMA_VERSION,id:uid(),title:'',referenceKey:'',timeSignature:{numerator:4,denominator:4},tempoBpm:88,
   parts:DEFAULT_PARTS.map(([label,m])=>({id:uid(),label,midiNote:m,enabled:true})),countIn:CountIn.defaults(),
   composer:'',arranger:'',source:'',notes:'',tags:[],createdAt:now,updatedAt:now,...o};}
 function normalize(r){
  if(!r||typeof r!=='object')throw new Error('Not a song');
  const title=String(r.title??'').trim().slice(0,200); if(!title)throw new Error('Song has no title');
  const ts=r.timeSignature||{}; const num=parseInt(ts.numerator,10),den=parseInt(ts.denominator,10);
  if(!(num>=1&&num<=32))throw new Error('“'+title+'”: invalid beats per bar');
  if(![1,2,4,8,16,32].includes(den))throw new Error('“'+title+'”: invalid beat unit');
  const tempo=(r.tempoBpm==null||r.tempoBpm==='')?null:Number(r.tempoBpm);
  if(tempo!=null&&!(tempo>=20&&tempo<=400))throw new Error('“'+title+'”: tempo must be 20–400 BPM');
  if(!Array.isArray(r.parts)||!r.parts.length)throw new Error('“'+title+'”: no voice parts');
  const seen=new Set();
  const parts=r.parts.map((p,i)=>{p=p||{}; let m=p.midiNote;
   if(typeof m==='string'&&!/^\d+$/.test(m))m=Pitch.parse(m); m=Number(m);
   if(!Pitch.inRange(m))throw new Error('“'+title+'”: part '+(i+1)+' pitch is outside A0–C8');
   let id=String(p.id||uid()); if(seen.has(id))id=uid(); seen.add(id);
   return {id,label:String(p.label||('Part '+(i+1))).slice(0,40),midiNote:m,enabled:p.enabled!==false};});
  const c={...CountIn.defaults(),...((r.countIn&&typeof r.countIn==='object')?r.countIn:{})};
  const countIn={bars:clamp(parseInt(c.bars,10)||1,1,8),pickupBeats:clamp(parseInt(c.pickupBeats,10)||0,0,31),
   sound:CountIn.SOUNDS.includes(c.sound)?c.sound:'woodblock',accentDownbeat:c.accentDownbeat!==false,
   cueAccent:c.cueAccent!==false,firstBarHalf:!!c.firstBarHalf,subdivide:!!c.subdivide,
   compoundFeel:c.compoundFeel==='eighths'?'eighths':'auto',
   pickupSound:['normal','soft','silent'].includes(c.pickupSound)?c.pickupSound:'normal',
   entrySound:c.entrySound==='click'?'click':'none'};
  const str=(v,n)=>String(v??'').slice(0,n); const now=new Date().toISOString();
  return {schema:SCHEMA_VERSION,id:str(r.id||uid(),100),title,referenceKey:Pitch.KEYS.includes(r.referenceKey)?r.referenceKey:'',
   timeSignature:{numerator:num,denominator:den},tempoBpm:tempo,parts,countIn,
   composer:str(r.composer,200),arranger:str(r.arranger,200),source:str(r.source,500),notes:str(r.notes,5000),
   tags:Array.isArray(r.tags)?r.tags.map(t=>String(t).trim().slice(0,40)).filter(Boolean).slice(0,20):[],
   createdAt:str(r.createdAt||now,40),updatedAt:str(r.updatedAt||now,40)};
 }
 const enabledParts=s=>s.parts.filter(p=>p.enabled);
 function transposeRange(s){const ms=s.parts.map(p=>p.midiNote);return {down:Math.min(...ms)-21,up:108-Math.max(...ms)};}
 function transposed(s,st){const c=clone(s); c.parts.forEach(p=>{p.midiNote+=st;}); c.referenceKey=Pitch.transposeKey(s.referenceKey,st)||''; return c;}
 function duplicate(s,title){const c=clone(s); c.id=uid(); c.parts.forEach(p=>{p.id=uid();}); c.title=(title||s.title+' (copy)').slice(0,200); c.createdAt=c.updatedAt=new Date().toISOString(); return c;}
 const meter=s=>s.timeSignature.numerator+'/'+s.timeSignature.denominator;
 const signature=s=>s.title.trim().toLowerCase()+'|'+s.parts.map(p=>p.midiNote).join(',');
 return {create,normalize,enabledParts,transposeRange,transposed,duplicate,meter,signature};
})();