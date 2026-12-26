/* 核心｜通知提醒（2026-12-21，DievE：「每週五提醒部門更新內容，沒有更新或沒有內容就每天持續通知」；iPhone 走網頁，Android 網頁與 App 都要有）
   - 入口：主頁設定層「通知提醒」（home.js 的 SET_ROWS）→ 看板設定的這一頁（nav.js 的 SET_HUBS.push、setShared）。要登入（收誰的提醒看帳號的部門角色）。
   - 開啟＝這台裝置拿推播代號、存到 pushTokens（fb-push.js）；關閉＝刪掉那一份並取消訂閱。開過的裝置記在 localStorage「push-doc」（文件 ID，不是機密）。
   - 什麼時候送、送給誰：GitHub Actions 每天台灣時間 18:00（backend/reminder/remind.js）。這裡只管這台裝置收不收。
   - 三種裝置：我們的 Android App（window.CouncilApp.pushEnable，原生取得代號，結果用 app-push 事件回來）；
     瀏覽器（電腦、Android Chrome）；iPhone／iPad 要先加入主畫面、從主畫面打開（Safari 分頁收不到推播）。
   - 每次開看板（登入後）若這台開過：代號換了就重存（瀏覽器、App 偶爾會換代號）。 */
/* 網頁推播的公開金鑰（Firebase 主控台 → 專案設定 → Cloud Messaging → 網路推播憑證的「金鑰組」；公開的，不是機密）。空的＝網頁版還不能開 */
const PUSH_VAPID="BONULBjPZkPwNKIGkO76btWTTdTRL9K-N-SINdpfOjNEzZfpBkW4h8li86DXHnfoskylowMVW2szOS8SktXyEzk";
const PUSH_KEY="push-doc";
let pushModP=null,pushBusy=false,pushErr="";
const pushMod=()=>pushModP||(pushModP=storeModLoad("fb-push.js","board-push-ready","BoardPush").then(P=>P.init(CFG.firebase)).catch(e=>{pushModP=null;throw e}));
const pushDoc=()=>{try{return localStorage.getItem(PUSH_KEY)||""}catch(_){return ""}};
const pushDocSet=v=>{try{v?localStorage.setItem(PUSH_KEY,v):localStorage.removeItem(PUSH_KEY)}catch(_){}};
const pushApp=()=>!!(window.CouncilApp&&CouncilApp.pushEnable);
/* App：舊版 App 沒有推播（要重裝新版）；"off"＝這版 App 還沒放 Firebase 設定 */
const pushAppState=()=>{try{return String(CouncilApp.pushState()||"off")}catch(_){return "off"}};
/* 這台裝置現在能不能開：ok｜signin｜old-app｜app-off｜ios-home｜no-vapid｜unsupported｜denied */
function pushWhy(){
  if(!(acct&&acct.user))return "signin";
  if(!Object.keys(acctDepts()).length&&!acctSuper())return "norole";   /* 規則只讓有角色的人存（提醒是發給部門成員的） */
  if(window.CouncilApp&&!pushApp())return "old-app";
  if(pushApp()){const s=pushAppState();return s==="off"?"app-off":s==="denied"&&!pushDoc()?"denied":"ok"}
  if(IS_IOS&&!pwaStandalone())return "ios-home";
  if(!PUSH_VAPID)return "no-vapid";
  if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window))return "unsupported";
  if(Notification.permission==="denied")return "denied";
  return "ok";
}
const PUSH_WHY={signin:"登入後才能開啟",norole:"要先成為部門成員（申請編輯權限、等部長核准）才收得到提醒",["old-app"]:"這版 App 還不能收通知，請到「安裝成 App」下載新版重裝",["app-off"]:"通知功能還在設定中，設定好就能開",
  ["ios-home"]:"iPhone 要先把網站加入主畫面，再從主畫面打開才能收通知","no-vapid":"通知功能還在設定中，設定好就能開",unsupported:"這個瀏覽器不能收通知，請改用 Chrome 或 Safari",
  denied:"通知被封鎖了：到系統或瀏覽器的設定，把這個網站（或 Working）的通知打開"};
/* App 開啟：叫原生要權限、拿代號，等 app-push 事件（最多 60 秒：使用者在系統的權限視窗前想一下） */
function pushAppToken(){
  return new Promise((ok,no)=>{
    const t=setTimeout(()=>{removeEventListener("app-push",on);no(new Error("timeout"))},60000);
    function on(e){clearTimeout(t);removeEventListener("app-push",on);const d=e.detail||{};d.token?ok(d.token):no(new Error(d.state||"denied"))}
    addEventListener("app-push",on);
    try{CouncilApp.pushEnable()}catch(_){clearTimeout(t);removeEventListener("app-push",on);no(new Error("app"))}
  });
}
async function pushOn(){
  if(pushBusy)return;pushBusy=true;pushErr="";
  try{
    const P=await pushMod();let token,platform;
    if(pushApp()){token=await pushAppToken();platform="android"}
    else{if(!(await P.webSupported()))throw new Error("unsupported");token=await P.webToken(PUSH_VAPID);platform="web"}
    const old=pushDoc(),id=await P.save(token,platform);
    if(old&&old!==id)await P.remove(old);
    pushDocSet(id);toast("已開啟通知提醒");
  }catch(e){const c=e&&e.message||"";pushErr=c==="denied"?PUSH_WHY.denied:c==="dismissed"?"":c==="signin"?PUSH_WHY.signin:"開啟失敗，稍後再試";if(pushErr)toast(pushErr)}
  finally{pushBusy=false}
}
/* 取消這台裝置的訂閱（App 由原生取消） */
const pushDrop=async P=>{if(!pushApp())return P.webDrop();try{CouncilApp.pushDisable()}catch(_){}};
async function pushOff(){
  if(pushBusy)return;pushBusy=true;pushErr="";
  try{const P=await pushMod();await P.remove(pushDoc());await pushDrop(P);pushDocSet("");toast("已關閉通知提醒")}
  catch(_){toast("關閉失敗，稍後再試")}
  finally{pushBusy=false}
}
/* 試一則：只在這台裝置顯示一則本機通知（不經伺服器），看通知會長什麼樣、有沒有被系統擋掉 */
async function pushTest(){
  const t="Working・通知測試",b="收到這則就代表這台裝置的通知是開的。";
  if(pushApp()){try{CouncilApp.pushTest(t,b)}catch(_){}return}
  try{const reg=await navigator.serviceWorker.ready;await reg.showNotification(t,{body:b,tag:"push-test",icon:"dept/icons/icon-192.png",badge:"dept/icons/tab-icon-dark-32.png",data:{url:location.href.split("#")[0]}})}
  catch(_){toast("這台裝置顯示不了通知")}
}
/* 登出前：刪掉這台裝置那一份（登出後就沒有權限刪了），不然下一位登入前這台還會收到上一位部門的提醒 */
async function pushForget(){
  const id=pushDoc();if(!id)return;
  try{const P=await pushMod();await P.remove(id);await pushDrop(P)}catch(_){}
  pushDocSet("");
}
/* 開過通知的裝置：登入後悄悄確認代號沒換（換了就存新的）。不要權限視窗：權限已經不是 granted 就不動 */
async function pushRefresh(){
  if(!pushDoc()||pushBusy||!(acct&&acct.user))return;
  try{
    const P=await pushMod();let token,platform;
    if(pushApp()){if(pushAppState()!=="granted")return;token=await pushAppToken();platform="android"}
    else{if(!PUSH_VAPID||!("Notification" in window)||Notification.permission!=="granted")return;token=await P.webToken(PUSH_VAPID);platform="web"}
    const id=await P.save(token,platform);if(id!==pushDoc()){await P.remove(pushDoc());pushDocSet(id)}
  }catch(_){}
}
/* 設定頁「通知提醒」（nav.js 的 SET_HUBS.push）：最上面狀態，下面開／關、試一則 */
function pushHub(){
  return hubRun("通知提醒",()=>{
    const why=pushWhy(),on=!!pushDoc();
    if(why==="signin")return [{k:"login",ic:"user",t:"用 Google 登入",act:()=>acctSignIn()}];
    if(why!=="ok"&&!on)return [];
    return on?[{k:"test",ic:"bell",t:"試一則通知",act:()=>pushTest()},{k:"off",ic:"close",t:"關閉通知",act:()=>pushOff()}]
      :[{k:"on",ic:"bell",t:"開啟通知",act:()=>pushOn()}];
  },{
    head:()=>{const why=pushWhy(),on=!!pushDoc();
      return hubSt([["目前",on?"已開啟：每週五 18:00 提醒更新；部門這週還沒更新，之後每天 18:00 再提醒":why==="ok"?"關閉":PUSH_WHY[why]]])},
    foot:()=>pushWhy()==="ios-home"&&!pushDoc()?`<ol class="dev-steps">${[...PWA_IOS_STEPS,"從主畫面的 Working 打開，回到這裡開啟通知"].map(t=>`<li>${esc(t)}</li>`).join("")}</ol>`:""
  });
}
if(pushDoc())acctKnown.then(()=>setTimeout(pushRefresh,4000));   /* 開看板時不跟畫面搶：等登入狀態讀到、畫面排好再確認 */
