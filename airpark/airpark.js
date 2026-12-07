/* 氣DAMN樂園：進場動畫 → 戳五下 → 切結書 → 主網站。一般 script；Firestore 寫入在 waiver-fs.js（module，掛 window.AirparkFS） */
"use strict";
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const reduceMotion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const MO={fast:160,base:280,slow:460,layout:560,out:"cubic-bezier(.2,.9,.25,1)",in:"cubic-bezier(.4,0,1,1)",spring:"cubic-bezier(.3,1.3,.5,1)"};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const anim=(el,kf,o)=>reduceMotion()?{finished:Promise.resolve()}:el.animate(kf,o);
const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(_){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}}};
const PASS_KEY="airpark-pass",SND_KEY="airpark-sound";
const FIRST_DAY=new Date(2026,11,8);   /* 活動第一天：用來算是否未滿十八歲 */

/* ===== 提示 ===== */
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove("show"),2600)}

/* ===== 音效：全頁唯一的 AudioContext，使用者操作後才建立；一次操作只響一種 ===== */
const Sfx=(()=>{
  let ctx=null,out=null,nz=null,pend=null,gestAt=-1e9;const last={};
  const on=()=>store.get(SND_KEY,true)!==false;
  function init(){if(ctx&&ctx.state==="closed")ctx=null;if(ctx)return true;
    try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;ctx=new AC();out=ctx.createGain();out.gain.value=1;
      const cp=ctx.createDynamicsCompressor();cp.threshold.value=-14;cp.knee.value=12;cp.ratio.value=6;cp.attack.value=.003;cp.release.value=.15;out.connect(cp);cp.connect(ctx.destination);
      const b=ctx.createBuffer(1,Math.round(ctx.sampleRate*.05),ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);nz=b;
      const u=ctx.createBufferSource();u.buffer=ctx.createBuffer(1,1,ctx.sampleRate);u.connect(ctx.destination);u.start(0);return true}catch(_){ctx=null;return false}}
  function tone(f0,f1,dur,vol,type="sine",at=0){const t=ctx.currentTime+.02+at,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);if(f1!==f0)o.frequency.exponentialRampToValueAtTime(f1,t+dur);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(out);o.start(t);o.stop(t+dur+.03)}
  function tick(vol,freq=2600,at=0){const t=ctx.currentTime+.02+at,n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();n.buffer=nz;f.type="bandpass";f.frequency.value=freq;f.Q.value=1.2;
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+.035);n.connect(f).connect(g).connect(out);n.start(t)}
  const K={
    tap(){tick(.16,2200);tone(880,700,.045,.08)},
    enter(){tone(523,784,.1,.14);tone(1047,1568,.14,.08,"sine",.06);tick(.14,2000)},
    back(){tone(784,494,.11,.13);tick(.1,1500)},
    check(){tick(.2,3200);tone(1200,1700,.05,.09)},
    ok(){tone(784,784,.08,.13);tone(1175,1175,.18,.11,"sine",.07)},
    no(){tone(300,170,.13,.15,"triangle");tick(.12,900)},
    /* 戳氣墊：短而軟的「啵」，第 n 下音高往上 */
    pop(n=0){const f=330*Math.pow(1.12,n);tone(f,f*2.1,.09,.18,"sine");tick(.12,1400+n*200)},
    fete(){[523,659,784,1047,1319].forEach((f,i)=>{tone(f,f,.22,.13,"triangle",i*.11);tone(f*2,f*2,.16,.05,"sine",i*.11+.03)});
      [0,.04,.3,.42,.66,.8,1.02,1.2,1.45].forEach((t,i)=>tick(.1,3000+i*260,.55+t));[1047,1319,1568].forEach(f=>tone(f,f,.9,.07,"sine",.62));tone(2093,2093,.5,.04,"sine",1.1)},
  };
  function fire(k,a){if(!on()||document.hidden||!K[k])return;const t=performance.now();if(!ctx&&!(t-gestAt<1000&&init()))return;
    if(t-(last[k]||-1e9)<40)return;last[k]=t;const go=()=>{try{K[k](a)}catch(_){}};if(ctx.state==="running")go();else ctx.resume().then(go,()=>{})}
  function queue(k,pri,a){if(!K[k])return;if(!pend)setTimeout(()=>{const p=pend;pend=null;if(p)fire(p.k,p.a)},0);else if(pri<=pend.pri)return;pend={k,pri,a}}
  const begin=()=>{gestAt=performance.now();if(on()&&ctx&&ctx.state!=="running")ctx.resume().catch(()=>{})};
  addEventListener("pointerdown",begin,true);addEventListener("keydown",begin,true);addEventListener("pointerup",begin,true);
  addEventListener("click",e=>{begin();const m=e.target.closest&&e.target.closest("[data-sfx]");const k=m?m.dataset.sfx:(e.target.closest&&e.target.closest("button,summary,.pbox")?"tap":"");if(k)queue(k,1)},true);
  return {play:(k,a)=>queue(k,k==="fete"?3:2,a),result:ok=>queue(ok?"ok":"no",2)};
})();
function syncSnd(){$("#sndBtn").classList.toggle("off",store.get(SND_KEY,true)===false)}
$("#sndBtn").addEventListener("click",()=>{const on=store.get(SND_KEY,true)===false;store.set(SND_KEY,on);syncSnd();if(on)Sfx.play("check")});
syncSnd();

/* ===== 處理中防呆：350ms 後才顯示，12 秒後可先關掉 ===== */
const Busy={n:0,el:null,t:0,t2:0};
function busyKey(e){if(Busy.n&&!(Busy.el&&Busy.el.contains(e.target))){e.preventDefault();e.stopPropagation()}}
function busyOff(){clearTimeout(Busy.t);clearTimeout(Busy.t2);removeEventListener("keydown",busyKey,true);if(Busy.el)Busy.el.classList.remove("on","show","long")}
function busyOn(label){let el=Busy.el;
  if(!el){el=Busy.el=document.createElement("div");el.className="busy";el.setAttribute("role","status");
    el.innerHTML=`<div class="busy-pill"><i class="busy-spin" aria-hidden="true"></i><b class="busy-t"></b><button type="button" class="busy-x">先關掉</button></div>`;
    el.querySelector(".busy-x").addEventListener("click",()=>{Busy.n=0;busyOff()});document.body.appendChild(el)}
  const t=el.querySelector(".busy-t");t.textContent=label;if(Busy.n++)return;
  el.classList.add("on");if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();addEventListener("keydown",busyKey,true);
  Busy.t=setTimeout(()=>el.classList.add("show"),350);
  Busy.t2=setTimeout(()=>{t.textContent="還在處理，網路可能比較慢…";el.classList.add("show","long")},12000)}
async function busyRun(fn,label="處理中…"){busyOn(label);try{return await fn()}finally{if(Busy.n>0&&!--Busy.n)busyOff()}}

/* ===== 區塊浮入：新頁看得到的區塊由下往上滑入；之後捲進畫面的再各自浮入 ===== */
function enterPage(page){
  const vh=innerHeight,dy=Math.min(vh*.14,120),blocks=$$(".fx",page);
  if(reduceMotion())return;
  const seen=new Set();
  blocks.forEach(el=>{const r=el.getBoundingClientRect();if(r.top<vh&&r.bottom>0){seen.add(el);const d=200*Math.max(0,Math.min(1,r.top/vh));
    el.animate([{opacity:0,transform:`translateY(${dy}px)`},{opacity:1,transform:"none"}],{duration:480,easing:MO.out,delay:d,fill:"backwards"})}});
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;io.unobserve(e.target);
    e.target.animate([{opacity:0,transform:"translateY(24px)"},{opacity:1,transform:"none"}],{duration:MO.slow,easing:MO.out})}),{rootMargin:"0px 0px -8% 0px"});
  blocks.filter(el=>!seen.has(el)).forEach(el=>io.observe(el));
}

/* ===== 舞台：進場動畫 ===== */
const stage=$("#stage"),mascot=$("#mascot"),meter=$$("#meter i");
let phase="intro",pokes=0,introAnims=[];
function introFinish(){introAnims.forEach(a=>{try{a.finish()}catch(_){}});introAnims=[]}
async function intro(){
  const A=(el,kf,o)=>{if(reduceMotion())return null;const a=el.animate(kf,{fill:"backwards",...o});introAnims.push(a);return a};
  const wash=document.createElement("div");wash.className="wash";stage.prepend(wash);
  A(wash,[{opacity:1},{opacity:0}],{duration:700,easing:"linear",fill:"forwards"});
  /* 椰子樹從畫面外側往內搖進來（左邊那棵從左、右邊那棵從右） */
  $$(".palm",stage).forEach(p=>{const r=p.classList.contains("r");A(p,[{transform:`translateX(${r?"":"-"}40%) rotate(${r?-14:14}deg)`,opacity:0},{transform:"none",opacity:1}],{duration:900,easing:MO.out,delay:r?370:250})});
  $$(".cloud",stage).forEach((c,i)=>A(c,[{transform:"translateY(30%) scale(.6)",opacity:0},{transform:"translateY(-4%) scale(1.04)",opacity:1,offset:.7},{transform:"none",opacity:1}],{duration:900,easing:MO.out,delay:300+i*110}));
  $$(".lp",stage).forEach((c,i)=>A(c,[{transform:"scale(0,0)",opacity:0},{transform:"scale(1.25,.7)",opacity:1,offset:.45},{transform:"scale(.88,1.18)",offset:.7},{transform:"scale(1.04,.96)",offset:.86},{transform:"none",opacity:1}],{duration:760,easing:"ease-out",delay:850+i*130}));
  A($("#glow"),[{opacity:0},{opacity:1}],{duration:MO.slow,easing:"linear",delay:1500});
  $$("#ttlSub span").forEach((s,i)=>A(s,[{transform:"translateY(110%)"},{transform:"none"}],{duration:520,easing:MO.out,delay:1800+i*90}));
  A(mascot,[{transform:"translateY(140%) scale(.8,1.2)"},{transform:"translateY(-18%) scale(.92,1.1)",offset:.55},{transform:"translateY(0) scale(1.18,.82)",offset:.75},{transform:"scale(.96,1.04)",offset:.9},{transform:"none"}],{duration:900,easing:"ease-out",delay:2000});
  try{await Promise.all(introAnims.map(a=>a.finished))}catch(_){}
  wash.remove();
  if(phase!=="intro")return;
  toPlay();
}
function toPlay(){if(phase!=="intro")return;phase="play";introFinish();$(".wash",stage)?.remove();
  stage.classList.add("play");$$(".palm",stage).forEach(p=>p.classList.add("sway"));$$(".cloud",stage).forEach(c=>c.classList.add("drift"));
  setTimeout(()=>{if(phase==="play"&&pokes===0)nudge()},2600)}
function squash(el,k=1){return anim(el,[{transform:"none"},{transform:`scale(${1+.22*k},${1-.26*k})`,offset:.25},{transform:`scale(${1-.1*k},${1+.14*k})`,offset:.55},{transform:`scale(${1+.04*k},${1-.03*k})`,offset:.8},{transform:"none"}],{duration:560,easing:"ease-out"})}
function nudge(){squash(mascot,.4)}

/* ===== 戳五下：畫面上每一樣東西（標準字每一塊、雲、椰子樹、吉祥物）都能戳 =====
   圖片是長方形但內容不規則：先把每張圖縮小取透明度，點下去時從最上層往下找「那一點不透明」的圖 */
const pks=$$(".pk",stage),alphaMap=new Map();
function readAlpha(img){try{const w=Math.max(1,Math.round(img.naturalWidth/6)),h=Math.max(1,Math.round(img.naturalHeight/6));
  const cv=document.createElement("canvas");cv.width=w;cv.height=h;const g=cv.getContext("2d",{willReadFrequently:true});g.drawImage(img,0,0,w,h);
  alphaMap.set(img,{w,h,d:g.getImageData(0,0,w,h).data})}catch(_){alphaMap.set(img,null)}}
pks.forEach(img=>{if(img.complete&&img.naturalWidth)readAlpha(img);else img.addEventListener("load",()=>readAlpha(img),{once:true})});
function hitAt(x,y){let best=null,ba=40;                         /* 半透明的雲疊在吉祥物上時，點到的是比較實的那一層 */
  for(let i=pks.length-1;i>=0;i--){const img=pks[i],r=img.getBoundingClientRect();
    if(x<r.left||x>r.right||y<r.top||y>r.bottom)continue;
    const m=alphaMap.get(img);if(!m)return best||img;               /* 讀不到透明度就以外框為準 */
    const px=Math.min(m.w-1,Math.floor((x-r.left)/r.width*m.w)),py=Math.min(m.h-1,Math.floor((y-r.top)/r.height*m.h)),a=m.d[(py*m.w+px)*4+3];
    if(a>=200)return img;
    if(a>ba){best=img;ba=a}}
  return best}
function puff(x,y){const p=document.createElement("span");p.className="puff";p.textContent="氣";const r=stage.getBoundingClientRect();
  p.style.left=(x-r.left-17)+"px";p.style.top=(y-r.top-40)+"px";stage.appendChild(p);
  const dx=(Math.random()*2-1)*90,rot=(Math.random()*2-1)*40;
  anim(p,[{opacity:0,transform:"scale(.4)"},{opacity:1,transform:`translate(${dx*.3}px,-30px) scale(1.2)`,offset:.25},{opacity:0,transform:`translate(${dx}px,-150px) rotate(${rot}deg) scale(.9)`}],{duration:900,easing:MO.out}).finished.then(()=>p.remove())}
function poke(el,x,y){
  if(phase!=="play"||pokes>=5)return;
  meter[pokes].classList.add("on");pokes++;Sfx.play("pop",pokes-1);
  const r=el.getBoundingClientRect();puff(x??r.left+r.width/2,y??r.top+r.height*.3);
  squash(el,el.classList.contains("cloud")||el.classList.contains("palm")?.6:1);
  if(pokes>=5)setTimeout(celebrate,420);
}
stage.addEventListener("pointerdown",e=>{
  if(e.target.closest(".corner"))return;
  if(phase==="intro"){toPlay();return}
  if(phase!=="play")return;
  const el=hitAt(e.clientX,e.clientY);if(el){e.preventDefault();poke(el,e.clientX,e.clientY)}});
mascot.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();poke(mascot)}});
async function celebrate(){
  phase="done";Sfx.play("fete");
  const r=$("#logo").getBoundingClientRect();
  for(let i=0;i<14;i++){const a=(i/14)*Math.PI*2;setTimeout(()=>puff(r.left+r.width/2+Math.cos(a)*40,r.top+r.height/2+Math.sin(a)*40),i*25)}
  $$(".cloud",stage).forEach((c,i)=>anim(c,[{transform:"none"},{transform:`translate(${(i%2?1:-1)*30}%,-10%) scale(1.5)`,opacity:0}],{duration:900,easing:MO.in,delay:300,fill:"forwards"}));
  anim(mascot,[{transform:"none"},{transform:"scale(1.3,1.3)"},{transform:"translateY(-30%) scale(1.1)",opacity:0}],{duration:800,easing:MO.out,delay:200,fill:"forwards"});
  $$(".lp",stage).forEach((c,i)=>anim(c,[{transform:"none"},{transform:"scale(1.12)",offset:.4},{transform:"none"}],{duration:600,easing:MO.spring,delay:i*40}));
  await wait(reduceMotion()?0:1100);
  toWaiver();
}

/* ===== 換頁 ===== */
async function leaveStage(){
  if(stage.hidden)return;
  $("#skipBtn").hidden=true;
  await anim(stage,[{transform:"none",opacity:1},{transform:"translateY(-100%)",opacity:1}],{duration:620,easing:MO.in,fill:"forwards"}).finished.catch(()=>{});
  stage.hidden=true;document.body.classList.remove("locked");
}
async function toWaiver(){phase="done";await leaveStage();$("#main").hidden=true;const w=$("#waiver");w.hidden=false;scrollTo(0,0);dateLine();enterPage(w)}
$("#skipBtn").addEventListener("click",()=>toWaiver());

/* ===== 切結書：日期、未成年、簽名、驗證、下載 PDF、送出 ===== */
const form=$("#wvForm");
function rocDate(d){return `中華民國 ${d.getFullYear()-1911} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日`}
function dateLine(){$("#dateLine").textContent=rocDate(new Date())}

/* 簽名板（簽名視窗裡那一塊）。筆跡用藍黑色，像原子筆 */
const PEN="#1d2f6f";
class SigPad{
  constructor(box){this.box=box;this.cv=$("canvas",box);this.ctx=this.cv.getContext("2d");this.strokes=0;
    let last=null;const pos=e=>{const r=this.cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
    this.cv.addEventListener("pointerdown",e=>{e.preventDefault();this.cv.setPointerCapture(e.pointerId);last=pos(e);this.dot(last)});
    this.cv.addEventListener("pointermove",e=>{if(!last)return;const p=pos(e);this.line(last,p);last=p});
    const end=()=>{if(last){last=null;this.strokes++;this.box.classList.remove("bad")}};
    this.cv.addEventListener("pointerup",end);this.cv.addEventListener("pointercancel",end);
    $(".redo",box).addEventListener("click",()=>this.clear());}
  size(){const r=this.cv.getBoundingClientRect(),dpr=Math.max(1,devicePixelRatio||1);if(!r.width)return;this.cv.width=Math.round(r.width*dpr);this.cv.height=Math.round(r.height*dpr);
    this.ctx.setTransform(dpr,0,0,dpr,0,0);this.ctx.lineCap="round";this.ctx.lineJoin="round";this.ctx.lineWidth=2.6;this.ctx.strokeStyle=this.ctx.fillStyle=PEN}
  dot(p){this.ctx.beginPath();this.ctx.arc(p[0],p[1],1.3,0,Math.PI*2);this.ctx.fill()}
  line(a,b){this.ctx.beginPath();this.ctx.moveTo(a[0],a[1]);this.ctx.lineTo(b[0],b[1]);this.ctx.stroke()}
  clear(){this.strokes=0;this.size()}
  empty(){return this.strokes===0}
  /* 輸出 PNG：裁掉空白，寬度縮到 600px 以內 */
  png(){const {width:w,height:h}=this.cv,d=this.ctx.getImageData(0,0,w,h).data;let x0=w,y0=h,x1=0,y1=0;
    for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2)if(d[(y*w+x)*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    const pad=12;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w,x1+pad);y1=Math.min(h,y1+pad);
    const cw=x1-x0,ch=y1-y0,k=Math.min(1,600/cw),c=document.createElement("canvas");c.width=Math.max(1,Math.round(cw*k));c.height=Math.max(1,Math.round(ch*k));
    c.getContext("2d").drawImage(this.cv,x0,y0,cw,ch,0,0,c.width,c.height);return c.toDataURL("image/png")}
}
const sigs={P:null,G:null};
const dlg=$("#signDlg"),pad=new SigPad($("#sigPad"));let sigFor="P";
function openSign(k){sigFor=k;$("#sdTitle").textContent=k==="P"?"立切結書人簽名":"法定代理人簽名";dlg.showModal();pad.clear();Sfx.play("open")}
function closeSign(){const done=()=>dlg.close();if(reduceMotion()){done();return}
  dlg.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(8px) scale(.97)"}],{duration:MO.fast,easing:MO.in}).finished.then(done,done)}
$$(".sigslot",form).forEach(b=>b.addEventListener("click",()=>openSign(b.dataset.sig)));
$("#sdCancel").addEventListener("click",closeSign);
dlg.addEventListener("cancel",e=>{e.preventDefault();closeSign()});
$("#sdOk").addEventListener("click",()=>{
  if(pad.empty()){$("#sigPad").classList.add("bad");Sfx.play("no");return}
  const url=pad.png();sigs[sigFor]=url;const slot=$(`.sigslot[data-sig="${sigFor}"]`,form);$("img",slot).src=url;slot.classList.add("done");
  slot.closest(".fld").classList.remove("bad");Sfx.play("ok");closeSign()});

function birthInfo(){const y=+form.by.value,m=+form.bm.value,d=+form.bd.value;
  if(!/^\d{4}$/.test(form.by.value)||!m||!d)return null;const dt=new Date(y,m-1,d);
  if(dt.getFullYear()!==y||dt.getMonth()!==m-1||dt.getDate()!==d||y<1900||dt>new Date())return null;
  const adultOn=new Date(y+18,m-1,d);return {iso:`${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`,minor:adultOn>FIRST_DAY}}
/* 未滿十八歲：紙上「法定代理人」那一列才打開（成年人那列保持斜線、不能填） */
function setGuard(on){const g=$("#guard");if(on===g.classList.contains("on"))return;g.classList.toggle("on",on);
  const slot=$('.sigslot[data-sig="G"]',form);slot.disabled=!on;$(".ph",slot).textContent=on?"點這裡簽名":"未滿十八歲才需要";
  form.guardianName.disabled=form.guardianRel.disabled=!on;
  if(on)anim(g,[{backgroundColor:"#fff6d6"},{backgroundColor:"transparent"}],{duration:900,easing:"ease-out"});
  else{sigs.G=null;slot.classList.remove("done");form.guardianName.value=form.guardianRel.value="";$$(".fld",g).concat($('[data-f="guardianRel"]',form)).forEach(f=>f.classList.remove("bad"))}}
["by","bm","bd"].forEach(n=>form[n].addEventListener("input",()=>{form[n].value=form[n].value.replace(/\D/g,"");const b=birthInfo();setGuard(!!(b&&b.minor));
  if(n==="by"&&form.by.value.length===4)form.bm.focus();if(n==="bm"&&form.bm.value.length===2)form.bd.focus()}));
form.phone.addEventListener("input",()=>{form.phone.value=form.phone.value.replace(/\D/g,"")});
form.addEventListener("change",e=>{if(e.target.name==="photo"||e.target.name==="agree"){e.target.closest(".fld").classList.remove("bad");Sfx.play("check")}});
form.addEventListener("input",e=>{const f=e.target.closest(".fld");if(f)f.classList.remove("bad")});

function validate(){
  const bad=[],v=n=>form[n].value.trim(),mark=f=>bad.push($(`[data-f="${f}"]`,form));
  $$(".fld.bad",form).forEach(f=>f.classList.remove("bad"));
  const photo=form.querySelector('input[name="photo"]:checked');if(!photo)mark("photo");
  if(!form.agree.checked)mark("agree");
  if(!sigs.P)mark("sig");
  for(const n of ["name","studentId"])if(!v(n))mark(n);
  if(!/^09\d{8}$/.test(v("phone")))mark("phone");
  const b=birthInfo();if(!b)mark("birth");
  for(const n of ["emgName","emgRel"])if(!v(n))mark(n);
  if(b&&b.minor){if(!sigs.G)mark("guardianSig");if(!v("guardianName"))mark("guardianName");if(!v("guardianRel"))mark("guardianRel")}
  if(bad.length){bad.forEach(f=>f.classList.add("bad"));const top=bad.map(f=>f.getBoundingClientRect().top+scrollY).sort((a,b)=>a-b)[0];
    scrollTo({top:Math.max(0,top-90),behavior:reduceMotion()?"auto":"smooth"});Sfx.play("no");return null}
  const data={v:1,name:v("name"),studentId:v("studentId"),phone:v("phone"),birth:b.iso,emgName:v("emgName"),emgRel:v("emgRel"),
    photoConsent:photo.value==="1",agree:true,minor:b.minor,sig:sigs.P};
  if(b.minor)Object.assign(data,{guardianName:v("guardianName"),guardianRel:v("guardianRel"),guardianSig:sigs.G});
  return data;
}

/* ===== 下載 PDF：照紙上的排版畫成一張 A4（150dpi），包成 PDF 檔 ===== */
const WvPdf=(()=>{
  const PT=595.28,PH=841.89,S=1240/PT,M=50,R=PT-M,SERIF='"Noto Serif TC","Songti TC","PMingLiU",serif';
  const NOBR="，。、；：）」』！？…％";
  function wrap(g,text,w){const out=[];let line="";for(const ch of text){const t=line+ch;
      if(g.measureText(t).width>w&&line){if(NOBR.includes(ch)){out.push(t);line="";continue}out.push(line);line=ch}else line=t}
    if(line)out.push(line);return out}
  function spaced(g,text,cx,y,sp){const ws=[...text].map(c=>g.measureText(c).width),tw=ws.reduce((a,b)=>a+b,0)+sp*(ws.length-1);let x=cx-tw/2;
    [...text].forEach((c,i)=>{g.fillText(c,x,y);x+=ws[i]+sp})}
  const loadImg=src=>new Promise(r=>{if(!src)return r(null);const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src});
  async function canvas(d){
    const all=form.textContent+Object.values(d).join("");
    try{await Promise.all([document.fonts.load(`400 16px "Noto Serif TC"`,all),document.fonts.load(`700 16px "Noto Serif TC"`,all)])}catch(_){}
    const c=document.createElement("canvas");c.width=1240;c.height=1754;const g=c.getContext("2d");
    g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.scale(S,S);g.fillStyle="#1a1a1a";g.strokeStyle="#222";g.lineWidth=.6;g.textBaseline="alphabetic";
    const F=(sz,w=400)=>g.font=`${w} ${sz}px ${SERIF}`;
    const box=(x,y,w,h)=>g.strokeRect(x,y,w,h);
    const cell=(t,x,y,w,h,sz=10.5,center=false)=>{F(sz);const lines=String(t).split("\n");const lh=sz*1.35,ty=y+h/2-(lines.length-1)*lh/2+sz*.36;
      lines.forEach((ln,i)=>{const tw=g.measureText(ln).width;g.fillText(ln,center?x+(w-tw)/2:x+6,ty+i*lh)})};
    const pen=()=>g.fillStyle="#1d2f6f",ink=()=>g.fillStyle="#1a1a1a";
    /* 標題 */
    F(12);spaced(g,"南臺科技大學學生會",PT/2,52,3.5);F(20,700);spaced(g,"氣墊樂園活動參加者切結書",PT/2,84,8);
    /* 活動資訊表 */
    let y=100;const c1=M,c2=M+70,c3=M+290,c4=M+345,rh=21;
    box(c1,y,R-c1,rh*3);g.beginPath();[y+rh,y+rh*2].forEach(yy=>{g.moveTo(c1,yy);g.lineTo(R,yy)});[c2].forEach(x=>{g.moveTo(x,y);g.lineTo(x,y+rh*3)});g.moveTo(c3,y);g.lineTo(c3,y+rh);g.moveTo(c4,y);g.lineTo(c4,y+rh);g.stroke();
    cell("活動名稱",c1,y,c2-c1,rh,10,true);cell("校園紓壓體驗活動－氣墊城堡",c2,y,c3-c2,rh,10);cell("主辦單位",c3,y,c4-c3,rh,10,true);cell("南臺科技大學學生會",c4,y,R-c4,rh,10);
    cell("活動日期",c1,y+rh,c2-c1,rh,10,true);cell("中華民國115年12月8日至12月10日，每日11時00分至21時00分",c2,y+rh,R-c2,rh,10);
    cell("活動地點",c1,y+rh*2,c2-c1,rh,10,true);cell("天圓地方周邊活動場域（紓壓體驗區）",c2,y+rh*2,R-c2,rh,10);
    y+=rh*3+20;
    /* 本文：字太多時自動縮小，整份放進一頁 */
    const lead=$(".p-lead",form).textContent.trim();
    const arts=$$(".p-arts>li",form).map(li=>{const parts=[];let main="";
      li.childNodes.forEach(n=>{if(n.nodeType===1&&n.classList.contains("p-sub"))parts.push({t:n.textContent.trim(),ind:1});
        else if(n.nodeType===1&&n.classList.contains("p-cont"))parts.push({t:n.textContent.trim(),ind:0});
        else if(n.nodeType===1&&n.classList.contains("p-photo"))main+="本人"+(d.photoConsent?"☑同意 □不同意":"□同意 ☑不同意")+"。";
        else main+=n.textContent});
      return {n:li.dataset.n,main:main.replace(/\s+/g,""),parts}});
    let sz=10.5;
    const measure=s=>{F(s);const lh=s*1.72;let h=wrap(g,"　　"+lead,R-M).length*lh;
      arts.forEach(a=>{h+=wrap(g,a.main,R-M-26).length*lh;a.parts.forEach(p=>h+=wrap(g,p.t,R-M-26-(p.ind?12:0)).length*lh)});return h};
    while(sz>8.5&&measure(sz)>340)sz-=.25;
    F(sz);const lh=sz*1.72;
    wrap(g,"　　"+lead,R-M).forEach(l=>{y+=lh;g.fillText(l,M,y)});
    arts.forEach(a=>{wrap(g,a.main,R-M-26).forEach((l,i)=>{y+=lh;if(!i)g.fillText(a.n,M,y);g.fillText(l,M+26,y)});
      a.parts.forEach(p=>wrap(g,p.t,R-M-26-(p.ind?12:0)).forEach(l=>{y+=lh;g.fillText(l,M+26+(p.ind?12:0),y)}))});
    y+=lh*1.3;g.fillText("此　致",M,y);y+=lh*1.2;F(12);g.fillText("南臺科技大學學生會",M+24,y);
    F(sz);y+=lh*1.3;g.fillText("☑ 本人已詳細閱讀並充分了解上述各條內容，同意確實遵守。",M,y);
    /* 簽名表 */
    y+=12;const s1=M,s2=M+80,s3=M+300,s4=M+372,hs=[30,26,26,26,52],tot=hs.reduce((a,b)=>a+b,0),ys=[y];hs.forEach(h=>ys.push(ys[ys.length-1]+h));
    box(s1,y,R-s1,tot);g.beginPath();
    [[s1,ys[2]],[s1,ys[3]],[s1,ys[4]]].forEach(([x,yy])=>{g.moveTo(x,yy);g.lineTo(R,yy)});g.moveTo(s3,ys[1]);g.lineTo(R,ys[1]);
    [s2,s3,s4].forEach(x=>{g.moveTo(x,y);g.lineTo(x,y+tot)});g.stroke();
    cell("立切結書人\n簽　　名",s1,ys[0],s2-s1,ys[2]-ys[0],10,true);cell("姓名（正楷）",s3,ys[0],s4-s3,hs[0],9.5,true);cell("系級／學號",s3,ys[1],s4-s3,hs[1],10,true);
    cell("手機號碼",s1,ys[2],s2-s1,hs[2],10,true);cell("出生日期",s3,ys[2],s4-s3,hs[2],10,true);
    cell("緊急聯絡人",s1,ys[3],s2-s1,hs[3],10,true);cell("關係／電話",s3,ys[3],s4-s3,hs[3],10,true);
    cell("法定代理人\n簽　　名\n（未滿十八歲者）",s1,ys[4],s2-s1,hs[4],9,true);cell("關係／電話",s3,ys[4],s4-s3,hs[4],10,true);
    pen();const [by,bm,bd]=d.birth.split("-").map(Number);
    cell(d.name,s4,ys[0],R-s4,hs[0],13);cell(d.studentId,s4,ys[1],R-s4,hs[1],12);cell(d.phone,s2,ys[2],s3-s2,hs[2],12);
    cell(`${by} 年 ${bm} 月 ${bd} 日`,s4,ys[2],R-s4,hs[2],12);cell(d.emgName,s2,ys[3],s3-s2,hs[3],12);cell(d.emgRel,s4,ys[3],R-s4,hs[3],12);
    if(d.minor){cell(d.guardianRel,s4,ys[4],R-s4,hs[4],12);F(8.5);ink();g.fillText("姓名",s2+5,ys[5]-6);pen();F(11);g.fillText(d.guardianName,s2+28,ys[5]-6)}
    const fit=(im,x,yy,w,h)=>{if(!im)return;const k=Math.min(w/im.width,h/im.height);g.drawImage(im,x+(w-im.width*k)/2,yy+(h-im.height*k)/2,im.width*k,im.height*k)};
    fit(await loadImg(d.sig),s2+4,ys[0]+3,s3-s2-8,ys[2]-ys[0]-6);if(d.minor)fit(await loadImg(d.guardianSig),s2+4,ys[4]+2,s3-s2-8,hs[4]-16);
    ink();F(12);spaced(g,rocDate(new Date(d.at||Date.now())).replace(/ /g,""),PT/2,ys[5]+34,6);
    return c}
  /* 最小的 PDF：一頁、一張 JPEG 鋪滿 A4 */
  async function pdf(d){const c=await canvas(d);
    const jpg=new Uint8Array(await (await new Promise(r=>c.toBlob(r,"image/jpeg",.9))).arrayBuffer());
    const enc=s=>new TextEncoder().encode(s),parts=[],offs=[];let len=0;const push=b=>{parts.push(b);len+=b.length};
    push(enc("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"));
    const obj=(n,body,stream)=>{offs[n]=len;push(enc(`${n} 0 obj\n${body}\n`));if(stream){push(enc("stream\n"));push(stream);push(enc("\nendstream\n"))}push(enc("endobj\n"))};
    const content=enc(`q ${PT} 0 0 ${PH} 0 0 cm /Im0 Do Q`);
    obj(1,"<</Type/Catalog/Pages 2 0 R>>");obj(2,"<</Type/Pages/Kids[3 0 R]/Count 1>>");
    obj(3,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PT} ${PH}]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>`);
    obj(4,`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>`,jpg);
    obj(5,`<</Length ${content.length}>>`,content);
    const xref=len;push(enc(`xref\n0 6\n0000000000 65535 f \n${[1,2,3,4,5].map(n=>String(offs[n]).padStart(10,"0")+" 00000 n \n").join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`));
    return new Blob(parts,{type:"application/pdf"})}
  function save(blob,name){const a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;const t=new Date(),z=n=>String(n).padStart(2,"0");a.download=`airpark-waiver-${t.getFullYear()}${z(t.getMonth()+1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}.pdf`   /* 檔名只用英數：有些瀏覽器遇到中文檔名會變成沒有副檔名的 download */;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
  return {pdf,save,canvas};
})();
let lastPdf=null;   /* 送出後主網站的「下載我的切結書」用（只留在這次開著的頁面，不存到裝置） */
$("#pdfBtn").addEventListener("click",async()=>{const data=validate();if(!data)return;
  try{const blob=await busyRun(()=>WvPdf.pdf(data),"產生 PDF…");WvPdf.save(blob,data.name);Sfx.play("ok")}catch(_){Sfx.result(false);toast("PDF 產生失敗，請再試一次")}});

form.addEventListener("submit",async e=>{
  e.preventDefault();const data=validate();if(!data)return;
  try{
    const id=await busyRun(async()=>{
      for(let i=0;i<30&&!window.AirparkFS;i++)await wait(200);   /* module 還沒載完時稍等 */
      if(!window.AirparkFS)throw Object.assign(new Error("load"),{code:"unavailable"});
      const id=await window.AirparkFS.submit(data);
      try{lastPdf={blob:await WvPdf.pdf({...data,at:Date.now()}),name:data.name}}catch(_){lastPdf=null}
      return id;
    },"送出中…");
    store.set(PASS_KEY,{name:data.name,at:Date.now(),code:id.slice(0,6).toUpperCase()});
    Sfx.result(true);toast("切結書已送出");
    form.reset();sigs.P=sigs.G=null;$$(".sigslot",form).forEach(s=>s.classList.remove("done"));setGuard(false);
    await toMainFrom($("#waiver"));
  }catch(err){
    Sfx.result(false);
    toast(err&&err.code==="permission-denied"?"送出失敗：系統還沒開放收件，請洽現場工作人員":"送出失敗，請確認網路後再送一次");
  }
});
async function toMainFrom(page){
  await anim(page,[{opacity:1},{opacity:0}],{duration:220,easing:MO.in}).finished.catch(()=>{});
  page.hidden=true;page.style.opacity="";const m=$("#main");m.hidden=false;renderPass();scrollTo(0,0);enterPage(m)}

/* ===== 主網站：入場憑證、再簽一份、常見問題展開 ===== */
function renderPass(){const p=store.get(PASS_KEY,null);$("#pass").hidden=!p;if(!p)return;
  $("#passName").textContent=p.name;
  const d=new Date(p.at);$("#passWhen").textContent=`簽署於 ${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
  $("#passPdf").hidden=!lastPdf;
  $("#passCode").innerHTML=String(p.code).split("").map(c=>`<b>${esc(c)}</b>`).join("")}
$("#passPdf").addEventListener("click",()=>{if(lastPdf){WvPdf.save(lastPdf.blob,lastPdf.name);Sfx.play("ok")}});
$("#againBtn").addEventListener("click",async()=>{const m=$("#main");
  await anim(m,[{opacity:1},{opacity:0}],{duration:220,easing:MO.in}).finished.catch(()=>{});
  m.hidden=true;m.style.opacity="";const w=$("#waiver");w.hidden=false;scrollTo(0,0);dateLine();enterPage(w)});
$$(".faq details").forEach(d=>{const w=$(".dw",d);
  $("summary",d).addEventListener("click",e=>{e.preventDefault();(d._a||{cancel(){}}).cancel();
    if(reduceMotion()){d.open=!d.open;return}
    if(!d.open){d.open=true;const h=w.scrollHeight;d._a=w.animate([{height:"0px",opacity:0},{height:h+"px",opacity:1}],{duration:MO.layout,easing:MO.out});Sfx.play("check")}
    else{d._a=w.animate([{height:w.scrollHeight+"px",opacity:1},{height:"0px",opacity:0}],{duration:380,easing:MO.out});d._a.onfinish=()=>{d.open=false};Sfx.play("back")}})});

/* ===== 開始：簽過的裝置直接看主網站 ===== */
(function boot(){
  if(store.get(PASS_KEY,null)){stage.hidden=true;$("#skipBtn").hidden=true;document.body.classList.remove("locked");$("#main").hidden=false;renderPass();enterPage($("#main"));return}
  const start=()=>intro();
  if(document.fonts&&document.fonts.ready)Promise.race([document.fonts.ready,wait(1500)]).then(start);else start();
})();
