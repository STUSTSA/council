/* 測試共用（模擬器版）：本機網站伺服器＋Firestore／Auth 模擬器＋Chromium，跟正式網站一樣開著「讀過的存在這台裝置」（fs-cache.js）與動畫、時區台北。steady1.js 用；GitHub 模式的測試用 common.js。
   const s=await require('./emu.js').start({seed:true});   seed＝把 repo 裡的資料檔匯進模擬器（部門設定、卡片、議題…），總管理員是 su
   const p=await s.open({dept:'rights',role:'editor',w:412,h:915,touch:true});   role：super｜admin｜editor｜null（沒登入）；depts＝自己指定角色；sub＝帳號代號（同一個代號＝同一個人）；page＝'home.html'；fast＝關掉動畫
   s.admin(d=>…) 不受規則限制直接讀寫；s.read('cards/…')；p.errs＝這一頁的例外；最後 await s.close()。
   要在模擬器裡跑：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/xxx.js" */
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),http=require('http');const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..'),breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const VENDOR='https://www.gstatic.com/firebasejs/11.10.0/';
exports.start=async({port=0,project=process.env.EMU_PROJECT||'demo-stustsa-board',seed=true}={})=>{
  if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth）：見 emu.js 開頭');process.exit(1)}
  const [host,fport]=EMU.split(':');
  const cfg=fs.readFileSync(path.join(ROOT,'dept/config.js'),'utf8').replace(/firebase: \{[^}]*\}/,`firebase: { apiKey: "demo-key", authDomain: "", projectId: "${project}", appId: "1:1:web:1", emulator: { host: "${host}", port: ${fport}, auth: "http://${AEMU}", cache: true } }`);
  const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]),f=path.join(ROOT,u==='/'?'index.html':u);
    if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
    r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});r.end(q.method==='HEAD'?undefined:u==='/dept/config.js'?cfg:fs.readFileSync(f))});
  await new Promise(r=>srv.listen(port,'127.0.0.1',r));const BASE=`http://127.0.0.1:${srv.address().port}`;
  const {initializeTestEnvironment}=breq('@firebase/rules-unit-testing'),firebase=breq('firebase/compat/app');breq('firebase/compat/firestore');
  const t=await initializeTestEnvironment({projectId:project,firestore:{host,port:+fport,rules:fs.readFileSync(path.join(ROOT,'backend/firestore.rules'),'utf8')}});
  const TS=firebase.firestore.Timestamp,admin=fn=>t.withSecurityRulesDisabled(async c=>fn(c.firestore()));
  await t.clearFirestore();await fetch(`http://${AEMU}/emulator/v1/projects/${project}/accounts`,{method:'DELETE'});
  await admin(d=>d.doc('roles/su').set({super:true,depts:{},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedBy:'su',updatedAt:TS.now()}));
  if(seed){const mig=await import(path.join(ROOT,'backend/migrate/run.js'));
    const db=t.authenticatedContext('su',{sub:'su',user_id:'su',email:'su@example.test',email_verified:true,firebase:{sign_in_provider:'google.com',identities:{}}}).firestore();
    await mig.runImport(db,firebase.firestore.FieldValue,TS,mig.loadSources(),{batch:'emu',uid:'su'})}
  const b=await chromium.launch();
  const open=async(o={})=>{
    const ctx=await b.newContext({viewport:{width:o.w||1366,height:o.h||850},hasTouch:!!o.touch,isMobile:!!o.touch,serviceWorkers:'block',timezoneId:'Asia/Taipei',reducedMotion:o.fast?'reduce':'no-preference'});
    await ctx.addInitScript(()=>{const g=Storage.prototype.getItem;Storage.prototype.getItem=function(k){return /^workboard:tour-|^stustsa-ob/.test(k)?'1':g.call(this,k)};   /* 新手引導不要跳出來 */
      try{if(!localStorage.getItem('workboard:onboard'))localStorage.setItem('workboard:onboard','{"st":"seen"}')}catch(_){}
      new MutationObserver(()=>{const t=document.querySelector('#toast'),a=window.__toasts||(window.__toasts=[]);if(t&&t.textContent&&t.classList.contains('show')&&a[a.length-1]!==t.textContent)a.push(t.textContent)}).observe(document,{subtree:true,childList:true,characterData:true,attributes:true})});
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await ctx.route(VENDOR+'**',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop()),'utf8')}));
    await ctx.route('https://api.github.com/**',r=>r.fulfill({status:404,body:'{}'}));
    const p=await ctx.newPage(),home=o.page==='home.html';p.ctx=ctx;p.errs=[];p.setDefaultTimeout(20000);p.on('pageerror',e=>p.errs.push(e.message));
    p.toasts=()=>p.evaluate(()=>window.__toasts||[]);
    p.ready=()=>home?p.waitForSelector('#hmStage *'):p.waitForFunction(()=>typeof storeFsBase!=='undefined'&&storeFsBase&&document.querySelector('#events'));
    p.mine=()=>home?p.ready():p.ready().then(()=>p.waitForFunction(()=>acct.ready&&acct.user&&acct.roles));
    await p.goto(`${BASE}/${o.page||'index.html'}${o.dept?'?d='+o.dept:''}`);await p.ready();
    if(o.role||o.sub||o.depts){const sub=o.sub||`u-${o.role}-${o.dept||'x'}`;
      p.uid=await p.evaluate(async([sub,v])=>{const m=await import(v+'firebase-auth.js');if(typeof storeFsGet==='function')await storeFsGet();(await import('/core/js/fb-app.js')).fb(CFG.firebase);
        return (await m.signInWithCredential(m.getAuth(),m.GoogleAuthProvider.credential(JSON.stringify({sub:'emu-'+sub,email:`emu-${sub}@example.test`,email_verified:true,name:sub})))).user.uid},[sub,VENDOR]);   /* 登入模擬器不分專案、帳號會留著：跟自己寫登入的那幾支（fw1、acc1…）分開，名字才不會互相影響 */
      if(o.role||o.depts)await admin(d=>d.doc(`roles/${p.uid}`).set({super:o.role==='super',depts:o.depts||(o.role==='super'?{}:{[o.dept||'rights']:o.role}),rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'}));
      await p.reload();await (o.role||o.depts?p.mine():p.ready())}
    return p};
  const read=async k=>{let v;await admin(async d=>{const s=await d.doc(k).get();v=s.exists?s.data():null});return v};
  return {open,admin,read,TS,BASE,close:async()=>{await b.close();await t.cleanup();srv.close()}};
};
/* 記分：ok(條件, 說明)；done() 印總結、有失敗就用結束碼 1 */
exports.score=()=>{let n=0,bad=0;return {ok:(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);c?n++:bad++;return c},done:()=>{console.log(`\n${n} 通過，${bad} 失敗`);if(bad)process.exitCode=1}}};
exports.sleep=ms=>new Promise(r=>setTimeout(r,ms));
exports.until=async(fn,ms=12000)=>{const t0=Date.now();for(;;){const v=await fn();if(v||Date.now()-t0>ms)return v;await exports.sleep(150)}};
