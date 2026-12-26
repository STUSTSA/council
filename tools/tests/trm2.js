/* trm2：學期資料（2026-12-25，DievE：「到下學期開學前的資料會自動歸納成上學期的檢視區域，歸納成檢視區域前可選取需保留的部份」）。
   store-firestore.js 的 loadDept／loadTerm、termdata.js、store-write.js 的 setKeep／setTermDays。Auth＋Firestore 模擬器、正式規則；畫面上的「今天」固定，跟哪一天跑無關。
   1. 開學前（2027-02-10）：部長在設定的「學期資料」勾一張卡片、一份週報、一件議題，寫進部門設定；重開還在；現行畫面不變；編輯者、沒登入的人沒有這一列；
      編輯者直接呼叫也寫不進去（規則）；之後存部門設定（文件清單）不會把勾的洗掉。
   2. 開學第一天（2027-02-22）：多留前一週。開學後（2027-03-10）：現行畫面只剩還沒完成的、這學期的、勾了保留的（連同時間標記），讀的份數變少；存一張舊的未完成卡片，時間標記不會不見。
   3. 學期資料：沒登入也看得到、只能看；搜尋；打開一項（登入才有時間）；部長「放回原本的畫面」「收回學期資料」；看板搜尋最後一列帶著字過去。
      每週報告翻到最舊那一週，下面的「看 115 上學期」（電腦右欄、手機拉上來的那一張）點得開；手機再按系統返回＝回到即時回報，沒有多出來的瀏覽紀錄。
   4. 備份、工作報告仍然有上學期的；秘書處翻到上學期的會議按「刷新」找得到那一輪的週報、會議名稱不變；有部門沒讀到，整份拿出去之前補讀也找得到。
   5. 總管理員改開學日：填錯擋下來；往後改＝全部回到現行畫面；部長寫不進去（規則）。資料一份都沒少。
   6. 提示：開學前 14 天內問部長、開學後告訴編輯者，每台裝置一次；活動專案頁不分學期。
   7. 兩台裝置同時各保留一項：兩項都在。
   8. 登入的人讀不到時間事件：缺索引＝退回全部讀、時間都在；其他原因＝整份失敗，不會放一份缺時間的進畫面（存檔會把時間弄丟）。
   9. 讀過的存在這台裝置時（正式網站的樣子，fs-cache.js）：活動部的部門頁、活動專案頁來回改同一張卡片，開學前、開學後兩頁都是最新的、存得進去；學期資料也跟著；沒改的不多讀。
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/trm2.js" */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const http=require('http');
const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..');const breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth），見檔頭');process.exit(1)}
const PORT=8331,BASE=`http://127.0.0.1:${PORT}`,PROJECT='demo-stustsa-board';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'});if(q.method==='HEAD')return r.end();fs.createReadStream(p).pipe(r)});
let fails=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(!c)fails++};
const eq=(got,want,m)=>{const c=JSON.stringify(got)===JSON.stringify(want);ok(c,m+(c?'':`：${JSON.stringify(got)}，應為 ${JSON.stringify(want)}`))};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=10000)=>{const t0=Date.now();for(;;){const v=await fn();if(v)return v;if(Date.now()-t0>ms)return v;await sleep(150)}};

(async()=>{
  await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
  const {initializeTestEnvironment}=breq('@firebase/rules-unit-testing');const firebase=breq('firebase/compat/app');breq('firebase/compat/firestore');
  const [h,pt]=EMU.split(':');
  const t=await initializeTestEnvironment({projectId:PROJECT,firestore:{host:h,port:+pt,rules:fs.readFileSync(path.join(ROOT,'backend/firestore.rules'),'utf8')}});
  await t.clearFirestore();
  await fetch(`http://${AEMU}/emulator/v1/projects/${PROJECT}/accounts`,{method:'DELETE'});
  const TS=firebase.firestore.Timestamp,at=s=>TS.fromMillis(Date.parse(s+':00+08:00'));
  const admin=fn=>t.withSecurityRulesDisabled(async c=>fn(c.firestore()));
  const read=async p=>{let v;await admin(async d=>{const s=await d.doc(p).get();v=s.exists?s.data():null});return v};
  const count=async(col,dept)=>{let n;await admin(async d=>{n=(await d.collection(col).where('deptId','==',dept).get()).size});return n};

  /* ---- 種子：權益部（上學期、交界那一週、下學期各有）＋秘書處、公關部、活動部各一點 ---- */
  const st={updatedAt:TS.now(),updatedBy:'su'},mk={createdAt:at('2026-09-07T09:00'),createdBy:'su'};
  const card=(d,dept,id,title,o={})=>{const blocks={id:['a','b'],text:[o.text||'內容第一行','第二行'],check:[true,null],time:[null,null]},timeIds=(o.times||[]).map(x=>`${dept}__${x[0]}`);
    const c={deptId:dept,title,blocks,timeIds,issueId:o.issue?`${dept}__${o.issue}`:null,staff:[],labels:[],links:o.links||[],report:false,state:o.done?'done':'open',doneAt:o.done?at(o.done):null,deletedAt:null,deletedBy:null,order:o.order||1000,round:1,touched:[],version:1,...mk,...st};
    return Promise.all([d.doc(`cards/${dept}__${id}`).set(c),
      d.doc(`cards/${dept}__${id}/versions/1`).set({cardId:`${dept}__${id}`,deptId:dept,version:1,title,blocks,times:[],state:c.state,by:'su',at:at('2026-09-08T09:00')}),
      ...(o.times||[]).map(([e,start,label])=>d.doc(`events/${dept}__${e}`).set({deptId:dept,cardId:`${dept}__${id}`,title,label,start:at(start),end:null,startRaw:'',endRaw:'',allDay:false,place:'會議室',scope:'dept',visibility:'members',done:false,order:0,...mk,...st}))])};
  const week=(d,dept,id,date,text)=>d.doc(`weeks/${dept}__${id}`).set({deptId:dept,date,text,auto:true,createdAt:mk.createdAt,...st});
  const issue=(d,id,title,o={})=>d.doc(`issues/${o.dept||'rights'}__${id}`).set({deptId:o.dept||'rights',title,tags:[],cur:0,start:o.start||'2026-09-10',end:o.end||'2026-10-20',doneAt:o.done||null,markers:o.done||o.ev?[{id:'m1',date:'2026-10-01',at:0,text:'處理紀錄',stage:'',...(o.ev?{evId:'rights__'+o.ev}:{})}]:[],note:o.note||'',links:[],order:1,rev:1,...st});
  const settings=(d,dept)=>d.doc(`deptSettings/${dept}`).set({title:dept,range:null,reportBase:null,follows:[],docs:[],rev:1,...st});
  await admin(d=>Promise.all([
    d.doc('roles/su').set({super:true,depts:{},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedBy:'su',updatedAt:TS.now()}),
    d.doc('org/config').set({yearLabel:'115學年',termStart:'2026-09-07',semester:'',...st}),
    ...['rights','secretariat','president','pr','events'].map(x=>settings(d,x)),
    issue(d,'i1','還在進行的議題',{end:'2027-05-01',ev:'d2'}),issue(d,'i2','結案的議題',{done:'2026-10-21',note:'議題說明'}),issue(d,'i3','掛著卡片的結案議題',{done:'2026-12-02'}),
    card(d,'rights','o1','還沒完成的舊卡片',{times:[['t1','2026-12-20T14:00','舊的時間']],issue:'i3',order:1}),
    card(d,'rights','o2','還沒完成的新卡片',{order:2}),
    card(d,'rights','d1','開學典禮攤位',{done:'2026-10-05T10:00',times:[['t2','2026-10-02T09:00','佈置攤位']],order:3}),
    card(d,'rights','d2','停車場公告',{done:'2026-12-18T10:00',text:'張貼在<b>一樓</b>公佈欄',issue:'i1',order:4}),
    week(d,'rights','w1','2026-10-05','權益部\n（一）完成事項\n1. 開學典禮攤位'),week(d,'rights','w2','2026-12-21','權益部\n（一）完成事項\n1. 停車場公告'),
    card(d,'pr','p1','公關上學期的卡片',{done:'2026-11-05T10:00'}),card(d,'pr','p2','公關還沒完成的',{}),
    issue(d,'x1','校慶專案',{dept:'events',end:'2027-05-30'}),card(d,'events','x2','校慶上學期完成的',{done:'2026-11-20T10:00',issue:'x1',order:1}),card(d,'events','x3','校慶還沒完成的',{issue:'x1',order:2}),
  ]));

  const b=await chromium.launch(),errs=[];
  const cfg=fs.readFileSync(path.join(ROOT,'dept/config.js'),'utf8').replace(/firebase: \{[^}]*\}/,`firebase: { apiKey: "demo-key", authDomain: "", projectId: "${PROJECT}", appId: "", emulator: { host: "${h}", port: ${pt}, auth: "http://${AEMU}", terms: true } }`);
  /* now＝畫面上的現在；o：url、w、h、touch、real（不當成自動化瀏覽器，提示才會跳）、cache（讀過的存在這台裝置）、bad（window.__bad(條件數) 可以讓時間事件那個查詢失敗） */
  const open=async(now,o={})=>{
    const ctx=await b.newContext({viewport:{width:o.w||1366,height:o.h||850},hasTouch:!!o.touch,isMobile:!!o.touch,serviceWorkers:'block',timezoneId:'Asia/Taipei'});
    await ctx.addInitScript(at=>{const R=Date,off=at-R.now();class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off)}static now(){return R.now()+off}}window.Date=D},Date.parse(now+':00+08:00'));
    if(o.real)await ctx.addInitScript(()=>{Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false});const g=Storage.prototype.getItem;Storage.prototype.getItem=function(k){return /^workboard:tour-|^stustsa-ob/.test(k)?'1':g.call(this,k)}});   /* 新手引導、導覽都當成看過 */
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await ctx.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop()),'utf8')}));
    await ctx.route('https://api.github.com/**',r=>r.fulfill({status:404,body:'{}'}));
    if(o.bad)await ctx.route(`${BASE}/core/js/store-firestore.js*`,r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(ROOT,'core/js/store-firestore.js'),'utf8').replace('q = (c, ...w) => many(','q = (c, ...w) => c === "events" && window.__bad && window.__bad(w.length) || many(')}));
    await ctx.route(`${BASE}/dept/config.js*`,r=>r.fulfill({contentType:'text/javascript',body:o.cache?cfg.replace('terms: true','terms: true, cache: true'):cfg}));
    const p=await ctx.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errs.push(e.message));p.ready=()=>p.waitForFunction(()=>typeof storeFsBase!=='undefined'&&storeFsBase&&document.querySelector('#events'));
    await p.goto(`${BASE}/index.html?${o.url||'d=rights'}`);await p.ready();return p};
  /* 登入並給角色；重新載入後等角色讀到 */
  const login=async(p,sub,role)=>{
    const uid=await p.evaluate(async sub=>{const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');
      const r=await m.signInWithCredential(m.getAuth(),m.GoogleAuthProvider.credential(JSON.stringify({sub,email:`${sub}@example.test`,email_verified:true,name:sub})));return r.user.uid},sub);
    if(role)await admin(d=>d.doc(`roles/${uid}`).set({super:!!role.super,depts:role.depts||{},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'}));
    await p.reload();await p.ready();await p.waitForFunction(r=>acct.ready&&acct.user&&(!r||acctSuper()||Object.keys(acctDepts()).length),!!role);return uid};
  const names=p=>p.evaluate(()=>({open:state.events.filter(e=>!e.doneAt).map(e=>e.id).sort().join(),done:state.events.filter(e=>e.doneAt).map(e=>e.id).sort().join(),weeks:state.weeks.map(w=>w.id).sort().join(),issues:state.issues.map(i=>i.id).sort().join()}));
  const terms=async p=>{await p.evaluate(()=>{termOpen()});await p.waitForSelector('.trm .trm-i, .trm .dr-none')};
  const row=(p,key)=>p.locator(`.trm-i[data-key="${key}"]`);
  const has=p=>p.evaluate(async()=>{await openSettings();const n=document.querySelectorAll('#setOv [data-set="terms"]').length;closeSettings();return n});
  const follows=async dept=>((await read(`deptSettings/${dept}`)).follows||[]).map(f=>`${f.dept}/${f.kind}/${f.ref}`).sort();

  /* ---- 1. 開學前 ---- */
  const PRE='2027-02-10T10:00',DAY1='2027-02-22T09:00',POST='2027-03-10T10:00';
  const [chief,ed0,anon0]=await Promise.all([open(PRE),open(PRE),open(PRE)]);
  await Promise.all([login(chief,'chief',{depts:{rights:'admin'}}),login(ed0,'editor',{depts:{rights:'editor'}})]);
  const all0=await names(anon0),docs0=await anon0.evaluate(()=>BoardFirestore.stats.docs);
  eq(all0,{open:'o1,o2',done:'d1,d2',weeks:'w1,w2',issues:'i1,i2,i3'},'開學前：全部都在現行畫面');
  eq([await has(chief),await has(ed0),await has(anon0)],[1,0,0],'開學前只有部長看得到「學期資料」（先挑要保留的）');
  await terms(chief);
  eq(await chief.locator('.trm-ck').count(),6,'列出這學期完成的卡片、週報、結案的議題，一項一格');
  for(const k of ['done|d1','week|w1','issue|i2'])await row(chief,k).locator('input').check();
  eq(await until(async()=>{const f=await follows('rights');return f.length===3&&f}),['rights/done/rights__d1','rights/issue/rights__i2','rights/week/rights__w1'],'勾的三項寫進部門設定');
  const s1=await read('deptSettings/rights'),log1=await read(`auditLogs/deptSettings_rights_${s1.rev}`);
  ok(log1&&log1.action==='update'&&log1.after.fields.join()==='follows','同一批有稽核紀錄');
  ok(/保留 3 項/.test(await chief.locator('.trm .acct-me').innerText()),'畫面寫「保留 3 項」');
  await chief.evaluate(()=>closeSettings());
  await chief.evaluate(async()=>{state.docs.push({id:'doc1',name:'測試文件',url:'https://example.test/'});await fsPersist('加文件');await (fsIdle()||0)});
  const s2=await until(async()=>{const s=await read('deptSettings/rights');return s.docs.length&&s});
  ok(s2&&s2.docs.length===1&&s2.follows.length===3&&s2.rev===s1.rev+1,'接著存部門設定：版本對得上，勾的還在');
  await chief.reload();await chief.ready();await chief.waitForFunction(()=>acct.ready&&acct.user&&fsAdmin());await terms(chief);
  eq(await chief.locator('.trm-ck input:checked').count(),3,'重新整理後還是勾著');
  eq(await names(chief),all0,'開學前現行畫面不變');
  const deny=(p,fn)=>p.evaluate(async src=>{const w=await storeWriteGet();try{await eval(src)(w);return 'ok'}catch(e){return e.code||String(e)}},fn);
  eq(await deny(ed0,`w=>w.setKeep(CFG.firebase,'rights',[{kind:'done',ref:'d2',on:true}])`),'permission-denied','編輯者直接呼叫：規則擋下來');
  eq(await deny(chief,`w=>w.setKeep(CFG.firebase,'pr',[{kind:'done',ref:'p1',on:true}])`),'permission-denied','別的部門的部長：規則擋下來');
  eq(await deny(chief,`w=>w.setTermDays(CFG.firebase,['2026-09-07','2027-01-04'])`),'permission-denied','部長改開學日：規則擋下來');

  /* ---- 2. 開學後（加上交界那一週與這學期的） ---- */
  await admin(d=>Promise.all([card(d,'rights','d3','開學前一週完成的',{done:'2027-02-16T10:00',order:5}),card(d,'rights','d4','這學期完成的',{done:'2027-03-03T10:00',order:6}),week(d,'rights','w3','2027-03-01','權益部\n這學期的週報'),
    d.doc('events/rights__cwinter').set({deptId:'rights',cardId:null,blockId:null,label:'寒假營隊',start:at('2027-01-04T00:00'),end:at('2027-03-12T00:00'),startRaw:'2027-01-04',endRaw:'2027-03-12',allDay:true,place:'',toIssue:false,scope:'dept',visibility:'internal',rev:1,...st})]));
  const [day1,anon,boss,ed,sec,sup]=await Promise.all([open(DAY1),open(POST),open(POST),open(POST),open(POST,{url:'d=secretariat'}),open(POST,{w:412,h:880,touch:true})]);
  eq((await names(day1)).done.replace(',d4',''),'d1,d3','開學第一天：前一週完成的還在');
  eq(await Promise.all([anon0,day1].map(p=>p.evaluate(()=>['2027-02-22','2027-02-15'].map(wkNo)))),[[1,24],[1,24]],'週次照那一週所在的學期算：開學前先看下學期第 1 週、開學後看前一週都對');
  const kept={open:'o1,o2',done:'d1,d4',weeks:'w1,w3',issues:'i1,i2,i3'};
  eq(await names(anon),kept,'開學後：沒完成的、這學期的、勾了保留的（掛著卡片的結案議題也留）');
  await Promise.all([login(boss,'chief'),login(ed,'editor'),login(sec,'secretary',{depts:{secretariat:'editor'}}),login(sup,'boss',{super:true})]);
  eq(await names(boss),kept,'部長看到的一樣');
  eq(await boss.evaluate(()=>state.events.map(e=>`${e.id}:${e.times.map(x=>x.id)}`).filter(x=>!x.endsWith(':')).sort()),['d1:t2','o1:t1'],'比這學期早的時間標記也補齊了');
  ok(await anon.evaluate(()=>BoardFirestore.stats.docs)<docs0+3,'讀的份數沒有因為過去的學期變多');
  await boss.evaluate(async()=>{const e=state.events.find(e=>e.id==='o1');e.name='還沒完成的舊卡片（改過）';await fsPersist('改名稱');await (fsIdle()||0)});
  const o1=await until(async()=>{const c=await read('cards/rights__o1');return /改過/.test(c.title)&&c});
  ok(o1&&o1.timeIds.join()==='rights__t1'&&!!await read('events/rights__t1'),'存舊的未完成卡片：時間標記還在');
  ok((await boss.evaluate(()=>nxItems().map(x=>x.title))).includes('寒假營隊')&&!!await read('events/rights__cwinter'),'「未來一週」：開學前就開始、還沒結束的部門時間照樣列，存檔也不會弄丟');
  await boss.evaluate(async()=>{state.issues.find(i=>i.id==='i1').title='還在進行的議題（改過）';await fsPersist('改議題');await (fsIdle()||0)});
  const i1=await until(async()=>{const c=await read('issues/rights__i1');return /改過/.test(c.title)&&c});
  ok(i1&&i1.markers[0].evId==='rights__d2','存議題：處理紀錄跟收起來的那張卡片的關聯還在');

  /* ---- 3. 學期資料 ---- */
  eq([await has(anon),await has(ed),await has(boss)],[1,1,1],'開學後每個人都看得到「學期資料」');
  await Promise.all([terms(anon),terms(boss),terms(ed)]);
  const list=p=>p.locator('.trm-i').evaluateAll(a=>a.map(x=>x.dataset.key).sort().join());
  eq(await list(anon),'done|d1,done|d2,done|d3,issue|i2,issue|i3,week|w1,week|w2','上學期的全部都在（保留的也列）');
  eq(await anon.locator('.trm-i .acct-chip.on').count(),3,'保留的標「保留中」');
  await row(anon,'done|d2').locator('.trm-b').click();
  ok(await row(anon,'done|d2').getByText('張貼在<b>一樓</b>公佈欄').isVisible(),'打開看得到內容（標籤字樣當文字）');
  eq(await anon.locator('.trm input:not([data-tdq]):not([disabled]),.trm textarea,.trm [data-tdback],.trm [contenteditable]').count(),0,'只能檢視：沒有可以改的東西');
  await row(boss,'done|d1').locator('.trm-b').click();
  ok(await until(()=>row(boss,'done|d1').getByText('佈置攤位').isVisible()),'登入的人打開才讀那一張的時間');
  await anon.fill('[data-tdq]','停車場');await sleep(200);
  eq([await list(anon),await anon.locator('.trm mark').count()>0],['done|d2,week|w2',true],'搜尋名稱與內容，符合的字反白');
  eq(await ed.locator('[data-tdback]').count(),0,'編輯者沒有「放回」');
  await row(boss,'done|d2').locator('.trm-b').click();await row(boss,'done|d2').locator('[data-tdback]').click();
  ok(await until(()=>boss.evaluate(()=>state.events.some(e=>e.id==='d2'))),'部長「放回原本的畫面」：現行畫面有了');
  await row(boss,'done|d2').locator('[data-tdback]').click();
  ok(await until(()=>boss.evaluate(()=>!state.events.some(e=>e.id==='d2'))),'「收回學期資料」：現行畫面沒了');
  eq((await follows('rights')).length,3,'保留清單回到三項');
  await ed.evaluate(()=>closeSettings());await sleep(500);await ed.fill('#dSearch input, .dsrow .dsearch input','停車場');await ed.locator('#boardRes [data-term-open]').click();await ed.waitForSelector('.trm .trm-i');
  eq([await ed.inputValue('[data-tdq]'),await list(ed)],['停車場','done|d2,week|w2'],'看板搜尋的最後一列：帶著字到學期資料');

  /* 每週報告翻到最舊那一週：下面的入口（電腦右欄；手機從報告進去，報告那一層換成學期資料這一層） */
  const way=async(p,q)=>{const prev=p.locator(q+' [data-wrstep="1"]'),n=await p.locator(q+' [data-term-open]').count();for(let i=0;i<9&&await prev.isEnabled();i++){await prev.click();await sleep(250)}
    const a=p.locator(q+' [data-term-open]'),got=[n,await a.count(),await a.innerText().catch(()=>'')];await a.click().catch(()=>{});await p.waitForSelector('.trm .trm-i').catch(()=>{});return got};
  const [desk,ph]=await Promise.all([open(POST),open(POST,{w:360,h:740,touch:true})]);
  eq(await way(desk,'#wkPane'),[0,1,'看 115 上學期'],'電腦：每週報告翻到最舊那一週才有「看 115 上學期」');
  eq(await list(desk),'done|d1,done|d2,done|d3,issue|i2,issue|i3,week|w1,week|w2','電腦：點了到學期資料');
  await ph.click('#wkBar');await ph.waitForSelector('#wkSheet .wr');await sleep(500);
  eq(await way(ph,'#wkSheet'),[0,1,'看 115 上學期'],'手機：拉上來的報告也有');await sleep(700);
  eq(await ph.evaluate(()=>[document.querySelectorAll('.trm .trm-i').length,$('#wkSheet').hidden]),[7,true],'手機：點了到學期資料，報告收起來');
  const at0=ph.url();await ph.goBack({timeout:4000}).catch(()=>{});await sleep(900);
  eq([ph.url()===at0,await ph.evaluate(()=>typeof Back==='undefined'?'離開了':[Back.depth(),setOpen,curSec,!!(history.state&&history.state.bl)])],[true,[0,false,'live',false]],'手機：按系統返回＝回到即時回報，沒有多出來的瀏覽紀錄');

  /* ---- 4. 備份、工作報告、會議資料 ---- */
  const bak=await boss.evaluate(async()=>{let d;window.saveJsonFile=async(n,x)=>{d=x};await exportBackup();return JSON.parse(d)});
  eq([bak.events.map(e=>e.id).sort().join(),bak.weeks.length,bak.issues.length,bak.termStart],['d1,d2,d3,d4,o1,o2',3,3,'2026-09-07'],'備份有全部的學期');
  await boss.evaluate(()=>closeSettings());await sleep(400);
  await boss.evaluate(()=>{reportDialog()});await boss.waitForSelector('#dlg input[name="from"]',{state:'attached'});await boss.evaluate(()=>{document.querySelector('#dlg input[name="from"]').value='2026-09-07'});await boss.click('#dlg [data-act="ok"]');
  ok(await until(()=>boss.evaluate(()=>/停車場公告/.test(document.querySelector('#rptOv')?.innerText||''))),'期間選到上學期的工作報告：有上學期完成的');
  eq(await names(boss),kept,'匯出之後現行畫面還是只有這學期');
  eq(await sec.evaluate(async()=>{const T=d=>agTitle({date:d,title:'行政會議'});AG.doc=agDraftOf('2026-12-22');await mtLoadAll();const a=agWeekOf('rights','2026-12-22');await mtLoadAll(true);const w=agWeekOf('rights','2026-12-22');AG.doc=agDraftOf('2027-03-09');await mtLoadAll(true);
    return [!!a,!!w&&/停車場公告/.test(w.text),T('2026-12-22'),T('2027-03-09'),MT.depts.get('pr').data.events.map(e=>e.id).join()]}),[false,true,'第十六次行政會議','第三次行政會議','p2'],'秘書處：上學期的會議按「刷新」找得到週報、名稱照那個學期算；平常各部門只讀這學期的');
  eq(await sec.evaluate(async()=>{const F=BoardFirestore,real=F.loadDept,all=[];AG.doc=agDraftOf('2026-12-22');
    F.loadDept=(c,id,...a)=>id==='rights'?Promise.reject(Object.assign(new Error('test'),{code:'unavailable'})):real(c,id,...a);await mtLoadAll(true);const miss=agMiss();
    F.loadDept=(c,id,force,x)=>{all.push(!!x);return real(c,id,force,x)};const left=await agReady(),w=agWeekOf('rights','2026-12-22');F.loadDept=real;AG.doc=agDraftOf('2027-03-09');await mtLoadAll(true);
    return [miss,left,!!w&&/停車場公告/.test(w.text),all.every(x=>x)]}),[['權益部'],[],true,true],'秘書處：有部門沒讀到，存 PDF、複製、存到雲端之前補讀，上學期的週報照樣找得到');

  /* ---- 5. 總管理員改開學日（手機寬度） ---- */
  await sup.evaluate(()=>{termDays()});await sup.waitForSelector('#dlg input[name="next"]',{state:'attached'});
  const day=(k,v)=>sup.evaluate(([k,v])=>{document.querySelector(`#dlg input[name="${k}"]`).value=v},[k,v]),okBtn=()=>sup.click('#dlg [data-act="ok"]');
  await day('now','2027-09-13');await okBtn();
  ok(await until(()=>sup.evaluate(()=>/115 下學期的開學日要在 2027 年 1 月到 7 月/.test(document.querySelector('.dlg-err').textContent))),'日期不在那個學期：擋下來');
  await day('now','2027-03-15');await okBtn();
  eq(await until(async()=>{const o=await read('org/config');return Array.isArray(o.termStart)&&[o.termStart,o.yearLabel,o.semester]}),[['2026-09-07','2027-03-15'],'115學年',''],'開學日往後改：寫進 org/config，其他設定不動');
  ok(await until(()=>sup.evaluate(()=>state.events.length===6&&Term.cut()==='')),'畫面立刻全部回來');
  const back=await open(POST);
  eq(await names(back),{open:'o1,o2',done:'d1,d2,d3,d4',weeks:'w1,w2,w3',issues:'i1,i2,i3'},'別人重新打開：全部回到現行畫面');
  eq(await has(back),0,'沒有過去的學期：「學期資料」不出現');
  eq(await Promise.all(['cards','weeks','issues','events'].map(c=>count(c,'rights'))),[6,3,3,3],'資料一份都沒少（含跨開學日的那筆部門時間）');

  /* ---- 6. 提示、活動專案頁 ---- */
  await admin(d=>d.doc('org/config').set({yearLabel:'115學年',termStart:'2026-09-07',semester:'',...st}));
  const dlg=p=>p.waitForSelector('#dlg[open]',{timeout:7000}).then(()=>p.locator('#dlg').innerText(),()=>''),note=async(now,sub)=>{const p=await open(now,{real:true});await login(p,sub);return p};
  const [n1,n2,n3,proj]=await Promise.all([note(PRE,'chief'),note(DAY1,'editor'),note('2027-01-20T10:00','chief'),open(POST,{url:'d=events&proj=x1'})]);
  const [x1,x2,x3]=await Promise.all([dlg(n1),dlg(n2),dlg(n3)]);
  ok(/先挑要保留的資料[\s\S]*02\/22 開學那天/.test(x1),'開學前 14 天內：問部長');ok(/115 上學期的資料收好了/.test(x2),'開學後：告訴編輯者收到哪裡');eq(x3,'','還早：不提示');
  await n1.click('#dlg [data-act="ok"]');await n1.waitForSelector('.trm-ck');ok(true,'「挑要保留的」直接到勾選的那一頁');
  await n2.click('#dlg [data-act="cancel"]');await n2.reload();await n2.ready();eq(await dlg(n2),'','看過就不再出現');
  eq(await proj.evaluate(()=>[storeFsBase.src.from,state.events.some(e=>e.id==='x2'),tdOn()]),['',true,false],'活動專案頁：不分學期，全部都在');

  /* ---- 7. 兩台裝置同時改 ---- */
  await Promise.all([[boss,'d2'],[sup,'d3']].map(([p,ref])=>p.evaluate(ref=>storeWriteGet().then(w=>w.setKeep(CFG.firebase,'rights',[{kind:'done',ref,on:true}])),ref)));
  const both=await follows('rights');ok(['d2','d3'].every(x=>both.includes('rights/done/rights__'+x)),'兩台裝置同時各保留一項：兩項都在');

  /* ---- 8. 時間事件讀不到 ---- */
  const bad=await open(POST,{bad:true});await login(bad,'chief');
  eq(await bad.evaluate(async()=>{const no=code=>Promise.reject(Object.assign(new Error('test'),{code}));
    window.__bad=n=>n&&no('failed-precondition');const r=await storeFsLoad(true);window.__bad=()=>no('unavailable');
    return [r.src.from,r.data.events.flatMap(e=>e.times.map(x=>x.id)).sort().join(),await storeFsLoad(true).then(()=>'讀到了',e=>e.code)]}),['','t1,t2','unavailable'],'時間事件讀不到：缺索引退回全部讀、其他原因整份失敗');

  /* ---- 9. 讀過的存在這台裝置：部門頁、活動專案頁、學期資料來回改 ---- */
  const trip=async(now,when)=>{
    const p=await open(now,{url:'d=events',cache:true});await login(p,'boss',{super:true});
    p.go=async url=>{await p.goto(`${BASE}/index.html?${url}`);await p.ready();await p.waitForFunction(()=>acct.ready&&acct.user&&fsWriter())};
    p.put=(id,v)=>p.evaluate(([id,v])=>{state.events.find(e=>e.id===id).name=v;return fsPersist('改名稱')},[id,v]);
    const got=[],want=[];let last=(await read('cards/events__x3')).title;
    for(const url of ['d=events&proj=x1','d=events','d=events&proj=x1','d=events']){
      const next=`${when}改的第 ${got.length+1} 次`;await p.go(url);
      got.push([await p.evaluate(()=>state.events.find(e=>e.id==='x3').name),await p.put('x3',next)]);want.push([last,true]);last=next;
    }
    eq(got,want,`${when}：部門頁、活動專案頁來回改同一張，每次看到的都是最新的、都存得進去`);
    await p.go('d=events');eq(await p.evaluate(()=>[state.events.find(e=>e.id==='x3').name,BoardFirestore.stats.docs]),[last,0],`${when}：存完重新打開用這台裝置上存的，不再讀一次`);
    return p};
  await (await trip(PRE,'開學前')).context().close();
  const far=await trip(POST,'開學後'),past=async()=>{await terms(far);const v=await row(far,'done|x2').locator('.trm-t').innerText();await far.evaluate(()=>closeSettings());return v};
  const v0=await past();await far.go('d=events&proj=x1');await far.put('x2','專案頁改過的');await far.go('d=events');
  eq([v0,await past()],['校慶上學期完成的','專案頁改過的'],'在活動專案頁改上學期的卡片：學期資料看到的是新的');
  await terms(far);await row(far,'done|x2').locator('.trm-b').click();await row(far,'done|x2').locator('[data-tdback]').click();
  await far.waitForFunction(()=>state.events.some(e=>e.id==='x2'));await far.evaluate(()=>closeSettings());await far.put('x2','部門頁改過的');
  eq(await past(),'部門頁改過的','放回原本的畫面後改名，沒有重新整理就再打開學期資料：也是新的');
  eq(await far.evaluate(async()=>{const F=BoardFirestore,L=(id,force)=>F.loadDept(CFG.firebase,id,force);await L('president');await L('pr',true);const h=F.stats.hits;await L('president');return F.stats.hits-h}),1,'一個部門重讀，別的部門存著的不受影響（代號開頭一樣的也是）');

  ok(!errs.length,'沒有頁面錯誤'+(errs.length?'：'+errs.slice(0,3).join(' | '):''));
  console.log(fails?`${fails} 項失敗`:'全部通過');
  await b.close();await t.cleanup();srv.close();process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
