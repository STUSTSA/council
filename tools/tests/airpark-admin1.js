/* 氣墊樂園切結書後台（airpark/admin/）：App 版面（活動主視覺配色）、按下去回彈、頁面拉伸、總覽統計、名單、QR 全螢幕切換、加到主畫面的 manifest。
   不用模擬器：Firebase 三支模組用 route 換成假的（假帳號＋假資料，姓名電話都是編的），只測畫面和互動；權限由規則測試負責。
   不用開伺服器：網址 http://airpark.test/ 用 route 直接讀 repo 裡的檔案。node tools/tests/airpark-admin1.js。截圖存 /tmp/airpark-admin1-*.png（不 commit） */
const {chromium,devices}=require('playwright');
const fs=require('fs'),path=require('path'),ROOT=path.resolve(__dirname,'../..');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.json':'application/json','.jpg':'image/jpeg'};
async function serve(page){await page.route(/^http:\/\/airpark\.test\//,r=>{let u=decodeURIComponent(new URL(r.request().url()).pathname);if(u.endsWith('/'))u+='index.html';
  const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f))return r.fulfill({status:404,body:''});
  r.fulfill({status:200,contentType:MIME[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)})})}
const SITE='http://airpark.test/airpark/admin/';
let ok=0,bad=0;const T=(c,m)=>{if(c){ok++;console.log('  ok  '+m)}else{bad++;console.log('  FAIL '+m)}};
const FAKE={
  'firebase-app.js':'export const initializeApp=()=>({});',
  'firebase-auth.js':`export const getAuth=()=>({});export const connectAuthEmulator=()=>{};export class GoogleAuthProvider{setCustomParameters(){}}
    export const onAuthStateChanged=(a,cb)=>{globalThis.__authCb=cb;setTimeout(()=>cb(globalThis.__user||null),0)};
    export const signInWithPopup=async()=>{globalThis.__user={email:'admin@example.com',displayName:'Admin'};localStorage.setItem('fakeUser','1');globalThis.__authCb(globalThis.__user)};
    export const signInWithRedirect=async()=>{};export const signOut=async()=>{globalThis.__user=null;localStorage.removeItem('fakeUser');globalThis.__authCb(null)};`,
  'firebase-firestore.js':`export const getFirestore=()=>({});export const connectFirestoreEmulator=()=>{};export const collection=()=>({});export const query=()=>({});export const orderBy=()=>({});export const doc=(d,c,id)=>({c,id});
    export const getDocs=async()=>({docs:(globalThis.__docs||[]).map(d=>({id:d.id,data:()=>({...d,createdAt:{toMillis:()=>d.at},guardianAt:d.gAt?{toMillis:()=>d.gAt}:null})}))});
    export const writeBatch=()=>{const del=[];return{delete:r=>del.push(r.id),commit:async()=>{globalThis.__docs=globalThis.__docs.filter(d=>!del.includes(d.id))}}};`,
};
/* 假資料：今天各時段、未成年等家長、逾期 */
function docs(){const now=new Date(),at=(dd,h,m)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()-dd,h,m).getTime(),L=[];
  const names=['測試甲','測試乙','王小明','陳大文','林測試','Maria Test Example','張假名','李範例'];
  for(let i=0;i<23;i++){const h=11+(i*7)%10;L.push({id:'d'+String(i).padStart(19,'0'),name:names[i%names.length]+i,phone:'0912'+String(100000+i*37).slice(0,6),birth:'2003-05-0'+(1+i%9),
    emgName:'聯絡人'+i,emgRel:'母 / 0987'+String(654321+i).slice(0,6),photoConsent:i%4!==0,agree:true,minor:i%6===0,status:i%6===0&&i%12?'pending':'signed',at:at(i%3===0?1:0,h,(i*13)%60)})}
  L.push({id:'x0000000000000000001',name:'逾期測試',phone:'0911000000',birth:'2010-01-01',emgName:'某',emgRel:'父 / 0911',photoConsent:true,minor:true,status:'pending',at:Date.now()-9*864e5});
  return L.sort((a,b)=>b.at-a.at)}
(async()=>{
  const b=await chromium.launch();
  for(const [name,opt] of [['phone',{...devices['iPhone 13']}],['desktop',{viewport:{width:1366,height:860}}]]){
    const ctx=await b.newContext(opt),page=await ctx.newPage(),errs=[];await serve(page);
    page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/fonts|Failed to load resource/.test(m.text()))errs.push(m.text())});
    await page.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));
    await page.route(/gstatic\.com\/firebasejs\/.*\/(firebase-[a-z]+\.js)/,r=>r.fulfill({status:200,contentType:'text/javascript',body:FAKE[r.request().url().split('/').pop()]}));
    await page.addInitScript(d=>{globalThis.__docs=d;if(localStorage.getItem('fakeUser'))globalThis.__user={email:'admin@example.com',displayName:'Admin'}},docs());
    await page.goto(SITE,{waitUntil:'networkidle'});
    console.log(`[${name}]`);
    T(await page.isVisible('#gate')&&!(await page.isVisible('#tabs')),'沒登入：只有登入畫面，沒有分頁列');
    await page.screenshot({path:`/tmp/airpark-admin1-${name}-gate.png`});
    await page.click('#inBtn');await page.waitForSelector('#main:not([hidden])');await page.waitForTimeout(500);
    const m=await page.evaluate(()=>{const n=s=>document.querySelectorAll(s).length,t=s=>document.querySelector(s).textContent;
      return {rects:n('#heroN svg g:not(.off) rect'),label:document.querySelector('#heroN').getAttribute('aria-label'),kpi:n('#kpis .kpi'),hrs:n('#hrs .hr'),days:n('#daySeg button'),cap:t('#heroCap'),dots:n('#heroDots i.on'),
        tabs:getComputedStyle(document.querySelector('#tabs')).position,over:document.documentElement.scrollWidth>innerWidth}});
    T(/可入場 \d+ 人/.test(m.label)&&m.rects>10,'大數字是點陣（'+m.label+'，'+m.rects+' 格亮）');
    T(m.kpi===4&&m.hrs===10&&m.days===3,'四格重點、10 個小時直條、3 天日期膠囊');
    T(/共 24 份/.test(m.cap)&&m.dots>0,'完成比例：'+m.cap.trim());
    T(m.tabs==='fixed'&&!m.over,'分頁列固定在底部、沒有橫向捲動');
    await page.screenshot({path:`/tmp/airpark-admin1-${name}-home.png`,fullPage:true});
    /* 頁面拉伸：最上面往下拉 → 內容被拉長；放手彈回 0（手機才有觸控） */
    if(name==='phone'){
      const cdp=await ctx.newCDPSession(page),tp=y=>[{x:200,y}];
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:tp(200)});
      for(let y=210;y<=360;y+=15)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:tp(y)});
      const pu=await page.evaluate(()=>parseFloat(document.querySelector('#main').style.getPropertyValue('--pull')));
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(1200);
      const pb=await page.evaluate(()=>parseFloat(document.querySelector('#main').style.getPropertyValue('--pull')||'0'));
      T(pu>40&&Math.abs(pb)<1,'最上面往下拉會拉伸（'+pu+'），放手彈回（'+pb+'）');
    }
    /* 按一下方塊會播拉伸回彈 */
    const jl=await page.evaluate(()=>{const el=document.querySelector('#kpis [data-go="minor"]');el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));return el.getAnimations().length});
    T(jl>0,'按一下方塊會拉伸回彈');
    /* 點「等家長簽」那格 → 跳到名單、篩好 */
    await page.click('#kpis [data-go="pending"]');await page.waitForTimeout(300);
    const l=await page.evaluate(()=>({vis:!document.querySelector('#pgList').hidden,on:document.querySelector('#filt .on').dataset.f,rows:document.querySelectorAll('#rows .row').length,tags:[...document.querySelectorAll('#rows .st')].map(x=>x.textContent)}));
    T(l.vis&&l.on==='pending'&&l.rows>0&&l.tags.every(x=>x==='等家長簽'),'點「等家長簽」跳到名單只剩等家長簽（'+l.rows+' 份）');
    /* 家長已簽：總覽有一顆，點了名單只剩家長已簽 */
    await page.click('.tab[data-tab="home"]');await page.click('#heroSplit [data-go="guardian"]');await page.waitForTimeout(300);
    const gd=await page.evaluate(()=>({on:document.querySelector('#filt .on').dataset.f,tags:[...document.querySelectorAll('#rows .st')].map(x=>x.textContent)}));
    T(gd.on==='guardian'&&gd.tags.length>0&&gd.tags.every(x=>x==='家長已簽章'),'「家長已簽」類別：總覽點了跳名單（'+gd.tags.length+' 份）');
    await page.click('#filt [data-f="all"]');await page.fill('#q','逾期');await page.waitForTimeout(200);
    T(await page.locator('#rows .row').count()===1,'搜尋姓名');
    await page.fill('#q','');
    /* 名單一列只有姓名、時間、狀態；點了開詳細資料 */
    const r1=await page.evaluate(()=>{const r=document.querySelector('#rows .row');return {kids:r.children.length,txt:r.textContent.replace(/\s+/g,' ').trim()}});
    T(r1.kids===2&&!/09\d{8}|聯絡人|肖像|PDF/.test(r1.txt),'一列只有姓名、時間、狀態：'+r1.txt);
    await page.click('#rows .row >> nth=0');await page.waitForSelector('#det.on');
    T(/手機/.test(await page.textContent('#detList'))&&await page.isVisible('#detPdf'),'點一列：詳細資料（手機、緊急聯絡人…、下載 PDF、刪除）');
    await page.click('#det',{position:{x:10,y:10}});await page.waitForTimeout(300);
    await page.click('#selMode');await page.click('#rows .row >> nth=0');
    T(await page.isVisible('#selbar'),'按「選取」再點一列出現刪除列');
    await page.click('#selDel');await page.waitForSelector('#dlg.on');await page.click('#dlgYes');await page.waitForTimeout(400);
    T(await page.locator('#rows .row').count()===23,'刪除後少一份');
    await page.screenshot({path:`/tmp/airpark-admin1-${name}-list.png`});
    /* QR：滑到底進全螢幕、按一下不會離開、按住一秒才離開 */
    await page.click('.tab[data-tab="qr"]');await page.waitForTimeout(400);
    await page.screenshot({path:`/tmp/airpark-admin1-${name}-qr.png`});
    const sb=await page.locator('#slide').boundingBox();
    await page.mouse.move(sb.x+40,sb.y+sb.height/2);await page.mouse.down();await page.mouse.move(sb.x+sb.width*.5,sb.y+sb.height/2,{steps:5});await page.mouse.up();await page.waitForTimeout(300);
    T(await page.isHidden('#qrFull'),'滑一半放手不會切');
    await page.mouse.move(sb.x+40,sb.y+sb.height/2);await page.mouse.down();await page.mouse.move(sb.x+sb.width-10,sb.y+sb.height/2,{steps:8});await page.mouse.up();await page.waitForTimeout(1200);
    const qf=await page.evaluate(()=>{const f=document.querySelector('#qrFrame'),r=f.getBoundingClientRect();return {vis:!document.querySelector('#qrFull').hidden,full:r.width>=innerWidth-1&&r.height>=innerHeight-1,qr:!!(f.contentDocument&&f.contentDocument.querySelector('.qr-svg')),tabs:document.querySelector('#tabs').hidden,saved:localStorage.getItem('airpark-admin-qr')}});
    T(qf.vis&&qf.full&&qf.qr&&qf.tabs&&qf.saved==='1','滑到底：整個畫面變 QR 海報（../qr/），分頁列收起、記住狀態 '+JSON.stringify(qf));
    await page.screenshot({path:`/tmp/airpark-admin1-${name}-qrfull.png`});
    await page.reload({waitUntil:'networkidle'});await page.waitForTimeout(600);
    T(await page.isVisible('#qrFull'),'重新整理後還是 QR 畫面');
    await page.click('#holdBtn');await page.waitForTimeout(300);
    T(await page.isVisible('#qrFull'),'按一下「按住離開」不會離開');
    const hb=await page.locator('#holdBtn').boundingBox();await page.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);await page.mouse.down();await page.waitForTimeout(1250);await page.mouse.up();await page.waitForTimeout(300);
    T(await page.isHidden('#qrFull')&&await page.isVisible('#tabs'),'按住一秒回到後台');
    /* manifest */
    const mf=await page.evaluate(async()=>{const r=await fetch(document.querySelector('link[rel=manifest]').href);return r.json()});
    T(mf.display==='standalone'&&mf.display_override[0]==='fullscreen'&&mf.start_url==='./'&&mf.icons.length===2,'manifest：全螢幕／獨立視窗、從後台開');
    const ic=await page.evaluate(async m=>Promise.all(m.icons.map(i=>fetch(new URL(i.src,document.querySelector('link[rel=manifest]').href)).then(r=>r.status))),mf);
    T(ic.every(s=>s===200),'App 圖示都載得到');
    T(errs.length===0,'沒有錯誤'+(errs.length?'：'+errs.join(' | '):''));
    await ctx.close();
  }
  await b.close();console.log(`\n${ok} ok, ${bad} fail`);process.exit(bad?1:0);
})();
