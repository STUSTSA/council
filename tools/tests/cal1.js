/* cal1：主頁右上角的日曆與約時間、部門頁的「未來一週」（2026-12-25；cal.js、cal-fs.js、notify.js；設計見 docs/architecture/calendar.md）。
   Auth 模擬器＋Firestore 模擬器、正式規則；部門資料用遷移程式匯入，人與時間是虛構的。跟正式網站一樣：讀過的存在這台裝置（模擬器預設不存）、動畫照播。
   A. 沒登入：日曆只有登入鈕、看不到任何時間；登入但還沒有部門：看得到全會的時間，個人時間與約時間要先加入部門
   B. 我的：加、改、刪個人時間；別人只看得到有沒有空（freeBusy 沒有名稱、地點）；加部門時間（不屬於卡片）；名稱帶 HTML 照字面顯示
   C. 約時間：從主頁到送出，手機最多 6 下、電腦最多 5 下；沒空的格子不寫時間、點了會寫誰沒空；一次約人和部門
   B 也包含：斷線時按存＝視窗留著、寫的字還在，連上再按一次就好
   D. 回覆：部門頁「日曆」鈕有數字、點了到日曆，部門答應＝多一筆部門時間、回部門頁看得到；被約的人答應＝放進日曆、他的沒空跟著更新；說沒空、發起人取消
   F. 新手試用後改的：日曆開著時邀約與回覆自己出現；回覆過的卡片留著、可以改；撞到別的事有紅字、預設時刻避開；視窗開著按返回只關視窗；全會只看一個部門；課表寫在每一天
      主頁開著（日曆沒打開）有人約，日曆鈕的數字自己出現；進到約時間時，別人有沒有空是最新的
   G. 部門頁與日曆互相改，兩邊都馬上看得到（含返回時瀏覽器直接拿出留著的那一頁）
      同一個人兩台裝置輪流改：手上是舊的那一台加一筆，不會把另一台剛填的課表、沒空蓋掉
   H. 手機送出後按一次返回就關掉日曆（正在淡出的視窗不算開著）；三個多月前開始、還沒結束的部門時間與個人時間看得到；加在還沒讀過的月份，那個月別的事也在；用注音輸入法搜尋名字、行程，組到一半畫面重畫也不會散掉；開著過夜會換到新的今天；正在關的時候點不到裡面的東西
   I. 手機換網路那一下：寫進去了、回覆卻在路上掉了。加、改、刪部門時間、送出與取消邀約都說成功，再按一次也不會多一份；別人剛改過、真的沒有權限照樣說出來
   E. 規則還沒發布（拿掉 2026-12-25 新增的規則）：部門時間照常看、照常加；個人時間、邀約不出現，沒有錯誤
   執行（會自己開模擬器與網站）：cd backend && npm run test:web */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const http=require('http');
const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..');const breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth）：cd backend && npm run test:web');process.exit(1)}
const PORT=8323,BASE=`http://127.0.0.1:${PORT}`,PROJECT='demo-stustsa-board';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Date':new Date().toUTCString()});if(q.method==='HEAD')return r.end();fs.createReadStream(p).pipe(r)});
let fails=0,passes=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(c)passes++;else fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=9000)=>{const t0=Date.now();for(;;){const v=await fn();if(v)return v;if(Date.now()-t0>ms)return v;await sleep(150)}};
const XSS='<img src=x onerror="window.__xss=1">';
const pad=n=>String(n).padStart(2,'0'),day=n=>new Date(Date.now()+8*36e5+n*864e5).toISOString().slice(0,10),dow=d=>new Date(d+'T00:00:00Z').getUTCDay()||7;
const RULES=fs.readFileSync(path.join(ROOT,'backend/firestore.rules'),'utf8');
/* 還沒發布的樣子：新集合都沒有規則（預設拒絕）、名單只有同部門看得到、不屬於卡片的部門時間不能刪 */
const cut=(s,a,b)=>{if(!s.includes(a))throw new Error('規則裡找不到：'+a);return s.replace(a,b)};
const OLD=[['match /personalTimes/','match /x1/'],['match /freeBusy/','match /x2/'],['match /meetInvites/','match /x3/'],
  ['allow get: if mine() || calMember();','allow get: if mine() || isSuper() || isEditor(resource.data.deptId);'],['allow list: if calMember();','allow list: if isSuper() || isEditor(resource.data.deptId);'],
  [' || (soloTime() && deptWriter(resource.data.deptId)) || (signedIn() && meetGone())','']].reduce((s,[a,b])=>cut(s,a,b),RULES);

(async()=>{
  await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
  const {initializeTestEnvironment}=breq('@firebase/rules-unit-testing');const firebase=breq('firebase/compat/app');breq('firebase/compat/firestore');
  const [h,pt]=EMU.split(':'),env=rules=>initializeTestEnvironment({projectId:PROJECT,firestore:{host:h,port:+pt,rules}});
  const t=await env(RULES);await t.clearFirestore();
  await fetch(`http://${AEMU}/emulator/v1/projects/${PROJECT}/accounts`,{method:'DELETE'});
  const TS=firebase.firestore.Timestamp,admin=fn=>t.withSecurityRulesDisabled(async c=>fn(c.firestore()));
  const tok=uid=>({sub:uid,user_id:uid,email:uid+'@example.test',email_verified:true,firebase:{sign_in_provider:'google.com',identities:{}}});
  await admin(d=>d.doc('roles/su').set({super:true,depts:{},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedBy:'su',updatedAt:TS.now()}));
  const mig=await import(path.join(ROOT,'backend/migrate/run.js'));
  await mig.runImport(t.authenticatedContext('su',tok('su')).firestore(),firebase.firestore.FieldValue,TS,mig.loadSources(),{batch:'cal-test',uid:'su'});
  /* 人：林小美（權益部部長）、陳柏宇（活動部）、李宜蓁（秘書處處長）、還沒加入部門的人 */
  const idp=async sub=>(await (await fetch(`http://${AEMU}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-key`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({postBody:'id_token='+encodeURIComponent(JSON.stringify({sub,email:sub+'@example.test',email_verified:true,name:sub}))+'&providerId=google.com',requestUri:'http://localhost',returnSecureToken:true})})).json()).localId;
  const U={},D1=day(1),D2=day(2),D3=day(3);
  for(const [k,n,dept,role] of [['amy','林小美','rights','admin'],['ben','陳柏宇','events','editor'],['eve','李宜蓁','secretariat','admin']]){const u=U[k]=await idp(k);
    await admin(async d=>{await d.doc('roles/'+u).set({super:false,depts:{[dept]:role},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'});await d.doc('profiles/'+u).set({displayName:n,updatedAt:TS.now()});
      await d.doc(`deptMembers/${dept}__${u}`).set({deptId:dept,uid:u,role,at:TS.now()})})}
  await admin(d=>d.doc('freeBusy/'+U.ben).set({week:[`${dow(D1)}-10`],busy:[],updatedAt:TS.now()}));
  const read=async p=>{let v;await admin(async d=>{v=(await d.doc(p).get()).data()});return v},all=async c=>{let v;await admin(async d=>{v=(await d.collection(c).get()).docs.map(x=>({id:x.id,...x.data()}))});return v};

  const b=await chromium.launch();const cfgSrc=fs.readFileSync(path.join(ROOT,'dept/config.js'),'utf8').replace(/firebase: \{[^}]*\}/,`firebase: { apiKey: "demo-key", authDomain: "", projectId: "${PROJECT}", appId: "", emulator: { host: "${h}", port: ${pt}, auth: "http://${AEMU}", cache: true } }`);   /* cache：跟正式網站一樣，讀過的存在這台裝置（fs-cache.js）；模擬器預設不存 */
  const pages=[];
  const more=async(ctx,url)=>{const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));pages.push(p);
    await p.goto(`${BASE}/${url}`,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>typeof CFG!=='undefined');return p};
  const open=async(url,phone,sub)=>{
    const ctx=await b.newContext({viewport:phone?{width:412,height:860}:{width:1366,height:768},isMobile:!!phone,hasTouch:!!phone,serviceWorkers:'block',timezoneId:'Asia/Taipei',reducedMotion:'no-preference'});
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));await ctx.route('https://api.github.com/**',r=>r.fulfill({status:404,body:'{}'}));await ctx.route('https://apis.google.com/**',r=>r.abort());
    await ctx.route('https://www.gstatic.com/firebasejs/**',r=>{const f=path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop());r.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')})});
    await ctx.route(`${BASE}/dept/config.js*`,r=>r.fulfill({contentType:'text/javascript',body:cfgSrc}));
    const p=await more(ctx,url);if(sub)await sign(p,sub);return p};
  const sign=(p,sub)=>p.evaluate(async sub=>{const fbm=await import('/core/js/fb-app.js');await fbm.authReady(CFG.firebase);const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');
    await m.signInWithCredential(fbm.fb(CFG.firebase).auth,m.GoogleAuthProvider.credential(JSON.stringify({sub,email:`${sub}@example.test`,email_verified:true,name:sub})))},sub);
  const its=(p,d)=>p.evaluate(d=>[...document.querySelectorAll(d?`.cy-d[data-cyday="${d}"] .cy-it`:'.cy-days .cy-it')].map(x=>x.querySelector('b').textContent+'｜'+[...x.querySelectorAll('small')].map(s=>s.textContent).join('｜')),d);
  const has=(p,d,s)=>until(async()=>(await its(p,d)).some(x=>x.includes(s))),dlg=p=>p.waitForSelector('#dlg[open]',{timeout:8000}),okBtn=async p=>{await p.click('#dlg [data-act=ok]')},shut=p=>p.waitForFunction(()=>!document.querySelector('#dlg[open]'),null,{timeout:8000});
  const ready=p=>p.waitForSelector('#hmCal .cy-days',{timeout:12000});
  /* 像注音輸入法那樣打字：先組字（ㄌ、ㄌㄧ、ㄌㄧˇ），再選字；回傳輸入框最後的內容 */
  const ime=async(p,sel,steps,word)=>{const c=await p.context().newCDPSession(p);await p.click(sel);for(const t of steps){await c.send('Input.imeSetComposition',{text:t,selectionStart:t.length,selectionEnd:t.length});await sleep(150)}await c.send('Input.insertText',{text:word});await c.detach();return p.inputValue(sel)};

  /* A. 沒登入、沒有部門 */
  const A=await open('home.html',true);await A.waitForSelector('#hmCalBtn');await A.click('#hmCalBtn');
  await A.waitForSelector('.cy-gate [data-cy=login]',{timeout:12000});
  ok(await A.evaluate(()=>/用 Google 登入/.test(document.querySelector('.cy-gate').textContent)&&!document.querySelector('.cy-it,.cy-days')&&document.querySelector('.cy-seg').hidden),'沒登入：日曆只有「用 Google 登入」，看不到任何時間');
  const N=await open('home.html?cal=1',false,'nobody');await ready(N);
  ok(await until(()=>N.evaluate(()=>document.querySelector('.cy-seg [aria-selected=true]').textContent==='全會')),'還沒加入部門：先看全會的時間');
  await N.click('.cy-seg [data-k=my]');await N.waitForSelector('.cy-gate [data-cy=apply]');ok(!(await N.$('.cy-days')),'還沒加入部門：個人時間要先「選部門」');await N.context().close();

  /* B. 我的（手機） */
  await sign(A,'amy');await ready(A);
  await A.click(`[data-cynew="${D1}"]`);await dlg(A);
  ok(await A.evaluate(()=>document.querySelector('#dlgForm [name=who]:checked').value==='me'),'點日期旁的 ＋：預設加在自己的個人時間');
  await okBtn(A);ok(await A.evaluate(()=>!!document.querySelector('#dlg[open]')&&document.querySelector('.dlg-err').textContent==='請寫名稱'),'沒寫名稱：視窗裡寫出來、不關');
  await A.fill('#dlgForm [name=title]','看牙醫');await A.fill('#dlgForm [name=place]','中華路');await okBtn(A);await shut(A);
  ok(await has(A,D1,'看牙醫'),'加上去後就在那一天');
  const fb=await until(async()=>{const f=await read('freeBusy/'+U.amy);return f&&f.busy.length&&f}),key=D1.replace(/-/g,'');
  ok(fb&&JSON.stringify(fb.busy)===JSON.stringify([`${key}1000-${key}1100`])&&Object.keys(fb).sort().join()==='busy,updatedAt,week'&&!/牙|中華/.test(JSON.stringify(fb)),`別人看得到的只有沒空的起訖，沒有名稱、地點（${fb&&fb.busy}）`);
  await A.click('.cy-it.k-my');await dlg(A);await A.fill('#dlgForm [name=title]',XSS);await okBtn(A);await shut(A);
  ok(await has(A,D1,'<img src=x')&&await A.evaluate(()=>!window.__xss&&!document.querySelector('.cy-it img')),'改名稱；帶 HTML 的照字面顯示、沒有執行');
  await A.click('.cy-add');await dlg(A);await A.click('#dlgForm .chip:has([name=who][value=rights])');await A.fill('#dlgForm [name=title]','法規討論');await A.evaluate(d=>tsSet(document.querySelector('#dlgForm [name=sd]').closest('.ts-f'),d),D2);await okBtn(A);await shut(A);
  const solo=await until(async()=>(await all('events')).find(e=>e.label==='法規討論'));
  ok(await has(A,D2,'法規討論')&&solo&&solo.deptId==='rights'&&solo.cardId===null&&/^rights__c/.test(solo.id),`「新增」選權益部：加成部門時間，不屬於卡片（${solo&&solo.id}）`);

  /* C. 約時間（手機，一次約陳柏宇和秘書處） */
  let n=0;const tap=async(p,s)=>{n++;await p.click(s)};
  await A.click('.cy-seg [data-k=meet]');await A.click(`[data-cypk="u:${U.ben}"]`);await A.click('[data-cypk="d:secretariat"]');
  ok(/陳柏宇、秘書處/.test(await A.textContent('.cy-go')),'選了人和部門：下面的鈕寫「看…有空的時間」');await A.click('.cy-go');
  const cell=(p,a)=>p.evaluate(a=>{const c=document.querySelector(`[data-cyc="${a}"]`);return c&&{ok:c.classList.contains('ok'),t:c.textContent.trim(),l:c.getAttribute('aria-label')}},a);
  await until(async()=>{const c=await cell(A,D1+' 10:00');return c&&/陳柏宇/.test(c.l)});
  const bz=await cell(A,D1+' 10:00'),fr=await cell(A,D3+' 14:00');
  ok(bz&&!bz.ok&&!bz.t&&/陳柏宇/.test(bz.l)&&/你/.test(bz.l),`有人沒空的格子不寫時間（${bz&&bz.l}）`);ok(fr&&fr.ok&&fr.t==='14:00',`都有空的格子寫時間（${fr&&fr.l}）`);
  await A.click(`[data-cyc="${D1} 10:00"]`);await dlg(A);ok(/陳柏宇/.test(await A.textContent('#dlgForm .cy-bz')),'點有人沒空的格子：送出前寫誰這時候有事');await A.click('#dlg [data-act=cancel]');await shut(A);
  await A.click(`[data-cyc="${D3} 14:00"]`);await dlg(A);await okBtn(A);
  await A.waitForFunction(()=>/送出了/.test(document.querySelector('#dlgForm').textContent),null,{timeout:9000});
  const iv=(await all('meetInvites'));ok(iv.length===2&&new Set(iv.map(x=>x.meetId)).size===1&&iv.some(x=>x.toUid===U.ben)&&iv.some(x=>x.toDept==='secretariat')&&iv.every(x=>x.status==='pending'&&x.from===U.amy&&x.fromDept==='rights'),'送出：一個對象一份，都等回覆');
  await A.click('#dlg [data-act=cancel]');await shut(A);ok(await has(A,D3,'回覆'),'我的日曆那天多一筆，寫著等誰回覆');

  /* D-1. 秘書處：部門頁的「日曆」鈕有數字 → 日曆 → 可以 → 回部門頁看得到 */
  const E=await open('index.html?d=secretariat&tab=cal',false);await E.waitForSelector('#nxList [data-fb-login]',{timeout:12000});ok(!(await E.$('.nx-c')),'部門頁的未來一週：沒登入只有登入鈕');
  await sign(E,'eve');ok(await until(()=>E.evaluate(()=>{const x=document.getElementById('nxN');return !!x&&!x.hidden&&x.textContent==='1'}),12000),'部門頁「日曆」鈕：1 個約時間等秘書處回覆');
  await E.click('[data-nxcal]');await E.waitForURL(/home\.html/);await E.waitForSelector('.cy-iv',{timeout:12000});
  ok(/林小美（權益部） 約秘書處/.test(await until(async()=>{const s=await E.textContent('.cy-iv');return /林小美/.test(s)&&s})),'到主頁的日曆：最上面是等秘書處回覆的邀約');
  await E.click('.cy-iv [data-cyans="1"]');const sid=iv.find(x=>x.toDept).id,ev=await until(()=>read(`events/secretariat__meet_${sid}`));
  ok(ev&&ev.deptId==='secretariat'&&ev.cardId===null&&(await read('meetInvites/'+sid)).status==='accepted','秘書處按「可以」：多一筆部門時間');
  await E.waitForSelector('.cy-iv.done');
  await E.click('.hm-ly-x');await E.waitForURL(/index\.html\?.*d=secretariat/,{timeout:9000});
  ok(await until(()=>E.evaluate(()=>typeof curSec!=='undefined'&&curSec==='cal'&&[...document.querySelectorAll('.nx-c .nx-t b')].some(x=>x.textContent==='開會')),12000),'關掉日曆：回到部門頁的未來一週，剛答應的在裡面');
  ok(await E.evaluate(()=>document.getElementById('nxN').hidden),'回覆完：「日曆」鈕上的數字不見');

  /* D-2. 陳柏宇（電腦）：主頁的數字、可以、沒空的時段跟著更新；再數一次電腦版要點幾下 */
  const B=await open('home.html',false,'ben');await B.evaluate(()=>localStorage.setItem('board-ensured:'+'x','1'));await B.reload();
  ok(await until(()=>B.evaluate(()=>{const x=document.getElementById('hmCalN');return !x.hidden&&x.textContent==='1'}),12000),'主頁的日曆鈕：1 個約時間等我回覆');
  await B.click('#hmCalBtn');await B.waitForSelector('.cy-iv');await B.click('.cy-iv [data-cyans="1"]');ok(await has(B,D3,'開會'),'按「可以」：放進我的日曆');
  const k3=D3.replace(/-/g,''),bf=await until(async()=>{const f=await read('freeBusy/'+U.ben);return f.busy.length&&f});ok(bf&&bf.busy[0]===`${k3}1400-${k3}1500`&&bf.week.length===1,'我的沒空跟著更新，課表沒有被蓋掉');
  await B.keyboard.press('Escape');await B.waitForFunction(()=>!document.getElementById('hmCal'));
  n=0;await tap(B,'#hmCalBtn');await ready(B);await tap(B,'.cy-seg [data-k=meet]');await B.waitForSelector(`[data-cypk="u:${U.amy}"]`);await tap(B,`[data-cypk="u:${U.amy}"]`);await B.waitForSelector(`.cy-c.ok[data-cyc="${D3} 16:00"]`);await tap(B,`[data-cyc="${D3} 16:00"]`);await dlg(B);await tap(B,'#dlg [data-act=ok]');
  await B.waitForFunction(()=>/送出了/.test(document.querySelector('#dlgForm').textContent),null,{timeout:9000});ok(n<=5,`電腦：從主頁到送出邀約 ${n} 下`);

  /* D-3. 林小美（手機）：回絕陳柏宇的；取消自己約的 → 秘書處那筆部門時間一起拿掉；再數一次手機要點幾下 */
  await A.click('.hm-ly-x');await A.waitForFunction(()=>!document.getElementById('hmCal'));await A.reload();await A.waitForSelector('#hmCalBtn');await A.waitForTimeout(800);await A.click('#hmCalBtn');await A.waitForSelector('.cy-iv',{timeout:12000});
  await A.click('.cy-iv [data-cyans="0"]');const back=await until(async()=>(await all('meetInvites')).find(x=>x.from===U.ben&&x.status==='declined'));ok(!!back&&!(await A.$('.cy-it.k-got')),'按「沒空」：不放進日曆');
  ok(await until(()=>A.evaluate(()=>/大家都可以/.test((document.querySelector('.cy-it.k-sent')||{}).textContent||''))),'我約的那筆：大家都可以');
  await A.click('.cy-it.k-sent');await dlg(A);await A.click('#dlg [data-act=alt]');await A.waitForSelector('#dlg [data-act=delete]');await A.click('#dlg [data-act=delete]');
  ok(await until(async()=>!(await read(`events/secretariat__meet_${sid}`))&&(await all('meetInvites')).filter(x=>x.from===U.amy).every(x=>x.status==='cancelled')),'取消這次約：每一份都取消、秘書處那筆部門時間一起拿掉');
  ok(await until(()=>A.evaluate(()=>!document.querySelector('.cy-it.k-sent'))),'取消後我的日曆上也沒有了');
  await A.click('.cy-it.k-my');await dlg(A);await A.click('#dlg [data-act=delete]');await A.waitForSelector('#dlg .danger-solid');await A.click('#dlg .danger-solid');
  ok(await until(async()=>!(await read('freeBusy/'+U.amy)).busy.length)&&!(await A.$('.cy-it.k-my')),'刪掉個人時間：沒空的時段跟著拿掉');
  await A.click('.hm-ly-x');await A.waitForFunction(()=>!document.getElementById('hmCal'));
  n=0;await tap(A,'#hmCalBtn');await ready(A);await tap(A,'.cy-seg [data-k=meet]');await A.waitForSelector(`[data-cypk="u:${U.eve}"]`);await tap(A,`[data-cypk="u:${U.eve}"]`);await tap(A,'.cy-go');await A.waitForSelector(`.cy-c.ok[data-cyc="${D2} 16:00"]`);await tap(A,`[data-cyc="${D2} 16:00"]`);await dlg(A);await tap(A,'#dlg [data-act=ok]');
  await A.waitForFunction(()=>/送出了/.test(document.querySelector('#dlgForm').textContent),null,{timeout:9000});ok(n<=6,`手機：從主頁到送出邀約 ${n} 下`);
  await A.click('#dlg [data-act=cancel]');await shut(A);
  /* D-4. 陳柏宇（電腦）：有人沒空＝最上面寫出來，「換個時間」帶著同一批人和名稱，送出後舊的取消；約自己的部門直接放進日曆，取消時一起拿掉；「知道了」收起來 */
  await B.reload();await B.waitForSelector('.cy-iv [data-cyre]',{timeout:12000});ok(/林小美 沒空/.test(await until(async()=>{const s=await B.textContent('.cy-iv');return /林小美/.test(s)&&s})),'我約的有人說沒空：日曆最上面寫誰沒空');
  await B.click('[data-cyre]');await B.waitForSelector(`.cy-c.ok[data-cyc="${D2} 18:00"]`);await B.click(`[data-cyc="${D2} 18:00"]`);await dlg(B);
  ok(await B.evaluate(()=>document.querySelector('#dlgForm [name=title]').value==='開會'&&/約林小美/.test(document.querySelector('#dlgForm .sec-h').textContent)&&/取消原本/.test(document.querySelector('#dlgForm .dlg-note:not(.cy-bz)').textContent)),'「換個時間」：帶著同一批人和名稱，寫明會取消原本那次');
  await okBtn(B);await B.waitForFunction(()=>/送出了/.test(document.querySelector('#dlgForm').textContent),null,{timeout:9000});const re=(await all('meetInvites')).filter(x=>x.from===U.ben);
  ok(re.length===2&&re.some(x=>x.status==='cancelled')&&re.some(x=>x.status==='pending'&&x.toUid===U.amy),`送出後：舊的取消、新的等回覆（${re.map(x=>x.status)}）`);await B.click('#dlg [data-act=cancel]');await shut(B);ok(!(await B.$('.cy-iv')),'換好時間：最上面那張不見');
  await B.click('.cy-seg [data-k=meet]');await B.click('[data-cypk="d:events"]');await B.click(`[data-cypk="u:${U.eve}"]`);await B.click(`[data-cyc="${D2} 20:00"]`);await dlg(B);await B.fill('#dlgForm [name=title]','部門一起');await okBtn(B);await B.waitForFunction(()=>/送出了/.test(document.querySelector('#dlgForm').textContent),null,{timeout:9000});
  const oe=(await all('events')).find(e=>e.label==='部門一起'),om=(await all('meetInvites')).filter(x=>x.title==='部門一起');ok(oe&&om.length===1&&oe.id==='events__c'+om[0].meetId.slice(1)&&/活動部已放進日曆/.test(await B.textContent('#dlgForm')),'約自己的部門：不用問，直接放進部門時間');
  await B.click('#dlg [data-act=cancel]');await shut(B);ok((await its(B,D2)).filter(x=>x.includes('部門一起')).length===1,'我的日曆只有一筆，不會同一件事兩張');
  await B.click('.cy-it:has-text("部門一起")');await dlg(B);await B.click('#dlg [data-act=alt]');await B.waitForSelector('#dlg [data-act=delete]');await B.click('#dlg [data-act=delete]');ok(await until(async()=>!(await read('events/'+oe.id))),'取消這次約：直接放進去的那筆部門時間一起拿掉');await shut(B);
  await A.click('.hm-ly-x');await A.waitForFunction(()=>!document.getElementById('hmCal'));await A.click('#hmCalBtn');await A.waitForSelector('.cy-iv');await A.click('.cy-iv [data-cyans="0"]');await until(async()=>(await all('meetInvites')).some(x=>x.from===U.ben&&x.status==='declined'));await B.reload();await B.waitForSelector('[data-cyhu]',{timeout:12000});await B.click('[data-cyhu]');
  ok(await B.evaluate(()=>!document.querySelector('.cy-iv')&&document.getElementById('hmCalN').hidden),'按「知道了」：收起來，主頁的數字也不見');await B.reload();await ready(B);await sleep(900);ok(!(await B.$('.cy-iv')),'重新打開也不再出現');
  /* 斷線 */
  await A.click(`[data-cynew="${D1}"]`);await dlg(A);await A.fill('#dlgForm [name=title]','斷線時寫的');await A.context().setOffline(true);await okBtn(A);await A.waitForSelector('.dlg-err:not([hidden])');
  ok(/沒有連上網路/.test(await A.textContent('.dlg-err'))&&await A.inputValue('#dlgForm [name=title]')==='斷線時寫的','斷線時按存：視窗留著、寫的字還在');await A.context().setOffline(false);await okBtn(A);await shut(A);ok(await has(A,D1,'斷線時寫的'),'連上後再按一次就好');
  /* 手機的第二步：系統返回鍵回到選人，不是整層關掉 */
  await A.click('.cy-seg [data-k=meet]');await A.click(`[data-cypk="u:${U.ben}"]`);await A.click('.cy-go');await A.waitForSelector('.cy-g');await A.goBack();await A.waitForSelector('.cy-who');ok(await A.evaluate(()=>!!document.getElementById('hmCal')),'手機：看時間那一步按返回＝回到選人');
  await A.click('.hm-ly-x');await A.waitForFunction(()=>!document.getElementById('hmCal'));

  /* F. 兩邊的日曆都開著：約了、回了，對方的畫面自己更新 */
  ok(await B.evaluate(d=>document.querySelector(`.cy-d[data-cyday="${d}"] .cy-wt`).textContent,D1)==='沒空 10–11','我的：每一天寫著課表裡沒空的時段');
  await A.click('#hmCalBtn');await ready(A);await A.click('.cy-seg [data-k=meet]');await A.waitForSelector(`[data-cypk="u:${U.ben}"]`);if(await A.getAttribute(`[data-cypk="u:${U.ben}"]`,'aria-pressed')!=='true')await A.click(`[data-cypk="u:${U.ben}"]`);await A.click('.cy-go');await A.waitForSelector(`.cy-c.ok[data-cyc="${D3} 11:00"]`);await A.click(`[data-cyc="${D3} 11:00"]`);await dlg(A);await A.fill('#dlgForm [name=title]','即時更新');await okBtn(A);
  await A.waitForFunction(()=>/送出了/.test(document.querySelector('#dlgForm').textContent),null,{timeout:9000});await A.waitForTimeout(300);ok(!!(await A.$('#dlg[open]')),'手機：送出後「送出了」留在畫面上（退掉第二步的紀錄不會把它關掉）');await A.click('#dlg [data-act=cancel]');await shut(A);
  ok(await until(()=>B.evaluate(()=>/即時更新/.test((document.querySelector('.cy-iv')||{}).textContent||''))),'對方的日曆開著：新的邀約自己出現');
  const card=()=>B.evaluate(()=>[...document.querySelectorAll('.cy-iv.done .cy-ans>*')].map(x=>x.tagName[0]+x.textContent).join()),live=async s=>{const x=(await all('meetInvites')).find(x=>x.title==='即時更新');return x&&x.status===s},sent=()=>A.evaluate(()=>[...document.querySelectorAll('.cy-it.k-sent')].map(x=>x.textContent).find(x=>x.includes('即時更新'))||'');
  await B.click('.cy-iv [data-cyans="1"]');ok(await until(async()=>await card()==='S已回覆可以,B改成沒空')&&await live('accepted')&&await B.evaluate(()=>document.getElementById('hmCalN').hidden),'回覆後卡片留在原位：寫「已回覆可以」，另一格是「改成沒空」，數字已經減掉');
  ok(await until(async()=>/陳柏宇 可以/.test(await sent())),'我約的那筆自己變成「可以」，不用關掉重開');
  await B.click('.cy-iv [data-cyans="0"]');ok(await until(async()=>await card()==='B改成可以,S已回覆沒空')&&await live('declined')&&!(await has(B,D3,'即時更新').then(x=>x&&until(async()=>!(await its(B,D3)).some(x=>x.includes('即時更新')),3000).then(y=>!y))),'按錯可以馬上改成「沒空」，日曆上的那筆跟著拿掉');
  ok(await until(()=>A.evaluate(()=>/陳柏宇 沒空/.test((document.querySelector('.cy-iv')||{}).textContent||''))),'我的日曆最上面自己出現「陳柏宇 沒空」');
  await B.click('.cy-iv [data-cyans="1"]');ok(await until(()=>live('accepted'))&&await until(()=>A.evaluate(()=>!document.querySelector('.cy-iv'))),'改回「可以」：發起人那張提醒自己收掉');
  /* 視窗開著按返回：只關視窗；預設時刻避開已有的事，撞到了寫出來 */
  await A.click(`[data-cynew="${D1}"]`);await dlg(A);ok(await A.inputValue('#dlgForm [name=st]')==='11:00'&&await A.evaluate(()=>document.querySelector('#dlgForm .cy-bz').hidden),'新增：10 點已經有事，預設 11 點開始');
  await A.evaluate(()=>{const x=document.querySelector('#dlgForm [name=st]');tsSet(x.closest('.ts-f'),'10:00');x.dispatchEvent(new Event('change',{bubbles:true}))});ok(/這時候有「斷線時寫的」/.test(await A.textContent('#dlgForm .cy-bz')),'選到已經有事的時間：寫出是哪一件');
  await A.goBack();await shut(A);await sleep(200);ok(await A.evaluate(()=>!!document.getElementById('hmCal')&&history.state.hmLayer==='cal'),'視窗開著按返回：只關視窗，日曆還在');
  /* 深夜新增：不預設成跨到明天的「好幾天」；凌晨不預設一兩點 */
  const dft=async(h,sel)=>{await A.evaluate(h=>{Date.prototype.getHours=()=>h},h);await A.click(sel);await dlg(A);const r=await A.evaluate(()=>[...['sd','st','ed','et'].map(n=>document.querySelector(`#dlgForm [name=${n}]`).value),document.querySelector('#dlgForm [name=multi]').checked].join(' '));await A.click('#dlg [data-act=cancel]');await shut(A);return r};
  await A.evaluate(()=>{window.__gh=Date.prototype.getHours});const n1=await dft(22,'.cy-add'),n2=await dft(23,`[data-cynew="${day(0)}"]`),n3=await dft(15,'.cy-add'),n4=await dft(0,'.cy-add');await A.evaluate(()=>{Date.prototype.getHours=__gh});
  ok(n1.startsWith(D1)&&n1.endsWith('false')&&n2===`${day(0)} 22:00 ${day(0)} 23:00 false`&&n3.startsWith(day(0))&&n3.endsWith('false')&&n4.startsWith(day(0))&&n4.slice(11,16)>='10:00',`晚上十點後按新增＝明天；點今天＝22～23 點，不跨日；下午＝今天下一個整點；凌晨＝今天 10 點起（${n1}｜${n2}｜${n3}｜${n4}）`);
  await A.goBack();await A.waitForFunction(()=>!document.getElementById('hmCal'));ok(true,'再按一次返回：關掉日曆');
  /* 全會只看一個部門；搜尋不受影響 */
  await B.click('.cy-seg [data-k=all]');ok(await has(B,D2,'法規討論'),'全會：全部部門的時間');await B.click('[data-cydep=events]');await until(async()=>!(await its(B)).some(x=>x.includes('權益部')));ok(!(await its(B)).some(x=>/權益部/.test(x)),'全會按「活動部」：別的部門收起來');
  await B.fill('[data-cyq]','法規討論');await B.click('.cy-res .cy-it');ok(await has(B,D2,'法規討論')&&await B.evaluate(()=>document.querySelector('.cy-ds [aria-pressed=true]').textContent==='全部'),'搜到別的部門的事：回到「全部」，直接看到那一筆');

  await B.click('.cy-seg [data-k=meet]');await B.waitForSelector(`[data-cypk="u:${U.amy}"]`);if(await B.getAttribute(`[data-cypk="u:${U.amy}"]`,'aria-pressed')!=='true')await B.click(`[data-cypk="u:${U.amy}"]`);
  const was=await until(async()=>{const c=await cell(B,D3+' 09:00');return c&&c.ok});await admin(d=>d.doc('freeBusy/'+U.amy).set({week:[],busy:[`${k3}0900-${k3}1000`],updatedAt:TS.now()}));await B.click('.cy-seg [data-k=my]');await B.click('.cy-seg [data-k=meet]');
  ok(was&&await until(async()=>{const c=await cell(B,D3+' 09:00');return c&&!c.ok&&/林小美/.test(c.l)}),'日曆一直開著：再進到約時間，對方剛填的沒空馬上算進去');
  const H=await open('home.html',true,'eve');await H.evaluate(()=>localStorage.setItem('board-ensured:'+'x','1'));await H.reload();const hn=()=>H.evaluate(()=>{const x=document.getElementById('hmCalN');return x.hidden?0:+x.textContent});await sleep(4500);const h0=await hn();
  await B.evaluate(([u,d])=>BoardCal.send(CFG.firebase,{title:'數字自己出現',place:'',start:d+' 09:00',end:d+' 10:00',fromDept:'events',uids:[u],depts:[]}),[U.eve,D3]);
  ok(await until(async()=>await hn()===h0+1),`主頁開著、日曆沒打開：有人約，日曆鈕的數字自己出現（${h0} → ${await hn()}）`);await H.context().close();

  /* G. 同一個人開著部門頁（P）與日曆（Q） */
  const gid='m'+'0123456789abcdef'+'_0',at=(d,h)=>TS.fromDate(new Date(`${d}T${h}:00+08:00`));
  await admin(d=>d.doc('meetInvites/'+gid).set({meetId:gid.slice(0,17),from:U.ben,fromDept:'events',toUid:null,toDept:'rights',title:'約權益部',place:'',start:at(D3,'16:00'),end:at(D3,'17:00'),ym:D3.slice(0,7),with:['d:rights'],status:'pending',rev:1,updatedBy:U.ben,createdAt:TS.now(),updatedAt:TS.now()}));
  const P=await open('index.html?d=rights&tab=cal',false,'amy');await P.waitForFunction(()=>typeof canEdit==='function'&&canEdit()&&!!storeFsBase,null,{timeout:15000});
  const pn=()=>P.evaluate(()=>{const x=document.getElementById('nxN');return x.hidden?'':x.textContent}),ph=s=>P.evaluate(s=>[...document.querySelectorAll('.nx-c .nx-t b')].some(x=>x.textContent===s),s),kept=()=>P.evaluate(()=>{dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))});
  ok(await until(async()=>await pn()==='1'&&await ph('法規討論')),'部門頁：法規討論、一個等回覆的約時間');
  const Q=await more(P.context(),'home.html?cal=1');await ready(Q);await Q.click('.cy-seg [data-k=all]');await has(Q,D2,'法規討論');
  await P.evaluate(d=>{const e=state.events.find(x=>!x.doneAt);e.times=[...(e.times||[]),{id:'tcal1',label:'部門頁剛加的',start:d+'T19:00',end:d+'T20:00',place:'',toIssue:false}];save()},D2);await until(async()=>(await all('events')).some(e=>e.label==='部門頁剛加的'));await P.waitForFunction(()=>!fsIdle());
  await Q.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));ok(await has(Q,D2,'部門頁剛加的'),'在部門頁幫卡片加時間：切回日曆馬上看得到，不是這台裝置存的舊的');
  await Q.click('.cy-it:has-text("法規討論")');await dlg(Q);await Q.fill('#dlgForm [name=title]','法規討論改期');await okBtn(Q);await shut(Q);await Q.evaluate(id=>BoardCal.answer(CFG.firebase,id,true),gid);
  await kept();ok(await until(async()=>await ph('法規討論改期')&&await ph('約權益部')&&!(await pn())),'在日曆改了時間、答應了約時間：退回部門頁（瀏覽器留著的那一頁）馬上跟上，數字也不見');
  await P.evaluate(()=>{dirty=true});await Q.click('.cy-it:has-text("法規討論改期")');await dlg(Q);await Q.fill('#dlgForm [name=title]','法規討論');await okBtn(Q);await shut(Q);await kept();await sleep(600);
  ok(await P.evaluate(()=>storeFsBase.src.events.some(e=>e.label==='法規討論改期')),'部門頁還有沒存的修改：不換掉');
  const R=await open('home.html?cal=1',true,'amy'),k1=D1.replace(/-/g,''),k2=D2.replace(/-/g,''),put=async(p,d,t)=>{await p.click(`[data-cynew="${d}"]`);await dlg(p);await p.fill('#dlgForm [name=title]',t);await okBtn(p);await shut(p)};await ready(R);await R.waitForSelector('.cy-wkb');await sleep(500);
  await Q.click('.cy-seg [data-k=my]');await put(Q,D1,'電腦加的');await Q.click('.cy-wkb');await dlg(Q);await Q.click('#dlg [data-w="3-09"]');await okBtn(Q);await shut(Q);await until(async()=>(await read('freeBusy/'+U.amy)).week.length===1);
  await put(R,D2,'手機加的');const two=await until(async()=>{const f=await read('freeBusy/'+U.amy);return f.busy.some(x=>x.startsWith(k2))&&f});
  ok(two&&two.week.join()==='3-09'&&two.busy.some(x=>x.startsWith(k1)),`同一個人兩台裝置：手機加一筆，電腦剛填的課表與沒空都還在（${two&&two.week}｜${two&&two.busy}）`);await R.context().close();await P.context().close();

  /* H. 林可欣（社務部） */
  const fay=await idp('fay'),far=(d,t)=>TS.fromDate(new Date(`${d}T${t||'00:00'}:00+08:00`)),prE=(l,a,b,all)=>({deptId:'affairs',cardId:null,blockId:null,label:l,place:'',start:far(...a),end:far(...b),startRaw:a.join('T'),endRaw:b.join('T'),allDay:all,toIssue:false,scope:'dept',visibility:'internal',rev:1,updatedAt:TS.now(),updatedBy:fay});
  await admin(async d=>{await d.doc('roles/'+fay).set({super:false,depts:{affairs:'editor'},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'});await d.doc('profiles/'+fay).set({displayName:'林可欣',updatedAt:TS.now()});await d.doc('deptMembers/affairs__'+fay).set({deptId:'affairs',uid:fay,role:'editor',at:TS.now()})});
  const M=await open('home.html',true,'fay');await M.click('#hmCalBtn');await ready(M);await M.click('.cy-seg [data-k=meet]');await M.waitForSelector(`[data-cypk="u:${U.eve}"]`);
  const nm=await ime(M,'[data-cywho]',['ㄌ','ㄌㄧ','ㄌㄧˇ'],'李'),ls=await M.evaluate(()=>[...document.querySelectorAll('[data-cypk^="u:"]')].map(x=>x.firstChild.textContent).join());ok(nm==='李'&&ls==='李宜蓁',`用注音搜尋名字：打得出字，清單跟著縮小（${nm}｜${ls}）`);await M.click(`[data-cypk="u:${U.eve}"]`);await M.click('.cy-go');await M.click(`[data-cyc="${D3} 18:00"]`);await dlg(M);await okBtn(M);
  await M.waitForFunction(()=>/送出了/.test(document.querySelector('#dlgForm').textContent),null,{timeout:9000});await M.click('#dlg [data-act=cancel]');await shut(M);await M.goBack();
  ok(await until(()=>M.evaluate(()=>!document.getElementById('hmCal')),3000),'手機送出後按一次返回：關掉日曆');
  await M.click('#hmCalBtn');await ready(M);await sleep(700);const xy=await M.evaluate(()=>['.hm-ly-x','.cy-add'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}));
  await M.mouse.click(...xy[0]);await M.mouse.click(...xy[1]);await sleep(900);ok(await M.evaluate(()=>!document.getElementById('hmCal')&&!document.querySelector('dialog[open]')),'日曆正在關的時候又點到「新增」：照樣關掉，主頁上不會跳出視窗');await M.context().close();
  await admin(async d=>{await d.doc('events/affairs__clong').set(prE('長期徵選',[day(-100)],[day(30)],true));await d.doc('events/affairs__cfar').set(prE('下學期的',[day(133),'10:00'],[day(133),'11:00'],false));
    await d.doc(`personalTimes/${fay}/items/plong`).set({title:'實習',place:'',start:far(day(-95)),end:far(day(20)),allDay:true,updatedAt:TS.now()})});
  const L=await open('home.html?cal=1',false,'fay');await ready(L);const bars=d=>L.evaluate(d=>document.querySelector(`.cy-d[data-cyday="${d}"]`)?[...document.querySelectorAll('.cy-bar b')].map(x=>x.textContent).join():'',d);   /* 好幾天的事是一條，畫在七天上面 */
  ok(await until(async()=>/長期徵選/.test(await bars(day(0)))&&/實習/.test(await bars(day(0))))&&await until(async()=>((await read('freeBusy/'+fay))||{busy:[]}).busy.some(x=>x.startsWith(day(-95).replace(/-/g,'')))),'三個多月前開始、還沒結束：部門時間、個人時間都看得到，別人看得到我沒空');
  await L.click('.cy-bar:has-text("長期徵選")');await dlg(L);await L.fill('#dlgForm [name=title]','長期徵選延長');await okBtn(L);await shut(L);ok(await until(async()=>/長期徵選延長/.test(await bars(day(0)))),'改它的名稱：畫面留在今天，不跳到開始那天');
  const sq=await ime(L,'[data-cyq]',['ㄔ','ㄔㄤ','ㄔㄤˊ'],'長期徵選');ok(sq==='長期徵選'&&await until(()=>L.evaluate(()=>document.querySelectorAll('.cy-res .cy-it').length===1)),`用注音搜尋行程（${sq}）`);await L.click('.cy-res .cy-it');await until(()=>bars(day(-100)));await sleep(900);ok((await bars(day(-100))).split(',').filter(x=>x==='長期徵選延長').length===1,'搜尋它、回到開始那天：只有一張');
  await L.click('.cy-add');await dlg(L);await L.click('#dlgForm .chip:has([name=who][value=affairs])');await L.fill('#dlgForm [name=title]','很遠的新的');await L.evaluate(d=>tsSet(document.querySelector('#dlgForm [name=sd]').closest('.ts-f'),d),day(132));await okBtn(L);await shut(L);
  ok(await has(L,day(132),'很遠的新的')&&await has(L,day(133),'下學期的'),'加在四個月後（還沒讀過的月份）：那個月原本的事也在');
  /* 開著過夜：瀏覽器的日期往後撥一天（計時器照跑），再像切回這個分頁那樣通知它 */
  const first=()=>L.evaluate(()=>(document.querySelector('.cy-d')||{dataset:{}}).dataset.cyday),wake=async n=>{await L.clock.setFixedTime(new Date(Date.now()+n*864e5));await L.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await sleep(600)};
  await L.click('[data-cy=today]');await until(async()=>await first()===day(0));await wake(1);const d1=await first();await L.click('[data-cy=next]');await until(async()=>await first()===day(8));await wake(2);
  ok(d1===day(1)&&await first()===day(8),`開著過夜：停在今天的換成新的今天，在看別週的不動（${d1}｜${await first()}）`);await L.context().close();

  /* I. 回覆掉了。net.lose＝下一筆寫入照樣送到、回覆丟掉；net.dead＝丟掉之後都連不上；net.off＝現在連不上。交易走 commit，整批的走長連線（斷線、代它送到、再連回來） */
  const S=await open('home.html?cal=1',true,'fay'),sc=S.context(),net={},aff=async s=>(await all('events')).filter(e=>e.deptId==='affairs'&&e.label.startsWith(s)),toastS=t=>until(()=>S.evaluate(t=>document.getElementById('toast').textContent===t,t),12000);await ready(S);
  await sc.route(/documents:(commit|batchGet)/,async r=>{if(net.off)return r.abort('connectionreset');if(!net.lose||!/commit/.test(r.request().url()))return r.continue();net.lose=0;net.off=net.dead;await r.fetch();await r.abort('connectionreset')});
  await sc.route(/Write\/channel/,async r=>{const q=r.request(),body=q.postData()||'';if(!net.lose||!/writes/.test(decodeURIComponent(body.replace(/\+/g,' '))))return r.continue();net.lose=0;const {'content-type':ct,authorization:au}=await q.allHeaders();
    await sc.setOffline(true);await fetch(q.url(),{method:'POST',headers:{'content-type':ct,...(au?{authorization:au}:{})},body});await r.abort('connectionreset').catch(()=>{});setTimeout(()=>sc.setOffline(false),1500)});
  const add=async t=>{await S.click(`[data-cynew="${D2}"]`);await dlg(S);await S.click('#dlgForm .chip:has([name=who][value=affairs])');await S.fill('#dlgForm [name=title]',t);await okBtn(S)},openIt=async t=>{await S.click(`.cy-it:has-text("${t}")`);await dlg(S)};
  net.lose=1;await add('場勘');await shut(S);const l1=await aff('場勘');ok(await toastS('已加上')&&l1.length===1&&l1[0].rev===1&&await has(S,D2,'場勘'),`加部門時間、回覆掉了：說已加上，只有一筆（${l1.length}）`);
  net.lose=net.dead=1;await add('彩排');await S.waitForSelector('.dlg-err:not([hidden])',{timeout:25000});const e2=await S.textContent('.dlg-err');net.off=net.dead=0;await S.fill('#dlgForm [name=title]','彩排改大禮堂');await okBtn(S);await shut(S);
  const l2=await aff('彩排');ok(e2==='沒有連上網路，稍後再試'&&l2.length===1&&l2[0].label==='彩排改大禮堂'&&l2[0].rev===2,`加了、之後都連不上：改了名稱再按一次，還是同一筆（${l2.map(x=>x.label+x.rev)}）`);
  await openIt('場勘');await S.fill('#dlgForm [name=title]','場勘改期');net.lose=1;await okBtn(S);await shut(S);const l3=await aff('場勘');ok(await toastS('已改好')&&l3.length===1&&l3[0].label==='場勘改期'&&l3[0].rev===2,`改部門時間、回覆掉了：說已改好，不說別人改過（${l3.map(x=>x.label+x.rev)}）`);
  await openIt('場勘改期');await admin(d=>d.doc('events/'+l3[0].id).update({label:'場勘（別人改的）',rev:3,updatedBy:U.ben}));await S.fill('#dlgForm [name=title]','場勘我改的');await okBtn(S);await shut(S);ok(await toastS('剛剛有人改過，已換成最新的')&&(await read('events/'+l3[0].id)).label==='場勘（別人改的）'&&await has(S,D2,'場勘（別人改的）'),'真的有人剛改過：不蓋掉，換成最新的');
  await openIt('場勘（別人改的）');await S.click('#dlg [data-act=delete]');await S.waitForFunction(()=>/刪除「/.test(document.querySelector('#dlgForm').textContent));net.lose=1;await S.click('#dlg [data-act=delete]');await shut(S);ok(await toastS('已刪除')&&!(await aff('場勘')).length,'刪部門時間、回覆掉了：說已刪除');
  const meetS=async(t,h,...who)=>{await S.click('.cy-seg [data-k=meet]');for(const w of who)await S.click(`[data-cypk="${w}"]`);await S.click('.cy-go');await S.click(`[data-cyc="${D3} ${h}"]`);await dlg(S);await S.fill('#dlgForm [name=title]',t)},sentS=()=>S.waitForFunction(()=>/送出了/.test(document.querySelector('#dlgForm').textContent),null,{timeout:20000}),setS=async t=>(await all('meetInvites')).filter(x=>x.title===t);
  await meetS('換網路時約的','15:00','u:'+U.ben,'u:'+U.eve);net.lose=1;await okBtn(S);await sentS();const m1=await setS('換網路時約的');ok(m1.length===2&&m1.every(x=>x.status==='pending'),`送出邀約、回覆掉了：說送出了，對方只收到一份（${m1.map(x=>x.status)}）`);await S.click('#dlg [data-act=cancel]');await shut(S);
  /* 一半送到、自己部門那筆沒加成，收回時又正好斷線：再按一次先把上一次收回 */
  await meetS('沒送完的','17:00','u:'+U.ben,'d:affairs');await S.evaluate(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>!window.__off}));net.off=1;await okBtn(S);await until(async()=>(await setS('沒送完的')).length);await S.evaluate(()=>{__off=true});await S.waitForSelector('.dlg-err:not([hidden])',{timeout:25000});
  const e3=await S.textContent('.dlg-err'),m2=await setS('沒送完的');net.off=0;await S.evaluate(()=>{__off=false});await okBtn(S);await sentS();const m3=(await setS('沒送完的')).map(x=>x.status).sort();ok(e3==='沒有連上網路，稍後再試'&&m2.length===1&&m3.join()==='cancelled,pending'&&(await aff('沒送完的')).length===1,`沒送完又收不回來：再按一次，先前那份取消、只留一份（${m3}）`);await S.click('#dlg [data-act=cancel]');await shut(S);
  await openIt('沒送完的');await S.click('#dlg [data-act=alt]');await S.waitForSelector('#dlg [data-act=delete]');net.lose=1;await S.click('#dlg [data-act=delete]');ok(await toastS('已取消')&&(await setS('沒送完的')).every(x=>x.status==='cancelled')&&!(await aff('沒送完的')).length,'取消這次約、回覆掉了：說已取消，自己部門那筆也拿掉');await shut(S);
  await S.click(`[data-cynew="${D2}"]`);await dlg(S);await S.click('#dlgForm .chip:has([name=who][value=affairs])');await S.fill('#dlgForm [name=title]','沒有權限的');await admin(d=>d.doc('roles/'+fay).update({depts:{},rev:2}));await okBtn(S);await S.waitForSelector('.dlg-err:not([hidden])',{timeout:12000});
  ok(await S.textContent('.dlg-err')==='沒有權限'&&!(await aff('沒有權限的')).length,'真的沒有權限（剛被拿掉編輯者）：照樣說沒有權限，視窗留著');await S.context().close();

  /* E. 規則還沒發布 */
  const t2=await env(OLD);
  const F=await open('home.html?cal=1',false,'amy');await ready(F);await sleep(1200);
  const e1=await F.evaluate(()=>({wk:!!document.querySelector('.cy-wkb'),iv:!!document.querySelector('.cy-iv'),seg:document.querySelectorAll('.cy-seg [data-k]').length,add:!document.querySelector('.cy-add').hidden,err:/沒有連上|沒有權限/.test(document.querySelector('.cy').textContent)}));
  ok(!e1.wk&&!e1.iv&&e1.add&&!e1.err&&await has(F,D2,'法規討論'),`規則還沒發布：部門時間照常、個人時間與邀約不出現、沒有錯誤字樣（${JSON.stringify(e1)}）`);
  await F.click('.cy-add');await dlg(F);ok(!(await F.$('#dlgForm [name=who][value=me]')),'規則還沒發布：新增時沒有「我自己」');await F.fill('#dlgForm [name=title]','舊規則也能加');await okBtn(F);await shut(F);
  ok(!!(await until(async()=>(await all('events')).find(e=>e.label==='舊規則也能加'))),'規則還沒發布：照樣加得了部門時間');
  await F.click('.cy-seg [data-k=meet]');await F.waitForSelector('.cy-pks');ok(/還沒開通/.test(await F.textContent('.cy-pks')),'規則還沒發布：約時間寫著還沒開通');
  const G=await open('index.html?d=rights&tab=cal',true,'amy'),nx=()=>G.evaluate(()=>({has:[...document.querySelectorAll('.nx-c .nx-t b')].some(x=>x.textContent==='法規討論'),n:document.getElementById('nxN').hidden?'':document.getElementById('nxN').textContent}));
  ok(await until(async()=>{const x=await nx();return x.has&&!x.n},20000),`規則還沒發布：部門頁的未來一週照常、沒有數字（${JSON.stringify(await nx())}）`);
  const errs=pages.flatMap(p=>p.errs);ok(!errs.length,'全程沒有頁面錯誤 '+errs.slice(0,3).join('｜'));
  await b.close();await (await env(RULES)).cleanup();await t2.cleanup().catch(()=>{});await t.cleanup().catch(()=>{});srv.close();
  console.log(fails?`失敗 ${fails} 項（通過 ${passes}）`:`全部通過（${passes} 項）`);process.exit(fails?1:0);
})().catch(e=>{console.error('失敗 例外',e);process.exit(1)});
