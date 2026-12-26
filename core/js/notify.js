/* 核心｜通知（清點）與「未來一週」（DESIGN-next 第九節；2026-12-13 DievE：時間跟通知拆開來；
   2026-12-25 DievE：部門頁的時間區「只寫未來一周要做的事件卡片，盡量簡化，點擊在展開」，日曆獨立到主頁右上角＝cal.js）
   - 通知頁 #notiPage：標題列的通知鈕進到這一頁（shell.js 的 .layout 裡的 .sg-noti；換的動畫跟換分頁同一套，render.js 的 secSwap），只有「清點」（已過期、本週到期）。
     標題列、工具列留在原地，工具列的鏡片留在原本的分頁（這一頁不是工具列的分頁）；沒有搜尋列、沒有新增圓鈕。
     返回原分頁：再按通知鈕、Esc、系統返回鍵（打開時推一筆瀏覽紀錄）；按工具列任一分頁＝到那個分頁。
   - 「未來一週」分頁 #calPage（工具列的分頁，代號 cal，各部門都有）：今天起七天要做的事，一件一張卡片，點了在原地展開。
   - 清點收的是還沒結案的即時回報上記錄的時間（ev.times）。不推播，只在網頁裡顯示。 */
let notiOpen=false;
const WD="日一二三四五六";
const notiState=()=>projCur()?{...state,events:state.events.filter(inProj)}:state;   /* 專案頁：只算這個專案的卡片 */
const nmd=s=>`${+s.slice(5,7)}/${+s.slice(8,10)}`;
const deptName=id=>{const d=fwDept(id);return d?d.name:id};
/* 標題列通知鈕上的紅色數字＝清點區「已過期」的件數（定義見 notiTodoItems：還沒結案的即時回報裡，時間行還沒勾、時間已經過了；舊時間標記也算） */
const notiLateItems=(s=notiState())=>notiTodoItems(s).filter(x=>x.g==="late");
const notiLate=(s=notiState())=>notiLateItems(s).length;
function notiBadge(){
  const b=$("#notiBtn");if(!b)return;
  const n=notiLate(),el=b.querySelector(".noti-n"),txt=n?String(n>99?"99+":n):"";
  if(el.textContent!==txt){el.textContent=txt;el.hidden=!n;if(n)Anim.enter(el,"pop")}
  b.setAttribute("aria-label",n?`通知：${n} 件逾期`:"通知");
}
/* 跨過時刻時數字跟著變：每分鐘開頭（秒數 0）只重算通知鈕的數字（不重畫看板）；頁面不可見時不跑，回到畫面時馬上重算再接著跑 */
let notiTick=0;
function notiTickSet(){clearTimeout(notiTick);notiTick=0;if(document.hidden)return;const d=new Date();
  notiTick=setTimeout(()=>{notiBadge();notiTickSet()},60000-d.getSeconds()*1000-d.getMilliseconds()+50)}
document.addEventListener("visibilitychange",()=>{if(!document.hidden){notiBadge();NX.who="";renderCal()}notiTickSet()});   /* 切回這一頁：未來一週照現在的日期重畫，重新數有幾個約時間（cal-fs.js 存一分鐘） */
notiTickSet();

/* ---------- 「未來一週」分頁（#calPage） ----------
   今天起七天內要做的事，一件一張卡片，照時間排；多天的事只列一次，已經開始的算在今天。收起來＝日期、標題、時間；點一下在原地展開（一次一張）＝地點、負責的人、所屬卡片，
   與「做完了」（勾起那一行，跟清點同一個 notiDone）、「打開卡片」。做完的留在原位變淡，按「還沒做完」改回來。
   來源：還沒結案的即時回報上的時間，加上在日曆直接加的部門時間（不屬於卡片，不在 state 裡，從剛讀回來的原始文件拿；要改到日曆改）。
   新增、改行程、看別的部門、約人都在日曆：右上角「日曆」＝主頁的日曆（home.html?cal=1），鈕上的數字＝等我（或我的部門）回覆的約時間。
   沒登入讀不到時間（規則），這一頁只有登入鈕（account.js 的 acctGateHTML） */
const NX={open:"",who:"",inv:0};
function nxItems(){
  const t=today(),b=addDays(t,6),out=[];
  const add=(x,o)=>{const d=x.start.slice(0,10),e=(x.end||"").slice(0,10),end=e>d?e:"";if((end||d)<t||d>b)return;
    out.push({id:x.id,title:x.label||"（未命名）",place:x.place||"",day:d<t?t:d,time:d<t?"":x.start.slice(11,16),etime:end?"":(x.end||"").slice(11,16),end,...o})};
  notiState().events.filter(e=>!e.doneAt).forEach(e=>(e.times||[]).forEach(x=>{if(x.start)add(x,{ev:e,done:((e.blocks||[]).find(y=>y.timeId===x.id)||{}).check===true})}));
  if(fsMode()&&storeFsBase&&!projCur())(storeFsBase.src.events||[]).forEach(e=>{if(!e.cardId&&e.start)add(StoreMap.timeOf(CFG.deptId,e),{})});
  const key=x=>x.day+(x.time||(x.end&&x.day===t?"~":""));   /* 同一天：沒寫時刻的在前、照時刻排、已經開始的多天的事在最後 */
  return out.sort((x,y)=>key(x).localeCompare(key(y)));
}
function nxCardHTML(x){
  const t=today(),on=NX.open===x.id,tm=x.end?`到 ${nmd(x.end)}`:x.time?x.time+(x.etime?"–"+x.etime:""):"",nm=x.ev&&evName(x.ev)!==x.title?evName(x.ev):"",who=x.ev?staffNames(x.ev.staff).join("、"):"";
  const row=(k,v)=>v?`<p><span>${k}</span><b>${esc(v)}</b></p>`:"";
  return `<article class="nx-c${x.day===t?" now":""}${x.done?" done":""}${on?" on":""}" data-key="${esc(x.id)}">
    <button type="button" class="nx-h" aria-expanded="${on}"><span class="nx-d"><b class="num">${+x.day.slice(8)}</b><small>${x.day===t?"今天":x.day===addDays(t,1)?"明天":"週"+WD[pd(x.day).getDay()]}</small></span><span class="nx-t"><b>${esc(x.title)}</b>${tm?`<small class="num">${esc(tm)}</small>`:""}</span>${ico(x.done?"check":"down","solo")}</button>
    <div class="nx-m"><div class="nx-b">${row("地點",x.place)}${row("負責",who)}${row("卡片",nm)}
      <div class="nx-a">${x.ev&&canEdit()?`<button type="button"${x.done?"":' class="primary"'} data-nxdone="${x.done?0:1}">${x.done?"還沒做完":"做完了"}</button>`:""}${x.ev?`<button type="button" data-nxcard>打開卡片</button>`:`<button type="button" data-nxcal>到日曆改</button>`}</div></div></div></article>`;
}
function renderCal(){
  const el=$("#calPage");if(!el||secShown()!=="cal")return;
  const out=acctOn()&&acct.ready&&!acct.user,xs=out?[]:nxItems(),n=$("#nxN"),me=acct.user&&acct.roles?acct.user.uid:"";
  if(n){n.textContent=NX.inv||"";n.hidden=!NX.inv;n.parentElement.setAttribute("aria-label",NX.inv?`日曆，${NX.inv} 個約時間等你回覆`:"日曆")}
  $("#nxList").classList.toggle("one",!xs.length);
  morphTo($("#nxList"),out?acctGateHTML():xs.map(nxCardHTML).join("")||`<p class="empty">這七天沒有排定的事</p>`);   /* 原位更新：展開、收合的過渡接得上 */
  if(me&&NX.who!==me){NX.who=me;nxInvLoad()}
}
/* 等我回覆的約時間有幾個：進到這一頁、切回這一頁才讀（cal-fs.js 存在這台裝置一分鐘）。沒有任何部門的編輯權限、離線、規則還沒發布＝沒有數字 */
async function nxInvLoad(){
  const ds=Object.entries(acctDepts()).filter(([,r])=>r==="admin"||r==="editor").map(([d])=>d);if(!ds.length&&!acctSuper())return;
  try{NX.inv=(await (await storeModLoad("cal-fs.js","board-cal-ready","BoardCal")).inbox(CFG.firebase,ds)).length}catch(_){NX.inv=0}
  renderCal();
}
const calLeave=()=>{NX.who=NX.open=""};   /* 換到別的分頁（render.js 的 setSection）：下次進來重新數、全部收起 */
/* 看完日曆退回來時，瀏覽器常常直接拿出留著的這一頁（bfcache），不會重新載入：在日曆改過的部門時間、回覆過的約時間要跟上。
   沒改過就用這台裝置存的，不連線；這一頁還有沒存完的修改就不換（存檔時本來就會重讀） */
addEventListener("pageshow",async e=>{
  if(!e.persisted||!fsMode()||!storeFsBase||!acct.user)return;
  const busy=()=>editing||dirty||!!fsIdle();let r=null;NX.who="";
  if(!busy())try{r=await storeFsLoad()}catch(x){console.warn("重新讀取失敗",x)}
  if(r&&!busy()){storeFsUse(r);render()}else renderCal();
});
document.addEventListener("click",async e=>{
  const t=e.target,el=t.closest&&t.closest("#calPage");if(!el)return;
  if(t.closest("[data-nxcal]")){const u=new URL(location.href);u.searchParams.set("tab","cal");history.replaceState(history.state,"",u);PageFx.leave("home.html?cal=1");return}   /* 看完日曆回來，還在這一個分頁 */
  if(t.closest("[data-fb-login]")){acctSignIn();return}
  if(t.closest("[data-fb-copy]")){acctCopyUrl();return}
  const c=t.closest(".nx-c"),x=c&&nxItems().find(y=>y.id===c.dataset.key);if(!x)return;
  if(t.closest(".nx-h")){NX.open=NX.open===x.id?"":x.id;renderCal();return}
  if(t.closest("[data-nxcard]")){hsGo({k:"live",id:x.ev.id});return}
  const d=t.closest("[data-nxdone]");if(d){const on=d.dataset.nxdone==="1";d.disabled=true;const ok=await notiDone(x.ev.id,x.id,on,true);d.disabled=false;if(ok&&on&&NX.open===x.id)NX.open="";renderCal()}
});
/* ---------- 清點區（DESIGN.md「通知層」）：還沒勾的時間行集中在這裡，分兩段：已過期、本週到期 ----------
   收的是還沒結案的即時回報上、有開始時間而且核取框還沒勾的時間行；03 以前沒有連到任何一行的舊時間標記（沒有核取框）也收，當作還沒勾。
   已過期的用卡片堆處理（下面的 tlFly／tlBind），沒有移除：右滑或按鈕＝完成（勾起來；舊時間標記在按下的這一刻才補一行核取行，只動那一張卡片，不批次轉換）、
   左滑或按鈕＝改期（打開那張卡片的時間頁，notiRetime）。本週到期只列出來，不放動作；期限在下週以後的不收。負責人＝整張卡的專員。
   不能編輯（canEdit 為假：GitHub 模式沒選身分、唯讀）時照樣列出，但沒有按鈕、卡片拖不動。完成後卡片堆下面出現「已完成＋復原」（沿用即時回報卡的 .lc-save、.kp-st、.lc-undo） */
function notiTodoItems(s=notiState()){
  const t=today(),d=new Date(),hm=`${pad(d.getHours())}:${pad(d.getMinutes())}`,out=[];
  const past=(day,tm)=>day<t||(day===t&&!!tm&&tm<=hm);
  const wkEnd=addDays(t,(7-pd(t).getDay())%7);   /* 本週的最後一天（週日） */
  s.events.filter(e=>!e.doneAt).forEach(e=>{const bt=new Map((e.blocks||[]).filter(b=>b.timeId).map(b=>[b.timeId,b]));
    (e.times||[]).forEach(x=>{if(!x.start)return;const b=bt.get(x.id)||null;if(b&&b.check)return;
      const ed=(x.end||"").slice(0,10),due=ed&&ed>=x.start.slice(0,10)?ed:x.start.slice(0,10);
      const late=ed?past(ed,x.end.slice(11,16)):past(x.start.slice(0,10),x.start.slice(11,16));
      if(!late&&due>wkEnd)return;   /* 期限在本週以後的不收 */
      out.push({ev:e,t:x,b,due,g:late?"late":"week"})})});
  return out.sort((a,b)=>a.t.start.localeCompare(b.t.start));   /* 最早的在最上面 */
}
const TL_GROUPS=[["late","已過期"],["week","本週到期"]];
/* 已過期的卡片堆：一次一張、後面露出兩張；最上面那張跟手指走並傾斜：往右滑＝完成（notiDone）、往左滑＝改期（打開那張卡片的時間頁，notiRetime）。
   拖過卡片寬的 30%（或快甩）才算；沒拖夠就彈回。下面一排小按鈕（改期、剩幾張、完成）給滑鼠與鍵盤；卡片本身（Tab 到它）也能用左右方向鍵。
   不能編輯（canEdit 為假）時卡片照樣看得到，沒有按鈕、拖不動。動畫只動 transform／opacity。 */
function tlCardHTML(x,i){
  const d=x.t.start.slice(0,10),en=(x.t.end||"").slice(0,10),tm=x.t.start.slice(11,16),sub=[x.ev.name||"",tm,x.t.place||"",staffNames(x.ev.staff).join("、")].filter(Boolean).map(esc).join("・");
  return `<div class="tl-card" data-tlcard="${esc(x.t.id)}" data-tlev="${esc(x.ev.id)}" data-i="${i}" style="--i:${i}"${i?' aria-hidden="true"':' tabindex="0"'}>
    <span class="tl-stp r" aria-hidden="true">完成</span><span class="tl-stp l" aria-hidden="true">改期</span>
    <span class="tl-d"><b class="num">${nmd(d)}</b><small>週${WD[pd(d).getDay()]}${en&&en>d?`<br>到 ${nmd(en)}`:""}</small></span>
    <span class="tl-x"><b>${esc(x.t.label||(x.b&&x.b.text)||x.ev.name||"（未命名）")}</b><small>${sub}</small></span>
  </div>`;
}
function tlDeckHTML(L,ed){
  return `<div class="tl-stack${ed?"":" ro"}" id="notiDeck" role="group" aria-label="已過期 ${L.length} 項${ed?"：右滑或按完成、左滑或按改期":""}">${L.slice(0,3).map((x,i)=>tlCardHTML(x,i)).reverse().join("")}</div>
    ${ed?`<div class="tl-ctl"><button type="button" class="tl-btn" data-tlgo="l">改期</button><span class="tl-n num" aria-hidden="true">${L.length}</span><button type="button" class="tl-btn pri" data-tlgo="r">完成</button></div>`:""}`;
}
function tlRowHTML(x){
  const d=x.t.start.slice(0,10),tm=x.t.start.slice(11,16),en=(x.t.end||"").slice(0,10),who=staffNames(x.ev.staff).join("、");
  const sub=[x.ev.name||"",tm,x.t.place||"",who].filter(Boolean).map(esc).join("・");
  return `<li class="tl-row" data-tl="${esc(x.t.id)}"><span class="tl-d"><b class="num">${nmd(d)}</b><small>週${WD[pd(d).getDay()]}${en&&en>d?`<br>到 ${nmd(en)}`:""}</small></span>
    <span class="tl-x"><b>${esc(x.t.label||(x.b&&x.b.text)||x.ev.name||"（未命名）")}</b><small>${sub}</small></span></li>`;
}
function tallyHTML(){
  const xs=notiTodoItems(),ed=canEdit(),u=tlUndoHTML();
  if(!xs.length&&!u)return `<section class="nt-tally" id="notiTally" aria-labelledby="ntTallyH"><h3 class="sec-h" id="ntTallyH" data-en="CHECKLIST">清點</h3><p class="empty">沒有待清點的項目</p></section>`;
  const gs=TL_GROUPS.map(([g,nm])=>{const L=xs.filter(x=>x.g===g);if(!L.length)return "";
    return `<div class="tl-g" data-g="${g}"><h4 class="tl-gh">${nm}<span class="num">${L.length}</span></h4>${g==="late"?tlDeckHTML(L,ed):`<ul class="tl-list">${L.map(x=>tlRowHTML(x)).join("")}</ul>`}</div>`}).join("");
  return `<section class="nt-tally" id="notiTally" aria-labelledby="ntTallyH"><h3 class="sec-h" id="ntTallyH" data-en="CHECKLIST">清點</h3>${gs}${u}</section>`;
}
function tlFly(card,dir,from={x:0,y:0}){
  if(!card||card._gone||!canEdit())return;card._gone=true;
  const W=card.offsetWidth||320,sx=dir==="r"?1:-1,tid=card.dataset.tlcard,evId=card.dataset.tlev,x=notiLateItems().find(y=>y.t.id===tid&&y.ev.id===evId);
  const reset=()=>{if(!card.isConnected)return;card._gone=false;card.getAnimations().forEach(a=>a.cancel());card.classList.remove("go-l","go-r");card.style.transform="";card.style.transition="";card.style.setProperty("--l",0);card.style.setProperty("--r",0)};
  const act=()=>{if(!x){reset();return}if(dir==="r")Promise.resolve(notiDone(x.ev.id,tid)).finally(reset);else{reset();notiRetime(x.ev.id,tid)}};
  card.classList.add(dir==="r"?"go-r":"go-l");
  if(reduceMotion()){act();return}
  const next=card.parentElement.querySelector(`.tl-card[data-i="1"]`);
  if(next)next.animate([{transform:getComputedStyle(next).transform},{transform:"none"}],{duration:MO.base,easing:MO.out,fill:"forwards"});
  card.animate([{transform:`translate(${from.x}px,${from.y}px) rotate(${from.x/18}deg)`,opacity:1},{transform:`translate(${sx*W*1.3}px,${from.y+40}px) rotate(${sx*26}deg)`,opacity:0}],{duration:340,easing:MO.in,fill:"forwards"})
    .finished.then(()=>{if(next)next.getAnimations().forEach(a=>a.cancel());act()}).catch(()=>{});
}
function tlBind(){
  const st=$("#notiDeck");if(!st||st._tl||!canEdit())return;st._tl=true;   /* 不能編輯＝不綁（之後登入、重畫時才綁） */
  ["touchstart","touchmove"].forEach(t=>st.addEventListener(t,e=>{if(e.target.closest(".tl-card"))e.stopPropagation()},{passive:true}));
  let d=null;
  st.addEventListener("pointerdown",e=>{
    const c=e.target.closest(".tl-card");if(!c||e.button>0||c.dataset.i!=="0"||c._gone||!canEdit())return;   /* 綁過之後才變成不能編輯（登出、唯讀） */
    d={c,id:e.pointerId,x0:e.clientX,y0:e.clientY,x:0,y:0,axis:"",vx:0,lx:e.clientX,lt:performance.now()};
    c.getAnimations().forEach(a=>a.cancel());try{st.setPointerCapture(e.pointerId)}catch(_){}
  });
  st.addEventListener("pointermove",e=>{
    if(!d||e.pointerId!==d.id)return;const dx=e.clientX-d.x0,dy=e.clientY-d.y0;
    if(!d.axis){if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;d.axis=Math.abs(dx)>=Math.abs(dy)?"x":"y";if(d.axis==="y"){d=null;return}d.c.style.transition="none"}
    const now=performance.now();d.vx=(e.clientX-d.lx)/Math.max(8,now-d.lt);d.lx=e.clientX;d.lt=now;d.x=dx;d.y=dy*.35;
    const W=d.c.offsetWidth||320,k=Math.min(1,Math.abs(dx)/(W*.3));
    d.c.style.transform=`translate(${dx}px,${d.y}px) rotate(${dx/18}deg)`;d.c.style.setProperty("--r",dx>0?k:0);d.c.style.setProperty("--l",dx<0?k:0);
    const nx=st.querySelector('.tl-card[data-i="1"]');if(nx){nx.style.transition="none";nx.style.transform=`translateY(${(1-k)*12}px) scale(${.95+.05*k})`}
  });
  const end=e=>{
    if(!d||(e&&e.pointerId!==d.id))return;const c=d.c,W=c.offsetWidth||320,x=d.x,y=d.y,v=d.vx;d=null;
    const nx=st.querySelector('.tl-card[data-i="1"]');
    /* 甩出去：拖過卡片寬的 30%，或快甩（速度超過 0.6px/ms）而且至少拖了卡片寬的 15%（ui-06 審查 P1-2：原本 24px 就算，太容易誤觸） */
    if(Math.abs(x)>W*.3||Math.abs(v)>.6&&Math.abs(x)>W*.15){if(nx){nx.style.transform="";nx.style.transition=""}tlFly(c,(x||v)>0?"r":"l",{x,y});return}
    const from=c.style.transform;c.style.transform="";c.style.transition="";c.style.setProperty("--r",0);c.style.setProperty("--l",0);
    if(nx){nx.style.transform="";nx.style.transition=""}
    if(from&&!reduceMotion())c.animate([{transform:from},{transform:"none"}],{duration:MO.slow,easing:MO.spring});
  };
  st.addEventListener("keydown",e=>{const c=e.target.closest&&e.target.closest('.tl-card[data-i="0"]');if(!c||c!==e.target||!canEdit()||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='ArrowRight'){e.preventDefault();tlFly(c,'r')}else if(e.key==='ArrowLeft'){e.preventDefault();tlFly(c,'l')}});
  st.addEventListener("pointerup",end);st.addEventListener("pointercancel",end);
}
/* 完成：勾起那一行的核取框（舊時間標記補一行）。存好後「已完成＋復原」（經 settingSave）。
   復原＝把剛勾的那一行改回沒勾（舊時間標記補的那一行拿掉）；那一行在這之後被改過就不復原。關掉這一頁、再完成別項時「復原」消失 */
let tlUndo=null;   /* {evId, tid, bid（核取行）, made（這次補的）} */
const tmOf=(evId,tid)=>{const ev=state.events.find(e=>e.id===evId);return {ev,t:ev&&(ev.times||[]).find(y=>y.id===tid)}};
const tlUndoOn=()=>!!(tlUndo&&canEdit()&&tmOf(tlUndo.evId,tlUndo.tid).t);
const tlUndoHTML=()=>tlUndoOn()?`<div class="lc-save tl-undo"><span class="kp-st" role="status" data-st="ok">已完成</span><button type="button" class="lc-undo" data-tlundo>復原</button></div>`:"";
async function notiDone(evId,tid,on=true,cal=false){   /* on＝false：取消勾（「未來一週」的「還沒做完」用，保留那一行）；cal＝從「未來一週」按的，不出現清點的「復原」 */
  if(!canEdit())return false;
  let u=null;
  const ok=await settingSave(()=>{const {ev,t}=tmOf(evId,tid);if(!t)return false;
    let b=(ev.blocks||[]).find(x=>x.timeId===tid),made=false;
    if(!on){if(!b||!b.check)return false;b.check=false;evTouch(ev);kpSync(ev);return}
    if(b){if(b.check)return false;b.check=true}
    else{if(ev.blocks.length>=StoreMap.BLK_MAX){toast(`這張卡片已經有 ${StoreMap.BLK_MAX} 行，沒辦法再補核取行，請先到卡片裡處理`);return false}
      b={id:uid("b"),text:t.label||"",check:true,timeId:tid};ev.blocks.push(b);made=true}
    u={evId,tid,bid:b.id,made};evTouch(ev);kpSync(ev)},on?"已完成":"已取消完成");   /* kpSync＝desc 跟 blocks 對齊並 syncLink；只改 blocks、desc 沒跟上時，firestore 儲存會照舊的 desc 重建、把剛勾的還原 */
  if(!cal)tlUndo=ok&&u?u:null;
  renderNoti();renderCal();return ok;
}
async function notiUndo(){
  const u=tlUndo;if(!u||!canEdit())return false;tlUndo=null;
  const {ev}=tmOf(u.evId,u.tid),b=ev&&ev.blocks.find(x=>x.id===u.bid);
  if(!b||!b.check){toast("這一項已有新的修改，無法復原");renderNoti();return false}
  const ok=await settingSave(()=>{const {ev}=tmOf(u.evId,u.tid),b=ev&&ev.blocks.find(x=>x.id===u.bid);if(!b||!b.check)return false;
    if(u.made)ev.blocks=ev.blocks.filter(x=>x!==b);else b.check=false;evTouch(ev);kpSync(ev)},"已復原");
  renderNoti();return ok;
}
/* 改期：回到即時回報、打開那張卡片、進入編輯並換到時間頁，選到那一個時間的日期（live.js） */
async function notiRetime(evId,tid){
  if(!canEdit())return false;
  const on=state.events.some(e=>e.id===evId&&!e.doneAt);
  if(on&&!lvWide())Back.replace("noti","card",lcBack);   /* 全螢幕卡片：通知那一筆瀏覽紀錄直接換成卡片的（back.js 的 replace）；先退一筆再推一筆，按返回會直接離開部門頁 */
  closeNoti(true,"live");
  if(!on)return;
  lcShow("live",evId);
  if(!canEdit()||!(await kpStart(evId,{focus:null})))return;
  lvPane="time";lvSeg={tid,k:"d",buf:""};render();
  document.querySelector(".lc-ed .sg.on")?.focus({preventScroll:true});lvBodyIn();
}

/* 通知頁：只有清點 */
function renderNoti(){
  const el=$("#notiPage");if(!el||!notiOpen)return;
  morphTo(el,tallyHTML());   /* 原位更新（morph.js）：卡片堆沒變的節點留著 */
  tlBind();
}
/* ---------- 進出這一頁 ----------
   打開：編輯中的卡片先存檔（名稱空白等不能存就不進來）、設定頁收起、搜尋清掉；推一筆瀏覽紀錄；從原分頁換到這一頁（render.js 的 secSwap）。
   沒有權限、唯讀檢視時沒有通知鈕（views.js 的 renderHero），這一頁進不來；開著時變成唯讀就直接回原分頁 */
async function openNoti(){
  if(notiOpen||deptRO())return;
  if(editing&&!(await lvEndEdit()))return;
  if(notiOpen||deptRO())return;
  /* 設定開著（ui-09 起設定開著時標題列的通知鈕按得到）：把設定那一筆瀏覽紀錄直接換成通知頁，不先退一筆再推一筆（跟 nav.js 設定鍵那條同一個做法；ui-09 審查） */
  if(setOpen){Back.replace("settings","noti",i=>closeNoti(i));closeSettings(true)}
  if(HS.q)hsClear();
  notiOpen=true;
  Back.layers.noti();$("#notiBtn").setAttribute("aria-pressed","true");
  hsBar();renderTabbar();renderNoti();
  secSwap(curSec,"noti",1);
}
/* 關掉：回到原分頁；to＝工具列按的那個分頁（nav.js 的 tabGo）。instant＝直接換（系統返回鍵已經播過動畫、開設定頁、權限變了） */
function closeNoti(instant,to){
  if(!notiOpen)return;if(!instant)Sfx.play("back");   /* 從工具列換分頁（to）時換頁音先響，這裡不會蓋過 */
  const fo=document.activeElement;if(!to&&fo&&$("#notiPage")?.contains(fo))$("#notiBtn")?.focus({preventScroll:true});   /* 鍵盤關掉（Esc）：焦點回到通知鈕 */
  notiOpen=false;tlUndo=null;Back.closed("noti");$("#notiBtn").setAttribute("aria-pressed","false");
  if(to&&SECS.includes(to)){if(curSec==="cal"&&to!=="cal")calLeave();curSec=to}
  hsBar();renderTabbar();renderCal();secSwap("noti",curSec,-1,instant===true);
}
document.addEventListener("click",e=>{
  const t=e.target;if(!t.closest)return;
  if(t.closest("#notiBtn")){notiOpen?closeNoti():openNoti();return}
  if(!notiOpen||!t.closest("#notiPage"))return;
  const g=t.closest("[data-tlgo]");if(g){const c=$('#notiDeck .tl-card[data-i="0"]');if(c)tlFly(c,g.dataset.tlgo);return}
  if(t.closest("[data-tlundo]")){notiUndo();return}
});
/* Esc＝回到原分頁 */
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&notiOpen&&!$("#dlg").open&&!setOpen&&!(typeof rptOpen!=="undefined"&&rptOpen)){e.preventDefault();closeNoti()}});
