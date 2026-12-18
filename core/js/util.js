/* 核心｜共用小工具（日期、跳脫、toast） */
let BODY_SRC="";   /* 在 boot.js 擷取（扣除執行期產生的骨架）*/
const HOSTED=!!(window.claude&&window.claude.use);
let artifactNS=null,canWrite=!HOSTED;
const readOnly=()=>boardLocked()||(HOSTED&&!canWrite)||(isOffline()&&!editing);
/* 「報告」標記跟著每週回報的收錄範圍失效（2026-12-14 起；原本是每週三 00:00）：標記當下記 ev.reportAt（"YYYY-MM-DD HH:mm"，台灣時間）；畫面只認這一輪（rpWin().from，週一 10:00）之後的標記。
   舊標記沒有 reportAt 一律當作有效（上線當天不會全部消失）。過期的標記在有權限的人下次儲存時寫回 false（store-map.js desired），沒有權限的人只是看不到 */
const taipeiStr=ms=>{const t=new Date(ms+8*3600000),p=n=>String(n).padStart(2,"0");return `${t.getUTCFullYear()}-${p(t.getUTCMonth()+1)}-${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`};
const nowTaipei=()=>taipeiStr(Date.now());
/* 每週回報的收錄範圍（2026-12-14，DievE：每週一十點後到下週一十點是下次會議回報的內容）：週一 10:00 到下週一 10:00，台灣時間。
   一輪用「結束那個週一」當名字（rpKey）：那週開會用的報告；weeks[].date（系統版本）、weekReviews/{部門}_{週一}、秘書處會議資料都用它。
   rpWin(週一)＝{from:"上週一 10:00", to:"這個週一 10:00"}；rpIn(時間, 週一)＝落在裡面（只有日期的當中午 12:00 算）。rpTxt＝畫面上的寫法「12/14（一）10:00」 */
const RP_AT="10:00";
const rpKey=(s=nowTaipei())=>{const d=String(s).slice(0,10),h=String(s).slice(11,16)||"00:00",mon=addDays(d,-((pd(d).getDay()+6)%7));return mon===d&&h<RP_AT?mon:addDays(mon,7)};
const rpWin=(k=rpKey())=>({from:addDays(k,-7)+" "+RP_AT,to:k+" "+RP_AT});
const rpIn=(s,k)=>{if(!s)return false;let t=String(s).replace("T"," ").slice(0,16);if(t.length<16)t=t.slice(0,10)+" 12:00";const w=rpWin(k);return t>=w.from&&t<w.to};
const rpTxt=s=>`${fmt(s).slice(5)}（${"日一二三四五六"[pd(s).getDay()]}）${String(s).slice(11,16)}`.trim();
const reportWeekStart=()=>rpWin().from;
const reportOn=ev=>!!(ev&&ev.report)&&(!ev.reportAt||ev.reportAt>=reportWeekStart());
const COLORS=["#6a4fd8","#3d7fe0","#a24fc0","#d84f92","#2f8f84","#c26a12","#6b6b75","#111114"];
const MARK_COLORS=["#8a6cf2","#6ea2f2","#b993f2","#f39ac8","#7fd0c8","#111114"];
const $=s=>document.querySelector(s);
/* 跳脫：所有來自資料的字串進 HTML（含屬性值，單、雙引號都跳脫）一律經過這一個函式 */
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/* 樣式值：所有來自資料、要放進 style="…"（或 style 屬性）的值一律經過這兩個函式，不各處自己處理。
   esc 擋不住「red;position:fixed;background:url(…)」這種用分號接新宣告的字串（03 審查 P1-1）。
   cssColor：只收 #rrggbb（程式內建的 COLORS、MARK_COLORS 都是這個格式），其他回預設色 d；cssNum：只收有限的數字，其他回 d */
const cssColor=(c,d=COLORS[0])=>typeof c==="string"&&/^#[0-9a-f]{6}$/i.test(c)?c:d;
const cssNum=(n,d=0)=>{const v=typeof n==="number"?n:typeof n==="string"&&n.trim()?Number(n):NaN;return Number.isFinite(v)?v:d};
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const pad=n=>String(n).padStart(2,"0");
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const ym=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}`;
const pd=s=>{const [y,m,d]=String(s).slice(0,10).split("-").map(Number);return new Date(y,(m||1)-1,d||1)};
const today=()=>ymd(new Date());
const addDays=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const nowStr=()=>{const d=new Date();return `${ymd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`};
const fmt=s=>s?String(s).slice(0,10).replaceAll("-","/"):"";
const safeUrl=u=>!u?"#":/^https?:\/\//i.test(u)?u:"https://"+u;
const clamp=(v,a=0,b=100)=>Math.min(b,Math.max(a,v));
/* 關掉動態（prefers-reduced-motion）時直接跳到結果 */
const reduceMotion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
/* 提示訊息：每次都重新放到最上層（popover；剛打開的對話框、全螢幕頁也蓋不住），淡出後才收起。樣式與位置在 board.css「提示訊息」段 */
const toast=m=>{const t=$("#toast");if(!t)return;t.textContent=m;
  try{if(!t.popover)t.popover="manual";if(t.matches(":popover-open"))t.hidePopover();t.showPopover()}catch(_){}
  void t.offsetWidth;t.classList.add("show");clearTimeout(t._h);clearTimeout(t._h2);
  t._h=setTimeout(()=>{t.classList.remove("show");t._h2=setTimeout(()=>{try{t.hidePopover()}catch(_){}},300)},2000)};
/* 存成 PDF（工作報告、點名表、會議資料共用）：檔名＝name（瀏覽器另存 PDF 的預設檔名取自 document.title），印完把標題換回來。
   瀏覽器：window.print()，在列印畫面選「另存為 PDF」。我們的安卓 App（tools/android 的 WebView）不支援 window.print，改叫 App 的 CouncilApp.print：
   App 開系統的列印畫面（一樣可以選「另存為 PDF」），關掉時送回 afterprint。舊版 App 沒有這個鍵：提示更新 App 或用 Chrome 開 */
function printDoc(name){
  const t=document.title,back=()=>{document.title=t;removeEventListener("afterprint",back)};
  document.title=name;addEventListener("afterprint",back);
  const app=window.CouncilApp,fail=m=>{dispatchEvent(new Event("afterprint"));toast(m)};
  if(app){if(typeof app.print==="function")try{app.print(name);return}catch(_){}return fail("這版 App 還不能存 PDF：請重新下載安裝 App，或用 Chrome 打開網站再存")}
  try{window.print()}catch(_){fail("這個環境不能列印：請用瀏覽器打開網站再匯出")}
}
/* ===== 處理中（防呆，2026-11-24）：會寫入資料、要等的動作一律包在 busyRun 裡 =====
   一開始就蓋一層透明的擋住點按與鍵盤（不能連按、不能在寫到一半時改別的）；超過 BUSY_SHOW 還沒好才淡入遮罩與「處理中…」膠囊（很快就好的不閃）；
   超過 BUSY_LONG 還沒好：改寫「還在處理…」並出現「先關掉」（只收起這一層，動作繼續；沒連上網路時寫入可能一直等，不能把人鎖死）。
   完成或失敗的回饋由呼叫端照舊用 toast；可以巢狀（計數），最外層結束才收。用 popover 放到最上層（蓋過剛關或還開著的對話框），不支援時靠 z-index。
   樣式在 board.css「處理中」段 */
const BUSY_SHOW=350,BUSY_LONG=12000,Busy={n:0,el:null,t:0,t2:0};
function busyKey(e){if(Busy.n&&!(Busy.el&&Busy.el.contains(e.target))){e.preventDefault();e.stopPropagation()}}
function busyOff(){clearTimeout(Busy.t);clearTimeout(Busy.t2);removeEventListener("keydown",busyKey,true);
  const el=Busy.el;if(!el)return;el.classList.remove("on","show","long");try{el.hidePopover&&el.hidePopover()}catch(_){}}
function busyOn(label){
  let el=Busy.el;
  if(!el){el=Busy.el=document.createElement("div");el.className="busy";el.id="busy";el.setAttribute("role","status");
    try{el.popover="manual"}catch(_){}
    el.innerHTML=`<div class="busy-pill"><i class="busy-spin" aria-hidden="true"></i><b class="busy-t"></b><button type="button" class="icon busy-x">先關掉</button></div>`;
    el.querySelector(".busy-x").addEventListener("click",()=>{Busy.n=0;busyOff()})}
  const t=el.querySelector(".busy-t");t.textContent=label;
  if(Busy.n++)return;
  let host=document.body;try{host=document.querySelector("dialog:modal")||host}catch(_){}   /* 強制對話框開著時，外面的東西都點不到也擋不住：放進對話框裡 */
  if(el.parentNode!==host)host.appendChild(el);
  el.classList.add("on");try{el.showPopover&&el.showPopover()}catch(_){}
  if(document.activeElement&&document.activeElement!==document.body&&document.activeElement.blur)document.activeElement.blur();
  addEventListener("keydown",busyKey,true);
  Busy.t=setTimeout(()=>el.classList.add("show"),BUSY_SHOW);
  Busy.t2=setTimeout(()=>{t.textContent="還在處理，網路可能比較慢…";el.classList.add("show","long")},BUSY_LONG);
}
async function busyRun(fn,label="處理中…"){
  busyOn(label);
  try{return await fn()}finally{if(Busy.n>0&&!--Busy.n)busyOff()}
}
const hasDates=i=>!!(i.start&&i.end);
/* 時程：議題設定的期間（開始日～結束日）到某天為止已經過了幾 %；沒有日期＝null（未排程） */
const issueSpan=i=>{if(!hasDates(i))return null;let s=i.start,e=i.end;if(e<s)[s,e]=[e,s];return [s,e]};
function schedPct(i,d=today()){const sp=issueSpan(i);if(!sp)return null;const a=pd(sp[0]),b=pd(sp[1]);return b<=a?(pd(d)>=a?100:0):Math.round(clamp((pd(d)-a)/(b-a)*100))}
function dateAtPct(i,p){const sp=issueSpan(i);if(!sp)return "";const a=pd(sp[0]),b=pd(sp[1]);return ymd(new Date(a.getTime()+(b-a)*clamp(p)/100))}
/* 註記在時程條上的位置：有日期的議題照註記日期放，沒日期的照舊用 at（%） */
const mkAt=(i,m)=>hasDates(i)&&m.date?schedPct(i,m.date):m.at;
const schedLabel=i=>{const p=schedPct(i);return p==null?"未排程":`時程 ${p}%`};
/* 毛玻璃材質 .glass（對話框、底部工具列、搜尋欄、分段切換） */
function glassify(el){if(el)el.classList.add("glass")}

/* Service Worker（sw.js）：只在正式網址（https／localhost）且頁面有 manifest 時註冊。看板（pwa.js）與主頁（home.js）共用。
   sw.js 是網路優先＋執行期快取：第一次打開時 Service Worker 還沒接手，這一頁已經載入的檔案不會自己進離線備份，
   所以註冊好了把這一頁用到的同站檔案（這一頁本身、載入紀錄、圖示、manifest，加上 extra：之後才會讀的檔，例如主頁的部門標誌）交給它收進去（precache 訊息）。
   新版 sw.js 換手時（快取版本換新、舊的快取被刪）再送一次給新的，不然上線後第一次打開送出的清單會跟著舊快取一起被刪（release-03，main 的 pwa.js／home.html 搬到這裡） */
function swReg(extra){
  if(!("serviceWorker" in navigator)||!document.querySelector('link[rel="manifest"]')||!(location.protocol==="https:"||/^(localhost|127\.0\.0\.1)$/.test(location.hostname)))return;
  const same=u=>{try{return new URL(u,location.href).origin===location.origin}catch(_){return false}};
  const send=w=>{if(!w)return;
    const urls=[new URL("./",location.href).href,location.href,...performance.getEntriesByType("resource").map(e=>e.name),
      ...[...document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"],link[rel="manifest"]')].map(l=>l.href),...(extra||[]).map(u=>new URL(u,location.href).href)]
      .filter(same).map(u=>u.split("#")[0].split("?")[0]);
    w.postMessage({type:"precache",urls:[...new Set(urls)]})};
  const go=()=>{
    navigator.serviceWorker.register("sw.js").then(()=>navigator.serviceWorker.ready).then(reg=>send(reg.active)).catch(()=>{});
    navigator.serviceWorker.addEventListener("controllerchange",()=>send(navigator.serviceWorker.controller));
  };
  if(document.readyState==="complete")go();else addEventListener("load",go,{once:true});
}

/* 螢幕鍵盤（手機瀏覽器、已安裝的 App）：Android Chrome 預設鍵盤只縮小「可見區」、不縮版面，固定在底部的東西（主頁下排的加入連結列）會被鍵盤蓋住。
   這裡用 visualViewport 量出鍵盤高度寫成 --kb（px，沒鍵盤＝0），固定在底部的元素把它加進 bottom（board.css 的 .hm-dock），隨鍵盤平順浮上來、收起時落回；
   輸入框得到焦點時若被鍵盤蓋住，捲到畫面中間（逐行編輯等在頁面中間的輸入也一樣）。縮放中（scale≠1）不算鍵盤。 */
(function kbTrack(){
  const vv=window.visualViewport;if(!vv)return;
  const root=document.documentElement;let kb=0,t=0;
  const editable=el=>el&&(el.isContentEditable||(el.matches&&el.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=range]),textarea")));
  const reveal=()=>{const a=document.activeElement;if(!editable(a)||kb<80)return;
    const r=a.getBoundingClientRect();if(r.bottom>vv.height-12||r.top<8)a.scrollIntoView({block:"center",behavior:"smooth"})};
  const upd=()=>{
    const h=Math.max(0,Math.round(root.clientHeight-vv.height-vv.offsetTop));
    const n=Math.abs(vv.scale-1)>.01||h<80?0:h;   /* 小於 80px 多半是網址列伸縮，不算鍵盤 */
    if(n===kb)return;kb=n;root.style.setProperty("--kb",n+"px");
    clearTimeout(t);t=setTimeout(reveal,120);
  };
  vv.addEventListener("resize",upd);vv.addEventListener("scroll",upd);
  addEventListener("focusin",()=>{clearTimeout(t);t=setTimeout(reveal,320)});   /* 鍵盤還在升起：等它到位再看有沒有被蓋住 */
})();

/* 固定頂部區（.dtop）佔的高度（shell.js 量好寫進 --dtop-h）：捲動到某個元素時，要讓出這段 */
const PHONE_MQ=matchMedia("(max-width:640px)");
/* 看板主頁的捲動層：手機是標題列下面的 #wrapSc（標題列固定不捲），電腦是整頁 #pageMain */
const pageSc=()=>document.getElementById(PHONE_MQ.matches?"wrapSc":"pageMain");
function dtopH(){if(PHONE_MQ.matches)return 0;   /* 手機：標題列在捲動層外面，不會蓋住內容，不用讓出 */
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dtop-h"))||0}
/* 已安裝＝（pwa.js 的安裝選項、主頁設定層的「安裝成 App」一列共用）從主畫面／App 打開（manifest 是 fullscreen，所以三種顯示模式都算；iOS 看 navigator.standalone） */
const pwaStandalone=()=>{try{return matchMedia("(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)").matches||navigator.standalone===true}catch(_){return false}};
