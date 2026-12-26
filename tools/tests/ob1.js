/* 主頁第一次打開的引導（core/js/onboard.js）：用 Auth 模擬器＋Firestore 模擬器，從畫面走完整流程（規則用正式的 backend/firestore.rules）。
   1. 什麼時候自動出現（autoOk）：沒看過、沒登入過、不是站內換頁；自動化瀏覽器不自動出現；#intro 一定出現、網址的 #intro 拿掉
   2. 介紹四張（方向鍵、頁點、下一步）→ 登入還是註冊 → 註冊 → 選部門與位階 → 送出（roleRequests 待審）→ 等待頁（等誰審核）
      → 總管理員核准（寫 roles）→ 畫面自動變成「可以開始編輯了」→「進入權益部」到那個部門
   3. 專案：選專案送出（projectRequests，備註寫專案名稱）→ 重新打開主頁（新分頁）等待頁自己出現 → 核准（projectGrants）→ 進入那個專案頁
   4. 被拒絕：畫面變成「申請沒有通過」→ 重新選擇；撤回申請
   5. 登入（已有權限）→ 歡迎回來；先逛逛＝關掉、記成看過；Esc、略過
   6. LINE 內建瀏覽器：改成「用瀏覽器開啟」＋複製網址
   截圖（手機 412 淺色、深色，桌面 1366）放 SHOTS（預設 /tmp/ob1-shots），不 commit。
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/ob1.js" */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const http=require('http');
const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..');const breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth）');process.exit(1)}
const PORT=8317,BASE=`http://127.0.0.1:${PORT}`,PROJECT='demo-stustsa-board',SHOTS=process.env.SHOTS||'/tmp/ob1-shots';
fs.mkdirSync(SHOTS,{recursive:true});
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Date':new Date().toUTCString()});if(q.method==='HEAD')return r.end();fs.createReadStream(p).pipe(r)});
let fails=0,passes=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(c)passes++;else fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

(async()=>{
  await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
  const {initializeTestEnvironment}=breq('@firebase/rules-unit-testing');const firebase=breq('firebase/compat/app');breq('firebase/compat/firestore');
  const [h,pt]=EMU.split(':');
  const t=await initializeTestEnvironment({projectId:PROJECT,firestore:{host:h,port:+pt,rules:fs.readFileSync(path.join(ROOT,'backend/firestore.rules'),'utf8')}});
  await t.clearFirestore();
  await fetch(`http://${AEMU}/emulator/v1/projects/${PROJECT}/accounts`,{method:'DELETE'});
  const TS=firebase.firestore.Timestamp;
  const admin=fn=>t.withSecurityRulesDisabled(async c=>fn(c.firestore()));
  const read=async p=>{let v;await admin(async d=>{const s=await d.doc(p).get();v=s.exists?s.data():null});return v};
  const DEPTS=['rights','president','secretariat','marketing','finance','events','affairs','pr','works','fruit'];
  const later=new Date(Date.now()+20*864e5).toISOString().slice(0,10);
  await admin(async d=>{
    for(const [i,id] of DEPTS.entries())await d.doc(`departments/${id}`).set({name:id,order:i,active:true,updatedAt:TS.now(),updatedBy:'seed'});
    const base={deptId:'events',cur:0,end:'',note:'',tags:['籌備','執行'],labels:[],links:[],staff:[],markers:[],order:1,rev:1,updatedAt:TS.now(),updatedBy:'seed'};
    await d.doc('issues/events__p1').set({...base,title:'迎新晚會',start:later,doneAt:null,icon:'flag'});
    await d.doc('issues/events__p2').set({...base,title:'已結束的活動',start:'2026-01-01',doneAt:'2026-02-01'});
  });

  const b=await chromium.launch();
  const cfgSrc=fs.readFileSync(path.join(ROOT,'dept/config.js'),'utf8').replace(/firebase: \{[^}]*\}/,`firebase: { apiKey: "demo-key", authDomain: "", projectId: "${PROJECT}", appId: "", emulator: { host: "${h}", port: ${pt}, auth: "http://${AEMU}" } }`);
  const ctxOf=async({w=412,hgt=860,dark=false,ua}={})=>{
    const ctx=await b.newContext({viewport:{width:w,height:hgt},serviceWorkers:'block',colorScheme:dark?'dark':'light',...(ua?{userAgent:ua}:{})});
    await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:BASE});
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await ctx.route('https://www.gstatic.com/firebasejs/**',r=>{const f=path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop());r.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')})});
    await ctx.route('https://www.google.com/**',r=>r.fulfill({status:404,body:''}));
    await ctx.route(`${BASE}/dept/config.js*`,r=>r.fulfill({contentType:'text/javascript',body:cfgSrc}));
    if(dark)await ctx.addInitScript(()=>{try{localStorage.setItem('stustsa-ui',JSON.stringify({pal:'fin',mode:'dark'}))}catch(_){}});
    return ctx};
  const pageOf=async(ctx,url)=>{const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));await p.goto(url);await p.waitForFunction(()=>typeof Onboard!=='undefined',null,{timeout:15000});return p};
  const stub=(p,sub)=>p.waitForFunction(()=>!!window.BoardAccount,null,{timeout:15000}).then(()=>p.evaluate(sub=>{window.BoardAccount.signIn=async()=>{
    const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');
    await m.signInWithCredential(m.getAuth(),m.GoogleAuthProvider.credential(JSON.stringify({sub,email:`${sub}@example.test`,email_verified:true,name:`${sub} 同學`})));return ""}},sub));
  const uidOf=p=>p.evaluate(async()=>{const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');return m.getAuth().currentUser&&m.getAuth().currentUser.uid});
  const step=p=>p.evaluate(()=>Onboard.isOpen()?Onboard.step():'');
  const waitStep=(p,s,ms=12000)=>p.waitForFunction(s=>Onboard.isOpen()&&Onboard.step()===s,s,{timeout:ms}).then(()=>p.waitForTimeout(650)).then(()=>true,()=>false);
  const txt=p=>p.evaluate(()=>{const e=document.querySelector('#obIn');return e?e.innerText:''});
  const store=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('workboard:onboard')||'null'));
  const shot=(p,n)=>p.screenshot({path:path.join(SHOTS,n+'.png')});
  /* 跳過介紹 → 登入還是註冊 → 換成假的 Google 登入 → 按 k（register／login） */
  const toAuthAndSign=async(p,sub,k)=>{await p.click('#obLayer [data-ob="skip"]');await waitStep(p,'auth');await stub(p,sub);await p.click(`#obLayer [data-ob="${k}"]`)};

  /* ---------- 1. 什麼時候自動出現 ---------- */
  {const ctx=await ctxOf();const p=await pageOf(ctx,`${BASE}/home.html`);await p.waitForTimeout(1500);
    ok(await step(p)==='','自動化瀏覽器：不自動出現（舊測試不受影響）');
    ok(await p.evaluate(()=>Onboard.autoOk())===true,'沒看過、沒登入過：符合自動出現的條件');
    await p.evaluate(()=>localStorage.setItem('board-ensured:someone','1'));
    ok(await p.evaluate(()=>Onboard.autoOk())===false,'這台裝置登入過看板：不自動出現');
    await p.evaluate(()=>{localStorage.removeItem('board-ensured:someone');localStorage.setItem('workboard:onboard','{"st":"seen"}')});
    ok(await p.evaluate(()=>Onboard.autoOk())===false,'看過引導：不自動出現');
    ok(!p.errs.length,'主頁沒有錯誤 '+p.errs.join(' | '));
    await ctx.close()}

  /* ---------- 2. 介紹 → 註冊 → 部門 → 等待 → 核准 ---------- */
  let u1='';
  {const ctx=await ctxOf();const p=await pageOf(ctx,`${BASE}/home.html#intro`);
    ok(await waitStep(p,'intro'),'#intro：出現介紹');
    ok(!(await p.evaluate(()=>location.hash)),'網址的 #intro 拿掉');
    ok(await p.locator('#obLayer .ob-dot').count()===4,'介紹四張（四個頁點）');
    ok(await p.evaluate(()=>document.getElementById('hm').inert),'主頁在後面不能點（inert）');
    await shot(p,'412-intro1');
    const t1=await txt(p);ok(/學生會的工作看板/.test(t1)&&/回報/.test(t1)&&/排時間/.test(t1)&&/開會/.test(t1),'第一張說明是什麼工具（回報、排時間、開會）');
    await p.keyboard.press('ArrowRight');await p.waitForTimeout(800);ok(/每件事一張卡片/.test(await txt(p)),'方向鍵換到第二張');await shot(p,'412-intro2');
    await p.click('#obLayer .ob-dot[data-i="2"]');await p.waitForTimeout(800);ok(/排時間、約人/.test(await txt(p)),'點頁點換到第三張');await p.waitForTimeout(800);await shot(p,'412-intro3');
    await p.click('#obLayer [data-ob="next"]');await p.waitForTimeout(1400);const t4=await txt(p);ok(/會議資料/.test(t4)&&/開始/.test(t4),'第四張：最後一張的按鈕是「開始」');await shot(p,'412-intro4');
    ok(await p.evaluate(()=>{const h=document.querySelector('.ob-dot.on');return h&&h.dataset.i==='3'}),'頁點跟著換');
    await p.click('#obLayer [data-ob="next"]');ok(await waitStep(p,'auth'),'「開始」→ 登入還是註冊');
    const ta=await txt(p);ok(/登入/.test(ta)&&/註冊/.test(ta)&&/Google/.test(ta),'兩個選項，說明都用 Google 帳號');await shot(p,'412-auth');
    ok(await p.locator('#obLayer [data-ob="skip"]').isHidden(),'介紹之後「略過」收起來');
    await stub(p,'ob-u1');await p.click('#obLayer [data-ob="register"]');
    ok(await waitStep(p,'pick'),'註冊 → 登入後接著選部門或專案');u1=await uidOf(p);
    ok(await p.locator('#obLayer .ob-opt[data-ob="d"]').count()===9,'九個部門（測試用的水果部不列）');
    ok(await p.locator('#obLayer [data-ob="send"]').isDisabled(),'還沒選：送出鈕不能按');
    await p.click('#obLayer .ob-opt[data-k="rights"]');await p.waitForTimeout(300);
    ok(await p.locator('#obLayer .ob-rank').count()===3,'選了部門：出現位階（部員、次長、部長）');
    await p.click('#obLayer .ob-rank[data-k="deputy"]');await p.waitForTimeout(200);await shot(p,'412-pick');
    await p.click('#obLayer [data-ob="send"]');
    ok(await waitStep(p,'wait'),'送出 → 等待審核');
    const q=await read(`roleRequests/${u1}_rights`);ok(q&&q.status==='pending'&&q.rank==='deputy'&&q.role==='editor','roleRequests：權益部・次長、待審（沿用帳號頁同一份資料）');
    const tw=await txt(p);ok(/權益部/.test(tw)&&/次長/.test(tw)&&/權益部部長/.test(tw),'等待頁寫出申請了什麼、等誰審核');
    const st=await store(p);ok(st&&st.st==='wait'&&st.k==='dept'&&st.d==='rights'&&st.uid===u1,'這台裝置記著等待中（部門、申請 ID）');
    await shot(p,'412-wait');
    await admin(async d=>{await d.doc(`roles/${u1}`).set({super:false,depts:{rights:'editor'},rev:1,lastVia:'request',lastRef:`${u1}_rights`,updatedAt:TS.now(),updatedBy:'boss'})});
    ok(await waitStep(p,'ok'),'核准（角色寫進 roles）→ 畫面自動變成可以編輯（即時監聽，不用重新整理）');
    ok(/進入權益部/.test(await txt(p)),'按鈕「進入權益部」');await shot(p,'412-ok');
    ok((await store(p)).st==='seen','核准後記成看過');
    await p.click('#obLayer [data-ob="enter"]');await p.waitForURL(/index\.html\?d=rights/,{timeout:10000}).catch(()=>{});
    ok(/index\.html\?d=rights$/.test(p.url()),'進入那個部門的看板');
    ok(!p.errs.length,'沒有錯誤 '+p.errs.join(' | '));
    await ctx.close()}

  /* ---------- 3. 專案：送出 → 重新打開主頁等待頁自己出現 → 核准 → 進專案頁（深色） ---------- */
  {const ctx=await ctxOf({dark:true});const p=await pageOf(ctx,`${BASE}/home.html#intro`);await waitStep(p,'intro');await shot(p,'412d-intro1');
    await toAuthAndSign(p,'ob-u2','register');await waitStep(p,'pick');const u2=await uidOf(p);
    await p.click('#obLayer .ob-seg button[data-k="proj"]');
    await p.waitForSelector('#obLayer .ob-opt[data-ob="p"]',{timeout:10000}).catch(()=>{});await p.waitForTimeout(400);
    ok(await p.locator('#obLayer .ob-opt[data-ob="p"]').count()===1,'專案：只列進行中的專案');
    ok(/迎新晚會/.test(await txt(p)),'專案名稱');
    ok(await p.locator('#obLayer .ob-rank').count()===0,'專案沒有位階');
    await p.click('#obLayer .ob-opt[data-k="p1"]');await p.waitForTimeout(200);await shot(p,'412d-pick-proj');
    await p.click('#obLayer [data-ob="send"]');ok(await waitStep(p,'wait'),'送出 → 等待審核');
    const q=await read(`projectRequests/${u2}`);ok(q&&q.status==='pending'&&q.note==='想參與的專案：迎新晚會','projectRequests：待審、備註寫專案名稱');
    ok(/活動部部長/.test(await txt(p)),'等活動部部長審核');await shot(p,'412d-wait');
    await p.click('#obLayer [data-ob="later"]');await p.waitForTimeout(600);
    ok(await step(p)===''&&!(await p.evaluate(()=>document.getElementById('hm').inert)),'先逛逛：關掉、主頁可以點');
    ok((await store(p)).st==='wait','關掉之後仍記著等待中');
    const p2=await ctx.newPage();p2.errs=[];p2.on('pageerror',e=>p2.errs.push(e.message));await p2.goto(`${BASE}/home.html`);
    ok(await waitStep(p2,'wait',15000),'重新打開主頁（新分頁）：等待頁自己出現');
    await admin(async d=>{await d.doc(`projectGrants/${u2}`).set({uid:u2,active:true,rev:1,updatedAt:TS.now(),updatedBy:'boss'})});
    ok(await waitStep(p2,'ok'),'核准（projectGrants）→ 畫面自動變成可以編輯');
    ok(/迎新晚會/.test(await txt(p2)),'寫出可以編輯的專案');await shot(p2,'412d-ok');
    await p2.click('#obLayer [data-ob="enter"]');await p2.waitForURL(/proj=/,{timeout:10000}).catch(()=>{});
    ok(/index\.html\?d=events&proj=p1$/.test(p2.url()),'進入那個專案頁');
    ok(!p.errs.length&&!p2.errs.length,'沒有錯誤 '+[...p.errs,...p2.errs].join(' | '));
    await ctx.close()}

  /* ---------- 4. 被拒絕、撤回 ---------- */
  {const ctx=await ctxOf({w:1366,hgt:860});const p=await pageOf(ctx,`${BASE}/home.html#intro`);await waitStep(p,'intro');await shot(p,'1366-intro1');
    await toAuthAndSign(p,'ob-u3','register');await waitStep(p,'pick');const u3=await uidOf(p);await shot(p,'1366-pick');
    await p.click('#obLayer .ob-opt[data-k="marketing"]');await p.click('#obLayer [data-ob="send"]');await waitStep(p,'wait');await shot(p,'1366-wait');
    await admin(async d=>{await d.doc(`roleRequests/${u3}_marketing`).update({status:'rejected',rev:2,decidedBy:'boss',decidedAt:TS.now()})});
    ok(await waitStep(p,'no'),'被拒絕：畫面變成「申請沒有通過」');
    ok(/沒有通過/.test(await txt(p))&&/行銷部/.test(await txt(p)),'寫出哪一份沒通過');
    await p.click('#obLayer [data-ob="again"]');ok(await waitStep(p,'pick'),'重新選擇');
    await p.click('#obLayer .ob-opt[data-k="finance"]');await p.click('#obLayer [data-ob="send"]');await waitStep(p,'wait');
    await p.click('#obLayer [data-ob="withdraw"]');ok(await waitStep(p,'pick'),'撤回申請 → 回到選擇');
    const q=await read(`roleRequests/${u3}_finance`);ok(q&&q.status==='cancelled','申請改成撤回（cancelled）');
    ok(!p.errs.length,'沒有錯誤 '+p.errs.join(' | '));
    await ctx.close()}

  /* ---------- 5. 登入（已經有權限）、Esc、先逛逛 ---------- */
  {const ctx=await ctxOf();
    const p0=await pageOf(ctx,`${BASE}/home.html#intro`);await waitStep(p0,'intro');
    await p0.keyboard.press('Escape');ok(await waitStep(p0,'auth'),'介紹時按 Esc＝略過');
    await p0.keyboard.press('Escape');await p0.waitForTimeout(500);ok(await step(p0)==='','再按 Esc＝關掉');
    ok((await store(p0)).st==='seen','關掉記成看過');
    await stub(p0,'ob-u4');await p0.evaluate(()=>BoardAccount.signIn());const u4=await uidOf(p0);await p0.evaluate(async()=>{const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');await m.signOut(m.getAuth())});
    await admin(async d=>{await d.doc(`roles/${u4}`).set({super:false,depts:{pr:'editor'},rev:1,lastVia:'invite',lastRef:'x',updatedAt:TS.now(),updatedBy:'boss'})});
    await p0.goto(`${BASE}/home.html?r=2#intro`);await waitStep(p0,'intro');   /* 同一頁只換 #intro 不會重新載入，加查詢字串 */
    await toAuthAndSign(p0,'ob-u4','login');
    ok(await waitStep(p0,'back'),'登入、已經有權限 → 歡迎回來');
    ok(/公關部/.test(await txt(p0)),'寫出可以編輯的部門');await shot(p0,'412-back');
    await p0.click('#obLayer [data-ob="later"]');await p0.waitForTimeout(500);ok(await step(p0)==='','回主頁：關掉');
    ok(!p0.errs.length,'沒有錯誤 '+p0.errs.join(' | '));
    await ctx.close()}

  /* ---------- 6. LINE 內建瀏覽器 ---------- */
  {const ctx=await ctxOf({ua:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 Line/14.0'});
    const p=await pageOf(ctx,`${BASE}/home.html#intro`);await waitStep(p,'intro');await p.click('#obLayer [data-ob="skip"]');await waitStep(p,'auth');
    ok(/用瀏覽器開啟/.test(await txt(p))&&await p.locator('#obLayer [data-ob="copy"]').count()===1&&await p.locator('#obLayer [data-ob="register"]').count()===0,'內建瀏覽器：改成複製網址（沒有登入、註冊）');
    await shot(p,'412-inapp');await ctx.close()}

  await b.close();srv.close();await t.cleanup();
  console.log(`\n${passes} 通過，${fails} 失敗（截圖在 ${SHOTS}）`);process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
