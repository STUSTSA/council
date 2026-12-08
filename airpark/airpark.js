/* 氣DAMN樂園：進場動畫（什麼都能戳）→ 往下滑轉場進切結書 → 簽完頁（全螢幕票根＋往下滑的活動資訊，舞台留在後面當背景）。未滿十八歲：送出後把連結（#g=文件ID）傳給家長，
   家長打開是「法定代理人簽名頁」（不跑舞台，直接是那張紙，只開代理人那一列），簽好才算完成。
   一般 script；Firestore 讀寫在 waiver-fs.js（module，比這支晚執行，掛 window.AirparkFS） */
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
const FIRST_DAY=new Date(2026,11,8);   /* 活動第一天：用來算是否未滿十八歲（規則裡同一條線：生日晚於 2008-12-08） */
const WAIT_MS=7*864e5;                 /* 家長簽名連結的效期（規則裡也是 7 天） */
const GMODE=location.hash.startsWith("#g="),GID=(location.hash.match(/^#g=([A-Za-z0-9]{20})$/)||[])[1]||null;   /* 法定代理人簽名頁 */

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
    open(){tick(.12,1800);tone(520,780,.09,.13)},
    check(){tick(.2,3200);tone(1200,1700,.05,.09)},
    ok(){tone(784,784,.08,.13);tone(1175,1175,.18,.11,"sine",.07)},
    no(){tone(300,170,.13,.15,"triangle");tick(.12,900)},
    /* 戳氣墊：短而軟的「啵」，第 n 下音高往上 */
    pop(n=0){const f=330*Math.pow(1.12,n);tone(f,f*2.1,.09,.18,"sine");tick(.12,1400+n*200)},
    /* 捏票根放手：軟軟的「啵ㄧㄛˊ」，越用力（p 越大）音越高 */
    boing(p=1){const f=190+p*110;tone(f,f*2.4,.07,.16,"sine");tone(f*2.2,f*1.3,.22,.07,"triangle",.06)},
  };
  function fire(k,a){if(!on()||document.hidden||!K[k])return;const t=performance.now();if(!ctx&&!(t-gestAt<1000&&init()))return;
    if(t-(last[k]||-1e9)<40)return;last[k]=t;const go=()=>{try{K[k](a)}catch(_){}};if(ctx.state==="running")go();else ctx.resume().then(go,()=>{})}
  function queue(k,pri,a){if(!K[k])return;if(!pend)setTimeout(()=>{const p=pend;pend=null;if(p)fire(p.k,p.a)},0);else if(pri<=pend.pri)return;pend={k,pri,a}}
  const begin=()=>{gestAt=performance.now();if(on()&&ctx&&ctx.state!=="running")ctx.resume().catch(()=>{})};
  addEventListener("pointerdown",begin,true);addEventListener("keydown",begin,true);addEventListener("pointerup",begin,true);
  addEventListener("click",e=>{begin();const m=e.target.closest&&e.target.closest("[data-sfx]");const k=m?m.dataset.sfx:(e.target.closest&&e.target.closest("button,summary,.pbox")?"tap":"");if(k)queue(k,1)},true);
  return {play:(k,a)=>queue(k,2,a),result:ok=>queue(ok?"ok":"no",2)};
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

/* ===== Firestore：waiver-fs.js 掛好 window.AirparkFS 會發 airparkfs 事件；6 秒還沒好當成連不上 ===== */
function needFS(){if(window.AirparkFS)return Promise.resolve(window.AirparkFS);
  return new Promise((res,rej)=>{const t=setTimeout(()=>rej(Object.assign(new Error("load"),{code:"unavailable"})),6000);
    addEventListener("airparkfs",()=>{clearTimeout(t);res(window.AirparkFS)},{once:true})})}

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
const stage=$("#stage"),waiver=$("#waiver"),mainEl=$("#main");
let phase="intro",pokes=0,introAnims=[];
function introFinish(){introAnims.forEach(a=>{try{a.finish()}catch(_){}});introAnims=[]}
async function intro(){
  const A=(el,kf,o)=>{if(reduceMotion())return null;const a=el.animate(kf,{fill:"backwards",...o});introAnims.push(a);return a};
  const wash=document.createElement("div");wash.className="wash";stage.prepend(wash);
  A(wash,[{opacity:1},{opacity:0}],{duration:700,easing:"linear",fill:"forwards"});
  /* 椰子樹從畫面外側往內搖進來（左邊那棵從左、右邊那棵從右） */
  $$(".palm",stage).forEach(p=>{const r=p.classList.contains("r");A(p,[{transform:`translateX(${r?"":"-"}40%) rotate(${r?-14:14}deg)`,opacity:0},{transform:"none",opacity:1}],{duration:900,easing:MO.out,delay:r?370:250})});
  const cl=$$(".cloud",stage).filter(c=>c.offsetParent),gap=Math.min(110,700/Math.max(1,cl.length));   /* 寬窄螢幕各自藏起來的雲不跑 */
  cl.forEach((c,i)=>A(c,[{transform:"translateY(30%) scale(.6)",opacity:0},{transform:"translateY(-4%) scale(1.04)",opacity:1,offset:.7},{transform:"none",opacity:1}],{duration:900,easing:MO.out,delay:300+i*gap}));
  $$(".lp",stage).forEach((c,i)=>A(c,[{transform:"scale(0,0)",opacity:0},{transform:"scale(1.25,.7)",opacity:1,offset:.45},{transform:"scale(.88,1.18)",offset:.7},{transform:"scale(1.04,.96)",offset:.86},{transform:"none",opacity:1}],{duration:760,easing:"ease-out",delay:850+i*130}));
  A($("#glow"),[{opacity:0},{opacity:1}],{duration:MO.slow,easing:"linear",delay:1500});
  $$("#ttlSub span").forEach((s,i)=>A(s,[{transform:"translateY(110%)"},{transform:"none"}],{duration:520,easing:MO.out,delay:1800+i*90}));
  try{await Promise.all(introAnims.map(a=>a.finished))}catch(_){}
  wash.remove();
  toPlay();
}
/* 進場跑完（或中途被點、被捲）：雲開始漂、椰子樹開始搖，往下滑提示浮上來 */
function toPlay(){if(phase!=="intro")return;phase="play";introFinish();$(".wash",stage)?.remove();
  stage.classList.add("play");$$(".palm",stage).forEach(p=>p.classList.add("sway"));$$(".cloud",stage).forEach(c=>c.classList.add("drift"));
  $$("#cue>*").forEach((el,i)=>anim(el,[{opacity:0,transform:"translateY(10px)"},{opacity:1,transform:"none"}],{duration:MO.slow,easing:MO.out,delay:i*60}))}   /* 動裡面的字和箭頭：外框的淡出跟著捲動，已經往下滑時不會閃出來 */
function squash(el,k=1){return anim(el,[{transform:"none"},{transform:`scale(${1+.22*k},${1-.26*k})`,offset:.25},{transform:`scale(${1-.1*k},${1+.14*k})`,offset:.55},{transform:`scale(${1+.04*k},${1-.03*k})`,offset:.8},{transform:"none"}],{duration:560,easing:"ease-out"})}

/* ===== 什麼都能戳：畫面上每一樣東西（標準字每一塊、雲、椰子樹）都能戳，被戳的壓扁回彈、冒出「DAMN」=====
   圖片是長方形但內容不規則：先把每張圖縮小取透明度，點下去時從最上層往下找「那一點不透明」的圖。
   用 click（點一下）而不是按下：手指往上滑是在捲動，不算戳 */
const pks=$$(".pk",stage),alphaMap=new Map();
function readAlpha(img){try{const w=Math.max(1,Math.round(img.naturalWidth/6)),h=Math.max(1,Math.round(img.naturalHeight/6));
  const cv=document.createElement("canvas");cv.width=w;cv.height=h;const g=cv.getContext("2d",{willReadFrequently:true});g.drawImage(img,0,0,w,h);
  alphaMap.set(img,{w,h,d:g.getImageData(0,0,w,h).data})}catch(_){alphaMap.set(img,null)}}
pks.forEach(img=>{if(img.complete&&img.naturalWidth)readAlpha(img);else img.addEventListener("load",()=>readAlpha(img),{once:true})});
function hitAt(x,y){let best=null,ba=40;                         /* 半透明的雲疊在別的東西上時，點到的是比較實的那一層 */
  for(let i=pks.length-1;i>=0;i--){const img=pks[i],r=img.getBoundingClientRect();
    if(x<r.left||x>r.right||y<r.top||y>r.bottom)continue;
    const m=alphaMap.get(img);if(!m)return best||img;               /* 讀不到透明度就以外框為準 */
    const px=Math.min(m.w-1,Math.floor((x-r.left)/r.width*m.w)),py=Math.min(m.h-1,Math.floor((y-r.top)/r.height*m.h)),a=m.d[(py*m.w+px)*4+3];
    if(a>=200)return img;
    if(a>ba){best=img;ba=a}}
  return best}
function puff(x,y){const p=document.createElement("img");p.className="puff";p.src="assets/puff-damn.svg";p.alt="";p.draggable=false;const r=stage.getBoundingClientRect();
  p.style.left=(x-r.left)+"px";p.style.top=(y-r.top)+"px";stage.appendChild(p);
  const dx=(Math.random()*2-1)*90,rot=(Math.random()*2-1)*28;
  anim(p,[{opacity:0,transform:"scale(.4)"},{opacity:1,transform:`translate(${dx*.3}px,-30px) scale(1.2)`,offset:.25},{opacity:0,transform:`translate(${dx}px,-150px) rotate(${rot}deg) scale(.9)`}],{duration:900,easing:MO.out}).finished.then(()=>p.remove())}
function poke(el,x,y){
  if(phase!=="play")return;
  Sfx.play("pop",pokes%5);pokes++;
  const r=el.getBoundingClientRect();puff(x??r.left+r.width/2,y??r.top+r.height*.3);
  squash(el,el.classList.contains("cloud")||el.classList.contains("palm")?.6:1);
}
stage.addEventListener("click",e=>{
  if(e.target.closest(".cue"))return;
  if(phase==="intro"){toPlay();return}
  const el=hitAt(e.clientX,e.clientY);if(el)poke(el,e.clientX,e.clientY)});

/* ===== 往下滑轉場：捲動進度寫進 --p（0＝舞台、1＝紙蓋到頂），各層怎麼散開寫在 CSS ===== */
let scrollRaf=0;
function onScroll(){if(scrollRaf||GMODE)return;scrollRaf=requestAnimationFrame(()=>{scrollRaf=0;
  const p=Math.max(0,Math.min(1,scrollY/Math.max(1,stage.offsetHeight)));
  if(phase==="intro"&&p>0)toPlay();
  stage.style.setProperty("--p",p.toFixed(4));stage.classList.toggle("away",p>=1)})}
addEventListener("scroll",onScroll,{passive:true});addEventListener("resize",onScroll);
const toWaiver=(smooth=true)=>scrollTo({top:waiver.offsetTop,behavior:smooth&&!reduceMotion()?"smooth":"auto"});
$("#cue").addEventListener("click",()=>{toPlay();toWaiver()});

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
/* 紙上「法定代理人」那一列：成年人保持斜線；未滿十八歲標出來，學生先填代理人的關係、電話（2026-12-08），簽名和姓名送出後把連結傳給家長；
   家長打開連結時（live）才能簽名、填姓名，關係、電話照學生填的、可以改 */
const G_REL=["guardianRelation","guardianTel"];
const flashGuard=()=>[$("#guard"),...G_REL.map(n=>$(`[data-f="${n}"]`,form))].forEach(el=>anim(el,[{backgroundColor:"#fff6d6"},{backgroundColor:"transparent"}],{duration:900,easing:"ease-out"}));
function setGuard(on,live=false){const g=$("#guard");if(on===g.classList.contains("on")&&!live)return;g.classList.toggle("on",on);
  const slot=$('.sigslot[data-sig="G"]',form);slot.disabled=!live;$(".ph",slot).textContent=live?"點這裡簽名":on?"送出後分享給監護人":"未滿十八歲才需要";
  form.guardianName.disabled=!live;G_REL.forEach(n=>{form[n].disabled=!on;if(!on)$(`[data-f="${n}"]`,form).classList.remove("bad")});
  if(on&&!live)flashGuard()}
["by","bm","bd"].forEach(n=>form[n].addEventListener("input",()=>{form[n].value=form[n].value.replace(/\D/g,"");const b=birthInfo();setGuard(!!(b&&b.minor));
  if(n==="by"&&form.by.value.length===4)form.bm.focus();if(n==="bm"&&form.bm.value.length===2)form.bd.focus()}));
["phone","emgTel","guardianTel"].forEach(n=>form[n].addEventListener("input",()=>{const i=form[n];   /* 電話（三格同一套）：全形轉半形，只留數字和 + - ( ) # 空白；碼數不限（外籍生），格式見 waiverRel.isTel */
  i.value=i.value.replace(/[\uFF03\uFF08\uFF09\uFF0B\uFF0D\uFF10-\uFF19]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/[^\d+\-()# ]/g,"")}));
form.addEventListener("change",e=>{if(e.target.name==="photo"||e.target.name==="agree"){e.target.closest(".fld").classList.remove("bad");Sfx.play("check")}});
form.addEventListener("input",e=>{const f=e.target.closest(".fld");if(f)f.classList.remove("bad")});

/* 有錯的格子標紅、捲到最上面那一格 */
function showBad(bad){if(!bad.length)return false;bad.forEach(f=>f.classList.add("bad"));const top=bad.map(f=>f.getBoundingClientRect().top+scrollY).sort((a,b)=>a-b)[0];
  scrollTo({top:Math.max(0,top-90),behavior:reduceMotion()?"auto":"smooth"});Sfx.play("no");return true}
function validate(){
  const bad=[],v=n=>form[n].value.trim(),mark=f=>bad.push($(`[data-f="${f}"]`,form));
  $$(".fld.bad",form).forEach(f=>f.classList.remove("bad"));
  const photo=form.querySelector('input[name="photo"]:checked');if(!photo)mark("photo");
  if(!form.agree.checked)mark("agree");
  if(!sigs.P)mark("sig");
  if(!v("name"))mark("name");
  if(!waiverRel.isTel(v("phone")))mark("phone");
  const b=birthInfo();if(!b)mark("birth");
  for(const n of ["emgName","emgRelation"])if(!v(n))mark(n);
  if(!waiverRel.isTel(v("emgTel")))mark("emgTel");
  if(b&&b.minor){if(!v("guardianRelation"))mark("guardianRelation");if(!waiverRel.isTel(v("guardianTel")))mark("guardianTel")}   /* 未成年：學生先填法定代理人的關係、電話 */
  if(showBad(bad))return null;
  return {v:2,name:v("name"),   /* 系級／學號那一列拿掉了（2026-12-08），規則也改成可以不送 */
    phone:v("phone"),birth:b.iso,emgName:v("emgName"),emgRel:waiverRel.join(v("emgRelation"),v("emgTel")),   /* 關係、電話照舊存成一欄（waiver-name.js） */
    photoConsent:photo.value==="1",agree:true,minor:b.minor,sig:sigs.P,...(b.minor?{guardianRel:waiverRel.join(v("guardianRelation"),v("guardianTel"))}:{})};
}
/* 家長頁：只檢查法定代理人三欄 */
function validateGuard(){
  const bad=[],v=n=>form[n].value.trim(),mark=f=>bad.push($(`[data-f="${f}"]`,form));
  $$(".fld.bad",form).forEach(f=>f.classList.remove("bad"));
  if(!sigs.G)mark("guardianSig");if(!v("guardianName"))mark("guardianName");if(!v("guardianRelation"))mark("guardianRelation");if(!waiverRel.isTel(v("guardianTel")))mark("guardianTel");
  if(showBad(bad))return null;
  return {guardianName:v("guardianName"),guardianRel:waiverRel.join(v("guardianRelation"),v("guardianTel")),guardianSig:sigs.G};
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
    /* 一格字：放不下先縮小（最小原本的七成、7.5）；還是放不下就換行（英文照空白斷，中文逐字），行數塞不下再縮（最小 6）；字一律留在格子裡（外籍生的長名字，2026-12-08） */
    const brk=(t,room)=>t.split("\n").flatMap(p=>{if(g.measureText(p).width<=room)return [p];const ws=p.split(/(?<=\s)/);if(ws.length<2)return wrap(g,p,room);
      const out=[];let ln="";ws.forEach(w=>{if(ln&&g.measureText((ln+w).trimEnd()).width>room){out.push(ln.trimEnd());ln=w}else ln+=w});out.push(ln.trimEnd());
      return out.flatMap(l=>g.measureText(l).width>room?wrap(g,l,room):[l])});
    const cell=(t,x,y,w,h,sz=10.5,center=false)=>{t=String(t??"");const room=w-(center?4:12),base=t.split("\n"),over=()=>base.some(l=>g.measureText(l).width>room);
      let s=sz,lines=base,lh=s*1.35;F(s);while(over()&&s>Math.max(7.5,sz*.7)){s-=.5;F(s)}lh=s*1.35;
      if(over()){s=sz;for(;;){F(s);lines=brk(t,room);if(lines.length*s*1.25<=h-3||s<=6)break;s-=.5}lh=s*1.25}
      const ty=y+h/2-(lines.length-1)*lh/2+s*.36;g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
      lines.forEach((ln,i)=>{const tw=g.measureText(ln).width;g.fillText(ln,center?x+(w-tw)/2:x+6,ty+i*lh)});g.restore()};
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
    /* 緊急聯絡人、法定代理人那兩列的右邊各分「關係」「電話」兩格（同紙上） */
    y+=12;const s1=M,s2=M+80,s3=M+300,s4=M+372,hs=[30,26,26,44,52],tot=hs.reduce((a,b)=>a+b,0),ys=[y];hs.forEach(h=>ys.push(ys[ys.length-1]+h));
    const h3=hs[3]/2,h4=hs[4]/2;
    box(s1,y,R-s1,tot);g.beginPath();
    [[s1,ys[2]],[s1,ys[3]],[s1,ys[4]],[s3,ys[3]+h3],[s3,ys[4]+h4]].forEach(([x,yy])=>{g.moveTo(x,yy);g.lineTo(R,yy)});
    [s2,s3,s4].forEach(x=>{g.moveTo(x,y);g.lineTo(x,y+tot)});g.stroke();
    cell("立切結書人\n簽　　名",s1,ys[0],s2-s1,ys[2]-ys[0],10,true);cell("姓名（正楷）",s3,ys[0],s4-s3,ys[2]-ys[0],9.5,true);
    cell("手機號碼",s1,ys[2],s2-s1,hs[2],10,true);cell("出生日期",s3,ys[2],s4-s3,hs[2],10,true);
    cell("緊急聯絡人",s1,ys[3],s2-s1,hs[3],10,true);cell("關　　係",s3,ys[3],s4-s3,h3,10,true);cell("電　　話",s3,ys[3]+h3,s4-s3,h3,10,true);
    cell("法定代理人\n簽　　名\n（未滿十八歲者）",s1,ys[4],s2-s1,hs[4],9,true);cell("關　　係",s3,ys[4],s4-s3,h4,10,true);cell("電　　話",s3,ys[4]+h4,s4-s3,h4,10,true);
    pen();const [by,bm,bd]=d.birth.split("-").map(Number);
    cell(d.name,s4,ys[0],R-s4,ys[2]-ys[0],14);cell(d.phone,s2,ys[2],s3-s2,hs[2],12);
    const er=waiverRel.split(d.emgRel);   /* 存成一欄「關係 / 電話」（waiver-name.js），之前一格自由填的也拆得開 */
    cell(`${by} 年 ${bm} 月 ${bd} 日`,s4,ys[2],R-s4,hs[2],12);cell(d.emgName,s2,ys[3],s3-s2,hs[3],12);cell(er.rel,s4,ys[3],R-s4,h3,12);cell(er.tel,s4,ys[3]+h3,R-s4,h3,12);
    if(d.guardianRel){const gr=waiverRel.split(d.guardianRel);cell(gr.rel,s4,ys[4],R-s4,h4,12);cell(gr.tel,s4,ys[4]+h4,R-s4,h4,12)}   /* 未成年學生先填的也印（家長還沒簽時下載的 PDF） */
    if(d.guardianSig){F(8.5);ink();g.fillText("姓名",s2+5,ys[5]-6);pen();let gs=11;F(gs);while(gs>6&&g.measureText(d.guardianName).width>s3-s2-34){gs-=.5;F(gs)}g.fillText(d.guardianName,s2+28,ys[5]-6)}
    const fit=(im,x,yy,w,h)=>{if(!im)return;const k=Math.min(w/im.width,h/im.height);g.drawImage(im,x+(w-im.width*k)/2,yy+(h-im.height*k)/2,im.width*k,im.height*k)};
    fit(await loadImg(d.sig),s2+4,ys[0]+3,s3-s2-8,ys[2]-ys[0]-6);if(d.guardianSig)fit(await loadImg(d.guardianSig),s2+4,ys[4]+2,s3-s2-8,hs[4]-16);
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
  function save(blob,d){const a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=waiverFileName(d);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
  return {pdf,save,canvas};
})();
let lastPdf=null;   /* 送出後票根下面的「下載我的切結書」用（只留在這次開著的頁面，不存到裝置） */
$("#pdfBtn").addEventListener("click",async()=>{const data=GMODE?gData:validate();if(!data)return;
  try{const blob=await busyRun(()=>WvPdf.pdf(data),"產生 PDF…");WvPdf.save(blob,data);Sfx.play("ok")}catch(_){Sfx.result(false);toast("PDF 產生失敗，請再試一次")}});

form.addEventListener("submit",async e=>{
  e.preventDefault();if(GMODE){gSubmit();return}
  const data=validate();if(!data)return;
  try{
    const id=await busyRun(async()=>{
      const id=await (await needFS()).submit(data);
      try{const d={...data,at:Date.now()};lastPdf={blob:await WvPdf.pdf(d),d}}catch(_){lastPdf=null}
      return id;
    },"送出中…");
    stopWatch();   /* 換成這一份：之前那份（如果在等家長）不再看 */
    store.set(PASS_KEY,{name:data.name,at:Date.now(),code:id.slice(0,6).toUpperCase(),...(data.minor?{id,wait:true}:{})});   /* 未成年多記 ID：傳連結、看家長簽好了沒 */
    Sfx.result(true);toast(data.minor?"已送出，請傳給家長簽名":"切結書已送出");
    form.reset();sigs.P=sigs.G=null;$$(".sigslot",form).forEach(s=>s.classList.remove("done"));setGuard(false);
    await toMain();
  }catch(err){
    Sfx.result(false);
    toast(err&&err.code==="permission-denied"?"送出失敗：系統還沒開放收件，請洽現場工作人員":"送出失敗，請確認網路後再送一次");
  }
});
/* 送出後：切結書收起來，舞台從雲色淡回來當背景，換票根頁 */
async function toMain(){
  await anim(waiver,[{opacity:1},{opacity:0}],{duration:220,easing:MO.in}).finished.catch(()=>{});
  waiver.style.opacity="";
  const w=document.createElement("div");w.className="wash";stage.prepend(w);
  showMain();
  anim(w,[{opacity:.86},{opacity:0}],{duration:700,easing:"linear",fill:"forwards"}).finished.catch(()=>{}).then(()=>w.remove())}
/* 票根頁：標準字和往下滑提示收起來（CSS 的 .on-main），雲和椰子樹照樣漂；票根甩進來、按鈕浮上來，活動資訊捲到才浮入 */
function showMain(){
  document.body.classList.add("on-main");waiver.hidden=true;mainEl.hidden=false;
  toPlay();renderPass();scrollTo(0,0);onScroll();
  if(reduceMotion())return;
  anim($(".tkwrap"),[{opacity:0,transform:"translateY(70px) rotate(-10deg) scale(.88)"},{opacity:1,transform:"none"}],{duration:780,easing:MO.spring});
  $$(".tk-acts>button,.tk-cue",mainEl).filter(b=>b.offsetParent).forEach((b,i)=>anim(b,[{opacity:0,transform:"translateY(14px)"},{opacity:1,transform:"none"}],{duration:MO.slow,easing:MO.out,delay:300+i*60,fill:"backwards"}));
  const ig=$("#igBtn");if(ig.offsetParent)anim(ig,[{transform:"none"},{transform:"scale(1.06)"},{transform:"none"}],{duration:620,easing:"ease-in-out",delay:1300,iterations:2});   /* 主要按鈕：浮上來後輕輕跳兩下 */
  enterPage(mainEl)}
$("#infoCue").addEventListener("click",()=>scrollTo({top:$("#info").getBoundingClientRect().top+scrollY,behavior:reduceMotion()?"auto":"smooth"}));

/* ===== 票根頁：入場憑證（票根）、再簽一份、常見問題展開 =====
   未成年：家長還沒簽時不給入場碼、不蓋章，貼「等家長簽名」＋「分享給監護人」「家長當場簽」；即時監聽公開狀態，家長一簽好就蓋「家長已簽」、出現入場碼 */
/* 條碼：入場碼的 Code 39（掃得出來）。每個字 5 條 4 空（1＝寬），窄 1、寬 2.5，字和字之間空一條窄的；四周的空白由票面留 */
const C39={"0":"000110100","1":"100100001","2":"001100001","3":"101100000","4":"000110001","5":"100110000","6":"001110000","7":"000100101","8":"100100100","9":"001100100",
  A:"100001001",B:"001001001",C:"101001000",D:"000011001",E:"100011000",F:"001011000",G:"000001101",H:"100001100",I:"001001100",J:"000011100",
  K:"100000011",L:"001000011",M:"101000010",N:"000010011",O:"100010010",P:"001010010",Q:"000000111",R:"100000110",S:"001000110",T:"000010110",
  U:"110000001",V:"011000001",W:"111000000",X:"010010001",Y:"110010000",Z:"011010000","*":"010010100"};
function code39(s){let x=0;const bars=[];   /* bars＝[x, 寬]（票上的 SVG 和限動圖共用） */
  for(const ch of `*${String(s).toUpperCase().replace(/[^0-9A-Z]/g,"")}*`){const pt=C39[ch];
    for(let i=0;i<9;i++){const w=pt[i]==="1"?2.5:1;if(i%2===0)bars.push([x,w]);x+=w}x+=1}
  return {w:x-1,bars,svg:bars.map(([bx,bw])=>`<rect x="${bx}" width="${bw}" height="10"/>`).join("")}}
const pad2=n=>String(n).padStart(2,"0");
const passWhen=at=>{const d=new Date(at);return `${d.getMonth()+1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`};   /* 簽署時間、狀態：票根和限動圖共用 */
const passState=p=>p.id?"家長已簽":"已簽署";
const nameLen=s=>[...String(s)].reduce((a,c)=>a+(/[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/.test(c)?1:.6),0);
function renderPass(){const p=store.get(PASS_KEY,null),el=$("#pass");el.hidden=!p;if(!p)return;
  const nm=$("#passName");nm.textContent=p.name;nm.style.setProperty("--nl",Math.max(4,nameLen(p.name)));   /* 名字長就縮小（CSS 照字數算字級；英文字母比中文窄，算 0.6 個字） */
  $("#passWhen").textContent=passWhen(p.at);
  const waiting=!!(p.id&&p.wait),old=waiting&&Date.now()-p.at>WAIT_MS;
  mainEl.classList.toggle("minor",!!p.id);mainEl.classList.toggle("wait",waiting);mainEl.classList.toggle("old",old);
  $("#passTag").textContent=!p.id?"":waiting?(old?"連結已過期，請重新填一份":"等家長簽名"):"家長已簽";
  $("#passStampT").textContent=passState(p);
  $("#passPdf").hidden=!lastPdf;
  $("#passCode").innerHTML=String(p.code).split("").map(c=>`<b>${esc(c)}</b>`).join("");
  const bc=code39(p.code),bar=$("#passBar");bar.setAttribute("viewBox",`0 0 ${bc.w} 10`);bar.innerHTML=bc.svg;
  if(waiting&&!old)watchPass(p.id);
  if(!waiting)setTimeout(()=>{const go=()=>{const j=prepStory();if(j)j.catch(()=>{})};window.requestIdleCallback?requestIdleCallback(go,{timeout:2000}):go()},1500)}   /* 限動圖先在背景做好（等票根甩進來的動畫跑完） */
let passWatch=null;   /* 等家長簽時的 Firestore 即時監聽：簽好或換成別份就取消 */
function stopWatch(){if(typeof passWatch==="function")passWatch();passWatch=null}
function watchPass(id){if(passWatch)return;passWatch="wait";
  needFS().then(fs=>{if(passWatch!=="wait")return;passWatch=fs.watch(id,st=>{if(st==="signed")passSigned(id)})}).catch(()=>{passWatch=null})}
function passSigned(id){stopWatch();const p=store.get(PASS_KEY,null);if(!p||p.id!==id||!p.wait)return;
  store.set(PASS_KEY,{...p,wait:false});renderPass();
  anim($("#passStamp"),[{opacity:0,transform:"scale(1.8)"},{opacity:.9,transform:"scale(.94)",offset:.7},{opacity:.9,transform:"none"}],{duration:520,easing:"ease-out"});   /* 章蓋下去 */
  $$("#passCode b").forEach((b,i)=>anim(b,[{opacity:0,transform:"translateY(14px)"},{opacity:1,transform:"none"}],{duration:MO.slow,easing:MO.out,delay:i*50}));
  Sfx.result(true);toast("家長簽好了，可以入場")}
$("#passPdf").addEventListener("click",()=>{if(lastPdf){WvPdf.save(lastPdf.blob,lastPdf.d);Sfx.play("ok")}});
/* 分享給監護人：手機叫出分享（可以選 LINE）；沒有分享功能的瀏覽器改成複製連結 */
const gLink=id=>{const u=new URL(location.href);u.hash="g="+id;return u.href};
async function copyText(t){try{await navigator.clipboard.writeText(t);return true}catch(_){}
  const a=document.createElement("textarea");a.value=t;a.setAttribute("readonly","");a.style.cssText="position:fixed;opacity:0";document.body.appendChild(a);a.select();
  let ok=false;try{ok=document.execCommand("copy")}catch(_){}a.remove();return ok}
$("#shareBtn").addEventListener("click",async()=>{const p=store.get(PASS_KEY,null);if(!p||!p.id)return;
  const url=gLink(p.id),text=`${p.name} 的氣DAMN樂園切結書，請法定代理人看過內容後簽名：`;
  if(navigator.share){try{await navigator.share({title:"氣DAMN樂園切結書",text,url});return}catch(e){if(e&&e.name==="AbortError")return}}
  if(await copyText(text+url)){Sfx.play("ok");toast("連結已複製，貼到 LINE 傳給家長")}else{Sfx.play("no");toast("沒辦法複製，請改用手機開這一頁")}});
/* ===== 票根可以ㄉㄨㄞ（2026-12-08 DievE）：按住票根會被壓扁、拖著會跟著歪（3D 傾斜＋一點位移），放手像果凍一樣彈幾下回原位。
   用彈簧算（每格算位置和速度），寫成 .tk 的 CSS 變數；直的滑動照樣捲頁（touch-action:pan-y，捲動開始就當放手）。
   滑鼠移到票上會輕輕跟著傾斜。減少動態效果時不做。
   陀螺儀（2026-12-08 DievE：「票會隨陀螺儀角度變化」）：手機一歪，票跟著往那邊 3D 傾斜、反光跟著跑；以剛拿起來的角度當水平，基準慢慢跟上（一直斜拿著會慢慢回正）。
   Android 直接有；iPhone 要使用者點一下才能問權限，所以第一次點票根時問（系統會跳「允許取用動作與方向」）。 */
(()=>{
  const tk=$("#pass");if(!tk||reduceMotion())return;
  const S={x:{v:0,s:0,t:0},y:{v:0,s:0,t:0},p:{v:0,s:0,t:0}};   /* x、y：拖的位移（px），p：壓下去的程度（0～1） */
  let raf=0,last=0,down=null,hits=0;
  const spring=(o,k,c,dt)=>{o.s+=(-(o.v-o.t)*k-o.s*c)*dt;o.v+=o.s*dt};
  const clamp=(v,m)=>Math.max(-m,Math.min(m,v));
  function frame(t){const dt=Math.min(.032,(t-(last||t))/1000)||.016;last=t;
    spring(S.x,220,11,dt);spring(S.y,220,11,dt);spring(S.p,330,9,dt);
    const x=S.x.v,y=S.y.v,p=S.p.v,w=Math.min(1,Math.abs(S.x.s)/1400);
    tk.style.setProperty("--jx",(x*.45).toFixed(2)+"px");tk.style.setProperty("--jy",(y*.3).toFixed(2)+"px");
    tk.style.setProperty("--jry",clamp(x*.14,20).toFixed(2)+"deg");tk.style.setProperty("--jrx",clamp(-y*.14,16).toFixed(2)+"deg");
    tk.style.setProperty("--jsx",(1+p*.07+w*.03).toFixed(4));tk.style.setProperty("--jsy",(1-p*.09-w*.02).toFixed(4));
    tk.style.setProperty("--gx",(50-x*.35).toFixed(1)+"%");tk.style.setProperty("--gy",(40-y*.35).toFixed(1)+"%");tk.style.setProperty("--go",Math.min(.55,Math.hypot(x,y)/180).toFixed(3));   /* 反光：往歪的反方向跑，越歪越亮 */
    const rest=[S.x,S.y,S.p].every(o=>Math.abs(o.v-o.t)<.002&&Math.abs(o.s)<.02);
    if(rest&&!down){last=0;raf=0;["--jx","--jy","--jry","--jrx","--jsx","--jsy","--gx","--gy","--go"].forEach(k=>tk.style.removeProperty(k));return}
    raf=requestAnimationFrame(frame)}
  const kick=()=>{if(!raf){last=0;raf=requestAnimationFrame(frame)}};
  /* 陀螺儀：g＝目前手機傾斜換成的目標位移；沒在按的時候票就往 g 去 */
  const g={x:0,y:0};let base=null,asked=false;
  function orient(e){if(e.beta==null||e.gamma==null||document.hidden)return;
    const a=(screen.orientation&&screen.orientation.angle)||window.orientation||0;let gx=e.gamma,gy=e.beta;   /* 橫拿時兩個軸對調 */
    if(a===90){gx=e.beta;gy=-e.gamma}else if(a===-90||a===270){gx=-e.beta;gy=e.gamma}else if(a===180){gx=-e.gamma;gy=-e.beta}
    if(!base){base={x:gx,y:gy};return}
    base.x+=(gx-base.x)*.012;base.y+=(gy-base.y)*.012;
    g.x=clamp(gx-base.x,32)*4.2;g.y=clamp(gy-base.y,32)*4.2;
    if(!down){S.x.t=g.x;S.y.t=g.y;kick()}}
  function listen(){addEventListener("deviceorientation",orient)}
  const DOE=window.DeviceOrientationEvent;
  if(DOE&&typeof DOE.requestPermission!=="function")listen();
  function askGyro(){if(asked||!DOE||typeof DOE.requestPermission!=="function")return;asked=true;
    DOE.requestPermission().then(r=>{if(r==="granted")listen()}).catch(()=>{})}
  function release(){if(!down)return;const held=Math.min(1,(performance.now()-down.t)/350);down=null;
    S.x.t=g.x;S.y.t=g.y;S.p.t=0;S.p.s-=4+held*6;kick();Sfx.play("boing",held)}
  tk.addEventListener("click",askGyro);
  tk.addEventListener("pointerdown",e=>{if(e.button>0)return;down={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId};
    S.p.t=1;S.p.s+=3;kick();hits++;if(navigator.vibrate&&e.pointerType==="touch")try{navigator.vibrate(8)}catch(_){}});
  tk.addEventListener("pointermove",e=>{
    if(down&&e.pointerId===down.id){const dx=e.clientX-down.x,dy=e.clientY-down.y;S.x.t=clamp(dx,160)*.9;S.y.t=clamp(dy,160)*.9;kick();return}
    if(!down&&e.pointerType==="mouse"){const r=tk.getBoundingClientRect();S.x.t=(e.clientX-(r.left+r.width/2))*.12;S.y.t=(e.clientY-(r.top+r.height/2))*.12;kick()}});
  ["pointerup","pointercancel"].forEach(k=>addEventListener(k,release));
  tk.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse"){if(down)release();S.x.t=g.x;S.y.t=g.y;kick()}});
  tk.addEventListener("contextmenu",e=>e.preventDefault());
  window.__tkJelly={state:()=>({x:S.x.v,y:S.y.v,p:S.p.v,running:!!raf,hits}),orient};   /* 測試用 */
})();
/* 家長就在旁邊：直接在這支手機打開法定代理人簽名頁 */
$("#hereBtn").addEventListener("click",()=>{const p=store.get(PASS_KEY,null);if(p&&p.id)location.hash="g="+p.id});
/* ===== 存成圖片發 IG 限動：1080×1920（限動尺寸），海報背景（漸層、椰子樹、雲）＋一張直的票根 =====
   票根照 CSS 的直式票根（.tk，手機那種）重畫在 canvas 上：票寬 760，所有尺寸照 CSS 一樣用票寬的百分比（K＝票寬 1%）。票根排版改了這裡要跟著改。
   公開發的圖不放入場碼（條碼換成固定的 AIRPARK：看起來還是票，不能拿來入場），也不放手機、生日：只有名字、簽署時間、狀態（已簽署／家長已簽）和學生會的印。
   進票根頁就先在背景做好，按按鈕直接下載 PNG（手機、電腦都一樣；2026-12-08 起不再叫出分享選單） */
const TkImg=(()=>{
  const W=1080,H=1920,TW=760,K=TW/100,TH=TW*1.76,CUT=TH*.62,NR=K*3.6,RAD=K*4.2,PX=K*6.6,CW=TW-2*PX;
  const INK="#3a1208",MUTED="#8a5a48",TR="#e60f1d";
  const SANS='"DM Sans","Noto Sans TC",system-ui,"PingFang TC","Microsoft JhengHei",sans-serif',NUM='"Rubik","DM Sans",sans-serif',SEED='"LINE Seed TW","DM Sans",sans-serif';
  const BG=["bg-wide","layer-1","layer-0","cloud-a","cloud-b","cloud-c","layer-5","layer-6","layer-7"],LOGO=["qi","damn","arr1","arr2","le","yuan"];
  const load=src=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src});
  let art=null,stampUrl=null;
  const getArt=()=>art||(art=Promise.all([...BG.map(n=>load(`assets/${n}.webp`)),...LOGO.map(n=>load(`assets/logo-${n}.svg`))])
    .then(a=>({bg:Object.fromEntries(BG.map((n,i)=>[n,a[i]])),logo:a.slice(BG.length)})));
  /* 印：拿頁面上那顆學生會的印（同一份 SVG、同一個墨跡濾鏡）做成圖 */
  function stamp(){if(!stampUrl){const s=$("#passStamp").cloneNode(true);["id","class","aria-hidden"].forEach(a=>s.removeAttribute(a));
      s.setAttribute("width","600");s.setAttribute("height","600");s.setAttribute("style","color:#e2231a");
      stampUrl=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(s)],{type:"image/svg+xml"}))}
    return load(stampUrl)}
  /* 一行字：照 CSS 的行框放（x＝左緣，top＝行框上緣，lh＝行高），字距加在每個字後面（跟 CSS 一樣）；回傳整行寬（含字距）和基線 */
  function text(g,s,x,top,wt,size,fam,{lh=size*1.2,ls=0,color=INK,align="left",base=null}={}){
    g.font=`${wt} ${size}px ${fam}`;g.fillStyle=color;g.textBaseline="alphabetic";
    const m=g.measureText("Hg"),A=m.fontBoundingBoxAscent||size*.93,D=m.fontBoundingBoxDescent||size*.25;
    const y=base??top+(lh-(A+D))/2+A,ch=[...String(s)],ws=ch.map(c=>g.measureText(c).width),tw=ws.reduce((a,b)=>a+b,0)+ls*ch.length;
    let cx=align==="right"?x-tw:align==="center"?x-tw/2:x;ch.forEach((c,i)=>{g.fillText(c,cx,y);cx+=ws[i]+ls});
    return {w:tw,base:y}}
  function width(g,s,wt,size,fam,ls=0){g.font=`${wt} ${size}px ${fam}`;return [...String(s)].reduce((a,c)=>a+g.measureText(c).width+ls,0)}
  /* 背景：漸層、左右上角的椰子樹、票後面兩朵雲、底下一排雲（同票根頁的舞台） */
  function scene(g,b){g.fillStyle="#f07a3a";g.fillRect(0,0,W,H);if(b["bg-wide"])g.drawImage(b["bg-wide"],0,0,W,H);
    const put=(n,x,y,w,a=1)=>{const i=b[n];if(!i)return;g.globalAlpha=a;g.drawImage(i,x,y,w,w*i.height/i.width);g.globalAlpha=1};
    put("layer-1",-130,-40,560);put("layer-0",W-500,-60,600);
    put("layer-6",-260,600,700,.75);put("layer-7",640,700,640,.75);
    put("cloud-c",-300,1330,980,.9);put("cloud-a",420,1300,1000,.9);put("layer-5",-140,1500,860);put("cloud-b",300,1560,1120);put("cloud-c",-200,1700,900)}
  /* 票的外形：圓角、撕線兩端的半圓缺口 */
  function shape(g){g.beginPath();g.moveTo(RAD,0);g.lineTo(TW-RAD,0);g.arcTo(TW,0,TW,RAD,RAD);g.lineTo(TW,CUT-NR);g.arc(TW,CUT,NR,-Math.PI/2,Math.PI/2,true);
    g.lineTo(TW,TH-RAD);g.arcTo(TW,TH,TW-RAD,TH,RAD);g.lineTo(RAD,TH);g.arcTo(0,TH,0,TH-RAD,RAD);g.lineTo(0,CUT+NR);g.arc(0,CUT,NR,Math.PI/2,-Math.PI/2,true);
    g.lineTo(0,RAD);g.arcTo(0,0,RAD,0,RAD);g.closePath()}
  /* 紅色標準字：原稿六塊向量疊成遮罩，填票上的紅色漸層（同 .tk-logo::before） */
  function logo(g,imgs,x,y,w,h){const s=2,o=document.createElement("canvas");o.width=Math.round(w*s);o.height=Math.round(h*s);const q=o.getContext("2d");
    imgs.forEach(i=>{if(i)q.drawImage(i,0,0,o.width,o.height)});q.globalCompositeOperation="source-in";
    const r=110*Math.PI/180,dx=Math.sin(r),dy=-Math.cos(r),L=Math.abs(o.width*dx)+Math.abs(o.height*dy),cx=o.width/2,cy=o.height/2;
    const gr=q.createLinearGradient(cx-dx*L/2,cy-dy*L/2,cx+dx*L/2,cy+dy*L/2);gr.addColorStop(0,TR);gr.addColorStop(.42,TR);gr.addColorStop(1,"#f2621e");
    q.fillStyle=gr;q.fillRect(0,0,o.width,o.height);g.drawImage(o,x,y,w,h)}
  /* 票身：主辦、標準字（副標照原稿位置）、年份＋大日期、最下面一排時間地點費用 */
  function body(g,imgs){let y=K*6.4;
    text(g,"南臺科技大學學生會",PX,y,700,K*3.1,SANS,{lh:K*3.1*1.3,ls:K*3.1*.1});y+=K*3.1*1.3+K*5.2;
    const LW=K*82,LH=LW*564.72/1069.2;logo(g,imgs,PX,y,LW,LH);
    const ts=LW*.014964,tl=ts*1.4751,tx=PX+LW*.23372,ty=y+LH*.49587;
    text(g,"DAMN! INFLATABLE PARK",tx,ty,700,ts,SEED,{lh:tl,color:TR});text(g,"JUMP IN. BOUNCE OUT",tx,ty+tl,400,ts,SEED,{lh:tl,color:TR});
    y+=LH+K*3.4;text(g,"2026",PX,y,400,K*2.6,NUM,{lh:K*2.6,ls:K*2.6*.5,color:TR});y+=K*2.6+K*1.6;
    const ds=K*12,dl=ds*.9,dls=-ds*.01,w1=text(g,"12.08",PX,y,800,ds,NUM,{lh:dl,ls:dls}).w,w2=width(g,"12.10",800,ds,NUM,dls);
    text(g,"12.10",PX+CW,y,800,ds,NUM,{lh:dl,ls:dls,align:"right"});text(g,"至",(PX+w1+PX+CW-w2)/2,y+(dl-K*3.4)/2,500,K*3.4,SANS,{lh:K*3.4,color:MUTED,align:"center"});
    const fb=K*4.3,fbl=fb*1.2,fs=K*2.5,fsl=fs*1.3,fy=CUT-K*5-(fbl+K*.6+fsl),cols=[1.32,1,.78];let fx=PX;
    [["11:00–21:00","每日",600,NUM],["G棟前草皮","南臺科技大學",900,SANS],["免費入場","學生會主辦",900,SANS]].forEach(([b,s,wt,fam],i)=>{
      text(g,b,fx,fy,wt,fb,fam,{lh:fbl});text(g,s,fx,fy+fbl+K*.6,400,fs,SANS,{lh:fsl,color:MUTED});fx+=CW*cols[i]/3.1})}
  /* 副券：撕線、入場憑證＋狀態、名字＋簽署時間、條碼（固定 AIRPARK）、印 */
  async function stubPart(g,name,when,st){const top=CUT;
    g.save();g.strokeStyle="rgba(58,18,8,.38)";g.lineWidth=K*.5;g.setLineDash([K*1.5,K*1.5]);g.beginPath();g.moveTo(NR+K*1.6,top+K*.25);g.lineTo(TW-NR-K*1.6,top+K*.25);g.stroke();g.restore();
    let y=top+K*6;const kb=text(g,"入場憑證",PX,y,900,K*5.6,SANS,{lh:K*5.6*1.2,ls:K*5.6*.1});
    text(g,st,PX+CW,0,700,K*3.2,SANS,{ls:K*3.2*.12,color:TR,align:"right",base:kb.base});y+=K*5.6*1.2+K*3.6;
    /* 名字長就縮小（照實際寬度，最小跟票根一樣 4.6）；還放不下就換行（英文照空白斷），最多三行，三行都放不下才截斷（同票根） */
    const ww=width(g,when,400,K*4.4,NUM),room=CW-ww-K*5,nw=width(g,name,900,K*7.6,SANS,K*7.6*.06),ns=nw>room?Math.max(K*4.6,K*7.6*room/nw):K*7.6;
    const fits=t=>width(g,t,900,ns,SANS,ns*.06)<=room,rows=[];let rest=name.trim();
    while(rest&&rows.length<3){if(fits(rest)){rows.push(rest);rest="";break}
      let ln="";for(const w of rest.split(/(?<=\s)/)){if(fits((ln+w).trimEnd())){ln+=w;continue}if(!ln)for(const ch of w){if(!fits(ln+ch))break;ln+=ch}break}
      ln=ln.trimEnd()||[...rest][0];rows.push(ln);rest=rest.slice(ln.length).trim()}
    if(rest){let ln=rows.pop()+" "+rest;while([...ln].length>1&&!fits(ln+"…"))ln=[...ln].slice(0,-1).join("");rows.push(ln.trimEnd()+"…")}
    let nb;rows.forEach((r,i)=>{const t=text(g,r,PX,y+i*ns*1.25,900,ns,SANS,{lh:ns*1.25,ls:ns*.06});if(!i)nb=t});
    text(g,when,PX+CW,0,400,K*4.4,NUM,{color:MUTED,align:"right",base:nb.base});
    const bc=code39("AIRPARK"),bw=CW*.68,bh=K*8.6,by=TH-K*5.4-bh,sx=bw/bc.w;g.fillStyle=INK;bc.bars.forEach(([x,w])=>g.fillRect(PX+x*sx,by,w*sx,bh));
    const S=K*33,im=await stamp();
    if(im){g.save();g.globalAlpha=.9;g.globalCompositeOperation="multiply";g.translate(TW-K*3.2-S/2,TH-K*2.6-S/2);g.rotate(-13*Math.PI/180);g.drawImage(im,-S/2,-S/2,S,S);g.restore()}}
  async function fonts(name,st){const zh="南臺科技大學學生會入場憑證南臺科技大學學生會主辦每日至免費入場G棟前草皮"+st+name;
    const list=[["900","Noto Sans TC",zh],["700","Noto Sans TC",zh],["500","Noto Sans TC","至"],["400","Noto Sans TC",zh],["700","DM Sans","G"+name],["400","DM Sans","G"+name],
      ["800","Rubik","2026 12.08 12.10 11:00–21:00 0123456789/"],["700","LINE Seed TW","DAMN! INFLATABLE PARK"],["400","LINE Seed TW","JUMP IN. BOUNCE OUT"]];
    await Promise.race([Promise.all(list.map(([w,f,t])=>document.fonts.load(`${w} 40px "${f}"`,t).catch(()=>{}))),wait(3000)])}
  /* p＝localStorage 裡的票根（name、at、id、wait）；回傳 PNG 的 Blob */
  async function blob(p){const st=passState(p),when=passWhen(p.at);
    const [a]=await Promise.all([getArt(),fonts(p.name,st)]);
    const c=document.createElement("canvas");c.width=W;c.height=H;const g=c.getContext("2d");scene(g,a.bg);
    g.save();g.translate(W/2,H*.49);g.rotate(-3*Math.PI/180);g.translate(-TW/2,-TH/2);
    shape(g);g.fillStyle="#fffaf1";g.shadowColor="rgba(110,18,4,.34)";g.shadowOffsetY=K*2.4;g.shadowBlur=K*2.6;g.fill();g.shadowColor="transparent";g.clip();
    body(g,a.logo);await stubPart(g,String(p.name),when,st);g.restore();
    return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error("toBlob")),"image/png"))}
  return {blob,W,H};
})();
/* 限動圖：同一張票根只做一次（名字、時間、狀態沒變就用做好的） */
const Story={key:"",blob:null,job:null};
function prepStory(){const p=store.get(PASS_KEY,null);if(!p||(p.id&&p.wait))return null;const k=[p.name,p.at,p.id?"g":"s"].join("|");
  if(Story.key===k)return Story.blob?Promise.resolve(Story.blob):Story.job;
  Story.key=k;Story.blob=null;
  return Story.job=TkImg.blob(p).then(b=>{if(Story.key===k){Story.blob=b;Story.job=null}return b},e=>{if(Story.key===k){Story.key="";Story.job=null}throw e})}
function saveFile(blob,name){const a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove()},4000)}
/* 按下去直接下載 PNG，手機、電腦都一樣（Android 存到下載、相簿看得到；iPhone 的 Safari 先問要不要下載，存在「檔案」App） */
$("#igBtn").addEventListener("click",async()=>{let blob=Story.blob;
  if(!blob){try{blob=await busyRun(()=>prepStory()||Promise.reject(new Error("no pass")),"做圖中…")}catch(_){Sfx.result(false);toast("圖片做不出來，請再試一次");return}}
  saveFile(blob,"氣DAMN樂園票根.png");Sfx.play("ok");toast("圖片存好了，可以發 IG 限動")});
/* 幫另一個人簽：票根頁收起來，直接停在空白的切結書（舞台在後面當背景） */
$("#againBtn").addEventListener("click",async()=>{
  await anim(mainEl,[{opacity:1},{opacity:0}],{duration:220,easing:MO.in}).finished.catch(()=>{});
  mainEl.hidden=true;mainEl.style.opacity="";document.body.classList.remove("on-main");waiver.hidden=false;dateLine();toWaiver(false);onScroll();
  anim(waiver,[{opacity:0,transform:"translateY(40px)"},{opacity:1,transform:"none"}],{duration:480,easing:MO.out})});
$$(".faq details").forEach(d=>{const w=$(".dw",d);
  $("summary",d).addEventListener("click",e=>{e.preventDefault();(d._a||{cancel(){}}).cancel();
    if(reduceMotion()){d.open=!d.open;return}
    if(!d.open){d.open=true;const h=w.scrollHeight;d._a=w.animate([{height:"0px",opacity:0},{height:h+"px",opacity:1}],{duration:MO.layout,easing:MO.out});Sfx.play("check")}
    else{d._a=w.animate([{height:w.scrollHeight+"px",opacity:1},{height:"0px",opacity:0}],{duration:380,easing:MO.out});d._a.onfinish=()=>{d.open=false};Sfx.play("back")}})});

/* ===== 法定代理人簽名頁（#g=文件ID）：不跑舞台，直接是那張紙；學生填的部分唯讀，只開代理人那一列 ===== */
let gData=null;   /* 學生那份＋（簽好後）代理人三欄：下載 PDF 用。簽完連結就讀不到了，所以留在這次開著的頁面 */
const G_NOTE={
  signed:["已經簽好了","法定代理人已經簽名，連結已經關閉。"],
  expired:["連結已過期","送出超過七天，連結已經失效。請孩子重新填一份再傳給您。"],
  gone:["連結打不開","連結不完整，或系統還沒開放收件。請孩子重新傳一次。"],
  error:["連不上","請確認網路後再試一次。"]};
function gNote(k){const [tag,msg]=G_NOTE[k]||G_NOTE.gone;$("#waiver").hidden=true;const n=$("#gNote");n.hidden=false;
  $("#gNoteTag").textContent=tag;$("#gNoteMsg").textContent=msg;$("#gRetry").hidden=k!=="error";
  anim(n,[{opacity:0,transform:"translateY(16px)"},{opacity:1,transform:"none"}],{duration:MO.slow,easing:MO.out})}
$("#gRetry").addEventListener("click",()=>location.reload());
function gFill(d){
  ["name","phone","emgName"].forEach(n=>{form[n].value=d[n]??""});
  const er=waiverRel.split(d.emgRel),gr=waiverRel.split(d.guardianRel);   /* 存成一欄的關係／電話拆回兩格；代理人的是學生先填的（舊的那份沒有就空白），家長可以改 */
  form.emgRelation.value=er.rel;form.emgTel.value=er.tel;form.guardianRelation.value=gr.rel;form.guardianTel.value=gr.tel;
  const [y,m,dd]=String(d.birth||"").split("-");form.by.value=y||"";form.bm.value=m||"";form.bd.value=dd||"";
  const r=form.querySelector(`input[name="photo"][value="${d.photoConsent?"1":"0"}"]`);if(r)r.checked=true;form.agree.checked=true;
  const slot=$('.sigslot[data-sig="P"]',form);slot.disabled=true;
  if(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d.sig||"")){$("img",slot).src=d.sig;slot.classList.add("done")}
  $$("input",form).forEach(i=>{if(i.name.startsWith("guardian"))return;if(i.type==="radio"||i.type==="checkbox")i.disabled=true;else{i.readOnly=true;i.tabIndex=-1}});
  form.classList.add("ro");$("#dateLine").textContent=rocDate(new Date(d.at));setGuard(true,true)}
async function gBoot(){
  document.body.classList.add("gmode");$("#sendBtn").textContent="送出簽名";$("#pdfBtn").hidden=true;
  if("scrollRestoration" in history)history.scrollRestoration="manual";scrollTo(0,0);
  if(!GID){gNote("gone");return}
  let r;try{r=await busyRun(async()=>(await needFS()).open(GID),"讀取中…")}catch(_){gNote("error");return}
  if(r.state!=="open"){gNote(r.state);return}
  gData=r.data;gFill(gData);
  anim($(".paper"),[{opacity:0,transform:"translateY(40px)"},{opacity:1,transform:"none"}],{duration:480,easing:MO.out});
  /* 代理人那一列在紙的最下面：捲到看得見時亮一下 */
  const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();flashGuard()}},{threshold:.6});io.observe($("#guard"))}
async function gSubmit(){
  const g=validateGuard();if(!g)return;
  try{await busyRun(async()=>(await needFS()).sign(GID,g),"送出中…")}
  catch(err){Sfx.result(false);toast(err&&err.code==="permission-denied"?"送不出去：這份已經簽過，或連結已經失效":"送出失敗，請確認網路後再送一次");return}
  gData={...gData,...g};
  const p=store.get(PASS_KEY,null),same=!!(p&&p.id===GID);if(same&&p.wait)store.set(PASS_KEY,{...p,wait:false});   /* 在學生自己的手機上簽：憑證直接換成簽好了 */
  $('.sigslot[data-sig="G"]',form).disabled=true;["guardianName",...G_REL].forEach(n=>{form[n].readOnly=true});
  $("#gTag").textContent="簽好了，謝謝您";anim($("#gTag"),[{transform:"rotate(-3deg) scale(1.3)"},{transform:"rotate(-3deg)"}],{duration:MO.slow,easing:MO.spring});
  $("#sendBtn").hidden=true;$("#pdfBtn").hidden=false;$("#gBackBtn").hidden=!same;   /* 留在原處：送出鈕的位置換成下載 PDF（同一支手機再加「看入場憑證」） */
  $$(".wv-actions button:not([hidden])").forEach((b,i)=>anim(b,[{opacity:0,transform:"translateY(10px)"},{opacity:1,transform:"none"}],{duration:MO.slow,easing:MO.out,delay:i*60}));
  Sfx.result(true);toast("簽好了，謝謝您")}
$("#gBackBtn").addEventListener("click",()=>{history.replaceState(null,"",location.pathname+location.search);location.reload()});

/* ===== 開始：家長頁另走一條；簽過的裝置直接看票根 ===== */
(function boot(){
  addEventListener("hashchange",()=>location.reload());   /* 「家長當場簽」換網址後、從家長頁按上一頁：重新開始，照網址決定是哪一頁 */
  if(GMODE){gBoot();return}
  if(store.get(PASS_KEY,null)){showMain();return}
  if("scrollRestoration" in history)history.scrollRestoration="manual";scrollTo(0,0);dateLine();
  const start=()=>intro();
  if(document.fonts&&document.fonts.ready)Promise.race([document.fonts.ready,wait(1500)]).then(start);else start();
})();
