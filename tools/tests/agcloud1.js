/* 會議資料存到雲端（2026-12-25，DievE：會議資料編輯完可以直接上傳到指定的雲端位置）：Auth＋Firestore 模擬器、正式規則；Google 雲端硬碟與選取視窗用假的（不連 Google）。
   第一次貼資料夾連結 → Google 確認（真的走 Firebase 的 reauthenticateWithPopup，模擬器的帳號視窗）→ 被擋就跳選取視窗點一次 → 上傳 PDF（檔名、內容、字型）；
   再按＝更新同一個檔；另一台、另一個人看得到同一份、更新前要點選一次；改過內容狀態列會說；丟進垃圾桶、刪掉、過期、沒權限、沒開通、空間滿、沒網路、關掉視窗、換資料夾、下一場沿用資料夾、安卓 App、跳脫；
   各部門資料還沒讀完、有部門讀不到、傳上去但系統沒記成、很慢的時候又按一次只傳一份、沒有編輯權限的人看不到按鈕。
   執行（會自己開模擬器與網站）：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/agcloud1.js"
   要有 poppler（pdftotext、pdffonts）。SHOTS＝截圖資料夾（沒設就不截）。 */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const http=require('http');const os=require('os');const {execFileSync}=require('child_process');
const {createRequire}=require('module');
const ROOT=path.resolve(__dirname,'..','..');const breq=createRequire(path.join(ROOT,'backend','package.json'));
const EMU=process.env.FIRESTORE_EMULATOR_HOST,AEMU=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!EMU||!AEMU){console.error('要在模擬器裡跑（firestore＋auth），見檔頭');process.exit(1)}
const PORT=8322,BASE=`http://127.0.0.1:${PORT}`,PROJECT='demo-stustsa-board',SHOTS=process.env.SHOTS,TMP=fs.mkdtempSync(path.join(os.tmpdir(),'agcloud-'));
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Date':new Date().toUTCString()});if(q.method==='HEAD')return r.end();fs.createReadStream(p).pipe(r)});
let fails=0,passes=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(c)passes++;else fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=10000)=>{const t0=Date.now();for(;;){const v=await fn();if(v)return v;if(Date.now()-t0>ms)return v;await sleep(150)}};
const ALL=['rights','president','secretariat','marketing','finance','events','affairs','pr','works'];
const FOLDER='1AbCdEfGhIjKlMnOpQrStUvWxYz012345',FOLDER2='1ZyXwVuTsRqPoNmLkJiHgFeDcBa98765',XSS='<img src=x onerror="window.__xss=1">';
/* 假的雲端硬碟：每個人（權杖）只碰得到自己建立的、或在選取視窗點過的（跟 drive.file 一樣） */
const G={files:new Map(),calls:[],seen:{},writable:new Set([FOLDER,FOLDER2]),next:null,hold:null,n:0};   /* hold：先不回應，等它完成（很慢的上傳） */
const see=who=>G.seen[who]||(G.seen[who]=new Set());
const err=(code,reason)=>({status:code,contentType:'application/json',body:JSON.stringify({error:{code,message:reason,errors:[{domain:'global',reason,message:reason}]}})});
async function drive(r,who){
  const q=r.request(),u=new URL(q.url()),id=decodeURIComponent(u.pathname.split('/files/')[1]||''),buf=q.postDataBuffer(),bound=/boundary=(.+)$/.exec(q.headers()['content-type'])[1];
  const s=buf.toString('latin1'),parts=s.split('--'+bound),meta=JSON.parse(Buffer.from(parts[1].split('\r\n\r\n').slice(1).join('\r\n\r\n').trimEnd(),'latin1').toString('utf8')),at=s.indexOf('%PDF'),pdf=buf.subarray(at,s.lastIndexOf('\r\n--'+bound));
  const c={m:q.method(),id,meta,pdf,who,auth:q.headers().authorization,all:u.searchParams.get('supportsAllDrives')};G.calls.push(c);if(G.hold)await G.hold;
  if(G.next){const n=G.next;G.next=null;c.res=n;return n==='abort'?r.abort():r.fulfill(err(...n))}
  if(!id){const f=meta.parents[0];if(!see(who).has(f))return r.fulfill(err(404,'notFound'));if(!G.writable.has(f))return r.fulfill(err(403,'insufficientFilePermissions'));
    const x={id:'FILE_'+(++G.n)+'_'+'x'.repeat(20),name:meta.name,folder:f,pdf,trashed:false};G.files.set(x.id,x);see(who).add(x.id);return r.fulfill({contentType:'application/json',body:JSON.stringify({id:x.id,trashed:false})})}
  const x=G.files.get(id);if(!x||!see(who).has(id))return r.fulfill(err(404,'notFound'));x.pdf=pdf;x.name=meta.name;return r.fulfill({contentType:'application/json',body:JSON.stringify({id,trashed:x.trashed})});
}
/* 假的 gapi：iframes 給 Firebase 的跳出視窗用（把模擬器帳號視窗的結果轉給 SDK）；picker 畫一個小框，記下每次怎麼開 */
const GAPI=`window.gapi={load(n,o){const cb=typeof o==='function'?o:o.callback;if(n==='picker')window.google={picker:PK};setTimeout(cb,30)},iframes:{CROSS_ORIGIN_IFRAMES_FILTER:{},Iframe:function(){},getContext:()=>({open(o,cb){const el=document.createElement('iframe');el.src=o.url;el.style.display='none';document.body.append(el);const h={};
addEventListener('message',e=>{if(e.data&&e.data.__authRelay&&h.authEvent)h.authEvent({type:'authEvent',authEvent:e.data.__authRelay})});
return cb({register(n,f){h[n]=f},restyle:async()=>{},send(t,m,cb){setTimeout(()=>{try{cb([{webStorageSupport:true}])}catch(_){}},0)},ping(cb){return new Promise(r=>{el.onload=()=>{cb&&cb();r()}})}})}})}};
window.__picks=[];const PK={ViewId:{DOCS:'all',FOLDERS:'folders'},DocsViewMode:{LIST:'list'},Feature:{SUPPORT_DRIVES:'sdr'},Response:{ACTION:'action',DOCUMENTS:'docs'},Action:{PICKED:'picked',CANCEL:'cancel',ERROR:'error'},Document:{ID:'id',NAME:'name'},
DocsView:class{constructor(id){this.v={view:id}}setMode(m){this.v.mode=m;return this}setIncludeFolders(b){this.v.inc=b;return this}setSelectFolderEnabled(b){this.v.sel=b;return this}setFileIds(s){this.v.ids=s;return this}},
PickerBuilder:class{constructor(){this.o={}}addView(v){this.o.view=v.v;return this}enableFeature(f){this.o.feat=f;return this}setOAuthToken(t){this.o.tok=t;return this}setDeveloperKey(k){this.o.key=k;return this}setAppId(a){this.o.app=a;return this}setLocale(l){this.o.lang=l;return this}setTitle(t){this.o.title=t;return this}setCallback(f){this.o.cb=f;return this}
build(){const o=this.o;return{setVisible(on){if(!on){document.querySelector('#fakePick').remove();return}window.__picks.push({...o,cb:0});const d=document.createElement('div');d.className='picker-dialog';d.id='fakePick';d.style.cssText='position:fixed;z-index:1001;left:50%;top:50%;transform:translate(-50%,-50%);background:#fff;color:#111;padding:20px;border:1px solid #999';
d.innerHTML='<p></p><button id="fpOk">選取</button><button id="fpNo">取消</button>';d.firstChild.textContent=o.title;document.body.append(d);
d.querySelector('#fpOk').onclick=async()=>{const id=o.view.ids||${JSON.stringify(FOLDER)};await window.__seen(id);d.remove();o.cb({action:'picked',docs:[{id,name:window.__pickName||'115-1行政會議資料'}]})};d.querySelector('#fpNo').onclick=()=>{d.remove();o.cb({action:'cancel'})};if(window.__pickErr){window.__pickErr=false;setTimeout(()=>o.cb({action:'error'}),50)}o.cb({action:'loaded'})}}}}};`;
const GAPI_JS=GAPI+`;{const m=/[?&]onload=([^&]+)/.exec(document.currentScript.src);if(m&&window[m[1]])window[m[1]]()}`;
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
  const pages=[],STORE=fs.readFileSync(path.join(ROOT,'core/js/store.js'),'utf8')+`
;{const f=storeDeptFull;storeDeptFull=async(id,x)=>{const h=window.__hold||{};while((h.wait||[]).includes(id)&&!window.__go)await new Promise(r=>setTimeout(r,50));if((h.bad||[]).includes(id))throw Object.assign(new Error('test'),{code:'unavailable'});return f(id,x)}}`;   /* window.__hold＝{wait 等 __go 才回來的部門, bad 讀不到的部門} */
  const open=async(sub,o={})=>{
    const ctx=await b.newContext({viewport:o.vp||{width:1366,height:768},hasTouch:!!o.touch,isMobile:!!o.touch,serviceWorkers:'block',timezoneId:'Asia/Taipei',deviceScaleFactor:SHOTS?2:1});
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await ctx.route('https://www.gstatic.com/firebasejs/**',r=>{const f=path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop());r.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')})});
    await ctx.route('https://api.github.com/**',r=>r.fulfill({status:404,body:'{}'}));
    await ctx.route('https://apis.google.com/js/api.js*',r=>r.fulfill({contentType:'text/javascript',body:GAPI_JS}));
    await ctx.route('https://www.googleapis.com/upload/drive/**',r=>drive(r,sub));
    await ctx.route(/unpkg\.com|fonts\.gstatic\.com/,r=>r.fulfill({contentType:'text/plain',body:''}));
    await ctx.route(`http://${AEMU}/emulator/auth/iframe*`,r=>r.fulfill({contentType:'text/html',body:"<script>addEventListener('message',e=>{if(e.data&&e.data.data&&e.data.data.authEvent)parent.postMessage({__authRelay:e.data.data.authEvent},'*')})</script>"}));
    await ctx.route(`${BASE}/dept/config.js*`,r=>{let s=cfgSrc;for(const x of ALL)s=s.replace(new RegExp(`(\\{ id: "${x}",[^\\n]*?)( \\},?\\n)`),`$1, source: "firestore"$2`);
      s=s.replace(/firebase: \{[^}]*\}/,`firebase: { apiKey: "demo-key", authDomain: "demo.test", projectId: "${PROJECT}", appId: "1:777:web:abc", emulator: { host: "${h}", port: ${pt}, auth: "http://${AEMU}" } }`);
      r.fulfill({contentType:'text/javascript',body:s})});
    await ctx.route(`${BASE}/core/js/store.js*`,r=>r.fulfill({contentType:'text/javascript',body:STORE}));if(o.hold)await ctx.addInitScript(h=>{window.__hold=h},o.hold);
    const p=await ctx.newPage();p.sub=sub;p.errs=[];p.toasts=[];p.cons=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p.cons.push(m.text())});
    await p.exposeFunction('__toast',m=>{if(p.toasts[p.toasts.length-1]!==m)p.toasts.push(m)});await p.exposeFunction('__seen',id=>{see(sub).add(id)});
    await p.addInitScript(()=>{new MutationObserver(()=>{const t=document.querySelector('#toast');if(t&&t.textContent)window.__toast(t.textContent)}).observe(document,{subtree:true,childList:true,characterData:true})});
    await p.goto(`${BASE}/index.html?d=secretariat`);
    await p.waitForFunction(()=>typeof state!=='undefined'&&document.querySelector('#events'),null,{timeout:15000});
    if(!sub){await p.waitForFunction(()=>storeFsBase,null,{timeout:15000});pages.push(p);return p}   /* 沒登入 */
    await p.evaluate(async sub=>{const m=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js');
      await m.signInWithCredential(m.getAuth(),m.GoogleAuthProvider.credential(JSON.stringify({sub,email:`${sub}@example.test`,email_verified:true,name:`${sub} 同學`})))},sub);
    await p.waitForFunction(()=>acct.user&&acct.roles!==undefined&&storeFsBase,null,{timeout:15000});
    pages.push(p);return p};
  const setRole=(uid,depts,sup=false)=>admin(d=>d.doc(`roles/${uid}`).set({super:sup,depts,rev:1,lastVia:'manual',lastRef:'bootstrap',updatedAt:TS.now(),updatedBy:'su'}));
  const uidOf=p=>p.evaluate(()=>acct.user.uid);
  const read=async q=>{let v;await admin(async d=>{v=(await d.doc(q).get()).data()});return v};
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(new Date());
  const go=async p=>{await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(300);await p.evaluate(()=>mtLoadAll(true));await until(()=>p.evaluate(()=>!MT.loading&&MT.depts.size>3),15000);
    await p.evaluate(()=>{openAgenda('agenda')});await until(()=>p.evaluate(()=>!$('#agOv').hidden&&AG.wDate));await p.waitForTimeout(500)};
  const typ=async(p,dept,txt)=>{await p.evaluate(d=>agSelect(d,false),dept);await p.waitForSelector('#agTx');await p.fill('#agTx',txt);await p.evaluate(()=>document.activeElement.blur());await p.waitForTimeout(150)};
  const btn=p=>p.evaluate(()=>({t:$('#agDrive').textContent,hid:$('#agDrive').hidden,dis:$('#agDrive').disabled,st:$('#agDs').hidden?'':$('#agDs').innerText.replace(/\s+/g,' ').trim(),links:[...$('#agDs').querySelectorAll('a')].map(a=>a.href)}));
  const dlg=p=>p.evaluate(()=>{const d=$('#dlg');return d&&d.open&&!d._fade?d.innerText.replace(/\s+/g,' ').trim():''});
  const act=async(p,a)=>{await p.click(`#dlgForm [data-act=${a}]`);await until(async()=>!(await dlg(p)),4000)};
  const last=()=>G.calls[G.calls.length-1],ag=async(d=today)=>{const x=await read(`meetingMinutes/${d}`);return x&&x.agenda};
  const idle=p=>until(()=>p.evaluate(()=>!agCloudOn&&!AG.busy&&!Busy.n),15000);
  const fakeTok=p=>p.evaluate(async()=>{const A=await acctLoad();window.__asks=[];A.driveToken=async again=>{window.__asks.push(!!again);return window.__tok||{tok:'tok-'+acct.user.email.split('@')[0]}}});
  const shot=async(p,n)=>{if(SHOTS){await p.waitForTimeout(700);await p.screenshot({path:path.join(SHOTS,`agcloud_${n}.png`)})}};
  const pdfOf=(pdf,n)=>{const f=path.join(TMP,n+'.pdf');fs.writeFileSync(f,pdf);return {text:execFileSync('pdftotext',['-layout',f,'-']).toString(),fonts:execFileSync('pdffonts',[f]).toString().split('\n').slice(2).filter(Boolean),info:execFileSync('pdfinfo',[f]).toString(),f}};

  const pa=await open('seca');await setRole(await uidOf(pa),{secretariat:'editor'});
  const pb=await open('secb',{vp:{width:360,height:740},touch:true});await setRole(await uidOf(pb),{secretariat:'editor'});
  const po=await open('other');await setRole(await uidOf(po),{rights:'editor'});
  for(const p of [pa,pb,po])await until(()=>p.evaluate(()=>fsRole()!==undefined&&acct.roles!==undefined));
  await go(pa);

  /* 1. 還沒選過資料夾：有按鈕、沒有雲端那一行；按了先問資料夾 */
  let s=await btn(pa);ok(!s.hid&&!s.dis&&s.t==='存到雲端'&&s.st==='','還沒存過：標題列有「存到雲端」，狀態列沒有雲端那一行 '+JSON.stringify(s));
  await typ(pa,'rights','權益部\n    （一）完成事項\n        1. 雲端測試的內容ＡＢＣ');
  await pa.click('#agDrive');await until(()=>dlg(pa));
  ok(/存到哪個雲端資料夾/.test(await dlg(pa)),'第一次：跳出「存到哪個雲端資料夾？」');await shot(pa,'1_ask');
  await pa.fill('#dlgForm [name=url]','https://example.com/abc');await pa.click('#dlgForm [data-act=ok]');await pa.waitForTimeout(400);
  ok(/貼上雲端硬碟資料夾的連結/.test(await dlg(pa))&&!G.calls.length,'貼錯連結：視窗裡寫原因、不關掉');
  /* 2. 真的走 Firebase 的重新確認（模擬器的帳號視窗） */
  await pa.fill('#dlgForm [name=url]',`https://drive.google.com/drive/folders/${FOLDER}?usp=sharing`);
  const [pop]=await Promise.all([pa.waitForEvent('popup',{timeout:15000}),pa.click('#dlgForm [data-act=ok]')]);
  await pop.waitForLoadState();const pu=new URL(pop.url());
  ok(/(^|,)https:\/\/www\.googleapis\.com\/auth\/drive\.file(,|$)/.test(pu.searchParams.get('scopes'))&&/reauthViaPopup/.test(pu.searchParams.get('authType')),'Google 視窗要求的權限只多 drive.file、用重新確認（登入狀態不變） '+pu.searchParams.get('scopes'));
  ok(JSON.parse(pu.searchParams.get('customParameters')||'{}').login_hint==='seca@example.test','Google 視窗直接帶登入中的帳號');
  await pop.locator('.js-reuse-account',{hasText:'seca@example.test'}).click();
  /* 3. Google 還沒讓這個網站碰這個資料夾：跳選取視窗點一次，再傳 */
  await pa.waitForSelector('#fakePick',{timeout:20000});const k1=await pa.evaluate(()=>window.__picks[0]);
  ok(k1.view.ids===FOLDER&&k1.view.sel===true&&k1.view.view==='folders'&&k1.app==='777'&&k1.key==='demo-key'&&k1.lang==='zh-TW','被 Google 擋下：選取視窗只列那一個資料夾 '+k1.title);
  ok(await pa.evaluate(()=>{const r=$('#fpOk').getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return e&&e.id==='fpOk'}),'選取視窗在最上面、點得到（沒有被「處理中」蓋住）');
  await shot(pa,'2_pick');await pa.click('#fpOk');await idle(pa);
  let a=await ag(),f=G.files.get(a.drive&&a.drive.id);
  ok(G.files.size===1&&f&&f.folder===FOLDER,'PDF 放進指定的資料夾，只有一個檔');
  ok(/^【.+｜會議資料】 南臺科大學生會 STUSTSA\.pdf$/.test(f.name),'檔名照秘書處的規定 '+f.name);
  ok(a.drive.folder===FOLDER&&a.drive.folderName==='115-1行政會議資料'&&a.drive.uid===await uidOf(pa)&&/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(a.drive.at)&&a.drive.sig&&a.items.some(i=>/雲端測試的內容/.test(i.text)),'會議資料先存進系統，雲端的檔案記在同一份裡 '+JSON.stringify({...a.drive,uid:'…'}));
  ok(last().all==='true'&&/^Bearer .+/.test(last().auth)&&last().meta.mimeType==='application/pdf','上傳請求：帶權杖、PDF、支援共用雲端硬碟');
  const P1=pdfOf(f.pdf,'first');
  ok(/雲端測試的內容/.test(P1.text.replace(/\s/g,''))&&/機密|會議資料/.test(P1.text)&&/- *2 *-/.test(P1.text),'PDF 的字選得到、找得到（權益部那段、頁首、頁碼）');
  ok(P1.fonts.length>=2&&P1.fonts.every(x=>/TrueType/.test(x)&&/yes +yes +yes/.test(x)),'PDF 的字型是 TrueType、有嵌入、可複製（不是 Type 3，iPhone 不會閃） '+P1.fonts.map(x=>x.slice(0,24).trim()).join('、'));
  s=await btn(pa);ok(s.t==='更新雲端'&&s.st==='雲端已是最新 開啟 換資料夾'&&s.links[0]===`https://drive.google.com/file/d/${f.id}/view`,'存好後：按鈕變「更新雲端」，狀態列寫最新、有「開啟」 '+s.st);
  ok(pa.toasts.some(x=>x==='已存到雲端「115-1行政會議資料」'),'提示「已存到雲端」 '+pa.toasts.slice(-1));await shot(pa,'3_done');
  ok(await pa.evaluate(()=>acct.user.email)==='seca@example.test'&&!(await pa.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]))).includes('FakeAccessToken'),'登入的帳號沒變；雲端權杖沒有存在這台裝置');

  /* 4. 再按一次＝更新同一個檔，一小時內不再跳 Google 視窗 */
  await typ(pa,'marketing','行銷部\n    （一）完成事項\n        1. 第二版才有的字');await until(async()=>/^雲端是 .+之後有改過/.test((s=await btn(pa)).st),3000);ok(/^雲端是 \d\d-\d\d \d\d:\d\d 的，之後有改過/.test(s.st),'改過內容：狀態列寫雲端是哪個時間的 '+s.st);await shot(pa,'4_old');
  let pops=0;pa.on('popup',()=>pops++);const n4=G.calls.length;await pa.click('#agDrive');await pa.waitForTimeout(200);await idle(pa);
  ok(G.files.size===1&&G.calls.length===n4+1&&last().m==='PATCH'&&last().id===f.id&&pops===0&&/第二版才有的字/.test(pdfOf(f.pdf,'second').text.replace(/\s/g,'')),'再按一次：換掉同一個檔的內容，不用再確認 Google');
  s=await btn(pa);ok(/^雲端已是最新/.test(s.st)&&pa.toasts.includes('雲端的檔案已更新'),'更新完狀態列回到「雲端已是最新」');

  /* 5. 另一個人、手機：看得到同一份；別人存的檔要點選一次才能更新 */
  await go(pb);await fakeTok(pb);s=await btn(pb);ok(s.t==='更新雲端'&&/^雲端已是最新/.test(s.st),'另一個秘書處編輯者（手機）：看到同一份雲端檔 '+s.st);
  {const r=await pb.evaluate(()=>{const b=[...document.querySelectorAll('#agOv .anim-ctl button')].filter(x=>x.getClientRects().length),q=b.map(x=>x.getBoundingClientRect());return {n:b.length,rows:new Set(q.map(x=>Math.round(x.top))).size,l:Math.min(...q.map(x=>x.left)),r:Math.max(...q.map(x=>x.right)),clip:b.filter(x=>x.scrollWidth>x.clientWidth).map(x=>x.textContent),h:Math.min(...q.map(x=>x.height))}});
    ok(r.n===5&&r.rows===1&&r.l>=0&&r.r<=360&&!r.clip.length,'手機 360 寬：五顆按鈕一整列、字沒被切 '+JSON.stringify(r))}
  await shot(pb,'5_phone');if(SHOTS){await pb.evaluate(()=>$('#agDs').scrollIntoView({block:'end'}));await shot(pb,'5_phone_foot');for(const [w,h] of [[412,915],[320,640]]){await pb.setViewportSize({width:w,height:h});await shot(pb,'5_phone_'+w)}await pb.setViewportSize({width:360,height:740});await pa.setViewportSize({width:1920,height:1080});await shot(pa,'5_1920');await pa.emulateMedia({colorScheme:'dark'});await shot(pa,'5_1920_dark');await pa.emulateMedia({colorScheme:'light'});await pa.setViewportSize({width:1000,height:700});await shot(pa,'5_1000');await pa.setViewportSize({width:1366,height:768})}
  await typ(pb,'finance','財務部\n    （一）完成事項\n        1. 手機改的字');ok(await until(async()=>/^雲端是 .+之後有改過/.test((await btn(pa)).st)),'手機改了：電腦那邊的狀態列也變成「之後有改過」');
  await pb.click('#agDrive');await pb.waitForSelector('#fakePick',{timeout:15000});const k5=await pb.evaluate(()=>window.__picks[0]);
  ok(k5.view.ids===f.id&&k5.view.view==='all','別人存的檔：選取視窗只列那一個檔案');await pb.tap('#fpOk');await idle(pb);
  a=await ag();ok(G.files.size===1&&a.drive.id===f.id&&a.drive.sig===await pb.evaluate(()=>agPaperSig())&&a.drive.uid===await uidOf(pa)&&/手機改的字/.test(pdfOf(f.pdf,'third').text.replace(/\s/g,'')),'點過之後更新同一個檔（沒有多一份）');
  ok(await until(async()=>/^雲端已是最新/.test((await btn(pa)).st)),'電腦那邊不用重新整理就看到「雲端已是最新」');
  {const [x,y]=[pdfOf(last().pdf,'phone'),P1];ok(/595\.32 x 841\.92/.test(x.info)&&/595\.32 x 841\.92/.test(y.info)&&x.fonts.length===y.fonts.length,'手機做出來的 PDF 也是 A4、同樣的字型')}
  /* 6. 別人存的檔不選：可以另存一份，或什麼都不做 */
  await typ(pa,'pr','公關部\n    （一）完成事項\n        1. x');await until(async()=>/x/.test(await pb.evaluate(()=>agItemOf('pr').text)));see('secb').delete(f.id);
  await pb.click('#agDrive');await pb.waitForSelector('#fakePick');await pb.tap('#fpNo');await until(()=>dlg(pb));ok(/另存一份新的？/.test(await dlg(pb)),'選取視窗關掉：問要不要另存一份新的');
  const n6=G.calls.length;await act(pb,'cancel');await idle(pb);ok(G.calls.length===n6&&(await ag()).drive.id===f.id&&pb.toasts.includes('還沒存到雲端'),'選取消：雲端與記錄都不動');

  /* 7. 各種沒存成的情況：說清楚原因，內容留著 */
  await fakeTok(pa);await typ(pa,'works','工務部\n    （一）完成事項\n        1. 錯誤測試');
  const tryErr=async(set,re,m,alt)=>{await set();await pa.evaluate(()=>{window.__asks=[]});await pa.click('#agDrive');await until(async()=>await dlg(pa)||!(await pa.evaluate(()=>agCloudOn)),15000);const x=await dlg(pa);
    const altT=await pa.evaluate(()=>{const b=document.querySelector('#dlg[open] [data-act=alt]');return b?b.textContent:''});ok(re.test(x)&&altT===(alt||''),m+'：'+x.slice(0,60));if(x)await act(pa,'cancel');await idle(pa)};
  const drv0=JSON.stringify((await ag()).drive);
  await tryErr(async()=>{G.next=[403,'accessNotConfigured']},/雲端硬碟還沒開通/,'主控台還沒打開 Drive API');
  await tryErr(async()=>{G.next=[403,'insufficientFilePermissions']},/不能寫進這個資料夾.*加成編輯者/,'沒有資料夾的編輯權限','換資料夾');
  await tryErr(async()=>{G.next=[403,'storageQuotaExceeded']},/空間滿了/,'雲端空間滿');
  await tryErr(async()=>{G.next=[503,'backendError']},/忙線中/,'Google 忙線');
  await tryErr(async()=>{G.next='abort'},/沒有連上網路/,'傳到一半斷線');
  await tryErr(async()=>{await pa.context().setOffline(true)},/沒有連上網路/,'沒有網路（不會先問 Google）');ok((await pa.evaluate(()=>window.__asks.length))===0,'沒有網路時不跳 Google 視窗');await pa.context().setOffline(false);await sleep(300);
  await tryErr(async()=>{G.next=[401,'authError']},/過期了，再按一次/,'權杖過期');
  await tryErr(async()=>{await pa.evaluate(()=>{window.__tok={err:'auth/popup-blocked'}})},/允許這個網站開啟跳出式視窗/,'瀏覽器擋住 Google 視窗');
  await tryErr(async()=>{await pa.evaluate(()=>{window.__tok={err:'auth/user-mismatch'}})},/同一個 Google 帳號/,'選了別的帳號');
  {pa.toasts.length=0;await pa.evaluate(()=>{window.__tok={err:'auth/popup-closed-by-user'}});await pa.click('#agDrive');await until(async()=>pa.toasts.length);await idle(pa);ok(!(await dlg(pa))&&pa.toasts.includes('還沒存到雲端'),'自己關掉 Google 視窗：只有短提示');await pa.evaluate(()=>{window.__tok=null})}
  await tryErr(async()=>{G.next=[403,'insufficientPermissions']},/要打勾才能存/,'Google 視窗沒有打勾');
  ok(JSON.stringify((await ag()).drive)===drv0&&/錯誤測試/.test((await ag()).items.find(i=>i.dept==='works').text),'沒存成時：雲端記錄不變，系統裡的內容照樣存好');
  await pa.evaluate(()=>{window.__asks=[]});await pa.click('#agDrive');await idle(pa);ok((await pa.evaluate(()=>window.__asks))[0]===true&&G.files.size===1&&/^雲端已是最新/.test((await btn(pa)).st),'再按一次就好：Google 重新問那一項，更新同一個檔');

  /* 等 Google 視窗的時候：頁面不鎖住；再按一次＝重新開視窗，舊的那一次安靜收掉 */
  G.next=[401,'authError'];await pa.click('#agDrive');await until(()=>dlg(pa));await act(pa,'cancel');await idle(pa);
  {await pa.evaluate(async()=>{const A=await acctLoad();window.__old=A.driveToken;window.__wait=[];A.driveToken=()=>new Promise(r=>window.__wait.push(r))});const n=G.calls.length;pa.toasts.length=0;await pa.click('#agDrive');await until(()=>pa.evaluate(()=>window.__wait.length===1));await pa.waitForTimeout(600);
    ok(await pa.evaluate(()=>!Busy.n&&!$('#agDrive').disabled),'等 Google 視窗時頁面照樣能用，不蓋「處理中」');await pa.click('#agDrive');await until(()=>pa.evaluate(()=>window.__wait.length===2));await pa.evaluate(()=>window.__wait[0]({err:'auth/cancelled-popup-request'}));await pa.waitForTimeout(500);
    const quiet=[await dlg(pa),pa.toasts.includes('還沒存到雲端'),G.calls.length-n].join('|');await pa.evaluate(()=>window.__wait[1]({tok:'tok-seca'}));await idle(pa);ok(quiet==='|false|0'&&G.calls.length===n+1&&last().m==='PATCH','等的時候再按一次：重新開視窗，只傳一次、不跳多餘的提示 '+JSON.stringify([quiet,G.calls.length-n,last().m]));
    /* 等的時候切到別場：不能把那一場傳上去 */
    G.next=[401,'authError'];await pa.click('#agDrive');await until(()=>dlg(pa));await act(pa,'cancel');await idle(pa);const n2=G.calls.length;pa.toasts.length=0;await pa.click('#agDrive');await until(()=>pa.evaluate(()=>window.__wait.length===3));
    await pa.evaluate(()=>{AG.doc=agDraftOf(addDays(today(),14));renderAgenda()});await pa.evaluate(()=>window.__wait[2]({tok:'tok-seca'}));await until(()=>pa.toasts.includes('還沒存到雲端'));await pa.waitForTimeout(400);ok(G.calls.length===n2&&!(await pa.evaluate(()=>state.agendas.some(a=>a.date===addDays(today(),14)))),'等的時候切到別場會議：不把那一場存起來、傳上去');
    await pa.click('#agLeft .ag-mb');await pa.click('[data-md-pick=""]');await pa.evaluate(async()=>{(await acctLoad()).driveToken=window.__old})}

  /* 各部門的資料還在讀就按：等讀完才做 PDF；有部門讀不到就不傳（不能用少了部門的檔蓋掉雲端的） */
  {const NAMES=['秘書處','權益部','行銷部','財務部','活動部','社務部','公關部','工務部'],lack=pdf=>{const x=pdfOf(pdf,'dept').text.replace(/\s/g,'');return NAMES.filter(n=>x.split(n).length<3)},secs=()=>pc.evaluate(()=>document.querySelectorAll('#agDoc .md-sec[data-md]:not([data-md="_trk"])').length);
    const pc=await open('seca',{hold:{wait:['affairs','pr','works']}});await fakeTok(pc);const n=G.calls.length,id=(await ag()).drive.id;
    await pc.evaluate(()=>{setSection('agenda',{instant:true});openAgenda('agenda')});await until(()=>pc.evaluate(()=>!$('#agOv').hidden&&!$('#agDrive').hidden&&!$('#agDrive').disabled&&$('#agDrive').textContent==='更新雲端'));
    const early=await secs();await pc.click('#agDrive');await pc.waitForTimeout(1500);const held=G.calls.length===n&&await pc.evaluate(()=>MT.loading&&Busy.n===1);await pc.evaluate(()=>{window.__go=true});await idle(pc);
    ok(early<8&&held&&G.calls.length===n+1&&last().m==='PATCH'&&last().id===id&&!lack(last().pdf).length&&await secs()===8,'一打開就按、有三個部門還沒讀完：等讀完才傳，八個部門都在 '+JSON.stringify([early,held,G.calls.length-n,lack(last().pdf)]));
    ok(/^雲端已是最新/.test((await btn(pc)).st),'等讀完才傳的那一份：狀態列寫「雲端已是最新」 '+(await btn(pc)).st);
    await pc.evaluate(()=>{window.__hold={bad:['works']};MT.at=0;return mtLoadAll()});s=await btn(pc);ok(await secs()===8&&/^雲端是 \d\d-\d\d \d\d:\d\d 的 開啟 換資料夾$/.test(s.st),'重讀時有部門讀不到：紙上留著上一次讀到的，狀態列只寫雲端是哪個時間的，不說「已是最新」「之後有改過」 '+s.st);
    const n2=G.calls.length;await pc.click('#agDrive');await until(()=>dlg(pc));const x=await dlg(pc);await shot(pc,'8_dept');ok(/^還沒存到雲端 讀不到工務部最新的資料.*是舊的內容.*再按一次/.test(x)&&G.calls.length===n2,'有部門讀不到：不傳，說是哪個部門、怎麼辦 '+x);await act(pc,'cancel');await idle(pc);
    await pc.evaluate(()=>{window.__hold={bad:['president']}});await pc.click('#agDrive');await idle(pc);ok(!(await dlg(pc))&&G.calls.length===n2+1&&last().id===id&&!lack(last().pdf).length&&/錯誤測試/.test(pdfOf(last().pdf,'dept').text.replace(/\s/g,'')),'再按一次：重新讀到了就傳，八個部門都在；會長室不用報告，讀不到也不擋 '+(await dlg(pc)));
    ok(await pc.evaluate(()=>{AG.doc.pres=true;const a=agMiss().join();delete AG.doc.pres;return a+'|'+agMiss().join()})==='會長室|','會長室要報告的時候，讀不到會長室也算');await pc.context().close()}

  /* 檔案傳上去了、系統沒記成：說清楚；再按一次補記，不多一份 */
  {const d=await pa.evaluate(()=>addDays(today(),21)),n=G.files.size;await pa.evaluate(async d=>{AG.doc=agDraftOf(d);renderAgenda();agItemOf('rights').text='權益部';const W=await storeWriteGet(),f=W.saveAgenda;let k=0;W.saveAgenda=(...a)=>++k===2?(W.saveAgenda=f,Promise.reject(Object.assign(new Error('test'),{code:'unavailable'}))):f(...a)},d);pa.toasts.length=0;
    await pa.click('#agDrive');await until(()=>dlg(pa));const x=await dlg(pa);await shot(pa,'8_keep');ok(/^檔案已在雲端，但系統沒記下來 再按一次「更新雲端」/.test(x)&&!pa.toasts.some(t=>/^已存到雲端/.test(t))&&G.files.size===n+1&&(await ag(d))&&!(await ag(d)).drive,'傳上去但系統沒記成：說清楚，不說「已存到雲端」 '+x);await act(pa,'cancel');await idle(pa);
    const id=last().m==='POST'&&[...G.files.keys()].pop();ok((await btn(pa)).t==='更新雲端','按鈕是「更新雲端」');await pa.click('#agDrive');await idle(pa);ok(last().m==='PATCH'&&last().id===id&&G.files.size===n+1&&(await ag(d)).drive.id===id,'再按一次：更新同一個檔並記下來，沒有多一份');
    await admin(D=>D.doc(`meetingMinutes/${d}`).delete());G.files.delete(id);await pa.evaluate(d=>{state.agendas=state.agendas.filter(a=>a.date!==d)},d);await pa.click('#agLeft .ag-mb');await pa.click('[data-md-pick=""]')}

  /* 很慢的時候按了「先關掉」又再按一次（讀部門、上傳兩段都試）：前一次還在跑，不重新開始，雲端只有一份 */
  const fresh=async n=>{const d=await pa.evaluate(n=>{const d=addDays(today(),n);AG.doc=agDraftOf(d);renderAgenda();agItemOf('rights').text='權益部';return d},n);pa.toasts.length=0;return d},
    clean=async d=>{const x=await ag(d);await admin(D=>D.doc(`meetingMinutes/${d}`).delete());G.files.delete(x&&x.drive&&x.drive.id);await pa.evaluate(d=>{state.agendas=state.agendas.filter(a=>a.date!==d)},d);await pa.click('#agLeft .ag-mb');await pa.click('[data-md-pick=""]')};
  {await pa.evaluate(()=>{window.__hold={wait:['works']};window.__go=false;MT.at=0;mtLoadAll()});const d=await fresh(28),n=G.calls.length,m=G.files.size;let free;G.hold=new Promise(r=>free=r);
    const again=async()=>{await until(()=>pa.evaluate(()=>Busy.n===1));pa.toasts.length=0;await pa.evaluate(()=>$('#busy .busy-x').click());await pa.click('#agDrive');await pa.waitForTimeout(400);return [pa.toasts.slice(-1)[0],G.calls.length-n].join('|')};   /* 只看最後一則：前一則收掉時也會記到 */
    await pa.click('#agDrive');const r1=await again();await pa.evaluate(()=>{window.__go=true});await until(()=>G.calls.length>n);const r2=await again();free();G.hold=null;await idle(pa);await pa.waitForTimeout(300);
    ok(r1==='還在存到雲端，請等一下|0'&&r2==='還在存到雲端，請等一下|1','很慢、按了「先關掉」又再按「存到雲端」：說還在存，不重新開始 '+JSON.stringify([r1,r2]));
    ok(G.calls.length===n+1&&last().m==='POST'&&G.files.size===m+1&&(await ag(d)).drive.id===[...G.files.keys()].pop()&&pa.toasts.some(t=>/^已存到雲端/.test(t)),'前一次照樣跑完：只傳一次、雲端只有一份，也記下來了 '+JSON.stringify([G.calls.length-n,G.files.size-m,pa.toasts]));await clean(d)}
  /* Google 的選取視窗開著的時候又按一次：由新的那一次接手，舊的視窗再點也不傳 */
  {const d=await fresh(29),n=G.calls.length,m=G.files.size,pks=()=>pa.evaluate(()=>document.querySelectorAll('#fakePick').length),tap=i=>pa.evaluate(i=>document.querySelectorAll('#fakePick')[i].querySelector('#fpOk').click(),i);see('seca').delete(FOLDER);
    await pa.click('#agDrive');await until(async()=>await pks()===1);await pa.evaluate(()=>{agCloud()});await until(async()=>await pks()===2);await tap(1);await idle(pa);const k=[G.calls.length-n,G.files.size-m];await tap(0);await pa.waitForTimeout(800);
    ok(k.join()==='3,1'&&G.calls.length===n+3&&G.files.size===m+1&&!(await dlg(pa)),'選取視窗開著時又按一次：由新的那一次傳，舊的視窗再點也不傳 '+JSON.stringify([k,G.calls.length-n,G.files.size-m]));await clean(d)}

  /* 8. 檔案被丟進垃圾桶、刪掉：另存一份新的 */
  f.trashed=true;await pa.click('#agDrive');await idle(pa);a=await ag();const f2=G.files.get(a.drive.id);ok(f2&&f2.id!==f.id&&f2.folder===FOLDER&&G.files.size===2,'雲端的檔在垃圾桶：另存一份新的');
  G.files.delete(f2.id);const pk=await pa.evaluate(()=>window.__picks.length);await pa.click('#agDrive');await idle(pa);a=await ag();ok(a.drive.id!==f2.id&&G.files.has(a.drive.id)&&await pa.evaluate(()=>window.__picks.length)===pk,'自己存的檔被刪掉：直接另存一份，不多問');

  /* 9. 換資料夾；下一場沿用 */
  await pa.click('[data-ag-folder]');await until(()=>dlg(pa));await pa.fill('#dlgForm [name=url]',`https://drive.google.com/drive/folders/${FOLDER2}`);await pa.click('#dlgForm [data-act=ok]');await pa.waitForSelector('#fakePick');const n8=G.files.size;await pa.click('#fpNo');await until(()=>dlg(pa));
  ok(/要在 Google 的視窗點選那個資料夾才能存.*加成編輯者/.test(await dlg(pa))&&await pa.evaluate(()=>$('#dlg [data-act=alt]').textContent)==='換資料夾','選取視窗沒點資料夾就關掉：說明原因，可以換資料夾');await shot(pa,'6_none');await act(pa,'cancel');await idle(pa);ok(G.files.size===n8&&(await ag()).drive.folder===FOLDER,'沒有存、原本的記錄不變');
  await pa.click('[data-ag-folder]');await until(()=>dlg(pa));await pa.fill('#dlgForm [name=url]',`https://drive.google.com/open?id=${FOLDER2}`);await pa.evaluate(x=>{window.__pickName='新資料夾'+x},XSS);await pa.click('#dlgForm [data-act=ok]');await pa.waitForSelector('#fakePick');await pa.click('#fpOk');await idle(pa);
  a=await ag();ok(a.drive.folder===FOLDER2&&G.files.get(a.drive.id).folder===FOLDER2,'換資料夾：新的一份存進新資料夾');
  const next=await pa.evaluate(()=>addDays(today(),7));await pa.evaluate(d=>agDateTo(d),next);await pa.waitForTimeout(400);s=await btn(pa);
  ok(s.t==='存到雲端'&&/^雲端資料夾 新資料夾/.test(s.st)&&s.links[0]===`https://drive.google.com/drive/folders/${FOLDER2}`,'下一場還沒存過：按鈕是「存到雲端」，狀態列寫會放進哪個資料夾 '+s.st);await shot(pa,'6_next');
  const n9=G.files.size;await pa.click('#agDrive');await idle(pa);const a9=await ag(next);ok(!(await dlg(pa))&&G.files.size===n9+1&&a9&&a9.drive.folder===FOLDER2&&a9.drive.id!==a.drive.id&&(await ag()).drive.id===a.drive.id,'下一場：不用再選資料夾，另存成新的一份，上一場的不動');
  ok((await pa.evaluate(()=>window.__xss))===undefined&&!(await pa.evaluate(()=>!!$('#agDs img'))),'資料夾名稱裡的 HTML 有跳脫');

  await pa.click('[data-ag-folder]');await until(()=>dlg(pa));await pa.fill('#dlgForm [name=url]',`https://drive.google.com/drive/folders/${FOLDER2}`);const n10=G.files.size;await act(pa,'ok');await idle(pa);ok(G.files.size===n10&&/^新資料夾/.test((await ag(next)).drive.folderName),'「換資料夾」貼的是同一個：更新同一個檔，資料夾名稱還在');

  /* 10. 從雲端硬碟選（不貼連結） */
  await pa.evaluate(()=>{window.__pickName=''});await pa.click('[data-ag-folder]');await until(()=>dlg(pa));await act(pa,'alt');await pa.waitForSelector('#fakePick');{const k=await pa.evaluate(()=>window.__picks[window.__picks.length-1]);ok(!k.view.ids&&k.view.view==='folders'&&k.title==='選要存放的資料夾','「從雲端硬碟選」：列出資料夾')}
  await pa.click('#fpNo');await idle(pa);ok((await ag(next)).drive.folder===FOLDER2,'選到一半關掉：不改');
  await pa.evaluate(()=>{window.__pickErr=true});await pa.click('[data-ag-folder]');await until(()=>dlg(pa));await act(pa,'alt');await until(async()=>/選取視窗打不開/.test(await dlg(pa)));ok(/選取視窗打不開/.test(await dlg(pa))&&!(await pa.$('#fakePick')),'選取視窗出錯：收掉並說明');await act(pa,'cancel');await idle(pa);

  /* 權杖跟著帳號：換人登入就要重新確認 */
  {const r=await pa.evaluate(async()=>{const me=acct.user,n=()=>window.__asks.length;window.__asks=[];await Drive.token();const a=n();acct.user={...me,uid:'someone'};await Drive.token();const b=n();acct.user=me;await Drive.token();return [a,b,n()]});ok(r.join()==='0,1,2','雲端權杖只給確認過的那個帳號用，換人登入要重新確認 '+r)}

  /* 11. 沒有權限的人看不到；安卓 App */
  await po.evaluate(()=>setSection('agenda',{instant:true}));await po.waitForTimeout(400);await po.evaluate(()=>{openAgenda('agenda')});await until(()=>po.evaluate(()=>!$('#agOv').hidden),4000);await po.waitForTimeout(300);await fakeTok(po);const n11=G.calls.length;po.toasts.length=0;
  {const none=async(p,m)=>{const r=await btn(p);ok(r.hid&&!r.st&&!(await p.evaluate(()=>$('#agOv').hidden)),m+'：看不到「存到雲端」與雲端那一行 '+JSON.stringify([r.hid,r.st]))};await none(po,'別部門的編輯者');
    for(const [sub,m] of [['norole','登入了但沒有角色'],['','沒登入']]){const p=await open(sub);await p.evaluate(()=>{setSection('agenda',{instant:true});openAgenda('agenda')});await until(()=>p.evaluate(()=>!$('#agOv').hidden&&!MT.loading&&MT.depts.size>3),15000);await p.waitForTimeout(400);await none(p,m);await p.context().close()}}
  await po.evaluate(()=>agCloud());await po.waitForTimeout(500);ok(G.calls.length===n11&&!(await dlg(po))&&(await po.evaluate(()=>window.__asks.length))===0&&po.toasts.some(x=>/需要秘書處的編輯權限/.test(x)),'別部門的編輯者：不能存，也不會跳 Google 視窗');
  await pb.evaluate(()=>{window.CouncilApp={login(){},print(n){window.__printed=n}}});await pb.click('#agDrive');await until(()=>dlg(pb));ok(/用 Chrome 或電腦存到雲端/.test(await dlg(pb)),'安卓 App：說明要用 Chrome 或電腦');await shot(pb,'7_app');await act(pb,'alt');await pb.waitForTimeout(500);ok(/會議資料】/.test(await pb.evaluate(()=>window.__printed||'')),'安卓 App：可以改按「存成 PDF」');

  {const u=await uidOf(pa),was=await btn(pa);await setRole(u,{});const gone=await until(async()=>{const r=await btn(pa);return r.hid&&!r.st});await setRole(u,{secretariat:'editor'});const back=await until(async()=>{const r=await btn(pa);return !r.hid&&r.st===was.st});ok(!was.hid&&/換資料夾/.test(was.st)&&gone&&back,'頁面開著時權限被拿掉：按鈕、「開啟」「換資料夾」馬上不見，給回來又出現 '+was.st)}

  ok(![...pages].some(p=>/tok-|FakeAccessToken/.test(p.cons.join())),'權杖沒有印在 console');
  for(const p of pages)ok(!p.errs.length,'沒有頁面錯誤 '+p.errs.join(' | '));
  console.log(`\n通過 ${passes}，失敗 ${fails}`);await b.close();srv.close();await t.cleanup();fs.rmSync(TMP,{recursive:true,force:true});process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
