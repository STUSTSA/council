/* 核心｜會議資料存到 Google 雲端硬碟（2026-11-23；2026-12-25 重做，DievE：會議資料編輯完可以直接上傳到指定的雲端位置）
   秘書處的「行政會議資料」按「存到雲端」：先存進系統，再把那份 PDF（meeting.js 的 agPdfBlob，跟「存成 PDF」同一個樣子、同一個檔名）放進指定的雲端資料夾；
   同一場會議再按一次＝更新同一個檔，不會多一份。沒有新增伺服器：
   - 權限：用登入這裡的同一個 Google 帳號臨時取得 drive.file（fb-account.js 的 driveToken），只碰「這個網站建立的、或你在 Google 視窗裡點選過的」檔案與資料夾，看不到整個雲端硬碟。
     權杖只留在這個分頁的記憶體，不存、不印，大約一小時過期。
   - 資料夾：記在那一場會議資料的 drive 欄位（秘書處共用，換一台裝置也一樣），下一場沿用最近一次的。不寫在程式或設定檔（repo 是公開的）。
   - Google 的規定：別人建的資料夾、別人存的檔，要在 Google 的選取視窗點過一次，這個網站才能用你的帳號寫進去（每人一次）。所以先直接傳，被擋才跳選取視窗。
   要先在 Google Cloud 主控台打開的東西：docs/雲端硬碟設定.md。只有 firestore 模式（Google 登入）才有這顆按鈕；安卓 App 的內建瀏覽器不能開 Google 的確認視窗，改請人用 Chrome。 */
const Drive=(()=>{
  const TYPE="application/pdf";
  let tok="",exp=0,own="",again=false;   /* own：權杖是哪個帳號的（換人登入就不能用）；again：上次沒有同意雲端硬碟那一項，下次請 Google 重新問 */
  const fail=code=>Object.assign(new Error(code),{code});
  /* 資料夾連結（或只貼 ID）→ ID；看不懂回空字串 */
  const folderId=s=>{const t=String(s||"").trim(),m=/\/folders\/([\w-]{10,})/.exec(t)||/[?&]id=([\w-]{10,})/.exec(t)||/^([\w-]{20,})$/.exec(t);return m?m[1]:""};
  /* 沿用還沒過期的權杖，沒有就請 Google 跳視窗確認。要在點擊當下呼叫，瀏覽器才不擋 */
  async function token(){
    const me=acct.user&&acct.user.uid;if(tok&&own===me&&Date.now()<exp)return tok;
    const r=await (await acctLoad()).driveToken(again);
    if(!r.tok)throw fail(r.err);
    again=false;own=me;exp=Date.now()+50*60000;return tok=r.tok;
  }
  /* 傳一份 PDF：有 id＝換掉那個檔的內容（檔名一起換），沒有＝在 folder 裡建一個新的。回傳 {id,trashed} */
  async function send(t,{blob,name,folder,id}){
    const b="council"+Math.random().toString(36).slice(2),meta=JSON.stringify(id?{name}:{name,mimeType:TYPE,parents:[folder]});
    const body=new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: ${TYPE}\r\n\r\n`,blob,`\r\n--${b}--`]);
    let r;try{r=await fetch(`https://www.googleapis.com/upload/drive/v3/files${id?"/"+encodeURIComponent(id):""}?uploadType=multipart&supportsAllDrives=true&fields=id,trashed`,
      {method:id?"PATCH":"POST",headers:{Authorization:"Bearer "+t,"Content-Type":"multipart/related; boundary="+b},body})}catch(_){throw fail("net")}
    if(r.ok)return r.json();
    const e=(await r.json().catch(()=>({}))).error||{},why=[...(e.errors||[]),...(e.details||[])].map(x=>x.reason).join();
    if(r.status===401){tok="";throw fail("expired")}
    if(/accessNotConfigured|SERVICE_DISABLED/.test(why))throw fail("off");
    if(/insufficientPermissions|SCOPE_INSUFFICIENT/.test(why)){tok="";again=true;throw fail("scope")}
    if(/[qQ]uotaExceeded/.test(why))throw fail("full");
    if(/[rR]ateLimit/.test(why)||r.status>=500||r.status===429)throw fail("later");
    if(r.status===404||/appNotAuthorized/.test(why))throw fail("pick");   /* 這個網站還不能用這個帳號碰它（或它真的不在了） */
    throw fail(r.status===403?"deny":"error");
  }
  /* Google 的選取視窗（Picker）：only＝只列這一個（補授權用），沒有＝列出資料夾讓人選。回傳 {id,name}，關掉＝null */
  const script=src=>new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(fail("net"))};document.head.append(s)});
  async function pick(t,only,file){
    await busyRun(async()=>{if(!window.gapi)await script("https://apis.google.com/js/api.js");
      if(!(window.google&&google.picker))await new Promise((ok,no)=>gapi.load("picker",{callback:ok,onerror:()=>no(fail("net")),timeout:15000,ontimeout:()=>no(fail("net"))}))},"開啟雲端硬碟…");
    const P=google.picker,v=new P.DocsView(file?P.ViewId.DOCS:P.ViewId.FOLDERS).setMode(P.DocsViewMode.LIST);
    if(!file)v.setIncludeFolders(true).setSelectFolderEnabled(true);
    if(only)v.setFileIds(only);
    return new Promise((ok,no)=>{const w=new P.PickerBuilder().addView(v).enableFeature(P.Feature.SUPPORT_DRIVES).setOAuthToken(t).setDeveloperKey(CFG.firebase.apiKey).setAppId(String(CFG.firebase.appId||"").split(":")[1]||"")
      .setLocale("zh-TW").setTitle(file?"點這個檔案，再按「選取」":only?"點這個資料夾，再按「選取」":"選要存放的資料夾")
      .setCallback(d=>{const a=d[P.Response.ACTION],x=(d[P.Response.DOCUMENTS]||[])[0];
        if(a===P.Action.PICKED)ok(x?{id:x[P.Document.ID],name:String(x[P.Document.NAME]||"").slice(0,100)}:null);else if(a===P.Action.CANCEL)ok(null);else if(a===P.Action.ERROR){w.setVisible(false);no(fail("picker"))}}).build();w.setVisible(true)});
  }
  /* 沒存成的原因（畫面文字） */
  const SAY={net:"沒有連上網路，連上後再按一次。",load:"沒有連上網路，連上後再按一次。",font:"字型還沒下載完，等一下再按一次。",expired:"Google 的確認過期了，再按一次就會重新確認。",
    scope:"Google 視窗裡「雲端硬碟」那一項要打勾才能存，再按一次重新確認。",off:"雲端硬碟還沒開通，請系統管理員先開通。",full:"雲端硬碟的空間滿了。",later:"Google 雲端硬碟忙線中，等一下再按一次。",
    deny:"你的 Google 帳號不能寫進這個資料夾。請資料夾的擁有者把你加成編輯者，或換一個資料夾。",
    picker:"Google 的選取視窗打不開，請系統管理員檢查雲端硬碟的設定。",none:"要在 Google 的視窗點選那個資料夾才能存。視窗裡什麼都沒有的話，請資料夾的擁有者把你的 Google 帳號加成編輯者。",
    "auth/popup-blocked":"瀏覽器擋住了 Google 的確認視窗。允許這個網站開啟跳出式視窗，再按一次。","auth/user-mismatch":"要選登入這裡的同一個 Google 帳號，再按一次。",
    "auth/network-request-failed":"沒有連上網路，連上後再按一次。"};
  const say=c=>SAY[c]||`再按一次試試；一直不行請告訴系統管理員（${c||"error"}）。`;
  const quit=c=>/^(cancel|auth\/(popup-closed-by-user|cancelled-popup-request|user-cancelled))$/.test(c);   /* 自己關掉、沒按完：不算錯誤 */
  return {folderId,token,send,pick,fail,say,quit};
})();

/* ---------- 會議資料的流程 ----------
   agenda.drive＝{id 檔案,uid 誰的帳號建的,folder,folderName 資料夾,at 最後一次存的時間,sig 那時紙上文字的檢查碼}。檔案、資料夾只存 ID，連結在畫面上組 */
const agPaperSig=()=>{let h=2166136261;for(const c of $("#agDoc").textContent)h=Math.imul(h^c.codePointAt(0),16777619);return (h>>>0).toString(36)};   /* 紙上現在的字 → 短檢查碼：跟雲端那份比有沒有再改過 */
/* 存到哪個資料夾：這一場存過就是那裡，沒有就沿用最近一次存的那一場 */
function agCloudTo(){
  const of=a=>a&&a.drive&&a.drive.folder?a.drive:null;
  return of(AG.doc)||(state.agendas||[]).map(of).filter(Boolean).sort((a,b)=>String(b.at||"").localeCompare(String(a.at||"")))[0]||null;
}
async function agCloudAsk(){
  const was=agCloudTo(),v=await ask("存到哪個雲端資料夾？",[{name:"url",label:"資料夾連結",type:"url"}],{alt:"從雲端硬碟選",validate:o=>Drive.folderId(o.url)?"":"貼上雲端硬碟資料夾的連結"});
  if(v==="alt")return {pick:true};
  const id=v?Drive.folderId(v.url):"";return !id?null:was&&was.folder===id?was:{folder:id,folderName:""};   /* 貼的就是現在那個：名稱照舊 */
}
/* 傳上去：這一場在這個資料夾已經有檔就更新它，沒有就建新的。被 Google 擋（還沒點選過）就跳一次選取視窗再傳 */
async function agCloudSend(t,f,to){
  const d=AG.doc.drive||{};let id=d.id&&d.folder===to.folder?d.id:"",asked=false;
  for(;;){
    try{
      const r=await busyRun(()=>Drive.send(t,{...f,folder:to.folder,id}),"存到雲端…");
      if(id&&r.trashed){id="";continue}   /* 原本那個檔被丟進垃圾桶：另存一份 */
      return {id:r.id,uid:id?d.uid||"":acct.user.uid,folder:to.folder,folderName:to.folderName||""};
    }catch(e){
      if(e.code!=="pick")throw e;
      if(id&&d.uid===acct.user.uid){id="";continue}   /* 自己存的檔一定碰得到，找不到＝已經刪掉：另存一份 */
      if(asked)throw Drive.fail("deny");
      asked=true;const p=await Drive.pick(t,id||to.folder,!!id);
      if(id){if(p)continue;
        if(!(await ask("另存一份新的？",[],{note:"雲端原本那一份是別人存的，要在 Google 的視窗點選它才能更新。"})))throw Drive.fail("cancel");
        id="";asked=false}
      else if(p)to={folder:p.id,folderName:p.name};
      else throw Drive.fail("none");
    }
  }
}
/* 存完把檔案記回那一場會議資料（等的時候可能已經切到別場） */
async function agCloudKeep(date,drive){
  if(AG.doc.date===date){AG.doc.drive=drive;return agSaveNow()}
  const a=(state.agendas||[]).find(x=>x.date===date);
  return a&&agSave({...agCopy(a),drive},"","儲存失敗，請稍後再試","沒有權限，沒有儲存",cur=>({...(cur||a),drive}));
}
let agCloudN=0,agCloudOn=0;   /* 第幾次按；進行中的是哪一次（0＝沒有） */
/* 按「存到雲端」；change＝先換資料夾。等 Google 視窗的時候不蓋「處理中」（跟登入一樣，不知道使用者會看多久），這時再按一次＝重新開視窗，由新的那一次接手；其他步驟有處理中或對話框擋著，按不到 */
async function agCloud(change){
  const my=agCloudOn=++agCloudN,date=AG.doc.date,off=()=>agCloudOn!==my;let next=false;
  try{
    if(window.CouncilApp){if(await ask("用 Chrome 或電腦存到雲端",[],{note:"App 裡開不了 Google 的確認視窗。",alt:"存成 PDF"})==="alt")agPrint();return}
    if(!(await agLogin()))return;if(navigator.onLine===false)throw Drive.fail("net");
    let to=change?null:agCloudTo();if(!to&&!(to=await agCloudAsk()))return;
    const t=await Drive.token();if(off())return;
    if(AG.doc.date!==date)throw Drive.fail("cancel");   /* 等的時候切到別場會議了：不把那一場傳上去 */
    if(to.pick){const p=await Drive.pick(t);if(!p)throw Drive.fail("cancel");to={folder:p.id,folderName:p.name}}
    const f=await busyRun(async()=>{if(!(await agSaveNow()))return null;return {sig:agPaperSig(),name:agFileName(AG.doc)+".pdf",blob:await agPdfBlob()}},"做成 PDF…");
    if(!f)return;   /* 系統這邊沒存成：agSave 已經說明原因 */
    const old=!!(AG.doc.drive&&AG.doc.drive.id),r=await agCloudSend(t,f,to);
    await busyRun(()=>agCloudKeep(date,{...r,at:nowStr(),sig:f.sig}),"存到雲端…");
    toast(old&&!change?"雲端的檔案已更新":`已存到雲端${r.folderName?`「${r.folderName}」`:""}`);
  }catch(e){
    const c=(e&&(e.code||e.message))||"";if(off())return;
    if(Drive.quit(c))toast("還沒存到雲端");
    else next=await ask("還沒存到雲端",[],{note:Drive.say(c),alt:c==="deny"||c==="none"?"換資料夾":""})==="alt";
  }finally{if(!off())agCloudOn=0;agCloudSt()}
  if(next)agCloud(true);
}
/* 按鈕文字與狀態列右邊那一行：雲端是不是最新、「開啟」「換資料夾」（renderAgenda、agStatus 都會叫） */
function agCloudSt(){
  const b=$("#agDrive"),st=$("#agDs");if(!b||!st||AG.ed||!AG.doc)return;
  const to=fsMode()&&AG.mode!=="minutes"?agCloudTo():null,d=AG.doc.drive||{},up=!!(to&&d.id),lk=(u,x,l)=>`<a class="ag-lk" href="https://drive.google.com/${u}" target="_blank" rel="noopener" aria-label="${l}">${x}</a>`;
  b.hidden=!fsMode()||AG.mode==="minutes";b.textContent=up?"更新雲端":"存到雲端";
  const h=!to?"":`<span>${!up?"雲端資料夾":d.sig===agPaperSig()?"雲端已是最新":`雲端是 ${esc(String(d.at||"").slice(5,16))} 的，之後有改過`}</span><span class="ag-lks">${up?lk(`file/d/${encodeURIComponent(d.id)}/view`,"開啟","開啟雲端上的這份會議資料")
    :lk(`drive/folders/${encodeURIComponent(to.folder)}`,esc(to.folderName||"開啟"),`開啟雲端資料夾 ${esc(to.folderName||"")}`)}<button type="button" class="ag-lk" data-ag-folder>換資料夾</button></span>`;
  if(MT.loading&&up)return;   /* 各部門的週報還在讀，紙上的字還沒到齊：先不說是不是最新，讀完會再叫一次 */
  st.hidden=!h;if(st._h!==h){st._h=h;st.innerHTML=h}   /* 沒變就不重畫：鍵盤焦點不會掉 */
}
