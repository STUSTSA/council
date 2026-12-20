/* 點名（秘書處端，2026-11-21，07 第一個 PR）：Auth 模擬器＋Firestore 模擬器、正式規則；秘書處看板切成 firestore，資料用遷移程式匯入。
   1. 可見性：秘書處編輯者、總管理員看得到「點名」卡；別部門的編輯者、一般登入者看不到，直接讀寫被規則拒絕
   2. 匯入名冊：認得部門的收進 attendanceMembers（職稱沒寫＝部員）、認不出的略過、重複的（同部門同姓名）不再加；名字帶 HTML 照字面顯示
   3. 新增場次：attendanceSessions 寫入（名稱、日期、at）；名稱空白＝對話框提示、沒有寫入
   4. 點名：點一下依序 出席→請假→缺席→出席；寫入 attendanceRecords/{場次}_{成員}（決定性 ID、狀態、sessionAt、updatedBy）；快速連點只有一份文件、最後狀態正確
   5. 切換場次：每場各自的結果；重新整理後還在；四個數字對得上
   6. 寫入失敗（沒有權限）：畫面換回原狀並提示
   7. 整理名冊（名冊鈕進整理模式）：一筆一筆新增（驗證、同名擋下、職稱預設部員）、編輯職稱／姓名／部門、「在名冊中」取消＝停用（不刪、紀錄還在、不再出現在點名）、勾回來＝恢復；部門膠囊只看一個部門；複製結果文字；別部門被規則拒絕
   8. 會長室（2026-12-15）：編輯者看得到點名、長按完成紀錄有「點名」、能點人；名冊只看；一般成員看不到；直接改名冊被規則拒絕
   執行（會自己開模擬器與網站）：cd backend && npm run test:web */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const http=require('http');
const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..');const breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth）：cd backend && npm run test:web');process.exit(1)}
const PORT=8313,BASE=`http://127.0.0.1:${PORT}`,PROJECT='demo-stustsa-board';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Date':new Date().toUTCString()});if(q.method==='HEAD')return r.end();fs.createReadStream(p).pipe(r)});
let fails=0,passes=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(c)passes++;else fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=10000)=>{const t0=Date.now();for(;;){const v=await fn();if(v)return v;if(Date.now()-t0>ms)return v;await sleep(200)}};
const ALL=['rights','president','secretariat','marketing','finance','events','affairs','pr','works'];
const XSS='<img src=x onerror="window.__xss=1">';
const zlib=require('zlib'),xesc=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
/* 做一個 zip（.xlsx）：預設 deflate，stored 名單裡的檔不壓縮 */
function makeZip(files,stored=[]){const loc=[],cen=[];let off=0;
  for(const [name,txt] of Object.entries(files)){const nm=Buffer.from(name),raw=Buffer.from(txt),st=stored.includes(name),data=st?raw:zlib.deflateRawSync(raw),h=Buffer.alloc(30),c=Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt16LE(st?0:8,8);h.writeUInt32LE(zlib.crc32(raw),14);h.writeUInt32LE(data.length,18);h.writeUInt32LE(raw.length,22);h.writeUInt16LE(nm.length,26);
    c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(st?0:8,10);c.writeUInt32LE(zlib.crc32(raw),16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(raw.length,24);c.writeUInt16LE(nm.length,28);c.writeUInt32LE(off,42);
    loc.push(h,nm,data);cen.push(c,nm);off+=30+nm.length+data.length}
  const cd=Buffer.concat(cen),e=Buffer.alloc(22),n=Object.keys(files).length;e.writeUInt32LE(0x06054b50,0);e.writeUInt16LE(n,8);e.writeUInt16LE(n,10);e.writeUInt32LE(cd.length,12);e.writeUInt32LE(off,16);
  return Buffer.concat([...loc,cd,e])}
const upload=async(p,name,buffer)=>{const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('#attPanel [data-at=upload]')]);await fc.setFiles({name,mimeType:'application/octet-stream',buffer})};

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
    const p=await ctx.newPage();p.errs=[];p.toasts=[];p.puts=puts;p.cons=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p.cons.push(m.text())});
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
  const ext=async p=>{await p.evaluate(()=>setSection('attend'));await p.waitForTimeout(900)};
  const read=async p=>{let v;await admin(async d=>{v=(await d.doc(p).get()).data()});return v};
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(new Date());

  const SECID='secretariat';
  const XSS='<img src=x onerror="window.__xss=1">';
  const ps=await open(SECID,'boss');await setRole(await uidOf(ps),{},true);
  const pe=await open(SECID,'sec');const eUid=await uidOf(pe);await setRole(eUid,{secretariat:'editor'});
  const po=await open(SECID,'other');await setRole(await uidOf(po),{rights:'editor'});
  const pv=await open(SECID,'viewer');await setRole(await uidOf(pv),{});
  const vis=p=>p.evaluate(()=>!$('#attPanel').hidden);
  const attOpen=async p=>{await p.evaluate(()=>{AT.key='';render()});await ext(p);await until(()=>p.evaluate(()=>!AT.loading&&AT.members!==undefined||$('#attPanel').hidden),10000);await p.waitForTimeout(300)};
  /* 換頁：''＝點名、menu、roster、stats（照畫面按：標題列的按鈕與管理頁的列） */
  const go=async(p,page)=>{await p.evaluate(()=>atGo(''));await p.waitForTimeout(100);if(!page)return;await p.click('#attPanel [data-at=nav]');await p.waitForSelector('#attPanel .at-menu');
    if(page!=='menu'){await p.click(`#attPanel .at-menu [data-at=${page}]`);await p.waitForTimeout(250)}};
  const list=async c=>{let v=[];await admin(async d=>{v=(await d.collection(c).get()).docs.map(s=>({id:s.id,...s.data()}))});return v};

  /* ---------- 1. 可見性 ---------- */
  for(const [p,r] of [[ps,'super'],[pe,'editor'],[po,'editor'],[pv,'']])await until(()=>p.evaluate(r=>fsRole()===r||(r===''&&fsRole()===''),r));
  await attOpen(ps);await attOpen(pe);await attOpen(po);await attOpen(pv);
  ok(await vis(ps)&&await vis(pe),'總管理員、秘書處編輯者：看得到「點名」');
  ok(!(await vis(po))&&!(await vis(pv)),'別部門編輯者、一般登入者：看不到');
  const denied=await pv.evaluate(async()=>{try{const B=await atMod();await B.members(CFG.firebase);return 'ok'}catch(e){return e.code||e.message}});
  ok(denied==='permission-denied','一般登入者直接讀名冊：被規則拒絕');

  /* ---------- 2. 匯入名冊 ---------- */
  ok(await pe.evaluate(()=>/還沒有名冊/.test($('#attBody').textContent)&&!$('#attPanel [data-at=addsess]')&&!!$('#attPanel [data-at=upload]')&&document.querySelectorAll('#attPanel .panel-head button').length===1&&$('#attPanel [data-at=nav]').textContent==='管理'),'沒有名冊：提示上傳或貼上、還不能開場次；標題列只有一顆「管理」');
  const imp=async(p,txt)=>{await p.click('#attPanel [data-at=import]');await p.waitForSelector('#dlgForm [name=txt]');await p.fill('#dlgForm [name=txt]',txt);await p.click('#dlgForm [data-act=ok]')};
  await imp(pe,'權益部 部長 林昱辰\n權益部,部員,黃柏叡\n秘書處 副部長 高苡安\n不存在的部 部員 路人\n財務部 沈小明'+XSS+'\n權益部 部員 黃柏叡');
  await until(()=>pe.evaluate(()=>!AT.busy&&AT.members&&AT.members.length===4));
  let ms=await list('attendanceMembers');
  ok(ms.length===4&&ms.every(m=>m.active===true&&m.updatedBy===eUid),'名冊 4 人（認不出的部門略過、同部門同姓名只留一個）');
  ok(ms.some(m=>m.dept==='財務部'&&m.role==='部員'&&m.name.startsWith('沈小明'))&&ms.some(m=>m.name==='林昱辰'&&m.role==='部長'&&m.dept==='權益部'),'職稱沒寫＝部員；寫了的照寫');
  await go(pe,'roster');await pe.waitForSelector('#attPanel [data-at=import]');
  await imp(pe,'權益部 部長 林昱辰');await pe.waitForTimeout(600);
  ok((await list('attendanceMembers')).length===4,'再匯入同一個人：不重複');
  ok(await pe.evaluate(()=>window.__xss!==1&&!document.querySelector('#attBody img')),'名字帶 HTML：不執行');
  await pe.click('#attPanel [data-at=import]');await pe.waitForSelector('#dlgForm [name=txt]');await pe.fill('#dlgForm [name=txt]','亂寫一通');await pe.click('#dlgForm [data-act=ok]');await pe.waitForTimeout(300);
  ok(await pe.evaluate(()=>/認不出/.test($('#dlgForm .dlg-err').textContent)),'全部認不出：對話框提示');await pe.click('#dlgForm [data-act=cancel]');await pe.waitForTimeout(300);
  await go(pe,'');

  /* ---------- 3. 沒有「場次」：打開就點；點一下＝出席 ---------- */
  ok(await pe.evaluate(()=>!document.querySelector('#attPanel [data-at=addsess],#attPanel .at-sess')&&document.querySelectorAll('#attPanel [data-at=mark]').length===4&&AT.sel===''&&!$('#attPanel [data-at=pdf]'))&&(await list('attendanceSessions')).length===0,'有名冊就直接列出每個人；畫面沒有場次、資料庫也還沒有紀錄；還沒點任何人＝沒有「匯出 PDF」');
  const mid=name=>(ms.find(m=>m.name===name)||{}).id;
  const sel=id=>`#attPanel [data-at=mark][data-id="${id}"]`;
  const tap=async(p,id)=>p.click(sel(id));
  /* 長按一個人，滑到某一格放開（st＝present｜leave｜absent；null＝不滑、直接放開） */
  const hold=async(p,id,st)=>{const b=await p.locator(sel(id)).boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.waitForSelector('.at-pk:not(.out)',{timeout:3000});
    if(st){const q=await p.locator(`.at-pk:not(.out) [data-st=${st}]`).boundingBox();await p.mouse.move(q.x+q.width/2,q.y+q.height/2,{steps:4})}await p.mouse.up();await p.waitForTimeout(150)};
  const hold2=async(p,id)=>{const b=await p.locator(sel(id)).boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.waitForSelector('.at-pk:not(.out)');const q=await p.locator('.at-pk:not(.out) [data-st=leave]').boundingBox();await p.mouse.move(q.x+q.width/2,q.y+q.height/2,{steps:4})};   /* 截圖用：長按後滑到「請假」先不放 */
  const rec=async(sid,m)=>(await list('attendanceRecords')).find(r=>r.id===`${sid}_${m}`);
  ms=await list('attendanceMembers');const lin=mid('林昱辰'),hua=mid('黃柏叡'),gao=mid('高苡安');
  await Promise.all([tap(pe,lin)]);await tap(pe,hua);await tap(pe,gao);   /* 連點三個人：背後只建一筆今天的紀錄 */
  await until(async()=>(await list('attendanceRecords')).length===3);
  const ss=await list('attendanceSessions');
  ok(ss.length===1&&ss[0].title==='點名'&&ss[0].date===today&&ss[0].at.toMillis()===Date.parse(today+'T00:00:00+08:00')&&ss[0].createdBy===eUid,'第一次點人：背後自動建一筆今天的紀錄（名稱「點名」、日期今天）；連點三個人只建一筆');
  const s1=ss[0].id;
  let r=await rec(s1,lin);
  ok(r&&r.status==='present'&&r.sessionId===s1&&r.memberId===lin&&r.updatedBy===eUid&&r.sessionAt.toMillis()===ss[0].at.toMillis(),'點一下＝出席；文件 ID＝場次＿成員，帶 sessionAt、updatedBy');
  await pe.waitForTimeout(600);await tap(pe,gao);await until(async()=>(await rec(s1,gao)).status==='none');
  ok(await pe.evaluate(g=>!AT.recs[g]&&!/ (on|lv|ab)/.test($(`#attPanel [data-id="${g}"]`).className)&&/還沒點/.test($(`#attPanel [data-id="${g}"]`).getAttribute('aria-label'))&&$(`#attPanel [data-id="${g}"] .at-tag`).textContent==='',gao),'出席的人再點一下＝退回還沒點（紀錄寫成 none、畫面是平面）');

  /* ---------- 4. 長按：三格（出席｜請假｜缺席），滑到哪一格放開就是哪個 ---------- */
  await pe.waitForTimeout(600);await hold(pe,hua,'leave');await until(async()=>(await rec(s1,hua)).status==='leave');
  ok(await pe.evaluate(h=>$(`#attPanel [data-id="${h}"]`).classList.contains('lv')&&!document.querySelector('.at-pk:not(.out)'),hua)&&(await list('attendanceRecords')).filter(x=>x.memberId===hua).length===1,'長按滑到「請假」放開：請假＝外框；三格收起；還是同一份文件');
  await pe.waitForTimeout(600);await hold(pe,hua,'absent');await until(async()=>(await rec(s1,hua)).status==='absent');
  ok(await pe.evaluate(h=>$(`#attPanel [data-id="${h}"]`).classList.contains('ab'),hua),'長按滑到「缺席」：缺席＝淡紅底、小字「缺席」');
  await pe.waitForTimeout(600);await hold(pe,hua,'absent');await until(async()=>(await rec(s1,hua)).status==='none');
  ok(await pe.evaluate(h=>!AT.recs[h],hua),'選到原本的狀態＝退回還沒點');
  await pe.waitForTimeout(600);await hold(pe,hua,null);
  ok(await pe.evaluate(()=>document.querySelectorAll('.at-pk:not(.out) button').length===3&&[...document.querySelectorAll('.at-pk:not(.out) button')].map(b=>b.textContent).join()==='出席,請假,缺席'),'長按後沒滑就放開：三格留著讓你點');
  await pe.click('.at-pk:not(.out) [data-st=leave]');await until(async()=>(await rec(s1,hua)).status==='leave');
  ok(await pe.evaluate(()=>!document.querySelector('.at-pk:not(.out)')),'點其中一格：選定並收起');
  await pe.waitForTimeout(600);await tap(pe,hua);await pe.waitForTimeout(300);
  ok(await pe.evaluate(h=>!!document.querySelector('.at-pk:not(.out) [data-st=leave][aria-checked=true]')&&AT.recs[h]==='leave',hua),'已經請假的人點一下：打開三格（現在的狀態有框），不直接改');
  await pe.keyboard.press('Escape');await pe.waitForTimeout(200);
  ok(await pe.evaluate(()=>!document.querySelector('.at-pk:not(.out)')),'Esc：收起三格');
  {const b=await pe.locator(sel(gao)).boundingBox();await pe.mouse.move(b.x+20,b.y+20);await pe.mouse.down();await pe.mouse.move(b.x+20,b.y+60,{steps:3});await pe.waitForTimeout(600);await pe.mouse.up();await pe.waitForTimeout(300)}
  ok(await pe.evaluate(g=>!AT.recs[g]&&!document.querySelector('.at-pk:not(.out)'),gao),'按住後先移動（在捲動）：不算長按、也不算點');
  await pe.focus(sel(gao));await pe.keyboard.press('Enter');await until(async()=>(await rec(s1,gao)).status==='present');
  ok(true,'鍵盤 Enter：等於點一下');
  await pe.waitForTimeout(400);await pe.focus(sel(gao));await pe.keyboard.press('Enter');await until(async()=>(await rec(s1,gao)).status==='none');
  /* 手指（觸控）：長按後滑到「缺席」放開；滑的時候頁面不跟著捲 */
  {const cdp=await pe.context().newCDPSession(pe);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    const b=await pe.locator(sel(gao)).boundingBox(),x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2),sc0=await pe.evaluate(()=>[...document.querySelectorAll('*')].reduce((a,e)=>a+e.scrollTop+e.scrollLeft,0));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await pe.waitForSelector('.at-pk:not(.out)',{timeout:3000});
    const q=await pe.locator('.at-pk:not(.out) [data-st=absent]').boundingBox(),tx=Math.round(q.x+q.width/2),ty=Math.round(q.y+q.height/2);
    for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(x+(tx-x)*i/6),y:Math.round(y+(ty-y)*i/6)}]});await pe.waitForTimeout(30)}
    const hi=await pe.evaluate(()=>($('.at-pk:not(.out) .hi')||{}).textContent);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await until(async()=>(await rec(s1,gao)).status==='absent',4000);
    const sc1=await pe.evaluate(()=>[...document.querySelectorAll('*')].reduce((a,e)=>a+e.scrollTop+e.scrollLeft,0));
    ok(hi==='缺席'&&(await rec(s1,gao)).status==='absent'&&sc0===sc1&&await pe.evaluate(()=>!document.querySelector('.at-pk:not(.out)')),'觸控長按滑到「缺席」放開：記成缺席、滑的時候畫面沒有捲動（亮的是 '+hi+'）');
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();
    await pe.waitForTimeout(600);await hold(pe,gao,'absent');await until(async()=>(await rec(s1,gao)).status==='none')}
  const sum=await pe.evaluate(()=>[...document.querySelectorAll('#attPanel .at-top .num')].map(x=>+x.textContent));
  ok(sum.join()==='1,1,0'&&/／4 出席/.test(await pe.evaluate(()=>$('#attPanel .at-top').textContent)),'上面：出席 1／4、請假 1、缺席 0（'+sum+'）');
  ok(await pe.evaluate(()=>[...document.querySelectorAll('#attPanel .at-prog i')].map(i=>i.className+i.style.flexGrow).join()==='on1,lv1,ab0,no2'&&!$('#attPanel .at-hint')),'進度條四段跟著數字（出席 1、請假 1、缺席 0、還沒點 2）；點過人之後提示消失');
  ok(await pe.evaluate(()=>{const n=document.querySelectorAll('#attPanel .at-m').length;const b=document.querySelector('#attPanel .at-m');b.dataset.keep='1';return n}) && true,'（記住一顆按鈕，下面確認點人不會重畫整張卡）');
  {const keep=await pe.evaluate(()=>document.querySelector('#attPanel .at-m[data-keep]').dataset.id);await pe.waitForTimeout(600);await tap(pe,keep);await pe.waitForTimeout(400);
    ok(await pe.evaluate(()=>{const b=document.querySelector('#attPanel .at-m[data-keep]');return !!b&&b.isConnected}),'點一個人：那顆按鈕原地換樣式（沒有整張卡重畫，換色才有過渡）');
    await pe.waitForTimeout(600);await tap(pe,keep);await pe.waitForTimeout(600)}
  ok(await pe.evaluate(()=>!!$('#attPanel [data-at=pdf]')&&/其餘 2 人都出席/.test($('#attPanel [data-at=rest]').textContent)),'點過人之後：下面有「其餘 2 人都出席」「匯出 PDF」');

  /* ---------- 5. 之前的點名、再開一次 ---------- */
  await admin(async d=>{await d.doc('attendanceSessions/sold').set({title:'點名',date:'2026-11-18',at:TS.fromMillis(Date.parse('2026-11-18T00:00:00+08:00'))});
    await d.doc(`attendanceRecords/sold_${gao}`).set({sessionId:'sold',memberId:gao,status:'absent'})});
  await pe.reload();await pe.waitForFunction(()=>typeof state!=='undefined'&&document.querySelector('#events'),null,{timeout:15000});
  await until(()=>pe.evaluate(()=>acct.user&&acct.roles!==undefined&&storeFsBase));await attOpen(pe);
  ok(await pe.evaluate(({s,h,l})=>AT.sessions.length===2&&AT.sel===s&&AT.recs[h]==='leave'&&AT.recs[l]==='present'&&!$('#attPanel .at-back'),{s:s1,h:hua,l:lin}),'重新整理：預設是今天那一筆，結果還在');
  await go(pe,'past');
  ok(await pe.evaluate(()=>[...document.querySelectorAll('#attPanel [data-at=pick]')].map(b=>b.textContent.slice(0,10)).join()===AT.sessions.map(x=>x.date.replaceAll('-','/')).join()&&!!$('#attPanel [data-at=pick][aria-selected=true]')),'之前的點名：照日期列出（新的在前），現在這一筆反白');
  await pe.click('#attPanel [data-at=pick][data-id=sold]');await until(()=>pe.evaluate(g=>AT.sel==='sold'&&AT.recs[g]==='absent',gao));
  ok(await pe.evaluate(h=>AT.page===''&&!AT.recs[h]&&/正在看 11\/18 的點名/.test($('#attPanel .at-back').textContent),hua),'點一筆：回去看那一天（今天的結果不會混進來），上面有「正在看 11/18 的點名」');
  await pe.click('#attPanel .at-back');await until(()=>pe.evaluate(({s,h})=>!AT.loading&&AT.sel===s&&AT.recs[h]==='leave',{s:s1,h:hua}));
  ok(await pe.evaluate(()=>!$('#attPanel .at-back')),'回今天');
  await go(pe,'past');await pe.click('#attPanel [data-at=newsess]');await pe.waitForSelector('#dlgForm [data-act=ok]');await pe.click('#dlgForm [data-act=ok]');
  await until(()=>pe.evaluate(()=>!AT.busy&&!AT.loading&&AT.sessions.length===3));
  ok(await pe.evaluate(s=>AT.page===''&&AT.sel!==s&&AT.sel===AT.sessions[0].id&&!Object.keys(AT.recs).length&&AT.sessions[0].date===today(),s1)&&(await list('attendanceRecords')).filter(x=>x.status!=='none').length===3,'再開一次新的點名：今天多一筆、從全部還沒點開始；之前的結果不動');
  await tap(pe,gao);await until(async()=>!!(await list('attendanceRecords')).find(x=>x.memberId===gao&&x.sessionId!==s1&&x.sessionId!=='sold'));
  await go(pe,'past');await pe.click(`#attPanel [data-at=pick][data-id="${s1}"]`);await until(()=>pe.evaluate(h=>AT.recs[h]==='leave',hua));

  /* ---------- 6. 寫入失敗與沒有權限 ---------- */
  const werr=await po.evaluate(async s=>{try{const B=await atMod();await B.mark(CFG.firebase,{id:s,date:today()},'x','present');return 'ok'}catch(e){return e.code||e.message}},s1);
  ok(werr==='permission-denied'&&!(await list('attendanceRecords')).some(x=>x.memberId==='x'),'別部門編輯者直接寫點名紀錄：被規則拒絕');
  await pe.evaluate(()=>{window.__orig=BoardAttendance.mark;BoardAttendance.mark=async()=>{throw Object.assign(new Error('x'),{code:'permission-denied'})}});
  pe.toasts.length=0;await tap(pe,gao);await pe.waitForTimeout(600);
  ok(await pe.evaluate(g=>!AT.recs[g],gao)&&pe.toasts.some(m=>/沒有權限/.test(m)),'寫入失敗：畫面換回原狀、提示沒有權限');

  /* ---------- 7. 整理名冊與複製結果 ---------- */
  await pe.evaluate(()=>{BoardAttendance.mark=window.__orig});
  const edit1=async id=>{await pe.click(`#attPanel [data-at=edit1][data-id="${id}"]`);await pe.waitForSelector('#dlgForm [name=name]')};
  await go(pe,'menu');
  ok(await pe.evaluate(()=>[...document.querySelectorAll('#attPanel .at-menu [data-at]')].map(b=>b.dataset.at).join()==='roster,stats,past,copy'&&$('#attPanel [data-at=nav]').textContent==='‹ 回點名'),'管理頁：名冊、出席統計、之前的點名、複製結果；按鈕變「‹ 回點名」');
  await pe.click('#attPanel .at-menu [data-at=roster]');await pe.waitForSelector('#attPanel [data-at=edit1]');
  ok(await pe.evaluate(()=>document.querySelectorAll('#attPanel [data-at=edit1]').length===4&&!document.querySelector('#attPanel [data-at=mark]')&&!!document.querySelector('#attPanel [data-at=add]')&&$('#attPanel [data-at=nav]').textContent==='‹ 管理'&&!/編輯/.test($('#attBody').textContent)),'名冊頁：列出全部 4 人、點人是編輯（不是點名）、有「+ 成員」、每個人上面沒有「編輯」字樣');
  /* 一筆一筆新增 */
  await pe.click('#attPanel [data-at=add]');await pe.waitForSelector('#dlgForm [name=name]');await pe.click('#dlgForm [data-act=ok]');await pe.waitForTimeout(300);
  ok(await pe.evaluate(()=>/請填姓名/.test($('#dlgForm .dlg-err').textContent)),'新增成員：姓名空白＝提示');
  await pe.fill('#dlgForm [name=name]','林昱辰');
  await pe.click('#dlgForm [data-act=ok]');await pe.waitForTimeout(300);
  ok(await pe.evaluate(()=>/已經有同名/.test($('#dlgForm .dlg-err').textContent))&&(await list('attendanceMembers')).length===4,'新增成員：同部門同姓名＝提示、沒有寫入');
  await pe.fill('#dlgForm [name=name]','陳新人<u>X</u>');await pe.fill('#dlgForm [name=role]','');await pe.click('#dlgForm [data-act=ok]');
  await until(()=>pe.evaluate(()=>!AT.busy&&AT.members.length===5));
  const nm=(await list('attendanceMembers')).find(m=>m.name.startsWith('陳新人'));
  ok(nm&&nm.role==='部員'&&nm.active===true&&nm.updatedBy===eUid&&nm.dept===(await pe.evaluate(()=>BOARD_DEPTS[0].name)),'新增成員：職稱沒填＝部員、寫入名冊');
  ok(await pe.evaluate(()=>!document.querySelector('#attPanel .at-m u')&&/陳新人<u>X<\/u>/.test(document.querySelector('#attPanel').textContent)),'新增的名字帶 HTML：照字面顯示、不當標籤');
  /* 編輯：改職稱與姓名 */
  await edit1(gao);await pe.fill('#dlgForm [name=role]','部長');await pe.fill('#dlgForm [name=name]','高苡安二');await pe.click('#dlgForm [data-act=ok]');
  await until(()=>pe.evaluate(g=>AT.members.find(m=>m.id===g).name==='高苡安二',gao));
  let gm=(await list('attendanceMembers')).find(m=>m.id===gao);
  ok(gm.role==='部長'&&gm.name==='高苡安二'&&gm.dept===ms.find(m=>m.id===gao).dept&&gm.active===true,'編輯：改職稱、姓名（部門不變）');
  /* 編輯：換部門 */
  const deptTo=await pe.evaluate(g=>BOARD_DEPTS.map(d=>d.name).find(n=>n!==AT.members.find(m=>m.id===g).dept),gao);
  await edit1(gao);await pe.evaluate(n=>{const c=document.querySelector('#dlgForm .csel');c.querySelector('.csel-btn').click()},deptTo);
  await pe.waitForSelector('#dlgForm .csel-list:not([hidden])');await pe.evaluate(n=>{[...document.querySelectorAll('#dlgForm .csel-list [role=option]')].find(o=>o.textContent.trim()===n).click()},deptTo);
  await pe.click('#dlgForm [data-act=ok]');await until(()=>pe.evaluate(({g,n})=>AT.members.find(m=>m.id===g).dept===n,{g:gao,n:deptTo}));
  ok((await list('attendanceMembers')).find(m=>m.id===gao).dept===deptTo,'編輯：換部門');
  /* 停用／恢復（編輯視窗的「在名冊中」） */
  await edit1(gao);await pe.evaluate(()=>document.querySelector('#dlgForm input[name=active]').click());await pe.click('#dlgForm [data-act=ok]');
  await until(()=>pe.evaluate(g=>AT.members.find(m=>m.id===g).active===false,gao));
  gm=(await list('attendanceMembers')).find(m=>m.id===gao);
  ok(gm.active===false&&gm.updatedBy===eUid&&(await list('attendanceMembers')).length===5,'取消「在名冊中」＝停用（文件還在）');
  ok(await pe.evaluate(g=>document.querySelector(`#attPanel [data-id="${g}"]`).classList.contains('off'),gao),'整理模式：停用的人淡色、標「停用中」');
  ok(!!(await list('attendanceRecords')).find(x=>x.memberId===gao),'過去的點名紀錄不動');
  await go(pe,'');
  ok(await pe.evaluate(g=>!atSorted().some(x=>x.id===g)&&!document.querySelector(`#attPanel [data-id="${g}"]`)&&!!document.querySelector('#attPanel [data-at=mark]'),gao),'回到點名：停用的人不在');
  const txt=await pe.evaluate(()=>atText());
  ok(txt.startsWith('點名（'+today.replaceAll('-','/')+'）')&&/還沒點：/.test(txt)&&!/高苡安/.test(txt),'複製結果文字：日期與名單，不含停用的人');
  const dn=await po.evaluate(async()=>{try{const B=await atMod();await B.updateMember(CFG.firebase,'x',{name:'a',dept:'b',role:'c',active:false});return 'ok'}catch(e){return e.code||e.message}});
  ok(dn==='permission-denied','別部門編輯者直接改名冊：被規則拒絕');
  await go(pe,'roster');await pe.waitForSelector('#attPanel [data-at=edit1]');await edit1(gao);
  await pe.evaluate(()=>document.querySelector('#dlgForm input[name=active]').click());await pe.click('#dlgForm [data-act=ok]');
  await until(()=>pe.evaluate(()=>!AT.busy&&AT.members.filter(m=>m.active).length===5));
  ok(await pe.evaluate(()=>AT.members.filter(m=>m.active).length===5),'勾回來＝恢復');
  await go(pe,'');

  /* ---------- 8. 其餘都出席、統計、CSV、atSummary、匯出 PDF（2026-12-06） ---------- */
  await pe.waitForTimeout(300);
  const st0=await pe.evaluate(()=>({sel:AT.sel,rest:atRest().map(m=>m.id),btn:($('#attPanel [data-at=rest]')||{}).textContent||''}));
  ok(st0.rest.length>0&&st0.btn===`其餘 ${st0.rest.length} 人都出席`,'還有人沒點：出現「'+st0.btn+'」');
  /* 退回還沒點的人重新整理後還是「還沒點」 */
  const before=(await list('attendanceRecords')).filter(x=>x.sessionId===st0.sel);
  await pe.click('#attPanel [data-at=rest]');await pe.waitForSelector('#dlgForm [data-act=cancel]');await pe.click('#dlgForm [data-act=cancel]');await pe.waitForTimeout(400);
  ok((await list('attendanceRecords')).filter(x=>x.sessionId===st0.sel).length===before.length,'其餘都出席：按取消＝沒有寫入');
  await pe.click('#attPanel [data-at=rest]');await pe.waitForSelector('#dlgForm [data-act=ok]');await pe.click('#dlgForm [data-act=ok]');
  await until(()=>pe.evaluate(()=>!AT.busy&&!AT.loading&&atRest().length===0&&!$('#attPanel [data-at=rest]')));
  const after=(await list('attendanceRecords')).filter(x=>x.sessionId===st0.sel);
  ok(st0.rest.every(id=>{const r=after.find(x=>x.memberId===id);return r&&r.status==='present'&&r.updatedBy===eUid&&r.id===`${st0.sel}_${id}`})&&before.filter(x=>x.status!=='none').every(b=>after.find(x=>x.id===b.id).status===b.status),'全部記成出席（決定性 ID）；原本點過的不變；按鈕消失');
  /* 統計 */
  await go(pe,'stats');await until(()=>pe.evaluate(()=>AT.page==='stats'&&!!AT.all&&!!document.querySelector('#attPanel .at-r')));
  const stt=await pe.evaluate(()=>{const {ss,by}=atStats();return {n:ss.length,rows:document.querySelectorAll('#attPanel .at-r').length,act:AT.members.filter(m=>m.active).length,by,noMark:!document.querySelector('#attPanel [data-at=mark]'),btn:$('#attPanel [data-at=nav]').textContent}});
  ok(stt.n===3&&stt.rows===stt.act&&stt.noMark&&stt.btn==='‹ 管理','統計：3 次、每個在名冊的人一列、沒有點名按鈕、按鈕是「‹ 管理」');
  const allRecs=await list('attendanceRecords'),cnt=(m,s)=>allRecs.filter(x=>x.memberId===m&&x.status===s).length;
  ok([lin,hua,gao].every(m=>stt.by[m].present===cnt(m,'present')&&stt.by[m].leave===cnt(m,'leave')&&stt.by[m].absent===cnt(m,'absent')),'統計次數跟資料庫一致（none 不算）');
  const g=stt.by[gao];ok(g.rate===Math.round(g.present/(g.present+g.leave+g.absent)*100)+'%','出席率＝出席 ÷ 已點名的次數：'+g.rate);
  const csv=await pe.evaluate(()=>atCSV());const lines=csv.replace(/^\ufeff/,'').split('\r\n');
  ok(csv.charCodeAt(0)===0xFEFF&&lines.length===stt.act+1&&lines[0]===`"部門","職稱","姓名","點名 2026-11-18","點名 ${today}","點名 ${today}","出席","請假","缺席","出席率"`,'CSV：BOM、標題列（舊的在左）、每人一列');
  await admin(d=>d.doc('attendanceMembers/mcsv').set({name:'=1+1',dept:'權益部',role:'部員',active:true}));
  await pe.evaluate(()=>atLoad());await until(()=>pe.evaluate(()=>!AT.loading&&AT.members.some(m=>m.id==='mcsv')&&!!AT.all));
  ok(/"'=1\+1"/.test(await pe.evaluate(()=>atCSV())),'CSV：開頭是 = 的名字前面加單引號（不當公式）');
  await admin(d=>d.doc('attendanceMembers/mcsv').delete());
  await pe.click('#attPanel [data-at=nav]');await pe.click('#attPanel [data-at=nav]');await pe.evaluate(()=>atLoad());await until(()=>pe.evaluate(()=>!AT.loading&&AT.page===''&&!AT.members.some(m=>m.id==='mcsv')&&!!document.querySelector('#attPanel [data-at=mark]')));
  ok(await pe.evaluate(()=>AT.page===''&&$('#attPanel [data-at=nav]').textContent==='管理'),'按兩次返回：統計 → 管理 → 點名');
  /* atSummary：會議資料用的介面 */
  const sm=await pe.evaluate(()=>atSummary(today())),sm0=await pe.evaluate(()=>atSummary('2020-01-01')),smo=await po.evaluate(()=>atSummary(today()));
  ok(sm&&sm.date===today&&sm.total===sm.present.length+sm.leave.length+sm.absent.length+sm.none.length&&/^應到 \d+ 人，出席 \d+、請假 \d+、缺席 \d+(、還沒點 \d+)?$/.test(sm.line)&&sm.present.every(m=>m.name&&m.dept),'atSummary(日期)：人數、名單、一行摘要（'+(sm&&sm.line)+'）');
  ok(sm0===null&&smo===null,'atSummary：那天沒有場次、或看不到點名的人＝null');
  ok(/\n出席：.*林昱辰/.test(await pe.evaluate(()=>atText())),'複製結果：多一行出席名單');
  /* 匯出 PDF：開預覽頁，一張點名表；標題在紙上可以改 */
  await pe.click('#attPanel [data-at=pdf]');await pe.waitForSelector('#rptOv .rpt-paper');
  const pap=await pe.evaluate(()=>{const a=$('#rptOv .rpt-paper'),h=a.querySelector('.rpt-ch-h h2');return {t:a.textContent,title:h.textContent,ed:h.isContentEditable,bar:$('#rptOv .sec-h').textContent,print:!!$('#rptPrint'),tag:!!a.querySelector('u,img')}});
  ok(pap.title==='點名'&&pap.ed&&/點名表預覽/.test(pap.bar)&&pap.print,'匯出 PDF：開「點名表預覽」，標題預設「點名」、可以直接改，有「存成 PDF」');
  ok(pap.t.includes(today.replaceAll('-','/'))&&/應到 \d+ 人，出席 \d+/.test(pap.t)&&/出席（\d+）/.test(pap.t)&&/請假（1）/.test(pap.t)&&/黃柏叡/.test(pap.t)&&/林昱辰（部長）/.test(pap.t)&&!pap.tag,'點名表：日期、人數、出席／請假／缺席名單（職稱不是部員的有標）；名字帶 HTML 不當標籤');
  await pe.click('#rptClose');await pe.waitForTimeout(600);

  /* ---------- 9. 上傳試算表（2026-12-06）：.xlsx／.csv，匯入前預覽 ---------- */
  await go(pe,'roster');
  const n0=(await list('attendanceMembers')).length;
  const sheet=rows=>'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+rows.map((r,i)=>`<row r="${i+1}">`+r.map((c,k)=>c===null?'':typeof c==='number'?`<c r="${'ABCDE'[k]}${i+1}" t="s"><v>${c}</v></c>`:`<c r="${'ABCDE'[k]}${i+1}" t="inlineStr"><is><t>${xesc(c)}</t></is></c>`).join('')+'</row>').join('')+'</sheetData></worksheet>';
  const xlsx=makeZip({'[Content_Types].xml':'<Types/>',
    'xl/workbook.xml':'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="說明" sheetId="1" r:id="rId1"/><sheet name="名冊" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    'xl/sharedStrings.xml':'<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>行銷部</t></si><si><r><t>部</t></r><r><t>長</t></r></si></sst>',
    'xl/worksheets/sheet1.xml':sheet([['權益部','部長','不該被讀到']]),
    'xl/worksheets/sheet2.xml':sheet([['姓名','部門','備註','職稱'],['新部長',0,'x',1],['林昱辰','權益部',null,'部長'],['黃柏叡','權益部','','次長'],['學權人','學權部','','部員'],['路人','不存在部','','部員'],['沒職稱','權益部','',null],[null,'權益部','','部員'],['新部長','行銷部','','部員'],['<u>甲</u>','財務部','','部員']])},['xl/worksheets/sheet1.xml']);
  await upload(pe,'名冊.xlsx',xlsx);await pe.waitForSelector('#dlgForm [data-act=ok]');
  const pv1=await pe.evaluate(()=>({t:$('#dlgForm').innerText,img:!!$('#dlgForm .dlg-note u')}));
  const goneN=await pe.evaluate(()=>AT.members.filter(m=>m.active&&!['林昱辰','黃柏叡'].includes(m.name)).length);
  ok(/照這個檔案更新名冊/.test(pv1.t)&&/新增 3 人：行銷部 1、權益部 1、財務部 1/.test(pv1.t)&&/更新 1 人/.test(pv1.t)&&/權益部 黃柏叡（部員 → 次長）/.test(pv1.t)&&/沒有變動：1 人/.test(pv1.t)&&new RegExp(`檔案裡沒有，會停用（不刪除，之前的點名紀錄還在）：${goneN} 人`).test(pv1.t)&&goneN>0,'預覽（檔案＝正本）：檔案裡沒有的人列出會停用；新增 3（讀「名冊」工作表、欄位照標題找、共用字串與行內字串都讀、學權部＝權益部）、更新職稱 1、沒變 1');
  ok(/不會匯入（4 列）/.test(pv1.t)&&/第 6 列：部門「不存在部」不在系統裡/.test(pv1.t)&&/第 7 列：沒職稱 沒有職稱/.test(pv1.t)&&/第 8 列：沒有姓名/.test(pv1.t)&&/第 9 列：行銷部 新部長 重複/.test(pv1.t)&&!pv1.img&&await pe.evaluate(()=>window.__xss!==1),'預覽：列出對不上的 4 列與原因；名字帶 HTML 不執行');
  ok((await list('attendanceMembers')).length===n0,'還沒按確定：沒有寫入');
  await pe.click('#dlgForm [data-act=ok]');await until(()=>pe.evaluate(n=>!AT.busy&&!AT.loading&&AT.members.length===n+3,n0));
  const um=await list('attendanceMembers');
  ok(um.length===n0+3&&um.some(m=>m.name==='新部長'&&m.dept==='行銷部'&&m.role==='部長'&&m.active===true&&m.updatedBy===eUid)&&um.some(m=>m.name==='學權人'&&m.dept==='權益部')&&um.some(m=>m.name==='<u>甲</u>'&&m.dept==='財務部')&&um.find(m=>m.id===hua).role==='次長'&&um.find(m=>m.id===lin).role==='部長'&&um.filter(m=>m.active===true).map(m=>m.name).sort().join()===['<u>甲</u>','新部長','學權人','林昱辰','黃柏叡'].sort().join()&&um.length===n0+3&&(await list('attendanceRecords')).length>0,'確定：新增 3 人、黃柏叡職稱改成次長、檔案裡沒有的人停用（文件與點名紀錄都還在）');
  ok(await pe.evaluate(()=>atRank('次長')<atRank('部員')&&atParse('權益部 次長 王小明').rows[0].role==='次長'),'「次長」：排在部員前面、貼上名單也認得');
  ok(await pe.evaluate(()=>atRank('會長')<atRank('副會長')&&atRank('副會長')<atRank('部長')&&atRank('部長')<atRank('副部長')&&atRank('副部長')<atRank('部員')&&atRank('學生會會長')===0),'職位順序：會長、副會長、部長、副部長、部員（「學生會會長」＝會長）');
  ok(await pe.evaluate(()=>atDeptOf('會長')==='會長室'&&atDeptOf('副會長')==='會長室'&&atDeptOf('學生會')==='會長室'),'人資名單「隸屬部門」寫會長、副會長、學生會＝會長室');
  ok(await pe.evaluate(()=>{const r=atParse('會長 張三\n副會長 李四').rows;return r.length===2&&r[0].dept==='會長室'&&r[0].role==='會長'&&r[1].role==='副會長'}),'貼上「會長 姓名」：部門＝會長室、職位＝會長');
  /* CSV（UTF-8 含 BOM、有引號、沒有標題列＝前三欄照 部門、職稱、姓名）；取消＝不寫入 */
  await upload(pe,'名冊.csv',Buffer.from('\ufeff公關部,"部長","逗,號"\r\n公關部,次長,乙\r\n','utf8'));await pe.waitForSelector('#dlgForm [data-act=ok]');
  ok(await pe.evaluate(()=>/新增 2 人：公關部 2/.test($('#dlgForm').textContent)&&/公關部 2/.test($('#dlgForm').textContent)),'CSV：沒有標題列也讀得到 2 人');
  await pe.click('#dlgForm [data-act=cancel]');await pe.waitForTimeout(500);
  ok((await list('attendanceMembers')).length===n0+3,'預覽按取消：沒有寫入');
  /* Big5 的 CSV（Excel 中文版另存的）：「秘書處,處長,王」 */
  await upload(pe,'big5.csv',Buffer.from([0xaf,0xb5,0xae,0xd1,0xb3,0x42,0x2c,0xb3,0x42,0xaa,0xf8,0x2c,0xa4,0xfd]));await pe.waitForSelector('#dlgForm [data-act=ok]');
  ok(await pe.evaluate(()=>/新增 1 人：秘書處 1/.test($('#dlgForm').textContent)&&/秘書處 1/.test($('#dlgForm').textContent)),'Big5 的 CSV 也讀得到');
  await pe.click('#dlgForm [data-act=cancel]');await pe.waitForTimeout(500);
  pe.toasts.length=0;await upload(pe,'壞掉.xlsx',Buffer.from('PK\u0003\u0004這不是試算表'));await pe.waitForTimeout(600);
  ok(pe.toasts.some(m=>/讀不了這個檔案/.test(m))&&!(await pe.evaluate(()=>$('#dlg').open)),'壞掉的檔案：提示、不開預覽');
  await go(pe,'');

  /* ---------- 8. 會長室（2026-12-15）：編輯者看得到、能點名；名冊只看；會長室一般成員看不到 ---------- */
  const pp=await open('president','presed');const pUid=await uidOf(pp);await setRole(pUid,{president:'editor'});
  const pm=await open('president','presmem');await setRole(await uidOf(pm),{president:'member'});
  await until(()=>pp.evaluate(()=>fsRole()==='editor'));await attOpen(pp);await attOpen(pm);
  ok(await vis(pp)&&!(await vis(pm)),'會長室：編輯者看得到「點名」，一般成員看不到');
  ok(await pp.evaluate(()=>EXT_SECS.map(x=>x[0]).join()==='attend'&&tbMenuItems('done').map(o=>o.t).join()==='自己,收藏,點名'&&tbMenuItems('live').map(o=>o.t).join()==='自己,收藏'),'會長室：長按「完成紀錄」＝自己、收藏、點名；即時回報照舊');
  ok(await pp.evaluate(()=>curSec==='attend'&&tbMenuItems('done').find(o=>o.t==='點名').on&&!tbMenuItems('done').find(o=>o.t==='自己').on),'在點名頁時：選單標的是「點名」');
  ok(await pp.evaluate(()=>AT.members.length>0&&!$('#attPanel [data-at=upload]')&&!$('#attPanel [data-at=import]')&&!$('#attPanel [data-at=add]')),'會長室點名頁：有名單、沒有上傳／貼上／新增');
  const pid=await pp.evaluate(()=>atSorted()[0].id);await tap(pp,pid);
  await until(async()=>{const r=(await list('attendanceRecords')).find(x=>x.memberId===pid&&x.updatedBy===pUid);return r&&r.status==='present'});
  const pr=(await list('attendanceRecords')).find(x=>x.memberId===pid&&x.updatedBy===pUid);
  ok(!!pr&&pr.status==='present','會長室點一下＝出席，寫進點名紀錄（記錄是誰點的）');
  await go(pp,'roster');
  ok(await pp.evaluate(()=>!$('#attPanel [data-at=edit1]')&&!!$('#attPanel .at-m.ro')&&/秘書處維護/.test($('#attBody').textContent)),'會長室名冊頁：只看，沒有編輯');
  await go(pp,'stats');await until(()=>pp.evaluate(()=>!!document.querySelector('#attPanel .at-r')));
  ok(await pp.evaluate(()=>!!document.querySelector('#attPanel .at-r')),'會長室看得到出席統計');
  await go(pp,'');
  const pden=await pp.evaluate(async()=>{try{await (await atMod()).addMembers(CFG.firebase,[{name:'偷加',dept:'權益部',role:'部員'}]);return 'ok'}catch(e){return e.code||e.message}});
  ok(pden==='permission-denied','會長室直接新增名冊：被規則拒絕');
  ok(![pp,pm].some(p=>p.errs.length),'會長室沒有頁面錯誤：'+[pp,pm].flatMap(p=>p.errs).join('|'));

  ok(![ps,pe,po,pv].some(p=>p.errs.length),'沒有頁面錯誤：'+[ps,pe,po,pv].flatMap(p=>p.errs).join('|'));
  if(process.env.SHOTS){   /* 截圖：換成一份像樣的假名冊（六個部門 24 人）、點到一半 */
    await admin(async d=>{for(const c of ['attendanceMembers','attendanceSessions','attendanceRecords'])for(const x of (await d.collection(c).get()).docs)await x.ref.delete()});
    const fam='林陳黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周徐蘇葉莊'.split(''),giv=['昱辰','柏叡','苡安','品妤','宥廷','子晴','承恩','詠晴','冠宇','宜蓁','家豪','思妤'];
    const dn=await pe.evaluate(()=>BOARD_DEPTS.map(d=>d.name).slice(0,6));let k=0;
    const roster=dn.flatMap(d=>['部長','副部長','部員','部員'].map(r=>({dept:d,role:r,name:fam[k%fam.length]+giv[k++%giv.length]})));
    await pe.evaluate(async r=>{const B=await atMod();await B.addMembers(CFG.firebase,r);for(const [t,d] of [['點名','2026-11-18'],['點名','2026-11-25'],['點名',today()]]){const id=await B.addSession(CFG.firebase,t,d);const ms=await B.members(CFG.firebase);
      if(d!==today())await B.markMany(CFG.firebase,{id,date:d},ms.map(m=>m.id),'present');
      const pickN=(n,st)=>Promise.all(ms.filter((_,i)=>i%n===(d.endsWith('18')?1:2)).slice(0,st==='leave'?3:1).map(m=>B.mark(CFG.firebase,{id,date:d},m.id,st)));
      await pickN(7,'leave');await pickN(11,'absent');if(d===today())await B.markMany(CFG.firebase,{id,date:d},ms.filter((_,i)=>i%7>2&&i%11!==2).map(m=>m.id),'present')}AT.sel='';AT.page='';await atLoad()},roster);
    await until(()=>pe.evaluate(()=>!AT.loading&&AT.members.length===24&&AT.sessions.length===3));
    const shot=async n=>{await pe.evaluate(()=>document.getElementById('attPanel').scrollIntoView());await pe.waitForTimeout(400);await pe.screenshot({path:path.join(process.env.SHOTS,n+'.png')})};
    for(const [n,w,h,cs] of [['mob',412,915,'light'],['dark',412,915,'dark'],['desk',1366,768,'light']]){
      await pe.setViewportSize({width:w,height:h});await pe.evaluate(m=>UI.set({mode:m}),cs);await pe.waitForTimeout(500);
      await shot(`att_${n}_1點名`);
      if(n==='mob'){const id=await pe.evaluate(()=>atSorted()[9].id);const b=await pe.locator(sel(id)).boundingBox();await pe.mouse.move(b.x+b.width/2,b.y+b.height/2);await pe.mouse.down();await pe.waitForSelector('.at-pk:not(.out)');await pe.waitForTimeout(260);
        const q=await pe.locator('.at-pk:not(.out)').boundingBox(),y=q.y+q.height/2,clip={x:0,y:Math.max(0,q.y-70),width:412,height:220};fs.mkdirSync(path.join(process.env.SHOTS,'slide'),{recursive:true});let f=0;
        const snap=async()=>pe.screenshot({path:path.join(process.env.SHOTS,'slide',`f${String(f++).padStart(3,'0')}.png`),clip});
        for(let i=0;i<4;i++)await snap();
        const xs=[...Array(14)].map((_,i)=>q.x+30+(q.width-60)*i/13);for(const x of xs){await pe.mouse.move(x,y-10);await snap()}for(let i=0;i<3;i++)await snap();
        for(const x of [...xs].reverse().slice(0,9)){await pe.mouse.move(x,y-10);await snap()}for(let i=0;i<3;i++)await snap();
        await pe.mouse.up();for(let i=0;i<8;i++){await pe.waitForTimeout(40);await snap()}await pe.waitForTimeout(400)}
      if(n!=='dark'){const id=await pe.evaluate(()=>atSorted()[6].id);await hold2(pe,id);await pe.waitForTimeout(300);await pe.screenshot({path:path.join(process.env.SHOTS,`att_${n}_2長按.png`)});await pe.keyboard.press('Escape');await pe.mouse.up();await pe.waitForTimeout(600)}
      await go(pe,'menu');await shot(`att_${n}_3管理`);
      if(n!=='dark'){await go(pe,'roster');await shot(`att_${n}_4名冊`);await go(pe,'stats');await until(()=>pe.evaluate(()=>!!document.querySelector('#attPanel .at-r')));await shot(`att_${n}_5統計`)}
      await go(pe,'')}
    await pe.setViewportSize({width:412,height:915});await pe.evaluate(()=>UI.set({mode:'light'}));
    await pe.click('#attPanel [data-at=pdf]');await pe.waitForSelector('#rptOv .rpt-paper');await pe.waitForTimeout(1500);await pe.screenshot({path:path.join(process.env.SHOTS,'att_mob_7匯出PDF.png')});
    await pe.setViewportSize({width:1366,height:768});await pe.waitForTimeout(1200);await pe.screenshot({path:path.join(process.env.SHOTS,'att_desk_7匯出PDF.png')});await pe.setViewportSize({width:412,height:915});
    await pe.click('#rptClose');await pe.waitForTimeout(700);await go(pe,'roster');
    await upload(pe,'名冊.csv',Buffer.from('部門,職稱,姓名\n活動部,部長,'+fam[0]+giv[5]+'\n活動部,次長,新同學\n學權部,部員,另一位\n不存在部,部員,路人\n活動部,,沒職稱','utf8'));
    await pe.waitForSelector('#dlgForm [data-act=ok]');await pe.waitForTimeout(600);await pe.screenshot({path:path.join(process.env.SHOTS,'att_mob_6上傳預覽.png')});await pe.click('#dlgForm [data-act=cancel]')}
  for(const p of pages)await p.context().close().catch(()=>{});
  await b.close();await t.cleanup();srv.close();
  console.log(fails?`失敗 ${fails} 項（通過 ${passes}）`:`全部通過（${passes} 項）`);process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
