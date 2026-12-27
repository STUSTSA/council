/* net1：網路不穩時的存檔（2026-12-26；core/js/store.js、store-write.js、store-firestore.js）。Auth＋Firestore 模擬器、正式規則（鷹架同 bgs1.js）。
   六組各用一個部門、同時跑；存檔走原位編輯器那一條（fsPersist quiet：不跳對話框，失敗原因看 fsLastErr）：
   甲 載入：能編輯的人一開頁就先載好寫入的程式、沒登入的不載；程式載不到時存檔失敗，連回來再存就好（打的字還在）；讀取的程式載不到也一樣能再載
   乙 回覆掉了（伺服器收下了、回覆在路上不見）：每一種寫入都算存好，而且只寫一次——新卡片、改內容、時間標記、結案、排序、議題、週報、標籤、部門設定、刪除
   丙 斷線更久：回覆掉了又接著斷線、一直沒送到、存到一半才斷：連回來再存一次就好，不多寫、不重複
   丁 別人真的改過（兩邊改了同一欄）：照樣擋下；改的是不同的欄位就併起來、兩邊都在（多人同時改：co1.js、co2.js）——接在自己剛寫的後面改、剛好寫到同一個版本號（下次存檔時、同一次的重送途中）、同一個帳號在另一台裝置改、沒有版本號的標籤與週報、部門設定
   戊 存好了、重新讀時才斷線：畫面不跳回舊的、還能繼續改；沒存成時按「取消」修改留著、連上後「重新載入」換成最新的；離線開頁照舊看得到上次的內容
   己 秘書處的會議編輯（saveMeeting）：回覆掉了、又接著斷線
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/net1.js"（要單跑幾組：NET1=甲丁） */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const http=require('http');
const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..');const breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth）：cd backend && npm run test:web');process.exit(1)}
const PORT=8327,BASE=`http://127.0.0.1:${PORT}`,PROJECT='demo-stustsa-board',ONLY=process.env.NET1||'甲乙丙丁戊己';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const file=u=>{const p=path.join(ROOT,decodeURIComponent(new URL(u,BASE).pathname));return p.startsWith(ROOT)&&fs.existsSync(p)&&!fs.statSync(p).isDirectory()?{body:fs.readFileSync(p),contentType:MIME[path.extname(p)]||'application/octet-stream'}:null};
const srv=http.createServer((q,r)=>{const f=file(q.url);if(!f){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':f.contentType,'Date':new Date().toUTCString()});r.end(q.method==='HEAD'?undefined:f.body)});
let fails=0,passes=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(c)passes++;else fails++;return c};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=15000)=>{const t0=Date.now();for(;;){const v=await fn();if(v)return v;if(Date.now()-t0>ms)return v;await sleep(150)}};
const stable=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,y)=>(o[y]=x[y],o),{}):x);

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
  const tok=uid=>({sub:uid,user_id:uid,email:uid+'@example.test',email_verified:true,firebase:{sign_in_provider:'google.com',identities:{}}});
  await admin(d=>d.doc('roles/su').set({super:true,depts:{},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedBy:'su',updatedAt:TS.now()}));
  const mig=await import(path.join(ROOT,'backend/migrate/run.js'));
  await mig.runImport(t.authenticatedContext('su',tok('su')).firestore(),firebase.firestore.FieldValue,TS,mig.loadSources(),{batch:'net-test',uid:'su'});
  /* 一個部門的全部文件（含卡片的每一版）→ {路徑: 內容} */
  const snap=async dept=>{const o={};await admin(async d=>{
    await Promise.all(['cards','events','issues','weeks','labels'].map(async c=>{for(const s of (await d.collection(c).where('deptId','==',dept).get()).docs)o[`${c}/${s.id}`]=s.data()}));
    for(const s of (await d.collectionGroup('versions').where('deptId','==',dept).get()).docs)o[s.ref.path]=s.data();
    o['deptSettings/'+dept]=(await d.doc('deptSettings/'+dept).get()).data()});return o};
  /* 前後一致：每張卡片的版本 1～version 一份不多一份不少；timeIds 跟時間標記互相對得上 */
  const sound=async(dept,who)=>{const s=await snap(dept),bad=[];
    for(const [p,c] of Object.entries(s)){const m=p.match(/^cards\/([^/]+)$/);if(m){
        const vs=Object.keys(s).filter(k=>k.startsWith(p+'/versions/')).length;if(vs!==c.version)bad.push(`${c.title} 版本 ${vs}／${c.version}`);
        (c.timeIds||[]).forEach(e=>{if(!s['events/'+e]||s['events/'+e].cardId!==m[1])bad.push(`${c.title} 少了時間 ${e}`)})}
      if(p.startsWith('events/')){const c=s['cards/'+s[p].cardId];if(!c||!(c.timeIds||[]).includes(p.slice(7)))bad.push(`多出來的時間 ${s[p].label}`)}}
    ok(!bad.length,`${who}：資料庫前後一致，沒有多寫或重複${bad.length?'：'+bad.slice(0,4).join('；'):''}`)};

  const b=await chromium.launch(),cfgSrc=fs.readFileSync(path.join(ROOT,'dept/config.js'),'utf8'),errs=[];
  /* 一台裝置。net.mode＝接下來每一次寫入（commit）怎麼了：''＝照常、lost＝伺服器收下了但回覆掉了、dead＝沒送到；後面加 +off＝接著整個斷線；ok+off＝回覆收到了才斷線。net.plan＝先照這張清單一次用一個。
     net.block＝載不到的檔案；o.keep＝跟正式網站一樣開著 Firestore 的離線快取（模擬器平常關著） */
  const open=async(dept,o={})=>{
    const ctx=await b.newContext({viewport:{width:1200,height:850},serviceWorkers:'block',timezoneId:'Asia/Taipei'}),net={mode:'',plan:[],seen:[],block:null,before:null,off:false};
    const off=v=>{net.off=v;return ctx.setOffline(v)};
    /* 網頁檔案：平常跟本機伺服器要；斷線時由這裡給（等於 sw.js 存在這台裝置的離線備份） */
    await ctx.route(`${BASE}/**`,r=>{const u=r.request().url(),f=net.off&&file(u);return net.block&&net.block.test(u)?r.abort('internetdisconnected'):f?r.fulfill(f):r.continue()});
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await ctx.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop()),'utf8')}));
    await ctx.route('https://api.github.com/**',r=>r.fulfill({status:404,body:'{}'}));
    await ctx.route(`${BASE}/dept/config.js*`,r=>r.fulfill({contentType:'text/javascript',body:cfgSrc.replace(/firebase: \{[^}]*\}/,`firebase: { apiKey: "demo-key", authDomain: "", projectId: "${PROJECT}", appId: "", emulator: { host: "${h}", port: ${pt}, auth: "http://${AEMU}" } }`)}));
    if(o.keep)await ctx.route(`${BASE}/core/js/fb-app.js*`,r=>{const s=fs.readFileSync(path.join(ROOT,'core/js/fb-app.js'),'utf8'),n=s.replace('if (!e) { try { db = initializeFirestore','if (true) { try { db = initializeFirestore');if(n===s)throw new Error('fb-app.js 的寫法變了，這裡要跟著改');return r.fulfill({contentType:'text/javascript',body:n})});
    await ctx.route(/documents:commit/,async r=>{const how=net.plan.length?net.plan.shift():net.mode,what=how.split('+')[0];net.seen.push(how||'ok');
      const x=what==='dead'?null:await r.fetch(),body=x&&await x.body();
      if(net.before){const f=net.before;net.before=null;await f()}
      if(how.endsWith('+off'))await off(true);
      return x&&what!=='lost'?r.fulfill({response:x,body}):r.abort('connectionreset')});
    const p=await ctx.newPage();p.net=net;p.ctx=ctx;p.toasts=[];p.on('pageerror',e=>errs.push(`[${dept}] ${e.message}`));
    await p.exposeFunction('__toast',m=>p.toasts.push(m));
    await p.addInitScript(()=>{new MutationObserver(()=>{const t=document.querySelector('#toast');if(t&&t.textContent&&t.classList.contains('show'))window.__toast(t.textContent)}).observe(document,{subtree:true,childList:true,characterData:true,attributes:true})});
    p.ready=()=>p.waitForFunction(()=>typeof storeFsBase!=='undefined'&&storeFsBase&&document.querySelector('#events'),null,{timeout:20000});
    p.off=off;
    await p.goto(`${BASE}/index.html?d=${dept}`);await p.ready();return p};
  const signIn=async(p,sub,depts)=>{const uid=await p.evaluate(async sub=>{const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');
      return (await m.signInWithCredential(m.getAuth(),m.GoogleAuthProvider.credential(JSON.stringify({sub,email:`${sub}@example.test`,email_verified:true,name:`${sub} 同學`})))).user.uid},sub);
    await admin(d=>d.doc(`roles/${uid}`).set({super:false,depts,rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'}));
    await p.reload();await p.ready();await p.waitForFunction(()=>acct.user&&!boardLocked()&&window.BoardStoreWrite,null,{timeout:20000});return uid};
  /* 改畫面資料再存一次。回傳 ok 或失敗原因 */
  const save=(p,fn,arg)=>p.evaluate(async([src,arg])=>{if(src)(0,eval)('('+src+')')(arg);const ok=await fsPersist('',{quiet:true});return ok?'ok':fsLastErr||'失敗'},[fn?fn.toString():'',arg]);
  /* 新卡片：ID 由測試給（資料庫裡是 {部門}__{ID}） */
  const add=({id,name,times=[],lines=[]})=>{const ev={id,name,desc:lines.join('\n'),blocks:lines.map((text,i)=>({id:'L'+i,text,check:null,timeId:null})),createdAt:today(),staff:[],links:[],times:times.map(([id,label,start])=>({id,label,start,end:'',place:'',toIssue:false})),round:1,touched:[]};evTouch(ev);state.events.push(ev)};
  const rename=([id,name])=>{const ev=state.events.find(e=>e.id===id);ev.name=name;evTouch(ev)};
  /* 再存一次什麼都不會寫（比對基準跟資料庫一致） */
  const quietAgain=async(p,dept,who)=>{const a=stable(await snap(dept)),r=await save(p),z=stable(await snap(dept));ok(r==='ok'&&a===z,`${who}：再按一次儲存不會多寫（${r}）`)};
  /* 別的編輯者改一張卡片（uid 可以給自己的：同一個帳號在另一台裝置） */
  const otherCard=(path,title,uid='other')=>admin(async d=>{const s=(await d.doc(path).get()).data(),v=s.version+1;await d.doc(path).update({title,version:v,updatedAt:TS.now(),updatedBy:uid});
    await d.doc(`${path}/versions/${v}`).set({cardId:path.split('/')[1],deptId:s.deptId,version:v,title,blocks:s.blocks,times:[],state:s.state,by:uid,at:TS.now(),imported:false})});
  const otherDoc=(path,patch)=>admin(d=>d.doc(path).update({...patch,updatedAt:TS.now(),updatedBy:'other'}));
  const T0=Date.now(),group={};

  /* ---------- 甲：程式載不到 ---------- */
  group.甲=async()=>{
    const D='rights',C=id=>`cards/${D}__${id}`,p=await open(D);
    await sleep(1200);ok(await p.evaluate(()=>!acct.user&&!window.BoardStoreWrite),'甲：沒登入的人只看，不載寫入的程式');
    p.net.block=/store-write\.js/;
    await p.evaluate(()=>{BoardFirestore.loadDept=()=>Promise.reject(Object.assign(new Error('offline'),{code:'unavailable'}))});   /* 一直讀不到（連上後自己讀回來由 lag1.js 戊 測） */
    const uid=await p.evaluate(async()=>{const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');return (await m.signInWithCredential(m.getAuth(),m.GoogleAuthProvider.credential(JSON.stringify({sub:'ka',email:'ka@example.test',email_verified:true,name:'甲'})))).user.uid});
    await admin(d=>d.doc(`roles/${uid}`).set({super:false,depts:{[D]:'editor'},rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'}));
    ok(await until(()=>p.evaluate(()=>acct.user&&acct.roles&&storeFsErr&&!storeFsBase&&boardLocked())),'甲：登入後重新讀的那一刻斷線，先唯讀（沒登入時讀到的少了時間，不能拿來編輯）');
    await p.reload();await p.ready();await p.waitForFunction(()=>acct.user&&!boardLocked());
    const r1=await save(p,add,{id:'na1',name:'甲一'});
    ok(r1==='沒有連上網路'&&!await read(C('na1'))&&await p.evaluate(()=>state.events.some(e=>e.id==='na1')&&!boardLocked()),`甲：寫入的程式載不到，存檔失敗、打的字還在（${r1}）`);
    p.net.block=null;
    const r2=await save(p),c=await read(C('na1'));ok(r2==='ok'&&c&&c.title==='甲一'&&c.version===1,`甲：連回來再按一次就存進去（${r2}）`);
    await p.reload();await p.ready();ok(await until(()=>p.evaluate(()=>!!window.BoardStoreWrite&&!fsRun),6000),'甲：能編輯的人一開頁就先載好寫入的程式（還沒存過檔）');
    await p.off(true);const r3=await save(p,rename,['na1','甲一改']);await p.off(false);const r4=await save(p);
    ok(r3==='沒有連上網路'&&r4==='ok'&&(await read(C('na1'))).title==='甲一改',`甲：開頁後第一次存就斷線，連回來再存就好（${r3} → ${r4}）`);
    /* 讀取的程式載不到：開頁讀不到資料，連回來後不用重新整理也載得到 */
    p.net.block=/store-firestore\.js/;await p.reload();await p.waitForFunction(()=>typeof storeFsErr!=='undefined'&&storeFsErr,null,{timeout:15000});
    const e1=await p.evaluate(()=>storeFsErr.code);p.net.block=null;
    const n=await p.evaluate(async()=>{storeFsUse(await storeFsLoad());render();return state.events.length});ok(e1==='unavailable'&&n>10,`甲：讀取的程式第一次載不到，連回來後再讀就有（${e1}、${n} 張）`);
    await p.ctx.close()};

  /* ---------- 乙：回覆掉了，網路馬上好了 ---------- */
  group.乙=async()=>{
    const D='marketing',N=x=>`${D}__${x}`,p=await open(D);await signIn(p,'kb',{[D]:'admin'});
    p.net.mode='lost';
    const set0=await read('deptSettings/'+D),r1=await save(p,()=>{
      const mk=(id,name,times)=>{const ev={id,name,desc:'一行',blocks:[{id:'L0',text:'一行',check:null,timeId:null}],createdAt:today(),staff:[],links:[],times,round:1,touched:[]};evTouch(ev);state.events.push(ev)};
      mk('nb1','乙一',[{id:'tb1',label:'開會',start:'2026-12-30T10:00',end:'',place:'學生會',toIssue:false}]);mk('nb2','乙二',[]);
      state.issues.push({id:'ib1',title:'乙議題',cur:0,start:'2026-12-01',end:'2027-03-01',note:'',tags:['一','二'],labels:[],links:[],staff:[],markers:[],doneAt:null});
      state.weeks.push({id:'wb1',date:'2026-12-07',text:'乙週報'});state.labels.push({id:'lb1',kind:'人',name:'乙標籤'});
      state.docs=[{id:'db1',name:'乙文件',url:'https://example.test/'}]});
    let s=await snap(D);
    ok(r1==='ok'&&s['cards/'+N('nb1')].version===1&&s['cards/'+N('nb2')].version===1&&s['events/'+N('tb1')].rev===1&&s['issues/'+N('ib1')].rev===1&&s['weeks/'+N('wb1')].text==='乙週報'&&s['labels/'+N('lb1')].name==='乙標籤'&&s['deptSettings/'+D].rev===set0.rev+1,
      `乙：新增卡片、時間、議題、週報、標籤、部門設定，回覆全掉了還是算存好、都只寫一次（${r1}；${p.net.seen.splice(0)}）`);
    const r2=await save(p,()=>{const a=state.events.find(e=>e.id==='nb1'),b=state.events.find(e=>e.id==='nb2');a.name='乙一改';a.times[0].place='會議室';a.times.push({id:'tb2',label:'驗收',start:'2026-12-31',end:'',place:'',toIssue:false});evTouch(a);b.doneAt=today();evTouch(b);
      state.issues.find(i=>i.id==='ib1').cur=1;state.weeks.find(w=>w.id==='wb1').text='乙週報改';state.labels.find(l=>l.id==='lb1').name='乙標籤改';state.docs[0].name='乙文件改'});
    s=await snap(D);
    ok(r2==='ok'&&s['cards/'+N('nb1')].version===2&&s['cards/'+N('nb1')].title==='乙一改'&&s['events/'+N('tb1')].rev===2&&s['events/'+N('tb1')].place==='會議室'&&s['events/'+N('tb2')].rev===1&&s['cards/'+N('nb2')].state==='done'&&s['cards/'+N('nb2')].version===2
      &&s['issues/'+N('ib1')].rev===2&&s['weeks/'+N('wb1')].text==='乙週報改'&&s['labels/'+N('lb1')].name==='乙標籤改'&&s['deptSettings/'+D].rev===set0.rev+2,`乙：改內容、改時間、加時間、結案、改議題週報標籤設定，也都只寫一次（${r2}；${p.net.seen.splice(0)}）`);
    const r3=await save(p,()=>{const a=state.events.find(e=>e.id==='nb1');a.times=a.times.filter(x=>x.id!=='tb1');evTouch(a);const i=state.events.indexOf(a);state.events.splice(i,1);state.events.unshift(a)});
    s=await snap(D);ok(r3==='ok'&&s['cards/'+N('nb1')].version===3&&!s['events/'+N('tb1')]&&await p.evaluate(()=>state.events[0].id==='nb1'),`乙：拿掉時間標記、換順序（${r3}；${p.net.seen.splice(0)}）`);
    await sound(D,'乙');
    const r4=await save(p,()=>{state.events=state.events.filter(e=>e.id!=='nb1'&&e.id!=='nb2');state.issues=state.issues.filter(i=>i.id!=='ib1');state.weeks=state.weeks.filter(w=>w.id!=='wb1');state.labels=state.labels.filter(l=>l.id!=='lb1')});
    s=await snap(D);const left=Object.keys(s).filter(k=>/__(nb1|nb2|tb1|tb2|ib1|wb1|lb1)/.test(k));let logs=0;await admin(async d=>{logs=(await d.collection('auditLogs').where('action','in',['purge','delete']).get()).docs.filter(x=>/marketing__(nb|ib|wb|lb)/.test(x.id)).length});
    ok(r4==='ok'&&!left.length&&logs===5,`乙：刪掉卡片、議題、週報、標籤，刪乾淨、刪除紀錄各一筆（${r4}；剩 ${left.length}、紀錄 ${logs}；${p.net.seen.splice(0)}）`);
    p.net.mode='';await quietAgain(p,D,'乙');await p.ctx.close()};

  /* ---------- 丙：斷線更久 ---------- */
  group.丙=async()=>{
    const D='finance',N=x=>`${D}__${x}`,C=id=>'cards/'+N(id),p=await open(D);await signIn(p,'kc',{[D]:'admin'});
    ok(await save(p,()=>{for(const [id,n] of [['nc1','丙一'],['nc2','丙二'],['nc3','丙三'],['nc4','丙四']]){const ev={id,name:n,desc:'',blocks:[],createdAt:today(),staff:[],links:[],times:n==='丙三'||n==='丙四'?[1,2].map(k=>({id:id+'t'+k,label:n+k,start:'2026-12-1'+k,end:'',place:'',toIssue:false})):[],round:1,touched:[]};evTouch(ev);state.events.push(ev)}
      state.labels.push({id:'lc1',kind:'人',name:'丙標籤'})})==='ok','丙：先建好四張卡片');
    const back=async()=>{await p.off(false);p.net.mode='';p.net.plan=[]};
    /* 回覆掉了又接著斷線：還在斷線時再存仍然失敗；繼續打字；連回來再存 */
    p.net.plan=['lost+off'];const a1=await save(p,rename,['nc1','丙一改']),v1=(await read(C('nc1'))).version,a2=await save(p,rename,['nc1','丙一再改']);await back();const a3=await save(p),c1=await read(C('nc1'));
    ok(a1==='沒有連上網路'&&v1===2&&a2==='沒有連上網路'&&a3==='ok'&&c1.title==='丙一再改'&&c1.version===3,`丙：其實寫進去了但接著斷線，連回來再存就好，後來打的也存進去（${a1}、${a2}、${a3}，第 ${c1.version} 版）`);
    p.net.plan=['lost+off'];const b1=await save(p,add,{id:'nc5',name:'丙新卡',times:[['nc5t1','丙時間','2026-12-20']]});await back();const b2=await save(p,rename,['nc5','丙新卡改']),c5=await read(C('nc5'));
    ok(b1==='沒有連上網路'&&b2==='ok'&&c5.version===2&&c5.title==='丙新卡改'&&c5.timeIds.length===1,`丙：新卡片也一樣（${b1}、${b2}，第 ${c5.version} 版）`);
    p.net.plan=['dead+off'];const d1=await save(p,rename,['nc2','丙二改']);await back();const d2=await save(p),c2=await read(C('nc2'));
    ok(d1==='沒有連上網路'&&d2==='ok'&&c2.version===2&&c2.title==='丙二改',`丙：真的沒送到的，連回來再存會寫進去、只寫一次（${d1}、${d2}）`);
    /* 存到一半斷線：第一批收到了、第二批掉了 */
    p.net.plan=['','lost+off'];const e1=await save(p,()=>{for(const id of ['nc1','nc2','nc3','nc4','nc5']){const ev=state.events.find(e=>e.id===id);ev.name+='・半';evTouch(ev);ev.times.forEach(t=>{t.place='半'})}state.labels.find(l=>l.id==='lc1').name='丙標籤半'}),n1=p.net.seen.length;await back();const e2=await save(p);let s=await snap(D);
    ok(e1==='部分修改已寫入'&&e2==='ok'&&['nc1','nc2','nc3','nc4','nc5'].every(id=>s[C(id)].title.endsWith('・半'))&&s['labels/'+N('lc1')].name==='丙標籤半'&&s[C('nc1')].version===4&&s[C('nc4')].version===2,`丙：存到一半斷線，連回來再存把剩下的補完（${e1}、${e2}）`);
    /* 完成這一段：時間標記換到完成紀錄（寫入時換新的 ID） */
    p.net.mode='lost';p.net.plan=['lost+off'];const f1=await save(p,()=>{const a=state.events.find(e=>e.id==='nc3'),rec={...JSON.parse(JSON.stringify(a)),id:'nc6',name:'丙三第一段',fromEv:'nc3',doneAt:today(),times:[a.times[0]]};a.times=a.times.slice(1);a.round=2;evTouch(a);state.events.push(rec)});
    await back();const f2=await save(p);s=await snap(D);const ev3=Object.entries(s).filter(([k,v])=>k.startsWith('events/')&&v.label.startsWith('丙三'));
    ok(f1==='沒有連上網路'&&f2==='ok'&&s[C('nc6')].state==='done'&&s[C('nc6')].timeIds.length===1&&s[C('nc3')].timeIds.length===1&&ev3.length===2,`丙：時間標記換卡片，連回來再存不會多出一份（${f1}、${f2}；時間 ${ev3.length} 個）`);
    /* 刪除：開始刪的那一批收下了、回覆掉了又斷線 */
    p.net.plan=['lost+off'];const g1=await save(p,()=>{const ev=state.events.find(e=>e.id==='nc4');unlinkEv(ev);state.events=state.events.filter(e=>e!==ev);state.labels=state.labels.filter(l=>l.id!=='lc1')});await back();const g2=await save(p);s=await snap(D);
    ok(g1==='沒有連上網路'&&g2==='ok'&&!Object.keys(s).some(k=>/__(nc4|lc1)/.test(k))&&await p.evaluate(()=>!state.events.some(e=>e.id==='nc4')),`丙：刪除途中斷線，連回來再存刪乾淨（${g1}、${g2}；剩 ${Object.keys(s).filter(k=>/__(nc4|lc1)/.test(k))}）`);
    await sound(D,'丙');await quietAgain(p,D,'丙');await p.ctx.close()};

  /* ---------- 丁：別人真的改過 ---------- */
  group.丁=async()=>{
    const D='pr',N=x=>`${D}__${x}`,C=id=>'cards/'+N(id),p=await open(D),me=await signIn(p,'kd',{[D]:'admin'}),WHY='資料剛被別人改過';
    ok(await save(p,()=>{for(let i=1;i<=6;i++){const ev={id:'nd'+i,name:'丁'+i,desc:'',blocks:[],createdAt:today(),staff:[],links:[],times:[],round:1,touched:[]};evTouch(ev);state.events.push(ev)}
      state.labels.push({id:'ld1',kind:'人',name:'丁標籤'});state.weeks.push({id:'wd1',date:'2026-12-07',text:'丁週報'})})==='ok','丁：先建好六張卡片');
    const fresh=async()=>{await p.off(false);p.net.mode='';p.net.plan=[];await p.evaluate(async()=>{storeFsUse(await storeFsLoad(true));render()})};
    /* 寫一次（how）→ 斷線時別人動手 → 連回來再存兩次：兩次都要擋下、別人的還在 */
    const blocked=async(what,how,edit,arg,other,left,want=WHY)=>{p.net.plan=[how];const r0=await save(p,edit,arg);await other();await p.off(false);p.net.plan=[];const r1=await save(p),r2=await save(p);ok(r0==='沒有連上網路'&&r1===want&&r2===want&&await left(),`丁：${what}（${r0}、${r1}、${r2}）`);await fresh()};
    const is=(path,k,v)=>async()=>(await read(path))[k]===v;
    await blocked('自己的寫進去之後，別人又接著改：擋下、別人的還在','lost+off',rename,['nd1','我改一'],()=>otherCard(C('nd1'),'別人改一'),is(C('nd1'),'title','別人改一'));
    await blocked('自己的沒送到，別人剛好寫到同一個版本號：不會當成自己的','dead+off',rename,['nd2','我改二'],()=>otherCard(C('nd2'),'別人改二'),is(C('nd2'),'title','別人改二'));
    await blocked('同一個帳號在另一台裝置寫到同一個版本號：內容不同就擋下','dead+off',rename,['nd3','我改三'],()=>otherCard(C('nd3'),'另一台改三',me),is(C('nd3'),'title','另一台改三'));
    await blocked('新標籤寫進去之後，別人改了名字：不會蓋回去','lost+off',()=>{state.labels.push({id:'ld2',kind:'人',name:'我的新標籤'})},0,()=>otherDoc('labels/'+N('ld2'),{name:'別人改標籤'}),is('labels/'+N('ld2'),'name','別人改標籤'),'ok');
    await blocked('週報沒送到，別人先改了：擋下','dead+off',()=>{state.weeks.find(w=>w.id==='wd1').text='我改週報'},0,()=>otherDoc('weeks/'+N('wd1'),{text:'別人改週報'}),is('weeks/'+N('wd1'),'text','別人改週報'));
    const rev=(await read('deptSettings/'+D)).rev;
    await blocked('部門設定沒送到，別人剛好寫到同一個版本號、改的是別的設定：兩邊的都在','dead+off',()=>{state.docs=[{id:'dd1',name:'我的文件',url:'https://example.test/'}]},0,()=>otherDoc('deptSettings/'+D,{rev:rev+1,title:'別人改標題'}),async()=>{const x=await read('deptSettings/'+D);return x.title==='別人改標題'&&x.rev===rev+2&&JSON.stringify(x).includes('我的文件')},'ok');
    /* 沒有斷線、只有這一次沒送到：SDK 自己重送之前別人剛好寫到同一個版本號 */
    p.net.plan=['dead'];p.net.before=()=>otherCard(C('nd4'),'別人改四');const r4=await save(p,rename,['nd4','我改四']),c4=await read(C('nd4'));ok(r4===WHY&&c4.title==='別人改四'&&c4.version===2,`丁：重送途中別人寫到同一個版本號，擋下（${r4}、「${c4.title}」）`);await fresh();
    p.net.plan=['lost'];p.net.before=()=>otherDoc('labels/'+N('ld3'),{name:'別人改標籤三'});const r5=await save(p,()=>{state.labels.push({id:'ld3',kind:'人',name:'我的標籤三'})});ok(r5==='ok'&&(await read('labels/'+N('ld3'))).name==='別人改標籤三',`丁：新標籤的回覆掉了、重送之前別人改了名字，不會蓋回去（${r5}）`);await fresh();
    /* 別人改的是另一張：不受影響，存完看得到 */
    p.net.plan=['lost+off'];const r6=await save(p,rename,['nd5','我改五']);await otherCard(C('nd6'),'別人改六');await p.off(false);const r7=await save(p);
    ok(r6==='沒有連上網路'&&r7==='ok'&&(await read(C('nd5'))).version===2&&(await read(C('nd6'))).title==='別人改六'&&await p.evaluate(()=>state.events.find(e=>e.id==='nd6').name==='別人改六'),`丁：別人改的是另一張，自己的存好、別人的也看得到（${r6}、${r7}）`);
    /* 一次要存好幾批：第一批寫完、第二批還沒送時，別人（或同一個帳號的另一台裝置）改了還沒寫的那一張，補寫時不能蓋掉 */
    p.net.before=()=>otherCard(C('nd6'),'另一台改六',me);const r8=await save(p,()=>{for(const id of ['nd1','nd2','nd3','nd5','nd6']){const ev=state.events.find(e=>e.id===id);ev.name='我改・'+id;evTouch(ev)}});
    ok(r8==='部分修改已寫入'&&(await read(C('nd6'))).title==='另一台改六'&&(await read(C('nd5'))).title==='我改・nd5',`丁：存到一半時同一個帳號的另一台裝置改了一張，那張不蓋掉、其他照寫（${r8}）`);await fresh();
    p.net.before=()=>otherCard(C('nd7'),'別人改七');const r9=await save(p,()=>{const ev={id:'nd7',name:'我的新卡七',desc:'',blocks:[],createdAt:today(),staff:[],links:[],times:[],round:1,touched:[],doneAt:today()};evTouch(ev);state.events.push(ev)}),r10=await save(p);
    ok(r9==='ok'&&r10==='ok'&&(await read(C('nd7'))).title==='別人改七'&&(await read(C('nd7'))).state==='done',`丁：剛新增、還沒存完的卡片被別人接著改名稱，剩下的（結案）補完、名稱不蓋掉（${r9}、${r10}）`);await fresh();
    await sound(D,'丁');await p.ctx.close()};

  /* ---------- 戊：存好了，重新讀的時候才斷線 ---------- */
  group.戊=async()=>{
    const D='works',C=id=>`cards/${D}__${id}`,p=await open(D,{keep:true});await signIn(p,'ke',{[D]:'editor'});
    ok(await save(p,()=>{for(const id of ['ne1','ne2']){const ev={id,name:id,desc:'',blocks:[],createdAt:today(),staff:[],links:[],times:[{id:id+'t',label:'時間',start:'2026-12-30T09:00',end:'',place:'',toIssue:false}],round:1,touched:[]};evTouch(ev);state.events.push(ev)}})==='ok','戊：先建好兩張卡片');
    const at=id=>p.evaluate(id=>({name:state.events.find(e=>e.id===id).name,locked:boardLocked()}),id);
    p.net.plan=['ok+off'];const r1=await save(p,rename,['ne1','戊一']),s1=await at('ne1');
    ok(r1==='ok'&&s1.name==='戊一'&&!s1.locked,`戊：存好了但接著斷線，畫面不跳回舊的、還能編輯（${r1}、「${s1.name}」）`);
    const r2=await save(p,rename,['ne1','戊一改']);await p.off(false);const r3=await save(p),c1=await read(C('ne1'));
    ok(r2==='沒有連上網路'&&r3==='ok'&&c1.title==='戊一改'&&c1.version===3,`戊：接著改的，連回來再存就好（${r2}、${r3}，第 ${c1.version} 版）`);
    p.net.plan=['ok+off'];const r4=await save(p,rename,['ne2','戊二']);await otherCard(C('ne2'),'別人改戊二');await p.off(false);const r5=await save(p,rename,['ne2','戊二改']);
    ok(r4==='ok'&&r5==='資料剛被別人改過'&&(await read(C('ne2'))).title==='別人改戊二',`戊：這段時間別人改過同一張，照樣擋下（${r4}、${r5}）`);
    /* 失敗的對話框：還在斷線＝「放棄修改」（重新載入讀不到），按「取消」修改留著；連上後＝「重新載入」，換成最新的 */
    await p.off(true);await p.evaluate(()=>{settingSave(()=>{const ev=state.events.find(e=>e.id==='ne1');ev.name='戊一又改';evTouch(ev)},'已儲存')});
    const dlg=()=>p.waitForSelector('#dlg[open] [data-act="delete"]',{timeout:15000});
    await dlg();const t1=await p.textContent('#dlg [data-act="delete"]');await p.click('#dlg [data-act="cancel"]');await p.waitForFunction(()=>!fsAsk);const s2=await at('ne1');
    ok(t1==='放棄修改'&&s2.name==='戊一又改'&&!s2.locked,`戊：還在斷線時問的是「放棄修改」，按「取消」修改留著、沒有變成唯讀（${t1}）`);
    await p.off(false);await p.evaluate(()=>{settingSave(()=>{},'已儲存')});await dlg();ok(await p.textContent('#dlg [data-act="delete"]')==='重新載入','戊：連上後問的是「重新載入」');await p.click('#dlg [data-act="delete"]');
    ok(await until(async()=>(await at('ne2')).name==='別人改戊二'),'戊：連上後再「重新載入」，換成最新的內容');
    /* 離線開頁：照舊看得到這台裝置上次的內容；「強制刷新」連不上就說失敗、內容留著 */
    const seen=()=>p.evaluate(()=>[state.events.length,state.events.flatMap(e=>e.times).length,state.issues.length,state.weeks.length].join('／')),n0=await seen();
    await p.off(true);await p.reload();await p.ready();const n1=await seen();ok(n1===n0&&!n1.startsWith('0'),`戊：離線打開照舊看得到上次的內容（卡片／時間／議題／週報 ${n1}）`);
    p.toasts.length=0;await p.evaluate(()=>{const x=document.createElement('button');x.innerHTML='<b class="sr-t"></b>';return acctRefresh(x)});
    ok(p.toasts.some(x=>x.includes('更新失敗'))&&await seen()===n0,`戊：離線按「強制刷新」說更新失敗、內容留著（${p.toasts[0]}）`);
    await p.off(false);await sound(D,'戊');await p.ctx.close()};

  /* ---------- 己：會議編輯 ---------- */
  group.己=async()=>{
    const D='affairs',A=`cards/${D}__nf1`;
    await admin(async d=>{const at=TS.now(),blocks={id:['a'],text:['一行'],check:[null],time:[null]},st={updatedAt:at,updatedBy:'su'};
      await d.doc(A).set({deptId:D,title:'己一',blocks,timeIds:[D+'__nf1t'],issueId:null,staff:[],labels:[],links:[],report:true,state:'open',doneAt:null,deletedAt:null,deletedBy:null,order:900000,round:1,touched:[],version:1,createdAt:at,createdBy:'su',...st});
      await d.doc(A+'/versions/1').set({cardId:D+'__nf1',deptId:D,version:1,title:'己一',blocks,times:[],state:'open',by:'su',at,imported:false});
      await d.doc(`events/${D}__nf1t`).set({deptId:D,cardId:D+'__nf1',blockId:null,label:'開會',start:at,end:at,startRaw:'2026-12-30T10:00',endRaw:'',allDay:false,place:'',toIssue:false,scope:'dept',visibility:'internal',rev:1,...st});
      await d.doc('grants/meetingEdit').set({until:TS.fromMillis(Date.now()+864e5),by:'會長室',at,rev:1,...st})});
    const p=await open('secretariat');await signIn(p,'kf',{secretariat:'editor'});
    await p.evaluate(async D=>{const r=await storeDeptFull(D,true);window.__m={src:r.src,orig:r.orig,state:JSON.parse(JSON.stringify(normalize(r.data)))}},D);
    /* 跟 meeting.js 的 mtPushFsRun 一樣呼叫：同一份 src／orig，每次重新包一個 base */
    const put=(name,place)=>p.evaluate(async([D,name,place])=>{const m=window.__m,n=JSON.parse(JSON.stringify(m.state)),ev=n.events.find(e=>e.id==='nf1');ev.name=name;ev.times[0].place=place;
      try{await (await storeWriteGet()).saveMeeting(CFG.firebase,D,{src:m.src,orig:m.orig,state:m.state},n);return 'ok'}catch(e){return e.code}},[D,name,place]);
    p.net.plan=['lost+off'];const r1=await put('己一改','甲教室');await p.off(false);const r2=await put('己一改','甲教室');let c=await read(A),e=await read(`events/${D}__nf1t`);
    ok(r1==='unavailable'&&r2==='ok'&&c.title==='己一改'&&e.place==='甲教室',`己：會議編輯寫進去了但斷線，連回來再寫回就好（${r1}、${r2}，第 ${c.version} 版）`);
    await p.evaluate(async D=>{const r=await storeDeptFull(D,true);window.__m={src:r.src,orig:r.orig,state:JSON.parse(JSON.stringify(normalize(r.data)))}},D);const v=c.version;
    p.net.plan=['lost'];const r3=await put('己一再改','乙教室');c=await read(A);e=await read(`events/${D}__nf1t`);ok(r3==='ok'&&c.version===v+1&&c.title==='己一再改'&&e.place==='乙教室',`己：只有回覆掉了，當次就算寫好、只寫一次（${r3}）`);
    await sound(D,'己');await p.ctx.close()};

  await Promise.all(Object.keys(group).filter(k=>ONLY.includes(k)).map(k=>group[k]().catch(e=>{ok(false,`${k}：中途出錯 ${e.message.split('\n')[0]}`);console.error(e)})));
  ok(!errs.length,`沒有頁面錯誤${errs.length?'：'+[...new Set(errs)].slice(0,5).join(' | '):''}`);
  console.log(`\n通過 ${passes}，失敗 ${fails}（${Math.round((Date.now()-T0)/1000)} 秒）`);
  await b.close();srv.close();await t.cleanup();process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
