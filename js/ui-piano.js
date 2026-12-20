'use strict';
/* ui-piano.js — 'piano' tab: 88-key overview canvas (C4 marked, octave labels, draggable/tappable window)
   + playable main keyboard (polyphony, glissando via pointer events). Window measured in WHITE keys (D-017):
   1.5 oct = 11, 2 oct = 15 (C–C), 3 = 22, 4 = 29. Start stored as midi of first white key (settings.pianoStart). */
const PV={W:[],ptr:new Map(),drag:null,resize:null};
for(let m=21;m<=108;m++)if(!Pitch.isBlack(m))PV.W.push(m);   /* 52 white keys A0..C8 */
const PV_WIDTH={'1.5':11,'2':15,'3':22,'4':29};
function pvCount(){return PV_WIDTH[String(App.settings.pianoOctaves)]||15;}
function pvWhiteIdx(m){let i=PV.W.indexOf(m); if(i<0)i=PV.W.indexOf(m-1); return i<0?0:i;}
function pvStartIdx(){return clamp(pvWhiteIdx(Number(App.settings.pianoStart)||48),0,PV.W.length-pvCount());}
function pvRangeTxt(){const r=$('#pvRange'); if(!r)return; const s=pvStartIdx();
 r.textContent=App.spell(PV.W[s])+' – '+App.spell(PV.W[s+pvCount()-1]);}
function pvSetStart(idx,persist){
 idx=clamp(Math.round(idx),0,PV.W.length-pvCount()); const m=PV.W[idx];
 if(m!==App.settings.pianoStart){App.settings.pianoStart=m; pvKeys(); pvDraw(); pvRangeTxt();}
 if(persist)App.saveSettings({pianoStart:App.settings.pianoStart});
}

/* ---------- main keyboard ---------- */
function pvKeys(){
 const kb=$('#kb'); if(!kb)return;
 const s=pvStartIdx(), n=pvCount(), ww=100/n, bw=ww*0.6, lab=App.settings.showLabels; let h='';
 for(let i=0;i<n;i++){const m=PV.W[s+i], isC=m%12===0;
  h+='<div class="wk'+(m===60?' c4':'')+(isC&&i?' oct':'')+'" data-m="'+m+'" style="left:'+(i*ww)+'%;width:'+ww+'%"><span>'+((lab||isC)?esc(App.spell(m)):'')+'</span></div>';}
 for(let i=0;i<n-1;i++){const m=PV.W[s+i]+1; if(!Pitch.isBlack(m))continue;
  h+='<div class="bk" data-m="'+m+'" style="left:'+((i+1)*ww-bw/2)+'%;width:'+bw+'%">'+(lab?esc(App.spell(m).replace(/-?\d+$/,'')):'')+'</div>';}
 kb.innerHTML=h;
 PV.ptr.forEach(m=>pvMark(m,true));
}
function pvMark(m,on){const k=$('#kb [data-m="'+m+'"]'); if(k)k.classList.toggle('on',on);}
function pvKeyAt(x,y){const el=document.elementFromPoint(x,y); const k=el&&el.closest?el.closest('#kb [data-m]'):null; return k?parseInt(k.dataset.m,10):null;}
function pvOff(id){
 if(!PV.ptr.has(id))return; const m=PV.ptr.get(id); PV.ptr.delete(id); AudioEngine.noteOff('p'+id);
 if(Array.from(PV.ptr.values()).indexOf(m)<0)pvMark(m,false);
}
function pvOn(id,m){pvOff(id); PV.ptr.set(id,m); App.safe(()=>AudioEngine.noteOn(m,'p'+id)); pvMark(m,true);}
function pvReleaseAll(){Array.from(PV.ptr.keys()).forEach(pvOff); PV.ptr.clear();}

/* ---------- overview ---------- */
function pvDraw(){
 const cv=$('#ov'); if(!cv)return; const W=cv.clientWidth, H=cv.clientHeight; if(!W||!H)return;
 const dpr=window.devicePixelRatio||1;
 if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr);}
 const g=cv.getContext('2d'); g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H);
 const n=PV.W.length, ww=W/n, top=14, kh=H-top;
 for(let i=0;i<n;i++){g.fillStyle=PV.W[i]===60?'#ff6b6b':'#e9e7df'; g.fillRect(i*ww+0.5,top,Math.max(1,ww-1),kh);}
 g.fillStyle='#111';
 for(let i=0;i<n-1;i++)if(Pitch.isBlack(PV.W[i]+1))g.fillRect((i+1)*ww-ww*0.3,top,ww*0.6,kh*0.6);
 g.font='10px -apple-system,sans-serif'; g.textAlign='center'; g.textBaseline='top';
 for(let i=0;i<n;i++){const m=PV.W[i]; if(m%12===0){g.fillStyle=m===60?'#ff8a8a':'#9fb0c8'; g.fillText(m===60?'C4●':'C'+(m/12-1),i*ww+ww/2,1);}}
 const s=pvStartIdx(), c=pvCount();
 g.fillStyle='rgba(0,0,0,0.5)'; g.fillRect(0,top,s*ww,kh); g.fillRect((s+c)*ww,top,W-(s+c)*ww,kh);
 g.strokeStyle='#f2a93b'; g.lineWidth=3; g.strokeRect(s*ww+1.5,top+1.5,c*ww-3,kh-3);
}
function pvX(e,cv){const r=cv.getBoundingClientRect(); return (e.clientX-r.left)/(r.width/PV.W.length);}

App.register('piano',{root:true,tab:'piano',title:'Piano',
 unmount(){pvReleaseAll(); if(PV.resize){window.removeEventListener('resize',PV.resize); PV.resize=null;}},
 render(el){
  const st=App.settings;
  el.innerHTML='<div class="pv"><div class="pvbar"><b id="pvRange"></b>'+
   '<select data-k="oct" aria-label="Keyboard width">'+[['1.5','1.5 oct'],['2','2 oct'],['3','3 oct'],['4','4 oct']].map(x=>'<option value="'+x[0]+'"'+(String(st.pianoOctaves)===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+'</select>'+
   '<select data-k="sp" aria-label="Note spelling">'+[['auto','Auto ♯/♭'],['sharps','Sharps ♯'],['flats','Flats ♭']].map(x=>'<option value="'+x[0]+'"'+(st.spelling===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+'</select>'+
   '<label class="tog"><input type="checkbox" data-k="lab"'+(st.showLabels?' checked':'')+'> Names</label>'+
   '<button class="btn sm" data-act="c4">Middle C</button></div>'+
   '<canvas id="ov" tabindex="0" aria-label="88-key overview. Drag or tap the orange window to choose the register; arrow keys also move it."></canvas>'+
   '<div id="kb" class="kb" role="group" aria-label="Piano keys"></div>'+
   '<p class="hint">Drag or tap the orange window above to move along the full A0–C8 range. Middle C (C4) is red. Turn the phone sideways for bigger keys.</p></div>';
  pvKeys(); pvRangeTxt(); pvDraw(); requestAnimationFrame(pvDraw);
  PV.resize=()=>pvDraw(); window.addEventListener('resize',PV.resize);

  const kb=$('#kb',el), cv=$('#ov',el);
  kb.onpointerdown=e=>{e.preventDefault(); const m=pvKeyAt(e.clientX,e.clientY); if(m==null)return;
   try{kb.setPointerCapture(e.pointerId);}catch(_){} pvOn(e.pointerId,m);};
  kb.onpointermove=e=>{if(!PV.ptr.has(e.pointerId))return; const m=pvKeyAt(e.clientX,e.clientY);
   if(m!=null&&m!==PV.ptr.get(e.pointerId))pvOn(e.pointerId,m);};
  const up=e=>pvOff(e.pointerId); kb.onpointerup=up; kb.onpointercancel=up; kb.onlostpointercapture=up;
  kb.oncontextmenu=e=>e.preventDefault();

  cv.onpointerdown=e=>{e.preventDefault(); const x=pvX(e,cv), s=pvStartIdx(), c=pvCount();
   const off=(x>=s&&x<=s+c)?x-s:c/2; PV.drag={id:e.pointerId,off};
   try{cv.setPointerCapture(e.pointerId);}catch(_){} pvSetStart(x-off,false);};
  cv.onpointermove=e=>{if(!PV.drag||PV.drag.id!==e.pointerId)return; pvSetStart(pvX(e,cv)-PV.drag.off,false);};
  const end=e=>{if(PV.drag&&PV.drag.id===e.pointerId){PV.drag=null; pvSetStart(pvStartIdx(),true);}};
  cv.onpointerup=end; cv.onpointercancel=end;
  cv.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault(); pvSetStart(pvStartIdx()+(e.key==='ArrowLeft'?-1:1),true);}};

  el.onchange=async e=>{const t=e.target, k=t.dataset.k;
   if(k==='oct'){const center=pvStartIdx()+pvCount()/2; await App.saveSettings({pianoOctaves:Number(t.value)}); pvSetStart(center-pvCount()/2,true); App.render(true);}
   else if(k==='sp'){await App.saveSettings({spelling:t.value}); App.render(true);}
   else if(k==='lab'){await App.saveSettings({showLabels:t.checked}); App.render(true);}
  };
  el.onclick=e=>{const a=e.target.closest('[data-act]'); if(a&&a.dataset.act==='c4')pvSetStart(pvWhiteIdx(60)-Math.floor(pvCount()/2),true);};
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)PV.ptr.clear(); /* AudioEngine.stopAll already released voices */});