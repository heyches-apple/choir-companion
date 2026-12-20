'use strict';
/* tests.js — in-app self-tests for domain logic (Pitch, CountIn, Song, Share, starter data) + wiring checks.
   Run: ☰ → Self-tests, or open index.html?test. Pure functions only: no audio, no storage writes.
   Defines window.Tests explicitly (a top-level const is NOT a window property in classic scripts — D-022).
   Future: move to tests/*.test.ts with Vitest when the project adopts a build step (D-001). */
window.Tests=(function(){
 function run(){
  const out=[], J=JSON.stringify;
  function t(name,fn){try{fn(); out.push({name:name,pass:true,msg:''});}catch(e){out.push({name:name,pass:false,msg:(e&&e.message)?e.message:String(e)});}}
  function eq(a,b,w){if(J(a)!==J(b))throw new Error((w?w+': ':'')+'expected '+J(b)+', got '+J(a));}
  function ok(c,w){if(!c)throw new Error(w||'assertion failed');}
  function near(a,b,tol,w){if(!(Math.abs(a-b)<=tol))throw new Error((w?w+': ':'')+'expected ≈'+b+', got '+a);}
  function throws(fn,re,w){let msg=null; try{fn();}catch(e){msg=String((e&&e.message)||e);}
   if(msg===null)throw new Error((w||'call')+' did not throw'); if(re&&!re.test(msg))throw new Error('unexpected error: '+msg);}
  const main=p=>p.events.filter(e=>e.role!=='sub'&&e.role!=='entry');
  const roles=p=>main(p).map(e=>e.role);
  const subs=p=>p.events.filter(e=>e.role==='sub');
  const entry=p=>p.events[p.events.length-1];
  const B=(n,d,bpm,cfg)=>CountIn.build({numerator:n,denominator:d},bpm||60,cfg||{});
  const mkSong=o=>Song.normalize(Song.create(Object.assign({title:'Test Song',referenceKey:'G'},o||{})));

  /* ---------- helpers ---------- */
  t('Helpers: esc, clamp, unique ids',()=>{
   eq(esc('<a&"\'>'),'&lt;a&amp;&quot;&#39;&gt;'); eq(clamp(5,1,3),3); eq(clamp(-1,0,9),0);
   const s=new Set(); for(let i=0;i<200;i++)s.add(uid()); eq(s.size,200);});

  /* ---------- pitch ---------- */
  t('Pitch: exactly 88 keys A0–C8 (52 white, 36 black)',()=>{let n=0,w=0;
   for(let m=0;m<128;m++)if(Pitch.inRange(m)){n++; if(!Pitch.isBlack(m))w++;} eq(n,88); eq(w,52);
   ok(!Pitch.inRange(20)&&!Pitch.inRange(109)&&!Pitch.inRange(60.5),'out-of-range rejected');});
  t('Pitch: landmark names',()=>{eq(Pitch.name(21),'A0'); eq(Pitch.name(108),'C8'); eq(Pitch.name(60),'C4'); eq(Pitch.name(69),'A4'); eq(Pitch.name(59),'B3'); eq(Pitch.name(48),'C3');});
  t('Pitch: name → MIDI round-trip for all 88 keys, every spelling and key context',()=>{
   ['auto','sharps','flats'].forEach(sp=>['','C','G','F','D','Bb','Am','Dm','F#m'].forEach(k=>{
    for(let m=21;m<=108;m++)eq(Pitch.parse(Pitch.name(m,sp,k)),m,sp+'/'+k+' '+m);}));});
  t('Pitch: frequencies (equal temperament)',()=>{
   eq(Pitch.freq(69),440); near(Pitch.freq(60),261.6256,0.001,'C4'); near(Pitch.freq(21),27.5,1e-9,'A0');
   near(Pitch.freq(108),4186.009,0.01,'C8'); eq(Pitch.freq(69,442),442); near(Pitch.freq(81)/Pitch.freq(69),2,1e-12,'octave');});
  t('Pitch: parse accepts accidentals, rejects junk',()=>{
   eq(Pitch.parse('F#4'),66); eq(Pitch.parse('Gb4'),66); eq(Pitch.parse('f♯4'),66); eq(Pitch.parse('B#3'),60);
   eq(Pitch.parse('Cb4'),59); eq(Pitch.parse('Fx4'),67); eq(Pitch.parse('Ebb4'),62); eq(Pitch.parse(' A 4 '),69);
   eq(Pitch.parse('H4'),null); eq(Pitch.parse('C'),null); eq(Pitch.parse(''),null); eq(Pitch.parse(null),null);});
  t('Pitch: enharmonic spelling rules',()=>{
   eq(Pitch.name(66,'sharps'),'F#4'); eq(Pitch.name(66,'flats'),'Gb4'); eq(Pitch.name(70,'auto','F'),'Bb4');
   eq(Pitch.name(66,'auto','D'),'F#4'); eq(Pitch.name(70,'auto','Dm'),'Bb4'); eq(Pitch.name(63,'auto',''),'Eb4');
   eq(Pitch.name(61,'auto',''),'C#4'); eq(Pitch.pretty('F#4'),'F♯4'); eq(Pitch.pretty('Bb3'),'B♭3');});
  t('Pitch: key transposition',()=>{eq(Pitch.transposeKey('C',2),'D'); eq(Pitch.transposeKey('Bb',3),'Db');
   eq(Pitch.transposeKey('Am',3),'Cm'); eq(Pitch.transposeKey('G',-7),'C'); eq(Pitch.transposeKey('',4),''); eq(Pitch.transposeKey('Xyz',1),'Xyz');});

  /* ---------- song ---------- */
  t('Song: transposition preserves intervals for every legal shift',()=>{
   const s=mkSong(), iv=x=>x.parts.map(p=>p.midiNote-x.parts[0].midiNote), r=Song.transposeRange(s);
   for(let st=-r.down;st<=r.up;st++){const x=Song.transposed(s,st); eq(iv(x),iv(s),'shift '+st);
    ok(x.parts.every(p=>Pitch.inRange(p.midiNote)),'in range at shift '+st);}});
  t('Song: transpose range limits (default SATB)',()=>eq(Song.transposeRange(mkSong()),{down:27,up:36}));
  t('Song: transposition never alters the original',()=>{const s=mkSong(), before=J(s); Song.transposed(s,5); eq(J(s),before);});
  t('Song: transposed key follows the shift',()=>{eq(Song.transposed(mkSong(),2).referenceKey,'A'); eq(Song.transposed(mkSong({referenceKey:''}),2).referenceKey,'');});
  t('Song: duplicate gets new song and part ids',()=>{const s=mkSong(), d=Song.duplicate(s);
   ok(d.id!==s.id); ok(d.parts.every((p,i)=>p.id!==s.parts[i].id)); eq(d.title,'Test Song (copy)'); eq(d.parts.map(p=>p.midiNote),s.parts.map(p=>p.midiNote));});
  t('Song: supports more than four parts',()=>{const s=mkSong({parts:[60,62,64,65,67,69].map((m,i)=>({label:'P'+i,midiNote:m}))}); eq(s.parts.length,6);});
  t('Song: validation rejects bad records',()=>{
   throws(()=>Song.normalize(null)); throws(()=>mkSong({title:'   '}),/title/);
   throws(()=>mkSong({timeSignature:{numerator:4,denominator:3}}),/beat unit/);
   throws(()=>mkSong({timeSignature:{numerator:0,denominator:4}}),/beats per bar/);
   throws(()=>mkSong({tempoBpm:5}),/tempo/); throws(()=>mkSong({parts:[]}),/no voice parts/);
   throws(()=>mkSong({parts:[{label:'S',midiNote:20}]}),/outside/); throws(()=>mkSong({parts:[{label:'S',midiNote:109}]}),/outside/);});
  t('Song: validation repairs and sanitises',()=>{
   const s=mkSong({tempoBpm:null,referenceKey:'Q',parts:[{id:'a',label:'S',midiNote:'F#4'},{id:'a',label:'',midiNote:60}],countIn:{sound:'kazoo',bars:99,pickupBeats:-2}});
   eq(s.tempoBpm,null); eq(s.referenceKey,''); eq(s.parts[0].midiNote,66); ok(s.parts[1].id!=='a','duplicate part id replaced');
   eq(s.parts[1].label,'Part 2'); eq(s.countIn.sound,'woodblock'); eq(s.countIn.bars,8); eq(s.countIn.pickupBeats,0); eq(s.schema,SCHEMA_VERSION);});

  /* ---------- count-in ---------- */
  t('Count-in 4/4, no pickup: cue on 4, SING on next downbeat',()=>{const p=B(4,4);
   eq(roles(p),['downbeat','beat','beat','cue']); const e=entry(p); eq(e.role,'entry'); eq(e.t,4); eq(e.bar,2); eq(e.beat,1);});
  t('Count-in 4/4, 1-beat pickup: cue on 3, beat 4 is pickup',()=>{const p=B(4,4,60,{pickupBeats:1});
   eq(roles(p),['downbeat','beat','cue','pickup']); eq(entry(p).t,4);});
  t('Count-in 4/4, 2-beat pickup',()=>eq(roles(B(4,4,60,{pickupBeats:2})),['downbeat','cue','pickup','pickup']));
  t('Count-in pickup is clamped below a full bar',()=>eq(B(4,4,60,{pickupBeats:5}).pickup,3));
  t('Count-in 3/4 and 3/4 with pickup',()=>{eq(roles(B(3,4)),['downbeat','beat','cue']); eq(roles(B(3,4,60,{pickupBeats:1})),['downbeat','cue','pickup']);});
  t('Count-in 2/4',()=>eq(roles(B(2,4)),['downbeat','cue']));
  t('Count-in 5/4 and 7/8 (simple, irregular)',()=>{const a=B(5,4), b=B(7,8); eq(main(a).length,5); eq(roles(a)[4],'cue'); eq(main(b).length,7); ok(!b.compound);});
  t('Count-in 6/8: two dotted-quarter beats, compound',()=>{const p=B(6,8); ok(p.compound); eq(p.beatsPerBar,2); eq(roles(p),['downbeat','cue']); eq(entry(p).t,2);});
  t('Count-in 6/8 subdivided: three eighths per beat',()=>{const p=B(6,8,60,{subdivide:true}); eq(subs(p).length,4); near(subs(p)[0].t,1/3,1e-9); near(subs(p)[1].t,2/3,1e-9);});
  t('Count-in 6/8 “every eighth” feel',()=>{const p=B(6,8,60,{compoundFeel:'eighths'}); ok(!p.compound); eq(main(p).length,6);});
  t('Count-in 6/8 with 1-beat pickup',()=>eq(roles(B(6,8,60,{pickupBeats:1})),['cue','pickup']));
  t('Count-in 9/8 and 12/8 compound; 3/8 simple',()=>{eq(B(9,8).beatsPerBar,3); eq(B(12,8).beatsPerBar,4); ok(!B(3,8).compound); eq(B(3,8).beatsPerBar,3);});
  t('Count-in 4/4 subdivided: one “and” per beat',()=>{const p=B(4,4,60,{subdivide:true}); eq(subs(p).length,4); near(subs(p)[0].t,0.5,1e-9);});
  t('Count-in two bars: downbeats accented, cue at the end',()=>{const p=B(4,4,60,{bars:2});
   eq(roles(p),['downbeat','beat','beat','beat','downbeat','beat','beat','cue']); eq(entry(p).bar,3); eq(entry(p).t,8);});
  t('Count-in half-time first bar (“1 … 2 … 1 2 3 4”)',()=>{const p=B(4,4,60,{bars:2,firstBarHalf:true}), m=main(p);
   eq(m.map(e=>e.label),['1','2','1','2','3','4']); eq(m[1].t,2); eq(entry(p).t,8);});
  t('Count-in options: no cue accent / no downbeat accent',()=>{eq(roles(B(4,4,60,{cueAccent:false})),['downbeat','beat','beat','beat']);
   eq(roles(B(4,4,60,{accentDownbeat:false})),['beat','beat','beat','cue']);});
  t('Count-in tempo scaling (120 BPM)',()=>{const p=B(4,4,120); eq(p.beatSec,0.5); eq(entry(p).t,2);});
  t('Count-in events are time-ordered in every meter',()=>{[[2,4],[3,4],[4,4],[5,4],[6,8],[7,8],[12,8]].forEach(x=>{
   const p=B(x[0],x[1],97,{subdivide:true,bars:2,pickupBeats:1}); for(let i=1;i<p.events.length;i++)ok(p.events[i].t>=p.events[i-1].t,'order in '+x.join('/'));
   eq(entry(p).role,'entry');});});
  t('Count-in pattern text shows cue, pickup and SING',()=>{const h=CountIn.describe(B(4,4,60,{pickupBeats:1}));
   ok(h.indexOf('SING')>=0); ok(h.indexOf('class="cue"')>=0); ok(h.indexOf('class="pk"')>=0);});
  t('Count-in sound levels per role',()=>{const L=CountRunner.level;
   eq(L({role:'pickup'},{pickupSound:'silent'}),0); eq(L({role:'pickup'},{pickupSound:'soft'}),0.3);
   eq(L({role:'entry'},{entrySound:'none'}),0); ok(L({role:'entry'},{entrySound:'click'})>0);
   ok(L({role:'cue'},{})>L({role:'beat'},{}),'cue louder than beat'); ok(L({role:'beat'},{})>L({role:'sub'},{}),'beat louder than sub');});

  /* ---------- sharing ---------- */
  const s1=mkSong({title:'Alpha',countIn:{pickupBeats:1,sound:'tone'}}), s2=mkSong({title:'Beta',timeSignature:{numerator:6,denominator:8},tempoBpm:60});
  const txt=Share.encode([s1,s2]);
  t('Share: text has readable header and summary',()=>{ok(txt.indexOf('CHOIR-COMPANION-SHARE')===0); ok(txt.indexOf('Version: 1')>0); ok(txt.indexOf('Song: Alpha')>0); ok(txt.indexOf('Song: Beta')>0);});
  t('Share: round-trip preserves songs exactly',()=>{const r=Share.decode(txt); eq(r.songs.length,2); eq(r.errors.length,0);
   [s1,s2].forEach((s,i)=>{const d=r.songs[i]; eq(d.id,s.id); eq(d.title,s.title); eq(d.parts,s.parts); eq(d.countIn,s.countIn); eq(d.timeSignature,s.timeSignature); eq(d.tempoBpm,s.tempoBpm); eq(d.referenceKey,s.referenceKey);});});
  t('Share: ignores chat text around the package',()=>eq(Share.decode('Hi all, songs for Sunday:\n\n'+txt+'\n\nSee you!').songs.length,2));
  t('Share: survives smart quotes',()=>eq(Share.decode(txt.replace(/"/g,'\u201D')).songs.length,2));
  t('Share: survives dashes turned into em-dashes',()=>eq(Share.decode(txt.replace('-----BEGIN CHOIR DATA-----','—BEGIN CHOIR DATA—').replace('-----END CHOIR DATA-----','—END CHOIR DATA—')).songs.length,2));
  t('Share: truncated message is reported as cut off',()=>throws(()=>Share.decode(txt.slice(0,txt.indexOf('-----END')-20)),/cut off/));
  t('Share: newer format version is refused',()=>throws(()=>Share.decode(txt.replace('"version":1','"version":99')),/newer/));
  t('Share: rejects empty, unrelated and damaged text',()=>{throws(()=>Share.decode('   '),/empty/); throws(()=>Share.decode('just chatting'),/No Choir/);
   throws(()=>Share.decode('{"hello":1}'),/not Choir/); throws(()=>Share.decode('-----BEGIN CHOIR DATA-----\n{"format":\n-----END CHOIR DATA-----'),/damaged/);});
  t('Share: bad songs are skipped, good ones kept',()=>{
   const raw=J({format:'choir-companion-share',version:1,songs:[s1,{title:''},{title:'X',timeSignature:{numerator:4,denominator:4},parts:[{midiNote:5}]}]});
   const r=Share.decode(raw); eq(r.songs.length,1); eq(r.errors.length,2);
   throws(()=>Share.decode(J({format:'choir-companion-share',version:1,songs:[{title:''}]})),/None of the songs/);});
  t('Share: backup file round-trip includes settings',()=>{const r=Share.decode(Share.backup([s1],{spelling:'flats'}));
   eq(r.format,'choir-companion-backup'); eq(r.songs.length,1); eq(r.settings.spelling,'flats');});
  t('Import plan: new / same song / duplicate detected',()=>{const dup=Song.duplicate(s1,s1.title), fresh=mkSong({title:'Gamma'});
   const p=Share.plan([s1,dup,fresh],[s1]); eq(p.map(x=>x.status),['same-id','duplicate','new']); eq(p.map(x=>x.action),['skip','skip','add']);});
  t('Import resolve: never overwrites by accident',()=>{
   const r1=Share.resolve([{song:s1,existing:null,action:'add'}],[s1]); ok(r1.songs[0].id!==s1.id,'colliding id re-issued'); eq(r1.added,1);
   const mod=Object.assign(clone(s1),{id:'other',title:'Alpha v2'});
   const r2=Share.resolve([{song:mod,existing:s1,action:'replace'}],[s1]); eq(r2.songs[0].id,s1.id); eq(r2.songs[0].title,'Alpha v2'); eq(r2.replaced,1);
   const r3=Share.resolve([{song:s1,existing:s1,action:'copy'},{song:s2,existing:s2,action:'skip'}],[s1,s2]);
   ok(r3.songs[0].id!==s1.id); ok(/\(imported\)$/.test(r3.songs[0].title)); eq(r3.skipped,1);});

  /* ---------- starter data & settings ---------- */
  t('Starter songs: 4 valid, tagged “sample”',()=>{const st=starterSongs(); eq(st.length,4);
   st.forEach(s=>{ok(s.tags.indexOf('sample')>=0,s.title); ok(s.parts.every(p=>Pitch.inRange(p.midiNote)),s.title);});
   eq(st[1].countIn.pickupBeats,1); eq(st[3].parts.length,5); ok(CountIn.isCompound(st[2].timeSignature.numerator,st[2].timeSignature.denominator));});
  t('Starter library shares in one message (< 8000 characters)',()=>{const n=Share.encode(starterSongs()).length; ok(n<8000,n+' characters');});
  t('Settings defaults are sane',()=>{const d=Settings.defaults(); eq(d.a4,440); eq(d.spelling,'auto'); eq(d.pianoOctaves,2); ok(Pitch.inRange(d.pianoStart));});

  /* ---------- wiring ---------- */
  t('App: every route has a screen',()=>{ok(typeof App!=='undefined','App missing');
   ['library','song','edit','count','piano','share','shareall','import','backup','settings','help','about','tests','warmups']
    .forEach(r=>ok(App.views[r],'missing screen: '+r)); ok(typeof App.startCountIn==='function','App.startCountIn missing');});
  t('App: project memory present',()=>{const m=$('#project-memory'); ok(m&&m.textContent.indexOf('RESUME POINT')>=0);});
  return out;
 }
 return {run:run};
})();