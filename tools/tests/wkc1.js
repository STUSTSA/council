/* wkc1：生成週報的「完成事項」納入這七天內勾起來的核取行、時間行（2026-12-04，DievE）。
   勾選時間不存在資料裡，從版本歷史推回去（store-firestore.js 的 checkedBefore、weekly.js 的 weekBase／buildWeekly）。
   2026-12-06：每週報告改成自動更新（weekAutoSync）：版本歷史一天讀一次（WKB），之後勾的直接算得到；每次儲存順手把這一週的報告寫進 weeks。
   用 Firestore＋Auth 模擬器、正式規則；權益部用遷移程式匯入後切成 firestore，再放四張卡片（各自的版本歷史）：
   A 十天前就有、其中一行十天前勾好、另一行這週才勾 → 只列這週勾的；B 這週新建並勾了一行 → 列；
   C 十天前勾的、這週沒動 → 不列；D 這週結案、裡面有勾 → 只列標題一次。再用畫面勾 A 的第三行 → 也列進去。
   一般登入者（不是編輯者）：照舊生成、不讀版本歷史、不出錯。
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/wkc1.js" */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const http=require('http');
const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..');const breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth），見檔頭');process.exit(1)}
const PORT=8317,BASE=`http://127.0.0.1:${PORT}`,PROJECT='demo-stustsa-board',DEPT='rights';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'});if(q.method==='HEAD')return r.end();fs.createReadStream(p).pipe(r)});
let fails=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(!c)fails++};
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
  const tok=uid=>({sub:uid,user_id:uid,email:uid+'@example.test',email_verified:true,firebase:{sign_in_provider:'google.com',identities:{}}});
  await admin(d=>d.doc('roles/su').set({super:true,depts:{},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedBy:'su',updatedAt:TS.now()}));
  const mig=await import(path.join(ROOT,'backend/migrate/run.js'));
  await mig.runImport(t.authenticatedContext('su',tok('su')).firestore(),firebase.firestore.FieldValue,TS,mig.loadSources(),{batch:'wkc-test',uid:'su'});

  /* 四張卡片與版本歷史（不經規則直接放：要放「十天前」的版本） */
  const DAY=864e5,now=Date.now(),old=TS.fromMillis(now-10*DAY),cur=TS.fromMillis(now-3600e3);
  const day=ms=>{const d=new Date(ms),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`};
  const blk=rows=>({id:rows.map(r=>r[0]),text:rows.map(r=>r[1]),check:rows.map(r=>r[2]),time:rows.map(()=>null)});
  const put=(d,id,title,vers,extra={})=>{const last=vers[vers.length-1];
    const card={deptId:DEPT,title,blocks:blk(last.rows),timeIds:[],issueId:null,staff:[],labels:[],links:[],report:false,state:'open',doneAt:null,order:900,round:1,
      touched:[day(last.at.toMillis())],touchedAt:day(last.at.toMillis())+'T10:00',version:vers.length,createdAt:vers[0].at,createdBy:'su',updatedAt:last.at,updatedBy:'su',...extra};
    return Promise.all([d.doc(`cards/${DEPT}__${id}`).set(card),...vers.map((v,n)=>d.doc(`cards/${DEPT}__${id}/versions/${n+1}`).set(
      {cardId:`${DEPT}__${id}`,deptId:DEPT,version:n+1,title,blocks:blk(v.rows),times:[],state:n===vers.length-1?card.state:'open',by:'su',at:v.at,imported:false}))])};
  await admin(d=>Promise.all([
    put(d,'wkA','校慶攤位',[{at:old,rows:[['a1','買海報紙',true],['a2','訂場地',false],['a3','借音響',false]]},{at:cur,rows:[['a1','買海報紙',true],['a2','訂場地',true],['a3','借音響',false]]}]),
    put(d,'wkB','期末問卷',[{at:cur,rows:[['b1','問卷題目定稿',true],['b2','發公告',false],['b3','只是說明文字',null]]}]),
    put(d,'wkC','舊的清單',[{at:old,rows:[['c1','很久以前勾的',true]]}]),
    put(d,'wkD','社團評鑑',[{at:old,rows:[['d1','收資料',false]]},{at:cur,rows:[['d1','收資料',true]]}],{state:'done',doneAt:cur}),
  ]));
  await admin(d=>d.doc('roles/ed').set({super:false,depts:{[DEPT]:'editor'},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'}));

  const b=await chromium.launch();const cfgSrc=fs.readFileSync(path.join(ROOT,'dept/config.js'),'utf8').replace(/(\{ id: "[a-z]+",[^\n]*?), source: "[a-z]+"/g,'$1');
  const open=async()=>{
    const ctx=await b.newContext({viewport:{width:900,height:850},serviceWorkers:'block',timezoneId:'Asia/Taipei'});
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await ctx.route('https://www.gstatic.com/firebasejs/**',r=>{const f=path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop());r.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')})});
    await ctx.route('https://api.github.com/**',r=>r.fulfill({status:404,body:'{}'}));
    await ctx.route(`${BASE}/dept/config.js*`,r=>{let s=cfgSrc.replace(new RegExp(`(\\{ id: "${DEPT}",[^\\n]*?)( \\},?\\n)`),`$1, source: "firestore"$2`);
      s=s.replace(/firebase: \{[^}]*\}/,`firebase: { apiKey: "demo-key", authDomain: "", projectId: "${PROJECT}", appId: "", emulator: { host: "${h}", port: ${pt}, auth: "http://${AEMU}" } }`);
      r.fulfill({contentType:'text/javascript',body:s})});
    const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
    await p.goto(`${BASE}/index.html?d=${DEPT}`);
    await p.waitForFunction(()=>typeof state!=='undefined'&&document.querySelector('#events'),null,{timeout:15000});await p.waitForTimeout(1500);return p};
  const signIn=async(p,sub)=>{await p.evaluate(async sub=>{const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');
    await m.signInWithCredential(m.getAuth(),m.GoogleAuthProvider.credential(JSON.stringify({sub,email:`${sub}@example.test`,email_verified:true,name:`${sub} 同學`})))},sub);
    return p.waitForFunction(()=>acct.user&&acct.user.uid&&storeFsBase,null,{timeout:10000}).then(()=>p.evaluate(()=>acct.user.uid))};
  const done=txt=>{const L=txt.split('\n'),i=L.findIndex(x=>x.includes('完成事項')),j=L.findIndex((x,k)=>k>i&&/^\s*（[一二三四]）/.test(x));return L.slice(i+1,j<0?L.length:j).map(x=>x.trim().replace(/^\d+\. /,''))};   /* 2026-12-07 起完成事項是（一）、在週例行政工作回報前面：取到下一段標題為止 */

  /* ---------- 1. 編輯者：這七天勾的項目列進完成事項 ---------- */
  const p=await open();const uid=await signIn(p,'ed');
  await admin(d=>d.doc(`roles/${uid}`).set({super:false,depts:{[DEPT]:'editor'},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'}));
  await until(()=>p.evaluate(()=>loggedIn()&&state.events.some(e=>e.id==='wkA')));
  const wb=(pg,reload)=>pg.evaluate(async reload=>{if(reload)WKB.day="";weekBase();while(WKB.busy)await new Promise(r=>setTimeout(r,100));return {...weekLive(),base:!!WKB.base}},reload);
  let r=await wb(p,true);let L=done(r.text);
  ok(r.base,'編輯者讀得到版本歷史');
  ok(L.includes('校慶攤位：訂場地'),'A：只列這週才勾的那一行（十天前就勾的、沒勾的不列）：'+L.filter(x=>x.includes('校慶')).join('|'));
  ok(L.includes('期末問卷：問卷題目定稿'),'B：這週新建並勾的列進去（沒勾的、純文字行不列）：'+L.filter(x=>x.includes('期末')).join('|'));
  ok(!L.some(x=>x.includes('舊的清單')),'C：十天前勾的、這週沒動的不列');
  ok(L.filter(x=>x.includes('社團評鑑')).join('|')==='社團評鑑','D：這週結案的卡片只列標題一次：'+L.filter(x=>x.includes('社團')).join('|'));
  ok(!(await p.evaluate(()=>buildWeekly().text)).includes('訂場地'),'沒有版本歷史時（buildWeekly 不帶參數）跟以前一樣不列勾選項目');

  /* ---------- 2. 用畫面勾 A 的第三行 → 存檔後也列進去；同一張卡併成一行 ---------- */
  await p.evaluate(()=>{if(curSec!=="live")setSection("live",{instant:true});lvOpen="wkA";render()});await p.waitForTimeout(600);
  await p.click('[data-kpck="a3"]');
  await until(()=>p.evaluate(()=>state.events.find(e=>e.id==='wkA').blocks.find(x=>x.id==='a3').check));
  if(await p.$('.lc-ed [data-lcback]'))await p.click('.lc-ed [data-lcback]');else await p.evaluate(()=>typeof kpCommit==='function'&&kpCommit());
  const saved=await until(async()=>{let v;await admin(async d=>{v=(await d.doc(`cards/${DEPT}__wkA`).get()).data()});return v.blocks.check[2]===true&&v.version===3},15000);
  ok(saved,'畫面勾選後 Firestore 的卡片是第 3 版、第三行已勾');
  await p.waitForTimeout(800);
  r=await wb(p,false);L=done(r.text);   /* 不重讀版本歷史：剛勾的也算得到 */
  ok(L.includes('校慶攤位：')&&L[L.indexOf('校慶攤位：')+1]==='(1) 訂場地'&&L[L.indexOf('校慶攤位：')+2]==='(2) 借音響'&&/\n {8}\d+\. 校慶攤位：\n {12}\(1\) 訂場地\n {12}\(2\) 借音響/.test(r.text),'剛勾的那一行也列進去：同一張卡兩項以上＝標題一行、每項各一行（2026-12-06）：'+L.filter(x=>x.includes('校慶')).join('|'));
  await p.evaluate(()=>{const o=buildWeekly({wkA:{at:Date.now(),checked:[{id:'a1',text:'買海報紙'},{id:'zz',text:'訂場地'}]}}).text;window.__t=o});
  ok(!(await p.evaluate(()=>window.__t)).includes('訂場地')&&(await p.evaluate(()=>window.__t)).includes('校慶攤位：借音響'),'行 ID 換了但文字相同（七天前就勾著）不算這週勾的');
  /* 自動更新：剛才那次存檔順手把這一週的報告寫進 weeks（id 以 wauto 開頭、auto:true、日期＝repWeek）；七天內沒存過版本的卡片新勾的行也算 */
  const wkDoc=await until(async()=>{let v=null;await admin(async d=>{const q=await d.collection('weeks').where('deptId','==',DEPT).get();q.forEach(x=>{if(x.id.includes('wauto'))v={id:x.id,...x.data()}})});return v},15000);
  ok(!!wkDoc&&wkDoc.auto===true&&wkDoc.text.includes('借音響')&&wkDoc.date===(await p.evaluate(()=>repWeek())),'勾選存檔後這一週的每週報告自動寫進資料庫：'+JSON.stringify(wkDoc&&{id:wkDoc.id,date:wkDoc.date,auto:wkDoc.auto}));
  ok(await p.evaluate(()=>state.weeks.filter(wkLive).length===1),'畫面上只有一份自動的報告');
  const snap=await p.evaluate(()=>{const e=state.events.find(x=>x.id==='wkC'),keep=e.blocks;e.blocks=[...keep,{id:'c2',text:'這週才勾的',check:true}];const t=weekLive().text;e.blocks=keep;return t});
  ok(snap.includes('舊的清單：這週才勾的')&&!snap.includes('很久以前勾的'),'七天內沒存過版本的卡片：之後新勾的行算這週的，原本就勾著的不算');
  /* 電腦右欄的每週報告（2026-12-25）：這一輪勾起來的行寫在報告裡（「卡片：」下面各一行）；看過去的週，報告下面另列那一週勾的行（weekly.js 的 wkChecks：比週一 00:00 與下週一 00:00），標明來自哪張卡。
     點了都打開那張卡、卡片裡的同一行亮一下 */
  await p.setViewportSize({width:1366,height:850});await p.evaluate(()=>setSection('live',{instant:true}));await p.waitForTimeout(900);
  const sub=await p.$$eval('#wkPane .wr-l.lv3 .wr-x',x=>x.map(e=>e.textContent));
  ok(sub.includes('訂場地')&&sub.includes('借音響')&&!sub.some(x=>/很久以前|買海報紙|發公告|只是說明/.test(x)),'右欄的報告：這一輪勾的行各一行：'+sub.join('|'));
  await p.click('#wkPane .wr-l.lv3:has-text("借音響")');await p.waitForTimeout(1200);
  ok(await p.evaluate(()=>curSec==='live'&&lvOpen==='wkA'&&/借音響/.test([...document.querySelectorAll('.lc .ln')].map(e=>(e.querySelector('.tx')||{}).textContent||(e.querySelector('.tx')||{}).value||'').join('|'))),'點報告裡勾選的那一行＝在中間打開那張卡');
  await p.keyboard.press('Escape');await p.waitForTimeout(700);
  /* 上一週：把這一週當成過去（報告歸下一輪）來看勾選項目 */
  const wkA=await p.evaluate(()=>wkStart(today())),past=await p.evaluate(()=>wkStart(today())!==repWeek());
  if(past){await p.evaluate(w=>{if(!doneWeeks(doneItems()).some(([x])=>x===w))state.weeks.push({id:'wold1',date:w,text:'測試用的舊報告'});wkGo(w)},wkA)}
  const ck=past?await until(async()=>{const v=await p.$$eval('#wkPane .cp.ck',x=>x.map(e=>e.querySelector('b').textContent+'@'+e.querySelector('.cp-d').textContent));return v.length?v:null},15000)||[]:await p.evaluate(async()=>{const w=wkStart(today());wkChecks(w);for(let i=0;i<50&&!wkChecks(w);i++)await new Promise(r=>setTimeout(r,200));return (wkChecks(w)||[]).map(x=>x.text+'@'+evName(x.ev))});
  ok(ck.includes('訂場地@校慶攤位')&&ck.includes('借音響@校慶攤位')&&ck.includes('問卷題目定稿@期末問卷')&&!ck.some(x=>/很久以前|買海報紙|發公告|只是說明/.test(x)),'那一週勾的行、標明來自哪張卡：'+ck.join('|'));
  if(past){ok(await p.evaluate(()=>[...document.querySelectorAll('#wkPane .cps-h')].some(h=>/勾選項目/.test(h.textContent))),'過去的週：在「勾選項目」小標下面');
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/wkc1_past_1366.png'});
    await p.evaluate(()=>[...document.querySelectorAll('#wkPane .cp.ck')].find(e=>/借音響/.test(e.textContent)).click());await p.waitForTimeout(1200);
    ok(await p.evaluate(()=>curSec==='live'&&lvOpen==='wkA'),'點勾選項目＝在中間打開那張卡');await p.keyboard.press('Escape');await p.waitForTimeout(500)}
  ok(p.errs.length===0,'編輯者頁面沒有錯誤 '+p.errs.join('|'));

  /* ---------- 3. 一般登入者：照舊生成，不出錯 ---------- */
  const g=await open();await signIn(g,'gen');await g.waitForTimeout(800);
  const gr=await g.evaluate(()=>{const n=state.weeks.length;weekAutoSync();return {...weekLive(),base:weekBase(),same:state.weeks.length===n}});
  ok(gr.text.includes('（一）完成事項')&&!gr.text.includes('訂場地')&&!gr.base&&gr.same,'一般登入者：不讀版本歷史、不列勾選項目、不會自動建報告');
  ok(g.errs.length===0,'一般登入者頁面沒有錯誤 '+g.errs.join('|'));

  await b.close();await t.cleanup();srv.close();
  console.log(fails?`失敗 ${fails} 項`:'全部通過');process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
