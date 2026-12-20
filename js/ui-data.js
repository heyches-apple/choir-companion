'use strict';
/* ui-data.js — Share text (copy / system share sheet), Import with preview + per-song action,
   Backup file export (share sheet or download) and Restore (merge via import preview | replace with snapshot + undo).
   D-005, D-011, D-019. Nothing changes the library until the user confirms. */
const DI={items:null,errors:[],settings:null,format:'',src:'',keep:false};
function diReset(){if(DI.keep){DI.keep=false;return;} DI.items=null; DI.errors=[]; DI.settings=null;}
function diLegacyCopy(ta){try{ta.focus(); ta.select(); ta.setSelectionRange(0,ta.value.length); return document.execCommand('copy');}catch(_){return false;}}
function diCopy(text,ta){
 if(navigator.clipboard&&window.isSecureContext)return navigator.clipboard.writeText(text).then(()=>true,()=>diLegacyCopy(ta));
 return Promise.resolve(diLegacyCopy(ta));
}

/* ---------- share ---------- */
function diShareView(el,songs,label){
 if(!songs.length){el.innerHTML='<p class="empty">No songs to share.</p>'; el.onclick=null; return;}
 const text=Share.encode(songs);
 el.innerHTML='<p>'+esc(label)+'</p>'+
  '<div class="actions"><button class="btn big primary" data-act="copy">Copy</button>'+
  (navigator.share?'<button class="btn big" data-act="send">Send…</button>':'')+'</div>'+
  '<p class="hint">Paste into Messages, email or any chat. The receiver opens Choir Companion → ☰ → Import / paste songs and pastes the whole message.</p>'+
  '<textarea id="shTxt" readonly rows="12" aria-label="Song data to share">'+esc(text)+'</textarea>'+
  '<p class="hint">'+text.length+' characters. If the receiver gets “cut off” errors, share fewer songs per message.</p>';
 el.onclick=e=>{const a=e.target.closest('[data-act]'); if(!a)return; const ta=$('#shTxt');
  if(a.dataset.act==='copy')diCopy(text,ta).then(ok=>App.toast(ok?'Copied — now paste it into a message.':'Automatic copy was blocked. The text is selected: use the system Copy.'));
  else if(a.dataset.act==='send')navigator.share({title:'Choir Companion songs',text:text}).catch(()=>{});
 };
}
App.register('share',{tab:'library',title:'Share songs',
 render(el,ids){const songs=(ids||[]).map(id=>App.song(id)).filter(Boolean);
  diShareView(el,songs,songs.length===1?'Sharing “'+songs[0].title+'”.':'Sharing '+songs.length+' songs.');}});
App.register('shareall',{tab:'library',title:'Share library',
 render(el){diShareView(el,App.songs,'Sharing your whole library ('+App.songs.length+' songs). For safekeeping, use ☰ → Backup & restore instead.');}});

/* ---------- import ---------- */
const DI_STATUS={'new':'New song','same-id':'Already in your library (same song)','duplicate':'Looks like a duplicate (same title and pitches)'};
function diLoad(text,src){
 const r=Share.decode(text);
 DI.items=Share.plan(r.songs,App.songs); DI.errors=r.errors; DI.settings=r.settings; DI.format=r.format; DI.src=src||'paste';
}
function diPreview(){
 return '<h3>Preview — '+DI.items.length+' song'+(DI.items.length===1?'':'s')+'</h3>'+
  (DI.errors.length?'<p class="warn">Some entries could not be read and will be skipped:<br>'+DI.errors.map(esc).join('<br>')+'</p>':'')+
  DI.items.map((it,i)=>{const s=it.song;
   const opts=it.existing?[['skip','Skip'],['copy','Add as a separate copy'],['replace','Replace my version']]:[['add','Import'],['skip','Skip']];
   return '<div class="imp"><div class="t">'+esc(s.title)+'</div><div class="hint">'+esc(Song.meter(s))+(s.tempoBpm?' · '+s.tempoBpm+' BPM':'')+' · '+
    Song.enabledParts(s).map(p=>esc(p.label)+' '+esc(App.spell(p.midiNote,s.referenceKey))).join(', ')+'</div>'+
    '<div class="'+(it.existing?'warn':'ok')+'">'+DI_STATUS[it.status]+'</div>'+
    '<select data-i="'+i+'" aria-label="What to do with '+esc(s.title)+'">'+opts.map(o=>'<option value="'+o[0]+'"'+(o[0]===it.action?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></div>';}).join('')+
  '<div class="actions"><button class="btn big primary" data-act="doimport">Import</button><button class="btn big" data-act="clear">Cancel</button></div>';
}
App.register('import',{tab:'library',title:'Import songs',
 unmount:diReset,
 render(el){
  if(DI.items)el.innerHTML=diPreview();
  else el.innerHTML='<p>Paste a message containing Choir Companion songs. Any chat text around it is ignored.</p>'+
   '<textarea id="impTxt" rows="10" placeholder="Touch and hold here → Paste"></textarea>'+
   '<div class="actions">'+((navigator.clipboard&&navigator.clipboard.readText)?'<button class="btn" data-act="clip">Paste from clipboard</button>':'')+
   '<button class="btn primary" data-act="read">Check songs</button></div><p id="impErr" class="err" role="alert"></p>'+
   '<p class="hint">Nothing changes until you confirm on the next screen.</p>';
  el.onchange=e=>{const t=e.target; if(t.dataset.i!=null&&DI.items)DI.items[+t.dataset.i].action=t.value;};
  el.onclick=async e=>{const a=e.target.closest('[data-act]'); if(!a)return; const act=a.dataset.act;
   if(act==='clip'){
    try{const t=await navigator.clipboard.readText(); $('#impTxt').value=t; diLoad(t); App.render(false);}
    catch(err){if(DI.items)return; const box=$('#impErr'); if(box)box.textContent=(err&&err.name==='NotAllowedError')?'The browser blocked clipboard access. Touch and hold in the box and choose Paste.':(err.message||String(err));}}
   else if(act==='read'){try{diLoad($('#impTxt').value); App.render(false);}catch(err){$('#impErr').textContent=err.message;}}
   else if(act==='clear'){DI.items=null; App.render(false);}
   else if(act==='doimport'){
    const r=Share.resolve(DI.items,App.songs);
    if(!r.songs.length){App.toast('Nothing imported ('+r.skipped+' skipped).'); return;}
    try{await App.saveSongs(r.songs);}catch(err){App.toast('Import failed: '+err.message+'. Your library was not changed.'); return;}
    DI.items=null; App.toast('Imported: '+r.added+' added, '+r.replaced+' replaced, '+r.skipped+' skipped.'); App.go('library',null,{force:true});}
  };
 }
});

/* ---------- backup & restore ---------- */
async function diExport(){
 const json=Share.backup(App.songs,App.settings), name='choir-companion-backup-'+new Date().toISOString().slice(0,10)+'.json';
 let done=false;
 try{const f=new File([json],name,{type:'application/json'});
  if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'Choir Companion backup'}); done=true;}}
 catch(e){if(e&&e.name==='AbortError')return;}
 if(!done){const u=URL.createObjectURL(new Blob([json],{type:'application/json'})); const a=document.createElement('a');
  a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),10000);}
 try{await Store.kvSet('lastBackup',new Date().toISOString());}catch(_){}
 App.toast('Backup created: '+name); App.render(true);
}
async function diUndoRestore(){
 const s=await Store.kvGet('preRestoreSnapshot'); if(!s||!Array.isArray(s.songs)){App.toast('There is no earlier library to bring back.'); return;}
 const list=[]; s.songs.forEach(r=>{try{list.push(Song.normalize(r));}catch(_){}});
 try{await Store.replaceAll(list);}catch(e){App.toast('Undo failed: '+e.message); return;}
 App.songs=list; App.sortSongs(); App.toast('Previous library restored ('+list.length+' songs).'); App.render(false);
}
async function diReplace(){
 const songs=DI.items.map(it=>it.song);
 if(!confirm('Replace your ENTIRE library ('+App.songs.length+' songs) with the '+songs.length+' songs in this backup?\n\nA snapshot of your current library is kept so you can undo.'))return;
 try{await Store.kvSet('preRestoreSnapshot',{at:new Date().toISOString(),songs:clone(App.songs)}); await Store.replaceAll(songs);}
 catch(e){App.toast('Restore failed: '+e.message+'. Your library was not changed.'); return;}
 App.songs=songs.slice(); App.sortSongs();
 if(DI.settings&&confirm('Also restore the settings saved in this backup?'))await App.saveSettings({...Settings.defaults(),...DI.settings});
 DI.items=null; App.toast('Library replaced from backup.','Undo',diUndoRestore,10000); App.render(false);
}
App.register('backup',{tab:'library',title:'Backup & restore',
 unmount:diReset,
 render(el){
  if(DI.items&&DI.src==='file'){
   el.innerHTML='<h3>Backup file read: '+DI.items.length+' song'+(DI.items.length===1?'':'s')+'</h3>'+
    (DI.errors.length?'<p class="warn">'+DI.errors.length+' entr'+(DI.errors.length===1?'y':'ies')+' could not be read and will be skipped.</p>':'')+
    '<div class="card"><h3>Merge (recommended)</h3><p>Keep your library and add songs from the file. You choose what happens to each duplicate.</p><button class="btn primary" data-act="merge">Merge…</button></div>'+
    '<div class="card"><h3>Replace</h3><p>Your library becomes exactly what is in the file. You can undo this afterwards.</p><button class="btn danger" data-act="replace">Replace library…</button></div>'+
    '<button class="btn" data-act="clear">Cancel</button>';
  }else{
   el.innerHTML='<div class="card"><h3>Back up</h3><p>Saves all '+App.songs.length+' songs and your settings in one file. On iPhone choose “Save to Files”, or AirDrop or email it to yourself.</p>'+
    '<p class="hint" id="lastB"></p><button class="btn big primary" data-act="export">💾 Export backup file</button></div>'+
    '<div class="card"><h3>Restore</h3><p>Choose a backup file (.json). Nothing changes until you pick Merge or Replace.</p>'+
    '<input type="file" id="bkFile" accept=".json,application/json,text/plain"><p id="bkErr" class="err" role="alert"></p></div>'+
    '<div class="card"><h3>Undo a restore</h3><button class="btn" data-act="undo">Bring back the library from before the last Replace</button></div>'+
    '<p class="hint">Why back up? iPhone can delete website data, especially for apps not added to the Home Screen. A backup file is your safety net. Sharing (⇪) is for sending songs to other people; backup is for recovery.</p>';
   Store.kvGet('lastBackup').then(v=>{const p=$('#lastB'); if(p)p.textContent=v?'Last backup: '+new Date(v).toLocaleString():'No backup made on this device yet.';}).catch(()=>{});
  }
  el.onchange=e=>{if(e.target.id!=='bkFile')return; const f=e.target.files&&e.target.files[0]; if(!f)return;
   const rd=new FileReader();
   rd.onload=()=>{try{diLoad(String(rd.result),'file'); App.render(false);}catch(err){$('#bkErr').textContent=err.message;}};
   rd.onerror=()=>{$('#bkErr').textContent='Could not read that file.';};
   rd.readAsText(f);};
  el.onclick=async e=>{const a=e.target.closest('[data-act]'); if(!a)return; const act=a.dataset.act;
   if(act==='export')diExport();
   else if(act==='undo'){if(confirm('Replace your current library with the one saved before the last Replace?'))diUndoRestore();}
   else if(act==='merge'){DI.src='paste'; DI.keep=true; App.go('import');}
   else if(act==='replace')diReplace();
   else if(act==='clear'){DI.items=null; App.render(false);}
  };
 }
});