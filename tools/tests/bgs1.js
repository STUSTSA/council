/* bgs1：firestore 模式的背景儲存（store.js 的 fsQueue／fsCarry，2026-11-30）。Auth＋Firestore 模擬器、正式規則（鷹架同 tl1.js）。
   1. 一般修改不蓋「處理中」；寫到一半再改兩次（別張卡片、週報）都寫得進去，先寫的那張不會被再寫一次（結案時間是伺服器時間，不當成新的修改）
   2. 寫到一半手上拿著的物件，寫完後還是畫面資料裡的同一個
   3. 寫到一半開始編輯：寫完後還在編輯；取消後畫面跟新資料庫一致（再存一次不寫任何東西）
   4. 刪除卡片：照舊蓋「處理中」等寫完
   5. 失敗（同一欄別人剛改過）：跳「儲存失敗」、修改留在畫面上；排在後面、不相干的照存
   6. 寫到一半離開這一頁：等寫完才走
   7. 別人改過乙（這一頁還是舊的）、我寫甲寫到一半又改乙：第二輪被擋下，不蓋掉別人的
   8. 儲存程式自己出錯：回 false、排隊狀態清掉，離開頁面不會卡住
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/bgs1.js" */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const http=require('http');const crypto=require('crypto');
const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..');const breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth）：cd backend && npm run test:web');process.exit(1)}
const PORT=8317,BASE=`http://127.0.0.1:${PORT}`,PROJECT='demo-stustsa-board',DEPT='rights';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Date':new Date().toUTCString()});if(q.method==='HEAD')return r.end();fs.createReadStream(p).pipe(r)});
let fails=0,passes=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(c)passes++;else fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=10000)=>{const t0=Date.now();for(;;){const v=await fn();if(v)return v;if(Date.now()-t0>ms)return v;await sleep(200)}};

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
  /* 遷移：總管理員經過正式規則匯入全部部門（跟 fs1.js 一樣） */
  const tok=uid=>({sub:uid,user_id:uid,email:uid+'@example.test',email_verified:true,firebase:{sign_in_provider:'google.com',identities:{}}});
  await admin(d=>d.doc('roles/su').set({super:true,depts:{},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedBy:'su',updatedAt:TS.now()}));
  const mig=await import(path.join(ROOT,'backend/migrate/run.js'));
  await mig.runImport(t.authenticatedContext('su',tok('su')).firestore(),firebase.firestore.FieldValue,TS,mig.loadSources(),{batch:'fw-test',uid:'su'});
  /* 其他部門的全部文件（含版本與稽核紀錄以外的看板內容）：前後比對雜湊 */
  const stable=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,y)=>(o[y]=x[y],o),{}):x);
  const others=async()=>{const out={};await admin(async d=>{
    for(const c of ['cards','events','issues','weeks','labels','legacyIdentities']){const qs=await d.collection(c).get();
      for(const s of qs.docs){const x=s.data();if(x.deptId===DEPT)continue;out[`${c}/${s.id}`]=x;
        if(c==='cards')for(const v of (await d.collection(`cards/${s.id}/versions`).get()).docs)out[`cards/${s.id}/versions/${v.id}`]=v.data()}}
    for(const s of (await d.collection('deptSettings').get()).docs)if(s.id!==DEPT)out[`deptSettings/${s.id}`]=s.data();
  });return {n:Object.keys(out).length,h:crypto.createHash('sha256').update(stable(out)).digest('hex')}};
  const before=await others();

  const b=await chromium.launch();const cfgSrc=fs.readFileSync(path.join(ROOT,'dept/config.js'),'utf8').replace(/(\{ id: "[a-z]+",[^\n]*?), source: "[a-z]+"/g,'$1');   /* 每個部門先回到預設的 github，下面再照這支測試要的切換（不依賴正式網站目前哪些部門已切換，例如水果部實測時是 firestore） */
  const pages=[];
  const open=async(dept=DEPT,fsDepts=[DEPT],init=null)=>{
    const ctx=await b.newContext({viewport:{width:900,height:850},serviceWorkers:'block'});
    if(init)await ctx.addInitScript(init.fn,init.arg);   /* 開頁前先放進這台裝置的東西（第 11 段：github 模式留下的本機暫存） */
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await ctx.route('https://www.gstatic.com/firebasejs/**',r=>{const f=path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop());r.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')})});
    const puts=[],gets=[];await ctx.route('https://api.github.com/**',r=>{if(r.request().method()!=='GET')puts.push(r.request().url());else gets.push(r.request().url());r.fulfill({status:404,body:'{}'})});
    await ctx.route(`${BASE}/dept/config.js*`,r=>{let s=cfgSrc;for(const x of fsDepts)s=s.replace(new RegExp(`(\\{ id: "${x}",[^\\n]*?)( \\},?\\n)`),`$1, source: "firestore"$2`);
      s=s.replace(/firebase: \{[^}]*\}/,`firebase: { apiKey: "demo-key", authDomain: "", projectId: "${PROJECT}", appId: "", emulator: { host: "${h}", port: ${pt}, auth: "http://${AEMU}" } }`);
      r.fulfill({contentType:'text/javascript',body:s})});
    const p=await ctx.newPage();p.errs=[];p.toasts=[];p.puts=puts;p.gets=gets;p.on('pageerror',e=>p.errs.push(e.message));
    await p.exposeFunction('__toast',m=>p.toasts.push(m));
    await p.addInitScript(()=>{new MutationObserver(()=>{const t=document.querySelector('#toast');if(t&&t.textContent&&t.classList.contains('show'))window.__toast(t.textContent)}).observe(document,{subtree:true,childList:true,characterData:true,attributes:true})});
    await p.goto(`${BASE}/index.html?d=${dept}`);
    await p.waitForFunction(()=>typeof state!=='undefined'&&document.querySelector('#events'),null,{timeout:15000});await p.waitForTimeout(1500);
    p.ctx=ctx;pages.push(p);return p};
  const signIn=async(p,sub)=>{await p.evaluate(async sub=>{const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');
    await m.signInWithCredential(m.getAuth(),m.GoogleAuthProvider.credential(JSON.stringify({sub,email:`${sub}@example.test`,email_verified:true,name:`${sub} 同學`})))},sub);
    return p.waitForFunction(()=>acct.user&&acct.user.uid&&storeFsBase,null,{timeout:10000}).then(()=>p.evaluate(()=>acct.user.uid))};
  const setRole=(uid,depts,sup=false)=>admin(d=>d.doc(`roles/${uid}`).set({super:sup,depts,rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'}));
  /* editBtns：看得到的編輯鈕、新增鈕；部門內一次只顯示一區（ui-04）之後，別的分頁裡、切過去就看得到的也算（以前桌面全部區塊同時顯示） */
  const ui=p=>p.evaluate(()=>({locked:boardLocked(),authed:document.body.classList.contains('authed'),
    editBtns:[...document.querySelectorAll('.card-edit-btn,.auth-only')].filter(x=>x.offsetParent||x.closest('.sgroup:not(.cur)')&&getComputedStyle(x).display!=='none'&&!x.closest('details:not([open])')).length,cards:state.events.length}));
  const toastHas=(p,s)=>until(()=>p.toasts.some(x=>x.includes(s)));
  const settled=p=>until(()=>p.evaluate(()=>!fsIdle()&&storeFsBase&&!document.querySelector('#dlg[open]')),15000).then(()=>sleep(300));
  /* 新增圓鈕（ui-04）只在即時回報分頁、沒有卡片打開時出現：點之前先回到即時回報、收合打開的卡片 */
  const liveTop=p=>p.evaluate(()=>{if(curSec!=="live")setSection("live",{instant:true});lvOpen=null;dnOpen=null;render()}).then(()=>p.waitForTimeout(400));
  /* ui-05：新增＝浮動圓鈕開一張空白卡片（900 寬是全螢幕），打名稱（Enter 到第一行打說明），返回鍵存檔並收回 */
  const newCard=async(p,name,desc)=>{await liveTop(p);await (async()=>{await p.click('#addEvent');await p.waitForTimeout(350);await p.click('[data-fabadd="text"]')})();await p.waitForSelector('.lc-ed [data-kptitle]');await p.fill('.lc-ed [data-kptitle]',name);
    if(desc){await p.keyboard.press('Enter');await p.keyboard.type(desc)}await p.click('.lc-ed [data-lcback]');await settled(p)};
  /* ui-05：完成、刪除＝把膠囊拖到右上角、左上角（編輯中不能拖） */
  const dragTo=async(p,id,x,y)=>{await liveTop(p);const r=await p.$eval(`#events .cp[data-cp="${id}"]`,e=>{const b=e.getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2}});
    await p.mouse.move(r.x,r.y);await p.mouse.down();await p.mouse.move(r.x+10,r.y,{steps:3});await p.mouse.move(x,y,{steps:12});await p.mouse.up();await p.waitForTimeout(700)};
  const dlg=p=>p.waitForSelector('#dlg[open]',{timeout:8000}).then(()=>p.evaluate(()=>document.querySelector('#dlgForm b').textContent));
  const dlgSet=(p,o)=>p.evaluate(o=>{for(const [k,v] of Object.entries(o)){const i=document.querySelector(`#dlgForm [name="${k}"]`);i.value=v}},o);
  const dlgAct=async(p,a)=>{await p.click(`#dlg [data-act="${a}"]`);await p.waitForTimeout(500)};
  const openSet=async p=>{if(!await p.evaluate(()=>setOpen))await p.click('#setBtn');await p.waitForTimeout(700)};
  const setText=p=>p.evaluate(()=>document.querySelector('#setOv .set-inner').innerText);
  const closeSet=async p=>{if(await p.evaluate(()=>setOpen)){await p.evaluate(()=>closeSettings(true));await p.waitForTimeout(300)}};
  /* 用畫面的編輯流程改一張卡片：開始編輯 → fn(ev) 改內容 → 按儲存（data-edsave 同一條路） */
  const editCard=(p,id,fn)=>p.evaluate(async([id,fn])=>{await startEdit('e:'+id);const ev=state.events.find(e=>e.id===id);(0,eval)(fn)(ev);evTouch(ev);syncLink(ev);dirty=true;render();if(fldCommitOpen())await saveFlow()},[id,fn.toString()]);
  const C=id=>`cards/${DEPT}__${id}`;
  /* 卡片每一行的文字（03：Firestore 的 blocks 是 {id,text,check,time} 四個陣列；02D 遷移的舊卡片是每行一個物件） */
  const txt=c=>Array.isArray(c.blocks)?c.blocks.map(b=>b.text):c.blocks.text;

  const ed=await open();const edUid=await signIn(ed,'ed');
  await setRole(edUid,{[DEPT]:'editor'});
  ok(await until(async()=>{const u=await ui(ed);return !u.locked&&u.authed}),'編輯者：可以編輯');
  await newCard(ed,'背景甲','甲一');await newCard(ed,'背景乙','乙一');await newCard(ed,'背景丙','丙一');
  const [A,B,Cc]=await ed.evaluate(()=>['背景甲','背景乙','背景丙'].map(n=>state.events.find(e=>e.name===n).id));
  /* 儲存後的重新讀取放慢 0.9 秒：有時間在「寫到一半」動手 */
  await ed.evaluate(()=>{const o=storeFsLoad;storeFsLoad=async f=>{if(f)await new Promise(r=>setTimeout(r,900));return o(f)};
    window.busyOnNow=()=>{const el=document.getElementById('busy');return !!(el&&el.classList.contains('on'))}});
  const a0=await read(C(A)),b0=await read(C(B));

  /* ---------- 1、2 ---------- */
  const r1=await ed.evaluate(async([A,B])=>{
    const evA=state.events.find(e=>e.id===A),evB=state.events.find(e=>e.id===B);
    const p1=settingSave(()=>{evA.doneAt=today();evTouch(evA);syncLink(evA)},'已結案');
    await new Promise(r=>setTimeout(r,60));
    const busy1=busyOnNow(),flying=!!fsIdle();
    const p2=settingSave(()=>{evB.name='背景乙改';evTouch(evB)},'已改名');
    const p3=settingSave(()=>{state.weeks.push({id:uid('w'),date:today(),text:'背景週報'})},'已新增');
    const busy2=busyOnNow();
    const ok=await Promise.all([p1,p2,p3]);
    return {ok,busy1,busy2,flying,same:state.events.find(e=>e.id===A)===evA&&state.events.find(e=>e.id===B)===evB,nameB:evB.name,doneA:!!evA.doneAt,idle:!fsIdle()}},[A,B]);
  await settled(ed);
  const a1=await read(C(A)),b1=await read(C(B));
  ok(r1.flying&&!r1.busy1&&!r1.busy2,`一般修改：寫入在背景跑、不蓋「處理中」（${JSON.stringify(r1)}）`);
  ok(r1.ok.every(x=>x===true)&&a1.state==='done'&&b1.title==='背景乙改',`寫到一半再改的也寫進去（甲 ${a1.state}、乙「${b1.title}」）`);
  ok(a1.version===a0.version+1&&b1.version===b0.version+1,`每張只寫一次（甲 ${a0.version}→${a1.version}、乙 ${b0.version}→${b1.version}）`);
  ok(await ed.evaluate(()=>state.weeks.some(w=>w.text==='背景週報')),'寫到一半新增的週報還在畫面上');
  {let n=0;await admin(async d=>{n=(await d.collection('weeks').where('deptId','==',DEPT).get()).docs.filter(s=>s.data().text==='背景週報').length});ok(n===1,`週報寫進新資料庫一份（${n}）`);}
  ok(r1.same&&r1.nameB==='背景乙改'&&r1.doneA,'寫完後手上的物件還是畫面資料裡的同一個');

  /* ---------- 3 ---------- */
  const r3=await ed.evaluate(async([B,Cc])=>{
    const evB=state.events.find(e=>e.id===B);
    const p=settingSave(()=>{evB.report=!evB.report;evTouch(evB)},'已標記');
    await new Promise(r=>setTimeout(r,60));
    const started=await startEdit('e:'+Cc);
    const ok=await p;
    const still=editing&&cardEdit==='e:'+Cc;
    dirty=true;cancelEdit();await new Promise(r=>setTimeout(r,500));
    return {started,ok,still,removes:fsRemoves()}},[B,Cc]);
  await settled(ed);
  const b3=await read(C(B)),c3=await read(C(Cc));
  ok(r3.started&&r3.ok&&r3.still,`寫到一半可以開始編輯，寫完後還在編輯（${JSON.stringify(r3)}）`);
  const r3b=await ed.evaluate(()=>persist('再存一次'));await settled(ed);
  {const b4=await read(C(B)),c4=await read(C(Cc)),a4=await read(C(A));
    ok(r3b===true&&b4.version===b3.version&&c4.version===c3.version&&a4.version===a1.version,`取消編輯後再存一次：沒有多寫任何一張（乙 ${b3.version}→${b4.version}、丙 ${c3.version}→${c4.version}）`);}

  /* ---------- 6 ---------- */
  const r6=await ed.evaluate(async B=>{
    const evB=state.events.find(e=>e.id===B);
    settingSave(()=>{evB.name='背景乙再改';evTouch(evB)},'已改名');
    await new Promise(r=>setTimeout(r,60));
    window.__left=0;PageFx.leave(()=>{window.__left++});
    await new Promise(r=>setTimeout(r,300));
    const early=window.__left,busy=busyOnNow();
    await fsIdle();await new Promise(r=>setTimeout(r,1500));
    return {early,busy,late:window.__left}},B);
  ok(r6.early===0&&r6.busy&&r6.late===1,`寫到一半離開：蓋「儲存中…」等寫完才走（${JSON.stringify(r6)}）`);
  await ed.evaluate(()=>{PageFx.reset(document.body)});await settled(ed);
  ok((await read(C(B))).title==='背景乙再改','離開前的修改有寫進去');

  /* ---------- 4 ---------- */
  const r4=await ed.evaluate(async Cc=>{
    const ev=state.events.find(e=>e.id===Cc);
    const p=settingSave(()=>{unlinkEv(ev);state.events=state.events.filter(x=>x!==ev)},'已刪除');
    await new Promise(r=>setTimeout(r,60));
    const busy=busyOnNow();return {busy,ok:await p}},Cc);
  await settled(ed);
  ok(r4.busy&&r4.ok&&await read(C(Cc))===null,`刪除卡片：蓋「處理中」等寫完、卡片已刪（${JSON.stringify(r4)}）`);

  /* ---------- 7 ---------- */
  await newCard(ed,'背景丁','丁一');const D=await ed.evaluate(()=>state.events.find(e=>e.name==='背景丁').id);
  await ed.evaluate(()=>{const o=storeFsLoad;storeFsLoad=async f=>{if(f)await new Promise(r=>setTimeout(r,900));return o(f)}});   /* newCard 之後 storeFsLoad 沒變，這裡只是再加慢一點也無妨 */
  const d0=await read(C(D));
  await admin(async d=>{const ref=d.doc(C(D));const s=(await ref.get()).data();await ref.update({version:s.version+1,title:'別人改丁'});
    await d.doc(`${C(D)}/versions/${s.version+1}`).set({cardId:`${DEPT}__${D}`,deptId:DEPT,version:s.version+1,title:'別人改丁',blocks:s.blocks,times:[],state:s.state,by:'x',at:TS.now(),imported:false})});
  const r7=await ed.evaluate(async([A,D])=>{
    const evA=state.events.find(e=>e.id===A),evD=state.events.find(e=>e.id===D);
    const p1=settingSave(()=>{evA.report=!evA.report;evTouch(evA)},'已標記');
    await new Promise(r=>setTimeout(r,60));
    const p2=settingSave(()=>{evD.name='我改丁';evTouch(evD)},'已改名');
    return {ok:await Promise.all([p1,p2])}},[A,D]);
  {const d7=await read(C(D));
    ok(r7.ok[0]===true&&r7.ok[1]===false&&d7.title==='別人改丁'&&d7.version===d0.version+1,`別人也改了同一張的名稱：第二輪被擋下、沒有蓋掉（${JSON.stringify(r7)}、「${d7.title}」v${d7.version}）`);}
  ok(await dlg(ed)==='儲存失敗','別人改過的卡片：跳出「儲存失敗」');
  await dlgAct(ed,'delete');await settled(ed);
  ok(await until(()=>ed.evaluate(D=>state.events.find(e=>e.id===D).name==='別人改丁',D)),'重新載入後看到別人改的');

  /* ---------- 8 ---------- */
  const r8=await ed.evaluate(async A=>{
    const evA=state.events.find(e=>e.id===A),o=fsCarry;fsCarry=()=>{throw new Error('測試用')};
    const p1=settingSave(()=>{evA.report=!evA.report;evTouch(evA)},'已標記');
    await new Promise(r=>setTimeout(r,30));
    const p2=settingSave(()=>{evA.report=!evA.report;evTouch(evA)},'已標記');
    const okv=await Promise.all([p1,p2]);fsCarry=o;
    window.__left=0;PageFx.leave(()=>{window.__left++});await new Promise(r=>setTimeout(r,1500));
    return {okv,idle:!fsIdle(),left:window.__left}},A);
  ok(r8.idle&&r8.left===1,`儲存程式出錯：排隊狀態清掉、離開頁面不會卡住（${JSON.stringify(r8)}）`);
  await ed.evaluate(async()=>{PageFx.reset(document.body);storeFsUse(await storeFsLoad(true));render()});await settled(ed);

  /* ---------- 5 ---------- */
  await admin(async d=>{const ref=d.doc(C(B));const s=(await ref.get()).data();await ref.update({version:s.version+1,title:'別人改的'});
    await d.doc(`${C(B)}/versions/${s.version+1}`).set({cardId:`${DEPT}__${B}`,deptId:DEPT,version:s.version+1,title:'別人改的',blocks:s.blocks,times:[],state:s.state,by:'x',at:TS.now(),imported:false})});
  const r5=await ed.evaluate(async B=>{
    const evB=state.events.find(e=>e.id===B);
    const p1=settingSave(()=>{evB.name='我也改';evTouch(evB)},'已改名');
    await new Promise(r=>setTimeout(r,30));
    const p2=settingSave(()=>{state.weeks.push({id:uid('w'),date:today(),text:'排隊的週報'})},'已新增');
    return {ok:await Promise.all([p1,p2]),name:evB.name}},B);
  ok(r5.ok[0]===false&&r5.ok[1]===true&&r5.name==='我也改',`衝突：撞到的那一張沒有儲存、修改留在畫面上；排在後面、不相干的照存（${JSON.stringify(r5)}）`);
  ok(await dlg(ed)==='儲存失敗','衝突：跳出「儲存失敗」');
  ok((await read(C(B))).title==='別人改的','衝突：沒有蓋掉別人的');
  {let n=0;await admin(async d=>{n=(await d.collection('weeks').where('deptId','==',DEPT).get()).docs.filter(s=>s.data().text==='排隊的週報').length});ok(n===1,`排隊的週報寫進去了（${n} 份）`);}
  await dlgAct(ed,'delete');await settled(ed);
  ok(await until(()=>ed.evaluate(B=>state.events.find(e=>e.id===B).name==='別人改的'&&state.weeks.some(w=>w.text==='排隊的週報'),B)),'按「重新載入」：畫面換成最新的內容，存好的週報還在');

  const errs=pages.flatMap(p=>p.errs).filter(x=>!x.includes("測試用"));ok(!errs.length,`沒有頁面錯誤 ${errs.join(' | ')}`);
  for(const p of pages)await p.ctx.close().catch(()=>{});
  await b.close();await t.cleanup();srv.close();
  console.log(fails?`失敗 ${fails} 項（通過 ${passes}）`:`全部通過（${passes} 項）`);process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
