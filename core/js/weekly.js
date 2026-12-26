/* 核心｜即時回報↔議題連結、每週報告產生器（每週報告的畫面在完成紀錄的週頁最上方：views.js 的 repHTML） */
/* ---------- 即時回報：母議題連結、分段、狀態、時間標記 ---------- */
const parentOf=ev=>ev&&ev.issueId?state.issues.find(i=>i.id===ev.issueId):null;
/* 顯示用名稱：分段完成的紀錄標「第 N 段」，分過段的卡片結案時標「第 N 段・結案」 */
const evName=ev=>ev.fromEv?`${ev.name}（第 ${ev.round} 段）`:ev.doneAt&&ev.round>1?`${ev.name}（第 ${ev.round} 段・結案）`:ev.name;
/* 母議題同步：完成時寫一筆處理紀錄；勾了「寫進母議題」的時間標記也各寫一筆 */
function syncLink(ev){
  const keepTm=new Set((ev.times||[]).filter(t=>t.toIssue&&t.start).map(t=>t.id));
  state.issues.forEach(i=>{i.markers=i.markers.filter(m=>m.evId!==ev.id||(i.id===ev.issueId&&(m.tmId?keepTm.has(m.tmId):!!ev.doneAt)))});
  const it=parentOf(ev);if(!it)return;
  const put=(find,make,text,date)=>{let m=it.markers.find(find);if(!m){m={id:uid("m"),evId:ev.id,at:schedPct(it,date)??50,stage:it.tags[it.cur]||"",pos:"up",...make};it.markers.push(m)}m.text=text;m.date=date};
  if(ev.doneAt)put(x=>x.evId===ev.id&&!x.tmId,{},evName(ev),ev.doneAt);
  (ev.times||[]).filter(t=>keepTm.has(t.id)).forEach(t=>put(x=>x.evId===ev.id&&x.tmId===t.id,{tmId:t.id,pos:"down"},`${ev.name.replace(/[：:\s]+$/,"")}：${t.label}`,t.start.slice(0,10)));
}
/* 刪除即時回報時：母議題裡由它寫入的處理紀錄保留下來，只拿掉連結 */
function unlinkEv(ev){state.issues.forEach(i=>i.markers.forEach(m=>{if(m.evId===ev.id){delete m.evId;delete m.tmId}}))}
/* 母議題處理紀錄的「還沒完成」（ui-11）：由時間行寫進來的那一筆（m.evId＋m.tmId），在來源卡片裡那一行（blocks 裡 timeId＝m.tmId）還沒勾時半透明。
   每次畫的時候從卡片即時算，不另存；找不到來源（卡片或那一行被刪、沒有核取框的舊時間標記、整張完成寫的那一筆）＝照舊不透明 */
function mkPending(m){
  if(!m.evId||!m.tmId)return false;
  const ev=state.events.find(e=>e.id===m.evId),b=ev&&(ev.blocks||[]).find(x=>x.timeId===m.tmId);
  return !!b&&b.check===false;
}
/* 記一次更新（狀態顏色用）：touched 只留最近幾天的日期，touchedAt 是最後更新的時刻 */
function evTouch(ev){
  const t=nowStr().replace(" ","T"),d=t.slice(0,10);
  ev.touchedAt=t;ev.touched=[...(ev.touched||[]).filter(x=>x!==d),d].slice(-8);
}
/* 狀態：以每週回報期限（CFG.week.cutoff，預設週二）為界
   ok 綠＝期限前有更新、這週沒完成一段；go 黃＝這週完成過一段，或期限過後才補更新；stall 紅＝期限前後都沒更新 */
const EV_ST={ok:"按時更新",go:"持續進行",stall:"沒有進度"};
function evStatus(ev){
  const ref=today(),back=(pd(ref).getDay()-(+CFG.week.cutoff||0)+7)%7;
  const due=addDays(ref,-back),prev=addDays(due,-7);
  const ds=(ev.touched&&ev.touched.length?ev.touched:[ev.createdAt||""]).map(d=>d.slice(0,10));
  if(ev.roundAt&&ev.roundAt.slice(0,10)>prev)return "go";
  if((ev.createdAt||"")>due)return "ok";          /* 期限過後才新增：還沒錯過任何期限 */
  if(ds.some(d=>d>prev&&d<=due))return "ok";
  if(ds.some(d=>d>due))return "go";
  return "stall";
}
/* 時間標記的顯示文字：日期、時刻、期間長度 */
function evTimeText(t){
  const yr=today().slice(0,4);
  const part=s=>{const d=s.slice(0,10),h=s.slice(11,16);return (d.slice(0,4)===yr?fmt(d).slice(5):fmt(d))+(h?" "+h:"")};
  if(!t.end)return {when:part(t.start),span:""};
  const sameDay=t.start.slice(0,10)===t.end.slice(0,10);
  const when=sameDay&&t.end.length>10?`${part(t.start)}–${t.end.slice(11,16)}`:`${part(t.start)} – ${part(t.end)}`;
  let span="";
  if(t.start.length>10&&t.end.length>10){
    const m=Math.round((new Date(t.end)-new Date(t.start))/6e4),d=Math.floor(m/1440),h=Math.floor(m%1440/60),mm=m%60;
    span=[d?d+" 天":"",h?h+" 小時":"",mm?mm+" 分":""].filter(Boolean).join(" ")||"0 分";
  }else span=Math.round((pd(t.end.slice(0,10))-pd(t.start.slice(0,10)))/864e5)+1+" 天";
  return {when,span};
}
const evTimesSorted=ev=>[...(ev.times||[])].sort((a,b)=>a.start.localeCompare(b.start));
/* ---------- weekly report generator ---------- */
/* 這一刻生成的報告歸在哪一週（回傳那週的週一）：這一週做的事是下一週開會用的（2026-12-06，DievE），所以週五到週日生成的歸下一週，
   完成紀錄也從週五起先列出下一週那張卡（views.js 的 doneWeeks），「生成」就放在那張卡裡；週一到週四（補交）歸當週 */
const WEEK_DUE_DAY=5;
/* 2026-12-14（DievE）起：這一刻的進度歸哪一份報告＝收錄範圍（util.js 的 rpKey：週一 10:00 到下週一 10:00）結束的那個週一。
   例：12/14（一）10:00 之後到 12/21（一）10:00 之前做的事，進 12/21 那週開會用的報告 */
const repWeek=()=>rpKey();
/* 存起來的一份報告屬於哪一輪（回傳那個週一）：系統版本與 2026-12-14 以後存的都記在那個週一本身；以前手動新增的日期是隨便一天，照以前的算法（週五到週日歸下週一、週一到週四歸當週一），
   兩種用同一個式子就對：週一本身會算回自己 */
const wkKey=x=>{const d=String(x&&x.date||x||"").slice(0,10);return d?addDays(addDays(d,-((pd(d).getDay()-WEEK_DUE_DAY+7)%7)),3):""};
/* 每週報告的紅點（完成紀錄分頁鈕右上角，週頁裡有每週報告卡）：每週五起亮，直到這一輪的週報產出為止（日期在那個週五以後：提前歸在下一週的、下週一到週四才補的都算）；
   沒產出就一直亮到產出，下個週五再開始新的一輪 */
function weekDue(t=today()){
  const fri=addDays(t,-((pd(t).getDay()-WEEK_DUE_DAY+7)%7));
  return !state.weeks.some(w=>w.date&&w.date>=fri);
}
function weekDotSync(){
  const due=!projCur()&&weekDue()&&!readOnly()&&!(canEdit()&&weekLive().n);   /* 2026-12-19 起報告只自動產生：這一輪已經有內容（完成紀錄那張卡已經排好）就不亮，沒有可以按的事；整週都沒有內容才亮（提醒記下這週做的事）。專案頁沒有每週報告，不亮 */
  const t=document.querySelector("#tabbar [data-tab=done]");if(t){t.classList.toggle("due",due);t.setAttribute("aria-label",due?"完成紀錄（本週每週報告還沒產出）":"完成紀錄")}   /* 紅點對讀屏器的說法（03 F1 拿掉 title 後改用名稱，不是提示框） */
}
/* 網頁一直開著跨過週五也要冒出來：每 10 分鐘、回到這個分頁時再檢查一次 */
setInterval(weekDotSync,6e5);document.addEventListener("visibilitychange",()=>{if(!document.hidden)weekDotSync()});
/* 生成週報（2026-11-05 改；2026-11-21 改成議程式版面）：只列兩區、只寫標題，不寫說明與議題進度
   （一）報告事項：還沒完成、標了「報告」（ev.report）的即時回報標題（照畫面順序）；一筆都沒標就寫一行說明
   （二）完成事項：完成紀錄裡這一整週（今天往前 7 天）完成、或完成後在這七天內編輯過（touchedAt）的項目標題（議題結案、即時回報結案、完成一段都算；議題沒有編輯時間，只看結案日），由新到舊。
   2026-12-04（DievE）：還沒結案的卡片裡，這七天內勾起來的核取行、時間行也算，只有一項寫成「卡片標題：項目」一行；兩項以上標題一行、下面每項各一行「(1) 項目」（2026-12-06：原本用頓號接成一行，太長換行後頂到最左邊不整齊；純文字沒辦法懸掛縮排，改成分行）。卡片這週已經列在完成事項的不再重複。
   哪幾行是這七天勾的：base＝weeklyBuild 從版本歷史讀來的 {卡片 ID: {at, checked: [七天前就勾著的行]}}；現在勾著、七天前沒勾著（行 ID 與文字都對不上）的就是。
   沒有 base（舊的 GitHub 模式、讀不到版本歷史）＝不列勾選項目，跟以前一樣。
   2026-12-13（DievE：每週回報要讓每個人都看得懂）：畫面上不再顯示公文格式，改成兩個清單「這週做完的事」「要在會議上說的事」（views.js 的 repHTML）；
   公文格式只用在「複製文字」與秘書處的會議資料。兩個清單與公文格式出自同一份資料（weeklyParts）。「這週做完的事」每項有一個 key（"i:議題ID"／"e:卡片ID"），
   部門關掉的記在這一輪系統版本的 skip（weeks[].skip），公文格式跟著拿掉
   2026-12-14（DievE：卡片跟每週報告的連動不夠深，大家跑去手打；也不知道每週收哪天到哪天）：範圍改成收錄範圍（週一 10:00 到下週一 10:00，util.js 的 rpWin），
   不再是今天往前 7 天；（二）不用再一張張按「報告」：這一輪有更新、還沒完成的卡片自動放進去（wkProg），按「報告」只是把沒更新的也放進來；不能再手打整份 */
/* 自己部門：照即時回報畫面的順序列報告事項。其他部門（秘書處會議資料用，2026-12-07）呼叫 weeklyText(那個部門的資料, 標題)：同一個格式，報告事項照資料順序 */
function buildWeekly(base){const s=wkSys(),k=repWeek(),sk=s?s.skip:null;return weeklyText(state,CFG.dept.agenda||CFG.dept.name,base,wkProg(state,k,{skip:sk,order:liveOrder()}).filter(x=>x.on).map(x=>x.e),sk,k)}
/* 這一輪做完的事：[{k, id（打開哪一張：完成紀錄的 ID 或還沒完成的卡片 ID）, kind（done／live／issue）, d（日期）, t（標題）, sub（這一輪勾起來的行，沒有＝[]）}]，由新到舊。
   範圍＝收錄範圍（rpWin(k)：上週一 10:00 到這個週一 10:00；2026-12-14 以前是今天往前 7 天） */
function weeklyParts(d,base,k=repWeek()){
  const W=rpWin(k),inP=t=>rpIn(t,k);
  const issues=d.issues||[],events=d.events||[];
  /* 完成事項：每張卡只列一次、只寫標題（分段完成的紀錄 fromEv 與最後結案的那張算同一張，不帶「第 N 段」「結案」） */
  const dm=new Map(),add=(key,o)=>{const x=dm.get(key);if(!x)dm.set(key,{k:key,sub:[],...o});else if(o.d>x.d)Object.assign(x,{d:o.d,id:o.id,kind:o.kind})};
  issues.filter(i=>inP(i.doneAt)).forEach(i=>add("i:"+i.id,{id:i.id,kind:"issue",d:i.doneAt,t:i.title}));
  events.filter(e=>e.doneAt&&(inP(e.doneAt)||inP(e.touchedAt)&&String(e.touchedAt).slice(0,10)>String(e.doneAt).slice(0,10))).forEach(e=>add("e:"+(e.fromEv||e.id),{id:e.id,kind:"done",d:inP(e.doneAt)?e.doneAt:String(e.touchedAt).replace("T"," "),t:e.name}));
  events.filter(e=>!e.doneAt&&base&&base[e.id]&&!dm.has("e:"+e.id)).forEach(e=>{
    const o=base[e.id],ids=new Set(o.checked.map(x=>x.id)),txt=new Set(o.checked.map(x=>x.text.trim()));
    const got=[...new Set((e.blocks||[]).filter(b=>b.check&&!ids.has(b.id)).map(b=>String(b.text||"").trim()).filter(t=>t&&!txt.has(t)))];
    if(got.length)add("e:"+e.id,{id:e.id,kind:"live",d:String(e.touchedAt||"").replace("T"," ")||ymd(new Date(o.at)),t:e.name,sub:got})});
  return {start:W.from,end:W.to,done:[...dm.values()].sort((a,b)=>String(b.d).localeCompare(String(a.d)))};
}
/* 這一輪還在推動的事（2026-12-14，DievE：日常即時回報記好，就自動進每週報告，不用手打）：還沒完成的卡片，這一輪裡有更新（touchedAt、touched 的日期）或新增的自動算；
   沒更新但按了「報告」（ev.report，reportOn）的也算；部門在報告上關掉的記在系統版本那一筆的 skip（"p:卡片ID"）。
   回傳每張候選卡 {e, k, auto（這一輪有更新）, pin（按了報告）, on（放進報告）}；order＝照哪個順序（自己部門給 liveOrder()，別的部門照資料順序） */
const wkTouched=(e,k)=>{const W=rpWin(k),a=W.from.slice(0,10),b=k;return rpIn(e.touchedAt,k)||rpIn(e.createdAt,k)||(e.touched||[]).some(x=>{x=String(x).slice(0,10);return x>a&&x<b})};
const wkSkipOf=(d,k)=>{const s=(d.weeks||[]).find(x=>String(x.id).startsWith("wauto")&&wkKey(x)===k);return s&&Array.isArray(s.skip)?s.skip:[]};
function wkProg(d,k=repWeek(),o={}){
  const sk=new Set(Array.isArray(o.skip)?o.skip:wkSkipOf(d,k)),evs=o.order||(d.events||[]).filter(e=>!e.doneAt&&!e.fromEv);
  return evs.map(e=>{const auto=wkTouched(e,k),pin=!!e.report&&(!e.reportAt||e.reportAt>=rpWin(k).from),key="p:"+e.id;return {e,k:key,auto,pin,on:(auto||pin)&&!sk.has(key)}});
}
/* 一項做完的事在公文格式裡的寫法：只有標題；勾了一行＝「卡片標題：項目」；兩行以上＝標題一行、下面每項各一行「(1) 項目」 */
const wkDoneLine=x=>!x.sub.length?x.t:x.sub.length>1?[x.t+"：",...x.sub.map((y,i)=>`            (${i+1}) ${y}`)].join("\n"):x.t+"："+x.sub[0];
function weeklyText(d,title,base,rep,skip,k=repWeek()){
  const P=weeklyParts(d,base,k),sk=new Set(Array.isArray(skip)?skip:wkSkipOf(d,k)),done=P.done.filter(x=>!sk.has(x.k));
  rep=rep||wkProg(d,k,{skip:[...sk]}).filter(x=>x.on).map(x=>x.e);
  /* 議程式版面（秘書處行政會議議程的寫法，使用者 2026-11-21 給的標準）：部門標題一行（CFG.dept.agenda，例「三、學權部」；沒設就用部門名稱），
     下面縮排：（一）完成事項＝完成紀錄往前七天、（二）週例行政工作回報＝有「報告」標記的卡片標題（2026-12-07 起完成事項在前）（標題後面不加說明，項目直接分行）；編號清單、只列標題，沒有符號與段數 */
  const list=(items,none)=>items.length?items.map((x,i)=>`        ${i+1}. ${x}`):[`        ${none}`];
  /* 順序（2026-12-07，DievE：先完成事項，才是工作回報事項）：（一）完成事項、（二）週例行政工作回報＋說明 */
  const L=[title,"    （一）完成事項",...list(done.map(wkDoneLine),"本週沒有完成項目"),"    （二）週例行政工作回報","    說 明：本週行政工作相關執行狀況如下：",...list(rep.map(e=>e.name),"本週沒有標記報告的項目")];
  return {start:P.start,end:P.end,text:L.join("\n"),n:rep.length+done.length,all:P.done,done,rep};
}
/* 公文格式 → 兩個清單（畫面顯示存起來的週報用：過去的週、自己改的版本、沒有編輯權限的人）。認得「完成事項」與「週例行政工作回報」（舊的寫法「報告事項」）兩段，
   段裡「1. 項目」是一項、「(1) 項目」接在上一項下面；「說 明：」與「本週沒有…」那幾行略過。兩段都找不到（自己寫的別種格式）＝null，畫面照原文顯示 */
function wkParse(text){
  const H=/^[ 　]*[（(][一二三四五六七八九十]+[）)]\s*(.*)$/,N=/^[ 　]*\d+[.．、]\s*(.+)$/,S=/^[ 　]*[（(]\d+[）)]\s*(.+)$/;
  const out={done:[],rep:[]};let cur=null,hit=0;
  String(text||"").split("\n").forEach(l=>{
    const h=l.match(H);if(h){cur=/完成事項/.test(h[1])?out.done:/週例行政工作回報|報告事項/.test(h[1])?out.rep:null;if(cur)hit++;return}
    if(!cur)return;
    const s=l.match(S);if(s&&cur.length){cur[cur.length-1].sub.push(s[1].trim());return}
    const n=l.match(N);if(n){const t=n[1].trim().replace(/[：:]$/,""),c=n[1].trim().match(/^(.+?)[：:](.+)$/);cur.push(c&&cur===out.done?{t:c[1],sub:[c[2].trim()]}:{t,sub:[]})}
  });
  return hit?out:null;
}
/* 每週報告自動整理（2026-12-06，DievE：做過的事直接出現在報告上，不必再按一次生成；自己可以上去手動調整或新增文字）：
   - 這一輪那一週（repWeek）的「系統整理好的版本」是一筆 weeks[]，id 以 wauto 開頭（wkSys）。auto:true＝交給秘書處的是系統版本（wkLive），部門編輯者每次儲存任何修改時順手重排
     （weekAutoSync，由 save.js／store.js 的儲存入口呼叫）；有內容才建第一筆（整週沒有報告事項也沒有完成事項＝不建，秘書處那邊就是「還沒交」）。
     編輯者看到的畫面每次都重排（views.js 的 repHTML），不用等存檔。
   - 自己改（2026-12-13 起畫面叫「自己改一份」；2026-12-14 拿掉入口，以前存的照樣有效、可以換回）：存檔＝那一筆變成 auto:false、text 是自己寫的，交給秘書處的就是這份，系統版本照樣在上面即時整理；「換回系統版本」＝變回 auto:true 重排。
   - 這一週已經有別的報告（以前按「生成」或「新增」存的）＝不自動建，交給秘書處的是那一份（wkSent：自己寫的優先）。過了這一輪的報告留著當紀錄，不再變動。
   - skip：系統版本裡部門關掉的「這週做完的事」（wkToggleDone），存在同一筆；沒有那一筆時關一項會先建起來。
   勾選項目：七天前已經勾著的行要從版本歷史讀（storeCheckedBefore），一天讀一次記在 WKB；那時七天內沒有存過版本的卡片＝現在勾著的就是七天前的樣子（snap），之後才新增的卡片＝七天前沒有勾。
   讀不到（沒登入、沒權限、離線、舊的 GitHub 模式）＝只列完成的卡片，跟以前一樣。 */
const wkLive=w=>!!w&&w.auto===true&&String(w.id).startsWith("wauto");
const wkRound=(mon=repWeek())=>state.weeks.filter(x=>x.date&&wkKey(x)===mon);
const wkSys=(mon=repWeek())=>typeof wkStart==="function"?wkRound(mon).find(x=>String(x.id).startsWith("wauto"))||null:null;
/* 一輪裡交給秘書處的那一份：自己寫的（不是系統自動的）優先，再來日期新的；會議資料（meeting.js 的 agWeekOf）與部門畫面用同一個挑法 */
const wkSent=list=>[...list].filter(w=>w.text&&String(w.text).trim()).sort((a,b)=>(wkLive(a)-wkLive(b))||b.date.localeCompare(a.date))[0]||null;
const WKB={day:"",base:null,snap:{},busy:false};
function weekBase(){
  if(!fsMode()||!fsWriter())return;
  const day=repWeek()+"/"+today();   /* 一輪換了、或過了一天就重讀 */
  if(WKB.day!==day&&!WKB.busy){
    WKB.busy=true;
    storeCheckedBefore(new Date(rpWin().from.replace(" ","T")+":00+08:00").getTime()).then(b=>{   /* 這一輪開始那一刻（週一 10:00）勾著哪些行 */
      WKB.snap={};state.events.forEach(e=>{if(!e.doneAt&&!b[e.id])WKB.snap[e.id]=(e.blocks||[]).filter(x=>x.check).map(x=>({id:x.id,text:String(x.text||"")}))});
      WKB.base=b}).catch(e=>{console.error(e);WKB.base=null}).finally(()=>{WKB.day=day;WKB.busy=false;if(WKB.base&&typeof renderDone==="function")renderDone()});
  }
  if(!WKB.base)return;
  const b={...WKB.base},now=Date.now();
  state.events.forEach(e=>{if(!e.doneAt&&!b[e.id])b[e.id]={at:now,checked:WKB.snap[e.id]||[]}});
  return b;
}
const weekLive=()=>buildWeekly(weekBase());
function weekAutoSync(){
  if(!loggedIn()||typeof wkStart!=="function")return;
  const mon=repWeek(),rs=wkRound(mon),sys=wkSys(mon);
  if(sys){if(wkLive(sys))sys.text=weekLive().text;return}
  if(rs.length)return;
  const r=weekLive();
  if(r.n)state.weeks.push({id:uid("wauto"),date:mon,text:r.text,auto:true});
}
/* 系統版本裡「這週做完的事」的開關：關＝加進 skip、開＝拿掉；這一輪還沒有系統版本那一筆就先建（auto:true；這一週有別的報告時也建，交給秘書處的照舊是那一份） */
function wkToggleDone(k){
  const mon=repWeek();let s=wkSys(mon);
  if(!s){s={id:uid("wauto"),date:mon,text:"",auto:true};state.weeks.push(s)}
  const a=new Set(s.skip||[]);a.has(k)?a.delete(k):a.add(k);
  if(a.size)s.skip=[...a];else delete s.skip;
  if(wkLive(s))s.text=weekLive().text;
}
/* 報告上「這週還在推動的事」每張卡的開關（2026-12-14）：這一輪有更新的卡＝關掉記進 skip（"p:卡片ID"）、打開拿掉；沒更新的卡＝打開就是按「報告」（ev.report），關掉取消 */
function wkToggleProg(id){
  const ev=state.events.find(e=>e.id===id&&!e.doneAt);if(!ev)return;
  const x=wkProg(state,repWeek(),{order:[ev]})[0];
  if(x.on){if(x.auto)wkToggleDone(x.k);if(x.pin){ev.report=false;delete ev.reportAt}}
  else if(x.auto){const s=wkSys();if(s&&(s.skip||[]).includes(x.k))wkToggleDone(x.k)}
  else{ev.report=true;ev.reportAt=nowTaipei()}
  const s=wkSys();if(s&&wkLive(s))s.text=weekLive().text;
}
/* 週報文字的摘要（秘書處按「已閱」時記下看到的是哪一份；部門畫面拿來比對「已閱之後又改過」）：拿掉空白後算 32 位元雜湊，轉成小寫英數（規則 weekReviews 的 sig） */
function wkSig(t){let h=5381;const s=String(t||"").replace(/\s+/g,"");if(!s)return "";for(let i=0;i<s.length;i++)h=(h*33+s.charCodeAt(i))>>>0;return h.toString(36)}
/* 秘書處批閱（2026-12-13，DievE：每週報告上方要顯示秘書處批閱狀態）：weekReviews/{部門}_{週一}（store-firestore.js 的 reviewOf）。
   只有 firestore 模式、登入的部門編輯者讀（看狀態的是自己部門的人）；讀過記 2 分鐘（WKR），讀到了重畫完成紀錄與即時回報最上面那張卡。undefined＝還沒讀到或讀不到 */
const WKR=new Map();
function wkRev(dept,week){
  if(!fsMode()||!loggedIn()||typeof storeReviewOf!=="function")return undefined;
  const k=dept+"_"+week,c=WKR.get(k);
  if(c&&(c.busy||Date.now()-c.at<12e4))return c.v;
  WKR.set(k,{v:c?c.v:undefined,busy:true,at:0});
  storeReviewOf(dept,week).then(v=>{WKR.set(k,{v,at:Date.now()})},e=>{if(!/permission/.test(e&&e.code||""))console.error(e);WKR.set(k,{v:c?c.v:undefined,at:Date.now()})})
    .finally(()=>{const n=WKR.get(k);if(c&&JSON.stringify(n.v)===JSON.stringify(c.v))return;if(typeof renderDone==="function")renderDone();if(typeof renderEvents==="function"&&!editing)renderEvents()});
  return c?c.v:undefined;
}
/* 某一週（週一 w）的批閱狀態：{k, t（膠囊上的字）, sub（小字）}。
   seen＝秘書處已閱（之後又改過＝小字說一聲）；wait＝有報告、秘書處還沒看；none＝還沒有報告（這一輪＝還沒送出，過去的週＝沒有交）。
   沒有登入或不是 firestore 模式＝不顯示批閱，只分有沒有報告 */
function wkStatus(w){
  const sent=wkSent(wkRound(w)),r=wkRev(CFG.deptId,w),cur=w>=repWeek();
  if(r&&r.seen){const at=r.at?fmt(ymd(new Date(r.at))).slice(5):"";return {k:"seen",t:"秘書處已閱",sub:[at,r.name].filter(Boolean).join(" ")+(sent&&r.sig&&wkSig(sent.text)!==r.sig?"，之後又有更新":"")}}
  if(sent)return {k:"wait",t:fsMode()&&loggedIn()?"秘書處還沒看":"已送出",sub:""};
  return {k:"none",t:cur?"還沒送出":"沒有送出",sub:""};
}
const wkStatusHTML=st=>`<span class="wr-st" data-st="${st.k}">${esc(st.t)}</span>${st.sub?`<span class="wr-sts">${esc(st.sub)}</span>`:""}`;
/* 即時回報最上面那張卡（2026-12-13，DievE 同意：每週報告要好找）：一句話說這週的報告好了沒、秘書處開會時會自動拿到；點了到完成紀錄那一週的報告。
   只給能編輯的人（看報告、改報告的是部門自己）；專案頁沒有（專案頁的每週報告是活動部整個部門的） */
function wrLiveHTML(){
  if(!canEdit()||projCur()||typeof wkStart!=="function")return "";
  const mon=repWeek(),r=weekLive(),sent=wkSent(wkRound(mon)),own=sent&&!wkLive(sent),st=wkStatus(mon);
  const until=rpTxt(rpWin(mon).to),say=st.k==="seen"?"秘書處已經看過這週的報告":own?"你們之前手打的版本會交給秘書處，開會時自動拿到":r.n?`整理好了：${r.done.length} 件完成、${r.rep.length} 件還在推動。收到 ${until}，秘書處開會時自動拿到`:`這週的報告還是空的，卡片一有進度就會自動放進來。收到 ${until}`;
  return `<button type="button" class="wr-live" data-wrgo aria-label="這週的每週報告：${esc(st.t)}。${esc(say)}"><span class="wr-lt"><b>這週的每週報告</b>${wkStatusHTML(st)}</span><span class="wr-ls">${esc(say)}</span><span class="wr-go" aria-hidden="true">${ico("next","sm")}</span></button>`;
}

/* 完成紀錄電腦版右欄的「勾選項目」（2026-12-06，DievE：被勾起來的核取行、時間行也要跟完成的卡片放在一起）：某一週（週一 w 到週日）裡勾起來的行，標明來自哪張卡。
   不另存勾選時間：從版本歷史比「週一 00:00 那時勾著的」與「下週一 00:00 那時勾著的」（這一週還沒過完＝現在勾著的）。某個時刻 T 勾著哪些行＝
   storeCheckedBefore(T) 有那張卡就用它（T 之後改過的卡，回傳 T 之前那一版勾著的行；T 之後才建的卡是空的），沒有就是 T 之後沒改過＝現在的樣子。
   同一個 T 讀過就記著（WKC，10 分鐘內不重讀；換週來回不多讀）；只有登入的部門編輯者讀得到（跟 weekBase 同一個條件），其他人回 null＝不列。
   這週已經列在完成紀錄的卡片（那一週完成）不重複列；分段完成留下的紀錄（fromEv）是那時的副本，不算 */
const WKC=new Map();
function wkCkAt(t){
  const k=String(t),c=WKC.get(k);if(c&&(c.busy||Date.now()-c.got<6e5))return c.data;
  WKC.set(k,{busy:true,data:c?c.data:null,got:0});
  storeCheckedBefore(t).then(b=>{WKC.set(k,{data:b,got:Date.now()})}).catch(e=>{console.error(e);WKC.set(k,{data:c?c.data:null,got:Date.now()})}).finally(()=>{if(typeof renderDone==="function")renderDone()});
  return c?c.data:null;
}
function wkChecks(w){
  if(!fsMode()||!fsWriter())return null;
  const S=pd(w).getTime(),E=pd(addDays(w,7)).getTime(),now=Date.now();if(S>now)return [];
  const bs=wkCkAt(S),be=E>now?{}:wkCkAt(E);if(!bs||!be)return null;
  const out=[];
  state.events.filter(e=>!e.fromEv&&inProj(e)&&!(e.doneAt&&wkStart(e.doneAt)===w)).forEach(e=>{
    const was=bs[e.id]?bs[e.id].checked:(e.blocks||[]).filter(b=>b.check).map(b=>({id:b.id,text:String(b.text||"")}));
    const ids=new Set(was.map(x=>x.id)),txt=new Set(was.map(x=>x.text.trim()));
    const cur=new Map((e.blocks||[]).map(b=>[b.id,b])),tm=new Map((e.times||[]).map(t=>[t.id,t]));
    const at=be[e.id]?be[e.id].checked:(e.blocks||[]).filter(b=>b.check).map(b=>({id:b.id,text:String(b.text||"")}));
    at.filter(x=>x.text.trim()&&!ids.has(x.id)&&!txt.has(x.text.trim())).forEach(x=>{const b=cur.get(x.id),t=b&&b.timeId&&tm.get(b.timeId);out.push({ev:e,text:x.text.trim(),time:t?evTimeText(t).when:""})});
  });
  return out;
}
