'use strict';
/* share.js — copy/paste sharing (format v1) + backup-file format. DECISIONS D-005.
   Depends on core.js (Song, Pitch, clone, uid, SHARE_VERSION, APP_VERSION). Future: src/data/share.ts */
const Share=(()=>{
 const HEAD='CHOIR-COMPANION-SHARE', BEGIN='-----BEGIN CHOIR DATA-----', END='-----END CHOIR DATA-----';
 function summary(s){
  const parts=Song.enabledParts(s).map(p=>p.label+' '+Pitch.name(p.midiNote,'auto',s.referenceKey)).join(', ');
  return 'Song: '+s.title+'\n  Meter: '+Song.meter(s)+(s.tempoBpm?' · Tempo: '+s.tempoBpm+' BPM':'')+(s.referenceKey?' · Key: '+s.referenceKey:'')+
   '\n  '+parts+'\n  Count-in: '+s.countIn.bars+' bar(s)'+(s.countIn.pickupBeats?', pickup '+s.countIn.pickupBeats+' beat(s)':', no pickup');
 }
 function slim(s){const c=clone(s); delete c.createdAt; delete c.updatedAt; return c;}
 function encode(songs){
  const body='{"format":"choir-companion-share","version":'+SHARE_VERSION+',"app":"'+APP_VERSION+'","songs":[\n'+
   songs.map(s=>JSON.stringify(slim(s))).join(',\n')+'\n]}';
  return [HEAD,'Version: '+SHARE_VERSION,'Songs: '+songs.length,
   'To import: open Choir Companion → ☰ → Import / paste songs, and paste this whole message.','',
   ...songs.map(summary),'',BEGIN,body,END].join('\n');
 }
 function backup(songs,settings){
  return JSON.stringify({format:'choir-companion-backup',version:SHARE_VERSION,app:APP_VERSION,exportedAt:new Date().toISOString(),settings,songs},null,1);
 }
 const fixQuotes=t=>t.replace(/[\u201C\u201D\u201E\u201F\u2033\u00AB\u00BB]/g,'"').replace(/[\u2018\u2019\u201A\u201B\u2032]/g,"'")
  .replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\u00A0/g,' ');
 function extract(text){
  text=String(text||''); if(!text.trim())throw new Error('Nothing to import — the text is empty.');
  let raw; const mb=/[-—–]*\s*BEGIN CHOIR DATA\s*[-—–]*/.exec(text);
  if(mb){const rest=text.slice(mb.index+mb[0].length); const me=/[-—–]*\s*END CHOIR DATA/.exec(rest);
   if(!me)throw new Error('The song data looks cut off (the END line is missing). Ask the sender to copy it again.');
   raw=rest.slice(0,me.index);}
  else{const i=text.indexOf('{'),j=text.lastIndexOf('}');
   if(i<0||j<i)throw new Error('No Choir Companion song data found in this text.'); raw=text.slice(i,j+1);}
  try{return JSON.parse(raw);}catch(_){}
  try{return JSON.parse(fixQuotes(raw));}catch(_){throw new Error('The song data is damaged or incomplete and could not be read.');}
 }
 /* decode(text) → {songs, errors[], format, settings|null, version}. Never touches storage. */
 function decode(text){
  const data=extract(text);
  if(!data||typeof data!=='object'||!['choir-companion-share','choir-companion-backup'].includes(data.format))throw new Error('This is not Choir Companion data.');
  const v=Number(data.version); if(!(v>=1))throw new Error('Unknown data version.');
  if(v>SHARE_VERSION)throw new Error('This data was made by a newer version of Choir Companion (format '+v+'). Please update the app.');
  if(!Array.isArray(data.songs))throw new Error('No songs found in this data.');
  const songs=[],errors=[];
  data.songs.forEach((r,i)=>{try{songs.push(Song.normalize(r));}catch(e){errors.push('Song '+(i+1)+': '+e.message);}});
  if(!songs.length)throw new Error('None of the songs could be read.'+(errors.length?' ('+errors[0]+')':''));
  return {songs,errors,format:data.format,settings:(data.settings&&typeof data.settings==='object')?data.settings:null,version:v};
 }
 /* plan(incoming, library) → items {song, existing|null, status:'new'|'same-id'|'duplicate', action:'add'|'copy'|'replace'|'skip'} */
 function plan(incoming,library){
  const byId=new Map(library.map(s=>[s.id,s])), bySig=new Map(library.map(s=>[Song.signature(s),s]));
  return incoming.map(s=>{const a=byId.get(s.id), b=bySig.get(Song.signature(s)); const existing=a||b||null;
   return {song:s,existing,status:a?'same-id':b?'duplicate':'new',action:existing?'skip':'add'};});
 }
 /* resolve(items, library) → {songs:[to save], added, replaced, skipped}. Guarantees no accidental overwrite. */
 function resolve(items,library){
  const ids=new Set(library.map(s=>s.id)); const out=[]; let added=0,replaced=0,skipped=0;
  items.forEach(it=>{
   if(it.action==='skip'){skipped++;return;}
   let s=clone(it.song); const now=new Date().toISOString();
   if(it.action==='replace'&&it.existing){s.id=it.existing.id; s.createdAt=it.existing.createdAt; s.updatedAt=now; replaced++;}
   else{
    if(it.action==='copy')s=Song.duplicate(s,s.title+' (imported)');
    else if(ids.has(s.id)){s.id=uid(); s.parts.forEach(p=>{p.id=uid();});}
    s.updatedAt=now; added++;
   }
   ids.add(s.id); out.push(s);
  });
  return {songs:out,added,replaced,skipped};
 }
 return {encode,decode,backup,plan,resolve,summary,fixQuotes};
})();