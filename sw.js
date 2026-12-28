/* 離線用 Service Worker
   - 網頁、CSS、JS、圖示：網路優先（每次都先拿最新版，拿不到才用離線備份）→ 更新後重開就是新版
   - data.json、各部門的 data-*.json、archive/：一律走網路，不存進快取（離線時改由看板顯示這台裝置最後一次看過的內容）
   - GitHub API：不經過這裡 */
/* 快取版本：換大版本（改版 03 上線，2026-11-17 改 v2；新介面上線改 v3；ui-08 修正批改 v4；ui-09 改 v5；ui-10 改 v6；ui-11 改 v7；ui-12 改 v8；ui-13 改 v9；ui-14 改 v10；11-20 部長稱呼改 v12；設定浮上來時接住點擊改 v39）時改這個名字。sw.js 內容一變，瀏覽器下次開頁就會裝新的 Service Worker（skipWaiting＋clients.claim），
   activate 時刪掉自己舊名字（board-cache-*）的快取，離線備份不會留著舊版的 JS／CSS 跟新的網頁混用 */
const CACHE="board-cache-v280";
/* 標楷體字檔（core/fonts/，三個共 11 MB）另外存一份、不跟版號走，有存就直接用、不問網路（2026-12-28）：以前每次開網頁、每次換版都整份重新下載，iPhone 上紙每次都先出現別的字型再跳成標楷體。
   名字最後八碼＝三個字檔內容的 sha256（依 common、common-bold、more 接起來）；字檔換了這裡跟著換，不然裝過的人一直用舊的（tools/tests/kai1.js 會檢查，並說要改成什麼） */
const FONTS="board-fonts-61308412",KAI=/\/core\/fonts\/[^/]+\.woff2$/;
const NO_CACHE=/(^|\/)data(-[^/]*)?\.json$|\/archive\//;
/* 安裝時先收進離線備份的檔案：網頁本身、看板（index.html）載入的所有 CSS／JS、主頁另外用的 home.js 與九個部門標誌——
   App 打開的是主頁，只開過主頁就離線、再點部門時看板也畫得出來；第一次只打開看板就離線時，主頁也打得開。
   看板的清單要跟 index.html 的 <link>／<script> 同步（tools/tests/ui7.js 會檢查，漏加會被測出來）。
   其他檔案（圖示、manifest 等）由頁面送來的清單補（util.js 的 swReg：這一頁用到的檔、換手後再送一次）。
   一個一個收，單一個檔失敗不影響其他的 */
const SHELL=["./","index.html","home.html",
  "core/theme.css","core/board.css","core/splash.css",
  ...["theme","app","pagefx"].map(f=>`core/js/${f}.js`),"dept/config.js",
  ...["config","store-map","store-merge","term","store","account","splash","shell","util","morph","anim","icons","state","cloud","render","views","dialog","save","weekly",
      "report","follow","notify","drive","meeting","booking","attendance","proposals","back","motion","auth","team","provision","labels","guide","nav","search","events","sfx","wallet","live","week","termdata","tour","pwa","push","boot",
      "home","onboard"].map(f=>`core/js/${f}.js`),
  ...["president","secretariat","rights","marketing","finance","events","affairs","pr","works"].map(d=>`dept/icons/dept-${d}.svg`)];
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(u=>c.add(new Request(u,{cache:"no-cache"})).catch(()=>{})))).catch(()=>{}))});
self.addEventListener("activate",e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(/^board-(cache|fonts)-/.test(k)&&k!==CACHE&&k!==FONTS)await caches.delete(k);   /* 只刪自己的舊版本：同一個網域（github.io）上其他 repo 的快取不動 */
  await self.clients.claim()})())});
self.addEventListener("message",e=>{
  const d=e.data||{};if(d.type!=="precache"||!Array.isArray(d.urls))return;
  e.waitUntil(Promise.all(d.urls.map(u=>new URL(u)).filter(u=>!NO_CACHE.test(u.pathname)).map(async u=>{
    try{const kai=KAI.test(u.pathname),c=await caches.open(kai?FONTS:CACHE),key=kai?u.origin+u.pathname:u.href;if(!(await c.match(key)))await c.add(new Request(key,{cache:"no-cache"}))}catch(_){}
  })));
});
/* 進部門提速（2026-11-21）：主頁點下部門的那一刻（過場動畫還在播），主頁送 {type:"warm"}，這裡就把看板的檔案（SHELL 裡 index.html 載入的那些）
   各向網路對一遍、存進備份並記下時間（warmAt）。接著看板換頁要這些檔時，15 秒內剛對過的直接用備份，不再多對一輪；超過 15 秒、或這個 Service Worker 被系統收掉重開
   （記憶體裡的時間沒了）就照舊網路優先。所以換頁後看到的還是「剛從網路確認過」的版本，更新照樣一兩分鐘內就生效。 */
const WARM_MS=15000,warmAt=new Map();
const BOARD_ONLY=u=>u!=="./"&&!/(^|\/)home(\.html|\.js)$/.test(u);   /* 看板要用的：不含主頁自己的檔 */
async function warmShell(){
  const c=await caches.open(CACHE);
  await Promise.all(SHELL.filter(BOARD_ONLY).map(async u=>{
    const url=new URL(u,self.registration.scope);const key=url.origin+url.pathname;
    try{const res=await fetch(url.href,{cache:"no-cache",credentials:"same-origin"});if(res.ok){await c.put(key,res.clone());warmAt.set(key,Date.now())}}catch(_){}
  }));
}
self.addEventListener("message",e=>{if((e.data||{}).type==="warm")e.waitUntil(warmShell())});
/* 網路連得上但不回應（訊號很弱、要登入的公用 Wi-Fi）：請求一直掛著、不會失敗，以前就一直等、畫面空白。
   網頁本身 NAV_MS 內沒有開始回應（或斷線）＝這一次開頁整頁用離線備份：offline 記著這個分頁，後面的 CSS／JS 都從備份拿、不再等網路，新舊檔案不會混在同一頁。
   網頁有回、後面的檔 SUB_MS 內沒有開始回應＝用備份那一支（跟斷線時一樣）；剛上線新版（這個分頁已經拿到跟備份不一樣的檔，fresh 記著；或正在裝新的 sw.js）就繼續等，不拿舊的補。
   等的時間從「網路最後一次有動靜」（任何一支開始回應或下載完，alive）算起：網速慢、檔案在排隊的不會被當成沒回應，照樣拿到最新版。沒有備份（第一次開）照舊一直等 */
const NAV_MS=5000,SUB_MS=8000,offline=new Set(),fresh=new Set();
const mark=(set,id)=>{if(!id)return;if(set.size>40)set.clear();set.add(id)},verOf=r=>r.headers.get("etag")||r.headers.get("last-modified")||"";   /* 分頁記號；檔案的版本（GitHub Pages 每次上線都會換） */
const net=(url,signal)=>fetch(url.href,{cache:"no-cache",credentials:"same-origin",signal});
let alive=0;const touch=()=>{alive=Date.now()};
async function netIn(url,ms){
  const a=new AbortController(),t0=Date.now();let t;
  const chk=()=>{const left=ms-(Date.now()-Math.max(t0,alive));if(left>0)t=setTimeout(chk,left);else a.abort()};chk();
  try{const res=await net(url,a.signal);touch();return res}finally{clearTimeout(t)}
}
async function networkFirst(e,url){
  const c=await caches.open(CACHE),key=url.origin+url.pathname,nav=e.request.mode==="navigate",id=nav?e.resultingClientId:e.clientId;   /* 2026-11-06：網頁也照路徑各存一份（App 打開的是 home.html，不能拿到看板 index.html 的備份） */
  const hit=await c.match(key);
  if(hit&&!nav&&offline.has(id))return hit;
  if(hit&&Date.now()-(warmAt.get(key)||0)<WARM_MS){warmAt.delete(key);return hit}   /* 剛 warm 過：用一次就算數 */
  try{
    const res=hit?await netIn(url,nav?NAV_MS:SUB_MS).catch(err=>{if(!nav&&err.name==="AbortError"&&(fresh.has(id)||self.registration.installing||self.registration.waiting))return net(url);throw err}):await net(url);
    if(res.ok){if(hit&&verOf(res)!==verOf(hit))mark(fresh,id);c.put(key,res.clone()).then(touch,()=>{});warmAt.set(key,0)}
    return res;
  }catch(err){
    if(!hit)throw err;
    if(nav)mark(offline,id);
    return hit;
  }
}
/* 標楷體：存過就直接用。網址有 ?again＝存的那一份頁面用不了（下載斷掉過，meeting.js 的 kaiOne），再跟網路拿一次、換掉存的 */
async function kai(e,url){
  const c=await caches.open(FONTS),key=url.origin+url.pathname,hit=await c.match(key);if(hit&&!url.search)return hit;
  try{const res=await fetch(key,{cache:"no-cache",credentials:"same-origin"});if(res.ok)e.waitUntil(c.put(key,res.clone()).then(touch,()=>{}));return res}   /* 存的途中斷掉不會留下半份 */
  catch(err){if(hit)return hit;throw err}
}
/* Google 字型：有備份用備份。沒有備份時樣式表最多等 FONT_MS——它在 <head> 裡會擋住第一次畫面，沒回應就先給空的（用系統字型），下次再拿 */
const FONT_MS=3000;
async function font(req){
  const c=await caches.open(CACHE),hit=await c.match(req);if(hit)return hit;
  const got=fetch(req).then(res=>{if(res.ok||res.type==="opaque")c.put(req,res.clone());return res});
  if(req.destination!=="style")return got;
  return Promise.race([got,new Promise(r=>setTimeout(()=>r(new Response("",{headers:{"Content-Type":"text/css"}})),FONT_MS))]);
}
self.addEventListener("fetch",e=>{
  const req=e.request;if(req.method!=="GET")return;
  const url=new URL(req.url);
  if(url.origin===location.origin){
    if(NO_CACHE.test(url.pathname))return;              /* 資料：只走網路 */
    e.respondWith(KAI.test(url.pathname)?kai(e,url):networkFirst(e,url));
  }else if(/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){
    e.respondWith(font(req));
  }
});
/* 通知提醒（2026-12-21；core/js/push.js、backend/reminder/remind.js）：Firebase Cloud Messaging 送來的是純資料訊息 {data:{title,body,url,tag,dept}}，
   這裡自己顯示（不載入 Firebase 的 SW 程式）。iPhone 規定每則推播都要顯示通知，讀不懂也顯示一則預設的。
   點通知：網址只接受本站（scope 底下）；已經開著同一頁就切過去，否則開新的（不換掉開著的頁，免得編輯中的內容不見） */
self.addEventListener("push",e=>{
  let d={};try{const j=e.data&&e.data.json();d=(j&&(j.data||j))||{}}catch(_){}
  const base=self.registration.scope;
  let url=base+"home.html";try{const u=new URL(String(d.url||""),base);if(u.href.startsWith(base))url=u.href}catch(_){}
  e.waitUntil(self.registration.showNotification(String(d.title||"Working").slice(0,80),{
    body:String(d.body||"有新的提醒").slice(0,200),tag:String(d.tag||"remind").slice(0,64),renotify:true,
    icon:base+"dept/icons/icon-192.png",badge:base+"dept/icons/tab-icon-dark-32.png",data:{url}}));
});
self.addEventListener("notificationclick",e=>{
  e.notification.close();
  const base=self.registration.scope;let url=base+"home.html";
  try{const u=new URL(String((e.notification.data||{}).url||""),base);if(u.href.startsWith(base))url=u.href}catch(_){}
  e.waitUntil((async()=>{
    /* 已經開著同一頁就切過去；不同頁不去換掉它（那頁可能正在編輯、還沒存），另開一個 */
    const cs=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const c=cs.find(x=>x.url.split("#")[0]===url);
    if(c){try{await c.focus();return}catch(_){}}
    await self.clients.openWindow(url);
  })());
});
