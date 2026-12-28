/* 核心｜資料來源轉接（01B，docs/architecture/migration.md 第 5 節）
   dept/config.js 每個部門的 source：
     "github"   ＝現狀：讀寫 repo 裡的 data*.json（預設，畫面與行為完全不變）
     "frozen"   ＝搬家中：照樣讀資料檔，但整個看板唯讀，任何寫入資料檔的路徑都擋下（凍結只靠程式設定，不寫資料檔的 locked）
     "firestore"＝讀寫 Cloud Firestore（讀 core/js/store-firestore.js、寫 core/js/store-write.js）。02B 起用 Google 登入（core/js/account.js）；
                 02D 起有這個部門角色（編輯者、管理員）或總管理員的人可以編輯，其他人唯讀。真正的把關是 Security Rules，畫面只照角色顯示
   Firestore 讀回來的資料由 store-map.js 轉成跟資料檔一樣的格式，再交給 normalize，所以上層的 state 與 render 不變。 */
const STORE_SOURCES=["github","frozen","firestore"];
const deptSourceOf=id=>{const d=BOARD_DEPTS.find(x=>x.id===id);return d&&STORE_SOURCES.includes(d.source)?d.source:"github"};
const storeSource=()=>deptSourceOf(CFG.deptId);
const fsMode=()=>storeSource()==="firestore";
/* 02D：firestore 模式的編輯權限＝Google 登入的角色（account.js 的 acct.roles，即時監聽，撤權時畫面立刻變回唯讀），而且這次讀取成功（storeFsBase）。
   fsAdmin＝部門管理員或總管理員（部門設定）；fsDelOk＝議題、週報、標籤能不能刪（02D D-d：部門管理員或總管理員，規則要求同批寫刪除紀錄） */
const fsRole=()=>typeof acct!=="undefined"&&acct.user&&acct.roles?(acct.roles.super?"super":(acct.roles.depts||{})[CFG.deptId]||""):"";
const fsWriter=()=>fsMode()&&!!storeFsBase&&["super","admin","editor"].includes(fsRole());
const fsAdmin=()=>fsWriter()&&["super","admin"].includes(fsRole());
const fsDelOk=()=>!fsMode()||fsAdmin();
/* 專案權限（跟部門角色分開，projectGrants；活動部部長或總管理員核准）：只在活動部、只能改「專案」分頁（議題），其他分頁照舊唯讀；規則 projectEditor 把關 */
const fsProj=()=>fsMode()&&!!storeFsBase&&CFG.deptId==="events"&&!!(typeof acct!=="undefined"&&acct.user&&acct.proj)&&!fsWriter();
const storeLocked=()=>storeSource()!=="github"&&!fsWriter()&&!fsProj();
const boardLocked=()=>!!state.locked||storeLocked()||(typeof projCur!=="undefined"&&!!(projCur()||{}).doneAt)||(fsProj()&&typeof curSec!=="undefined"&&curSec!=="progress");   /* 看板唯讀：定型版（state.locked）、凍結、或 firestore 模式沒有編輯權限（專案權限只有「專案」分頁能改）、或是已結案專案的專案頁（render.js 的 projCur） */
const STORE_NOTE={frozen:"這個部門正在搬到新資料庫，暫停編輯。",firestore:"你沒有這個部門的編輯權限，只能檢視。"};
/* 唯讀的原因：還沒讀到資料或角色時不能說「沒有權限」（有權限的人剛好網路慢也會走到這裡） */
const storeNote=()=>storeSource()!=="firestore"?STORE_NOTE[storeSource()]:storeLag==="none"?STORE_NONE:!storeFsBase?"還沒讀到最新內容，請重新整理再試。":acctOn()&&!(acct.ready&&acctSeen)?"還沒讀到你的權限，目前只能檢視。":STORE_NOTE.firestore;
/* Firestore 模式：第一次用到才載入橋接模組（type=module，SDK 從 gstatic 載入）；回傳 {data（schemaVersion 13 格式）, src, orig}（store-firestore.js）。
   載不到（斷線）丟 unavailable，而且只記住載好的：失敗就忘掉，網路回來再用到時重新載。有的瀏覽器會記住同一個網址載過、失敗，不再連線，所以重載時網址後面加 ?r=次數 */
let storeFsMod=null;
const storeModBad={};
function storeModLoad(file,ev,name){
  return new Promise((ok,no)=>{
    if(window[name])return ok(window[name]);
    addEventListener(ev,()=>ok(window[name]),{once:true});
    const n=storeModBad[file]||0,s=document.createElement("script");s.type="module";s.src="core/js/"+file+(n?"?r="+n:"");
    s.onerror=()=>{storeModBad[file]=n+1;no(Object.assign(new Error("load"),{code:"unavailable"}))};
    document.head.append(s);
  });
}
const storeFsGet=()=>storeFsMod||(storeFsMod=storeModLoad("store-firestore.js","board-firestore-ready","BoardFirestore").catch(e=>{storeFsMod=null;throw e}));
/* 進部門提速（2026-11-21）：Firebase 的模組（fb-app／store-firestore／fb-account 加 gstatic 的三個 SDK 檔，約 190KB gzip）只提前下載（modulepreload，不執行、不連線），
   讓真正要用時直接從瀏覽器快取拿。SDK 版本要跟 fb-app.js 的 import 網址同一個（改版時兩邊一起改）。
   看板頁（index.html）一載入 store.js 就開始，並且立刻讀這個部門的資料（storeFsPre）：不用等後面四十幾支腳本載完、boot.js 才開始；主頁（home.js）在點進部門的那一刻與閒置時呼叫 */
const FB_SDK="https://www.gstatic.com/firebasejs/11.10.0/";
let storePreDone=false;
function storePreload(){
  if(storePreDone||!(CFG.firebase&&CFG.firebase.projectId)||!BOARD_DEPTS.some(d=>d.source==="firestore"))return;
  storePreDone=true;
  [...["firebase-app","firebase-firestore","firebase-auth"].map(f=>FB_SDK+f+".js"),...["fb-app","fs-cache","store-firestore","fb-account"].map(f=>"core/js/"+f+".js")]
    .forEach(u=>{const l=document.createElement("link");l.rel="modulepreload";l.href=u;document.head.append(l)});
}
let storeFsPre=null;   /* 看板頁提早讀的第一份資料（boot.js 開始讀時拿走，只用一次；之後的重新讀取照常重讀） */
function storeFsLoad(force){if(storeFsPre&&!force){const p=storeFsPre;storeFsPre=null;return p}storeFsPre=null;return storeDeptFull(CFG.deptId,force&&"server",!!PROJ_ID)}   /* force＝一定重讀、而且一定要連到伺服器，連不到就失敗（寫入之後、寫入前的衝突檢查、手動重新載入）；其他情況期限內用這台裝置上存的（fs-cache.js） */
if(document.getElementById("state")&&fsMode()&&location.protocol!=="file:"&&CFG.firebase&&CFG.firebase.projectId){   /* 只有看板頁（index.html 有 #state）、而且這個部門讀新資料庫 */
  storePreload();
  storeFsPre=storeFsLoad();storeFsPre.catch(()=>{});   /* 失敗也要等 boot.js 拿去處理，這裡只是避免「沒人接的錯誤」警告 */
}
/* 02D D-b：跨部門讀取（會長室追蹤、秘書處讀各部門、讀秘書處學年設定、行事曆的「會長室」「其他」）跟著那個部門的資料來源：
   firestore 的部門讀新資料庫（跟它自己的看板同一組查詢；要登入才讀得到＝permission-denied），github／frozen 的部門照舊讀資料檔（呼叫端）。
   回傳 schemaVersion 13 格式的部門資料（還沒 normalize） */
function storeDeptFull(id,force,all){   /* {data, src, orig, stale}：stale＝沒有連上，給的是這台裝置上剩的，呼叫端要說出來、連上後再讀；秘書處的會議編輯要留著 src／orig 才能寫回（meeting.js）。平常只讀這學期的（term.js）；all＝不管學期全部讀（活動專案頁、匯出備份、期間比這學期早的工作報告與會議資料） */
  if(!(CFG.firebase&&CFG.firebase.projectId))return Promise.reject(Object.assign(new Error("firebase"),{code:"unavailable"}));
  return storeFsGet().then(fs=>fs.loadDept(CFG.firebase,id,force,all));
}
/* 匯出備份、工作報告要用到比現行畫面更早的資料時（學期分界之後，term.js）：等背景儲存寫完，把這個部門不管學期全部讀一次。
   day＝最早要用到哪一天（不給＝全部）；畫面上已經有的就回傳 null。只拿來算，不放上畫面。一定要連到伺服器：備份、報告不能悄悄用這台裝置上剩的 */
async function storeAll(day=""){
  const from=fsMode()&&storeFsBase&&storeFsBase.src.from;if(!from||day>=from)return null;
  return busyRun(async()=>{await (fsIdle()||0);return normalize((await storeDeptFull(CFG.deptId,"server",true)).data)},"讀取中…");
}
/* ui-06：行事曆的「活動」「會議」（scope 是 all-activity／all-meeting 的時間事件）。只有新資料庫有 scope：
   有部門已切到 firestore 時才讀（要登入）；都還在 github／frozen 時讀不到這一類（storeScopeOn 為假，畫面顯示空的）。
   測試部門（test:true，例如實測 Google 登入時的水果部）切到 firestore 不算：不讓一個測試部門改變其他部門與主頁全會行事曆的行為（2026-11-19） */
const storeScopeOn=()=>!!(CFG.firebase&&CFG.firebase.projectId)&&BOARD_DEPTS.some(d=>d.source==="firestore"&&!d.test);
function storeScopeEvents(scope,from,to,o){return storeFsGet().then(fs=>fs.eventsByScope(CFG.firebase,scope,from,to,o))}   /* o.pub＝公共版（沒登入時只查公開事件） */
const storeCheckedBefore=(since,until)=>storeFsGet().then(fs=>fs.checkedBefore(CFG.firebase,CFG.deptId,since,until));   /* 生成週報：這段期間開始前各卡片已經勾起來的行（weekly.js 的 weekBase、wkCkAt） */
const storeWeekKeep=(ms,make)=>storeFsGet().then(fs=>fs.weekKeep(CFG.firebase,CFG.deptId,ms,make));   /* 上面那一份在這台裝置存 ms 毫秒 */
const storeDeptIssues=(id,o)=>storeFsGet().then(fs=>fs.issuesOf(CFG.firebase,id,o));   /* 某個部門的議題（行事曆「活動」讀活動部的專案用，要登入；主頁的專案卡片帶 {open:true}，沒登入也讀） */
/* 讀取新資料庫失敗時把原始錯誤記到 console（2026-11-20：開發專案缺索引時畫面只寫「讀取失敗」、查不到原因）。畫面照舊只顯示簡短原因：
   原始訊息可能含專案網址與建索引的連結，不放上畫面。沒登入或沒權限（permission-denied）是預期中會發生的，用 warn */
const fsReadErr=(where,e)=>{(e&&e.code==="permission-denied"?console.warn:console.error)(`Firestore 讀取失敗（${where}）`,e)};
const STORE_XERR=e=>e&&e.code==="permission-denied"?"登入後才看得到":"讀不到這個部門的資料";
/* 02D：稽核紀錄屬於哪個部門（編輯紀錄用）：部門設定的修改＝那個部門；卡片刪除、議題／週報／標籤的刪除（D-d）＝被刪文件的部門；其他（角色、邀請、遷移）不算 */
const fsAuditDept=a=>a.col==="deptSettings"&&a.action==="update"?a.docId
  :(a.col==="cards"&&a.action==="purge")||(["issues","weeks","labels"].includes(a.col)&&a.action==="delete")?(a.before||{}).deptId||"":"";
/* 讀到的內容放上畫面，並記下這一份（寫入時拿它跟畫面比對，只寫改過的文件）；讀取失敗時 storeFsBase＝null（唯讀，不會把空白或舊的畫面存回去）。
   登入的人接著先把寫入的程式載好（storeWriteGet）：第一次存檔剛好斷線時，才不會連程式都載不到。這裡載不到就算了，存檔時會再載 */
let storeFsBase=null;
function storeFsUse(r){fsBack=[];fsLeftOn=false;storeLagSet(r.stale?"old":"");storeFsBase=fsBaseOf(r);state=fsCopy(storeFsBase.state);acctNamesFill();acctKnown.then(()=>acct.user&&storeWriteGet()).catch(()=>{})}
const fsCopy=v=>JSON.parse(JSON.stringify(v));
/* 比對基準（late、told 見下面「多人同時改」段） */
const fsBaseOf=r=>({src:r.src,orig:r.orig,state:fsCopy(normalize(r.data)),late:new Map(),told:new Map()});
/* 沒有連上：storeLag＝"old" 畫面上是這台裝置上剩的（可以照樣改，存檔時照舊檢查版本）、"none" 什麼都沒讀到（只能看）、""＝讀到了。
   標題列寫「離線中」（pwa.js），連上了就自己讀回來（storeAgain），不用重新整理。訊號弱時瀏覽器不會說斷線，所以看資料庫的連線（store-firestore.js 的 back） */
let storeLag="",storeLagN=0,storeAgainOn=false;
const STORE_NONE="沒有連上網路，還讀不到內容。",STORE_OLD="沒有連上網路，內容可能不是最新的。";
function storeLagSet(v){storeLag=v;netFail=v==="none";if(v)storeWhenBack("dept",storeAgain);else storeLagN=0}
/* 等資料庫連上，叫 cb 一次；同一件事（k）同時只等一次。會議資料也用（meeting.js 的 mtBack） */
const storeWaits=new Set();
function storeWhenBack(k,cb){
  if(storeWaits.has(k))return;storeWaits.add(k);let gap=6e3;
  const go=()=>document.hidden?setTimeout(go,gap):storeFsGet().then(fs=>fs.back(CFG.firebase,()=>{storeWaits.delete(k);cb()})).catch(()=>{setTimeout(go,gap);gap=3e4});   /* 連資料庫的程式都還載不到：過一下再載 */
  go();
}
/* 連上了：重讀這個部門。正在編輯、還在存、對話框開著、在練習（tour.js）就先等，不換掉畫面；讀的時候才開始的，這一次不用，等好了再讀。
   還沒存進去的修改（存檔失敗後選了留著）照樣留在畫面上，跟別人這段期間改的併在一起（fsMove）。連上了還是讀不到，馬上再試兩次，之後隔 1、2、4…最久 10 分鐘試一次 */
const storeGap=n=>n<3?0:Math.min(10,2**(n-3))*6e4;
const storeHeld=()=>editing||dirty||!!fsBusy()||fsDlgOpen()||typeof tourSand==="function"&&tourSand();
async function storeAgain(){
  if(!storeLag||storeAgainOn)return;storeAgainOn=true;
  try{
    for(;;){
      while(storeLag&&storeHeld())await new Promise(r=>setTimeout(r,1500));
      if(!storeLag)return;
      const my=acctReloadSeq,r=await storeFsLoad(true);
      if(!storeLag)return;if(storeHeld()||my!==acctReloadSeq)continue;   /* 讀的時候換了帳號：那是上一個身分讀到的 */
      storeFsErr=null;const prev=storeFsBase;if(prev){fsMove(r,prev.state);acctNamesFill()}else storeFsUse(r);
      render();toast("已重新連線，內容已更新");return;
    }
  }catch(e){fsReadErr("重新連線",e);if(e&&e.code==="permission-denied"){storeFsErr=e;storeLagSet("");return}
    setTimeout(()=>{if(storeLag)storeWhenBack("dept",storeAgain)},storeGap(++storeLagN))}
  finally{storeAgainOn=false}
}

/* ---------- 02D：firestore 模式的儲存（save.js 的 persist 交給這裡） ----------
   store-write.js 算出改了哪些文件、照規則要求的形狀分批寫入（每批規則讀取不超過 20 次）；每一批用交易，先確認文件還是上次讀到的版本，
   別人改過就整批不寫。那時（或前面幾批寫了、後面沒寫成）自己重讀、把兩邊的修改併起來再存（下面「多人同時改」段）；併不起來的才問人。
   成功後重新讀這個部門。失敗：畫面上的修改留著，提示原因並可以重新載入。 */
let storeWriteMod=null,fsLastErr="",fsFail=null;   /* fsFail＝這一次沒存成：m（視窗裡的那一句）、net（沒有網路）、part（已經寫進去一部分） */
const storeWriteGet=()=>storeWriteMod||(storeWriteMod=storeModLoad("store-write.js","board-store-write-ready","BoardStoreWrite").catch(e=>{storeWriteMod=null;throw e}));
const FS_ERR={conflict:"資料剛被別人改過，沒有儲存","permission-denied":"沒有權限，沒有儲存",unavailable:"沒有連上網路，沒有儲存",badtime:"時間格式不正確，沒有儲存",gone:"已經被別人刪掉，沒有儲存"};
const FS_PART={conflict:"部分修改已寫入；有的資料剛被別人改過，那部分沒有儲存（還在畫面上）","permission-denied":"部分修改已寫入；其餘沒有權限、沒有儲存（還在畫面上）",
  unavailable:"部分修改已寫入；其餘因為沒有連上網路沒有儲存（還在畫面上）",gone:"部分修改已寫入；有的已經被別人刪掉，那部分沒有儲存（還在畫面上）"};
/* ---------- 背景儲存（2026-11-30）----------
   畫面先變、寫入在背景跑，不蓋「處理中」、不擋操作：一次只跑一輪寫入（fsRun）；寫到一半又有新的修改就排一輪（fsNext，排隊中的修改合成一輪），
   前一輪成功（或只有某一張併不起來、其他都存好了）才接著寫，沒連上網路、沒有權限就不寫（修改留在畫面上，只問一次）。每一輪寫的是開始那一刻的畫面資料（sent；正在編輯的那張只寫開始編輯前的樣子，打到一半的不寫）；
   寫完重新讀回來的內容用 fsMove 併回畫面：原地更新（還開著的對話框手上拿的物件照樣有效），送出後才改的留著等下一輪。
   仍然蓋「處理中」等寫完的：這次修改有刪掉東西（卡片、議題、週報、標籤；永久刪除分好幾批寫，不能中途再改）、o.block（匯入備份）。
   離開這一頁（回主頁、換部門）時還沒寫完：pagefx.js 的 leave 等 fsIdle() 再走；直接關分頁由 events.js 的 beforeunload 提醒。
   o.quiet（03 原位編輯器）：成功、失敗都不跳提示，失敗原因放在 fsLastErr（畫面在卡片上顯示儲存回饋）；要不要跳視窗由卡片決定（live.js 的 kpSave，用 fsFail）。o.hush（在每週報告裡打字，week.js）：成功不跳提示；沒有連上網路只說一聲、不跳視窗打斷正在打的下一行（下面「還沒寫進去的」段會自己再存），其他原因照樣問 */
let fsRun=null,fsNext=null,fsNextArg=null;
const fsBusy=()=>fsNext||fsRun||(typeof termBusy==="function"?termBusy():null);
const fsIdle=()=>fsBusy()||(typeof agIdle==="function"?agIdle():null);   /* 還在寫（或排隊中；學期資料勾的保留、會議資料的自動存也算，termdata.js、meeting.js）＝等它的 Promise；都寫完＝null。
   會議資料有還沒存的，叫一次就會存一次：只給離開前用，不要拿來一直問（一直問的用 fsBusy） */
const FS_LISTS=["events","issues","weeks","labels"];
const fsRemoves=()=>!!storeFsBase&&FS_LISTS.some(k=>{const now=new Set((state[k]||[]).map(x=>x.id));return (storeFsBase.state[k]||[]).some(x=>!now.has(x.id))});
function fsQueue(msg,o){
  if(!fsRun){const p=fsRun=fsPersistRun(msg,o).catch(e=>{console.error("背景儲存",e);fsLastErr="";return false}).finally(()=>{if(fsRun===p)fsRun=null});return p}   /* 一定回 true／false，不丟例外（排隊與 fsIdle 才不會卡住） */
  const a0=fsNextArg&&fsNextArg.o;fsNextArg={msg:msg||(fsNextArg&&fsNextArg.msg)||"",o:{quiet:!!o.quiet&&(!a0||a0.quiet),hush:!!(o.quiet||o.hush)&&(!a0||a0.quiet||a0.hush)}};   /* 排隊中有一個要提示就提示 */
  return fsNext||(fsNext=fsRun.then(async ok=>{const go=ok||!!fsFail&&!!fsFail.keys;if(go&&!ok)await new Promise(r=>setTimeout(r));   /* 讓前一輪的人先看完 fsFail 再接著寫 */
    const a=fsNextArg;fsNext=fsNextArg=null;return go?fsQueue(a.msg,a.o):false}));
}
const fsPersist=(msg,o={})=>{if(typeof tourSand==="function"&&tourSand()){if(!o.quiet&&!o.hush)toast(msg||"已儲存");return Promise.resolve(true)}   /* 新手引導的練習模式（tour.js）：不寫入 */
  return !o.quiet&&(o.block||fsRemoves())?busyRun(()=>fsQueue(msg,o),"儲存中…"):fsQueue(msg,o)};
/* a 原地改成跟 b 一樣（物件、陣列本身不換；陣列裡有 id 的項目照 id 對）。回傳 a（型別不同時回傳 b） */
function fsSync(a,b){
  const obj=x=>!!x&&typeof x==="object";
  if(!obj(a)||!obj(b)||Array.isArray(a)!==Array.isArray(b))return b;
  if(Array.isArray(a)){
    const byId=new Map(a.filter(x=>obj(x)&&x.id).map(x=>[x.id,x]));
    const out=b.map((y,i)=>obj(y)&&y.id?(byId.has(y.id)?fsSync(byId.get(y.id),y):y):fsSync(a[i],y));
    a.length=0;a.push(...out);return a;
  }
  for(const k of Object.keys(a))if(!(k in b))delete a[k];
  for(const k of Object.keys(b))a[k]=fsSync(a[k],b[k]);
  return a;
}
/* ---------- 多人同時改（2026-12-27，DievE：同一個部門的人同時改不同張卡片不能互相擋） ----------
   以前一撞到就整批不存、之後也一直存不進去。最常撞的不是卡片，是大家共用的那幾份：每次存檔都會重排的每週報告、寫進母議題的處理紀錄。
   - 存檔時撞到別人剛存的（conflict）：重讀，把三份併起來（store-merge.js：上次讀到的、這台改的、伺服器最新的），再存一次，最多 FS_TRY 次；平常沒撞到不會多讀。
   - 併好的馬上接回畫面（fsMove）：別人改的看得到，這台還沒存的留著。
   - 正在編輯的那張、對話框開著的時候不在使用者手底下換內容：那幾項記在 storeFsBase.late（key → [原本接在哪一份, 伺服器最新的]），編輯完或下一次存檔時再接（fsLate）。
   - 真的併不起來的（同一張卡片的名稱、時間兩邊改成不一樣，或別人刪掉了）：只有那一張不存，其他照存；問一次要不要重新載入。
     選「取消」＝留在畫面上，記在 told，那一張沒有再改就不重複問（離開這一頁之前再問一次，fsHeld）。它也記在 late，下一次存檔會再試一次。 */
const FS_TRY=8;
let fsMixed=new Set(),fsTwin=0,fsBack=[];   /* fsMixed＝跟別人的修改併過的項目（live.js 的「復原」不給復原，會連別人的一起退掉；kpSave 開始時拿掉自己那一張，之後不管是哪一輪併的都算）；fsTwin＝兩邊改了同一行、兩行都留著的有幾行；fsBack＝要刪、但別人剛改過而放回來的，下一輪說一聲 */
const fsKeyOf=key=>key[0]==="s"?"settings/":(key[0]==="e"?"events/":"issues/")+key.slice(2);   /* 正在編輯的（render.js 的 cardEdit）是資料的哪一項 */
const fsEditKey=()=>editing?fsKeyOf(cardEdit):"";
const fsLock=k=>fsDlgOpen()||editing&&(cardEdit.startsWith("s:")||k===fsEditKey())||typeof wrOn==="function"&&wrOn(k);   /* wrOn：在每週報告裡打到一半的那一張（week.js） */
/* 還有併不起來、留在畫面上沒存進去的（問過、選了「取消」）；給 key＝那一項是不是 */
const fsHeld=key=>!!storeFsBase&&[...storeFsBase.told.keys()].some(k=>(!key||k===key)&&storeFsBase.late.has(k));
/* 「取消」要回到的樣子不只一份：正在編輯的（snapshot），還有已經送出、還沒存完的議題（save.js 的 fsSave 記在 fsSnaps，{s}；存的時候可以去編輯別張，snapshot 會換掉）。每一份都要跟著接 */
const fsSnaps=new Set();
const fsSnapEach=fn=>{const on=j=>{const s=JSON.parse(j);return JSON.stringify(fn(s)||s)};if(snapshot)snapshot=on(snapshot);fsSnaps.forEach(h=>{h.s=on(h.s)})};
/* s 裡的這幾項（keys）換成 from 的 */
const fsKeep=(s,from,keys)=>{for(const k of keys){const v=StoreMerge.get(from,k);StoreMerge.put(s,k,v&&fsCopy(v),from)}return s};
/* 只有這一項（key＝cardEdit）沒存進去、要回到編輯：「取消」要回到的樣子＝現在的畫面，這一項換回編輯前（was）。這段時間按過儲存、還在排隊的別項不能跟著退掉 */
const fsBefore=(was,key)=>{const k=fsKeyOf(key),s=fsKeep(fsCopy(state),JSON.parse(was),[k]);fsLinks(s,fsEvIds([k]));return JSON.stringify(s)};
/* 併過的資料裡，程式自己寫的那兩種照合起來的內容重算：卡片（ids）寫進母議題的處理紀錄、這一週的每週報告（weekly.js） */
const fsLinks=(s,ids)=>withState(s,()=>ids.forEach(id=>{const e=state.events.find(x=>x.id===id);if(e)syncLink(e);else state.issues.forEach(i=>{i.markers=i.markers.filter(m=>m.evId!==id)})}));
const fsDerive=(s,ids)=>{fsLinks(s,ids);withState(s,weekAutoSync)};
const fsEvIds=keys=>[...keys].filter(k=>k.startsWith("events/")).map(k=>k.slice(7));
/* 把畫面（與「取消」要回到的）從 from 改接到 to；clash＝這一次併不起來的（key → [上次讀到的, 伺服器的]） */
function fsCarry(from,to,clash=new Map()){
  const S=StoreMerge,late=storeFsBase.late,step=(k,x,y)=>late.set(k,[late.has(k)?late.get(k)[0]:x,y]),m=S.merge(from,fsCopy(state),to);
  clash.forEach(([x,y],k)=>step(k,x,y));
  for(const k of S.keysOf(from,to)){const x=S.get(from,k),y=S.get(to,k);
    if(!clash.has(k)&&JSON.stringify(x)!==JSON.stringify(y)&&(late.has(k)||fsLock(k)||m.clash.has(k)))step(k,x,y)}
  m.both.forEach(k=>fsMixed.add(k));fsTwin+=m.twin;fsBack.push(...m.back);
  fsSync(state,fsKeep(m.state,state,late.keys()));
  fsSnapEach(s=>fsSync(s,fsKeep(S.merge(from,s,to).state,s,late.keys())));
}
/* 重新讀到 r：換成比對基準，畫面從 from 接過去 */
function fsMove(r,from){
  try{const b=fsBaseOf(r),old=storeFsBase;b.late=old.late;b.told=old.told;storeFsBase=b;storeLagSet("");fsCarry(from,fsCopy(b.state));fsLateSoon()}
  catch(e){console.error("併入重新讀到的內容",e);storeFsBase=null}   /* 併到一半出錯：畫面不能再存回去，先唯讀，重新整理後再編輯 */
}
/* 手動重新讀到的（強制刷新、放回學期資料）換上畫面：有併不起來、留著還沒存的就接過去，不丟掉 */
const storeFsTake=r=>{if(!fsHeld()&&!fsLeft())return storeFsUse(r);fsMove(r,storeFsBase.state);acctNamesFill()};
/* late 裡已經可以接的（不在編輯、沒有對話框）接上最新的；併不起來的留著 */
function fsLate(){
  const S=StoreMerge,{late,told,state:near}=storeFsBase,s=fsCopy(state),done=new Map(),back=[];
  const on=(s,k,[x,y])=>{const r=S.item(k,x,S.get(s,k),y);if(r.bad.length)return null;S.put(s,k,r.v,near);return r};
  for(const [k,xy] of [...late]){if(fsLock(k))continue;
    const o=on(s,k,xy);if(!o)continue;
    late.delete(k);told.delete(k);done.set(k,xy);fsTwin+=o.twin;if(o.both)fsMixed.add(k);if(o.back)back.push(k)}
  if(!done.size)return 0;
  back.forEach(k=>near.issues.forEach(b=>b.markers.filter(m=>m.evId===k.slice(7)).forEach(m=>{const i=S.get(s,"issues/"+b.id);if(!i)return;const j=i.markers.findIndex(x=>x.id===m.id);i.markers.splice(j<0?i.markers.length:j,j<0?0:1,fsCopy(m))})));   /* 刪不掉、放回來的卡片：刪的時候拿掉的連結（unlinkEv）也接回去 */
  fsBack.push(...back);fsLinks(s,fsEvIds(done.keys()));   /* 打字時寫進母議題的是舊的那張，照合起來的重寫 */
  fsSync(state,s);fsSnapEach(p=>done.forEach((xy,k)=>on(p,k,xy)||S.put(p,k,xy[1]&&fsCopy(xy[1]),near)));   /* 編輯前的那份接不起來（之前問過、留著沒存的）：取消就回到伺服器最新的 */
  return done.size;
}
/* 編輯完但沒有要存的（沒改、按取消）：不用等下一次存檔，過一下就接上 */
let fsLateT=0;
function fsLateSoon(){
  clearTimeout(fsLateT);if(!storeFsBase||!storeFsBase.late.size)return;
  fsLateT=setTimeout(()=>{if(!storeFsBase)return;
    if(!fsBusy()&&fsLate()&&!editing&&!fsDlgOpen())render();
    if([...storeFsBase.late.keys()].some(fsLock))fsLateSoon()},800);
}
/* 完成這一段：換到別張卡片的時間標記在寫入時換了新的 ID（store-write.js 的 movedTimes，寫的是 draft）。把同樣的換法套到 s（畫面資料、送出時的那一份） */
function fsMoved(sent,draft){
  const m=new Map();
  (sent.events||[]).forEach((e,i)=>(e.times||[]).forEach((t,j)=>{const d=((draft.events||[])[i]||{times:[]}).times[j];if(d&&d.id!==t.id)m.set(e.id+"\n"+t.id,d.id)}));
  return m;
}
function fsMovedApply(s,m){
  if(!m.size)return;
  (s.events||[]).forEach(e=>{(e.times||[]).forEach(t=>{const n=m.get(e.id+"\n"+t.id);if(!n)return;
    (e.blocks||[]).forEach(b=>{if(b.timeId===t.id)b.timeId=n});
    (s.issues||[]).forEach(i=>(i.markers||[]).forEach(x=>{if(x.evId===e.id&&x.tmId===t.id)x.tmId=n}));
    t.id=n})});
}
/* ---------- 還沒寫進去的（2026-12-28） ----------
   沒存成、修改還留在畫面上（視窗裡選了「取消」，或在每週報告裡打字時斷線）：沒有連上網路的，連上了自己再存一次（fsLeftGo）；
   離開這一頁之前也先存一次，存不成就問（events.js 的 leaveWait）。fsLeftOn＝上一次沒存成；fsLeft＝而且真的還有沒寫進去的（跟寫入時送出的同一份比：正在編輯的那一張看編輯前的樣子，它自己會存、會問；每週報告是程式排的，不算） */
let fsLeftOn=false,fsLeftTry=0;
const fsLeftN=()=>{if(!fsLeftOn||!storeFsBase)return 0;const s=editing&&snapshot?JSON.parse(snapshot):state,b=storeFsBase.state;   /* 有幾項 */
  return StoreMerge.keysOf(s,b).filter(k=>!k.startsWith("weeks/")&&!StoreMerge.same(k,StoreMerge.get(s,k),StoreMerge.get(b,k))).length};
const fsLeft=()=>fsLeftN()>0;
async function fsLeftGo(){
  while(fsLeft()&&(fsBusy()||fsDlgOpen()||tourSand()))await new Promise(r=>setTimeout(r,500));   /* 視窗正在問要不要放棄：等他回答；新手練習中不寫入：等練習結束 */
  if(!fsLeft())return;
  if(await fsPersist("",{quiet:true})){if(!fsLeft())toast(editing?"已重新連線，其他的修改存好了":"已重新連線，剛剛的修改存好了");return}
  const f=fsFail;if(f&&!f.net&&(f.keep||!f.keys)){toast(f.m);fsFailSoon(f)}   /* 斷線的時候別人也改了、或存不進去了：跟平常存檔一樣問 */
}
/* 沒存成、要回到編輯那一張：存的途中又改了別的（sent0＝開始存那一刻的畫面，存的時候放在 fsSnaps，重讀過也跟著接），「取消」「放棄修改」要回到的樣子（was）也要有，不能跟著這一張一起退掉 */
const fsAfter=(was,sent0)=>{const M=StoreMerge,w=JSON.parse(was),sent=JSON.parse(sent0),ks=M.keysOf(sent,state).filter(k=>!M.same(k,M.get(sent,k),M.get(state,k)));
  return ks.length?JSON.stringify(fsKeep(w,M.merge(sent,fsCopy(state),w).state,ks)):was};
async function fsPersistRun(msg,o={}){
  fsLastErr="";fsFail=null;fsTwin=0;
  if(!storeFsBase){const m=storeNote();if(!o.quiet)toast(m);fsLastErr="只能檢視";fsFail={m};return false}
  fsLate();const first=storeFsBase;
  const opt={admin:fsAdmin(),super:fsRole()==="super"},clash=new Map([...storeFsBase.late.keys()].filter(k=>!fsLock(k)).map(k=>[k,!StoreMerge.get(storeFsBase.state,k)])),back=fsBack.splice(0).map(k=>StoreMerge.get(state,k)).filter(Boolean);   /* clash：key → 是不是被別人刪掉了 */
  const me=acct.user&&acct.user.uid,wrote=x=>{if((x.wrote||[]).some(([p])=>!p.startsWith("weeks/")))part=true};   /* part：除了每週報告，已經有東西寫進去了 */
  const draw=()=>{try{if(!(editing||fsDlgOpen()||typeof kpSaving!=="undefined"&&kpSaving))render()}catch(e){console.error(e)}};   /* 編輯中、對話框開著、卡片正在存（live.js 的 kpSave 存完自己會畫）：不重畫（游標與填到一半的欄位留著），資料已經更新，下次重畫就是新的 */
  let base=storeFsBase,err=null,part=false,landed=[],weekLater=false,sent=fsKeep(editing&&snapshot?JSON.parse(snapshot):fsCopy(state),base.state,base.late.keys());
  let mine=fsCopy(sent);   /* 使用者改的（還沒加上程式自己重算的處理紀錄、每週報告）：接回畫面時拿它來比，重算出來的才會當成新讀到的放進畫面 */
  const moved=d=>{if(!d)return;const m=fsMoved(sent,d);[state,sent,...(mine===sent?[]:[mine])].forEach(s=>fsMovedApply(s,m))};   /* 寫進去的（含只寫了一部分、不確定有沒有寫進去）：畫面上的時間標記換成寫入時用的 ID，下次儲存才對得上 */
  fsDerive(sent,fsEvIds(base.late.keys()));
  try{
    const W=await storeWriteGet();
    for(let n=0;;n++){
      try{const done=await W.saveDept(CFG.firebase,CFG.deptId,base,fsCopy(sent),opt);moved(done.draft);wrote(done);landed=done.landed||[];break}
      catch(e){
        moved(e.draft);wrote(e);if(part&&e.code!=="conflict")toast("部分修改已寫入，正在補寫其餘的修改…");
        if(!(["conflict","permission-denied"].includes(e.code)||e.committed>0)||n>=FS_TRY)throw e;
        if(e.code==="conflict")await new Promise(ok=>setTimeout(ok,60+Math.random()*200*(n+1)));   /* 等一下再重讀，讀完馬上併、馬上存：讀到跟存之間越短，越不會又被別人搶先 */
        let r;try{r=await storeFsLoad(true)}catch(x){throw e.committed>0||e.code!=="conflict"||!x||!x.code?e:x}
        if(!storeFsBase||(acct.user&&acct.user.uid)!==me)throw e;   /* 等的時候登出或換了帳號：讀到的是另一個身分看得到的，不能拿來併 */
        let to=fsBaseOf(r),m=StoreMerge.merge(base.state,sent,to.state);
        if([...m.clash.values()].some(x=>x.gone))try{to=fsBaseOf(await storeFsLoad(true));m=StoreMerge.merge(base.state,sent,to.state)}catch(_){throw e}   /* 進行中與已完成是分開讀的，別人剛好在中間結案的那張會兩邊都沒有：說「被刪掉」之前再讀一次 */
        const k=e.code==="conflict"?"src":"state";
        if(!(e.committed>0)&&JSON.stringify(to[k])===JSON.stringify(base[k]))throw e;   /* 重讀出來跟上次一樣：再試也一樣，不要一直重讀。沒有權限的先重讀再說，因為別人刪掉的那一份讀不到，規則回的也是「沒有權限」 */
        const bad=new Map([...m.clash.keys()].map(k=>[k,[StoreMerge.get(base.state,k),StoreMerge.get(to.state,k)]]));
        m.clash.forEach((v,k)=>clash.set(k,v.gone));m.back.forEach(k=>back.push(StoreMerge.get(m.state,k)));m.both.forEach(k=>fsMixed.add(k));fsTwin+=m.twin;
        fsDerive(m.state,fsEvIds([...m.both,...m.clash.keys(),...[...m.clash.keys()].some(k=>k.startsWith("issues/"))?m.state.events.filter(x=>!StoreMerge.same("events/",x,StoreMerge.get(to.state,"events/"+x.id))).map(x=>"events/"+x.id):[]]));
        weekLater=n>=4;   /* 好幾個人一直同時存：每週報告先不搶，卡片先存進去，等一下再補 */
        if(weekLater)m.state.weeks=fsKeep({weeks:m.state.weeks},to.state,m.state.weeks.filter(wkLive).map(w=>"weeks/"+w.id)).weeks;
        const from=storeFsBase===base?mine:storeFsBase.state,twin=fsTwin;to.late=storeFsBase.late;to.told=storeFsBase.told;
        storeFsBase=base=to;fsCarry(from,m.state,bad);fsTwin=twin;sent=mine=m.state;
      }
    }
  }catch(e){err=e}
  if((!err||part)&&storeFsBase===base&&mine!==sent){fsCarry(mine,sent);mine=sent}   /* 有寫進去、中間沒有重讀過：程式重算的每週報告、處理紀錄也放上畫面（完全沒寫進去的不放，不然選「放棄修改」時每週報告還是沒存成的名稱）。不然存完剛好讀不到新的，畫面上少那一份，下一次會被當成使用者刪掉的 */
  fsLateSoon();
  const say=(code,text)=>{const m=part?FS_PART[code]||"部分修改已寫入；其餘沒有儲存（還在畫面上）":FS_ERR[code]||"儲存失敗";
    fsLastErr=part?"部分修改已寫入":text||"";fsFail={m,net:code==="unavailable",part}};
  const WHY={conflict:"資料剛被別人改過","permission-denied":"沒有權限",unavailable:"沒有連上網路",badtime:"時間格式不正確",gone:"已經被別人刪掉"};
  fsLeftOn=!!err;
  if(err){if(storeFsBase&&storeFsBase!==first)draw();say(err.code,WHY[err.code]);const wait=o.hush&&fsFail.net&&!part;
    if(fsFail.net)setTimeout(()=>storeWhenBack("left",fsLeftGo),storeGap(++fsLeftTry));
    if(!o.quiet){toast(wait?"沒有連上網路，連上後會自動存好":fsFail.m);if(!wait)fsFailSoon(fsFail)}return false}
  fsLeftTry=0;
  let r=null;
  try{r=await storeFsLoad(true)}catch(e){fsReadErr("儲存後重新讀取",e);if(storeFsBase===base)fsBaseSet(CFG.deptId,base,landed)}   /* 已經寫入、但斷線讀不到新的：比對基準換成剛寫進去的（之後按「放棄修改」回到的是存好的樣子），畫面留著繼續改 */
  if(r&&storeFsBase){const from=storeFsBase===base?mine:storeFsBase.state;fsMove(r,from);
    if(storeFsBase)from.events.forEach(x=>{const y=StoreMerge.get(storeFsBase.state,"events/"+x.id);if(!StoreMerge.same("events/",x,y))fsMixed.add("events/"+x.id)})}
  draw();
  if(weekLater)setTimeout(()=>{if(storeFsBase&&!editing&&!fsBusy()&&canEdit()&&!PageFx.leaving())fsPersist("",{quiet:true})},4e3+Math.random()*4e3);
  /* 併不起來的：問過、之後沒有再改的不重複問 */
  const now=k=>JSON.stringify(StoreMerge.get(state,k)||null),lost=[...clash].filter(([k])=>storeFsBase&&storeFsBase.told.get(k)!==now(k));
  if(lost.length){
    const code=lost.every(([,gone])=>gone)?"gone":"conflict";say(code,WHY[code]);fsFail.keys=new Set(lost.map(([k])=>k));   /* keys＝沒存進去的只有這幾項，其他都存好了 */
    fsFail.keep=()=>{if(storeFsBase)lost.forEach(([k])=>{if(k!==fsEditKey())storeFsBase.told.set(k,now(k))})};   /* 正在編輯的那一張存的時候再問 */
    if(!o.quiet){toast(fsFail.m);fsFailSoon(fsFail)}
    return false;
  }
  if(back.length){const x=back[0],m=`「${x.name||x.title||(x.date?"每週報告":"這一項")}」剛被別人改過，沒有刪除`;fsLastErr="剛被別人改過";fsFail={m,keys:new Set()};toast(m);return false}
  if(!o.quiet&&!o.hush)toast(msg||"已儲存");
  if(fsTwin)toast("有人同時改了同一行，兩邊寫的都留著");
  return true;
}
const sortKeys=v=>v&&typeof v==="object"?Array.isArray(v)?v.map(sortKeys):Object.keys(v).sort().reduce((o,k)=>(o[k]=sortKeys(v[k]),o),{}):v;   /* 比對用（meeting.js） */
const fsDlgOpen=()=>!!document.querySelector("dialog[open]:not(.dlg-ghost)");   /* 正在淡出的分身（dialog.js）不算 */
/* 比對基準 b 換掉幾份文件：docs＝[[路徑, 原始內容]…]，沒有內容＝這份不在了。比對用的畫面資料也照新的重算（被別人刪掉的不會被當成新的再建一次）。
   store-write.js 用：斷線時其實寫進去了的（settle）、後面沒寫成時前面已經寫進去的那幾份，換成自己剛寫的 */
function fsBaseSet(dept,b,docs){
  for(const [p,data] of docs){
    const [col,id]=p.split("/"),d=data?{id,...StoreMap.plain(data)}:null,o=b.orig[col==="deptSettings"?"settings":col];
    if(col==="deptSettings")b.src.settings=d;else b.src[col]=(b.src[col]||[]).filter(x=>x.id!==id).concat(d||[]);
    if(data)o[id]=data;else delete o[id];
  }
  b.state=JSON.parse(JSON.stringify(normalize(StoreMap.toState(dept,b.src))));
}
/* 沒存成時問一聲，回傳 true＝修改放棄了、false＝留在原畫面（修改還在）。別的對話框開著就等它關掉再問；fsAsk＝還在等回答的那一次、fsAsking＝已經問出來了。
   重新載入＝讀最新的內容；沒有網路（f.net，或重新載入時才發現讀不到）讀不到，改成「放棄修改」＝回到改之前的樣子，不必連線：
   編輯中的回到編輯前；不是編輯中的、已經寫進去一部分的（f.part）回到上次讀到的樣子（跟比對基準一樣，之後不會拿舊的蓋掉別人的） */
let fsAsk=null,fsAsking=false;
function fsFailSoon(f){
  return fsAsk||(fsAsk=(async()=>{do await new Promise(r=>setTimeout(r,fsDlgOpen()?500:0));while(fsDlgOpen());fsAsking=true;return fsFailAsk(f)})().finally(()=>{fsAsk=null;fsAsking=false}));
}
async function fsFailAsk(f){
  if(await ask("儲存失敗",[],{keep:true,danger:f.net?"放棄修改":"重新載入",note:f.m+(f.net?!editing&&fsLeftN()>1?"\n還沒存進去的都會回到改之前的樣子。":"":"\n重新載入會換成最新的內容，還沒存進去的修改會不見。")})!=="delete"){if(f.keep)f.keep();return false}
  let r=null;if(!f.net)try{while(fsBusy())await fsBusy();r=await storeFsLoad(true)}catch(e){fsReadErr("重新載入",e);return fsFailAsk({m:"沒有連上網路，讀不到最新的內容",net:true,part:f.part})}
  kpSt=null;
  if(!r&&editing&&!f.part){
    if(!f.own||f.own.key===cardEdit){dirty=true;cancelEdit();return true}
    const k=fsKeyOf(f.own.key),old=JSON.parse(f.own.s),back=s=>{fsKeep(s,old,[k]);fsLinks(s,fsEvIds([k]));return s};   /* 沒存成的是上一張（save.js 的 fsSave），現在已經在編輯別張：只把上一張換回去，正在打的不動 */
    fsSync(state,back(fsCopy(state)));snapshot=JSON.stringify(back(JSON.parse(snapshot)));render();return true}
  editing=false;cardEdit="";dirty=false;ifFld=null;kp=null;
  if(r)storeFsUse(r);else if(storeFsBase){storeFsBase.late.clear();storeFsBase.told.clear();state=normalize(fsCopy(storeFsBase.state));fsLeftOn=false}
  render();return true;
}
/* 要離開的（live.js 的 lvEndEdit、events.js 的 leaveWait）沒存成時：正在問的就等回答。true＝修改放棄了，照原本要去的地方走；選「取消」、還沒問出來（別的對話框開著）＝false，留下來 */
const fsGaveUp=async()=>(fsAsking||!!fsAsk&&!fsDlgOpen())&&await fsAsk&&!editing;
/* 這一項（k）沒存進去：f＝fsFail。只有別的項目沒存進去的話，這一項其實存好了 */
const fsLost=(f,k)=>!f||!f.keys||f.keys.has(k);
/* 正在編輯的卡片（key＝cardEdit）併不起來、使用者選了「取消」：寫的字留在畫面上、離開編輯。原位編輯器沒有「取消」鈕，不這樣就會鎖在這一張 */
function fsLetGo(f,key){
  if(!f||!f.keys||!f.keep||!editing||cardEdit!==key)return;
  morph(()=>{editing=false;cardEdit="";dirty=false;ifFld=null;kp=null;f.keep();render()});
}
