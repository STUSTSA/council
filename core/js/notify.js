/* 核心｜通知（清點）與行事曆（DESIGN-next 第九節；2026-12-13 DievE：時間跟通知拆開來）
   - 通知頁 #notiPage：標題列的通知鈕進到這一頁（shell.js 的 .layout 裡的 .sg-noti；換的動畫跟換分頁同一套，render.js 的 secSwap），只有「清點」（已過期、本週到期）。
     標題列、工具列留在原地，工具列的鏡片留在原本的分頁（這一頁不是工具列的分頁）；沒有搜尋列、沒有新增圓鈕。
     返回原分頁：再按通知鈕、Esc、系統返回鍵（打開時推一筆瀏覽紀錄）；按工具列任一分頁＝到那個分頁。
   - 行事曆分頁 #calPage（工具列的「行事曆」，各部門都有；.sg-cal）：今日／明日 → 行事曆（模式、海報月曆、那一天的清單與「+ 新增行程」、撞期分析與約時間、會長預約）。
   - 本部門的事＝還沒結案的即時回報上記錄的時間（ev.times）。不推播，只在看板裡顯示。 */
let notiOpen=false;
const WD="日一二三四五六";
/* 一份看板資料 → 事件清單 {key,date,end,time,etime,title,place,ev,dept}（還沒結案的即時回報上的時間） */
function notiItems(s,dept){
  const out=[];
  (s.events||[]).filter(e=>!e.doneAt).forEach(e=>(e.times||[]).forEach(t=>{if(!t.start)return;
    const d=t.start.slice(0,10),en=(t.end||"").slice(0,10),b=(e.blocks||[]).find(x=>x.timeId===t.id);
    const pj=dept==="events"&&e.issueId?((s.issues||[]).find(i=>i.id===e.issueId)||{}).title||"":"";   /* 活動部：這張卡片掛在哪個專案底下（行事曆的膠囊標出來） */
    out.push({pj,key:`${dept}:t:${t.id}`,evId:e.id,staff:e.staff||[],tid:t.id,done:!!(b&&b.check),date:d,end:en&&en>d?en:"",time:t.start.slice(11,16),etime:(t.end||"").slice(11,16),title:t.label||"（未命名）",place:t.place||"",ev:e.name||"",dept})}));
  return out.sort(byWhen);
}
const byWhen=(a,b)=>(a.date+a.time).localeCompare(b.date+b.time);
const notiMine=()=>notiItems(notiState(),CFG.deptId||"rights");
const notiState=()=>projCur()?{...state,events:state.events.filter(inProj)}:state;   /* 專案頁：通知只算這個專案的卡片 */
/* 某一天有這件事：單日＝那天；時段＝頭到尾每一天 */
const covers=(x,d)=>x.end?d>=x.date&&d<=x.end:x.date===d;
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
document.addEventListener("visibilitychange",()=>{if(!document.hidden)notiBadge();notiTickSet()});
notiTickSet();

/* ---------- 今日／明日：左右兩張卡片（手機也並排） ---------- */
/* 卡片裡一列的時間欄：當天開始的寫時刻（沒有就「整天」），時段寫「第 k／N 天」。時刻是資料裡的字串，呼叫端一律 esc（ui-06 審查 P2-4；calWhen、dkCardHTML 的時刻也是） */
function dayWhen(x,d){
  if(!x.end)return x.time||"整天";
  const k=Math.round((pd(d)-pd(x.date))/864e5)+1,n=Math.round((pd(x.end)-pd(x.date))/864e5)+1;
  return k===1&&x.time?x.time:`${k}／${n} 天`;
}
/* 一張卡片：大日期、今日／明日、星期；下面只放一項最該先看的事（標題最多兩行、換行平均；小字＝當天開始的時刻、多天的「到 M/D」，沒有就不寫），
   右下角一個數字＝當天總件數；沒有事＝一條短細線（不寫數字）。挑的順序：當天開始、有時刻的最早一筆；沒有就挑最近到期（結束日或當天）的。
   不寫地點、所屬即時回報、「第 k／N 天」（那些在今日層與行事曆看得到）。
   今日＝主要動作色（--pri）底；點今日＝放大成全螢幕的「今日」層（openToday），點明日＝行事曆選到那一天（calOpenDay）。在行事曆分頁的最上面 */
const daySub=x=>[x.place,x.ev].filter(Boolean).join("・");
const dayNote=(x,d)=>[x.date===d&&x.time?x.time:"",x.end?`到 ${nmd(x.end)}`:""].filter(Boolean).join("・");
const dayPick=(xs,d)=>{const tm=xs.filter(x=>x.date===d&&x.time).sort((a,b)=>a.time.localeCompare(b.time))[0];
  return tm||xs.slice().sort((a,b)=>(a.end||a.date).localeCompare(b.end||b.date))[0]};
function dayCardHTML(d,lab,cls,list){
  const xs=list.filter(x=>covers(x,d)),x=xs.length&&dayPick(xs,d),n=x&&dayNote(x,d);
  return `<button type="button" class="nd-card${cls?" "+cls:""}" data-nopen="${esc(d)}" aria-label="${esc(lab)} ${esc(fmt(d))}，${xs.length} 件">
    <span class="nd-head"><span class="nd-num num">${+d.slice(8)}</span><span class="nd-lab"><b>${lab}</b><small>週${WD[pd(d).getDay()]}</small></span></span>
    ${x?`<span class="nd-row"><b>${esc(x.title)}</b>${n?`<small class="num">${esc(n)}</small>`:""}</span><span class="nd-count num" aria-hidden="true">${xs.length}</span>`
      :`<span class="nd-empty" aria-hidden="true"><i></i></span>`}
  </button>`;
}

/* ---------- 行事曆（DESIGN-next 第九節「海報月曆」） ----------
   一個行事曆的狀態（calState）：month（YYYY-MM）、day（選到的日期，預設今天）、pop（月份選單開著）、mode（顯示哪一類）、oth（「其他」勾的部門）。
   部門看板一份（DCAL）；畫在哪裡：行事曆分頁＝#calPage（renderCal），別的地方用 calMount（host._cal 指回狀態，點擊由下面的監聽找到它）。
   海報月曆：超大月份數字加英文縮寫、右上兩行年份；週一開頭、上面一排 MON–SUN；日期只有數字、沒有格線；
   月曆上不寫字：單天的事＝日期下一顆小點、跨天＝橫跨那幾天的細線（兩端圓點），同一週撞在一起的往下排一層（每層 9px）；
   跨週（或跨月）的那一端沒有圓點、線畫到那一格的邊緣（.cont-l／.cont-r），在某一週只佔一格時也是半條線、不會跟單天的小點混在一起；
   選到的日期＝選中色實心圓（直徑 40）、今天＝焦點色粗體；底下一行「部門・學生會」。
   點日期：下面的清單換成那一天（舊的原地淡出、新的一列一列浮上來，calAfter）；右上的月份鈕點開選月份（自製選單，Esc、點外面關） */
const MON_EN=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
function calState(pub){const t=today();return {pub:!!pub,month:t.slice(0,7),day:t,pop:false,mode:pub?"all":"mine",oth:[],q:"",find:false,fp:[],host:null}}
const DCAL=calState(false),CALS=[DCAL];
/* 清單換內容的判斷：模式、勾的部門、月份、那一天 */
const calKey=c=>[c.mode,c.oth.join(","),c.day,c.find?"f"+c.fp.join("+"):""].join("|");
function posterHTML(c,list,ov){
  const m=c.month,first=pd(m+"-01"),y=first.getFullYear(),mi=first.getMonth(),dim=new Date(y,mi+1,0).getDate(),off=(first.getDay()+6)%7;
  const t=today(),ds=n=>`${m}-${pad(n)}`;
  const weeks=[];for(let n=1-off;n<=dim;n+=7)weeks.push(Array.from({length:7},(_,i)=>n+i));
  const body=weeks.map(w=>{
    const lo=Math.max(1,w[0]),hi=Math.min(dim,w[6]),a=ds(lo),b=ds(hi);
    const nums=w.map(n=>{if(n<1||n>dim)return `<span class="pc-d pc-pad" aria-hidden="true"></span>`;const d=ds(n),k=list.filter(x=>covers(x,d)).length,om=ov&&ov.get(d)||0;
      return `<button type="button" class="pc-d${d===t?" is-today":""}${d===c.day?" sel":""}${k||om?" has":""}" data-calday="${d}" aria-label="${fmt(d)}${k?`，${k} 件`:""}${om?`，撞期 ${ovHours(om)} 小時`:""}" aria-pressed="${d===c.day}"><span class="pc-n num">${n}</span>${om?`<i class="pc-m" style="--f:${(om/(OV1-OV0)).toFixed(3)}" aria-hidden="true"></i>`:""}</button>`}).join("");
    const lanes=[];
    const evs=list.filter(x=>x.date<=b&&(x.end||x.date)>=a).map(x=>{
      const cl=x.date<a,cr=(x.end||x.date)>b,s=cl?lo:+x.date.slice(8),e=cr?hi:+(x.end||x.date).slice(8),i0=w.indexOf(s),i1=w.indexOf(e);
      let ln=lanes.findIndex(z=>z<i0);if(ln<0){ln=lanes.length;lanes.push(-1)}lanes[ln]=i1;
      return `<span class="pc-e${i1>i0||cl||cr?" span":""}${cl?" cont-l":""}${cr?" cont-r":""}" aria-hidden="true" style="--i0:${i0};--i1:${i1};--ln:${ln}"></span>`}).join("");
    return `<div class="pc-week" style="--lanes:${lanes.length}">${nums}${evs}</div>`}).join("");
  return `<div class="pc-head" aria-hidden="true"><b class="pc-mon"><span class="pc-mn num">${mi+1}</span>${MON_EN[mi]}</b><span class="pc-yr num">${String(y).slice(0,2)}<br>${String(y).slice(2)}</span></div>
    <div class="pc-wk" aria-hidden="true">${["MON","TUE","WED","THU","FRI","SAT","SUN"].map(x=>`<span>${x}</span>`).join("")}</div>
    <div class="pc-body" role="group" aria-label="${y} 年 ${mi+1} 月">${body}</div>
    <p class="pc-foot">${c.pub?"全會":esc(CFG.dept.name||"本部門")}・學生會</p>`;
}
/* 那一天的清單：每件事一張（日期、時刻；名稱；地點、所屬的小膠囊） */
const calWhen=x=>x.end?`${nmd(x.date)}–${nmd(x.end)}`:x.time?x.time+(x.etime&&x.etime>x.time?`–${x.etime}`:""):"整天";
const calPill=(c,x)=>c.mode==="mine"&&x.pj&&!projCur()?x.pj:c.mode==="mine"&&x.ev?x.ev:deptName(x.dept);   /* 活動部自己的行事曆：專案底下的時間，膠囊寫專案名稱；專案頁裡都是同一個專案，照舊寫卡片名稱 */
const calKind=(c,x)=>x.kind==="meet"?" line":x.kind==="act"||c.mode==="mine"?" pri":c.mode==="pres"?" acc":"";
function calListHTML(c,r){
  const d=c.day,xs=r.xs.filter(x=>covers(x,d)),ed=!c.pub&&canEdit();
  /* 勾選：只有本部門看板上的時間（x.tid；別的部門、活動、會議沒有）而且有編輯權的人看得到框；已勾的留在清單裡、標題淡化加刪除線。勾＝清點「完成」同一個函式 notiDone */
  const ck=x=>ed&&x.tid&&x.dept===(CFG.deptId||"rights");
  const bkEv=x=>`<div class="cal-ev bk"><div class="ce-t"><b class="num">${nmd(d)}</b><span class="num">${esc(calWhen(x))}</span></div><div class="ce-n">${esc(x.title)}</div>
      <div class="ce-b"><span class="ce-pl">${esc(x.place)}</span><span class="ce-act">${x.act}</span></div></div>`;   /* 預約的列：右邊是按鈕（預約、取消；booking.js 組好、值都 esc 過），不放所屬膠囊 */
  const body=xs.length?xs.map(x=>x.kind==="bk"?bkEv(x):`<div class="cal-ev"><div class="ce-t"><b class="num">${nmd(d)}</b><span class="num">${esc(calWhen(x))}</span></div>${ck(x)?`<div class="ce-n ck${x.done?" done":""}"><label class="fld-check"><input type="checkbox" data-calck="${esc(x.evId)}" data-caltid="${esc(x.tid)}"${x.done?" checked":""} aria-label="完成"></label><span>${esc(x.title)}</span></div>`:`<div class="ce-n${x.done?" done":""}">${esc(x.title)}</div>`}
      <div class="ce-b">${x.place?`<span class="ce-pl">${ico("pin","solo")}${esc(x.place)}</span>`:""}<span class="ce-k${calKind(c,x)}">${esc(calPill(c,x))}</span></div></div>`).join("")
    :r.loading?`<p class="cal-none">讀取中…</p>`:r.err?`<p class="cal-none">${esc(r.err)}</p>`:`<p class="cal-none num">${nmd(d)}</p>`;
  return `<div class="cal-list" data-callist="${esc(calKey(c))}" aria-live="polite">${body}${calAddOk(c)?`<button type="button" class="cal-add" data-caladd>${ico("plus","solo")}新增行程</button>`:""}</div>`;
}
/* 月份選單：那個學年（8 月起算）的 12 個月 */
function calMonths(c){const [y,mo]=c.month.split("-").map(Number),y0=mo>=8?y:y-1;return Array.from({length:12},(_,i)=>{const mm=(7+i)%12+1;return `${mm>=8?y0:y0+1}-${pad(mm)}`})}
const calPopHTML=c=>`<div class="cal-pop" role="listbox" aria-label="月份">${calMonths(c).map(v=>`<button type="button" role="option" data-calset="${v}" aria-selected="${v===c.month}"><span class="num">${+v.slice(5)}</span> 月</button>`).join("")}</div>`;
/* ---------- 五類模式（DESIGN-next 第九節）：本部門、會長室、活動、會議、其他（自由勾選部門）；公共版：全部、活動、會議 ----------
   本部門＝這個看板（state）；會長室、其他勾的部門＝讀那個單位的看板（follow.js 的 fwLoad：github 部門讀資料檔、firestore 部門讀新資料庫，只讀）；
   活動、會議＝scope 是 all-activity／all-meeting 的時間事件（store.js 的 storeScopeEvents，只有新資料庫有；都還在 github 時這兩類是空的）。
   讀取量：選到那一類（勾了那個部門）才讀，讀過的留在記憶體（CAL_DATA；重新打開這一頁時超過 5 分鐘、或讀失敗的重讀）；活動、會議只讀那個月前後的範圍。
   公共版的活動、會議另外一組 key（pub:）：沒登入 Google 的人讀不到時間事件（06：行事曆要登入），公共版顯示「登入後才看得到」；登入後所有人讀同一份（store-firestore.js 的 eventsByScope） */
const CAL_MODES=[["mine","本部門"],["pres","會長室"],["act","活動"],["meet","會議"],["other","其他"]],CAL_PMODES=[["all","全部"],["act","活動"],["meet","會議"]];
const CAL_DATA=new Map();   /* key（dept:代號、scope:all-activity:YYYY-MM、公共版 pub:all-activity:YYYY-MM）→ {items, err, at} 或 {loading:true} */
/* 活動專案（2026-11-24）：活動部「專案」分頁建立的專案（資料是活動部的議題，config.js 的 ISS）有起訖日期的，出現在「活動」（公共版還有「全部」）。
   活動部自己的看板直接用畫面上的資料（剛建立馬上看得到）；其他部門與主頁另外讀活動部的議題（key「proj:events」，不分月份、讀一次）；已結案的也留著 */
const CAL_PROJ="proj:events";
const calProjOwn=c=>!c.pub&&CFG.deptId==="events";
const calProjKeys=c=>!calProjOwn(c)&&storeScopeOn()&&deptSourceOf("events")==="firestore"?[CAL_PROJ]:[];
const projItems=is=>(is||[]).filter(i=>/^\d{4}-\d\d-\d\d/.test(i.start||"")).map(i=>{const d=i.start.slice(0,10),en=String(i.end||"").slice(0,10);
  return {key:`proj:${i.id}`,date:d,end:en>d?en:"",time:"",etime:"",title:i.title||"（未命名）",place:"",ev:"",dept:"events",kind:"act"}});
const calOthers=()=>(window.BOARD_DEPTS||[]).filter(d=>d.id!==CFG.deptId&&d.id!=="president");
function calKeys(c){
  if(c.find)return c.fp.filter(k=>!k.startsWith(FP_M)&&k!==CFG.deptId).map(id=>"dept:"+id);   /* 撞期分析：只讀選到的部門（自己的部門與專員用已載入的看板） */
  const sc=s=>storeScopeOn()?[`${c.pub?"pub":"scope"}:${s}:${c.month}`]:[];
  if(c.pub)return c.mode==="act"?[...sc("all-activity"),...calProjKeys(c)]:c.mode==="meet"?sc("all-meeting"):[...sc("all-activity"),...sc("all-meeting"),...calProjKeys(c)];
  if(c.mode==="pres")return CFG.deptId==="president"?[]:["dept:president"];
  if(c.mode==="act")return [...sc("all-activity"),...calProjKeys(c)];
  if(c.mode==="meet")return sc("all-meeting");
  if(c.mode==="other")return c.oth.map(id=>"dept:"+id);
  return [];
}
function calItems(c){
  let xs=!c.pub&&(c.mode==="mine"||c.mode==="pres"&&CFG.deptId==="president")?notiMine():[],loading=false,err="";
  if(!c.pub&&c.mode==="pres")xs=xs.concat(bkItems());   /* 會長預約（booking.js）：開放時段與我的預約也是這個模式裡的事，標在月曆上、點日期看得到 */
  if(c.mode==="act"&&calProjOwn(c))xs=xs.concat(projItems(state.issues));
  calKeys(c).forEach(k=>{const v=CAL_DATA.get(k);if(!v||v.loading)loading=true;else{if(v.err)err=err||v.err;xs=xs.concat(v.items)}});
  return {xs:xs.sort(byWhen),loading,err};
}
/* 新資料庫的時間事件 → 清單的一件事（kind：act 活動／meet 會議） */
function scopeItems(docs,kind){
  const raw=(v,r,all)=>r!=null&&r!==""?r:v&&v.__ts!=null?StoreMap.fmtTaipei(v.__ts,all):"";
  return docs.map(e=>{const s=raw(e.start,e.startRaw,e.allDay),en=raw(e.end,e.endRaw,e.allDay),d=s.slice(0,10),ed=en.slice(0,10);
    return {key:`scope:${e.id}`,date:d,end:ed&&ed>d?ed:"",time:s.slice(11,16),etime:en.slice(11,16),title:e.label||e.title||"（未命名）",place:e.place||"",ev:"",dept:e.deptId||"",kind}}).filter(x=>x.date);
}
function calLoad(c){
  if(!c.pub&&c.mode==="pres"&&!c.find)bkEnsure();   /* 切到會長室：讀預約的開放時段與我的預約（booking.js；沒登入、不是新資料庫時什麼都不做） */
  calKeys(c).forEach(k=>{if(CAL_DATA.has(k))return;CAL_DATA.set(k,{loading:true});
    let p;
    if(k.startsWith("dept:")){const id=k.slice(5);p=fwLoad(id).then(r=>r&&r.data?{items:notiItems(r.data,id)}:{items:[],err:(r&&r.err)||"讀不到這個部門的資料"})}
    else if(k===CAL_PROJ)p=storeDeptIssues("events").then(docs=>({items:projItems(docs)}));
    else{const [kind,s,m]=k.split(":"),a=StoreMap.parseTaipei(addDays(m+"-01",-31)),b=StoreMap.parseTaipei(ym(new Date(+m.slice(0,4),+m.slice(5,7),1))+"-01");
      p=storeScopeEvents(s,a.ms,b.ms,{pub:kind==="pub"}).then(docs=>({items:scopeItems(docs,s==="all-meeting"?"meet":"act")}))}
    p.catch(e=>{if(!k.startsWith("dept:"))fsReadErr("行事曆 "+k,e);return {items:[],err:!k.startsWith("dept:")&&e&&e.code==="permission-denied"?"登入後才看得到":STORE_XERR(e)}}).then(   /* 活動、會議不是「某個部門搬家」：沒權限只說要登入 */v=>{CAL_DATA.set(k,{...v,at:Date.now()});CALS.forEach(x=>{if(calKeys(x).includes(k)&&(x!==DCAL||typeof secShown==="function"&&secShown()==="cal"))calPaint(x)})});
  });
}
/* 進到行事曆分頁時：超過 5 分鐘或讀失敗的丟掉重讀 */
function calStale(){CAL_DATA.forEach((v,k)=>{if(!v.loading&&(v.err||Date.now()-v.at>3e5))CAL_DATA.delete(k)})}
/* ---------- 搜尋事件（DESIGN.md「行事曆」）：在已載入的行事曆資料裡找關鍵字 ----------
   範圍＝本部門（看板）＋ CAL_DATA 裡已讀進來的（勾過的部門、會長室、活動、會議；公共版只有 pub: 開頭的）；不另外去讀。
   比對事件標題、地點、所屬即時回報、部門名稱（不分大小寫）。每筆＝標題（命中的字反白）、部門・日期時刻；點了跳到那一天（月份、模式跟著換到看得到那件事的地方）。
   輸入時只換結果那一塊（不重畫整個行事曆，輸入框的焦點與輸入法不會斷） */
function calSearch(c){
  const q=c.q.trim().toLowerCase(),seen=new Set(),out=[];if(!q)return out;
  const all=[...(c.pub?[]:notiMine()),...(calProjOwn(c)?projItems(state.issues):[])];CAL_DATA.forEach((v,k)=>{if(v.items&&(k===CAL_PROJ||(c.pub?k.startsWith("pub:"):!k.startsWith("pub:"))))all.push(...v.items)});
  all.forEach(x=>{if(seen.has(x.key))return;seen.add(x.key);
    if([x.title,x.place,x.ev,deptName(x.dept)].some(t=>t&&String(t).toLowerCase().includes(q)))out.push(x)});
  return out.sort(byWhen);
}
function calMark(t,q){const i=q?String(t).toLowerCase().indexOf(q):-1;return i<0?esc(t):esc(t.slice(0,i))+"<mark>"+esc(t.slice(i,i+q.length))+"</mark>"+esc(t.slice(i+q.length))}
function calResHTML(c){
  const q=c.q.trim().toLowerCase();if(!q)return "";
  const xs=calSearch(c),MAX=50;
  return xs.length?`<div class="dr-list">${xs.slice(0,MAX).map(x=>`<button type="button" class="dr-item" data-calgo="${esc(x.key)}"><b>${calMark(x.title,q)}</b><small class="num">${esc(deptName(x.dept))}・${esc(nmd(x.date))}${x.end?"–"+esc(nmd(x.end)):""}${x.time?" "+esc(x.time):""}</small></button>`).join("")}</div>${xs.length>MAX?`<p class="cal-none num">+${xs.length-MAX}</p>`:""}`
    :`<p class="cal-none">沒有符合的事件。只找得到本部門和已經打開過的部門。</p>`;
}
/* 點結果：行事曆跳到那一天；模式換成看得到那件事的（本部門、會長室、活動／會議、「其他」勾上那個部門） */
function calGo(c,key){
  const x=calSearch(c).find(y=>y.key===key);if(!x)return;
  c.find=false;c.month=x.date.slice(0,7);c.day=x.date;c.pop=false;
  if(!c.pub){if(x.kind)c.mode=x.kind;else if(x.dept===CFG.deptId)c.mode="mine";else if(x.dept==="president")c.mode="pres";else{c.mode="other";if(!c.oth.includes(x.dept))c.oth=[...c.oth,x.dept]}}
  calLoad(c);calPaint(c);
  calHost(c)?.querySelector(".cal-list")?.scrollIntoView({block:"nearest",behavior:reduceMotion()?"auto":"smooth"});
}
/* ---------- 撞期分析與約時間（DESIGN.md「行事曆」；2026-12-13 DievE：工具列的行事曆分頁專做約時間與完整的事項衝突分析） ----------
   標題列右邊的圓鈕（.cal-fb）切到這個模式：模式切換換成一排膠囊，可以勾好幾個「對象」：各部門、本部門的專員（對象代號＝部門代號，專員是 "m:"＋成員 id）。
   只算有時刻的時間標記（單天：開始～結束，沒寫結束算 1 小時）；跨天的算那幾天 08–22 整段；只有日期、沒有時刻的不算。每天看 08:00–22:00。
   撞期＝同一段時間至少兩個對象都有事，而且是兩件以上不同的事（同一件事同時算在部門與它的專員身上，不算撞）。
   月曆：有撞期的那天日期下一條短條（.pc-m，填滿的比例＝撞期時數／14 小時）。下面＝選到那一天：每個對象一條時間軸（有事＝實心、撞期＝整格淡底加上緣一條焦點色）、
   撞期的時段與撞到的事（哪個對象的哪件事）、大家都有空的時段（30 分鐘以上，約時間用）、這個月撞期的日子（點了跳到那一天）。
   資料＝本部門與專員用已載入的看板、別的部門用 calLoad 讀（跟「其他」同一份 CAL_DATA，只讀選到的、讀過不重讀） */
const OV0=480,OV1=1320,OV_FREE=30,ovMin=t=>+t.slice(0,2)*60+ +t.slice(3,5),ovHM=m=>`${pad(Math.floor(m/60))}:${pad(m%60)}`,ovHours=m=>(m/60).toFixed(1).replace(".0","");
const ovMerge=xs=>xs.map(([a,b])=>[Math.max(OV0,a),Math.min(OV1,b)]).filter(([a,b])=>b>a).sort((p,q)=>p[0]-q[0]).reduce((o,x)=>{const z=o[o.length-1];if(z&&x[0]<=z[1])z[1]=Math.max(z[1],x[1]);else o.push(x.slice());return o},[]);
const ovSpan=x=>x.end?[OV0,OV1]:x.time?[ovMin(x.time),x.etime&&x.etime>x.time?ovMin(x.etime):ovMin(x.time)+60]:null;
const ovBusy=(items,d)=>ovMerge(items.filter(x=>covers(x,d)).map(ovSpan).filter(Boolean));
const FP_M="m:";
const fpName=k=>k.startsWith(FP_M)?staffName(k.slice(FP_M.length))||"專員":deptName(k);
/* 可以勾的對象：所有部門，加上本部門卡片上出現過的專員（還沒結案的卡片；叫得出名字的才列） */
function fpAll(){
  const ms=new Set();notiMine().forEach(x=>(x.staff||[]).forEach(id=>ms.add(id)));
  return [...(window.BOARD_DEPTS||[]).map(d=>d.id),...[...ms].filter(id=>staffName(id)&&staffName(id)!==STAFF_GONE).map(id=>FP_M+id)];
}
const fpItems=k=>k.startsWith(FP_M)?{items:notiMine().filter(x=>(x.staff||[]).includes(k.slice(FP_M.length)))}:k===CFG.deptId?{items:notiMine()}:CAL_DATA.get("dept:"+k)||{loading:true};
/* 一天：每個對象的忙碌時段（busy）、撞期的段落（hit：起訖、撞到的事 on＝[{p 第幾個對象, x 事件}]）、大家都有空的段落（free，30 分鐘以上） */
function fpDay(f,d){
  const segs=[];
  f.its.forEach((xs,p)=>xs.forEach(x=>{if(!covers(x,d))return;const s=ovSpan(x);if(!s)return;const a=Math.max(OV0,s[0]),b=Math.min(OV1,s[1]);if(b>a)segs.push({a,b,p,x})}));
  const cuts=[...new Set([OV0,OV1,...segs.flatMap(s=>[s.a,s.b])])].sort((m,n)=>m-n),hit=[],free=[];
  for(let i=0;i<cuts.length-1;i++){
    const a=cuts[i],b=cuts[i+1],on=segs.filter(s=>s.a<=a&&s.b>=b);
    if(!on.length){const z=free[free.length-1];if(z&&z[1]===a)z[1]=b;else free.push([a,b]);continue}
    if(new Set(on.map(s=>s.p)).size<2||new Set(on.map(s=>s.x.key)).size<2)continue;
    const z=hit[hit.length-1];
    if(z&&z.b===a){z.b=b;on.forEach(s=>{if(!z.on.some(o=>o.p===s.p&&o.x.key===s.x.key))z.on.push({p:s.p,x:s.x})})}
    else hit.push({a,b,on:on.map(s=>({p:s.p,x:s.x}))});
  }
  return {busy:f.its.map(xs=>ovBusy(xs,d)),hit,free:free.filter(([a,b])=>b-a>=OV_FREE)};
}
function calFind(c){
  let loading=false;const errs=[],its=c.fp.map(k=>{const v=fpItems(k);if(v.loading)loading=true;else if(v.err)errs.push(`${fpName(k)}：${v.err}`);return v.items||[]}),byDay=new Map(),f={its,loading,errs,byDay};
  if(!loading&&!errs.length&&c.fp.length>1){const [y,mo]=c.month.split("-").map(Number),dim=new Date(y,mo,0).getDate();
    for(let n=1;n<=dim;n++){const d=`${c.month}-${pad(n)}`,t=fpDay(f,d).hit.reduce((s,h)=>s+h.b-h.a,0);if(t)byDay.set(d,t)}}
  return f;
}
/* 那一天的分析（月曆下面）：時間軸只給看（aria-hidden），撞期與有空的時段另外列成文字 */
function calFindHTML(c,f){
  const d=c.day,pc=v=>((v-OV0)/(OV1-OV0)*100).toFixed(2)+"%",bar=(k,[a,b])=>`<i class="${k}" style="left:${pc(a)};width:calc(${pc(b)} - ${pc(a)})"></i>`;
  let body;
  if(f.loading)body=`<p class="cal-none">讀取中…</p>`;
  else if(f.errs.length)body=`<p class="cal-none">${esc(f.errs.join("；"))}</p>`;
  else if(f.its.length<2)body=`<p class="cal-none">再選一個對象</p>`;
  else{const r=fpDay(f,d),tot=r.hit.reduce((s,h)=>s+h.b-h.a,0),days=[...f.byDay.keys()];
    body=`<div class="fnd"><div class="fnd-h"><b class="num">${nmd(d)}</b><small>週${WD[pd(d).getDay()]}</small><span class="fnd-t num">${ovHours(tot)}<small>小時撞期</small></span></div>
      <div class="fnd-ax num" aria-hidden="true"><span></span><span class="fnd-axs">${[8,10,12,14,16,18,20,22].map(h=>`<span style="left:${pc(h*60)}">${h}</span>`).join("")}</span></div>
      <div class="fnd-ps">${c.fp.map((k,i)=>`<div class="fnd-p"><span class="fnd-pn">${esc(fpName(k))}</span><div class="fnd-tr" aria-hidden="true">${r.hit.map(h=>bar("o",[h.a,h.b])).join("")}${r.busy[i].map(x=>bar("a",x)).join("")}</div></div>`).join("")}</div>
      <h4 class="fnd-sh">撞期<span class="num">${r.hit.length}</span></h4>
      ${r.hit.length?`<ul class="fnd-cl">${r.hit.map(h=>`<li><b class="num">${ovHM(h.a)}–${ovHM(h.b)}</b><span class="fnd-its">${h.on.map(o=>`<span class="fnd-it"><i>${esc(fpName(c.fp[o.p]))}</i>${esc(o.x.title)}</span>`).join("")}</span></li>`).join("")}</ul>`:`<p class="fnd-none">沒有撞期</p>`}
      <h4 class="fnd-sh">大家都有空</h4>
      <div class="fnd-r">${r.free.length?r.free.map(([a,b])=>`<span class="num">${ovHM(a)}–${ovHM(b)}</span>`).join(""):`<span class="none">沒有 30 分鐘以上的空檔</span>`}</div>
      ${days.length?`<h4 class="fnd-sh">本月撞期的日子<span class="num">${days.length}</span></h4><div class="fnd-days">${days.map(x=>`<button type="button" class="cal-chip" data-calgoday="${x}" aria-pressed="${x===d}"><span class="num">${nmd(x)}</span></button>`).join("")}</div>`:""}</div>`}
  return `<div class="cal-list cal-find" data-callist="${esc(calKey(c))}" aria-live="polite">${body}</div>`;
}
function calFindToggle(c){
  c.find=!c.find;
  if(c.find&&!c.fp.length){const own=CFG.deptId,ids=(window.BOARD_DEPTS||[]).map(x=>x.id);c.fp=[own,ids.includes("president")&&own!=="president"?"president":ids.find(x=>x!==own)].filter(Boolean)}
  calLoad(c);calPaint(c);
}
function calFindPick(c,k){c.fp=c.fp.includes(k)?c.fp.filter(x=>x!==k):[...c.fp,k];calLoad(c);calPaint(c)}
function calModesHTML(c){
  if(!c.pub&&projCur())return "";   /* 專案頁：行事曆只有這個專案的時間，不放範圍切換（本部門、會長室、活動、會議、其他） */
  const ms=c.pub?CAL_PMODES:CAL_MODES;
  return `<div class="cal-modes"${c.find?" hidden":""}><div class="cal-seg lseg glass" role="tablist" aria-label="行事曆範圍"><span class="lseg-lens" aria-hidden="true"></span>${ms.map(([k,t])=>`<button type="button" role="tab" data-k="${k}" aria-selected="${c.mode===k}">${t}</button>`).join("")}</div></div>
    ${c.find?`<div class="cal-oth cal-fp" role="group" aria-label="撞期分析的對象">${fpAll().map(k=>`<button type="button" class="cal-chip${k.startsWith(FP_M)?" m":""}" role="checkbox" data-calfp="${esc(k)}" aria-checked="${c.fp.includes(k)}">${k.startsWith(FP_M)?ico("people","solo"):""}${esc(fpName(k))}</button>`).join("")}</div>`:""}
    ${!c.pub&&!c.find&&c.mode==="other"?`<div class="cal-oth" role="group" aria-label="其他部門">${calOthers().map(d=>`<button type="button" class="cal-chip" role="checkbox" data-caloth="${esc(d.id)}" aria-checked="${c.oth.includes(d.id)}">${esc(d.name)}</button>`).join("")}</div>`:""}`;
}
function calMode(c,k){if(c.mode===k)return;c.mode=k;calLoad(c);calPaint(c)}
/* ---------- 新增行程（2026-12-13 DievE 同意）：月曆點一天 →「+ 新增行程」→ 直接打名稱、日期、時刻 ----------
   存成一個時間行（ev.times 一筆＋連到它的核取行，跟卡片時間頁新增的一樣，live.js 的 lvAddTime）：放進新的卡片（卡片名稱＝行程名稱；專案頁掛在這個專案底下），或選一張還沒結案的卡片。
   只有本部門的行事曆、可以編輯的人看得到（會長室在「會長室」模式也有，那就是自己的行事曆）。寫入經 settingSave（跟清點的「完成」同一條） */
const calAddOk=c=>c===DCAL&&!c.pub&&!c.find&&canEdit()&&(c.mode==="mine"||c.mode==="pres"&&CFG.deptId==="president");
async function calAdd(c){
  if(!calAddOk(c))return;
  if(editing&&!(await lvEndEdit()))return;   /* 編輯中的卡片先存好（跟通知鈕一樣） */
  const open=state.events.filter(e=>!e.doneAt&&inProj(e)),parts=o=>evTimeParts({label:o.label,sd:o.sd,st:o.st,ed:"",et:o.et});
  const v=await ask("新增行程",[{name:"label",label:"名稱",value:""},{name:"sd",label:"日期",type:"date",value:c.day},
    {name:"st",label:"開始時刻",type:"time",value:"",clear:true},{name:"et",label:"結束時刻",type:"time",value:"",clear:true},
    {name:"to",label:"放在",type:"select",value:"new",options:[["new","新的卡片"],...open.map(e=>[e.id,e.name||"（未命名）"])]}],{
    validate:o=>{const r=parts(o);if(r.msg)return r.msg;if(o.to==="new")return "";
      const ev=state.events.find(e=>e.id===o.to);if(!ev||ev.doneAt)return "這張卡片已經結案或刪除，請選別張";
      if(ev.blocks.length>=StoreMap.BLK_MAX)return `這張卡片已經有 ${StoreMap.BLK_MAX} 行，請選別張或新的卡片`}});
  if(!v)return;
  const r=parts(v);if(r.msg)return;
  const ok=await settingSave(()=>{
    let ev=v.to!=="new"&&state.events.find(e=>e.id===v.to&&!e.doneAt);
    if(v.to!=="new"&&!ev)return false;
    if(!ev){ev={id:uid("e"),name:v.label,desc:"",blocks:[],createdAt:today(),staff:[],links:[],times:[],round:1,touched:[],...(projCur()?{issueId:PROJ_ID}:{})};state.events.push(ev)}
    if(ev.blocks.length>=StoreMap.BLK_MAX)return false;
    const t={id:uid("t"),label:v.label,start:r.start,end:r.end,place:"",toIssue:false};
    (ev.times=ev.times||[]).push(t);ev.blocks.push({id:uid("b"),text:"",check:false,timeId:t.id});evTouch(ev);kpSync(ev)},"已新增行程");
  if(ok){const m=v.sd.slice(0,7);c.day=v.sd;if(m!==c.month){c.month=m;calLoad(c)}calPaint(c)}
}
function calOth(c,id){c.oth=c.oth.includes(id)?c.oth.filter(x=>x!==id):[...c.oth,id];calLoad(c);calPaint(c)}
/* 一個行事曆的 HTML（行事曆分頁的 renderCal 跟 calMount 共用） */
function calHTML(c){
  const f=c.find?calFind(c):null,r=f?{xs:[]}:calItems(c),m=c.month,id=c.pub?"calPubH":"calH";
  return `<section class="cal${c.pub?" pub":""}" aria-labelledby="${id}"><div class="cal-top">
    <div class="cal-h"><h3 class="sec-h" id="${id}" data-en="${c.pub?"STUSTSA CALENDAR":"CALENDAR"}">${c.pub?"全會行事曆":"行事曆"}</h3>
      ${c.pub||projCur()?"":`<button type="button" class="cal-fb" data-calfind aria-pressed="${c.find}" aria-label="撞期分析與約時間">${ico("both","solo")}</button>`}<span class="cal-mp"><button type="button" class="cal-mon" data-calmon aria-haspopup="listbox" aria-expanded="${c.pop}"><span class="num">${+m.slice(5)}</span> 月${ico("down","solo")}</button>${c.pop?calPopHTML(c):""}</span></div>
    ${c===DCAL?"":`<label class="dsearch cal-q"><svg class="ds-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="搜尋事件" aria-label="搜尋事件" aria-controls="${id}Res" data-calq value="${esc(c.q)}"><button type="button" class="ds-x" data-calqx aria-label="清除搜尋"${c.q?"":" hidden"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button></label>`}
    <div class="cal-res" id="${id}Res" data-calres aria-live="polite">${calResHTML(c)}</div>
    ${calModesHTML(c)}
    ${!c.find&&!c.pub&&c.mode==="pres"?bkNoteHTML():""}
    <div class="pc">${posterHTML(c,r.xs,f&&f.byDay)}</div></div>
    ${f?calFindHTML(c,f):calListHTML(c,r)}</section>`;
}
/* 重畫一個行事曆（原位更新）。清單換了內容（calKey 不同）：舊的留一個分身原地淡出、新的一列一列浮上來 */
const calHost=c=>c===DCAL?$("#calPage"):c.host;
function calSwapPrep(host){const l=host&&host.querySelector(".cal-list");return l&&l.offsetParent&&!reduceMotion()?{key:l.dataset.callist,ghost:l.cloneNode(true),r:l.getBoundingClientRect()}:null}
function calAfter(c,host,sw){
  host.dataset.calhost="";host._cal=c;
  const sg=host.querySelector(".cal-seg");if(sg&&!sg._seg)sg._seg=new LiquidSeg(sg,{onPick:k=>calMode(c,k)});   /* 模式切換（分段切換的鏡片，anim.js） */
  const l=host.querySelector(".cal-list");if(!sw||!l||sw.key===l.dataset.callist)return;
  const par=l.parentElement,pr=par.getBoundingClientRect(),g=sw.ghost;
  g.removeAttribute("aria-live");g.setAttribute("aria-hidden","true");g.inert=true;g.classList.add("cal-ghost");
  Object.assign(g.style,{left:(sw.r.left-pr.left)+"px",top:(sw.r.top-pr.top)+"px",width:sw.r.width+"px"});
  par.append(g);const rm=()=>g.remove();g.animate([{opacity:1},{opacity:0}],{duration:MO.fast,easing:MO.in,fill:"forwards"}).finished.then(rm,rm);
  [...l.children].slice(0,12).forEach((x,i)=>x.animate([{opacity:0,transform:"translateY(12px)"},{opacity:1,transform:"none"}],{duration:MO.base+80,delay:60+i*40,easing:"cubic-bezier(.25,1.12,.4,1)",fill:"backwards"}));
}
function calPaint(c){if(c===DCAL){renderCal();return}const h=c.host;if(!h)return;const sw=calSwapPrep(h);morphTo(h,calHTML(c));calAfter(c,h,sw)}
/* 公共版（主頁的全會行事曆，第 7 步接上）：在 host 裡畫一份 pub 的行事曆（全部／活動／會議；沒有今日／明日與逾期），回傳它的狀態。
   拿掉之前呼叫 calUnmount(host)：從 CALS 移除（不再接讀取完成的重畫、點擊、Esc）、拆掉模式切換的 LiquidSeg（視窗 resize 監聽）、清空 host */
function calMount(host){
  if(host._cal)return host._cal;
  const c=calState(true);c.host=host;CALS.push(c);calLoad(c);calPaint(c);return c;
}
function calUnmount(host){
  const c=host&&host._cal;if(!c||c===DCAL)return;
  const i=CALS.indexOf(c);if(i>=0)CALS.splice(i,1);
  host.querySelector(".cal-seg")?._seg?.destroy();
  c.host=null;c.pop=false;delete host._cal;delete host.dataset.calhost;host.replaceChildren();
}
function calDay(c,d){if(c.day===d)return;c.day=d;calPaint(c)}
/* 跳到某一天（月份跟著換；預約的「下一個可預約時段」用） */
function calJump(c,d){c.month=d.slice(0,7);c.day=d;c.pop=false;calLoad(c);calPaint(c);calHost(c)?.querySelector(".cal-list")?.scrollIntoView({block:"nearest",behavior:reduceMotion()?"auto":"smooth"})}
/* 換月份：選到的日期換成那個月的今天（不是這個月就 1 號）；月曆從翻頁方向滑進來 */
function calMonth(c,m){
  if(m===c.month){calPop(c,false);return}
  Sfx.play("roll");   /* 換月＝滾動 */
  const dir=m>c.month?1:-1;c.month=m;c.day=today().slice(0,7)===m?today():m+"-01";c.pop=false;calLoad(c);calPaint(c);
  const pc=calHost(c)?.querySelector(".pc");if(pc&&!reduceMotion())pc.animate([{opacity:0,transform:`translateX(${dir*18}px)`},{opacity:1,transform:"none"}],{duration:MO.base,easing:MO.out});
  calHost(c)?.querySelector("[data-calmon]")?.focus({preventScroll:true});
}
/* 月份選單開關：打開時由右上長出來、焦點到選到的那個月；關的時候淡出再拿掉 */
function calPop(c,on){
  if(c.pop===on)return;const h=calHost(c);Sfx.play(on?"open":"back");
  if(on){c.pop=true;calPaint(c);const p=h&&h.querySelector(".cal-pop");if(!p)return;
    if(!reduceMotion())p.animate([{opacity:0,transform:"translateY(-6px) scale(.96)"},{opacity:1,transform:"none"}],{duration:MO.base,easing:MO.spring});
    p.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});return}
  const p=h&&h.querySelector(".cal-pop");c.pop=false;
  if(!p||reduceMotion()){calPaint(c);return}
  p.inert=true;p.animate([{opacity:1},{opacity:0,transform:"translateY(-4px) scale(.97)"}],{duration:MO.fast,easing:MO.in,fill:"forwards"}).finished.then(()=>{if(!c.pop)calPaint(c)},()=>{});
}
document.addEventListener("click",e=>{
  const t=e.target;if(!t.closest)return;
  const host=t.closest("[data-calhost]"),c=host&&host._cal;
  CALS.forEach(x=>{if(x.pop&&!(x===c&&t.closest(".cal-mp")))calPop(x,false)});   /* 點選單以外＝關掉 */
  if(!c)return;
  if(t.closest("[data-calmon]")){calPop(c,!c.pop);return}
  const ms=t.closest("[data-calset]");if(ms){calMonth(c,ms.dataset.calset);return}
  const dd=t.closest("[data-calday]");if(dd){calDay(c,dd.dataset.calday);return}
  const gd=t.closest("[data-calgoday]");if(gd){calJump(c,gd.dataset.calgoday);return}
  const oth=t.closest("[data-caloth]");if(oth){calOth(c,oth.dataset.caloth);return}
  const qx=t.closest("[data-calqx]");if(qx){c.q="";host.querySelector("[data-calq]").value="";calQ(c,host);host.querySelector("[data-calq]").focus({preventScroll:true});return}
  const go=t.closest("[data-calgo]");if(go){calGo(c,go.dataset.calgo);return}
  if(t.closest("[data-calfind]")){calFindToggle(c);return}
  if(t.closest("[data-caladd]")){calAdd(c);return}
  const fp=t.closest("[data-calfp]");if(fp){calFindPick(c,fp.dataset.calfp);return}
});
function calQ(c,host){const r=host.querySelector("[data-calres]"),x=c===DCAL?$("#calBarX"):host.querySelector("[data-calqx]");if(r)r.innerHTML=calResHTML(c);if(x)x.hidden=!c.q}
/* 行事曆分頁的搜尋列在固定區（shell.js 的 #dSearchCal）、不在卡片裡：輸入、清除、Esc 都在這裡接到 DCAL */
function calBarSync(){const i=$("#calBarQ"),x=$("#calBarX");if(i&&i.value!==DCAL.q)i.value=DCAL.q;if(x)x.hidden=!DCAL.q}
(()=>{const i=$("#calBarQ");if(!i)return;
  i.addEventListener("input",()=>{DCAL.q=i.value;const h=$("#calPage");if(h)calQ(DCAL,h)});
  i.addEventListener("keydown",e=>{if(e.key!=="Escape"||!DCAL.q)return;e.preventDefault();e.stopImmediatePropagation();DCAL.q="";i.value="";const h=$("#calPage");if(h)calQ(DCAL,h)},true);
  $("#calBarX").addEventListener("click",e=>{e.preventDefault();DCAL.q="";i.value="";const h=$("#calPage");if(h)calQ(DCAL,h);i.focus({preventScroll:true})});
})();
document.addEventListener("input",e=>{const i=e.target.closest&&e.target.closest("[data-calq]");if(!i)return;const host=i.closest("[data-calhost]"),c=host&&host._cal;if(!c)return;c.q=i.value;calQ(c,host)});
document.addEventListener("keydown",e=>{if(e.key!=="Escape"||!e.target.closest||!e.target.closest("[data-calq]"))return;const i=e.target,host=i.closest("[data-calhost]"),c=host&&host._cal;if(!c||!c.q)return;e.preventDefault();e.stopImmediatePropagation();c.q="";i.value="";calQ(c,host)},true);
/* 月份選單：Esc 關（焦點回月份鈕）、上下左右鍵移動 */
document.addEventListener("keydown",e=>{
  const c=CALS.find(x=>x.pop);if(!c)return;
  if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();calPop(c,false);calHost(c)?.querySelector("[data-calmon]")?.focus({preventScroll:true});return}
  const os=[...(calHost(c)?.querySelectorAll(".cal-pop [data-calset]")||[])],i=os.indexOf(document.activeElement),k={ArrowRight:1,ArrowDown:3,ArrowLeft:-1,ArrowUp:-3}[e.key];
  if(k&&i>=0){e.preventDefault();os[Math.max(0,Math.min(os.length-1,i+k))].focus()}
},true);
/* 行事曆分頁的內容：左欄今日／明日（#calDays；會長室看板下面接預約審核 #bkPanel，shell.js 搬進來）、右欄行事曆（#calR）。
   手機由上到下；桌面左右兩欄（board.css「行事曆分頁」段）。骨架在 shell.js，這裡只原位更新這兩塊（預約審核是 booking.js 自己畫，不被蓋掉） */
function calDaysHTML(){const list=notiMine(),t=today();return dayCardHTML(t,"今日","today",list)+dayCardHTML(addDays(t,1),"明日","",list)}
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
  if(!xs.length&&!u)return `<section class="nt-tally" id="notiTally" aria-labelledby="ntTallyH"><h3 class="sec-h" id="ntTallyH" data-en="CHECKLIST">清點</h3><p class="cal-none">沒有待清點的項目</p></section>`;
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
async function notiDone(evId,tid,on=true,cal=false){   /* on＝false：取消勾（行事曆的勾選框用，保留那一行）；cal＝從行事曆勾的，不出現清點的「復原」 */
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
document.addEventListener("change",async e=>{
  const i=e.target.closest&&e.target.closest("[data-calck]");if(!i)return;
  i.disabled=true;const ok=await notiDone(i.dataset.calck,i.dataset.caltid,i.checked,true);
  if(ok===false)renderCal();   /* 沒寫成：框回到實際狀態（存檔失敗的原因由存檔本身提示） */
});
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
  closeNoti(true,"live");
  if(!state.events.some(e=>e.id===evId&&!e.doneAt))return;
  lcShow("live",evId);
  if(!canEdit()||!(await kpStart(evId,{focus:null})))return;
  lvPane="time";lvSeg={tid,k:"d",buf:""};render();
  document.querySelector(".lc-ed .sg.on")?.focus({preventScroll:true});lvBodyIn();
}
/* ---------- 今日層（DESIGN-next 第九節） ----------
   點今日卡片：卡片放大成全螢幕的一層（跟今日卡片同色：--pri 底、--pri-ink 字）：大日期、今日、月份與星期、關閉鈕、「本來就要做」清單（今天本部門的事）。
   返回鍵／手勢、Esc、「關閉」都會關。資料只讀 */
let todayOpen=false;
function todayHTML(day){
  const t=day||today(),tm=!!day&&day!==today(),lb=tm?"明日":"今日",own=notiMine().filter(x=>covers(x,t));
  return `<div class="td-in"><div class="td-top"><span class="td-num num">${+t.slice(8)}</span><span class="td-lab"><b>${lb}</b><small class="num">${+t.slice(5,7)} 月・週${WD[pd(t).getDay()]}</small></span><button type="button" class="td-x-btn" data-tdclose aria-label="關閉${lb}">${ico("close","solo")}關閉</button></div>
    <section class="td-sec"><h3>本來就要做<span class="num">${own.length}</span></h3>${own.length?`<ol class="td-list">${own.map((x,i)=>`<li class="td-row" style="--i:${i}"><span class="td-t num">${esc(dayWhen(x,t))}</span><span class="td-x"><b>${esc(x.title)}</b>${daySub(x)?`<small>${esc(daySub(x))}</small>`:""}</span></li>`).join("")}</ol>`:`<p class="td-none">${tm?"明天":"今天"}沒有排定的事</p>`}</section></div>`;
}
/* 彈簧曲線取樣（質量 1、阻尼比 z、勁度 k）：回傳 0→1 的進度（會超過 1 再回來＝Q 彈）與總時間，拿來產生 Web Animations 的關鍵影格 */
function springCurve(z,k,tol=.0015){
  const out=[0];let x=0,v=0,t=0;const dt=1/120,c=2*z*Math.sqrt(k);
  while(t<2){for(let i=0;i<2;i++){v+=(-k*(x-1)-c*v)*dt/2;x+=v*dt/2}t+=dt;out.push(x);if(t>.2&&Math.abs(1-x)<tol&&Math.abs(v)<tol*13)break}
  out[out.length-1]=1;return {p:out,dur:Math.round(t*1000)};
}
/* 今日層的展開／收合（2026-11-06 使用者：進入、返回要更 Q 彈流暢）：
   底板（.td-bg，純色）用 clip-path 從卡片的位置與圓角「揭開」到全螢幕（圓角不會被拉歪），裡面的內容同時從卡片的位置彈到定位（transform）；
   clip-path 只裁純色底板（每格重畫很便宜），內容只動 transform／opacity（合成器）。
   展開：彈簧（.62／190）略超出全螢幕再回來。
   收合（2026-11-06 使用者：收回時像動畫突然斷掉，要復位那一下明顯縮小再彈回）：不再倒放展開動畫（倒放的結尾是全速撞到卡片後停住），
   改用自己的欠阻尼彈簧（.55／90）從全螢幕收向卡片；底板只播到剛好收到卡片大小（進度第一次到 0）為止，
   彈簧剩下的那段（縮過頭＝比卡片小、彈回來稍微超過、停住，結束時速度為 0）交給卡片本身接著播（tdCardLand）。
   回傳的 Promise 收合時帶著剩下那段進度（≤0 表示比卡片小） */
function todayMorph(ov,card,reverse){
  const r=card.getBoundingClientRect(),W=innerWidth,H=innerHeight,inner=ov.querySelector(".td-in");
  const ir=inner.getBoundingClientRect(),dx=r.left+14-ir.left,dy=r.top+12-ir.top;   /* 內容的左上（大日期）對齊卡片的大日期 */
  let P,dur,tail=null;
  if(!reverse){const S=springCurve(.62,190);P=S.p;dur=S.dur}   /* 回彈約 8% */
  else{
    const S=springCurve(.55,90,.003),A=S.p.map(x=>1-x);   /* 1（全螢幕）→ 0（卡片），會衝到 0 以下再回來 */
    let k=1;while(k<A.length-1&&A[k]>0)k++;
    P=A.slice(0,k+1);P[k]=0;dur=Math.round(k/120*1000);tail=A.slice(k);   /* springCurve 每 1/120 秒取一點 */
  }
  const n=P.length,o={duration:dur,fill:"both"},rad=parseFloat(getComputedStyle(card).borderTopLeftRadius)||18;   /* 從卡片自己的圓角揭開 */
  const clip=p=>{const q=Math.max(0,p);return `inset(${(r.top*(1-q)).toFixed(1)}px ${((W-r.right)*(1-q)).toFixed(1)}px ${((H-r.bottom)*(1-q)).toFixed(1)}px ${(r.left*(1-q)).toFixed(1)}px round ${(rad*(1-Math.min(1,q))).toFixed(1)}px)`};
  const kf=[],ki=[];
  P.forEach((p,i)=>{const off=i/(n-1);kf.push({offset:off,clipPath:clip(p)});ki.push({offset:off,transform:`translate(${(dx*(1-p)).toFixed(1)}px,${(dy*(1-p)).toFixed(1)}px) scale(${(.92+.08*p).toFixed(4)})`,opacity:Math.max(0,Math.min(1,p*1.5-.1))})});
  inner.style.transformOrigin="0 0";
  ov.querySelector(".td-bg").animate(kf,o);
  return inner.animate(ki,o).finished.then(()=>tail);
}
/* 收回卡片的那一刻，卡片接著播收合彈簧剩下的那段（2026-11-06 使用者：復位那一下要明顯縮小再彈回）：
   進度 p≤0 換成卡片的縮放 1+a·p，a 讓最小值剛好 .94（彈回來約 1.01，最後停在 1、速度為 0）；
   起點就是原尺寸，跟底板收到卡片大小的那一格接得上，不會跳一下。
   卡片本身帶著 transform 時（以前手機通知頁的疊卡）縮放接在它後面，不蓋掉它（2026-12-06 使用者回報「明日回彈回去會卡」） */
function tdCardLand(card,tail){
  if(!card||!tail||tail.length<3||reduceMotion())return;
  const base=card.style.transform||"",lo=Math.min(...tail),a=lo<0?.06/-lo:0,N=tail.length-1,kf=tail.map((p,i)=>({offset:i/N,transform:`${base} scale(${(1+a*p).toFixed(4)})`}));
  kf[N].transform=`${base} scale(1)`;card.animate(kf,{duration:Math.round(N/120*1000),easing:"linear"});
}
/* 卡片藏起來／換回來要「瞬間」：卡片本身的 opacity 有 CSS 過渡，直接改會慢慢淡入，今日層收掉後卡片晚一點才出現＝閃一下（2026-11-06 使用者回報） */
function tdCardShow(card,on){if(!card)return;card.style.transition="none";card.style.opacity=on?"":"0";void card.offsetWidth;card.style.transition=""}
function openToday(card,day){
  if(todayOpen)return;todayOpen=true;
  let ov=$("#todayOv");if(!ov){document.body.insertAdjacentHTML("beforeend",`<div class="td-ov" id="todayOv" role="dialog" aria-modal="true" aria-label="今日" hidden><div class="td-bg"></div><div class="td-scroll"></div></div>`);ov=$("#todayOv")}
  ov.getAnimations({subtree:true}).forEach(a=>a.cancel());
  ov.querySelector(".td-scroll").innerHTML=todayHTML(day);ov.querySelector(".td-scroll").scrollTop=0;ov.hidden=false;ov.classList.remove("off");Back.opened("today",i=>closeToday(i));ov._card=card;
  if(reduceMotion()||!card){ov.classList.add("on");return}
  tdCardShow(card,false);ov.classList.add("on");
  todayMorph(ov,card,false).then(()=>ov.getAnimations({subtree:true}).forEach(a=>a.cancel())).catch(()=>{});
}
function closeToday(instant){
  const ov=$("#todayOv");if(!ov||!todayOpen)return;todayOpen=false;Back.closed("today");Sfx.play("back");
  const card=ov._card&&ov._card.isConnected?ov._card:$("#calPage .nd-card.today"),done=()=>{ov.hidden=true;ov.classList.remove("on","off");ov.getAnimations({subtree:true}).forEach(a=>a.cancel());tdCardShow(card,true)};
  if(instant===true||reduceMotion()||!card){done();return}
  ov.getAnimations({subtree:true}).forEach(a=>a.cancel());ov.querySelector(".td-scroll").scrollTo({top:0});
  tdCardShow(card,false);   /* 收合期間卡片藏著（底板收到卡片的位置與圓角時換回卡片，看起來就是同一張；剩下的縮過頭、彈回由卡片接著播） */
  todayMorph(ov,card,true).then(tail=>{done();tdCardLand(card,tail)}).catch(done);
}
/* 網址帶 ?cal=pres（首頁下排的「預約會長」；舊網址 ?noti=pres 也算）：行事曆分頁一開始就在會長室模式（app.js 讓看板從行事曆分頁開始） */
try{const q=new URLSearchParams(location.search);if(q.get("cal")==="pres"||q.get("noti")==="pres")DCAL.mode="pres"}catch(_){}
/* 通知頁：只有清點 */
function renderNoti(){
  const el=$("#notiPage");if(!el||!notiOpen)return;
  morphTo(el,tallyHTML());   /* 原位更新（morph.js）：卡片堆沒變的節點留著 */
  tlBind();
}
/* 行事曆分頁：在畫面上才畫；這次進來第一次畫時把超過 5 分鐘或讀失敗的行事曆資料重讀（calEnter；換到別的分頁時 calLeave） */
let calIn=false;
function calEnter(){calIn=true;calStale();calLoad(DCAL)}
function calLeave(){calIn=false;DCAL.pop=false}
function renderCal(){
  const el=$("#calPage");if(!el||secShown()!=="cal")return;
  if(!calIn)calEnter();
  const sw=calSwapPrep(el);morphTo($("#calDays"),calDaysHTML());morphTo($("#calR"),calHTML(DCAL));calAfter(DCAL,el,sw);   /* 原位更新：月曆沒變的節點留著 */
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
  notiOpen=true;DCAL.pop=false;
  Back.layers.noti();$("#notiBtn").setAttribute("aria-pressed","true");
  hsBar();renderTabbar();renderNoti();
  secSwap(curSec,"noti",1);
}
/* 關掉：回到原分頁；to＝工具列按的那個分頁（nav.js 的 tabGo）。instant＝直接換（系統返回鍵已經播過動畫、開設定頁、權限變了） */
function closeNoti(instant,to){
  if(!notiOpen)return;if(!instant)Sfx.play("back");   /* 從工具列換分頁（to）時換頁音先響，這裡不會蓋過 */
  const fo=document.activeElement;if(!to&&fo&&$("#notiPage")?.contains(fo))$("#notiBtn")?.focus({preventScroll:true});   /* 鍵盤關掉（Esc）：焦點回到通知鈕 */
  if(todayOpen)closeToday(true);notiOpen=false;tlUndo=null;Back.closed("noti");$("#notiBtn").setAttribute("aria-pressed","false");
  if(to&&SECS.includes(to)){if(curSec==="cal"&&to!=="cal")calLeave();curSec=to}
  hsBar();renderTabbar();renderCal();secSwap("noti",curSec,-1,instant===true);
}
/* 明日卡片：行事曆選到那一天（換到那個月：要讀那個月的活動、會議，calLoad），捲到那一天的清單 */
function calOpenDay(d){
  const m=d.slice(0,7);if(m!==DCAL.month){DCAL.month=m;calLoad(DCAL)}calDay(DCAL,d);renderCal();
  const c=$("#calPage .cal-list");if(c)c.scrollIntoView({block:"nearest",behavior:reduceMotion()?"auto":"smooth"});
}
/* 今日／明日卡片的按壓回饋：按下微縮到 .97、放開略帶回彈地彈回（只動 transform） */
function ndPress(el,down){
  if(!el||reduceMotion())return;
  const cur=getComputedStyle(el).transform;el._pa&&el._pa.cancel();
  el._pa=el.animate([{transform:cur==="none"?"scale(1)":cur},{transform:down?"scale(.97)":"scale(1)"}],down?{duration:140,easing:MO.out,fill:"forwards"}:{duration:520,easing:"cubic-bezier(.3,1.6,.5,1)",fill:"forwards"});
  if(!down){const a=el._pa;a.finished.then(()=>{if(el._pa===a){a.cancel();el._pa=null}}).catch(()=>{})}
}
document.addEventListener("pointerdown",e=>{const c=e.target.closest&&e.target.closest(".nd-card");if(!c||e.button>0)return;ndPress(c,true);
  const up=()=>{ndPress(c,false);removeEventListener("pointerup",up);removeEventListener("pointercancel",up)};addEventListener("pointerup",up);addEventListener("pointercancel",up)});
document.addEventListener("click",e=>{
  const t=e.target;if(!t.closest)return;
  if(t.closest("#notiBtn")){notiOpen?closeNoti():openNoti();return}
  const card=t.closest("#calPage .nd-card");if(card){const d=card.dataset.nopen,here=()=>secShown()==="cal";if(card.classList.contains("today")){setTimeout(()=>{if(here())openToday(card)},reduceMotion()?0:140);return}setTimeout(()=>{if(here())calOpenDay(d)},reduceMotion()?0:200);return}   /* 等回彈跑一段再換內容，按壓動畫不會被重畫打斷 */
  if(!notiOpen||!t.closest("#notiPage"))return;
  const g=t.closest("[data-tlgo]");if(g){const c=$('#notiDeck .tl-card[data-i="0"]');if(c)tlFly(c,g.dataset.tlgo);return}
  if(t.closest("[data-tlundo]")){notiUndo();return}
});
/* Esc＝回到原分頁（今日層、月份選單開著時先關那一層，在它們自己的監聽） */
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&notiOpen&&!todayOpen&&!$("#dlg").open&&!setOpen&&!(typeof rptOpen!=="undefined"&&rptOpen)){e.preventDefault();closeNoti()}});


document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("[data-tdclose]"))closeToday()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&todayOpen){e.preventDefault();e.stopImmediatePropagation();closeToday()}},true);
