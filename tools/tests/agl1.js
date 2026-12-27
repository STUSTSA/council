/* 會議資料多人同時編輯（2026-12-16）：Auth＋Firestore 模擬器、正式規則；秘書處切成 firestore，資料用遷移程式匯入。
   兩個秘書處編輯者同時開同一天的會議資料：A 存了 B 不用重新整理就看到；同時改不同部門、同部門不同欄位都留著；狀態列寫誰也在編輯、關掉就消失；
   別部門的編輯者不能寫；跳脫。執行（會自己開模擬器與網站）：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/agl1.js" */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const http=require('http');
const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..');const breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth）：cd backend && npm run test:web');process.exit(1)}
const PORT=8321,BASE=`http://127.0.0.1:${PORT}`,PROJECT='demo-stustsa-board';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Date':new Date().toUTCString()});if(q.method==='HEAD')return r.end();fs.createReadStream(p).pipe(r)});
let fails=0,passes=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(c)passes++;else fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=10000)=>{const t0=Date.now();for(;;){const v=await fn();if(v)return v;if(Date.now()-t0>ms)return v;await sleep(200)}};
const ALL=['rights','president','secretariat','marketing','finance','events','affairs','pr','works'];
(async()=>{
  await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
  const {initializeTestEnvironment}=breq('@firebase/rules-unit-testing');const firebase=breq('firebase/compat/app');breq('firebase/compat/firestore');
  const [h,pt]=EMU.split(':');
  const t=await initializeTestEnvironment({projectId:PROJECT,firestore:{host:h,port:+pt,rules:fs.readFileSync(path.join(ROOT,'backend/firestore.rules'),'utf8')}});
  await t.clearFirestore();
  await fetch(`http://${AEMU}/emulator/v1/projects/${PROJECT}/accounts`,{method:'DELETE'});
  const TS=firebase.firestore.Timestamp;
  const admin=fn=>t.withSecurityRulesDisabled(async c=>fn(c.firestore()));
  const tok=uid=>({sub:uid,user_id:uid,email:uid+'@example.test',email_verified:true,firebase:{sign_in_provider:'google.com',identities:{}}});
  await admin(d=>d.doc('roles/su').set({super:true,depts:{},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedBy:'su',updatedAt:TS.now()}));
  const mig=await import(path.join(ROOT,'backend/migrate/run.js'));
  await mig.runImport(t.authenticatedContext('su',tok('su')).firestore(),firebase.firestore.FieldValue,TS,mig.loadSources(),{batch:'mtf-test',uid:'su'});
  const b=await chromium.launch();const cfgSrc=fs.readFileSync(path.join(ROOT,'dept/config.js'),'utf8').replace(/(\{ id: "[a-z]+",[^\n]*?), source: "[a-z]+"/g,'$1');
  const pages=[];
  const open=async(dept,sub)=>{
    const ctx=await b.newContext({viewport:{width:1100,height:900},serviceWorkers:'block',timezoneId:'Asia/Taipei'});
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await ctx.route('https://www.gstatic.com/firebasejs/**',r=>{const f=path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop());r.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')})});
    const puts=[];await ctx.route('https://api.github.com/**',r=>{if(r.request().method()!=='GET')puts.push(r.request().url());r.fulfill({status:404,body:'{}'})});
    await ctx.route(`${BASE}/dept/config.js*`,r=>{let s=cfgSrc;for(const x of ALL)s=s.replace(new RegExp(`(\\{ id: "${x}",[^\\n]*?)( \\},?\\n)`),`$1, source: "firestore"$2`);
      s=s.replace(/firebase: \{[^}]*\}/,`firebase: { apiKey: "demo-key", authDomain: "", projectId: "${PROJECT}", appId: "", emulator: { host: "${h}", port: ${pt}, auth: "http://${AEMU}" } }`);
      r.fulfill({contentType:'text/javascript',body:s})});
    const p=await ctx.newPage();p.ctx=ctx;p.errs=[];p.toasts=[];p.puts=puts;p.cons=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p.cons.push(m.text())});
    await p.exposeFunction('__toast',m=>p.toasts.push(m));
    await p.addInitScript(()=>{new MutationObserver(()=>{const t=document.querySelector('#toast,.toast');if(t&&t.textContent)window.__toast(t.textContent)}).observe(document,{subtree:true,childList:true,characterData:true})});
    await p.goto(`${BASE}/index.html?d=${dept}`);
    await p.waitForFunction(()=>typeof state!=='undefined'&&document.querySelector('#events'),null,{timeout:15000});
    if(sub){await p.evaluate(async sub=>{const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');
      await m.signInWithCredential(m.getAuth(),m.GoogleAuthProvider.credential(JSON.stringify({sub,email:`${sub}@example.test`,email_verified:true,name:`${sub} 同學`})))},sub);
      await p.waitForFunction(()=>acct.user&&acct.roles!==undefined&&storeFsBase,null,{timeout:15000});}
    await p.waitForTimeout(1200);
    pages.push(p);return p};
  const setRole=(uid,depts,sup=false)=>admin(d=>d.doc(`roles/${uid}`).set({super:sup,depts,rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'}));
  const uidOf=p=>p.evaluate(()=>acct.user.uid);
  const read=async q=>{let v;await admin(async d=>{v=(await d.doc(q).get()).data()});return v};
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(new Date());
  const pa=await open('secretariat','seca');await setRole(await uidOf(pa),{secretariat:'editor'});
  const pb=await open('secretariat','secb');await setRole(await uidOf(pb),{secretariat:'editor'});
  const po=await open('secretariat','other');await setRole(await uidOf(po),{rights:'editor'});
  for(const p of [pa,pb,po])await until(()=>p.evaluate(()=>fsRole()!==undefined&&acct.roles!==undefined));
  const go=async p=>{await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(400);await p.evaluate(()=>mtLoadAll(true));await until(()=>p.evaluate(()=>!MT.loading&&MT.depts.size>3),15000);
    await p.evaluate(()=>{openAgenda('agenda')});await until(()=>p.evaluate(()=>!$('#agOv').hidden&&AG.wDate));await p.waitForTimeout(800)};
  const typ=async(p,dept,txt)=>{await p.evaluate(d=>agSelect(d,false),dept);await p.waitForSelector('#agTx');await p.fill('#agTx',txt);await p.evaluate(()=>document.activeElement.blur())};
  const txt=(p,dept)=>p.evaluate(d=>{const i=AG.doc.items.find(x=>x.dept===d);return i?i.text:null},dept);
  const ag=async()=>{const d=await read(`meetingMinutes/${today}`);return d&&d.agenda};
  const its=(a,dept)=>{const i=a&&a.items.find(x=>x.dept===dept);return i?i.text:null};
  const XSS='<img src=x onerror="window.__xss=1">';

  await go(pa);await go(pb);
  const ord=()=>Promise.all([pa,pb].map(p=>p.evaluate(()=>AG.doc.items.map(i=>i.dept).join())));const ord0=(await ord())[0];
  ok(await pa.evaluate(()=>AG.wDate)===today&&await pb.evaluate(()=>AG.wDate)===today,'兩個秘書處編輯者打開同一天的會議資料：都在監聽那一天');
  /* 1. A 存成議程，B 不用重新整理就看到 */
  await typ(pa,'rights','A 寫的權益部');await pa.click('#agGo');
  await until(async()=>its(await ag(),'rights')==='A 寫的權益部');
  ok(its(await ag(),'rights')==='A 寫的權益部','A 按「儲存」：寫進 meetingMinutes/今天 的 agenda');
  ok(await until(async()=>await txt(pb,'rights')==='A 寫的權益部'&&await pb.evaluate(()=>agSaved())),'B 畫面上的權益部那段自動變成 A 寫的（不用重新整理），而且變成「已存」');
  ok(await until(()=>pb.evaluate(()=>/A 寫的權益部/.test($('#agDoc').textContent))),'B 的紙上也重畫出 A 的內容');
  /* 2. 兩人同時改不同部門：都留著 */
  await Promise.all([typ(pa,'finance','A 寫的財務部'+XSS),typ(pb,'marketing','B 寫的行銷部')]);
  await until(async()=>{const a=await ag();return its(a,'finance')&&its(a,'marketing')},12000);
  let a=await ag();
  ok(its(a,'rights')==='A 寫的權益部'&&its(a,'finance')==='A 寫的財務部'+XSS&&its(a,'marketing')==='B 寫的行銷部','同時改不同部門：伺服器上三段都在（沒有互相蓋掉）');
  ok(await until(async()=>await txt(pa,'marketing')==='B 寫的行銷部'&&await txt(pb,'finance')==='A 寫的財務部'+XSS),'兩台畫面都收到對方改的那一段');
  {const o=await ord();ok(o[0]===ord0&&o[1]===ord0&&a.items.map(i=>i.dept).join()===ord0,'報告順序：兩台跟伺服器一致、沒有跳動')}
  /* 3. 同一時間改不同欄位：A 改財務部文字、B 改封面地點（就地編輯寫進 AG.doc.place，跟畫面上的標籤小框同一條路） */
  await Promise.all([typ(pa,'finance','A 改過的財務部'),pb.evaluate(()=>{AG.doc.place='第一會議室';agChanged();renderAgenda()})]);
  await until(async()=>{const x=await ag();return x.place==='第一會議室'&&its(x,'finance')==='A 改過的財務部'},12000);
  a=await ag();
  ok(its(a,'finance')==='A 改過的財務部'&&a.place==='第一會議室'&&its(a,'marketing')==='B 寫的行銷部','同時改不同欄位（部門文字＋封面地點）：兩個都留著');
  ok(await until(()=>pa.evaluate(()=>AG.doc.place==='第一會議室')),'A 畫面上的地點也跟著變');
  /* 3b. 游標停在同一個部門的框裡、還沒打字（2026-12-27）：對方改了，框裡的字跟著換、游標留在原位；接著打字接在新的後面。清空時不會自己填回來 */
  await pb.evaluate(()=>agSelect('works',false));await typ(pa,'works','第一行');await until(async()=>await txt(pb,'works')==='第一行');await pb.click('#agTx');await pb.keyboard.press('Control+End');
  await pa.fill('#agTx','前面加的。第一行');const bx=()=>pb.evaluate(()=>{const t=$('#agTx');return [t.value,t.selectionStart,document.activeElement===t].join('｜')});
  ok(await until(async()=>await bx()==='前面加的。第一行｜8｜true'),'B 的游標在框裡時 A 改了同一段：框裡跟著換，游標還在最後（'+await bx()+'）');
  await pb.keyboard.type('，B 補的');ok(await until(async()=>its(await ag(),'works')==='前面加的。第一行，B 補的')&&await until(async()=>await txt(pa,'works')==='前面加的。第一行，B 補的'),'B 接著打字：接在 A 改過的後面，沒有蓋掉');
  await pb.fill('#agTx','');await sleep(1800);ok(await bx()==='｜0｜true','B 清空再停一下：框裡還是空的，不會自己填回來');await pb.keyboard.type('重寫');await until(async()=>its(await ag(),'works')==='重寫');ok(its(await ag(),'works')==='重寫','……接著打的就是全部');
  await pb.fill('#agTx','');await until(async()=>its(await ag(),'works')==='');await pa.click('#agTx');await pa.keyboard.press('Control+A');await pa.keyboard.type('A 接著寫');ok(await until(async()=>/^A 接著寫｜/.test(await bx())),'B 清空、游標還在框裡，A 接著寫了這一段：B 的框裡看得到（'+await bx()+'）');
  /* 3c. 按「刷新」換成最新週報（2026-12-27）：手打過、存過的那一段換掉以後，存完不會又變回手打的；對方也看到新的 */
  for(const p of [pa,pb])await p.evaluate(()=>document.activeElement.blur());
  await typ(pa,'pr','手打的公關部');await until(async()=>its(await ag(),'pr')==='手打的公關部'&&await txt(pb,'pr')==='手打的公關部');
  await admin(d=>d.doc('weeks/pr__agl').set({deptId:'pr',date:today,text:'最新週報的內容',auto:false,createdAt:TS.now(),updatedAt:TS.now(),updatedBy:'su'}));
  await admin(d=>d.doc('weeks/events__agl').set({deptId:'events',date:today,text:'活動部後來才交的',auto:false,createdAt:TS.now(),updatedAt:TS.now(),updatedBy:'su'}));
  await pa.click('#agPull');await pa.waitForFunction(()=>$('#dlg').open&&/換成最新週報/.test($('#dlg').textContent),null,{timeout:15000});await pa.click('#dlg [data-act="ok"]');
  ok(await until(async()=>its(await ag(),'pr')==='最新週報的內容')&&await until(async()=>await txt(pb,'pr')==='最新週報的內容')&&(await sleep(1500),await txt(pa,'pr')==='最新週報的內容'),'刷新換成最新週報：存進去的是新的，兩台都看到（'+its(await ag(),'pr')+'）');
  ok(its(await ag(),'works')==='A 接著寫','……沒有新週報的部門，手打的留著');
  ok(its(await ag(),'events')==='活動部後來才交的','存過以後部門才交的週報：下一次存就寫進去（會議過了那天才看得到）（'+its(await ag(),'events')+'）');
  await pb.evaluate(()=>{MT.at=0});await admin(d=>d.doc('weeks/events__agl').update({text:'活動部又更新的',updatedAt:TS.now()}));await pa.click('#agPull');
  ok(await until(async()=>its(await ag(),'events')==='活動部又更新的'),'部門又更新：刷新後存進去的是最新那份');
  await until(async()=>await txt(pb,'marketing')!==null&&(await pb.evaluate(()=>AG.base.items.find(i=>i.dept==='events').text))==='活動部又更新的');await typ(pb,'marketing','B 開著很久才改');await until(async()=>its(await ag(),'marketing')==='B 開著很久才改');
  ok(its(await ag(),'marketing')==='B 開著很久才改'&&its(await ag(),'events')==='活動部又更新的','開著很久、手上是舊週報的那一台再存：不會把新的換回舊的（'+its(await ag(),'events')+'）');
  /* 3d. 會長室要不要報告（2026-12-27）：還沒存過的，自動帶入的週報不算；以前存過、沒有記開關的照舊 */
  ok(await pa.evaluate(()=>{const it=[{dept:'president',text:'週報',auto:true}],d=today();return [agPresOn({date:d,items:it}),agPin({date:d,items:it},true).pres,agPresOn({id:'x',date:d,items:it}),agPresOn({date:d,items:[{dept:'president',text:'自己打的'}]})].join()})==='false,false,true,true','會長室：自動帶入的不會自己打開；以前存過的、自己打的照樣在');
  /* 3e. 改日期改到「別人剛寫好、這台還不知道」的那一天（2026-12-27）：換到那一場，不會拿今天的字蓋掉；斷線時先帶過去，連上了再換成那一份 */
  {const day=n=>pa.evaluate(n=>addDays(today(),n),n),put=(d,tx)=>admin(x=>x.doc('meetingMinutes/'+d).set({date:d,deptId:'secretariat',agenda:{id:'ag'+d,date:d,title:'行政會議',by:'同事',at:today+' 00:01',place:'同事的地點',items:[{dept:'rights',deptName:'權益部',text:tx}]}})),
    of=async d=>{const v=await read('meetingMinutes/'+d);return v&&v.agenda?[v.agenda.place,its(v.agenda,'rights')].join('｜'):''},to=async d=>{await pa.click('#agDoc [data-ed="date"]');await pa.fill('#agDoc [data-ed="date"] input',d);await pa.keyboard.press('Enter')},
    scr=()=>pa.evaluate(()=>[AG.doc.date,AG.doc.place,(agItemOf('rights')||{}).text].join('｜')),press=re=>pa.evaluate(re=>[...document.querySelectorAll('#dlg button')].find(b=>new RegExp(re).test(b.textContent)).click(),re),asks=()=>pa.evaluate(()=>$('#dlg').open?$('#dlg').innerText.replace(/\s+/g,' '):'');
    const [d1,d2,d3]=await Promise.all([day(10),day(11),day(12)]);const TX='同事寫的權益部';
    await put(d1,TX);await to(d1);ok(await until(async()=>await scr()===d1+'｜同事的地點｜'+TX),'改日期：換到同事剛寫好的那一場（'+await scr()+'）');await sleep(2500);ok(await of(d1)==='同事的地點｜'+TX,'……同事寫的沒有被蓋掉（'+await of(d1)+'）');
    await pa.evaluate(()=>{agTake(today());renderAgenda()});await sleep(600);await put(d2,TX);await pa.ctx.setOffline(true);await to(d2);await until(()=>pa.evaluate(d=>AG.doc.date===d,d2),9000);await typ(pa,'marketing','帶過去以後才打的');await pa.ctx.setOffline(false);
    ok(await until(async()=>await of(d2)==='同事的地點｜'+TX&&its((await read('meetingMinutes/'+d2)).agenda,'marketing')==='帶過去以後才打的'&&await scr()===d2+'｜同事的地點｜'+TX,40000),'斷線時改日期：連上後是同事那一份，加上帶過去以後才打的（'+await of(d2)+'／'+await scr()+'）');
    const d0=await day(13);await pa.evaluate(d=>{agTake(d);renderAgenda()},d0);await sleep(900);await typ(pa,'rights','還沒存過的草稿');await put(d3,TX);await pa.ctx.setOffline(true);await to(d3);await until(()=>pa.evaluate(d=>AG.doc.date===d,d3),9000);await pa.ctx.setOffline(false);
    ok(await until(async()=>/已經有會議資料了/.test(await asks()),40000),'草稿打過字、斷線時改日期：連上後先問（'+await asks()+'）');await press('取消');
    ok(await until(async()=>await scr()===d0+'｜｜還沒存過的草稿')&&await of(d3)==='同事的地點｜'+TX,'……按「取消」：回到原本的日期、字還在，同事的也還在（'+await scr()+'）');
    await pa.click('#agTx');await pa.evaluate(d=>{AG.mod=false;AG.draft=null;agTake(d);renderAgenda()},d3);ok(await until(()=>pa.evaluate(t=>document.querySelector('#agTx').value===t,TX),4000),'游標在編輯框裡時換到別天：框裡一定是那一天的字');
    await pa.evaluate(()=>{AG.mod=false;AG.draft=null;agTake(today());renderAgenda()});await until(()=>pa.evaluate(()=>/也在編輯/.test($('#agSt').textContent)))}
  /* 4. 誰也在編輯 */
  ok(await until(()=>pa.evaluate(()=>/secb 同學（[^）]+）\s*也在編輯/.test($('#agSt').textContent))),'A 的狀態列寫「secb 同學（部門）也在編輯」');
  ok(await until(()=>pb.evaluate(()=>/seca 同學.*也在編輯/.test($('#agSt').textContent))),'B 的狀態列寫 A 也在編輯');
  await pb.evaluate(()=>closeAgenda(true));
  ok(await until(()=>pa.evaluate(()=>!/secb 同學（[^）]+）\s*也在編輯/.test($('#agSt').textContent))),'B 關掉會議資料：A 的狀態列不再寫 B');
  const lv=(await read(`meetingMinutes/${today}`)).live||{};
  ok(!lv[await uidOf(pb)]&&!!lv[await uidOf(pa)],'live 欄位：B 那格拿掉、A 那格還在');
  /* 5. 別部門的編輯者：讀不到、不能寫 live */
  const den=await po.evaluate(async t=>{const W=await storeWriteGet();try{await W.setAgendaLive(CFG.firebase,t,{n:'x',sec:''});return 'ok'}catch(e){return e.code}},today);
  ok(den==='permission-denied','別部門的編輯者寫「誰在編輯」：被規則拒絕');
  ok((await pa.evaluate(()=>window.__xss))===undefined&&(await pb.evaluate(()=>window.__xss))===undefined,'畫面插入的文字有跳脫（沒有執行注入的 HTML）');
  for(const p of pages)ok(!p.errs.length,'沒有頁面錯誤 '+p.errs.join(' | '));
  console.log(`\n通過 ${passes}，失敗 ${fails}`);await b.close();srv.close();await t.cleanup();process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
