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
/* 02D：稽核紀錄屬於哪個部門（編輯紀錄、各部門編輯量用）：部門設定的修改＝那個部門；卡片刪除、議題／週報／標籤的刪除（D-d）＝被刪文件的部門；其他（角色、邀請、遷移）不算 */
const fsAuditDept=a=>a.col==="deptSettings"&&a.action==="update"?a.docId
  :(a.col==="cards"&&a.action==="purge")||(["issues","weeks","labels"].includes(a.col)&&a.action==="delete")?(a.before||{}).deptId||"":"";
/* 讀到的內容放上畫面，並記下這一份（寫入時拿它跟畫面比對，只寫改過的文件）；讀取失敗時 storeFsBase＝null（唯讀，不會把空白或舊的畫面存回去）。
   登入的人接著先把寫入的程式載好（storeWriteGet）：第一次存檔剛好斷線時，才不會連程式都載不到。這裡載不到就算了，存檔時會再載 */
let storeFsBase=null;
function storeFsUse(r){storeLagSet(r.stale?"old":"");state=normalize(r.data);storeFsBase={src:r.src,orig:r.orig,state:JSON.parse(JSON.stringify(state))};acctNamesFill();acctKnown.then(()=>acct.user&&storeWriteGet()).catch(()=>{})}
/* 重新讀到的（已經換成 storeFsBase）併進畫面：sent＝畫面從哪一份改出來的，跟它不一樣的（還沒存進去的修改）留著，其他換成新的；留著的那幾份如果別人也改過，下次儲存會被擋下（fsHoldForeign）。
   prev＝之前比對的那一份、wrote＝這一輪自己寫的文件。存完重讀、補寫沒寫完（fsPersistRun）、連上後重讀（storeAgain）用同一套 */
const fsBaseOf=r=>({src:r.src,orig:r.orig,state:JSON.parse(JSON.stringify(normalize(r.data)))});
function fsJoin(sent,prev,wrote=new Set()){
  try{
    const fresh=JSON.stringify(storeFsBase.state);storeLagSet("");
    fsRebase(state,sent,JSON.parse(fresh));
    fsHoldForeign(prev,wrote);
    if(editing&&snapshot)snapshot=JSON.stringify(fsRebase(JSON.parse(snapshot),sent,JSON.parse(fresh)));   /* 寫入途中開始的編輯：「取消」要回到的那一份也跟上 */
  }catch(e){console.error("併入重新讀到的內容",e);storeFsBase=null}   /* 併到一半出錯：畫面不能再存回去，先唯讀，重新整理後再編輯 */
}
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
   還沒存進去的修改（存檔失敗後選了留著）照樣留在畫面上（fsJoin）。連上了還是讀不到，馬上再試兩次，之後隔 1、2、4…最久 10 分鐘試一次 */
const storeHeld=()=>editing||dirty||!!fsBusy()||fsDlgOpen()||typeof tourSand==="function"&&tourSand();
async function storeAgain(){
  if(!storeLag||storeAgainOn)return;storeAgainOn=true;
  try{
    for(;;){
      while(storeLag&&storeHeld())await new Promise(r=>setTimeout(r,1500));
      if(!storeLag)return;
      const my=acctReloadSeq,r=await storeFsLoad(true);
      if(!storeLag)return;if(storeHeld()||my!==acctReloadSeq)continue;   /* 讀的時候換了帳號：那是上一個身分讀到的 */
      storeFsErr=null;const prev=storeFsBase;if(prev){storeFsBase=fsBaseOf(r);fsJoin(prev.state,prev);acctNamesFill()}else storeFsUse(r);
      render();toast("已重新連線，內容已更新");return;
    }
  }catch(e){fsReadErr("重新連線",e);if(e&&e.code==="permission-denied"){storeFsErr=e;storeLagSet("");return}
    const n=++storeLagN;setTimeout(()=>{if(storeLag)storeWhenBack("dept",storeAgain)},n<3?0:Math.min(10,2**(n-3))*6e4)}
  finally{storeAgainOn=false}
}

/* ---------- 02D：firestore 模式的儲存（save.js 的 persist 交給這裡） ----------
   store-write.js 算出改了哪些文件、照規則要求的形狀分批寫入（每批規則讀取不超過 20 次）；每一批用交易，先確認文件還是上次讀到的版本，
   別人改過就整批不寫（不會互相蓋掉）。成功後重新讀這個部門。失敗：畫面上的修改留著，提示原因並可以重新載入。
   02D 審查：前面的批已寫入、後面失敗（e.committed＞0）時，重新讀一次，用新讀到的內容當比對基準，只補寫這次要寫、還沒寫進去的文件
   （fsFinish；最多試 3 輪）。期間被別人改過的文件不寫，比對基準留在舊的那一份（下次儲存照樣被版本檢查擋下，不會蓋掉別人的）。 */
let storeWriteMod=null,fsLastErr="",fsFail=null;   /* fsFail＝這一次沒存成：m（視窗裡的那一句）、net（沒有網路）、part（已經寫進去一部分） */
const storeWriteGet=()=>storeWriteMod||(storeWriteMod=storeModLoad("store-write.js","board-store-write-ready","BoardStoreWrite").catch(e=>{storeWriteMod=null;throw e}));
const FS_ERR={conflict:"資料剛被別人改過，沒有儲存","permission-denied":"沒有權限，沒有儲存",unavailable:"沒有連上網路，沒有儲存",badtime:"時間格式不正確，沒有儲存",gone:"已經被別人刪掉，沒有儲存"};
const FS_PART={conflict:"部分修改已寫入；有的資料剛被別人改過，那部分沒有儲存（還在畫面上）","permission-denied":"部分修改已寫入；其餘沒有權限、沒有儲存（還在畫面上）",
  unavailable:"部分修改已寫入；其餘因為沒有連上網路沒有儲存（還在畫面上）"};
/* ---------- 背景儲存（2026-11-30）----------
   畫面先變、寫入在背景跑，不蓋「處理中」、不擋操作：一次只跑一輪寫入（fsRun）；寫到一半又有新的修改就排一輪（fsNext，排隊中的修改合成一輪），
   前一輪成功才接著寫、失敗就不寫（修改留在畫面上，只問一次）。每一輪寫的是開始那一刻的畫面資料（sent）；寫完重新讀回來的內容用 fsRebase 併回畫面：
   送出後沒再動過的項目換成剛讀到的（原地更新，還開著的對話框、編輯中的卡片手上拿的物件照樣有效），送出後才改的留著等下一輪。
   仍然蓋「處理中」等寫完的：這次修改有刪掉東西（卡片、議題、週報、標籤；永久刪除分好幾批寫，不能中途再改）、o.block（匯入備份）。
   離開這一頁（回主頁、換部門）時還沒寫完：pagefx.js 的 leave 等 fsIdle() 再走；直接關分頁由 events.js 的 beforeunload 提醒。
   o.quiet（03 原位編輯器）：成功、失敗都不跳提示，失敗原因放在 fsLastErr（畫面在卡片上顯示儲存回饋）；要不要跳視窗由卡片決定（live.js 的 kpSave，用 fsFail） */
let fsRun=null,fsNext=null,fsNextArg=null;
const fsBusy=()=>fsNext||fsRun||(typeof termBusy==="function"?termBusy():null);
const fsIdle=()=>fsBusy()||(typeof agIdle==="function"?agIdle():null);   /* 還在寫（或排隊中；學期資料勾的保留、會議資料的自動存也算，termdata.js、meeting.js）＝等它的 Promise；都寫完＝null。
   會議資料有還沒存的，叫一次就會存一次：只給離開前用，不要拿來一直問（一直問的用 fsBusy） */
const FS_LISTS=["events","issues","weeks","labels"];
const fsRemoves=()=>!!storeFsBase&&FS_LISTS.some(k=>{const now=new Set((state[k]||[]).map(x=>x.id));return (storeFsBase.state[k]||[]).some(x=>!now.has(x.id))});
function fsQueue(msg,o){
  if(!fsRun){const p=fsRun=fsPersistRun(msg,o).catch(e=>{console.error("背景儲存",e);fsLastErr="";return false}).finally(()=>{if(fsRun===p)fsRun=null});return p}   /* 一定回 true／false，不丟例外（排隊與 fsIdle 才不會卡住） */
  fsNextArg={msg:msg||(fsNextArg&&fsNextArg.msg)||"",o:{quiet:!!o.quiet&&(!fsNextArg||!!fsNextArg.o.quiet)}};   /* 排隊中有一個要提示就提示 */
  return fsNext||(fsNext=fsRun.then(ok=>{const a=fsNextArg;fsNext=fsNextArg=null;return ok?fsQueue(a.msg,a.o):false}));
}
const fsPersist=(msg,o={})=>{if(typeof tourSand==="function"&&tourSand()){if(!o.quiet)toast(msg||"已儲存");return Promise.resolve(true)}   /* 新手引導的練習模式（tour.js）：不寫入 */
  weekAutoSync();return !o.quiet&&(o.block||fsRemoves())?busyRun(()=>fsQueue(msg,o),"儲存中…"):fsQueue(msg,o)};   /* weekAutoSync：這一週的每週報告跟著這次儲存重排（weekly.js） */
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
/* 寫完重新讀到 fresh 之後，把它併進 local（畫面資料，原地改）：sent＝這一輪送出時的畫面資料。
   有 id 的清單（卡片、議題、週報、標籤…）一項一項看：跟送出時一樣＝換成 fresh 的（fresh 沒有＝被別人刪了，拿掉）；送出後才新增或改過＝留 local 的；
   別人新增的接上。送出後清單的順序沒動過就照 fresh 的順序。其他欄位：跟送出時一樣就換成 fresh 的 */
function fsRebase(local,sent,fresh){
  const J=JSON.stringify,ids=a=>Array.isArray(a)&&a.every(x=>x&&typeof x==="object"&&x.id);
  for(const k of new Set([...Object.keys(local),...Object.keys(fresh)])){
    const L=local[k],S=sent[k],F=fresh[k];
    if(!(ids(L)&&ids(F)&&(S===undefined||ids(S)))||!(L.length||F.length)){if(J(L)===J(S)){if(k in fresh)local[k]=fsSync(L,F);else delete local[k]}continue}
    const sm=new Map((S||[]).map(x=>[x.id,x])),lm=new Map(L.map(x=>[x.id,x])),fm=new Map(F.map(x=>[x.id,x]));
    const same=x=>sm.has(x.id)&&J(sm.get(x.id))===J(x);
    const mine=L.filter(x=>!same(x)&&!fm.has(x.id));   /* 送出後才新增的（或改過、但新資料庫已經沒有的） */
    const keepOrder=J(L.map(x=>x.id))!==J((S||[]).map(x=>x.id));
    const out=keepOrder
      ?[...L.filter(x=>!same(x)||fm.has(x.id)).map(x=>same(x)?fsSync(x,fm.get(x.id)):x),...F.filter(f=>!lm.has(f.id)&&!sm.has(f.id))]
      :[...F.filter(f=>lm.has(f.id)||!sm.has(f.id)).map(f=>{const x=lm.get(f.id);return !x?f:same(x)?fsSync(x,f):x}),...mine];
    L.length=0;L.push(...out);
  }
  return local;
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
async function fsPersistRun(msg,o={}){
  fsLastErr="";fsFail=null;
  if(!storeFsBase){const m=storeNote();if(!o.quiet)toast(m);fsLastErr="只能檢視";fsFail={m};return false}
  const opt={admin:fsAdmin(),super:fsRole()==="super"},sentJ=JSON.stringify(state),sent=JSON.parse(sentJ),base=storeFsBase;
  let err=null,W=null,draft=null,wrote=new Set();
  try{
    W=await storeWriteGet();
    const done=await W.saveDept(CFG.firebase,CFG.deptId,storeFsBase,JSON.parse(sentJ),opt);draft=done.draft;wrote=done.wrote;
  }catch(e){err=e;draft=e.draft||null}   /* 送出後斷線的可能已經寫進去了：換過的時間標記 ID 一樣套回畫面，下次儲存才對得上 */
  if(err&&err.committed>0&&err.draft){toast("部分修改已寫入，正在補寫其餘的修改…");wrote=err.intended||wrote;const r=await fsFinish(W,err,opt);err=r.err;draft=r.draft}
  if(draft){const m=fsMoved(sent,draft);fsMovedApply(state,m);fsMovedApply(sent,m)}   /* 寫進去的（含只寫了一部分、不確定有沒有寫進去）：畫面上的時間標記換成寫入時用的 ID */
  if(err){
    const why=!err.part&&["permission-denied","conflict"].includes(err.code)&&await fsGone()?"gone":err.code;   /* 被刪掉的那一份讀不到，規則回的是「沒有權限」：另外看是不是不在了，免得以為是自己的帳號有問題 */
    if(storeFsBase!==base)fsJoin(base.state,base,wrote);   /* 補寫時重新讀過、又沒寫完：別人改過的換成新的，下次儲存才不會拿舊的蓋掉 */
    const m=err.part?(FS_PART[err.code]||"部分修改已寫入；其餘沒有儲存（還在畫面上）"):(FS_ERR[why]||"儲存失敗");
    fsLastErr=err.part?"部分修改已寫入":({conflict:"資料剛被別人改過","permission-denied":"沒有權限",unavailable:"沒有連上網路",badtime:"時間格式不正確",gone:"已經被別人刪掉"})[why]||"";
    fsFail={m,net:err.code==="unavailable",part:!!err.part};
    if(!o.quiet){toast(m);fsFailSoon(fsFail)}
    return false;
  }
  let r=null;
  try{r=await storeFsLoad(true)}catch(e){fsReadErr("儲存後重新讀取",e)}   /* 已經寫入、但斷線讀不到新的：畫面與比對基準都留著繼續改，下次儲存一開始會先認出自己剛寫的（store-write.js 的 settle） */
  if(r){storeFsBase=fsBaseOf(r);fsJoin(sent,base,wrote)}
  try{if(!(editing||fsDlgOpen()||typeof kpSaving!=="undefined"&&kpSaving))render()}catch(e){console.error(e)}   /* 編輯中、對話框開著、卡片正在存（live.js 的 kpSave 存完自己會畫）：不重畫（游標與填到一半的欄位留著），資料已經更新，下次重畫就是新的 */
  if(!o.quiet)toast(msg||"已儲存");return true;
}
/* 這次改到的卡片、議題，是不是有別人已經刪掉的（重讀一次來看；讀不到＝當作沒有） */
async function fsGone(){
  let r;try{r=fsBaseOf(await storeFsLoad(true)).state}catch(_){return false}
  const J=v=>JSON.stringify(sortKeys(v));
  return ["events","issues"].some(k=>storeFsBase.state[k].some(x=>{const y=state[k].find(z=>z.id===x.id);return !!y&&!r[k].some(z=>z.id===x.id)&&J(y)!==J(x)}));
}
/* 併完之後，畫面上還有沒寫進去的修改（送出後才改的）：那些文件如果在這一輪寫入期間被別人改過或刪掉（重新讀到的版本跟上一份不同，而且不是這一輪自己寫的那幾份），
   比對基準留在上一份（fsHold）：下一輪會被版本檢查擋下、跳「資料剛被別人改過」，不會用畫面上的舊內容蓋掉別人的 */
function fsHoldForeign(prev,wrote){
  const me=typeof acct!=="undefined"&&acct.user&&acct.user.uid,b=storeFsBase,S=window.StoreMap,J=JSON.stringify;
  const B=S.desired(CFG.deptId,JSON.parse(J(b.state)),b.src,me),N=S.desired(CFG.deptId,JSON.parse(J(state)),b.src,me);
  const stampOf=d=>J([d.version,d.rev,d.updatedAt,d.state]);
  const foreign=(was,now,path)=>!!was&&(!now||(stampOf(was)!==stampOf(now)&&(!wrote.has(path)||now.updatedBy!==me)));
  const hold=[];
  for(const col of ["cards","events","issues","weeks","labels"]){
    const was=new Map((prev.src[col]||[]).map(d=>[d.id,d])),now=new Map((b.src[col]||[]).map(d=>[d.id,d]));
    for(const id of new Set([...Object.keys(B[col]||{}),...Object.keys(N[col]||{})]))
      if(J(sortKeys((B[col]||{})[id]))!==J(sortKeys((N[col]||{})[id]))&&foreign(was.get(id),now.get(id),col+"/"+id))hold.push(col+"/"+id);
  }
  if(J(sortKeys(B.settings))!==J(sortKeys(N.settings))&&foreign(prev.src.settings,b.src.settings,"deptSettings/"+CFG.deptId))hold.push("deptSettings/"+CFG.deptId);
  if(hold.length)fsHold(prev,hold);
}
const sortKeys=v=>v&&typeof v==="object"?Array.isArray(v)?v.map(sortKeys):Object.keys(v).sort().reduce((o,k)=>(o[k]=sortKeys(v[k]),o),{}):v;
const fsDlgOpen=()=>!!document.querySelector("dialog[open]:not(.dlg-ghost)");   /* 正在淡出的分身（dialog.js）不算 */
/* 補寫：e.draft＝這次要存的畫面資料（完成這一段換過 ID 的時間標記用新的 ID，重試不會再建一份）、e.intended＝這次要寫的文件。
   回傳 {err, draft}：err＝null（全部寫完）或錯誤（e.part＝已經寫入一部分）；draft＝最後寫進去的那一份。畫面上的修改一律留著 */
async function fsFinish(W,e,opt){
  const prev=storeFsBase,only=e.intended;let draft=e.draft;
  const part=(x,more)=>({err:Object.assign(x,{part:true},more),draft});
  for(let i=0;i<3;i++){
    let r;try{r=await storeFsLoad(true)}catch(_){return part(e)}   /* 讀不到：比對基準不變，提示後由使用者重新載入 */
    storeFsBase=fsBaseOf(r);
    try{draft=(await W.saveDept(CFG.firebase,CFG.deptId,storeFsBase,draft,{...opt,only,prev:prev.src})).draft;return {err:null,draft}}
    catch(e2){
      if(e2.draft)draft=e2.draft;
      if(e2.blocked&&e2.blocked.length){fsHold(prev,e2.blocked);return part(e2,{code:"conflict"})}
      if(!(e2.committed>0))return part(e2);
      e=e2;   /* 又寫進去一部分：再讀一次、繼續補 */
    }
  }
  return part(e);
}
/* 被別人改過、這次沒寫的文件：比對基準換回上次讀到的那一份（下次儲存時版本不同＝被擋下，不會蓋掉別人剛存的內容） */
const fsHold=(prev,paths)=>fsBaseSet(CFG.deptId,storeFsBase,paths.map(p=>{const [col,id]=p.split("/");return [p,(prev.orig[col==="deptSettings"?"settings":col]||{})[id]]}));
/* 比對基準 b 換掉幾份文件：docs＝[[路徑, 原始內容]…]，沒有內容＝這份不在了。比對用的畫面資料也照新的重算（被別人刪掉的不會被當成新的再建一次）。
   store-write.js 的 settle 也用：斷線時其實寫進去了的那幾份，換成自己剛寫的 */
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
  if(await ask("儲存失敗",[],{danger:f.net?"放棄修改":"重新載入",note:f.m+(f.net?"":"\n重新載入會換成最新的內容，還沒存進去的修改會不見。")})!=="delete")return false;
  let r=null;if(!f.net)try{r=await storeFsLoad(true)}catch(e){fsReadErr("重新載入",e);return fsFailAsk({m:"沒有連上網路，讀不到最新的內容",net:true,part:f.part})}
  kpSt=null;
  if(!r&&editing&&!f.part){dirty=true;cancelEdit();return true}
  editing=false;cardEdit="";dirty=false;evFld=null;ifFld=null;kp=null;
  if(r)storeFsUse(r);else if(storeFsBase)state=normalize(JSON.parse(JSON.stringify(storeFsBase.state)));
  render();return true;
}
/* 要離開的（live.js 的 lvEndEdit、events.js 的 leaveWait）沒存成時：正在問的就等回答。true＝修改放棄了，照原本要去的地方走；選「取消」、還沒問出來（別的對話框開著）＝false，留下來 */
const fsGaveUp=async()=>(fsAsking||!!fsAsk&&!fsDlgOpen())&&await fsAsk&&!editing;
