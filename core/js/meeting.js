/* 核心｜秘書處的會議資料（設定檔 meeting:true）與會長室「秘書處會議編輯」的授權開關（設定檔 grant:true）
   - 會議資料要用到每個部門的週報、要報告的卡片與活動部的專案：mtLoadAll 把各部門讀進 MT.depts（只讀；按「刷新」才強制重讀）。
     畫各部門的東西時用 withState 把全域 state 暫時換成那個部門的資料，views.js／util.js 的函式不用另寫一份。
   - 「會議要報告」標記（ev.report）由各部門自己標，每週三 00:00 失效（util.js 的 reportOn）；這裡不改部門的卡片。
   - 秘書處頁「會議報告事項」「各部門週報」兩塊與會議紀錄匯出 2026-12-06 從畫面拿掉（DievE），程式 2026-12-27 一起拿掉。
     會長室的開關、store-write.js 的 saveMeeting／saveMinutes 與資料庫規則還在；要不要一起拿掉由使用者決定。 */
const MT={depts:new Map(),loading:false,at:0,own:null,lag:false,tries:0};   /* dept id → {data,err,lag}；lag＝沒有連上：data 是這台裝置上剩的，或還沒讀到（整批只要有一個就 MT.lag，見 mtBack）；own＝秘書處自己不管學期的全部資料（只有看上學期的會議資料時才讀，見 agOld） */
function withState(s,fn){const keep=state;state=s;try{return fn()}finally{state=keep}}
async function mtLoadAll(force,old=!!force&&agOld(),on){   /* 五分鐘內不重讀；上次沒有連上的不算，再進來就重讀。old＝不管學期全部讀（看上學期的會議資料時按「刷新」、補讀沒讀到的部門，見 agOld） */
  if(!CFG.meeting||MT.loading||(!force&&!MT.lag&&Date.now()-MT.at<3e5&&MT.depts.size))return;
  MT.loading=true;renderMeet();
  if(MT.lag&&!on)try{const fs=await storeFsGet();if(fs.wake)await fs.wake(CFG.firebase)}catch(_){}   /* 上次沒有連上：馬上重連，不然拿到的還是舊的。on＝剛確定連上了（mtBack），再重連會打斷部門頁正在讀的 */
  const cc=cloudCfg(),tok=ghToken();
  await Promise.all((window.BOARD_DEPTS||[]).filter(d=>d.id!==CFG.deptId).map(async d=>{
    let data=null,err="",lag=false;const had=MT.depts.get(d.id);
    if(deptSourceOf(d.id)==="firestore"){try{const r=await storeDeptFull(d.id,force,old);data=r.data;lag=!!r.stale}catch(e){fsReadErr("讀部門 "+d.id,e);err=STORE_XERR(e);lag=!(e&&e.code==="permission-denied")}}   /* 02D D-b：已切到新資料庫的部門讀 Firestore。force（按「刷新」）＝不用這台裝置的快取、一定重讀（2026-12-15：部門剛更新，秘書處按刷新還是舊的） */
    else try{
      if(cc.owner&&cc.repo&&tok){const r=await fetch(apiURL({...cc,path:d.path})+`?ref=${encodeURIComponent(cc.branch)}&t=${Date.now()}`,{headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+tok},cache:"no-store"});
        if(r.ok)data=JSON.parse(b64dec((await r.json()).content));else if(r.status===404)err="還沒有資料"}
      if(!data&&!err&&location.protocol!=="file:"){const r=await fetch(d.path,{cache:"no-cache"});if(r.ok)data=await r.json();else err="還沒有資料"}
    }catch(_){err="讀不到資料"}
    if(!data&&lag&&had&&had.data){had.lag=true;return}   /* 重讀時沒連上：留著上一次讀到的 */
    if(data)data=normalize(data);
    MT.depts.set(d.id,{id:d.id,name:d.name,data,err,lag});
  }));
  MT.own=old?!force&&MT.own||await storeAll().catch(()=>null):null;
  MT.loading=false;MT.at=Date.now();MT.lag=[...MT.depts.values()].some(m=>m.lag);if(!MT.lag)MT.tries=0;render();mtBack();
}
const mtLag=id=>!!(MT.depts.get(id)||{}).lag;
/* 沒有連上時等連線：連上了、還在看會議資料就自己再讀一次；沒在看就等下次進來（mtLoadAll 看 MT.lag）。連上了還是有部門讀不到，最多自己試三次 */
function mtBack(){
  if(MT.lag&&MT.tries<3)storeWhenBack("mt",()=>{MT.tries++;if(MT.lag&&mtSee()&&!document.hidden)mtLoadAll(false,agOld(),true)});
}
const mtWho=()=>(fsMode()&&typeof acct!=="undefined"&&acct.user&&acct.user.name)||meName();
const mtSee=()=>secShown()==="agenda"||!!$("#agOv")&&!$("#agOv").hidden;   /* 正在看「會議資料」那一頁或打開的文件 */
function renderMeet(){
  if(!CFG.meeting)return;
  if(!MT.depts.size&&!MT.loading){if(mtSee())mtLoadAll();return}   /* 沒在看會議資料就不讀（一次是其他九個部門） */
  renderAgenda();
}
/* ---------- 會長室：開放秘書處會議編輯的開關（設定檔 grant:true） ----------
   切到「開放今天」＝寫入 state.meetGrant＝{date:今天,by,at}，立刻儲存並同步（編輯中就併入這次編輯）；隔天自動失效。
   要登入才能切；取消登入或儲存失敗就切回原本的位置。
   firestore 模式（2026-11-20）：寫 grants/meetingEdit（store-write.js 的 setMeetGrant；規則只允許總管理員，同一批稽核紀錄）：
   開放＝到期時間是今天結束（台灣時間隔天 0 點，store-map.js 讀回來就是 date＝今天）；關閉＝到期時間是寫入的那一刻。寫完重新讀會長室看板 */
const grantOn=()=>!!(state.meetGrant&&state.meetGrant.date===today());
/* 會長室的開關（2026-11-06 使用者：不用這麼大，小小一個開關；在「會長室」分頁）：點一下切換，要登入；狀態只寫一句短的 */
function renderGrant(){
  const p=$("#grantPanel");if(!p)return;p.hidden=!CFG.grant;if(!CFG.grant)return;
  const sw=$("#grantSw"),on=grantOn(),g=state.meetGrant;
  sw.setAttribute("aria-checked",on);sw.classList.toggle("on",on);sw.disabled=fsMode()&&fsRole()!=="super";   /* firestore 模式：授權存在 grants/meetingEdit，只有總管理員能切（規則） */
  $("#grantSt").textContent=on?`今天開放中（${g.by||""} ${(g.at||"").slice(11,16)} 開，23:59 自動關閉）`:"關閉：秘書處只能看各部門的報告事項";
  if(!sw._wired){sw._wired=true;sw.addEventListener("click",async()=>{
    if(fsMode()){await fsGrantSet(!grantOn());return}
    const want=!grantOn();sw.classList.toggle("on",want);
    if(readOnly()||!(await ensureLogin())){renderGrant();return}
    await settingSave(()=>{state.meetGrant=want?{date:today(),by:meName(),at:nowStr()}:null},want?"已開放秘書處今天的會議編輯":"已關閉秘書處的會議編輯");
    render()})}
}
let grantBusy=false;
async function fsGrantSet(want){
  if(grantBusy||fsRole()!=="super")return;grantBusy=true;
  const sw=$("#grantSw");sw.classList.toggle("on",want);
  try{
    await busyRun(async()=>{
      const W=await storeWriteGet();
      await W.setMeetGrant(CFG.firebase,want?StoreMap.parseTaipei(today()).ms+864e5:null,mtWho()||"會長室");
      try{const r=await storeFsLoad(true);if(!editing&&!dirty)storeFsTake(r)}catch(e){fsReadErr("會長室看板",e)}
    });
    toast(want?"已開放秘書處今天的會議編輯":"已關閉秘書處的會議編輯");
  }catch(e){console.error(e);toast(e&&e.code==="permission-denied"?"沒有權限，沒有切換":"切換失敗，請稍後再試")}
  grantBusy=false;render();
}
if(CFG.meeting)document.addEventListener("visibilitychange",()=>{if(!document.hidden&&mtSee())mtLoadAll()});

/* ---------- 秘書處：行政會議資料（2026-11-21 第三版：一份文件、就地編輯；2026-11-23 第四版：文件預覽＋左右工具） ----------
   版面跟工作報告的預覽同一個感覺：白紙文件（沿用工作報告白紙的配色變數）、左邊工具（切換會議、加入部門報告）、編輯欄 #agRight（目前選到那一段；2026-12-08 起電腦版編輯在中間、白紙在最右：
   換成最新週報、清空、把要報告的卡片名稱與說明貼進文件）；手機（1000px 以下）兩邊工具收成兩列可展開的標題，白紙在下面。點紙上的任何一段＝選到那一段。
   會議分頁的一張卡就是文件本身：像正式文件的樣子直接看（會議名稱與日期、上次決議追蹤、一個部門一段：週報內容、要報告的卡片、結論、臨時項目、整體決議），
   不用先進「編輯模式」。要改的地方點一下就地變成輸入框（半介面化），點別處或 Enter 就收回成文件的樣子；其他地方保持文件原貌。
   - 貼上：文件上面一排部門膠囊（「本週」＝這週有新週報），點一下把該部門最新一份週報放進文件（沒有週報的也能加入、自己寫），之後文字可以直接改；可以移除。
   - 報告的卡片：點開是完整卡片（唯讀；直接改部門卡片要會長室開放當天、走「會議報告事項」那張卡，這裡不寫）；每張底下「這項的結論」、段落尾端「＋ 臨時項目」與「整體決議」（下次議程最前面的「上次決議追蹤」讀這一欄）。
   - 儲存：還沒存過的是草稿（記憶體裡），按「儲存」存成這一天的議程（一天一份）；存過的之後每改一處就自動存。左欄「會議」那張卡片打開可以換到別場。複製文字＝議程＋會議紀錄。
   存在哪：GitHub 模式存進秘書處自己的資料檔（state.agendas）；firestore 模式存 meetingMinutes/{日期} 的 agenda 欄位（秘書處與總管理員讀寫，其他人讀不到）。
   多人同時編輯（2026-12-16，DievE：我要可以同時編輯的功能）：firestore 模式打開會議資料頁時即時監聽那一天（agWatchSync），別人存的改動逐欄併進畫面；
   存的時候也在交易裡跟伺服器上最新的逐欄合併（agMerge3），兩個人改不同部門、不同欄位都留著，只有同一欄兩人都改才是後存的為準。誰也在編輯寫在狀態列（live 欄位，agLive）。
   資料：agendas[]＝{id,date,title,by,at,prev,items:[{dept,deptName,weekDate,text,auto（文字是自動帶入的週報，會跟著更新）,decision,notes{卡片id:結論},extra[{id,title,note}]}]}。畫面插入的文字一律 esc。 */
const AG={mode:"agenda",days:false,card:"",doc:null,draft:null,mod:false,busy:false,deny:false,t:0,rt:0,wait:0,ed:null,again:false,sel:"",base:null,wDate:"",off:null,live:{},me:"",beat:0,liveT:0,liveSec:"",liveNo:false,moving:null,hold:false,to:"",carry:null,from:null,land:null,sent:null,hitAt:0,seen:"",ahead:"",aheadAt:0,past:[],late:null,asking:false,boss:"",bossK:"",bossNo:false,bossP:null,bossT:0,bossGap:0};   /* boss＝現任會長的姓名（主席沒填過時用，見 agBoss）；bossK＝用誰的帳號讀的；bossNo＝還沒讀到；bossP＝正在讀；bossT／bossGap＝沒讀到，隔多久再讀（毫秒） */   /* moving／hold：日期還在換、選完日期直接點的那一下還沒處理；hitAt：最後一次打字；seen／ahead／past／late：監聽跟上了沒有（agRemote） */   /* deny：上一次沒存成是因為沒有權限；rt／wait：沒存成後自己再試的計時器與間隔（秒） */   /* base：這份跟伺服器共同的上一版（三方合併用）；wDate／off：正在監聽哪一天、取消監聽；live：別人誰在編輯 */   /* sel：編輯欄現在對著哪個部門那一段 */   /* doc：現在看的那份（草稿或存過的）；ed：就地編輯中的欄位 */
const wkThisWeek=d=>!!d&&d>=wkStart(today());   /* 這週（週一起）產出的 */
/* 會議資料預設的報告順序（2026-12-28，DievE：權益部預設第三個報告）：這幾個排最前面，其他照設定檔的順序；會長室平常不報告，打開時接在權益部後面，權益部一樣是第三個。
   只用在還沒存過的會議；存過的、自己拖過的照存的順序 */
const AG_FIRST=["secretariat","marketing","rights","president"];
/* 各部門最新一份週報（有內容的），照預設的報告順序：fresh＝這週產出的 */
function agItems(){
  const no=d=>AG_FIRST.indexOf(d.id)+1||99,last=d=>(d&&d.weeks?[...d.weeks].filter(w=>w.text&&String(w.text).trim()).sort((a,b)=>b.date.localeCompare(a.date))[0]:null)||null;
  return [...(window.BOARD_DEPTS||[])].sort((a,b)=>no(a)-no(b)).map(d=>{
    const data=d.id===CFG.deptId?state:MT.depts.get(d.id)&&MT.depts.get(d.id).data;if(!data)return null;
    const w=last(data);
    return {dept:d.id,name:d.name,w,fresh:!!w&&wkThisWeek(w.date)};
  }).filter(Boolean);
}
/* 一鍵生成（2026-12-06，DievE：秘書處一鍵生成會議資料）：把每個部門「這場會議那一輪」的週報一次放進文件。
   哪一輪：跟每週報告的紅點同一個算法（weekly.js 的 weekDue）——會議日期往前最近的週五起算七天，日期落在裡面的最新一份（週五到週日提前生成、歸在下週一的，與週一到會議前補交的都算）。
   沒交的部門不放舊週報：紙上那一段寫紅字、左邊膠囊照舊亮紅。秘書手動打的文字不會被蓋掉；文字跟最新週報不一樣（改過，或部門重新生成）先問要不要換。只動文件上的文字，不改部門資料。 */
const agCycle=dueFri;
/* 正在看的會議資料比現行畫面讀的還早（上學期的日期，term.js）：按「刷新」、補讀沒讀到的部門（agReady）時不管學期全部讀，才找得到那一輪的週報（mtLoadAll） */
const agOld=()=>fsMode()&&!!AG.doc&&agCycle(AG.doc.date)<Term.cut();
/* 這一輪部門還沒有週報（部門編輯者這週還沒存過東西，自動週報沒建起來）、但有要報告的卡片或完成事項：用部門自己的資料當場排一份同格式的週報
   （weekly.js 的 weeklyText，跟部門的「每週報告」同一個產生器），所以每個部門在紙上都是「（一）完成事項，（二）週例行政工作回報、說明、編號」，
   不會有的部門變成卡片清單加狀態小字（2026-12-07，DievE：秘書處的格式跟權益部不同）。只用在這一輪或之後的會議；過去的會議不補。 */
function agWeekOf(dept,date){
  const d=mnData(dept),from=agCycle(date),to=addDays(from,7);if(!d)return null;
  const w=d.weeks?[...d.weeks].filter(w=>w.text&&String(w.text).trim()&&w.date>=from&&w.date<to).sort((a,b)=>b.date.localeCompare(a.date))[0]:null;
  if(w)return {...w,text:agWkOrder(String(w.text))};
  if(typeof weeklyText!=="function"||(from!==agCycle(today())&&date<today()))return null;
  const name=((window.BOARD_DEPTS||[]).find(x=>x.id===dept)||{}).name||"",r=weeklyText(d,name);
  return r.n?{date:today(),text:r.text,auto:true}:null;
}
/* 舊格式的週報（（一）週例行政工作回報在前、（二）完成事項在後）放進會議資料時把兩段對調、重新編（一）（二），每個部門都是完成事項在前（2026-12-07，DievE）。
   只認這兩段標題；部門自己加的其他段（（三）提醒各部門事項…）照原本順序接在後面 */
function agWkOrder(text){
  const L=text.split("\n"),H=/^([ \u3000]*)[（(]([一二三四五六七八九十]+)[）)]\s*/,cn="一二三四五六七八九十";
  const hs=L.map((x,i)=>H.test(x)?i:-1).filter(i=>i>=0);if(hs.length<2)return text;
  const head=L.slice(0,hs[0]),bl=hs.map((s,k)=>L.slice(s,hs[k+1]===undefined?L.length:hs[k+1]));
  const wi=bl.findIndex(b=>/週例行政工作回報/.test(b[0])),di=bl.findIndex(b=>/完成事項/.test(b[0]));
  if(wi<0||di<0||di<wi)return text;
  const out=[bl[di],...bl.filter((_,k)=>k!==di)];
  return [...head,...out.flatMap((b,k)=>[b[0].replace(H,(m,sp)=>`${sp}（${cn[k]||k+1}）`),...b.slice(1)])].join("\n");
}
const agLate=it=>!String(it.text||"").trim()&&!agWeekOf(it.dept,AG.doc.date);   /* 這一輪沒交週報，文件上也沒有手動補的文字 */
async function agPull(){
  if(!(await agLogin()))return;
  agBoss(true);MT.at=0;await busyRun(()=>mtLoadAll(true),"讀取各部門週報…");agFill();
  const date=AG.doc.date,rows=agList(AG.doc).map(it=>{const w=mtLag(it.dept)?null:agWeekOf(it.dept,date);return {it,w,was:it.text,tx:w?agCut(String(w.text),6000):""}});
  const cur=r=>String(r.it.text||"").trim(),diff=rows.filter(r=>r.w&&cur(r)&&r.it.text!==r.tx);   /* 已經有字、跟最新週報不一樣的 */
  let over=false;
  if(diff.length){const v=await ask("換成最新週報？",[],{note:`${diff.map(r=>r.it.deptName).join("、")}文件上的文字跟部門最新的週報不一樣（可能是你改過，或部門重新生成）。\n確定＝換成最新週報；取消＝這幾個部門保留現在的文字。`});over=!!v&&v!=="alt"}
  const had=agSaved()&&AG.base?new Map(AG.base.items.map(i=>[i.dept,i.text])):null;
  let n=had?agList(AG.doc).filter(i=>i.auto&&had.get(i.dept)!==i.text).length:0;   /* 存過的會議：畫面上已經自動換成最新的（agFill）、還沒寫回去的，按了「刷新」就一起存 */
  rows.forEach(r=>{const it=agItemOf(r.it.dept);   /* 問的時候別人存了、自動存完：AG.doc 換成新的一份，要重新拿那一段；那一段的字已經不是問的時候那樣（同事剛改過）就不換 */
    if(!it||!r.w||it.text===r.tx||(String(it.text||"").trim()&&!(over&&diff.includes(r)&&it.text===r.was)))return;it.text=r.tx;it.weekDate=r.w.date;it.auto=true;n++});
  const miss=rows.filter(r=>agLate(agItemOf(r.it.dept)||r.it)).map(r=>r.it.deptName);
  if(n){agChanged();renderAgenda()}
  if(!AG.doc.attend&&typeof atSummary==="function")try{const a=await atSummary(date);if(a&&a.line&&AG.doc.date===date&&!AG.doc.attend){AG.doc.attend=agCut(a.line,200);agChanged()}}catch(_){}   /* 封面「出席人員」還空著：帶入當天點名的統計（attendance.js；沒有點名就不動）。讀的時候換到別天就不寫 */
  renderAgenda();
  toast(MT.lag?AG_LAG:(n?`已放進 ${n} 個部門的週報`:"沒有新的週報要放")+(miss.length?`；還沒交：${miss.join("、")}`:"；每個部門都交了"));
}
/* 存成 PDF：用 util.js 的 printDoc（瀏覽器列印另存；App 走系統列印），列印樣式在 board.css「行政會議資料」段。
   檔名照秘書處正式檔的命名（DievE 2026-12-07 給的範例）：【第八次行政會議｜會議資料】 南臺科大學生會 STUSTSA；會議名稱就是封面上的標題（沒改過＝行政會議） */
const agFileName=d=>`【${agTitle(d).replace(/[\\/:*?"<>|]/g," ").trim()||"行政會議"}｜會議資料】 南臺科大學生會 STUSTSA`;
/* 會議名稱（2026-12-15，DievE：上面沒寫第幾次會議，可以從第幾週抓）：沒改過（空的或預設的「行政會議」）＝依會議日期是開學第幾週，寫「第○次行政會議」
   （週次跟每週報告同一個算法 views.js 的 wkNo，開學日在設定頁；正式檔 10/27＝第八次，開學 9/7 起算正好第 8 週）；算不出來（沒設開學日、超出範圍）就寫「行政會議」。
   秘書處在封面點名稱改過就照他寫的；改成跟自動算的一樣＝存回預設，之後換日期照樣跟著週次 */
function agTitle(d){
  const t=String(d&&d.title||"").trim();if(t&&t!=="行政會議")return t;
  const n=d&&/^\d{4}-\d{2}-\d{2}$/.test(d.date||"")&&typeof wkNo==="function"?wkNo(wkStart(d.date)):0;
  return n?`第${agCn(n-1)}次行政會議`:"行政會議";
}
/* 要放進文件、資料卻還沒讀到的部門：紙上會整段不見；複製的文字只剩之前帶入、存過的（沒有就整段不見）。沒有連上、只有這台裝置上剩的（mtLag）也算：紙上看得到，但可能是舊的 */
const agMiss=()=>(window.BOARD_DEPTS||[]).filter(d=>(!mnData(d.id)||mtLag(d.id))&&(d.id!==AG_PRES||agPresOn(AG.doc))&&(MT.depts.get(d.id)||{}).err!=="還沒有資料").map(d=>d.name);
const agMissMsg=(miss,what)=>{const gone=(window.BOARD_DEPTS||[]).filter(d=>miss.includes(d.name)&&!mnData(d.id)).length;
  return gone?`讀不到${miss.join("、")}的資料，現在${what}少掉${miss.length>1?"這些":"這個"}部門${gone<miss.length?"，或是舊的內容":""}。`:`讀不到${miss.join("、")}最新的資料，現在${what}是舊的內容。`};
const AG_LAG="沒有連上網路，各部門的報告可能不是最新的";
/* 整份拿出去之前（存到雲端、存成 PDF、複製文字）：各部門還在讀就等它讀完（讀完 mtLoadAll 會重畫、帶入週報），上次沒讀到的再讀一次；主席要用的會長姓名也等（agBossWait）；回傳還是讀不到的部門 */
async function agReady(){
  for(const t=Date.now();MT.loading&&Date.now()-t<6e4;)await new Promise(r=>setTimeout(r,80));   /* 最多等一分鐘，還沒好就當成讀不到 */
  if(agMiss().length){MT.at=0;await mtLoadAll(false,agOld())}
  await agBossWait();
  return agMiss();
}
/* 存成 PDF、複製文字要等的時候：有部門讀不到就問要不要照樣做（只影響自己拿到的這一份；存到雲端會蓋掉完整的檔，所以那邊直接不傳）。
   回傳 "ok"＝都讀好了、"ask"＝使用者說照樣做、""＝不做（按取消；等的時候關掉頁面、切到別場，或按「先關掉」後又按了一次，只做最後那一次）。validate＝按「確定」當下要做的事（dialog.js 的 ask） */
let agWaitN=0;
async function agWait(title,what,validate){
  const my=++agWaitN,date=AG.doc.date,gone=()=>my!==agWaitN||$("#agOv").hidden||AG.doc.date!==date,miss=await busyRun(agReady,"讀取各部門週報…");
  if(gone())return "";if(!miss.length)return "ok";
  return await ask(title,[],{note:agMissMsg(miss,what)+"先按取消、等一下再按一次，會重新讀取。",validate})&&!gone()?"ask":"";
}
/* 複製文字：都讀好了就馬上複製，中間不能等（iPhone 只准在點按的當下寫進剪貼簿）；所以有部門讀不到時在按「確定」的當下複製，等完才複製不進去就請使用者再按一次 */
async function agCopyAll(){
  const put=()=>navigator.clipboard.writeText(agDocText(AG.doc)).then(()=>{toast("已複製議程與會議紀錄");return ""},()=>"複製失敗"),wait=MT.loading||!!AG.bossP&&agOwe()||agMiss().length>0;
  if(wait&&await agWait("照樣複製？","複製的話可能",put)!=="ok")return;
  const no=await put();if(no)toast(wait?"都讀好了，再按一次「複製文字」":no);
}
/* 標楷體字檔（board.css 的 @font-face；2026-12-28，DievE：iPhone 上標楷體有時候會閃一下、壞掉）。一個 3～5 MB，以前邊下載邊換：先黑體、再細的楷體、再粗的；
   下載斷一次，那一頁就一直是黑體，關掉再打開也不會重抓。現在：
   - 看到「會議資料」分頁就先下載，打開文件時多半已經好了；打開時還沒好，紙先空著，要用的字檔都到了一次亮出來（agKai，樣式看 board.css 的 data-kai）。
   - 等超過 KAI_MAX、或下載不到：整份先用裝置的字型，好了再一次換過去（不會只換一半）。
   - 下載斷了隔 1、3 秒再試（同一個 @font-face 失敗過，瀏覽器就不會再抓，所以另外建一個 FontFace；網址加 ?again＝不用 sw.js 存的那一份）；
     還是不行，等連上網路、回到畫面、再打開時再試。
   got＝到了的字檔；bad＝失敗過的；on＝這次打開文件已經看過要不要等；late＝等不到過，之後打開不再空等；at＝上次放棄的時間 */
const KAI={got:new Set(),bad:new Set(),p:null,on:false,late:false,at:0,t:0},KAI_MAX=8000;
const kaiFam=f=>f.family.replace(/["']/g,""),kaiKey=f=>kaiFam(f)+" "+f.weight,kaiMain=f=>kaiFam(f)==="TW-Kai Web";   /* 一般、粗體一定要；次常用字（TW-Kai Web 2）紙上缺字、瀏覽器自己開始抓了才等 */
const kaiFaces=()=>[...document.fonts].filter(f=>kaiFam(f).startsWith("TW-Kai Web"));
const kaiHas=()=>{const a=kaiFaces().filter(kaiMain);return a.length>0&&a.every(f=>KAI.got.has(kaiKey(f)))};
function kaiSrc(k){   /* 這個字檔的網址：從 @font-face 讀，不另外寫一份 */
  for(const s of document.styleSheets){let R;try{R=s.cssRules}catch(_){continue}   /* 別的網站的樣式表讀不到 */
    for(const r of R)if(r.type===5&&kaiFam({family:r.style.getPropertyValue("font-family")})+" "+r.style.getPropertyValue("font-weight")===k)return new URL(/url\(["']?([^"')]+)/.exec(r.style.getPropertyValue("src"))[1],s.href).href}
}
async function kaiOne(f){
  const k=kaiKey(f);
  for(let i=0;i<3;i++){
    try{
      if(!KAI.bad.has(k))await f.load();
      else{const n=new FontFace(kaiFam(f),`url("${kaiSrc(k)}?again") format("woff2")`,{weight:f.weight,unicodeRange:f.unicodeRange,display:"swap"});await n.load();document.fonts.add(n)}
      KAI.got.add(k);return true;
    }catch(_){KAI.bad.add(k);if(i<2)await new Promise(r=>setTimeout(r,i?3000:1000))}
  }
  return false;
}
/* 請 sw.js 存起來（core/js/util.js swReg 的 precache 訊息）：第一次開網頁時 Service Worker 多半還沒接手，這次下載的沒經過它，不說一聲下次又要重抓。存過的它會跳過；等 3 秒＝經過它的也存完了 */
const kaiKeep=()=>setTimeout(()=>navigator.serviceWorker&&navigator.serviceWorker.ready.then(g=>g.active.postMessage({type:"precache",urls:[...KAI.got].map(kaiSrc)})),3000);
/* 還要不要次常用字檔：用標楷體排一次版（紙還空著、或先用裝置的字型時，紙上不是標楷體），瀏覽器遇到常用字檔沒有的字就會自己開始抓。常用字檔還沒到時不排，不然每個字都算缺 */
const kaiLook=()=>{const y=$("#agDoc");if(!kaiHas())return;y.style.fontFamily=AG_FONT;void y.offsetHeight;y.style.fontFamily=""};
/* 紙上要用的字檔都到了＝true。放棄後 15 秒內不再試（每次重畫都會叫），again＝馬上再試 */
function kaiLoad(again){
  if(!KAI.p&&!again&&Date.now()-KAI.at<15e3)return Promise.resolve(false);
  return KAI.p||(KAI.p=(async()=>{
    for(let n=0;;n++){
      kaiLook();
      const a=kaiFaces().filter(f=>!KAI.got.has(kaiKey(f))&&(kaiMain(f)||f.status!=="unloaded")),one=[...new Map(a.map(f=>[kaiKey(f),f])).values()];
      if(!one.length){KAI.at=0;if(n)kaiKeep();return true}
      if((await Promise.all(one.map(kaiOne))).includes(false)){KAI.at=Date.now();return false}
      await new Promise(r=>setTimeout(r));
    }
  })().finally(()=>{KAI.p=null}));
}
/* 紙畫好了（renderAgenda）：剛打開、字檔還沒好就先空著等。已經亮出來的不再藏：之後打字用到新的次常用字，只有那個字先用裝置的字型 */
function agKai(again){
  const y=$("#agDoc"),show=()=>{clearTimeout(KAI.t);const was=y.dataset.kai;delete y.dataset.kai;
    if(was==="wait"&&!reduceMotion())y.querySelectorAll(".ag-sheet>*").forEach(x=>x.animate([{opacity:0},{opacity:1}],{duration:MO.base,easing:MO.out}))};
  const off=()=>{clearTimeout(KAI.t);if(kaiHas())return show();if(y.dataset.kai==="wait"&&!$("#agOv").hidden)toast("標楷體還沒下載好，先用這台裝置的字型");KAI.late=true;y.dataset.kai="off"};
  if(!KAI.on){KAI.on=true;kaiLook();const has=kaiHas();
    if(has&&!kaiFaces().some(f=>f.status!=="unloaded"&&!KAI.got.has(kaiKey(f))&&!KAI.bad.has(kaiKey(f))))delete y.dataset.kai;
    else{if(KAI.late&&!has)y.dataset.kai="off";clearTimeout(KAI.t);KAI.t=setTimeout(off,KAI_MAX)}}
  return kaiLoad(again).then(ok=>{if(ok){KAI.late=false;show()}else off();return ok});
}
const kaiBack=()=>{if(KAI.at&&!document.hidden&&mtSee())$("#agOv").hidden?kaiLoad(true):agKai(true)};
if(CFG.meeting){addEventListener("online",kaiBack);document.addEventListener("visibilitychange",kaiBack)}
/* 存成 PDF：各部門的資料、標楷體都要先到，不然 PDF 會少一段或變成別的字型。字檔最多等 30 秒，還沒好就問 */
async function agPrint(){
  if((MT.loading||agOwe()||agMiss().length)&&!(await agWait("照樣存成 PDF？","存的話 PDF 會")))return;
  const my=++agWaitN,date=AG.doc.date,gone=()=>my!==agWaitN||$("#agOv").hidden||AG.doc.date!==date;
  const ok=await busyRun(()=>Promise.race([agKai(true),new Promise(r=>setTimeout(r,3e4,false))]),"下載標楷體…");if(gone())return;
  if(!ok&&(!(await ask("照樣存成 PDF？",[],{note:"標楷體還沒下載好，現在存的話 PDF 會是別的字型。先按取消、等一下再按一次，會重新下載。"}))||gone()))return;
  $("#agDoc").getAnimations({subtree:true}).forEach(a=>{try{a.finish()}catch(_){}});   /* 剛亮出來、還在淡入：直接到底，不然 PDF 的字是半透明的 */
  printDoc(agFileName(AG.doc));
}
/* 參、專案追蹤（2026-12-15，DievE：會議資料也要算上活動專案、追蹤事項納編、秘書處可以編輯；比照正式會議資料「参、專案追蹤」：一個專案一行編號）。
   沒改過＝活動部還沒結案的專案（活動部的議題，跟主頁「專案」同一份），照開始日期排；秘書處在編輯框改過就存在議程的 track（字串），之後照他寫的；把編輯框清空＝改回自動。
   左欄與紙上用 AG_TRK 當這一段的代號（部門代號不會用底線開頭） */
const AG_TRK="_trk";
function agTrkAuto(){
  const d=mnData("events"),is=d&&d.issues?d.issues.filter(i=>!i.doneAt&&String(i.title||"").trim()):[];
  return is.sort((x,y)=>String(x.start||"9").localeCompare(String(y.start||"9"))).map((i,k)=>`        ${k+1}. ${String(i.title).trim()}`).join("\n");
}
const agTrk=()=>AG.doc.track!=null?String(AG.doc.track):agTrkAuto();
/* 上次決議追蹤：議程最前面列「日期更早、而且有寫決議的最近一份議程」的各部門決議（沒有決議的部門不列）；存的時候把那份存成 a.prev 快照 */
function agPrev(date){
  const a=[...(state.agendas||[])].filter(x=>x.date<date&&x.items.some(i=>String(i.decision||"").trim())).sort((x,y)=>y.date.localeCompare(x.date))[0];
  return a?{date:a.date,items:a.items.filter(i=>String(i.decision||"").trim()).map(i=>({deptName:i.deptName,decision:String(i.decision).trim()}))}:null;
}
const agWhen=a=>[a.time,a.place].map(v=>String(v||"").trim()).filter(Boolean).join("　");   /* 時間、地點（都可留白） */
function agText(date,items,prev,title,when){
  const trk=prev&&prev.items&&prev.items.length?[`上次決議追蹤（${fmt(prev.date)}）\n`+prev.items.map(i=>`    ${i.deptName}：${i.decision}`).join("\n")]:[];
  return [`${title||"行政會議議程"}　${fmt(date)}${when?"　"+when:""}`,...trk,...items.filter(x=>String(x.text||"").trim()).map(x=>String(x.text).trim())].join("\n\n");
}
const mnData=id=>id===CFG.deptId?agOld()&&MT.own||state:(MT.depts.get(id)&&MT.depts.get(id).data)||null;
const agCut=(v,n)=>String(v||"").slice(0,n);
/* 封面的學年度學期預設值：設定頁的學年（例「114學年」）加學期（上學期＝第一學期），沒設就留白 */
function agTermDefault(){const t=termCfg(),m=String(t.yearLabel||"").match(/\d+/);return m?`${m[0]} 學年度${t.semester==="up"?"第一學期":t.semester==="down"?"第二學期":""}`:""}
const agBlank=date=>({date,title:"行政會議",term:agTermDefault(),items:[]});
const agDraftOf=date=>{const a=(state.agendas||[]).find(x=>x.date===date);return a?JSON.parse(JSON.stringify(a)):agBlank(date)};
/* AG.doc＝手上的這一份、AG.base＝它是從哪一版來的（逐欄合併時共同的上一版），一定一起換，不然別人改的會被當成這台刪掉的。
   agFresh：存過的那一份在 state 裡換了（存別的卡片、強制刷新、重新連線都會重讀），這台沒有還沒存的就換成新的；有就留著，打開、存檔時再逐欄合併。
   文件開著時由監聽併（agRemote），不走這裡 */
function agTake(date){AG.doc=agDraftOf(date);AG.base=agCopy(AG.doc)}
function agFresh(){
  if(!AG.doc)return agTake(today());
  if(AG.mod||AG.busy||AG.ed||AG.draft===AG.doc||AG.wDate===AG.doc.date)return;
  const had=(state.agendas||[]).find(a=>a.date===AG.doc.date),J=v=>JSON.stringify(sortKeys(v));if(had&&J(had)!==J(AG.base))agTake(AG.doc.date);
}
const agSaved=()=>!!AG.doc&&(state.agendas||[]).some(a=>a.date===AG.doc.date);
const agItemOf=dept=>AG.doc.items.find(i=>i.dept===dept);
/* 這個部門現在要報告的卡片（會議要報告、還沒完成） */
function agEvs(dept){const d=mnData(dept);return d?d.events.filter(e=>!e.doneAt&&reportOn(e)):[]}
const agEmpty=it=>!String(it.text||"").trim()&&!String(it.rec||"").trim()&&!agEvs(it.dept).length;   /* 沒交報告：什麼都沒有 */
const agWritten=i=>String(i.text||"").trim()||String(i.rec||"").trim()||String(i.decision||"").trim()||Object.values(i.notes||{}).some(v=>String(v).trim())||Object.keys(i.cards||{}).length||(i.extra||[]).some(x=>x.title||x.note);   /* 秘書在文件上寫過東西 */
const agKeep=i=>agEvs(i.dept).length||agWritten(i);
/* 會長室要不要報告（2026-12-01，DievE：會長室預設不需要報告）：每份議程一個開關 a.pres（選填布林），預設關。
   關＝會長室不在文件、目錄、部門膠囊、複製文字、入口縮圖裡，也不算「沒交報告」；那一段已寫的內容留在議程裡不刪，打開就回來。
   沒有 pres 欄位的：會長室那段寫過東西就當作開（已存的內容不會憑空消失），否則關；還沒存過的，自動帶入的週報（agFill）不算寫過（以前存過的照舊，打開時是什麼樣子就是什麼樣子）。
   存的時候把這個結果記進 pres（agPin；fresh＝這是第一次存），開始改會長室那一段時先記成開（agPresKeep）：不會因為把字清掉就整段不見。 */
const AG_PRES="president";
const agPresOn=(a,fresh=!a.id)=>a.pres!=null?!!a.pres:a.items.some(i=>i.dept===AG_PRES&&agWritten(i.auto&&fresh?{...i,text:""}:i));
/* 會議主席（2026-12-28，DievE：會議資料主席預設是會長的名字）：議程沒有 chair＝沒填過，用現任會長的姓名（AG.boss，來自點名名冊）；秘書處填過就照填的，清掉＝空字串，就是留白。
   跟自動帶入的週報同一個範圍（agLive）：還沒存過的、今天或之後的會議。以前開過、當時沒填主席的不補：那時的會長不一定是現在這位。
   存的時候記進 chair（agPin），之後換會長，存過的會議還是原本那位 */
const agLive=(d,fresh=!agSaved())=>fresh||d.date>=today();
const agChair=(d,fresh)=>d.chair!=null?String(d.chair):agLive(d,fresh)?AG.boss:"";
/* 讀會長的姓名：看得到點名的人（秘書處編輯者、總管理員）打開會議資料時讀，換帳號重讀。again＝重新讀一次（再打開、按「刷新」：名冊可能剛改過），讀到之前先用原本的。
   沒讀到（斷線、等超過 8 秒）隔 10、20、40…最久 60 秒再讀，離開會議資料就停、下次進來再讀；沒有權限就不再試 */
function agBoss(again){
  const k=typeof atChief==="function"&&atSee()?atMe():"";
  if(k!==AG.bossK)Object.assign(AG,{bossK:k,boss:"",bossNo:!!k,bossP:null,bossGap:0});else if(again)AG.bossNo=!!k;
  if(!AG.bossNo||AG.bossP||AG.bossGap&&!again)return;
  const p=AG.bossP=Promise.race([atChief(),new Promise((_,no)=>setTimeout(()=>no(new Error("等太久")),8000))]);clearTimeout(AG.bossT);
  p.then(n=>{if(AG.bossP!==p)return;AG.bossP=null;AG.bossNo=false;AG.bossGap=0;if(n!==AG.boss){AG.boss=n;renderAgenda()}},
    e=>{if(AG.bossP!==p)return;AG.bossP=null;fsReadErr("讀會長的姓名",e);if(e&&e.code==="permission-denied"){AG.bossNo=false;return}
      AG.bossGap=Math.min(6e4,(AG.bossGap||5e3)*2);AG.bossT=setTimeout(()=>{if(mtSee())agBoss(true);else AG.bossGap=0},AG.bossGap)});
}
/* 主席還空著、會長的姓名還沒讀到：存檔、存成 PDF、存到雲端、複製文字之前先等它（上次沒讀到的再讀一次；最多 8 秒，還是沒有就照樣做） */
const agOwe=()=>AG.bossNo&&!AG.boss&&AG.doc.chair==null&&agLive(AG.doc);
async function agBossWait(){if(!agOwe())return;agBoss(true);while(AG.bossP)await new Promise(r=>setTimeout(r,80))}
/* 存的時候一起記下來的兩個預設：會長室要不要報告（pres）、主席（chair） */
const agPin=(a,fresh)=>{const o={...a},c=agChair(a,fresh);if(o.pres==null)o.pres=agPresOn(a,fresh);if(o.chair==null&&c)o.chair=c;return o};
const agPresKeep=d=>{if(d===AG_PRES&&AG.doc.pres==null)AG.doc.pres=true};
const agList=a=>agPresOn(a)?a.items:a.items.filter(i=>i.dept!==AG_PRES);
/* 複製的文字：議程＋會議紀錄（結論、臨時項目、決議） */
function agDocText(a){
  const L=[agText(a.date,[],agPrev(a.date),agTitle(a),agWhen(a))],mn=[];
  const list=agList(a);
  list.forEach(it=>{   /* 各部門工作報告：週報文字，再接要報告的卡片（編號、名稱、說明）；會議資料有週報文字時不另接卡片（週報已列，跟紙上一樣不重複） */
    const tx=String(it.text||"").trim(),rows=(tx&&AG.mode!=="minutes"?[]:agEvs(it.dept)).map((e,i)=>{const c=agCardView(it,e),meta=[c.par?"母議題："+c.par:"",c.times,c.staff?"專員："+c.staff:"",c.labels?"標籤："+c.labels:"",c.links?"連結："+c.links.replace(/\n/g,"、"):""].filter(Boolean);return `${i+1}. ${c.name}（${c.st}）`+[c.desc,...meta].filter(x=>String(x).trim()).map(x=>"\n   "+String(x).trim().replace(/\n/g,"\n   ")).join("")});
    if(!tx&&!rows.length)return;L.push((tx.includes(it.deptName)?"":it.deptName+"\n")+[tx,...rows].filter(Boolean).join("\n"))});
  {const c=agChair(a),h=[c?`會議主席：${c}`:"",a.attend?`出席人員：${a.attend}`:""].filter(Boolean);if(h.length)L.splice(1,0,h.join("\n"))}
  list.forEach(it=>{
    const rows=[],data=mnData(it.dept);
    Object.entries(it.notes||{}).filter(([,v])=>String(v).trim()).forEach(([id,v])=>{const e=data&&data.events.find(x=>x.id===id);rows.push(`    ${e?e.name:"（已刪除的卡片）"}：${String(v).trim()}`)});
    (it.extra||[]).filter(x=>x.title||x.note).forEach(x=>rows.push(`    ${x.title||"臨時項目"}：${String(x.note||"").trim()}`));
    if(String(it.rec||"").trim())rows.unshift(`    記錄：${String(it.rec).trim()}`);
    if(String(it.decision||"").trim())rows.push(`    決議：${String(it.decision).trim()}`);
    if(rows.length)mn.push(it.deptName,...rows);
  });
  return mn.length?L.concat(["","會議紀錄",...mn]).join("\n"):L.join("\n");
}
/* ---- 畫面 ---- */
const agPh=t=>`<span class="md-ph">${t}</span>`;
/* 文件版面（2026-11-23 起比照行政會議資料範例）：封面、目錄、內文三張紙（.ag-sheet），內文每張有頁首（機密文件章、「單位 學年度 ｜ 會議名稱 會議資料」、日期）與頁尾（標誌、頁碼）；
   內文：會議議程及說明（一段自動產生的說明）、壹 主席致詞（上次決議追蹤）、貳 各部門工作報告（每個部門一段：週報內容照原樣、卡片、紅字「記錄」＝結論／臨時項目／整體決議）。
   封面欄位 term（學年度學期）、chair（主席，沒填過＝現任會長，見 agChair）、attend（出席人員）是議程的選填字串（跟 time、place 一樣），舊議程沒有就留白。 */
/* 報告卡片在文件裡的「事項」：文件自己的一份文字（it.cards[卡片id]={name,desc}，選填），沒改過就是部門卡片原本的名稱與說明；不會改到部門的卡片 */
const AGK=["name","par","desc","times","staff","labels","links"];   /* 一張卡在文件上的文字欄位（都是字串；沒改過就用部門卡片原本的） */
function agCardView(it,e){
  const o=(it.cards||{})[e.id]||{},data=mnData(it.dept);
  const d=withState(data||state,()=>{const par=parentOf(e),k=evStatus(e);
    return {name:e.name,stk:k,par:par?par.title:"",desc:e.desc||"",times:evTimesSorted(e).map(t=>{const x=evTimeText(t);return [x.when,t.label,x.span,t.place?"· "+t.place:""].filter(Boolean).join(" ")}).join("\n"),
      staff:staffNames(e.staff).join("、"),labels:(e.labels||[]).map(labelById).filter(Boolean).map(l=>l.name).join("、"),links:(e.links||[]).map(l=>l.name).join("\n")}});
  const v={};[...AGK,"stk"].forEach(k=>{v[k]=o[k]!=null?o[k]:d[k]});v.st=EV_ST[v.stk]||"";v.edited=Object.keys(o).length>0;return v;
}
/* 紙上的週報文字（只有「會議資料」；「會議記錄」的紙照舊只放大標題）：照週報原樣一行一行排，每一行照開頭的寫法對到範例的縮排層（2026-12-06 比照範例 PDF）：
   「（一）」→ is-h 粗體、「說 明：」→ is-say、「1.」→ is-li（編號凸出）、「(1)」→ is-li2、其他依行首空白：8 格以上 is-tx（清單那一層的字），其餘跟（一）同一層。樣式在 board.css「行政會議資料」段。
   第一行是週報自己帶的部門標題（頂格、下一行才縮排，例「三、學權部」）就不重複印（紙上的部門標題由文件自己編號） */
function agWkCls(x){
  const t=x.trim(),n=x.match(/^[ \u3000]*/)[0].replace(/\u3000/g,"  ").length;
  if(/^[（(][一二三四五六七八九十]+[）)]/.test(t))return "is-h";
  if(/^說\s*明\s*[：:]/.test(t))return "is-say";
  if(/^\d+\s*[.、．]/.test(t))return "is-li";
  if(/^[（(]\d+[）)]/.test(t))return "is-li2";
  return n>=8?"is-tx":"";
}
function agWkHTML(it){
  const L=String(it.text||"").replace(/\s+$/,"").split("\n");
  if(L.length>1&&/^[^\s（(]/.test(L[0])&&/^[\s（(]/.test(L[1]))L.shift();
  return L.filter((x,i)=>x.trim()||i).map(x=>{const c=agWkCls(x);return `<p class="md-wl${c?" "+c:""}">${esc(x.trim())||"&nbsp;"}</p>`}).join("");
}
/* 中文編號（一、二、…十一、二十、二十一，到九十九；以外寫數字）與民國日期（範例的寫法：115 年 12 月 6 日（日）） */
const agCn=i=>{const d="一二三四五六七八九",n=i+1;if(!(n>=1&&n<=99))return String(n);const t=Math.floor(n/10),u=n%10;return (t?(t>1?d[t-1]:"")+"十":"")+(u?d[u-1]:"")};
const agRoc=(ymd,half)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(ymd||""))return fmt(ymd);const [y,m,d]=ymd.split("-").map(Number),w=WDAY[pd(ymd).getDay()];return `${y-1911} 年 ${m} 月 ${d} 日${half?` (${w})`:`（${w}）`}`};
function agSecHTML(it,n){
  const evs=agEvs(it.dept),extra=(it.extra||[]).filter(y=>y.title);
  const empty=agEmpty(it),ag=AG.mode!=="minutes",wk=ag&&String(it.text||"").trim()?`<div class="md-wk">${agWkHTML(it)}</div>`:"",late=ag&&!empty&&agLate(it);   /* 沒有報告事項可以呈現：整段紅色警示；要補內容點這一段、在編輯框手動輸入（提示不寫左右：電腦編輯在中間、手機在紙下面；列印不印提示） */
  /* 文件上只放大標題（部門、報告事項的編號與名稱、臨時項目名稱）；說明、結論、記錄這些細部內容都在編輯欄（#agRight）編輯，複製文字時才一起帶出 */
  /* 會議資料有週報文字時不再另列要報告的卡片：週報的「（一）週例行政工作回報」就是這些卡片的標題，再列一次會重複（2026-12-07 DievE 回報權益部重複）；沒有週報文字時照舊列卡片 */
  const cards=(wk?[]:evs).map((e,i)=>{const c=agCardView(it,e);
    return `<div class="md-item${AG.card===e.id&&it.dept===AG.sel?" is-sel":""}" data-agc="${esc(e.id)}"><p class="md-it"><span class="num">${i+1}.</span> <b>${esc(c.name)}</b>${ag?"":`<span class="md-ist">${esc(c.st)}</span>`}</p></div>`}).join("");   /* 會議資料不印狀態小字（2026-12-07，DievE）；會議記錄照舊 */
  return `<section class="md-sec${it.dept===AG.sel?" is-sel":""}${empty?" is-alert":""}" data-md="${esc(it.dept)}"><h5 class="md-h">${agCn(n)}、 ${esc(it.deptName)}</h5>${empty?`<p class="md-alert">${esc(it.deptName)}還沒有報告事項可以呈現<span class="md-hint">：點這一段，在編輯框手動輸入</span>。</p>`:""}${late?`<p class="md-alert">本週週報還沒交。</p>`:""}${wk}
    ${cards}${extra.map((y,j)=>`<div class="md-item"><p class="md-it"><span class="num">${(wk?0:evs.length)+j+1}.</span> <b>${esc(y.title)}</b><span class="md-ist">臨時項目</span></p></div>`).join("")}</section>`;
}
const agEd=(k,v,ph,cls="")=>`<span class="md-e${cls?" "+cls:""}" data-ed="${k}" tabindex="0">${v?esc(v):agPh(ph)}</span>`;
/* 封面的時間、地點、主席（DievE 2026-12-07：用系統卡片上的標籤）：
   時間＝跟即時回報時間頁同一種膠囊（.te-pl，時、分各一段 .sg）：滑鼠滾輪、方向鍵、手指上下滑調整（時 ±1、分 ±5），「--:--」加上結束時刻，× 清掉；
   地點＝地點標籤（圖釘），主席＝人員標籤（人像），點了在旁邊跳出小框：輸入框＋快速選項（地點＝「地」標籤，主席＝點名名冊，職稱高的在前）。
   存法不變（AG.doc.time 字串「14:00」或「14:00–16:00」、place、chair）；列印時只印文字，膠囊外框、圖示、「加上…」不印。舊的自由文字時間照原樣顯示成一顆可清掉的膠囊 */
const AG_TM=/^(\d{2}):(\d{2})(?:[–-](\d{2}):(\d{2}))?$/;
function agTimeHTML(v){
  if(!v)return `<button type="button" class="te-pl dsh ag-tadd" data-agtset="s">加上時間</button>`;
  const m=AG_TM.exec(v),cx=`<button type="button" class="te-cx" data-agtclr aria-label="清除時間">${ico("close","solo")}</button>`;
  if(!m)return `<span class="te-pl ag-tpl"><span class="ag-tfree">${esc(v)}</span>${cx}</span>`;
  const sg=(k,x,l)=>`<button type="button" class="sg num" data-agsg="${k}" data-own-gesture aria-label="${l}">${x}</button>`;
  const st=`<span class="te-pl ag-tpl">${sg("h",m[1],"時")}:${sg("m",m[2],"分")}${m[3]?"":cx}</span>`;
  const en=m[3]?`<span class="ag-tdash">–</span><span class="te-pl ag-tpl">${sg("eh",m[3],"結束時")}:${sg("em",m[4],"結束分")}<button type="button" class="te-cx" data-agtclr="e" aria-label="清除結束時刻">${ico("close","solo")}</button></span>`
    :`<button type="button" class="te-pl dsh num ag-tadd" data-agtset="e" aria-label="加上結束時刻">--:--</button>`;
  return `<span class="ag-tm">${st}${en}</span>`;
}
const AG_TAG={place:{ico:"pin",ph:"加上地點",max:40,l:"地點"},chair:{ico:"user",ph:"加上主席",max:40,l:"主席"}};
const agTagHTML=(k,v)=>`<button type="button" class="ag-tag${v?"":" dsh"}" data-agtag="${k}" aria-haspopup="dialog">${ico(AG_TAG[k].ico,"solo")}<span>${v?esc(v):AG_TAG[k].ph}</span></button>`;
const AG_ORG="南臺科技大學學生會",agHdt=d=>`${AG_ORG}${d.term?" "+d.term:""} | ${agTitle(d)} 會議資料`;   /* 每一頁右上角第一行（紙上、列印、存到雲端的 PDF 都用這一行） */
function agDocHTML(){
  const d=AG.doc,its=agItems(),prev=agPrev(d.date),ag=AG.mode!=="minutes",trk=ag?agTrk():"",secs=agList(d).map(i=>its.find(x=>x.dept===i.dept)).filter(Boolean),chair=agChair(d),org=AG_ORG,title=agTitle(d),hdt=agHdt(d);
  const hd=`<header class="ag-hd"><span class="ag-stamp">機密文件</span><span class="ag-hdt"><b>${esc(hdt)}</b><span class="num">${esc(agRoc(d.date,true))}</span></span></header>`;
  const ft=n=>`<footer class="ag-ft"><span class="ag-pn">- ${n} -</span><span class="ag-logo">${suLogoColor("南臺科大學生會")}</span></footer>`;
  const cover=`<section class="ag-sheet ag-cover"><div class="ag-cv-mid"><p class="ag-cv-org">- ${org} ${agEd("term",d.term,"加上學年度學期")} -</p>
      <h3 class="ag-cv-h"><span class="md-title md-e" data-ed="title" tabindex="0">${esc(title)}</span> <span class="ag-cv-sfx">會議資料</span></h3>
      <p class="ag-cv-f"><b>會議日期／時間</b><span><span class="md-date md-e" data-ed="date" tabindex="0">${esc(agRoc(d.date))}</span>${agTimeHTML(d.time)}</span></p>
      <p class="ag-cv-f"><b>會議地點</b><span>${agTagHTML("place",d.place)}</span></p>
      <p class="ag-cv-f"><b>會議主席</b><span>${agTagHTML("chair",chair)}</span></p>
      <p class="ag-cv-f"><b>出席人員</b><span>${agEd("attend",d.attend,"加上出席人員")}</span></p></div>
    <footer class="ag-ft"><span class="ag-logo">${suLogoColor("南臺科大學生會")}</span></footer></section>`;
  const toc=`<section class="ag-sheet ag-toc">${hd}<h3 class="ag-toc-h">- 目錄 -</h3><hr>
    <p class="ag-toc-i">壹、 會議議程及說明<span>（請參見資料 第 03 頁）</span></p>
    <p class="ag-toc-s">（一）主席致詞</p><p class="ag-toc-s">（二）各部門工作報告</p>
    ${secs.map((x,i)=>`<p class="ag-toc-s is-d">${agCn(i)}、 ${esc(x.name)}</p>`).join("")}
    ${ag?`<p class="ag-toc-s">（三）專案追蹤</p>`:""}<p class="ag-toc-s">（${ag?"四":"三"}）臨時動議</p>${ft(2)}</section>`;
  const when=[agRoc(d.date),d.time].filter(Boolean).map(esc).join(" ");
  const body=`<section class="ag-sheet ag-body">${hd}<h3 class="ag-h1">會議議程及說明</h3>
    <p class="ag-intro">本中心於 ${when} 召集本會指定幹部成員，${chair?`由學生會${esc(chair)}擔任主席，`:""}進行重點議案討論、本會工作進度追蹤報告並執行，以下為本次會議程序及說明摘述：</p>
    <div class="ag-bar"><h4 class="ag-h2">壹、 主席致詞</h4>
    ${prev&&prev.items.length?`<section class="md-sec"><h5 class="md-h">上次決議追蹤<span class="md-chip">（${esc(agRoc(prev.date))}）</span></h5>${prev.items.map(i=>`<p class="md-trk"><b>${esc(i.deptName)}</b>${esc(i.decision)}</p>`).join("")}</section>`:""}
    <h4 class="ag-h2">貳、 各部門工作報告</h4>
    ${secs.map((x,i)=>agSecHTML(agItemOf(x.dept),i)).join("")}
    ${secs.length?"":`<p class="md-empty">還在讀取各部門的資料…</p>`}
    ${ag?`<h4 class="ag-h2">參、 專案追蹤</h4><section class="md-sec${AG.sel===AG_TRK?" is-sel":""}" data-md="${AG_TRK}">${trk.trim()?`<div class="md-wk">${agWkHTML({text:trk})}</div>`:`<p class="md-trk">${agPh("目前沒有進行中的專案；點這一段，在編輯框手動輸入")}</p>`}</section>`:""}
    <h4 class="ag-h2 is-end">${ag?"肆":"參"}、 臨時動議</h4><h4 class="ag-h2">${ag?"伍":"肆"}、 散會</h4></div>${ft(3)}</section>`;
  agPageCss(hdt,agRoc(d.date,true));
  return cover+toc+body;
}
/* 列印的頁首頁尾（2026-12-06）：@page agenda 的邊界框每一頁都會印，內容有會議名稱與日期，所以在這裡產生（文字用 CSS 字串跳脫、換行換成空白；用 textContent 放進 <style>）。
   左上「機密文件」章、左下標誌用 SVG 圖（data URL；邊界框不能放 HTML）。封面（:first）只放左下大標誌。紙張大小與邊界在 board.css 的 @page agenda */
const AG_FONT='"TW-Kai Web","TW-Kai Web 2","DFKai-SB","標楷體","BiauKai",serif';   /* 用在列印的頁首頁尾（@page 邊界框）與 kaiLook：跟 board.css 的 .ag-paper 同一串（2026-12-15 起標楷體，見 board.css） */
const agCss=v=>`"${String(v).replace(/[\\"]/g,"\\$&").replace(/[\r\n]+/g," ")}"`;
const agSvgUrl=svg=>`url("data:image/svg+xml,${encodeURIComponent(svg).replace(/[()'"]/g,c=>"%"+c.charCodeAt(0).toString(16))}")`;
/* 列印頁首「機密文件」章的字（2026-12-15，DievE：機密文件也要標楷）：章是邊界框裡的 SVG 圖，圖裡的字用不到網站字檔，沒有標楷體的電腦會變黑體；
   所以直接畫成全字庫正楷體的字形外框（tools/fonts/mk-kai-bold.py 同一套 fontTools，tw-kai-common.woff2，11px、字距 1、基線 13.4，52×19 的框裡置中） */
const AG_STAMP_D="M5.3 10.6Q5.2 10.7 5.1 10.9Q5 11 4.7 11.4Q4.5 11.8 4.3 12Q4 12.2 3.7 12.5Q3.4 12.7 3.2 12.8L3.1 12.9Q3 12.9 3 12.9Q3 12.8 3 12.8L3.2 12.6L3.5 12.3Q3.7 12 3.9 11.8Q4.1 11.5 4.4 11.1Q4.6 10.7 4.8 10.4Q5 10.1 5.2 9.7L5.3 9.4L4.8 9.5Q4.5 9.5 4.4 9.5Q4.2 9.5 4.1 9.5Q3.9 9.5 3.8 9.5Q3.6 9.4 3.6 9.4Q3.5 9.3 3.6 9.3Q3.6 9.2 3.7 9.2L4 9.2Q4.2 9.1 4.5 9.1Q4.8 9 5 9L5.3 8.9L5.3 7.5L5.3 7.1L5.3 6.9Q5.2 6.7 5.2 6.6Q5.2 6.5 5.2 6.4Q5.1 6.2 5.1 6.2Q5 6.1 5 6Q5 6 5.1 5.9Q5.2 5.9 5.3 6Q5.5 6 5.6 6.1Q5.7 6.1 5.9 6.2Q6 6.3 6 6.4Q6 6.5 6 6.6Q5.9 6.7 5.9 6.9Q5.9 7.1 5.8 7.3Q5.8 7.5 5.8 7.7L5.8 8.8Q5.9 8.7 6 8.7Q6.1 8.7 6.2 8.7Q6.3 8.7 6.4 8.8Q6.6 8.9 6.6 9Q6.6 9 6.5 9.1Q6.4 9.1 6.2 9.2L5.8 9.3L5.7 9.9L6.1 10Q6.2 10.1 6.3 10.2Q6.4 10.2 6.5 10.3Q6.6 10.4 6.6 10.6Q6.6 10.7 6.6 10.8Q6.5 10.9 6.4 10.9Q6.4 11 6.3 10.9Q6.2 10.8 6.1 10.7L6 10.5L5.7 10.2L5.7 13.5Q5.7 13.9 5.6 14Q5.6 14.1 5.6 14.2Q5.6 14.2 5.5 14.4Q5.5 14.5 5.4 14.6Q5.3 14.6 5.3 14.6Q5.3 14.6 5.2 14.6Q5.2 14.5 5.1 14.4Q5.1 14.3 5 14.2Q5 14 5 13.9Q4.9 13.8 4.9 13.7Q4.9 13.6 5 13.4Q5 13.2 5.1 13L5.1 12.5Q5.2 12.2 5.2 12ZM7.7 11.4Q7.5 11.5 7.5 11.5Q7.4 11.6 7.3 11.6Q7.2 11.6 7 11.5Q6.9 11.5 6.7 11.4Q6.6 11.4 6.6 11.3Q6.6 11.3 6.6 11.2Q6.7 11.2 6.8 11.2L7.1 11.1Q7.1 11.1 7.5 11L8.4 10.8L9.3 10.6Q9.3 10.4 9.3 10.3L9.1 9.3Q9 8.7 8.9 8.2Q8.8 7.7 8.7 7.2Q8.7 6.6 8.6 6.4Q8.6 6.2 8.5 6Q8.4 5.8 8.4 5.7Q8.3 5.6 8.3 5.5Q8.3 5.5 8.3 5.4Q8.4 5.4 8.5 5.4Q8.6 5.4 8.7 5.4Q8.8 5.5 9 5.5Q9.1 5.6 9.2 5.7Q9.2 5.7 9.2 5.8Q9.2 5.9 9.2 6.1Q9.2 6.3 9.2 6.5V7Q9.2 7.1 9.2 7.4L9.3 8.2Q9.3 8.5 9.4 9.2Q9.6 9.9 9.7 10.2L9.7 10.5Q9.9 10.4 10 10.4L10.4 10.3Q10.5 10.2 10.6 10.2Q10.7 10.2 11 10.3Q11.2 10.3 11.3 10.4Q11.4 10.5 11.4 10.5Q11.4 10.6 11.3 10.7Q11.3 10.7 11.2 10.7L10.8 10.7L10.3 10.8L9.9 10.8L10.1 11.5Q10.3 11.9 10.4 12.1L10.5 12.3Q10.6 12.2 10.7 12.1Q10.8 12 10.8 11.8Q10.9 11.7 11 11.5Q11 11.4 11 11.3Q11 11.1 11.1 11.1Q11.1 11.1 11.2 11.1Q11.3 11.1 11.3 11.2Q11.4 11.2 11.5 11.3Q11.6 11.4 11.7 11.5Q11.7 11.6 11.7 11.7Q11.7 11.7 11.6 11.8Q11.5 11.9 11.3 12.2Q11.1 12.4 11 12.5L10.8 12.8L10.9 13Q11 13.2 11.3 13.4Q11.4 13.6 11.6 13.7Q11.8 13.9 11.9 13.9Q12.1 14 12.2 14Q12.3 14 12.3 13.9Q12.4 13.8 12.4 13.7L12.6 13.3Q12.6 13.1 12.7 12.9L12.7 12.7Q12.7 12.6 12.8 12.6Q12.8 12.6 12.8 12.8L12.8 13Q12.8 13.1 12.8 13.3Q12.8 13.5 12.8 13.8Q12.9 14 12.9 14.2Q12.9 14.4 13 14.5Q13 14.7 13 14.8Q13 14.9 12.9 14.9Q12.8 14.9 12.7 14.9Q12.5 14.9 12.3 14.9Q12.2 14.8 12 14.7Q11.9 14.7 11.7 14.6Q11.6 14.5 11.3 14.2Q11.1 14 10.9 13.8Q10.7 13.6 10.6 13.4L10.4 13.1L10 13.3Q9.8 13.4 9.6 13.5Q9.3 13.6 9.1 13.7Q8.9 13.7 8.8 13.8L8.7 13.8Q8.6 13.8 8.6 13.8Q8.6 13.7 8.7 13.7L8.8 13.6Q8.8 13.6 9 13.5L9.4 13.2Q9.7 13.1 9.9 12.9L10.1 12.7L9.9 12.2Q9.8 12 9.5 11.3L9.4 10.9Q8.9 11 8.8 11.1L8.1 11.3Q8.2 11.3 8.3 11.4Q8.4 11.4 8.4 11.5Q8.4 11.6 8.4 11.6L8.3 11.7L8.2 11.9L8.6 12Q8.7 12 8.9 12.1Q9 12.2 9.1 12.3Q9.1 12.4 9.1 12.5Q9.1 12.7 9 12.7Q8.9 12.8 8.8 12.8Q8.7 12.8 8.7 12.7Q8.6 12.6 8.5 12.5Q8.4 12.4 8.4 12.4L8.1 12.1Q8 12.3 8 12.5Q7.9 12.6 7.7 12.9Q7.5 13.2 7.3 13.4Q7.1 13.6 7 13.7Q6.8 13.8 6.6 13.9L6.5 13.9Q6.4 14 6.4 13.9Q6.3 13.9 6.4 13.9L6.5 13.7L6.7 13.6Q6.9 13.4 7.1 13.2Q7.3 12.9 7.4 12.7Q7.5 12.4 7.6 12.1Q7.6 11.9 7.7 11.7ZM7.8 8.8Q7.7 8.9 7.5 9Q7.4 9 7.3 9.1Q7.1 9.2 7.1 9.2Q7 9.2 7 9.1Q6.9 9.1 6.9 8.9Q6.8 8.7 6.8 8.7Q6.8 8.6 6.9 8.6Q6.9 8.5 7 8.4L7.1 8.2Q7.2 8.2 7.3 7.8Q7.4 7.4 7.4 7.4Q7.5 7.3 7.5 7.1Q7.5 7 7.5 6.9Q7.5 6.8 7.5 6.8Q7.5 6.8 7.6 6.8Q7.6 6.8 7.7 6.8Q7.9 6.9 8 7.1Q8.1 7.2 8.1 7.2Q8.1 7.3 8.1 7.4L7.9 7.6Q7.9 7.7 7.7 8Q7.6 8.4 7.5 8.5Q7.4 8.6 7.5 8.7Q7.5 8.7 7.6 8.7L7.7 8.6L8 8.6L8.1 8.3Q8.2 8.2 8.2 8.1Q8.2 8 8.2 8Q8.2 8 8.3 8Q8.4 8 8.5 8.1Q8.5 8.2 8.6 8.3Q8.7 8.4 8.6 8.5Q8.6 8.5 8.6 8.6Q8.5 8.6 8.3 8.8L7.6 9.8L7.4 10Q7.4 10.1 7.4 10.1Q7.4 10.1 7.5 10.1Q7.5 10.1 7.6 10.1L7.9 10L8.2 9.8L8.1 9.7Q8 9.5 8 9.5Q8 9.5 8.1 9.5Q8.1 9.4 8.1 9.5Q8.2 9.5 8.4 9.5Q8.6 9.6 8.7 9.7Q8.8 9.8 8.8 9.9Q8.8 10 8.8 10.1Q8.8 10.2 8.7 10.3Q8.6 10.3 8.6 10.3Q8.4 10.3 8.4 10.2L8.3 10Q8.1 10.1 8 10.2Q7.8 10.2 7.8 10.3L7.5 10.4Q7.3 10.5 7.2 10.6Q7.1 10.7 7.1 10.7Q7 10.7 6.9 10.6Q6.8 10.5 6.8 10.4Q6.8 10.3 6.8 10.2Q6.8 10.2 6.9 10.2Q7 10.1 7 10Q7.1 10 7.2 9.8Q7.3 9.7 7.6 9.2ZM11.1 9.1 11 8.9Q11 8.8 11 8.8Q11 8.7 11.1 8.7Q11.2 8.8 11.3 8.8Q11.4 8.8 11.5 8.9Q11.6 9 11.7 9.1Q11.8 9.2 11.8 9.3Q11.8 9.4 11.8 9.5Q11.8 9.6 11.7 9.6Q11.7 9.7 11.6 9.7Q11.5 9.7 11.5 9.7Q11.4 9.7 11.3 9.5L11.2 9.3L10.6 9.6Q10.4 9.6 10.3 9.7L10.2 9.8Q10.1 9.9 10 9.9Q10 9.9 9.9 9.8Q9.8 9.8 9.8 9.6Q9.7 9.5 9.7 9.5Q9.7 9.5 9.8 9.4Q9.9 9.4 9.9 9.3L10.1 9.1L10.4 8.7L10.7 8.3Q10.4 8.3 10.4 8.4Q10.3 8.4 10.2 8.4L10 8.5Q9.9 8.5 9.8 8.5Q9.8 8.5 9.7 8.4Q9.6 8.3 9.6 8.2Q9.6 8.1 9.6 8Q9.6 8 9.7 7.9Q9.8 7.8 9.9 7.6Q10 7.4 10.1 7.3L10.2 6.9Q10.3 6.8 10.3 6.7Q10.3 6.6 10.3 6.5Q10.3 6.3 10.3 6.3Q10.4 6.2 10.4 6.2Q10.5 6.2 10.6 6.3Q10.7 6.4 10.8 6.5Q11 6.6 11 6.7Q11 6.7 10.9 6.8Q10.8 6.9 10.7 7.1L10.4 7.5Q10.3 7.8 10.3 7.9Q10.2 8 10.3 8Q10.3 8.1 10.3 8.1Q10.4 8.1 10.5 8L10.9 8L11.1 7.7Q11.1 7.6 11.1 7.5L11.2 7.4Q11.2 7.2 11.2 7.2Q11.2 7.2 11.3 7.2Q11.3 7.2 11.4 7.2Q11.5 7.3 11.6 7.4Q11.7 7.6 11.7 7.6Q11.7 7.7 11.6 7.8Q11.4 7.9 11.4 7.9L10.4 9.2Q10.3 9.4 10.3 9.4Q10.3 9.4 10.4 9.4L10.7 9.3ZM12.7 10.8Q12.6 11 12.5 11Q12.4 11 12.2 10.9Q12.1 10.9 11.9 10.6L11.6 10.3Q11.5 10.2 11.5 10.1Q11.5 10 11.5 10Q11.5 10 11.6 10Q11.8 10 12 10.1Q12.2 10.1 12.4 10.2Q12.6 10.3 12.7 10.4Q12.8 10.5 12.7 10.6Q12.7 10.8 12.7 10.8ZM18.9 10.4Q18.7 10.3 18.7 10.1Q18.6 10 18.5 9.7Q18.4 9.4 18.3 9.3Q18.3 9.1 18.2 9Q18.2 8.9 18.2 8.9Q18.2 8.8 18.3 8.8Q18.4 8.8 18.5 8.9Q18.6 9 18.7 9Q18.7 9 18.7 9.1Q18.7 9.2 18.8 9.4Q18.8 9.6 18.9 9.7Q19 9.8 19 9.9L19.2 10.1L19.6 9.7Q19.8 9.6 20.1 9.3Q20.4 8.9 20.6 8.7Q20.7 8.5 20.8 8.4Q20.9 8.2 20.9 8Q21 7.8 21 7.8Q21 7.7 21.1 7.7Q21.1 7.7 21.2 7.7Q21.3 7.8 21.4 7.9Q21.5 7.9 21.6 8Q21.7 8.1 21.8 8.3Q21.8 8.4 21.8 8.4Q21.8 8.5 21.6 8.6Q21.5 8.7 21.4 8.8L20.7 9.5Q20.4 9.8 19.8 10.3L19.7 10.5Q19.9 10.6 20.1 10.6Q20.3 10.7 20.8 10.7Q21.3 10.7 21.5 10.6Q21.7 10.4 21.7 10.4Q21.7 10.3 21.6 10.1L21.6 9.8L21.5 9.6Q21.4 9.5 21.5 9.5Q21.5 9.5 21.6 9.6L21.9 9.8L22.2 10.1Q22.4 10.2 22.5 10.3Q22.7 10.4 22.8 10.5Q22.8 10.5 22.8 10.6Q22.9 10.7 22.8 10.8Q22.8 10.9 22.5 11Q22.3 11.1 21.9 11.2Q21.6 11.3 21.2 11.3Q20.6 11.3 20.2 11.2Q19.7 11.1 19.6 11L19.3 10.8Q18.9 11.1 18.5 11.4Q18.2 11.6 17.8 11.9Q17.3 12.1 16.9 12.3Q16.6 12.4 16.3 12.5L15.8 12.6Q15.7 12.6 15.7 12.6Q15.7 12.5 15.8 12.5L16.2 12.3L16.7 12Q17 11.8 17.6 11.5Q18.1 11.1 18.3 10.9ZM16.8 9.9 17.1 9.4 17.3 9Q17.4 8.9 17.4 9Q17.5 9 17.5 9.1Q17.6 9.3 17.6 9.4Q17.6 9.6 17.5 9.9Q17.5 10.1 17.3 10.4Q17.2 10.6 17 10.7Q16.9 10.8 16.8 10.8Q16.7 10.8 16.6 10.7Q16.5 10.6 16.5 10.4Q16.5 10.2 16.6 10.1ZM18.1 13.9 19.8 13.8 19.8 12.6Q19.8 12.3 19.8 12.1Q19.8 11.9 19.8 11.7L19.7 11.6Q19.6 11.5 19.7 11.4Q19.7 11.4 19.8 11.4Q19.9 11.4 20.2 11.5Q20.4 11.6 20.5 11.6Q20.6 11.7 20.6 11.8Q20.6 11.8 20.5 12Q20.5 12 20.5 12.2Q20.4 12.3 20.4 12.5L20.4 13.7L22.1 13.6L22.1 12.9V12.7Q22.1 12.6 22 12.4Q22 12.3 22 12.2Q22 12.1 22 12.1Q22 12 22.2 12.1Q22.3 12.1 22.5 12.2Q22.8 12.3 22.9 12.4Q23 12.5 23 12.5Q23 12.6 22.9 12.7Q22.9 12.8 22.9 12.9Q22.8 13 22.8 13.1Q22.8 13.2 22.8 13.3L22.7 14.1Q22.7 14.2 22.6 14.4Q22.5 14.6 22.5 14.6Q22.4 14.7 22.3 14.7Q22.3 14.7 22.2 14.6Q22.1 14.6 22.1 14.5Q22.1 14.4 22.1 14.3L22.1 13.9L19.4 14.3Q19 14.4 18.8 14.4Q18.7 14.5 18.3 14.6Q18 14.7 17.9 14.7Q17.8 14.8 17.7 14.8Q17.7 14.8 17.6 14.7Q17.6 14.7 17.4 14.6Q17.3 14.4 17.3 14.3Q17.3 14.2 17.3 14.1Q17.3 14.1 17.4 14Q17.5 13.9 17.6 13.6Q17.7 13.4 17.7 13.3Q17.8 13.2 17.8 13Q17.8 12.8 17.8 12.7L17.7 12.4Q17.7 12.3 17.7 12.3Q17.7 12.2 17.9 12.2Q18 12.3 18.2 12.4Q18.4 12.5 18.5 12.6Q18.6 12.8 18.6 12.9Q18.6 12.9 18.5 13Q18.4 13 18.4 13.2Q18.3 13.3 18.3 13.4ZM19.4 8.7 19 8.2Q19 8.1 18.9 8Q18.9 7.9 18.9 7.9Q19 7.9 19.1 7.9Q19.2 7.9 19.5 8Q19.8 8.1 19.9 8.2Q20 8.3 20 8.4Q20.1 8.6 20 8.8Q20 8.9 19.9 9Q19.8 9 19.7 8.9Q19.5 8.9 19.4 8.7ZM23.3 9.9 22.6 9.3 22.3 9Q22.2 8.9 22.2 8.9Q22.2 8.8 22.3 8.8Q22.5 8.9 22.9 9Q23.3 9.1 23.4 9.1Q23.5 9.2 23.6 9.2Q23.8 9.3 23.8 9.4Q23.9 9.4 24 9.5Q24 9.6 24 9.8Q24 10 24 10Q23.9 10.1 23.8 10.2Q23.7 10.2 23.6 10.1Q23.4 10 23.3 9.9ZM20.2 7 20 6.9Q20 6.8 19.9 6.7L19.7 6.4L19.5 5.9Q19.4 5.8 19.4 5.8Q19.4 5.7 19.5 5.7Q19.5 5.6 19.6 5.6Q19.8 5.7 20.1 5.8Q20.4 6 20.5 6.1Q20.6 6.3 20.6 6.5Q20.6 6.7 20.6 6.8L20.5 6.9L22.2 6.7Q22.8 6.6 23 6.6Q23.1 6.6 23.2 6.6Q23.3 6.6 23.4 6.6Q23.5 6.7 23.8 7Q24.1 7.3 24.2 7.4Q24.3 7.5 24.3 7.6Q24.3 7.6 24.2 7.7Q24.2 7.7 24.1 7.7Q24 7.7 23.5 7.9Q23.1 7.9 23 8L22.6 8.1Q22.5 8.1 22.5 8.1Q22.5 8.1 22.6 7.9L22.8 7.6Q22.9 7.3 23 7.2Q23 7.2 23 7.1Q22.9 7.1 22.7 7.1L22.1 7.1L20.6 7.3L18.4 7.5L17.7 7.6L17.3 7.6Q17.3 7.7 17.3 7.8Q17.3 7.9 17.1 8.2Q17 8.4 16.9 8.5Q16.8 8.6 16.7 8.7Q16.6 8.8 16.5 8.8Q16.4 8.8 16.3 8.7Q16.3 8.6 16.2 8.4Q16.2 8.2 16.3 8.1Q16.3 8.1 16.5 7.8L16.7 7.4Q16.9 7.1 16.9 7.1L17 6.8Q17.1 6.6 17.1 6.6Q17.2 6.6 17.3 6.7L17.4 7.2L18.5 7.1ZM31.2 11.8Q30.9 11.5 30.8 11.4Q30.7 11.2 30.4 10.9Q30.1 10.6 29.9 10.5L29.5 10.2Q29.4 10.1 29.3 10.1Q29.2 10 29 10Q28.9 10 28.9 10Q28.9 10 28.9 9.9Q28.9 9.9 29 9.8Q29 9.8 29.2 9.8Q29.3 9.8 29.4 9.8L29.6 9.8Q29.6 9.9 29.8 10Q30 10.1 30.2 10.2Q30.3 10.3 30.5 10.5L31.1 11L31.5 11.4L31.9 10.9Q32 10.7 32.2 10.3Q32.4 9.9 32.5 9.5Q32.5 9.1 32.5 8.9L32.5 8.6Q31.8 8.7 31.6 8.7Q31.3 8.7 30.4 8.9Q29.5 9 29.2 9.1Q28.8 9.2 28.7 9.2Q28.5 9.2 28.3 9.2Q28.2 9.1 28 9Q27.9 9 27.9 8.9Q27.9 8.8 27.9 8.8Q27.9 8.8 28 8.7L28.3 8.7L28.4 8.7Q28.7 8.7 29.5 8.6L31 8.3L31.4 8.3Q31.3 8.2 31.3 8.2Q31.2 8.1 31.1 8Q30.9 7.8 30.7 7.5L30.4 6.9L30.3 6.7Q30.3 6.7 30.4 6.7Q30.4 6.6 30.5 6.6L30.7 6.7Q30.8 6.7 31.1 6.8Q31.4 7 31.5 7.1Q31.7 7.2 31.8 7.3Q31.8 7.5 31.8 7.7Q31.8 7.9 31.8 8L31.7 8.2L33.2 8Q33.6 7.9 33.9 7.9Q34.1 7.8 34.2 7.8Q34.3 7.8 34.5 7.9Q34.8 8 35 8.1Q35.1 8.2 35.1 8.3Q35.1 8.4 35.1 8.4Q35 8.4 34.9 8.4Q34.8 8.5 34.6 8.5Q34.5 8.5 34.1 8.5Q33.7 8.5 33.5 8.5L32.9 8.6Q33 8.7 33.2 8.8Q33.4 8.9 33.4 9Q33.5 9.1 33.5 9.2Q33.5 9.2 33.4 9.3L33.3 9.4Q33.3 9.5 33.2 9.7L33 10.2Q32.6 11 32.5 11.2L32.1 11.8Q32.4 12.1 32.7 12.3Q33.1 12.6 33.5 12.8Q33.9 13.1 34.6 13.3Q35.2 13.6 35.7 13.7L36.5 14L36.7 14.1Q36.8 14.1 36.8 14.2Q36.8 14.3 36.7 14.3L36.6 14.3Q36.3 14.3 35.5 14.4Q34.6 14.5 34.4 14.5Q34.1 14.5 33.8 14.4Q33.6 14.3 33.4 14.1Q33.2 14 32.9 13.7Q32.6 13.4 32 12.7L31.6 12.3Q31.2 12.7 30.9 13Q30.5 13.2 30 13.5Q29.5 13.7 28.9 13.9Q28.3 14 27.9 14Q27.6 14 27.5 14L27.3 14Q27.2 14 27.2 13.9Q27.2 13.9 27.3 13.8L27.6 13.8Q27.9 13.7 28.4 13.6Q28.9 13.4 29.5 13.1Q30.2 12.7 30.6 12.3ZM41.6 8.9Q41.7 9 41.8 9Q41.9 9.1 41.9 9.2Q42 9.2 42 9.3Q42 9.4 41.9 9.6Q41.9 9.6 41.9 9.8Q41.9 9.9 41.9 10.2Q41.9 10.4 41.9 10.6L41.8 13.1L41.8 13.9Q41.8 14 41.7 14.1Q41.7 14.1 41.7 14.3Q41.6 14.4 41.6 14.5Q41.5 14.5 41.4 14.5Q41.4 14.5 41.3 14.4Q41.2 14.4 41.2 14.3Q41.2 14.1 41.1 14L41 13.8Q41 13.7 41 13.6Q41 13.6 41.1 13.4L41.2 13Q41.2 12.8 41.2 12.6Q41.3 12.4 41.3 12.1Q41.3 11.8 41.4 11.5Q41.4 11.2 41.4 10.8Q41.4 10.3 41.4 10.1Q41.4 9.9 41.4 9.7Q41.4 9.4 41.4 9.4L41.3 9.2L41 9.6Q40.9 9.8 40.7 10Q40.5 10.2 40.3 10.4Q40.1 10.6 39.9 10.7Q39.7 10.8 39.6 10.9L39.4 11Q39.3 11.1 39.3 11Q39.2 11 39.3 10.9L39.4 10.7Q39.7 10.5 39.9 10.3Q40 10.1 40.3 9.7Q40.6 9.4 40.8 9.1Q41 8.8 41.1 8.5Q41.3 8.2 41.5 7.8Q41.7 7.3 41.8 7.2Q41.9 7 41.9 6.8L41.9 6.5Q42 6.4 42 6.3Q42 6.2 42 6.2Q42 6.1 42.1 6.1Q42.1 6.1 42.3 6.2Q42.4 6.2 42.6 6.4Q42.7 6.5 42.8 6.6Q42.9 6.7 42.8 6.8Q42.8 6.8 42.7 6.9Q42.6 7 42.6 7.1Q42.5 7.2 42.3 7.6Q42.1 8 41.9 8.3L41.7 8.7ZM45.2 10.6V9L44.7 9Q44.4 9.1 44.2 9.1Q43.9 9.1 43.8 9L43.6 8.9Q43.4 9.3 43.2 9.4Q43.1 9.6 43 9.6L42.7 9.9Q42.6 10 42.6 10Q42.5 9.9 42.6 9.8L42.7 9.6Q42.8 9.5 42.9 9.2Q43.1 8.9 43.2 8.7Q43.3 8.5 43.4 8.2Q43.4 8 43.5 7.8L43.5 7.6Q43.5 7.5 43.5 7.4Q43.5 7.2 43.6 7.2Q43.6 7.2 43.7 7.2Q43.7 7.1 43.8 7.2L44 7.3Q44.1 7.3 44.3 7.4Q44.4 7.5 44.4 7.6Q44.4 7.6 44.4 7.7L44.2 7.9Q44.2 7.9 44.1 8.1L43.9 8.4L43.7 8.7L44.4 8.6Q44.7 8.6 44.7 8.6L45.2 8.5L45.2 6.8Q45.2 6.5 45.1 6.3Q45.1 6 45 5.9Q45 5.7 45 5.6Q45 5.6 45 5.5Q45.1 5.5 45.2 5.5Q45.2 5.5 45.4 5.6L45.7 5.6Q45.8 5.7 45.9 5.8Q46 5.8 46 5.9Q46 6 46 6.2Q45.9 6.3 45.9 6.5Q45.9 6.7 45.8 7L45.8 8.4Q46.2 8.3 46.3 8.3Q46.5 8.2 46.7 8.2Q46.9 8.1 47 8.1Q47.1 8.1 47.2 8.2Q47.4 8.2 47.5 8.3Q47.5 8.3 47.6 8.4Q47.6 8.5 47.6 8.5Q47.5 8.5 47.4 8.6Q47.3 8.6 47 8.7L45.8 8.9L45.8 10.5L46.9 10.3Q47.1 10.3 47.4 10.3Q47.7 10.2 47.9 10.2Q48 10.2 48.1 10.2Q48.3 10.3 48.4 10.4Q48.5 10.4 48.7 10.5Q48.8 10.6 48.8 10.6Q48.8 10.7 48.7 10.7Q48.7 10.8 48.6 10.8Q48.5 10.8 48.2 10.8L47.5 10.9L46.6 10.9L45.8 11L45.8 12.7Q45.8 13 45.7 13.5Q45.7 13.9 45.7 14L45.6 14.5Q45.6 14.8 45.5 14.9Q45.4 15.1 45.4 15Q45.3 15 45.3 14.9Q45.2 14.8 45.2 14.6L45.2 13.8Q45.1 13.4 45.2 12.9L45.2 11.1L43.8 11.3Q43.5 11.3 43.4 11.4Q43.2 11.4 43.2 11.4Q43 11.4 42.8 11.4Q42.7 11.3 42.5 11.2Q42.4 11.1 42.4 11Q42.4 11 42.5 11L42.7 10.9Z";
const AG_STAMP=`<svg xmlns="http://www.w3.org/2000/svg" width="52" height="19" viewBox="0 0 52 19"><rect x=".5" y=".5" width="51" height="18" rx="2.5" fill="none" stroke="#c00000" stroke-width="1"/><path fill="#c00000" d="${AG_STAMP_D}"/></svg>`;
function agPageCss(line,date){
  let st=document.getElementById("agPageCss");if(!st){st=document.createElement("style");st.id="agPageCss";document.head.appendChild(st)}
  const logo=w=>agSvgUrl(suLogoColor("南臺科大學生會").replace("<svg ",`<svg width="${w}" height="${Math.round(w*186/547)}" `));   /* 標誌的 viewBox 547×186；寬度用 px（1pt＝4/3px） */
  const stamp=agSvgUrl(AG_STAMP);
  const css=`@page agenda{
  @top-left{content:${stamp};vertical-align:top;padding-top:26pt}
  @top-right{content:${agCss(line)} "\\A" ${agCss(date)};white-space:pre;text-align:right;vertical-align:top;padding-top:26pt;font:500 9pt/1.4 ${AG_FONT};color:#5d5d66}
  @bottom-center{content:"- " counter(page) " -";vertical-align:top;padding-top:10pt;font:9pt ${AG_FONT};letter-spacing:.1em;color:#5d5d66}
  @bottom-left{content:${logo(71)};vertical-align:bottom;padding:0 0 20pt}}
@page agenda:first{@top-left{content:none}@top-right{content:none}@bottom-center{content:none}@bottom-left{content:${logo(97)};padding:0 0 26pt}}`;
  if(st.textContent!==css)st.textContent=css;
}
/* 直接做成 PDF 檔（2026-12-25，存到雲端用）：內文、樣式、換頁跟「存成 PDF」同一份（pdf.js 把列印樣式打開來排，紙張與邊界同 board.css 的 @page agenda）。
   頁首頁尾列印時是上面 agPageCss 的邊界框，程式拿不到，所以照同樣的位置、字級、顏色在這裡給（單位 pt；改的時候兩邊一起改，tools/tests/agcloud2.js 會比對） */
async function agPdfBlob(){
  const d=AG.doc,html=agDocHTML(),M=await storeModLoad("pdf.js","board-pdf-ready","BoardPdf"),P={w:595.32,h:841.92,t:64,r:42,b:56,l:42},F=AG_FONT.replace(/"/g,"'"),one=s=>esc(String(s).replace(/[\r\n]+/g," "));
  const logo=(px,bottom)=>{const h=Math.round(px*186/547)*.75;return {svg:suLogoColor("南臺科大學生會"),x:P.l,y:P.h-bottom-h,w:px*.75,h}};
  const top=`<div style="position:absolute;right:${P.r}pt;top:26pt;white-space:pre;text-align:right;font:500 9pt/1.4 ${F};color:#5d5d66">${one(agHdt(d))}\n${one(agRoc(d.date,true))}</div>`;
  const no=n=>`<div style="position:absolute;left:0;right:0;top:${P.h-P.b+10}pt;text-align:center;font:9pt ${F};letter-spacing:.1em;color:#5d5d66">- ${n} -</div>`;
  return M.make({title:agFileName(d),body:"ag-open",sheet:".ag-sheet",page:P,
    html:`<div id="agOv" data-mode="agenda"><div class="ag-scroll"><div class="ag-wrap"><div class="ag-center"><article class="md-doc ag-paper" id="agDoc">${html}</article></div></div></div></div>`,
    deco:n=>n===1?{art:[logo(97,26)]}:{html:top+no(n),art:[{svg:AG_STAMP,x:P.l,y:26,w:39,h:14.25},logo(71,20)]}});
}
/* 編輯頁（2026-11-23 照 DievE 畫的排版）：最左窄欄＝會議（一張收納卡片，agDaysHTML）與部門（點一個部門＝加進文件並選到那一段，已在文件裡的＝跳到那一段），中間白紙，
   編輯欄（#agRight）上下兩塊：文字備註（選到那一段的純文字記錄，印在紙上該段的紅字「記錄」）、卡片編輯（要報告的卡片、改部門卡片的「會議報告事項」）；
   點哪一塊哪一塊放大、另一塊縮小（#agRight 的 data-focus，flex-grow 平滑過渡）。手機上部門順序收成一列標題，會議卡片在它上面。 */
/* 會議：一張收納卡片（2026-12-28，DievE：日期直接擺出來太暴力，用收納卡片來選）。平常只有現在這一場；點了往下打開，今天、其他每一場由新到舊一場一列，選了就換過去、收起來。
   日期右邊寫第幾次（封面的會議名稱去掉「行政會議」）；離今天半年以上的才帶年份（跨年那幾週不帶）。AG.days＝打開著 */
function agDaysHTML(){
  const td=today(),cur=AG.doc.date,all=new Map((state.agendas||[]).map(a=>[String(a.date),a]));all.set(cur,AG.doc);all.delete(td);   /* 今天那場（存過也一樣）只由「今天」代表；現在這一場還沒存過也列出來 */
  const day=d=>fmt(d).slice(d>addDays(td,-180)&&d<addDays(td,180)?5:0),txt=d=>d===td?["今天",day(d)]:[day(d),agTitle(all.get(d)).replace(/行政會議$/,"")];
  const row=d=>{const [a,b]=txt(d);return `<button type="button" class="ag-dp ag-md" data-md-pick="${d===td?"":esc(d)}" aria-pressed="${d===cur}"><span class="ag-dn">${esc(a)}</span><span class="ag-tr">${esc(b)}</span></button>`},[a,b]=txt(cur);
  return `<div class="ag-mt${AG.days?" is-open":""}"><button type="button" class="ag-mb" data-ag-mt aria-expanded="${!!AG.days}" aria-controls="agPast"><span class="ag-ml">會議</span><span class="ag-mv">${esc(a)}</span><span class="ag-tr">${esc(b)}</span><span class="ev-chev" aria-hidden="true">▾</span></button>
    <div class="ag-mw"><div class="ag-ms" id="agPast" role="group" aria-label="選一場會議">${[td,...[...all.keys()].sort().reverse()].map(row).join("")}</div></div></div>`;
}
/* 打開、收起：只換 class（有過渡），不重畫；打開時捲到現在這一場 */
function agDays(on){
  AG.days=on;const m=$("#agLeft .ag-mt");if(!m)return;
  void m.offsetHeight;m.classList.toggle("is-open",on);m.querySelector(".ag-mb").setAttribute("aria-expanded",on);   /* 剛重畫過也要有過渡：先讓瀏覽器排版一次 */
  const l=m.querySelector(".ag-ms"),c=on&&l.querySelector("[aria-pressed=true]");if(c)l.scrollTop=c.offsetTop+(c.offsetHeight-parseFloat(getComputedStyle(l).maxHeight))/2;   /* 還在展開，高度先照展開後的算 */
}
const agTg=(label)=>`<button type="button" class="ag-tg" data-ag-tg><span class="ag-tgt">${label}</span><span class="ev-chev" aria-hidden="true">▾</span></button>`;
function agLeftHTML(){
  const list=agList(AG.doc),miss=list.filter(agEmpty).length,pres=agPresOn(AG.doc);
  const grip=`<svg class="ag-grip" viewBox="0 0 8 14" aria-hidden="true"><circle cx="2" cy="2" r="1.2"/><circle cx="6" cy="2" r="1.2"/><circle cx="2" cy="7" r="1.2"/><circle cx="6" cy="7" r="1.2"/><circle cx="2" cy="12" r="1.2"/><circle cx="6" cy="12" r="1.2"/></svg>`;
  return agDaysHTML()+agTg(`報告順序<span class="ag-tgn">${miss?`${miss} 個部門沒交`:"都交了"}</span>`)+`<div class="ag-tb"><div class="ag-tbi">
    <span class="md-lab ag-ol"><b>報告順序</b><span>拖曳調整</span></span><div class="ag-chips">${list.map((it,i)=>`<button type="button" class="ag-dp${agEmpty(it)?" is-alert":""}" data-md-sel="${esc(it.dept)}" aria-pressed="${it.dept===AG.sel}"><span class="ag-no num">${i+1}</span><span class="ag-dn">${esc(it.deptName)}</span>${agEmpty(it)?'<span class="ag-miss">未交</span>':""}${grip}</button>`).join("")}</div>
    ${AG.mode!=="minutes"?`<button type="button" class="ag-dp ag-trk" data-ag-trk aria-pressed="${AG.sel===AG_TRK}"><span class="ag-dn">專案追蹤</span><span class="ag-tr">${AG.doc.track!=null?"已手動改":"自動"}</span></button>`:""}
    <div class="ag-pres${pres?" on":""}"><span class="ag-pres-t" id="agPresT">會長室報告</span><button type="button" class="sw${pres?" on":""}" role="switch" aria-checked="${pres}" aria-labelledby="agPresT" data-ag-pres><i></i></button></div>
  </div></div>`;
}
/* 專案追蹤的編輯框：印在紙上的文字（一行一個專案）；清空＝改回自動（活動部進行中的專案） */
const agTrkHTML=()=>`<textarea class="ag-rec ag-tx" id="agTrk" maxlength="2000" aria-label="專案追蹤" placeholder="一行一個專案。清空就改回自動帶入活動部進行中的專案">${esc(AG.doc.track!=null?AG.doc.track:agTrkAuto())}</textarea>`;
/* 編輯欄兩塊：標題旁寫現在是哪個部門，內容照選到的那一段畫 */
function agNoteHTML(it){
  if(!it)return `<p class="sub">點左邊的部門，或點中間文件裡的一段，這裡就能編輯那個部門的內容。</p>`;
  const fsOk=fsMode()&&deptSourceOf(it.dept)==="firestore",extra=it.extra||[],d=esc(it.dept);
  if(AG.mode!=="minutes")   /* 會議資料（合併議程）：編輯欄只有一塊編輯區＝這個部門印在紙上的文字（2026-12-07 DievE：右邊只要刷新鈕跟編輯區——當時編輯欄在右邊，2026-12-08 起在中間；換成最新週報＝標題列的「刷新」） */
    return `<textarea class="ag-rec ag-tx" id="agTx" data-agd="${d}" maxlength="6000" aria-label="${esc(it.deptName)}的報告文字" placeholder="${esc(it.deptName)}還沒有報告文字，可以在這裡直接輸入或貼上">${esc(it.text||"")}</textarea>`;
  return `<label class="ag-fl">${esc(it.deptName)}的記錄</label><textarea class="ag-rec" id="agRec" data-agd="${d}" maxlength="2000" rows="4" placeholder="會議中的純文字記錄（複製文字時帶出）">${esc(it.rec||"")}</textarea>
    <label class="ag-fl">臨時項目</label>
    ${extra.map((y,j)=>`<div class="ag-xi"><input class="ag-rec ag-one" data-agx="title" data-j="${j}" data-agd="${d}" maxlength="100" value="${esc(y.title||"")}" placeholder="臨時項目名稱"><button type="button" class="wk-d" data-md-xdel="${d}" data-j="${j}" aria-label="刪除臨時項目">刪除</button><textarea class="ag-rec" data-agx="note" data-j="${j}" data-agd="${d}" maxlength="1000" rows="2" placeholder="內容">${esc(y.note||"")}</textarea></div>`).join("")}
    <div class="ag-btns"><button type="button" class="wk-d" data-md-xadd="${d}">＋ 新增臨時項目</button></div>
    <label class="ag-fl">送到部門</label>
    <div class="ag-send"><button type="button" class="wk-d" data-md-send="${d}"${fsOk&&!agEmpty(it)?"":" disabled"}>送到部門等待合併</button><span class="sub">${it.sentAt?`上次送出 ${esc(it.sentAt.slice(5,16))}（${it.sentN||0} 項）`:(fsOk?"把結論與臨時項目送給部門，由部門合併進卡片":"這個部門還在舊資料，不能送")}</span></div>`;
}
/* 卡片編輯：點到的那一張卡的每個欄位都能改（事項名稱、狀態、母議題、說明、時間標記、專員、標籤、連結、結論）；改的是文件上的內容，不會改到部門的卡片 */
const AGF2=[["name","事項名稱","one",100],["par","母議題","one",100],["desc","說明","area",3000,5],["times","時間標記（一行一個）","area",1000,3],["staff","專員","one",200],["labels","標籤","one",200],["links","連結名稱（一行一個）","area",500,2]];
function agCardBodyHTML(it){
  const e=it&&AG.card?agEvs(it.dept).find(x=>x.id===AG.card):null;
  if(!e)return `<p class="sub">${it&&!agEvs(it.dept).length?`${esc(it.deptName)}沒有要報告的卡片。`:"點中間文件裡的某一項報告事項，這裡就能改那一張卡片的所有內容。"}</p>`;
  const c=agCardView(it,e),d=esc(it.dept),id=esc(e.id),f=(k,l,t,m,r)=>`<div class="ag-f ag-f-${k}"><label class="ag-fl">${l}</label>${t==="one"?`<input class="ag-rec ag-one" data-agk="${k}"`:`<textarea class="ag-rec" rows="${r}" data-agk="${k}"`}${` data-agd="${d}" data-ev="${id}" maxlength="${m}"`}${t==="one"?` value="${esc(c[k])}">`:`>${esc(c[k])}</textarea>`}</div>`;
  const g=k=>AGF2.filter(x=>x[0]===k).map(x=>f(...x))[0];
  return `<div class="ag-form">${g("name")}
    <div class="ag-f"><label class="ag-fl">狀態</label><div class="wk-depts ag-seg">${["ok","go","stall"].map(k=>`<button type="button" class="wk-d" data-agst="${k}" aria-pressed="${c.stk===k}">${EV_ST[k]}</button>`).join("")}</div></div>
    ${g("par")}${g("desc")}${g("times")}
    <div class="ag-row2">${g("staff")}${g("labels")}</div>${g("links")}
    <div class="ag-f"><label class="ag-fl">結論</label><textarea class="ag-rec" id="agCc" data-agd="${d}" data-ev="${id}" maxlength="1000" rows="3" placeholder="這一項的結論">${esc((it.notes||{})[e.id]||"")}</textarea></div>
    <div class="ag-btns"><button type="button" class="wk-d" data-agreset${c.edited?"":" disabled"}>還原成部門卡片原本的內容</button></div>
    <p class="sub">這裡改的是文件上的內容，不會改到部門的卡片。</p></div>`;
}
function agRenderTools(){
  const list=agList(AG.doc),trk=AG.sel===AG_TRK&&AG.mode!=="minutes",it=trk?null:list.find(i=>i.dept===AG.sel)||list[0];AG.sel=trk?AG_TRK:it?it.dept:"";   /* 先定好選到哪個部門，左欄一打開就畫得出反白 */
  const l=$("#agLeft");if(l&&!l.querySelector(".is-drag")){const y=($("#agPast")||{}).scrollTop;l.innerHTML=agLeftHTML();if(y)$("#agPast").scrollTop=y}
  $("#agNoteD").textContent=trk?"專案追蹤":it?it.deptName:"";$("#agCardD").textContent=it?it.deptName:"";
  const typing=b=>document.activeElement&&document.activeElement.closest&&document.activeElement.closest(b);   /* 正在打字就不重畫（游標才不會跳） */
  const at=AG.doc.date+"|"+AG.sel;   /* 框裡是哪一天、哪個部門：文件換到別天、別的部門時一定重畫，不然接著打會寫到別的地方 */
  if(!typing("#agNoteBody")||at!==AG.boxAt){AG.boxAt=at;$("#agNoteBody").innerHTML=trk?agTrkHTML():agNoteHTML(it);const t=$("#agTx,#agTrk");AG.box=t?t.value:null;AG.ime=false}
  else agBoxSync(it);
  if(!typing("#agCardBody"))$("#agCardBody").innerHTML=agCardBodyHTML(it);
}
/* 游標在框裡時文件換了新的（連上後重讀、別人改的）：框裡的字跟著換，游標留在原位；不換的話，接著打一個字就把舊的整段蓋回去。
   AG.box＝框裡的字上一次跟文件一樣時的樣子（剛清空＝null）：框裡有還沒收進文件的字、正在選字（注音）時不換；剛清空的不拿自動帶入的填回來，別人寫的才換 */
function agBoxSync(it){
  const t=document.activeElement,a=t.value,trk=t.id==="agTrk";if(!(trk||t.id==="agTx"&&it&&t.dataset.agd===it.dept)||AG.ime||(AG.box===null?a.trim()||(trk?AG.doc.track==null:it.auto):a!==AG.box))return;
  const b=String(trk?AG.doc.track!=null?AG.doc.track:agTrkAuto():it.text||"").replace(/\r\n?/g,"\n");if(a===b)return;
  let p=0,q=0;const n=Math.min(a.length,b.length);while(p<n&&a[p]===b[p])p++;while(q<n-p&&a[a.length-1-q]===b[b.length-1-q])q++;   /* 前後沒變的字數：游標在前段就不動，在後段就跟著往後移 */
  const at=c=>c<=p&&c<a.length?c:a.length-c<=q?b.length-(a.length-c):Math.min(c,b.length),s=at(t.selectionStart),e=at(t.selectionEnd);
  t.value=AG.box=b;t.setSelectionRange(s,e);
}
["compositionstart","compositionend"].forEach(k=>document.addEventListener(k,e=>{if(e.target.matches&&e.target.matches("#agTx,#agTrk"))AG.ime=k==="compositionstart"}));
function agSelect(dept,scroll){
  if(!dept)return;const same=dept===AG.sel;AG.sel=dept;if(!same)AG.card="";
  document.querySelectorAll("#agDoc .md-sec[data-md]").forEach(x=>x.classList.toggle("is-sel",x.dataset.md===dept));
  if(!same){agRenderTools();agLiveBeat()}   /* 告訴別人自己換到哪一段 */
  if(scroll){const el=$(`#agDoc [data-md="${CSS.escape(dept)}"]`);if(el)el.scrollIntoView({behavior:reduceMotion()?"auto":"smooth",block:"start"})}
}
/* 點紙上的某一項：選到那一部門那一張，編輯欄的「卡片編輯」放大；點紙上別處＝回到那個部門的文字備註 */
function agPick(dept,id){
  if(AG.mode!=="minutes")id="";   /* 會議資料（合併議程）不編輯單張卡片 */
  AG.sel=dept;AG.card=id||"";
  document.querySelectorAll("#agDoc .md-sec[data-md]").forEach(x=>x.classList.toggle("is-sel",x.dataset.md===dept));
  document.querySelectorAll("#agDoc [data-agc]").forEach(x=>x.classList.toggle("is-sel",!!id&&x.dataset.agc===id&&x.closest("[data-md]").dataset.md===dept));
  agRenderTools();agFocus(id?"card":"note");
}
/* 編輯欄兩塊：點哪一塊哪一塊放大 */
function agFocus(rb){const r=$("#agRight");if(r&&rb&&r.dataset.focus!==rb)r.dataset.focus=rb}
/* 「會議資料」那一頁的入口（2026-12-07 DievE 從四版挑 A；看了深色展示框說太浮誇——一張紙就好、排版接近參考圖的名片那塊、配色不要激進；
   再看說排版方向對了但線太複雜，要再更簡單一點——不畫線，部門膠囊、小字、紙上的欄位都拿掉）：
   一塊沒有框線的圓角色塊（.ag-peek，頁面底色）。左邊只有四樣：大字會議名稱、日期時間地點、「n／N 個部門交了報告」、「打開會議資料」；
   右邊一張大封面（.ag-pk-cv：只有會議名稱「會議資料」和左下標誌），輕微傾角、柔和陰影，往上疊過框的上緣（DievE：大一點、蓋過上面那層），電腦版下緣被框切掉。
   日期、時間、地點各包一小段，放不下時整段換行。
   整塊可點，滑過時封面浮起；點了 openAgenda 把封面放大蓋滿畫面打開（agZoom）。哪些部門沒交在編輯頁左欄（紅點） */
function agPeekHTML(){
  const d=AG.doc,L=agList(d),n=L.filter(i=>!agEmpty(i)).length,t=esc(agTitle(d)),when=[agRoc(d.date),d.time,d.place].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join("");
  return `<span class="ag-pk-st"><span class="ag-pk-p ag-pk-cv"><span class="ag-pk-in"><span class="ag-pk-t">${t}<small>會議資料</small></span><span class="ag-pk-logo">${suLogoColor("南臺科大學生會")}</span></span></span></span>
    <span class="ag-pk-i"><b class="ag-pk-h" style="--n:${cssNum([...agTitle(d)].length,4)}">${t}</b><span class="ag-pk-d num">${when}</span>
      <span class="ag-pk-s">${!MT.depts.size||MT.loading&&(!MT.at||MT.lag)?"讀取各部門的報告…":MT.lag?"沒有連上網路，還讀不到最新的報告":`<b class="num">${n}</b>／${L.length} 個部門交了報告`}</span>
      <span class="ag-pk-go">打開會議資料<span aria-hidden="true">→</span></span></span>`;
}
function renderAgenda(){
  const e=$("#agEntry");if(!e||!$("#agOv"))return;e.hidden=!CFG.meeting;if(!CFG.meeting)return;
  agFresh();
  agFill();
  agBoss();
  $("#agPeek").innerHTML=agPeekHTML();
  agWatchSync();
  if($("#agOv").hidden){if(mtSee())kaiLoad();return}   /* 還沒打開文件頁：只更新入口縮圖，標楷體先下載 */
  if(AG.ed)return;   /* 就地編輯中不重畫（游標才不會跳） */
  {const mn=AG.mode==="minutes",ov=$("#agOv");ov.dataset.mode=AG.mode;$("#agTitle").textContent=mn?"會議記錄":"行政會議資料";$("#agTitle").dataset.en=mn?"MINUTES":"AGENDA";
   $("#agNoteT").textContent=mn?"會議記錄":"編輯";$("#agRight").dataset.focus=mn?($("#agRight").dataset.focus||"card"):"note"}
  const y=$("#agDoc"),top=$("#agOv .ag-scroll").scrollTop;y.innerHTML=agDocHTML();agKai();$("#agOv .ag-scroll").scrollTop=top;agRenderTools();
  const ok=agList(AG.doc).some(agKeep);
  $("#agGo").disabled=AG.busy||!ok;$("#agCopy").disabled=!ok;$("#agPdf").disabled=!ok;$("#agDrive").disabled=!ok;
  agStatus();
}
/* 狀態列：存了沒、誰最後存的；別人也開著同一天的會議資料就接「○○（學權部）也在編輯」 */
function agStatus(){
  const st=$("#agSt");if(!st)return;
  const who=agLiveNames();
  st.textContent=(AG.busy?"儲存中…":AG.mod&&!AG.t&&agSaved()?AG.deny?"沒有權限，剛才改的沒有存。":"剛才改的還沒存成，連上網路後會再存。":agSaved()?`已存（${(AG.doc.at||"").slice(5,16)}${AG.doc.by?"　"+AG.doc.by:""}）；之後每改一處會自動存。`:"草稿：還沒存。點文字就地修改，按「儲存」存成這一天的議程。")+(MT.lag&&!MT.loading?`　${AG_LAG}。`:"")+(who?`　${who} 也在編輯`:"");
  agCloudSt();
}
/* ---- 就地編輯 ---- */
/* 預設把所有部門都放進文件（順序可以在左邊長按拖曳改）：有要報告的卡片就印卡片，什麼都沒有的整塊紅色警示；資料晚到的部門之後自動補上。
   每個部門的報告文字跟著這一輪的週報自動更新（2026-12-15，DievE：秘書處存過會議資料後，部門之後才交的報告沒出現，跟其他帳號看到的不一樣）：
   還沒存過的草稿、今天或之後的會議，文字是空的或是自動帶入的（it.auto）就換成部門最新那份；秘書處自己打過字的（打字時拿掉 auto）不動，要換按「刷新」。
   只改畫面上這一份，下次儲存（或任何一處修改自動存）才寫回。已經開過的會議（存過、日期在今天以前）照舊不自動改。 */
function agFill(d=AG.doc){
  const have=new Set(d.items.map(i=>i.dept)),live=agLive(d);
  d.items.forEach(it=>{
    if(!live||!(it.auto||!String(it.text||"").trim()))return;
    const w=agWeekOf(it.dept,d.date);if(!w||mtLag(it.dept)&&String(it.text||"").trim())return;   /* 沒有連上、手上是舊的：不拿來換掉已經有的字 */
    const tx=agCut(String(w.text),6000);if(it.text!==tx){it.text=tx;it.weekDate=w.date}it.auto=true;
  });
  const its=agItems(),no=new Map(its.map((x,i)=>[x.dept,i]));
  its.forEach((x,i)=>{if(have.has(x.dept))return;const w=live?agWeekOf(x.dept,d.date):null,at=d.id?-1:d.items.findIndex(y=>no.get(y.dept)>i);   /* 晚到的部門：還沒存過的插回預設的位置，存過的接在最後（不動存好的順序） */
    d.items.splice(at<0?d.items.length:at,0,{dept:x.dept,deptName:x.name,weekDate:w?w.date:"",text:w?agCut(String(w.text),6000):"",...(w?{auto:true}:{})})});
  return d;
}
/* 每種欄位：目前的值、寫回、輸入元件（title／date／xt／dec 是單行，其餘多行） */
const AGF={
  title:{get:()=>agTitle(AG.doc),set:v=>{const t=agCut(v,30).trim();AG.doc.title=!t||t===agTitle({date:AG.doc.date})?"行政會議":t},one:true,max:30},   /* 跟自動算的一樣＝留預設（換日期照樣跟著週次） */
  date:{get:()=>AG.doc.date,type:"date",one:true},   /* 改日期走 agDateTo */
  term:{get:()=>AG.doc.term||"",set:v=>{AG.doc.term=agCut(v,30).trim()},one:true,max:30},
  attend:{get:()=>AG.doc.attend||"",set:v=>{AG.doc.attend=agCut(v,200).trim()},one:true,max:200},
};
const agLogin=async()=>{if(await ensureLogin())return true;if(fsMode())toast("需要秘書處的編輯權限才能編輯");return false};
async function agEditStart(el){
  if(AG.ed||el.querySelector("textarea,input"))return;
  if(!(await agLogin()))return;
  const k=el.dataset.ed,f=AGF[k],o={...el.dataset};if(!f||AG.ed)return;
  let val;try{val=f.get(o)}catch(_){return}
  AG.ed={el,k};
  const w=document.createElement(f.one?"input":"textarea");w.className="md-in";w.value=val;if(f.type)w.type=f.type;if(f.max)w.maxLength=f.max;w.spellcheck=false;
  if(!f.one)w.rows=Math.min(18,Math.max(3,val.split("\n").length+1));
  el.replaceChildren(w);el.classList.add("is-ed");w.focus();if(!f.type)w.setSelectionRange(w.value.length,w.value.length);
  let done=false,up=null;const dn=()=>{up=new Promise(r=>["pointerup","pointercancel"].forEach(n=>addEventListener(n,r,{once:true,capture:true})))};
  if(k==="date")addEventListener("pointerdown",dn,true);
  const end=async save=>{if(done)return;done=true;const v=w.value;removeEventListener("pointerdown",dn,true);
    if(save&&v!==val&&k==="date"){AG.ed=null;AG.hold=true;   /* 選完日期直接點「儲存」等按鈕：等那一下點完才鎖住畫面，不然點不到；那一下（AG.hold）等日期換好再做，見下面的 click */
      const go=AG.moving=(async()=>{await up;await new Promise(r=>setTimeout(r,50));AG.hold=false;return agDateTo(v)})().finally(()=>{if(AG.moving===go)AG.moving=null});return}
    AG.ed=null;if(save&&v!==val){try{f.set(v,o)}catch(_){}agChanged()}renderAgenda()};
  w.addEventListener("blur",()=>end(true));
  w.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();end(false)}else if(e.key==="Enter"&&!e.isComposing&&(f.one||e.ctrlKey||e.metaKey)){e.preventDefault();end(true)}});
}
/* 改日期：那一天已經有會議資料＝換到那一場（現在這份先存好或先問）；沒有＝這一份整份帶過去，當成那天還沒存過的。
   別人剛寫好、這台還不知道的：先跟伺服器確認那一天。連不上就先帶過去，合併基準記成帶過去那一刻的樣子：之後收到那一天的內容，帶過去的字不算這台改的，不會拿別天的字蓋掉別人寫好的。
   回傳 true＝換好了、也沒有要先處理的字：剛才那一下點的按鈕接著做；問過的就不做（不然按了「取消」還是會存）。AG.to＝最後選的日期（網路慢、關掉「讀取中」又改一次的，照後來那次）。
   AG.carry＝帶過去的那一份；AG.from＝{date 從哪一天, base 那時的基準, typed 帶之前是不是有打過、哪裡都還沒存的字, up 那一天本身也是帶過去的（連改兩次）} */
async function agDateTo(v){
  const was=AG.doc.date,has=()=>(state.agendas||[]).some(a=>a.date===v);
  AG.to=v;if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||v===was){renderAgenda();return true}
  const gone=()=>AG.doc.date!==was||AG.to!==v;   /* 等的時候換到別天、又改了一次。同一天的內容換成新的（自動存完、別人存的）照樣往下走 */
  if(!has()&&fsMode()){
    const a=await busyRun(async()=>{while(AG.busy)await new Promise(r=>setTimeout(r,80));
      try{return await Promise.race([(await storeWriteGet()).readAgenda(CFG.firebase,v,1),new Promise((_,no)=>setTimeout(()=>no(new Error("等太久")),5000))])}catch(e){fsReadErr("讀 "+v+" 的會議資料",e);return null}},"讀取中…");
    if(gone())return renderAgenda();
    if(a&&!has())agPut(a)}
  if(has()){const had=agAsks();if(await agLeave()&&!gone())agTake(v);renderAgenda();return !had}
  if(agSaved()&&agAsks()&&!await busyRun(agSaveNow,"儲存中…")||gone())return renderAgenda();   /* 剛改的先存回原本那一天；沒存成就先不換（狀態列寫著） */
  const n=AG.doc,up=AG.carry===n?AG.from:null;
  AG.from={date:n.date,base:AG.base,up,typed:up?up.typed||agHand(n)!==agHand(AG.base):AG.draft===n};
  n.date=v;["id","at","by","prev","drive"].forEach(k=>delete n[k]);AG.carry=n;AG.base=agCopy(n);agChanged();renderAgenda();return true;
}
/* 只看人打的字：自動帶入的週報、空的部門不算（比對帶過去之後有沒有再打過字） */
const agHand=d=>JSON.stringify(sortKeys({...d,date:"",items:d.items.map(i=>i.auto?{...i,text:"",weekDate:"",auto:0}:i).filter(agWritten)}));
/* 那一天別人已經寫好（a），而這台帶之前有打過、哪裡都還沒存的字：不合併（帶過去的字會被當成沒改過而不見），先問（agLand）。監聽收到、存檔時才發現都走這裡。
   自己剛建立的那一份（AG.sent）不算別人的：回覆慢或斷掉時，監聽、下一次存檔會先看到它 */
const agLanded=a=>AG.carry===AG.doc&&AG.from.typed&&!(AG.sent&&AG.sent.date===a.date&&AG.sent.id===a.id);
/* 換過去，或回到原本的日期、字留著。正在打字、日期還在換的時候先不問；停在「取消」上，打到一半的空白鍵、Enter 不會把字丟掉。問的時候那一天又有人存＝換成最後收到的（AG.land） */
async function agLand(a){
  const open=AG.land;AG.land=a;if(open)return;
  while(fsDlgOpen()||AG.moving||AG.ime||performance.now()-AG.hitAt<1500)await new Promise(r=>setTimeout(r,300));
  const d=AG.doc,f=AG.from,v=AG.land.date;let ok=null;
  if(AG.carry===d&&d.date===v){const p=ask(`${fmt(v)} 已經有會議資料了`,[],{note:"換成那一份，剛才打的內容會不見。要留著先按「取消」，會回到原本的日期。"}),no=$("#dlg [data-act=cancel]");if(no)no.focus();ok=await p}
  const x=AG.land;AG.land=null;
  if(AG.carry!==d||AG.doc!==d||d.date!==v)return;
  if(ok){agPut(x);AG.mod=false;AG.draft=null;agTake(v);agAhead(agJ(x))}
  else{d.date=f.date;AG.base=f.base;AG.from=f.up;AG.carry=f.up?d:null;AG.draft=d}
  renderAgenda();
}
/* 封面時間膠囊：調一格（不重畫整頁，只換那一段的數字；停 0.8 秒後再重畫紙，內文的日期時間行跟著換） */
function agTmTick(sg,dir){
  const m=AG_TM.exec(AG.doc.time||"");if(!m)return;
  const v={h:+m[1],m:+m[2],eh:m[3]?+m[3]:null,em:m[4]?+m[4]:null},k=sg.dataset.agsg;
  if(v[k]==null)return;
  v[k]=k.endsWith("h")?(v[k]+dir+24)%24:(Math.round(v[k]/5)*5+dir*5+60)%60;
  AG.doc.time=`${pad(v.h)}:${pad(v.m)}`+(v.eh!=null?`–${pad(v.eh)}:${pad(v.em)}`:"");
  sg.textContent=pad(v[k]);agChanged();
  clearTimeout(AG.tmT);AG.tmT=setTimeout(()=>{if(!AG.ed)renderAgenda()},800);
}
/* 要先確認有編輯權限（沒登入會跳登入）；確認過記在 AG.tmOk，滾輪每一格才不會一直問 */
async function agTmOk(){if(AG.tmOk)return true;if(AG.tmAsk)return false;AG.tmAsk=true;const ok=await agLogin();AG.tmAsk=false;AG.tmOk=ok;return ok}
document.addEventListener("wheel",e=>{const sg=e.target.closest&&e.target.closest("#agDoc [data-agsg]");if(!sg||!e.deltaY)return;e.preventDefault();
  if(!AG.tmOk){const d=e.deltaY<0?1:-1;agTmOk().then(ok=>{if(ok)agTmTick(sg,d)});return}
  const now=performance.now();if(now-(AG.tmW||0)<70)return;AG.tmW=now;agTmTick(sg,e.deltaY<0?1:-1)},{passive:false});
document.addEventListener("keydown",e=>{const sg=e.target.closest&&e.target.closest("#agDoc [data-agsg]");if(!sg||(e.key!=="ArrowUp"&&e.key!=="ArrowDown"))return;e.preventDefault();
  agTmOk().then(ok=>{if(ok)agTmTick(sg,e.key==="ArrowUp"?1:-1)})});
/* 手指按住一段上下滑：每 18px 一格（.sg 是 touch-action:none，畫面不會跟著捲） */
document.addEventListener("pointerdown",e=>{const sg=e.pointerType==="touch"&&e.target.closest&&e.target.closest("#agDoc [data-agsg]");if(!sg)return;
  const y0=e.clientY;let n=0;
  const mv=m=>{const k=Math.trunc((y0-m.clientY)/18);if(k===n||!AG.tmOk)return;const d=k>n?1:-1;n=k;agTmTick(sg,d)};
  const up=()=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",up);removeEventListener("pointercancel",up)};
  agTmOk();addEventListener("pointermove",mv);addEventListener("pointerup",up);addEventListener("pointercancel",up)});
/* 地點、主席標籤：點了在標籤下面跳出小框（輸入框＋快速選項）。開著的時候 AG.ed 佔著（紙不重畫）；
   點選項、Enter、點框外面＝寫回，Esc＝不改；捲動也收起（寫回） */
function agTagOpts(k){
  if(k==="place")return labelsOf("地").slice(0,12).map(l=>({v:l.name,t:l.name}));
  if(!Array.isArray(AT.members))return [];
  return AT.members.filter(m=>m.active).sort((a,b)=>atRank(a.role)-atRank(b.role)||(a.dept||"").localeCompare(b.dept||"","zh-Hant")).slice(0,16).map(m=>({v:m.name,t:m.name,r:m.role}));
}
function agTagPopHTML(k,cur){
  const o=agTagOpts(k);
  return `<input class="md-in" maxlength="${AG_TAG[k].max}" value="${esc(cur)}" placeholder="輸入${AG_TAG[k].l}" aria-label="${AG_TAG[k].l}">
    <div class="ag-tops">${o.map(x=>`<button type="button" class="ag-dp ag-top" data-agtv="${esc(x.v)}" aria-pressed="${x.v===cur}"><span class="ag-dn">${esc(x.t)}</span>${x.r?`<span class="ag-tr">${esc(x.r)}</span>`:""}</button>`).join("")}</div>
    ${o.length?"":`<p class="sub">${k==="place"?"在標籤設定加「地」標籤，就會列在這裡":"點名名冊有人之後，這裡就能直接選"}</p>`}`;
}
async function agTagPop(btn){
  if(AG.ed||!(await agLogin()))return;
  const k=btn.dataset.agtag,cur=(k==="chair"?agChair(AG.doc):AG.doc[k])||"",ov=$("#agOv");
  const pop=document.createElement("div");pop.className="ag-tpop";pop.setAttribute("role","dialog");pop.setAttribute("aria-label",AG_TAG[k].l);
  pop.innerHTML=agTagPopHTML(k,cur);ov.append(pop);btn.classList.add("is-on");
  const r=btn.getBoundingClientRect(),pw=pop.offsetWidth,ph=pop.offsetHeight;
  pop.style.left=Math.max(8,Math.min(r.left,innerWidth-pw-8))+"px";pop.style.top=(r.bottom+6+ph>innerHeight-8?Math.max(8,r.top-6-ph):r.bottom+6)+"px";
  if(!reduceMotion())pop.animate([{opacity:0,transform:"translateY(-6px) scale(.97)"},{opacity:1,transform:"none"}],{duration:MO.base,easing:MO.out});
  const inp=pop.querySelector("input");inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);
  let done=false,own=false;AG.ed={el:btn,k,pop};   /* own＝自己選了、打過字：就算跟預設的主席一樣也記下來 */
  const end=v=>{if(done)return;done=true;AG.ed=null;btn.classList.remove("is-on");pop.remove();
    removeEventListener("pointerdown",out,true);$("#agOv .ag-scroll").removeEventListener("scroll",sc);
    if(v!=null&&(v.trim()!==cur||own&&v.trim()&&AG.doc[k]==null)){AG.doc[k]=agCut(v,AG_TAG[k].max).trim();agChanged()}renderAgenda()};
  const out=e=>{if(pop.contains(e.target))return;if(btn.contains(e.target))AG.tagShut=performance.now();end(inp.value)};   /* 再點同一顆標籤＝收起，不是收起又打開 */
  const sc=()=>end(inp.value);
  addEventListener("pointerdown",out,true);$("#agOv .ag-scroll").addEventListener("scroll",sc,{passive:true});
  pop.addEventListener("click",e=>{const o=e.target.closest("[data-agtv]");if(o){own=true;end(o.dataset.agtv)}});
  inp.addEventListener("input",()=>{own=true});
  inp.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();end(null)}else if(e.key==="Enter"&&!e.isComposing){e.preventDefault();end(inp.value)}});
  if(k==="chair"&&AT.members===undefined&&typeof atSee==="function"&&atSee())atLoad().then(()=>{if(!done){const q=pop.querySelector(".ag-tops");const t=document.createElement("div");t.innerHTML=agTagPopHTML(k,inp.value);q.replaceWith(t.querySelector(".ag-tops"));const p=pop.querySelector(".sub");if(p&&agTagOpts(k).length)p.remove()}});   /* 名冊還沒讀過：讀完補上選項 */
}
/* 改過：存過的自動存（停 0.9 秒），還沒存的留在草稿（AG.draft＝改過、還沒存過的那一份）。AG.mod＝有還沒存進去的改動（存失敗的也算） */
function agChanged(){clearTimeout(AG.t);AG.t=0;AG.mod=true;AG.wait=0;AG.hitAt=performance.now();if(agSaved())AG.t=setTimeout(()=>{AG.t=0;agSaveDoc(true)},900);else{AG.draft=AG.doc;if(AG.busy)AG.again=true}}   /* 第一次存還沒回來又改的：存完再接著自動存（agDone） */
/* 還有沒寫完的會議資料：離開這一頁前等它（store.js 的 fsIdle）；都寫完＝null */
const agIdle=()=>fsMode()&&AG.doc&&(AG.busy||AG.mod&&agSaved())?agFlush():null;
async function agFlush(){while(AG.busy)await new Promise(r=>setTimeout(r,80));return !AG.mod||agSaved()&&agSaveNow()}   /* 正在存的存完就好，之後又改過的（或沒存成的）才再存一次 */
/* 沒存成的自己再存：斷線的等連回來；網路還在的（訊號差、別人正在存同一場）隔 5、10、20…最久 60 秒再試，不再跳提示；沒有權限的不試 */
const agRetry=quiet=>{if(AG.mod&&!AG.t&&!AG.busy&&agSaved())agSaveDoc(true,quiet)};
addEventListener("online",()=>agRetry());
function agAgain(){clearTimeout(AG.rt);if(!AG.mod||AG.deny||!fsMode()||navigator.onLine===false)return;AG.wait=Math.min(60,(AG.wait||2.5)*2);AG.rt=setTimeout(()=>agRetry(true),AG.wait*1000)}
/* 換到另一場、離開這一頁（act）之前：等自動存寫完；還沒存過、改過的草稿（或沒存成的）先問。回傳 true＝可以走。agAsks＝有沒有這種要處理的 */
const agAsks=()=>!!AG.doc&&(agSaved()?AG.mod||AG.busy:AG.draft===AG.doc);
async function agLeave(act="換到另一場"){
  if(AG.busy&&!agSaved())await busyRun(agFlush,"儲存中…");   /* 第一次存還沒回來（按過「先關掉」）：等它存好 */
  if(!agAsks())return true;
  const saved=agSaved();
  if(!(saved&&await busyRun(agSaveNow,"儲存中…"))&&!await ask(saved?"剛才改的還沒存成":"這份還沒存過",[],{note:act+"，剛才打的內容會不見。要留著先按「取消」，再按「儲存」。"}))return false;
  AG.mod=false;AG.draft=null;return true;
}
async function agSaveDoc(quiet,retry){   /* quiet＝自動存（不跳「已儲存」）；retry＝沒存成後自己再試（再失敗也不跳提示） */
  if(AG.busy){AG.again=true;return false}
  const d=AG.doc,items=d.items;if(!d.id&&!items.some(agKeep))return false;   /* 空的部門也存（2026-12-16）：報告順序才完整留著，多人同時編輯時各台的順序一致 */
  if(!(await ensureLogin())){if(fsMode())toast("需要秘書處的編輯權限才能儲存");return false}
  clearTimeout(AG.t);AG.t=0;   /* 到這一刻為止改的都在這次裡，等著的自動存不用了 */
  const had=(state.agendas||[]).find(a=>a.date===d.date);
  const a={...agCopy(d),id:d.id||(had&&had.id)||(AG.sent&&AG.sent.date===d.date?AG.sent:AG.sent={date:d.date,id:uid("ag")}).id,title:d.title||"行政會議",by:mtWho()||"",at:nowStr()},pv=agPrev(a.date);
  if(pv)a.prev=pv;else delete a.prev;
  let hit=null,old=null;const pin=x=>agPin(x,!d.id),base=AG.base;
  const fin=await agSave(pin(a),quiet?"":"已儲存",retry?"":"儲存失敗，請稍後再試","沒有權限，沒有儲存",cur=>{
    if(AG.doc===d&&agLanded(cur)){hit=cur;throw Object.assign(new Error("那一天已經有會議資料"),{code:"landed"})}
    old=cur;return pin(agMerge3(agBase(base,a,cur),a,cur))});   /* 先併別人的、再記 pres：別人剛打開的不會被這台的預設蓋掉 */
  if(fin&&AG.doc.date===a.date){   /* 存的時候已併進別人的改動（fin）；等待期間這台又改的（AG.doc 跟送出的 a 不同的地方）留著 */
    const now={...AG.doc,id:a.id,title:AG.doc.title||a.title,by:a.by,at:a.at};if(a.prev)now.prev=a.prev;else delete now.prev;
    AG.doc=agMerge3(agBase(a,now,fin),now,fin);AG.base=agCopy(fin);
    AG.past.push(agJ(base),...(old?[agJ(old)]:[]));agAhead(agJ(fin))}
  if(fin&&!AG.t)AG.mod=false;   /* 等待期間又改的（AG.t）還沒存 */
  if(hit)agLand(hit);else if(!fin&&!AG.t)agAgain();
  renderAgenda();
  return !!fin;
}
/* 馬上存好（存到雲端用）：正在自動存就等它存完再存一次；回傳有沒有存成 */
async function agSaveNow(){
  clearTimeout(AG.t);AG.t=0;while(AG.busy)await new Promise(r=>setTimeout(r,80));
  return agSaveDoc(true);
}
/* 存一份議程：GitHub 模式進秘書處資料檔，firestore 模式進 meetingMinutes/{日期} 的 agenda 欄位 */
/* merge：firestore 模式交易裡拿伺服器上現在那一份併成要寫的（別人剛存的不會被整份蓋掉）；回傳實際存進去的那一份，失敗回 null */
async function agSave(a,okMsg,failMsg,denyMsg,merge){
  AG.busy=true;AG.deny=false;let fin=a,did=false;
  const put=()=>{did=true;agPut(fin)};
  try{
    if(fsMode()){const put1=async()=>{const W=await storeWriteGet();fin=await W.saveAgenda(CFG.firebase,a.date,a,merge)||a;(await storeFsGet()).dropDept(CFG.firebase,CFG.deptId)};await (okMsg?busyRun(put1,"儲存中…"):put1());put();   /* 自動存（沒有 okMsg）不蓋「處理中」，狀態寫在 #agSt */
      render();if(okMsg)toast(okMsg)}
    else if(!await settingSave(put,okMsg)&&!did)return agDone(null);   /* 沒有登入、按了取消：沒有存 */
    return agDone(fin)
  }catch(e){if(e&&e.code==="landed")return agDone(null)   /* 沒有存：agSaveDoc 接著問（agLand） */
    console.error(e);AG.deny=!!e&&e.code==="permission-denied";const m=AG.deny?denyMsg:failMsg;if(m)toast(m)}
  return agDone(null)
}
/* 這次存完（或沒存成）：等的時候又改的接著自動存；監聽在途中送來的（AG.late）等 agSaveDoc 換好基準再看 */
function agDone(v){
  AG.busy=false;if(AG.again){AG.again=false;agChanged()}
  if(AG.late)setTimeout(()=>{const r=AG.late;AG.late=null;if(r)agRemote(r)},0);
  return v;
}
const agCopy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const agJ=v=>JSON.stringify(sortKeys(v));
const agPut=a=>{state.agendas=(state.agendas||[]).filter(x=>x.date!==a.date).concat(agCopy(a))};
/* ---- 多人同時編輯（2026-12-16） ---- */
/* 三方合併：b＝兩邊共同的上一版、m＝這台的、t＝伺服器上（別人存的）。只有一邊改過的欄位用改過的那邊；兩邊都改：物件（各部門的 notes、cards…）再往下一層比，
   文字等其他值用這台的（後存的為準）。有 dept 或 id 的陣列（items 各部門、extra 臨時項目）逐個比；這台沒換順序就照伺服器的順序（別人拖過報告順序）。
   一邊刪掉、另一邊沒動＝刪掉；一邊刪掉、另一邊改過＝留著改過的。「自動帶入」（auto）跟著文字走：留下誰的文字就用誰的，不然自己打的字會被當成自動文字換掉 */
function agMerge3(b,m,t){
  const J=v=>JSON.stringify(sortKeys(v)),obj=v=>v&&typeof v==="object"&&!Array.isArray(v);
  if(J(m)===J(b))return agCopy(t);
  if(J(t)===J(b)||J(t)===J(m))return agCopy(m);
  if(obj(m)&&obj(t)){const B=obj(b)?b:{},o={};new Set([...Object.keys(m),...Object.keys(t)]).forEach(k=>{const v=agMerge3(B[k],m[k],t[k]);if(v!==undefined)o[k]=v});if(o.text!==undefined){if((o.text===t.text?t:m).auto)o.auto=true;else delete o.auto}return o}
  const key=x=>obj(x)?(x.dept!=null?"d:"+x.dept:x.id!=null?"i:"+x.id:null):null;
  if(Array.isArray(m)&&Array.isArray(t)&&[...m,...t].every(key)){
    const bb=Array.isArray(b)?b:[],B=new Map(bb.map(x=>[key(x),x])),M=new Map(m.map(x=>[key(x),x])),T=new Map(t.map(x=>[key(x),x]));
    const lead=J(m.map(key))===J(bb.map(key))?t:m,ks=lead.map(key);   /* 另一邊才有的插在它原本前一個的後面，不會全部掉到最後 */
    [m,t].forEach(arr=>{let at=-1;arr.map(key).forEach(k=>{const i=ks.indexOf(k);if(i>=0)at=i;else ks.splice(++at,0,k)})});
    return ks.map(k=>agMerge3(B.get(k),M.get(k),T.get(k))).filter(v=>v!==undefined);
  }
  return agCopy(m);
}
/* 合併用的基準再補上「不是人改的」：畫面自己放進來的部門（空的、或自動帶入週報的 agFill）與自動換成最新週報的文字，伺服器上那一段（cur）別人改過的，當成兩邊本來就一樣，
   別人打的字才不會被這台的空白或自動文字蓋掉。別人沒動的那一段照這台的存回去：部門後來才交、後來又更新的週報才留得下來（會議過了那天就不再自動帶入，見 agFill）；
   已經有自動文字的，這台讀部門資料要不早於上一次有人存才換，開著很久的那一台不會把新的換回舊的。
   補進來的部門照畫面上的位置排（這台沒換過順序時），不影響「誰換了順序」的判斷 */
function agBase(b,doc,cur){
  if(!b||!doc||!Array.isArray(b.items))return b;
  const o=agCopy(b),have=new Map(o.items.map(i=>[i.dept,i])),add=[],J=v=>JSON.stringify(sortKeys(v)),now=new Map((cur.items||[]).map(i=>[i.dept,i])),late=nowStr(new Date(MT.at))>=String(cur.at||"");
  doc.items.forEach(i=>{const x=have.get(i.dept),t=now.get(i.dept),empty=!!x&&!String(x.text||"").trim();
    if(!x){if(t&&(i.auto||!agWritten(i)))add.push(i.dept)}
    else if(t&&J(t)===J(x)&&(empty||late))return;
    else if(i.auto&&(x.auto||empty)){x.text=i.text;x.weekDate=i.weekDate;x.auto=true}});   /* 上一版是人打的字、現在是自動文字＝按「刷新」換掉的，算這台改的：不補，不然存的時候又換回打的那段 */
  if(!add.length)return o;
  const same=JSON.stringify(doc.items.map(i=>i.dept).filter(d=>have.has(d)))===JSON.stringify(o.items.map(i=>i.dept));
  if(same)o.items=doc.items.filter(i=>have.has(i.dept)||add.includes(i.dept)).map(i=>have.get(i.dept)||agCopy(i));
  else o.items.push(...doc.items.filter(i=>add.includes(i.dept)).map(agCopy));
  return o;
}
/* 監聽現在打開的那一天：文件頁打開、firestore 模式才聽；換日期就換一天聽（同時把合併基準換成那一天存過的那一份，草稿就是現在的草稿），關掉文件頁就停 */
function agWatchSync(){
  const want=fsMode()&&$("#agOv")&&!$("#agOv").hidden&&AG.doc?AG.doc.date:"";
  if(want===AG.wDate)return;
  if(AG.off){AG.off();AG.off=null;agLiveSet(AG.wDate,null)}
  Object.assign(AG,{seen:"",ahead:"",past:[],late:null});
  clearInterval(AG.beat);clearTimeout(AG.liveT);AG.wDate=want;AG.live={};AG.liveSec="";AG.liveNo=false;
  if(!want)return;
  if(AG.carry===AG.doc);   /* 從別天帶過來的：基準是帶過來那一刻的樣子（agDateTo） */
  else if(AG.draft===AG.doc)AG.base=agFill(agBlank(want));else if(!agSaved())AG.base=agCopy(AG.doc);   /* 改過、還沒存過的草稿（關掉再打開）：上一版是剛打開時的樣子，不是這台打了字的那份，也不是別人後來存的。存過的不動（見 agTake） */
  storeWriteGet().then(W=>{if(AG.wDate!==want||AG.off)return;
    AG.off=W.watchAgenda(CFG.firebase,want,r=>{if(AG.wDate===want)agRemote(r)});
    agLiveBeat(true);AG.beat=setInterval(()=>agLiveBeat(true),60000);
  },()=>{});
}
/* 伺服器上那一天變了（監聽送來的）。存檔途中先放著（AG.late），存完再看。
   存檔的結果常常比監聽早到：這時監聽接著送來的可能是更早的一版，拿來用的話剛打的字會退回去、下一次存就真的不見。
   AG.ahead＝手上這一版監聽還沒送到（空的＝跟上了）；沒送到之前，AG.past 裡的是更早的、不理，認不出來的、過了 5 秒還沒跟上的直接問伺服器（agCatch）。AG.seen＝監聽最後送來的那一版 */
function agRemote(r){
  AG.me=r.me||"";AG.live=r.live||{};
  if(AG.busy){AG.late=r;return agStatus()}
  const a=r.agenda;if(!a||!AG.doc||AG.doc.date!==a.date)return agStatus();
  const j=AG.seen=agJ(a);
  if(AG.ahead&&j!==AG.ahead){if(!AG.past.includes(j)||performance.now()-AG.aheadAt>5000)agCatch();return agStatus()}
  AG.ahead="";AG.past=[];
  if(j===agJ(AG.base))return agStatus();
  agMeet(a);
}
const agAhead=j=>{AG.ahead=j===AG.seen?"":j;AG.aheadAt=performance.now();if(!AG.ahead)AG.past=[]};
async function agCatch(){
  if(AG.asking)return;AG.asking=true;
  const date=AG.wDate,was=AG.ahead,seen=AG.seen;let a=null;
  try{a=await (await storeWriteGet()).readAgenda(CFG.firebase,date)}catch(_){}   /* 沒讀到：監聽下一次送來時再問 */
  AG.asking=false;
  if(!a||AG.wDate!==date||AG.busy||AG.ahead!==was)return;   /* 等的時候換到別天、監聽跟上了、又存了一次（那一次已經併進來） */
  const j=agJ(a),now=AG.seen,more=now!==seen&&now!==j;   /* more：問的時候監聽又送來別的 */
  AG.past.push(was,seen);   /* 問之前就有的，監聽再送來不用再問 */
  if(j!==was){agAhead(j);if(j!==agJ(AG.base))agMeet(a)}
  if(more&&!AG.past.includes(now))agCatch();
}
/* 別人存的那一版跟畫面上的逐欄合併，畫面上還沒存的改動留著 */
function agMeet(a){
  if(agLanded(a)){agLand(a);return}
  AG.doc=agMerge3(agBase(AG.base,AG.doc,a),AG.doc,a);AG.base=agCopy(a);agPut(a);
  if(AG.mod&&!AG.t&&!AG.deny)agChanged();   /* 這台還有沒存的（別人先存了同一場）：這一場存過了，跟著自動存 */
  renderAgenda();
}
/* 別人：兩分半內有心跳的才算還開著；名字後面括號是他正在看的那一段 */
function agLiveNames(){
  const now=Date.now(),secName=id=>id===AG_TRK?"專案追蹤":(((window.BOARD_DEPTS||[]).find(d=>d.id===id)||{}).name||"");
  return Object.entries(AG.live||{}).filter(([k,v])=>k!==AG.me&&v.n&&(!v.at||now-v.at<150000)).map(([,v])=>{const s=secName(v.sec);return v.n+(s?`（${s}）`:"")}).join("、");
}
/* 告訴別人「我在這一天、看哪一段」：打開時、每分鐘、換段落時寫一次（換段落停 1.5 秒才寫，連續點不會一直寫）；沒有權限的人寫一次失敗後就不再寫 */
function agLiveBeat(now){
  if(!AG.wDate||AG.liveNo)return;
  if(!now&&AG.sel===AG.liveSec)return;
  clearTimeout(AG.liveT);AG.liveT=setTimeout(()=>{AG.liveSec=AG.sel||"";agLiveSet(AG.wDate,{n:mtWho()||"",sec:AG.liveSec})},now?0:1500);
}
function agLiveSet(date,info){
  if(!date||AG.liveNo||!fsMode()||typeof acct==="undefined"||!acct.user)return;
  storeWriteGet().then(W=>W.setAgendaLive(CFG.firebase,date,info)).catch(e=>{if(e&&e.code==="permission-denied")AG.liveNo=true});
}
addEventListener("pagehide",()=>{if(AG.wDate)agLiveSet(AG.wDate,null)});
document.addEventListener("click",async e=>{
  let t=e.target;if(!t.closest)return;
  if(t.closest("#agPeek")){openAgenda("agenda");return}
  if(t.closest("#agClose")){closeAgenda();return}
  if(!t.closest("#agOv"))return;
  if(AG.hold){   /* 選完日期直接點的那一下（agEditStart）：日期換好再做。問過要不要換的不做，只留左欄選段落；左欄重畫過就找同一顆，紙上的已經不在，不做 */
    const ok=await AG.moving,k=t.closest("[data-md-sel],[data-md-pick],[data-ag-mt],[data-ag-trk],[data-ag-pres]");
    if(!ok&&!(k&&k.matches("[data-md-sel],[data-ag-trk]")))return;
    if(!t.isConnected){const n=k&&["data-md-sel","data-md-pick","data-ag-mt","data-ag-trk","data-ag-pres"].find(x=>k.hasAttribute(x));t=n&&$(`#agLeft [${n}="${CSS.escape(k.getAttribute(n))}"]`);if(!t)return}}
  if(t.closest("#agRight button")&&document.activeElement&&document.activeElement.blur)document.activeElement.blur();   /* 按鈕按下去後編輯欄要能重畫 */
  const tg=t.closest("[data-ag-tg]");if(tg){tg.closest(".ag-tools").classList.toggle("is-open");return}
  if(t.closest("[data-ag-mt]")){agDays(!AG.days);return}
  const pk=t.closest("[data-md-pick]");if(pk){const d=pk.dataset.mdPick||today();   /* 點的就是現在這一場：只收起來 */
    if(d!==AG.doc.date){if(!(await agLeave()))return;agTake(d);AG.sel="";renderAgenda()}
    agDays(false);const mb=$("#agLeft .ag-mb");if(mb)mb.focus({preventScroll:true});return}
  const ps0=t.closest("[data-ag-pres]");if(ps0){if(!(await agLogin()))return;   /* 會長室要報告：開關只換 .on（滑動有過渡），再重畫紙與膠囊 */
    const want=!agPresOn(AG.doc);AG.doc.pres=want;ps0.classList.toggle("on",want);ps0.setAttribute("aria-checked",want);
    if(!want&&AG.sel===AG_PRES){AG.sel="";AG.card=""}
    agChanged();setTimeout(()=>{renderAgenda();if(want)agSelect(AG_PRES,true)},reduceMotion()?0:260);return}
  const sc=t.closest("#agDoc [data-md]");if(sc){const it=t.closest("[data-agc]");if(it)agPick(sc.dataset.md,it.dataset.agc);else if(!t.closest("[data-ed],button"))agPick(sc.dataset.md,"")}
  const sg=t.closest("[data-agst]");if(sg){if(!(await agLogin()))return;const it=agItemOf(AG.sel);if(!it||!AG.card)return;it.cards={...(it.cards||{})};it.cards[AG.card]={...(it.cards[AG.card]||{}),stk:sg.dataset.agst};agChanged();renderAgenda();return}
  if(t.closest("[data-agreset]")&&!t.closest("[data-agreset]").disabled){if(!(await agLogin()))return;const it=agItemOf(AG.sel);if(!it||!AG.card)return;agPresKeep(it.dept);it.cards={...(it.cards||{})};delete it.cards[AG.card];agChanged();renderAgenda();return}
  const rb=t.closest("#agRight [data-rb]");if(rb)agFocus(rb.dataset.rb);
  const ps=t.closest("[data-md-sel]");if(ps){agSelect(ps.dataset.mdSel,true);return}   /* 部門膠囊：選到那一段、捲過去 */
  if(t.closest("#agLeft [data-ag-trk]")){agSelect(AG_TRK,true);return}   /* 專案追蹤：同上 */
  const sd=t.closest("[data-md-send]");if(sd&&!sd.disabled){if(!(await agLogin()))return;const it=agItemOf(sd.dataset.mdSend);if(!it)return;
    if(!agSaved()){toast("先按「儲存」，再送到部門");return}
    await agSaveDoc(true);sd.disabled=true;const n=await mpSend(it);if(n){it.sentAt=nowStr();it.sentN=n;agChanged()}renderAgenda();return}
  const xa=t.closest("[data-md-xadd]");if(xa){if(!(await agLogin()))return;
    const it=agItemOf(xa.dataset.mdXadd);if(!it)return;it.extra=it.extra||[];if(it.extra.length>=20){toast("臨時項目最多 20 個");return}
    it.extra.push({id:uid("x"),title:"",note:""});agChanged();renderAgenda();const r=document.querySelector(`#agNoteBody [data-agx=title][data-j="${it.extra.length-1}"]`);if(r)r.focus();return}
  const xd=t.closest("[data-md-xdel]");if(xd){if(!(await agLogin()))return;const it=agItemOf(xd.dataset.mdXdel);agPresKeep(xd.dataset.mdXdel);if(it&&it.extra)it.extra.splice(+xd.dataset.j,1);agChanged();renderAgenda();return}
  if(t.closest("#agDrive")){agCloud();return}   /* 存到雲端、換資料夾：drive.js */
  if(t.closest("[data-ag-folder]")){agCloud(true);return}
  if(t.closest("#agCopy")){agCopyAll();return}
  if(t.closest("#agGo")){const dt=AG.doc.date;if(agOwe())await busyRun(agBossWait,"儲存中…");if(AG.doc.date===dt)agSaveDoc(false);return}
  if(t.closest("#agPull")){agPull();return}
  const ts=t.closest("#agDoc [data-agtset]");if(ts){if(!(await agLogin()))return;   /* 加上時間（預設 12:00）／加上結束時刻（開始後一小時） */
    const m=AG_TM.exec(AG.doc.time||"");AG.doc.time=ts.dataset.agtset==="e"&&m?`${m[1]}:${m[2]}–${pad((+m[1]+1)%24)}:${m[2]}`:"12:00";agChanged();renderAgenda();
    const f=$(`#agDoc [data-agsg="${ts.dataset.agtset==="e"?"eh":"h"}"]`);if(f)f.focus();return}
  const tc=t.closest("#agDoc [data-agtclr]");if(tc){if(!(await agLogin()))return;const m=AG_TM.exec(AG.doc.time||"");AG.doc.time=tc.dataset.agtclr==="e"&&m?`${m[1]}:${m[2]}`:"";agChanged();renderAgenda();return}
  const tg2=t.closest("#agDoc [data-agtag]");if(tg2){if(performance.now()-(AG.tagShut||0)>400)agTagPop(tg2);return}
  if(t.closest("#agPdf")){if(!t.closest("#agPdf").disabled)agPrint();return}
  const ed=t.closest("[data-ed]");if(ed&&!t.closest("summary"))agEditStart(ed);
});
document.addEventListener("keydown",e=>{const el=e.target;if(e.key==="Enter"&&el.matches&&el.matches("#agDoc .md-e")&&!el.querySelector("input,textarea")){e.preventDefault();agEditStart(el)}});

/* 會議資料自己一頁（#agOv，常駐在 body，打開才顯示）：跟編輯紀錄、工作報告同一種全螢幕頁，換頁動畫、返回鍵、Esc 都照那兩個的做法（Back.layers.agenda） */
function openAgenda(mode){
  const ov=$("#agOv");if(!ov||!ov.hidden)return;AG.mode=mode==="minutes"?"minutes":"agenda";AG.card="";agBoss(true);
  KAI.on=false;$("#agDoc").dataset.kai="wait";   /* 還沒顯示就先當成要等（renderAgenda 的 agKai 再決定）：Safari 光是排空的紙就會看字型，常用字檔下載失敗過的話會白抓次常用字檔 */
  const from=pageUnder(ov),show=()=>{ov.hidden=false;document.body.classList.add("ag-open");Back.layers.agenda();renderAgenda();PageFx.swap(from,ov)};
  const sheet=AG.mode==="agenda"&&$("#agPeek .ag-pk-cv");
  if(!sheet||reduceMotion()||!sheet.getClientRects().length)return show();
  agZoom(sheet,()=>{ov.hidden=false;document.body.classList.add("ag-open");Back.layers.agenda();renderAgenda()});   /* 放大完紙已經蓋滿畫面（顏色也換成頁面底色）：直接接上會議資料頁（不再播一般換頁，底下那頁才不會在淡出時透出來） */
}
/* 打開（2026-12-07 DievE：翻轉不夠自然，不用硬轉，照那個長方形的比例放大、蓋過畫面變全螢幕就好）：入口那張封面複製一份蓋在原位，
   一邊轉正、移到畫面中間，一邊**等比例**放大到蓋滿整個畫面（寬高取大的倍數，不壓扁、不拉長、不翻面）；
   放大途中紙上的字先淡掉、紙的白在前半段（紙還小的時候）換成頁面底色，蓋滿時直接接上會議資料頁，放大層再很快淡掉移除。
   一開始照入口裁切封面的那一塊（.ag-pk-st）裁切，放大途中打開成整個畫面；那一塊不裁切（手機）就不裁。減少動態時直接換頁。 */
function agZoom(sheet,show){
  const b=sheet.getBoundingClientRect(),w=sheet.offsetWidth,h=sheet.offsetHeight,W=innerWidth,H=innerHeight;   /* 封面帶傾角：大小用排版尺寸，中心用畫面上的外框中心 */
  const m=new DOMMatrix(getComputedStyle(sheet).transform),ang=Math.atan2(m.b,m.a)*180/Math.PI,k=Math.max(W/w,H/h)*1.04;   /* 等比例蓋滿：多 4%，邊緣不露縫 */
  const fx=document.createElement("div");fx.className="ag-zoom";fx.setAttribute("aria-hidden","true");
  fx.innerHTML=`<span class="ag-pk-p">${sheet.innerHTML}</span>`;document.body.append(fx);
  const p=fx.firstChild,D=MO.layout,E="cubic-bezier(.6,0,.2,1)";p.style.width=w+"px";p.style.height=h+"px";
  sheet.style.visibility="hidden";
  const a=p.animate([{transform:`translate(${b.left+b.width/2-W/2}px,${b.top+b.height/2-H/2}px) rotate(${ang}deg)`},{transform:`translate(0px,0px) rotate(0deg) scale(${k})`}],{duration:D,easing:E,fill:"forwards"});
  const bg=getComputedStyle(document.body).backgroundColor;p.animate([{backgroundColor:getComputedStyle(sheet).backgroundColor,offset:.08,easing:"ease-in-out"},{backgroundColor:bg,offset:.5},{backgroundColor:bg}],{duration:D,fill:"forwards"});   /* 紙還小的時候就換成頁面底色（前半段）：深色模式不會整個畫面白一下，也不會放到很大才變灰 */
  const tx=p.querySelector(".ag-pk-in");if(tx)tx.animate([{opacity:1},{opacity:0}],{duration:D*.3,easing:MO.out,fill:"forwards"});   /* 字不跟著放大：先淡掉 */
  const c=sheet.parentElement,cs=getComputedStyle(c);
  if(cs.overflow!=="visible"){const r=c.getBoundingClientRect(),px=v=>Math.max(0,Math.round(v))+"px",rad=["borderTopLeftRadius","borderTopRightRadius","borderBottomRightRadius","borderBottomLeftRadius"].map(x=>(parseFloat(cs[x])||0)+"px").join(" ");
    fx.animate([{clipPath:`inset(${px(r.top)} ${px(W-r.right)} ${px(H-r.bottom)} ${px(r.left)} round ${rad})`},{clipPath:"inset(0px 0px 0px 0px round 0px)"}],{duration:D*.45,easing:MO.out,fill:"forwards"})}   /* 起點跟入口一樣被框的下緣切掉 */
  const end=()=>{sheet.style.visibility="";show();fx.animate([{opacity:1},{opacity:0}],{duration:MO.fast,easing:MO.out,fill:"forwards"}).finished.then(()=>fx.remove(),()=>fx.remove())};
  a.finished.then(end,end);
}
function closeAgenda(instant){
  const ov=$("#agOv");if(!ov||ov.hidden)return;Back.closed("agenda");
  const done=()=>{ov.hidden=true;AG.days=false;document.body.classList.remove("ag-open");renderAgenda()};
  if(instant===true||reduceMotion())return done();
  PageFx.swap(ov,pageUnder(ov),{done});
}
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.id==="agPeek"){e.preventDefault();openAgenda("agenda");return}if(e.key==="Escape"&&$("#agOv")&&!$("#agOv").hidden&&!AG.ed&&!rptOpen&&!$("#dlg").open){if(AG.days)agDays(false);else closeAgenda()}});   /* Esc：會議卡片打開著先收起來 */

document.addEventListener("focusin",e=>{const rb=e.target.closest&&e.target.closest("#agRight [data-rb]");if(rb)agFocus(rb.dataset.rb)});

/* 左邊窄欄：滑鼠滾輪本來就能捲；滑鼠按住拖曳也能上下捲（拖超過 5px 就不算點擊）。
   報告順序的部門列：滑鼠按住直接上下拖（動超過 4px 就浮起來），手指長按 0.35 秒浮起來，拖到想要的位置放開＝換議程裡的報告順序（紙上跟著換、編號重排、存過的自動存）；
   手指長按前先動＝只是捲頁 */
document.addEventListener("contextmenu",e=>{if(e.target.closest&&e.target.closest("#agLeft [data-md-sel]"))e.preventDefault()});
document.addEventListener("pointerdown",e=>{
  const l=e.target.closest&&e.target.closest("#agLeft");if(!l||e.button)return;
  const pill=e.target.closest("[data-md-sel]"),mouse=e.pointerType==="mouse";
  const y0=e.clientY,x0=e.clientX,s0=l.scrollTop,canScroll=mouse&&l.scrollHeight>l.clientHeight;
  let mode="",timer=0,moved=false;
  const chips=()=>[...l.querySelectorAll("[data-md-sel]")];
  const tm=ev=>{if(mode==="drag")ev.preventDefault()};
  const noclick=()=>{const k=x=>{x.stopPropagation();x.preventDefault()};addEventListener("click",k,{capture:true,once:true});setTimeout(()=>removeEventListener("click",k,true),300)};   /* 只擋放開時那一下點擊；放開在別的元素上沒有點擊時，不要留著擋下一次 */
  const place=m=>{   /* 浮起來的膠囊跟著指標；用排版位置（不受滑動動畫影響）算指標在第幾格，換格就把膠囊移過去（其他顆滑過去） */
    const all=chips(),op=pill.offsetParent||l,h=pill.offsetHeight,top0=all[0].offsetTop,step=all.length>1?all[1].offsetTop-all[0].offsetTop:h+5;
    const rel=m.clientY-op.getBoundingClientRect().top+(op.scrollTop||0),idx=Math.max(0,Math.min(all.length-1,Math.round((rel-top0-h/2)/step))),cur=all.indexOf(pill);
    if(idx!==cur){const before=new Map(all.map(c=>[c,c.getBoundingClientRect().top])),ref=all[idx];
      if(idx>cur)ref.after(pill);else ref.before(pill);
      all.forEach(c=>{if(c===pill)return;const d=before.get(c)-c.getBoundingClientRect().top;if(d&&!reduceMotion())c.animate([{transform:`translateY(${d}px)`},{transform:"none"}],{duration:MO.fast,easing:MO.out})})}
    pill.style.transform="";const r=pill.getBoundingClientRect();pill.style.transform=`translateY(${m.clientY-(r.top+r.height/2)}px)`;
  };
  const lift=()=>{mode="drag";pill.classList.add("is-drag");l.classList.add("is-dragging");if(navigator.vibrate)try{navigator.vibrate(12)}catch(_){}};
  const mv=m=>{
    if(mode==="drag"){place(m);return}
    if(pill&&mouse&&!moved&&Math.abs(m.clientY-y0)>4){clearTimeout(timer);moved=true;lift();place(m);return}   /* 滑鼠：按住拖就是換順序，不用等長按 */
    if(Math.abs(m.clientY-y0)>(mouse?5:8)||Math.abs(m.clientX-x0)>8){
      moved=true;clearTimeout(timer);
      if(mode!=="scroll"){if(canScroll)mode="scroll";else{stop();return}}
    }
    if(mode==="scroll")l.scrollTop=s0-(m.clientY-y0);
  };
  const stop=()=>{clearTimeout(timer);removeEventListener("pointermove",mv);removeEventListener("pointerup",up);removeEventListener("pointercancel",up);document.removeEventListener("touchmove",tm)};
  const up=()=>{
    stop();
    if(mode==="scroll"){noclick();return}
    if(mode!=="drag")return;
    noclick();pill.classList.remove("is-drag");pill.style.transform="";l.classList.remove("is-dragging");
    const order=chips().map(c=>c.dataset.mdSel);
    AG.doc.items.sort((a,b)=>(order.indexOf(a.dept)+1||99)-(order.indexOf(b.dept)+1||99));   /* 不在膠囊列的（關掉的會長室）排最後 */
    agChanged();renderAgenda();
  };
  if(pill){timer=setTimeout(()=>{if(!moved)lift()},350)}
  else if(!canScroll)return;
  addEventListener("pointermove",mv);addEventListener("pointerup",up);addEventListener("pointercancel",up);document.addEventListener("touchmove",tm,{passive:false});
});

/* 編輯欄所有欄位：邊打邊存進議程（週報文字 it.text、記錄 it.rec、臨時項目 it.extra、卡片欄位 it.cards[卡片id]、結論 it.notes[卡片id]），紙上稍後同步（打字中不重畫編輯欄，游標才不會跳） */
let agRedraw=0;
document.addEventListener("input",async e=>{
  const ta=e.target;if(!ta.matches||!ta.matches("#agTx,#agRec,#agCc,#agTrk,[data-agk],[data-agx]"))return;
  if(ta.id==="agTrk"){if(!(await agLogin()))return;const v=agCut(ta.value,2000);if(v.trim())AG.doc.track=v;else delete AG.doc.track;AG.box=v.trim()?ta.value:null;agChanged();clearTimeout(agRedraw);agRedraw=setTimeout(renderAgenda,300);return}
  const it=agItemOf(ta.dataset.agd);if(!it)return;
  if(!(await agLogin()))return;
  agPresKeep(it.dept);
  const id=ta.dataset.ev;
  if(ta.id==="agTx"){it.text=agCut(ta.value,6000);AG.box=it.text.trim()?ta.value:null;delete it.auto}   /* 自己打過字：之後不再跟著週報自動換（agFill） */
  else if(ta.id==="agRec")it.rec=agCut(ta.value,2000);
  else if(ta.id==="agCc")it.notes={...(it.notes||{}),[id]:agCut(ta.value,1000)};
  else if(ta.dataset.agx){const y=(it.extra||[])[+ta.dataset.j];if(!y)return;y[ta.dataset.agx]=agCut(ta.value,ta.dataset.agx==="title"?100:1000)}
  else{const k=ta.dataset.agk,m=+ta.getAttribute("maxlength")||1000;it.cards={...(it.cards||{})};it.cards[id]={...(it.cards[id]||{}),[k]:agCut(ta.value,m)}}
  agChanged();clearTimeout(agRedraw);agRedraw=setTimeout(renderAgenda,300);
});
