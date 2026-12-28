/* 核心｜即時回報↔議題連結、每週報告產生器（只算內容；畫面在 week.js：即時回報那一頁的右欄、手機的底部條） */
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
  if(ev.doneAt)put(x=>x.evId===ev.id&&!x.tmId,{},evName(ev),ev.doneAt.slice(0,10));   /* 完成時間讀回來帶時刻，處理紀錄只收日期 */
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
   每週報告從週五起就先出現下一週那份（views.js 的 doneWeeks）；週一到週四（補交）歸當週 */
const WEEK_DUE_DAY=5;
function repWeek(t=today()){const g=pd(t).getDay(),mon=wkStart(t);return g===0||g>=WEEK_DUE_DAY?addDays(mon,7):mon}
/* 每週報告的紅點（即時回報分頁鈕右上角，每週報告在那一頁）：每週五起亮，直到這一輪的週報產出為止（日期在那個週五以後：提前歸在下一週的、下週一到週四才補的都算）；
   沒產出就一直亮到產出，下個週五再開始新的一輪 */
const dueFri=t=>addDays(t,-((pd(t).getDay()-WEEK_DUE_DAY+7)%7));   /* 往前最近的週五（當天就是週五＝當天）：會議資料找哪一輪的週報也用這個（meeting.js 的 agCycle） */
function weekDue(t=today()){
  const fri=dueFri(t);
  return !state.weeks.some(w=>w.date&&w.date>=fri);
}
function weekDotSync(){
  const due=!projCur()&&weekDue()&&!readOnly()&&!(canEdit()&&weekLive().n);   /* 2026-12-19 起報告只自動產生：這一輪已經有內容就不亮，沒有可以按的事；整週都沒有內容才亮（提醒記下這週做的事）。專案頁沒有每週報告，不亮 */
  const t=document.querySelector("#tabbar [data-tab=live]");if(t){t.classList.toggle("due",due);t.setAttribute("aria-label",due?"即時回報（本週每週報告還沒產出）":"即時回報")}   /* 紅點對讀屏器的說法（03 F1 拿掉 title 後改用名稱，不是提示框） */
}
/* 網頁一直開著跨過午夜：日期變了整頁重畫一次（週四過完，下一週的報告就要冒出來；燈號、今日明日也跟著換）。每分鐘、回到這個分頁時看一次，日期沒變什麼都不做；
   正在編輯就等離開編輯那次重畫（wkDay 不更新，下一分鐘再看） */
let wkDay=today();
const weekTick=()=>{if(today()===wkDay||editing||document.hidden)return;wkDay=today();render()};
setInterval(weekTick,6e4);document.addEventListener("visibilitychange",weekTick);
/* 生成週報（2026-11-05 改；2026-11-21 改成議程式版面）：只列兩區、只寫標題，不寫說明與議題進度
   （一）報告事項：還沒完成、標了「報告」（ev.report）的即時回報標題（照畫面順序）；一筆都沒標就寫一行說明
   （二）完成事項：這一整週（今天往前 7 天）完成、或完成後在這七天內編輯過（touchedAt）的項目標題（議題結案、即時回報結案、完成一段都算；議題沒有編輯時間，只看結案日），由新到舊。
   2026-12-04（DievE）：還沒結案的卡片裡，這七天內勾起來的核取行、時間行也算，只有一項寫成「卡片標題：項目」一行；兩項以上標題一行、下面每項各一行「(1) 項目」（2026-12-06：原本用頓號接成一行，太長換行後頂到最左邊不整齊；純文字沒辦法懸掛縮排，改成分行）。卡片這週已經列在完成事項的不再重複。
   哪幾行是這七天勾的：base＝weekBase 從版本歷史讀來的 {卡片 ID: {at, checked: [七天前就勾著的行]}}；現在勾著、七天前沒勾著（行 ID 與文字都對不上）的就是。
   沒有 base（舊的 GitHub 模式、讀不到版本歷史）＝不列勾選項目，跟以前一樣 */
/* d＝那個部門的資料，報告事項照資料順序（自己部門就是即時回報畫面上的順序）。一定是整個部門的：在活動部的專案頁存檔，也不能只剩那個專案的卡片 */
function buildWeekly(base){return weeklyText(state,CFG.dept.agenda||CFG.dept.name,base)}
function weeklyText(d,title,base){
  const end=today(),start=addDays(end,-7);   /* 一整週：start 之後到今天（含），共 7 天 */
  const inP=d=>!!d&&d.slice(0,10)>start&&d.slice(0,10)<=end;   /* 完成時間可能帶時間（2026-11-21 07:54）：只比日期，否則最後一天的不算 */
  const issues=d.issues||[],events=d.events||[];
  const rep=events.filter(e=>!e.doneAt&&reportOn(e));
  /* 完成事項：每張卡只列一次、只寫標題（分段完成的紀錄 fromEv 與最後結案的那張算同一張，不帶「第 N 段」「結案」）。src＝這一行來自哪一筆（畫面上點了打開它；不影響文字）。
     ed＝這一行的字裡哪一段可以直接改、改的是什麼（week.js 的「在報告裡打字」）：[前面固定的, 可以改的, 後面固定的, 行 ID（""＝卡片的名稱）]，前三個接起來就是 t；結案的議題沒有 */
  const dm=new Map(),add=(k,d,ed,src,sub)=>{const o=dm.get(k);if(!o)dm.set(k,{k,d,t:ed.slice(0,3).join(""),ed:ed.length>3?ed:null,src,sub:sub||[]});else if(d>o.d)o.d=d};
  issues.filter(i=>inP(i.doneAt)).forEach(i=>add("i:"+i.id,i.doneAt,[i.title],i));
  events.filter(e=>e.doneAt&&(inP(e.doneAt)||inP((e.touchedAt||"").slice(0,10))&&e.touchedAt.slice(0,10)>e.doneAt)).forEach(e=>add("e:"+(e.fromEv||e.id),inP(e.doneAt)?e.doneAt:e.touchedAt.slice(0,10),["",e.name,"",""],e));
  events.filter(e=>!e.doneAt&&base&&base[e.id]&&!dm.has("e:"+e.id)).forEach(e=>{
    const o=base[e.id],ids=new Set(o.checked.map(x=>x.id)),txt=new Set(o.checked.map(x=>x.text.trim()));
    const got=(e.blocks||[]).filter(b=>b.check&&!ids.has(b.id)).map(b=>({id:b.id,t:String(b.text||"").trim()})).filter((b,i,a)=>b.t&&!txt.has(b.t)&&a.findIndex(x=>x.t===b.t)===i);   /* 同樣的字只列一次 */
    if(got.length)add("e:"+e.id,ymd(new Date(o.at)),got.length>1?["",e.name,"：",""]:[e.name+"：",got[0].t,"",got[0].id],e,got.length>1?got:[])});
  const done=[...dm.values()].sort((a,b)=>b.d.localeCompare(a.d));
  /* 議程式版面（秘書處行政會議議程的寫法，使用者 2026-11-21 給的標準）：部門標題一行（CFG.dept.agenda，例「三、學權部」；沒設就用部門名稱），
     下面縮排：（一）完成事項＝往前七天、（二）週例行政工作回報＝有「報告」標記的卡片標題（2026-12-07 起完成事項在前，DievE）（標題後面不加說明，項目直接分行）；編號清單、只列標題，沒有符號與段數。
     一行＝{ind 縮排、no 編號、t 文字、lv 層級（0 標題、1 小標、2 項目、3 項目裡勾起來的行）、key、src、ed}：text＝縮排＋編號＋文字接起來（貼到議程的純文字），rows 給畫面用（week.js：懸掛縮排、點一行打開那張卡片） */
  const L=[],put=(ind,no,t,lv,key,x)=>L.push({ind,no,t,lv,key,...x});
  put("","",title,0,"title");
  put("    ","","（一）完成事項",1,"h1");
  done.forEach((x,i)=>{put("        ",`${i+1}. `,x.t,2,"d:"+x.k,{src:x.src,ed:x.ed});x.sub.forEach((s,j)=>put("            ",`(${j+1}) `,s.t,3,"d:"+x.k+":"+s.id,{src:x.src,ed:["",s.t,"",s.id]}))});
  if(!done.length)put("        ","","本週沒有完成項目",2,"n1",{none:true});
  put("    ","","（二）週例行政工作回報",1,"h2");
  put("    ","","說 明：本週行政工作相關執行狀況如下：",1,"ex",{ex:true});
  rep.forEach((e,i)=>put("        ",`${i+1}. `,e.name,2,"r:e:"+e.id,{src:e,ed:["",e.name,"",""]}));
  if(!rep.length)put("        ","","本週沒有標記報告的項目",2,"n2",{none:true});
  return {start,end,text:L.map(x=>x.ind+x.no+x.t).join("\n"),n:rep.length+done.length,rows:L};
}
/* 每週報告自動更新（2026-12-06，DievE：做過的事直接出現在報告上，不必再按一次生成；2026-12-19 起沒有另外寫的報告，2026-12-28 起在報告裡打字＝改卡片，見 week.js）。不改資料結構、不改規則：
   - 這一輪那一週（repWeek）的報告由程式維護：一筆 weeks[]，id 以 wauto 開頭、auto:true（wkLive）。部門編輯者每次儲存任何修改時順手重排（weekAutoSync，由 save.js／store.js 的儲存入口呼叫）；
     有內容才建第一筆（整週沒有報告事項也沒有完成事項＝不建，秘書處那邊就是「還沒交」）。編輯者看到的畫面每次都重排（week.js 的 wkDocs），不用等存檔。
   - 以前手動改過的那一週（auto:false）照存的畫、不再自動改；「改回自動更新」＝變回 auto:true 重排。
   - 這一週已經有別的報告（以前按「生成」或「新增」存的）＝不自動建，免得一週兩份。過了這一輪的自動報告留著當紀錄，不再變動。
   勾選項目：七天前已經勾著的行要從版本歷史讀（storeCheckedBefore），一天讀一次記在 WKB，也存在這台裝置到當天結束（storeWeekKeep：再進同一個部門不重讀）；那時七天內沒有存過版本的卡片＝現在勾著的就是七天前的樣子（snap），之後才新增的卡片＝七天前沒有勾。
   讀不到（沒登入、沒權限、離線、舊的 GitHub 模式）＝只列完成的卡片，跟以前一樣。 */
const wkLive=w=>!!w&&w.auto===true&&String(w.id).startsWith("wauto");
const WKB={day:"",base:null,snap:{},busy:false,bad:0,miss:false};   /* bad：上次讀失敗的時間，隔一分鐘才再試；miss：讀到之前存過一次，報告還沒跟上 */
const wkCk=e=>(e.blocks||[]).filter(x=>x.check).map(x=>({id:x.id,text:String(x.text||"")}));   /* 這張卡現在勾著的行 */
function weekBase(){
  if(!fsMode()||!fsWriter())return;
  if(WKB.day!==today()&&!WKB.busy&&Date.now()-WKB.bad>6e4){
    WKB.busy=true;const day=today();
    storeWeekKeep(Date.now()-pd(day).getTime(),async()=>{
      const snap={};(storeFsBase?storeFsBase.state:state).events.forEach(e=>{snap[e.id]=wkCk(e)});   /* 讀之前先記（資料庫裡的樣子，不含正在打的）；讀到有版本的那幾張改用版本的 */
      const b=await storeCheckedBefore(pd(addDays(day,-6)).getTime());for(const k of Object.keys(b))if(b[k])delete snap[k];else delete b[k];
      return {base:b,snap}})
      .then(r=>{WKB.base=r.base;WKB.snap=r.snap;WKB.day=day}).catch(e=>{console.error(e);WKB.base=null;WKB.bad=Date.now()}).finally(()=>{WKB.busy=false;if(!WKB.base)return;renderWeek();if(WKB.miss&&!editing&&!dirty&&canEdit()&&!PageFx.leaving())fsPersist("",{quiet:true})});
  }
  if(!WKB.base)return;
  const b={...WKB.base},now=Date.now();
  state.events.forEach(e=>{if(e.doneAt||b[e.id])return;
    if(!WKB.snap[e.id]&&e.createdAt&&String(e.createdAt).slice(0,10)<WKB.day)WKB.snap[e.id]=wkCk(e);   /* 以前就有、今天才又出現的（從學期資料放回來）：現在勾著的不算這七天勾的 */
    b[e.id]={at:now,checked:WKB.snap[e.id]||[]}});
  return b;
}
const weekLive=()=>buildWeekly(weekBase());
function weekAutoSync(){
  if(!loggedIn()||typeof wkStart!=="function")return;
  const mon=repWeek(),rs=state.weeks.filter(x=>x.date&&wkStart(x.date)===mon),live=rs.filter(wkLive);
  if(rs.length>live.length)return;
  const r=weekLive();
  WKB.miss=!!live.length&&fsMode()&&!WKB.base;if(WKB.miss)return;   /* 七天前勾著哪些還沒讀到：先不改寫已經存著的那一份，不然這週勾起來的項目會不見；讀到就補存一次（weekBase） */
  if(!live.length){if(r.n)state.weeks.push({id:"wauto"+mon.replace(/-/g,""),date:mon,text:r.text,auto:true});return}
  live.forEach(w=>{w.text=r.text});
}

/* 過去某一週的「勾選項目」（2026-12-06，DievE：被勾起來的核取行、時間行也要跟完成的卡片放在一起；畫在報告下面，week.js 的 wkMore）：某一週（週一 w 到週日）裡勾起來的行，標明來自哪張卡。
   不另存勾選時間：從版本歷史比「週一 00:00 那時勾著的」與「下週一 00:00 那時勾著的」（這一週還沒過完＝現在勾著的）。某個時刻 T 勾著哪些行＝
   storeCheckedBefore(T) 有那張卡就用它（T 之後改過的卡，回傳 T 之前那一版勾著的行；T 之後才建的卡是空的），沒有就是 T 之後沒改過＝現在的樣子。
   同一個 T 讀過就記著（WKC，10 分鐘內不重讀；換週來回不多讀）；只有登入的部門編輯者讀得到（跟 weekBase 同一個條件），其他人回 null＝不列。
   那一週已經完成的卡片不重複列；分段完成留下的紀錄（fromEv）是那時的副本，不算 */
const WKC=new Map();
function wkCkAt(t){
  const k=String(t),c=WKC.get(k);if(c&&(c.busy||Date.now()-c.got<6e5))return c.data;
  WKC.set(k,{busy:true,data:c?c.data:null,got:0});
  const near=[...WKC].filter(([x,v])=>+x>t&&v.data&&!v.busy&&Date.now()-v.got<6e5).map(([x])=>+x).sort((a,b)=>a-b)[0],nd=near?WKC.get(String(near)):null;
  storeCheckedBefore(t,near).then(b=>{const m=nd?{...nd.data,...b}:b;WKC.set(k,{data:m,got:nd?nd.got:Date.now()})}).catch(e=>{console.error(e);WKC.set(k,{data:c?c.data:null,got:Date.now()})}).finally(()=>renderWeek());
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
