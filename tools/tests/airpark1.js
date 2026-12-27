/* 氣墊樂園網站（airpark/）：手機走完整流程（進場 → 什麼都能戳 → 點「往下滑」轉場 → 切結書驗證 → 簽名送出 → 票根頁）、
   電腦用滾輪往下滑（舞台散開、紙蓋上來）走未成年流程：送出後憑證「等家長簽名」、傳連結；家長用另一支手機打開 #g= 連結看內容、簽名，
   學生的票根即時蓋「家長已簽」、出現入場碼；簽過的連結打不開；「家長當場簽」在同一支手機簽完回票根。簽過的裝置直接進票根頁。
   票根下面的「存成圖片發 IG 限動」：手機、電腦都直接下載 1080×1920 的 PNG（不畫入場碼和手機，不叫分享選單）、等家長簽時不出現。
   要 Firestore 模擬器：cd backend && npx firebase emulators:exec --only firestore --project demo-stustsa-board "node ../tools/tests/airpark1.js"
   網站：repo 根目錄開 python3 -m http.server 8300。截圖存到 /tmp/airpark1-*.png（不 commit） */
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'..','..');
const sdk=ctx=>ctx.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(ROOT,'backend/node_modules/firebase',r.request().url().split('/').pop()),'utf8')}));   /* SDK 從 backend/node_modules 供應，不連外 */
const SITE=(process.env.SITE||'http://127.0.0.1:8300/')+'airpark/?emu=1';
const EMU='http://'+(process.env.FIRESTORE_EMULATOR_HOST||'127.0.0.1:8080');
let ok=0,bad=0;const T=(c,m)=>{if(c){ok++;console.log('  ok  '+m)}else{bad++;console.log('  FAIL '+m)}};
async function sign(page,k){await page.click(`.sigslot[data-sig="${k}"]`);await page.waitForSelector('#signDlg[open]');await page.waitForTimeout(450);
  const b=await page.locator('#sigPad canvas').boundingBox();
  await page.mouse.move(b.x+30,b.y+b.height*.6);await page.mouse.down();
  for(let i=1;i<=12;i++)await page.mouse.move(b.x+30+i*18,b.y+b.height*.6+Math.sin(i)*25,{steps:2});await page.mouse.up();
  await page.click('#sdOk');await page.waitForSelector('#signDlg[open]',{state:'detached'});await page.waitForTimeout(200)}
async function fill(page,o){for(const [k,v] of Object.entries(o))await page.fill(`#wvForm [name="${k}"]`,v)}
async function count(col='airparkWaivers'){const r=await fetch(`${EMU}/v1/projects/demo-stustsa-board/databases/(default)/documents/${col}`,{headers:{Authorization:'Bearer owner'}});const j=await r.json();return (j.documents||[])}
const byId=(docs,id)=>(docs.find(d=>d.name.endsWith('/'+id))||{}).fields||{};
(async()=>{
  await fetch(`${EMU}/emulator/v1/projects/demo-stustsa-board/databases/(default)/documents`,{method:'DELETE'});
  const b=await chromium.launch();
  /* ---- 手機 ---- */
  const ctx=await b.newContext({viewport:{width:375,height:812},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});
  await sdk(ctx);const page=await ctx.newPage();const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await page.goto(SITE);await page.waitForTimeout(1300);await page.screenshot({path:'/tmp/airpark1-intro.png'});
  await page.waitForSelector('#stage.play',{timeout:8000});await page.waitForTimeout(400);await page.screenshot({path:'/tmp/airpark1-play.png'});
  T(await page.isVisible('#cue')&&!(await page.$('#hint')),'進場動畫跑完：舞台下方出現「往下滑」，沒有戳五下');
  T(await page.evaluate(()=>document.fonts.check('700 16px "LINE Seed TW"')&&getComputedStyle(document.querySelector('.ttl-sub')).fontFamily.startsWith('"LINE Seed TW"')),'副標用 LINE Seed TW');
  T(await page.evaluate(()=>{const v=[...document.querySelectorAll('.cloud')].filter(c=>c.offsetParent);return v.length>=9&&v.every(c=>c.getAnimations().some(a=>a.animationName==='float'))}),'看得到的雲都在漂（手機：原稿的雲＋底下補的三朵）');
  {const c=await page.evaluate(()=>{const b=document.querySelector('#cue span').getBoundingClientRect(),v=document.querySelector('#cue svg').getBoundingClientRect();return [b.left+b.width/2,v.left+v.width/2,innerWidth/2]});
   T(Math.abs(c[0]-c[2])<1.5&&Math.abs(c[1]-c[2])<1.5,'「往下滑」字和箭頭都在正中間（'+c.map(n=>n.toFixed(1)).join('／')+'）')}
  /* 畫面上每一樣都能戳：標準字「氣」、右邊椰子樹的葉子、左上的雲、下面的雲，各一下；吉祥物已經拿掉，舞台上的字和圖不能選取、不能拖 */
  const tapRel=async(sel,fx,fy)=>{const r=await page.locator(sel).first().boundingBox();await page.touchscreen.tap(r.x+r.width*fx,r.y+r.height*fy);await page.waitForTimeout(250)};
  const hitName=async(sel,fx,fy)=>page.evaluate(([sel,fx,fy])=>{const r=document.querySelector(sel).getBoundingClientRect();const el=hitAt(r.left+r.width*fx,r.top+r.height*fy);return el?el.getAttribute('src'):null},[sel,fx,fy]);
  T(await page.locator('#mascot,.mascot').count()===0&&await page.evaluate(()=>{const st=document.getElementById('stage'),cs=getComputedStyle(st);return cs.userSelect==='none'&&cs.webkitTouchCallout!=='default'&&[...st.querySelectorAll('img')].every(i=>i.draggable===false)}),'舞台沒有吉祥物；字和圖不能選取、不能拖');
  T(await page.evaluate(()=>{const s=getSelection();s.removeAllRanges();const r=document.createRange();r.selectNodeContents(document.getElementById('ttlSub'));s.addRange(r);return getComputedStyle(document.getElementById('ttlSub')).userSelect==='none'}),'副標（DAMN! INFLATABLE PARK）不能反白');
  T((await hitName('.lp',.12,.25)||'').includes('logo-qi'),'點「氣」會打到標準字那一塊');
  T(await hitName('.logo',.5,.62)!=='assets/logo-damn.webp','點字中間的空隙不會打到 DAMN');
  await tapRel('.lp',.12,.25);await tapRel('.palm.r',.6,.3);await tapRel('.scene .cloud',.3,.5);await tapRel('.sky.near .cloud',.5,.6);
  T(await page.locator('.puff').count()>=1&&(await page.getAttribute('.puff','src')).includes('puff-damn')&&await page.evaluate(()=>pokes)===4,'戳到的東西會冒「DAMN」（戳了 4 下）');
  await tapRel('.lp',.86,.72);await tapRel('.palm.r',.6,.3);
  T(await page.evaluate(()=>scrollY)===0,'戳幾下都不會自己換頁');
  await page.screenshot({path:'/tmp/airpark1-poke.png'});
  await page.click('#cue');await page.waitForFunction(()=>document.getElementById('stage').classList.contains('away'),null,{timeout:6000});await page.waitForTimeout(500);
  {const st=await page.evaluate(()=>({p:+getComputedStyle(document.getElementById('stage')).getPropertyValue('--p'),top:document.querySelector('.paper').getBoundingClientRect().top}));
   T(st.p===1&&st.top>0&&st.top<120,'點「往下滑」捲到切結書：紙在最上面、舞台退到後面（紙頂 '+Math.round(st.top)+'px）')}
  await page.screenshot({path:'/tmp/airpark1-waiver.png'});
  const txt=await page.textContent('#waiver');
  T(txt.includes('本人確認無心臟疾病、高血壓、癲癇、氣喘')&&txt.includes('不因本切結書而免除')&&txt.includes('天圓地方周邊活動場域（紓壓體驗區）'),'切結書全文在頁面上');
  await page.click('button[type=submit][form=wvForm]');await page.waitForTimeout(500);
  T(await page.locator('#wvForm .fld.bad').count()>=8&&await page.locator('[data-f="studentId"]').count()===0,'空白送出：各欄位標紅；系級／學號那一列已經拿掉');
  T(await page.evaluate(()=>getComputedStyle(document.querySelector('.paper')).fontFamily.includes('Noto Serif TC')),'切結書是一張紙（明體）');
  await fill(page,{name:'王小明',phone:'0912',by:'2004',bm:'5',bd:'6',emgName:'王大明',emgRelation:'父親',emgTel:'123'});
  await page.click('.p-photo .pbox:has-text("不同意")');await page.click('.p-agree .pbox');
  T(await page.isChecked('input[name=photo][value="0"]'),'點條文裡的「□不同意」就勾起來');
  T(!(await page.getAttribute('#guard','class')).includes('on')&&await page.isDisabled('[name=guardianName]')&&await page.isDisabled('[name=guardianRelation]')&&await page.isDisabled('[name=guardianTel]'),'成年：法定代理人那列（含關係、電話）不能填');
  await page.click('button[type=submit][form=wvForm]');await page.waitForTimeout(400);
  T(await page.locator('[data-f="phone"].bad').count()===1&&await page.locator('[data-f="sig"].bad').count()===1&&await page.locator('[data-f="emgTel"].bad').count()===1,'手機格式錯、緊急聯絡人電話不像電話、沒簽名被擋下');
  /* 手機不限制固定碼數（2026-12-08 DievE：有外籍生）：國際號碼也可以，全形自動轉半形 */
  await page.fill('#wvForm [name=phone]','');await page.type('#wvForm [name=phone]','＋63 917-123-4567');await page.fill('#wvForm [name=emgTel]','');await page.type('#wvForm [name=emgTel]','０９８７-654-321號');
  T(await page.inputValue('[name=phone]')==='+63 917-123-4567'&&await page.inputValue('[name=emgTel]')==='0987-654-321','電話格：全形數字轉半形、只留數字和 - ( ) # + 空白；手機也收外籍生的國際號碼');
  T(await page.evaluate(()=>JSON.stringify(['0912345678','+63 917 123 4567','09171234567','(02) 2533-1313 #123','1234567','0912','1234567890123456','0912+345678','0912345678a'].map(waiverRel.isTel)))===JSON.stringify([true,true,true,true,true,false,false,false,false]),'電話格式：碼數不限（數字 7～15 個），太短、太長、+ 不在最前面、夾字母被擋（規則同一個條件）');
  {const t=await page.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect();return [R('[data-f="emgRelation"]'),R('[data-f="emgTel"]'),R('[data-f="emgName"]')].map(r=>[Math.round(r.left),Math.round(r.top),Math.round(r.bottom)])});
   T(t[0][0]===t[1][0]&&t[1][1]>=t[0][2]-1&&t[2][1]<t[0][1],'手機：緊急聯絡人下面「關係」「電話」各一格（不再是一格關係／電話）')}
  T(await page.evaluate(()=>JSON.stringify(['父親 0987654321','Mother / 09171234567','母親0933444555','父親','父 / 母 / 0912345678'].map(s=>{const r=waiverRel.split(s);return r.rel+'|'+r.tel})))===JSON.stringify(['父親|0987654321','Mother|09171234567','母親|0933444555','父親|','父 / 母|0912345678']),'之前一格自由填的關係／電話也拆得開（PDF、家長頁用）');
  await sign(page,'P');
  T(await page.isVisible('.sigslot[data-sig="P"].done img'),'簽名放回紙上的簽名欄');
  await page.screenshot({path:'/tmp/airpark1-filled.png',fullPage:true});
  const [dl]=await Promise.all([page.waitForEvent('download',{timeout:15000}),page.click('#pdfBtn')]);const pf=await dl.path();const pb=fs.readFileSync(pf);
  fs.copyFileSync(pf,'/tmp/airpark1-waiver.pdf');
  T(pb.slice(0,5).toString()==='%PDF-'&&pb.length>60000&&/^氣DAMN樂園切結書_王小明_\d{8}\.pdf$/.test(dl.suggestedFilename()),'下載 PDF（'+Math.round(pb.length/1024)+' KB，'+dl.suggestedFilename()+'）');
  /* 外籍生的長名字（2026-12-08 DievE：「外籍生的名字炸出來啦」）：PDF 每一格的字都要留在格子裡 */
  {const o=await page.evaluate(async()=>{const rec=[],f=CanvasRenderingContext2D.prototype.fillText;
     CanvasRenderingContext2D.prototype.fillText=function(t,x,y,...r){rec.push([String(t),x,this.measureText(t).width]);return f.call(this,t,x,y,...r)};
     try{await WvPdf.canvas({name:'Maria Angelica Bernadette Santos Dela Cruz',phone:'0912345678',birth:'2008-06-05',emgName:'Juan Carlos Miguel Ramos Villanueva Reyes',emgRel:'Father / 09171234567',photoConsent:true,minor:true,sig:'',at:Date.now(),guardianRel:'Mother / 0912345678'})}
     finally{CanvasRenderingContext2D.prototype.fillText=f}
     const R=595.28-50,vals=['Maria Angelica Bernadette Santos Dela Cruz','Juan Carlos Miguel Ramos Villanueva Reyes','Father','Mother','09171234567','0912345678'],mine=rec.filter(([t])=>t.trim()&&vals.some(v=>v.includes(t.trim())));   /* 只看表格裡填的字（條文行尾的標點本來就可以凸出一點） */
     return {over:mine.filter(([t,x,w])=>x+w>R+.5).map(r=>r[0]),emg:rec.filter(([t])=>/Juan|Carlos|Reyes/.test(t)).every(([t,x,w])=>x+w<=350.5),name:rec.filter(([t])=>/Angelica|Cruz/.test(t)).length,rel:rec.some(([t])=>t==='Father')&&rec.some(([t])=>t==='Mother'),tel:rec.some(([t])=>t==='09171234567')}});
   T(!o.over.length&&o.emg&&o.name>=1&&o.rel&&o.tel,'PDF：外籍生的長名字、長電話縮小或換行塞進格子（沒有字超出表格），關係和電話分兩格印'+(o.over.length?'；超出：'+o.over.join('／'):''))}
  await page.click('button[type=submit][form=wvForm]');
  await page.waitForSelector('#main:not([hidden])',{timeout:10000});await page.waitForTimeout(900);
  const code=await page.textContent('#passCode');T(/^[A-Z0-9]{6}$/.test(code),'送出後主網站顯示 6 碼確認碼：'+code);
  T((await page.textContent('#passName'))==='王小明','憑證姓名');
  T(await page.isVisible('#passPdf'),'送出後票根下面可以再下載切結書');
  /* 存成圖片發 IG 限動：主要按鈕在最前面、手機一整排；手機按下去直接下載，圖是 1080×1920，只有名字、時間、狀態，不畫入場碼 */
  {const a=await page.evaluate(()=>{const R=e=>e.getBoundingClientRect(),ig=document.getElementById('igBtn'),acts=document.querySelector('.tk-acts');
     return {first:acts.firstElementChild===ig,vis:!!ig.offsetParent,w:R(ig).width,aw:R(acts).width,bg:getComputedStyle(ig).backgroundColor,txt:ig.textContent,cue:R(document.getElementById('infoCue')).bottom,H:innerHeight}});
   T(a.first&&a.vis&&Math.abs(a.w-a.aw)<1&&a.bg==='rgb(232, 57, 40)'&&a.txt==='存成圖片發 IG 限動'&&a.cue<=a.H,'票根下面第一顆是紅底的「存成圖片發 IG 限動」，手機自己一整排；往下看的提示還在第一屏')}
  /* 手機在新分頁測：前面的整頁截圖會讓模擬器丟掉觸控（pointer:coarse 變 false），新分頁才是真的手機狀態；同一個 context，票根一樣 */
  {const pi=await ctx.newPage();await pi.goto(SITE);await pi.waitForSelector('#main:not([hidden])',{timeout:10000});await pi.waitForTimeout(400);
   await pi.evaluate(()=>{window.__drawn=[];const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,...r){window.__drawn.push(String(t));return f.call(this,t,...r)};
     window.__shared=0;navigator.canShare=()=>true;navigator.share=()=>{window.__shared++;return Promise.resolve()};Story.key="";Story.blob=null;Story.job=null});   /* 重做一次，才記得到畫了哪些字；瀏覽器能分享檔案也不叫分享選單 */
   const coarse=await pi.evaluate(()=>matchMedia('(pointer:coarse)').matches);
   const [dl]=await Promise.all([pi.waitForEvent('download',{timeout:15000}),pi.tap('#igBtn')]);const pb=fs.readFileSync(await dl.path());
   const s=await pi.evaluate(()=>({shared:window.__shared,drawn:window.__drawn.join('')}));
   T(coarse&&s.shared===0&&dl.suggestedFilename()==='氣DAMN樂園票根.png'&&pb.readUInt32BE(0)===0x89504e47&&pb.readUInt32BE(16)===1080&&pb.readUInt32BE(20)===1920,'手機按「存成圖片發 IG 限動」：直接下載 1080×1920 的 PNG，不叫分享選單（'+Math.round(pb.length/1024)+' KB）');
   T(s.drawn.includes('王小明')&&s.drawn.includes('已簽署')&&!s.drawn.includes(code)&&!s.drawn.includes('917-123-4567'),'限動圖有名字和「已簽署」，沒有入場碼、沒有手機');
   await pi.close()}
  {const t=await page.evaluate(()=>{const R=e=>e.getBoundingClientRect(),tk=R(document.querySelector('.tk')),acts=R(document.querySelector('.tk-acts'));
     return {top:tk.top,bottom:tk.bottom,left:tk.left,right:tk.right,acts:acts.bottom,W:innerWidth,H:innerHeight,rot:getComputedStyle(document.querySelector('.tk')).transform,
       rubik:getComputedStyle(document.getElementById('passCode')).fontFamily.startsWith('Rubik')&&document.fonts.check('900 20px Rubik'),bars:document.querySelectorAll('#passBar rect').length,
       stamp:document.getElementById('passStampT').textContent,stampOn:!!document.getElementById('passStamp').getBoundingClientRect().width,cards:document.querySelectorAll('#main .blk,#main .hero').length,
       stage:getComputedStyle(document.getElementById('stage')).visibility,brand:getComputedStyle(document.querySelector('.brand')).display}});
   T(t.top>=0&&t.bottom<=t.H&&t.left>=0&&t.right<=t.W&&t.acts<=t.H&&t.rot!=='none','手機第一屏：斜放的票根整張和下面的按鈕都在畫面裡（票 '+Math.round(t.top)+'～'+Math.round(t.bottom)+'，畫面高 '+t.H+'）');
   T(t.rubik&&t.bars===40&&t.stamp==='已簽署'&&t.stampOn,'票根：入場碼用 Rubik、條碼是入場碼的 Code 39（40 條）、蓋「已簽署」章');
   T(t.cards===0&&t.stage==='visible'&&t.brand==='none','票根頁背景是舞台（雲和椰子樹，標準字收起來），資訊不再用卡片包')}
  T(await page.evaluate(()=>{const leaf=[...document.querySelectorAll('#main *')].filter(e=>!e.children.length&&!e.closest('.tk-ttl,#passCode,svg'));
     const txt=leaf.map(e=>e.textContent).join(' '),cs=s=>getComputedStyle(document.querySelector(s));
     return !/[A-Za-z]{3,}/.test(txt)&&cs('.tk-facts').borderTopStyle==='none'&&cs('.isec').borderTopStyle==='none'&&cs('.irules li').borderBottomStyle==='none'&&!document.querySelector('.tk-dash,[data-en]')}),'票根和資訊：沒有裝飾用的英文、沒有線（只留標準字的副標）');
  T(await page.evaluate(()=>{const w=s=>getComputedStyle(document.querySelector(s)).fontWeight;return document.querySelectorAll('#passStamp path').length===28&&w('.tk-date b')==='800'&&w('.w-code')==='700'&&w('.w-when')==='400'&&w('.irules b')==='300'}),'印章是學生會的印；數字 Rubik 分粗細（日期 800、入場碼 700、時間 400、規則編號 300）');
  await page.screenshot({path:'/tmp/airpark1-main.png',fullPage:true});
  let docs=await count();T(docs.length===1,'Firestore 有一筆');
  const f=docs[0]&&docs[0].fields||{};T(f.photoConsent&&f.photoConsent.booleanValue===false&&f.minor.booleanValue===false&&f.sig.stringValue.startsWith('data:image/png;base64,')&&f.status.stringValue==='signed'&&f.v.integerValue==='2','欄位內容正確（不同意、成年、簽名 PNG、送出就是 signed）');
  T(f.emgRel&&f.emgRel.stringValue==='父親 / 0987-654-321'&&!f.emgRelation&&!f.emgTel,'關係、電話照舊存成一欄 emgRel（「父親 / 0987-654-321」），規則和管理頁不用改');
  T(f.phone&&f.phone.stringValue==='+63 917-123-4567','外籍生的國際手機號碼存得進去（規則放寬碼數）');
  T(docs[0]&&docs[0].name.split('/').pop().slice(0,6).toUpperCase()===code,'確認碼＝文件 ID 前 6 碼');
  T(await page.isHidden('#waiver')&&await page.evaluate(()=>document.body.classList.contains('on-main')),'送出後切結書收起來，換成票根頁');
  await page.reload();await page.waitForTimeout(800);
  T(await page.isHidden('#waiver')&&await page.isVisible('#pass'),'簽過的裝置重開直接進票根頁');
  await page.click('#infoCue');await page.waitForTimeout(1200);
  T(await page.evaluate(()=>{const r=document.getElementById('info').getBoundingClientRect();return Math.abs(r.top)<4&&document.querySelectorAll('.isec').length===3&&document.getElementById('stage').classList.contains('away')}),'點「往下看活動資訊」捲到資訊（三段直接排在背景上，舞台退到後面）');
  await page.screenshot({path:'/tmp/airpark1-info.png'});
  await page.click('.faq summary >> nth=0');await page.waitForTimeout(700);T(await page.locator('.faq details[open]').count()===1,'常見問題可展開');
  T(errs.length===0,'手機沒有錯誤訊息 '+errs.join(' | '));
  /* ---- 寬螢幕：整個重排填滿畫面、雲鋪滿整個寬、標準字不擋提示 ---- */
  {const cw=await b.newContext({viewport:{width:1920,height:937},serviceWorkers:'block'});await sdk(cw);const pw=await cw.newPage();
   await pw.goto(SITE);await pw.waitForSelector('#stage.play',{timeout:8000});await pw.waitForTimeout(600);await pw.screenshot({path:'/tmp/airpark1-wide.png'});
   const w=await pw.evaluate(()=>{const R=e=>e.getBoundingClientRect(),vis=[...document.querySelectorAll('#stage .cloud')].filter(c=>c.offsetParent).map(R);
     const c=R(document.querySelector('#cue span')),lg=R(document.getElementById('logo'));
     return {n:vis.length,left:Math.min(...vis.map(r=>r.left)),right:Math.max(...vis.map(r=>r.right)),pc:[...document.querySelectorAll('.pc')].every(e=>!e.offsetParent),
       lgB:lg.bottom,cue:[c.top,c.bottom,c.left,c.right],logo:lg.width,W:innerWidth,H:innerHeight}});
   T(w.n>=13&&w.left<=0&&w.right>=w.W&&w.pc,'寬螢幕雲鋪滿整個寬（看得到 '+w.n+' 朵，最左 '+Math.round(w.left)+'、最右 '+Math.round(w.right)+'），原稿被切到的雲換成補齊的');
   T(w.logo>=w.H*.9,'寬螢幕標準字放大（寬 '+Math.round(w.logo)+'px，畫面高 '+w.H+'）');
   T(w.lgB<w.cue[0]&&w.cue[1]<=w.H,'標準字在「往下滑」上面、提示整個在畫面裡');
   await pw.evaluate(()=>{localStorage.setItem('airpark-pass',JSON.stringify({name:'王小明',at:Date.now(),code:'AB12CD'}))});await pw.reload();await pw.waitForTimeout(1500);
   await pw.screenshot({path:'/tmp/airpark1-wide-ticket.png'});
   const tw=await pw.evaluate(()=>{const R=e=>e.getBoundingClientRect(),tk=R(document.querySelector('.tk')),m=R(document.querySelector('.tk-main')),st=R(document.querySelector('.tk-stub')),a=R(document.querySelector('.tk-acts'));
     return {tk:[tk.left,tk.top,tk.right,tk.bottom],side:st.left>m.left+m.width*.6,acts:a.bottom,W:innerWidth,H:innerHeight,w:tk.width}});
   T(tw.tk[0]>=0&&tw.tk[1]>=0&&tw.tk[2]<=tw.W&&tw.tk[3]<=tw.H&&tw.acts<=tw.H&&tw.side&&tw.w>tw.W*.6,'寬螢幕票根：橫放、票身在左副券在右、整張和按鈕都在第一屏（票寬 '+Math.round(tw.w)+'）');
   await cw.close()}
  /* 小手機（375×600）：按鈕排兩排（限動圖一整排），票根、按鈕、往下看的提示還是都在第一屏 */
  {const cs=await b.newContext({viewport:{width:375,height:600},hasTouch:true,isMobile:true,serviceWorkers:'block'});await sdk(cs);const ps=await cs.newPage();
   await ps.goto(SITE);await ps.evaluate(()=>{localStorage.setItem('airpark-pass',JSON.stringify({name:'王小明',at:Date.now(),code:'AB12CD'}))});await ps.reload();await ps.waitForTimeout(1500);
   const s=await ps.evaluate(()=>{const R=q=>document.querySelector(q).getBoundingClientRect();return {tk:R('.tk').top,ig:R('#igBtn'),again:R('#againBtn').top,cue:R('#infoCue').bottom,H:innerHeight,W:innerWidth}});
   T(s.tk>=0&&s.again>s.ig.top&&s.ig.width>s.W*.7&&s.cue<=s.H,'小手機（375×600）：票根、兩排按鈕、往下看的提示都在第一屏（提示底 '+Math.round(s.cue)+'，畫面高 '+s.H+'）');
   /* 外籍生的長名字：字級不縮到看不見，換行最多三行、全名放得下，入場碼還在條碼上面，第一屏照樣放得下（名字都是假的） */
   const nameAt=async nm=>{await ps.evaluate(n=>{localStorage.setItem('airpark-pass',JSON.stringify({name:n,at:Date.now(),code:'AB12CD'}))},nm);await ps.reload();await ps.waitForTimeout(1200);
     return ps.evaluate(()=>{const e=document.getElementById('passName'),cs=getComputedStyle(e),stub=document.querySelector('.tk-stub'),code=document.getElementById('passCode'),bar=document.getElementById('passBar');
       const top=el=>{let y=0;for(let n=el;n&&n!==stub;n=n.offsetParent)y+=n.offsetTop;return y},sc=getComputedStyle(stub);
       return {r:parseFloat(cs.fontSize)/(document.querySelector('.tk').offsetWidth/100),lines:Math.round(e.clientHeight/parseFloat(cs.lineHeight)),cut:e.scrollHeight>e.clientHeight+1,
         room:stub.offsetHeight-parseFloat(sc.paddingBottom)-parseFloat(getComputedStyle(bar).height)-(top(code)+code.offsetHeight),cue:document.getElementById('infoCue').getBoundingClientRect().bottom,H:innerHeight}})};
   const n2=await nameAt('Angela Bernadette Reyes Santos'),n3=await nameAt('Maria Angelica Bernadette Santos Dela Cruz');
   T(n2.r>=4.5&&n2.lines===2&&!n2.cut&&n2.cue<=n2.H,'票根：外籍生的長名字換兩行，字不會縮到看不見（字級是票寬的 '+n2.r.toFixed(1)+'％），第一屏照樣放得下');
   T(n3.r>=4.5&&n3.lines===3&&!n3.cut&&n3.room>=4&&n3.cue<=n3.H,'票根：更長的名字換三行、全名都看得到，入場碼還在條碼上面（離條碼 '+Math.round(n3.room)+'px）');
   const sn=await ps.evaluate(async()=>{const rec=[],f=CanvasRenderingContext2D.prototype.fillText;
     CanvasRenderingContext2D.prototype.fillText=function(t,x,y,...r){if(this.font.startsWith('900')&&!rec.some(r=>r[0]===String(t)&&r[1]===Math.round(y)&&r[3]===x))rec.push([String(t),Math.round(y),x+this.measureText(t).width,x]);return f.call(this,t,x,y,...r)};
     try{await TkImg.blob({name:'Maria Angelica Bernadette Santos Dela Cruz',at:Date.now(),code:'AB12CD'})}finally{CanvasRenderingContext2D.prototype.fillText=f}
     const rows={};/* 同一個位置畫兩次的（頁面自己也在準備同一張圖）只算一次 */rec.forEach(([t,y,r])=>{const o=rows[y]=rows[y]||{s:'',r:0};o.s+=t;o.r=Math.max(o.r,r)});
     const nm=Object.values(rows).filter(o=>/Maria|Angelica|Bernadette|Santos|Dela|Cruz/.test(o.s));return {n:nm.length,txt:nm.map(o=>o.s).join(' '),right:Math.max(...nm.map(o=>o.r))}});
   T(sn.n===3&&sn.txt==='Maria Angelica Bernadette Santos Dela Cruz'&&sn.right<=710,'限動圖：長名字跟票根一樣換三行，全名都畫出來、沒有超出副券（'+sn.n+' 行：'+sn.txt+'）');
   await cs.close()}
  const c2=await b.newContext({viewport:{width:1366,height:800},serviceWorkers:'block'});await sdk(c2);const p2=await c2.newPage();const e2=[];p2.on('pageerror',e=>e2.push(e.message));
  await p2.goto(SITE);await p2.mouse.move(683,400);await p2.mouse.wheel(0,300);await p2.waitForTimeout(400);
  T(await p2.evaluate(()=>document.getElementById('stage').classList.contains('play')),'進場中往下滑：動畫直接跑完');
  {const st=await p2.evaluate(()=>({p:+getComputedStyle(document.getElementById('stage')).getPropertyValue('--p'),logo:+getComputedStyle(document.querySelector('.brand')).opacity,cue:+getComputedStyle(document.getElementById('cue')).opacity}));
   T(st.p>.2&&st.p<.6&&st.logo<1&&st.cue===0,'滑到一半：舞台散開淡掉、提示消失（--p '+st.p.toFixed(2)+'，標準字 '+st.logo.toFixed(2)+'）')}
  await p2.screenshot({path:'/tmp/airpark1-desk-play.png'});
  await p2.mouse.wheel(0,700);await p2.waitForTimeout(500);
  T(await p2.evaluate(()=>document.getElementById('stage').classList.contains('away')),'滑過舞台高度：紙蓋到頂，舞台只剩背景');
  await p2.screenshot({path:'/tmp/airpark1-desk-waiver.png'});
  await fill(p2,{name:'陳小華',phone:'0922333444',by:'2010',bm:'01',bd:'02',emgName:'陳媽媽',emgRelation:'母親',emgTel:'0933444555'});
  await p2.waitForTimeout(700);
  T((await p2.getAttribute('#guard','class')).includes('on')&&await p2.isDisabled('.sigslot[data-sig="G"]')&&await p2.isDisabled('[name=guardianName]')&&await p2.isEnabled('[name=guardianRelation]')&&await p2.isEnabled('[name=guardianTel]')
    &&(await p2.textContent('.sigslot[data-sig="G"] .ph'))==='送出後分享給監護人','未成年：法定代理人那列標出來「送出後分享給監護人」，簽名和姓名留給家長，關係、電話學生先填');
  {const t=await p2.evaluate(()=>{const R=s=>document.querySelector(s).getBoundingClientRect();const g=R('#guard'),a=R('[data-f="guardianRelation"]'),b=R('[data-f="guardianTel"]'),e=R('[data-f="emgName"]'),r=R('[data-f="emgRelation"]'),m=R('[data-f="emgTel"]');
     return a.left>g.right-1&&b.left===a.left&&b.top>=a.bottom-1&&Math.abs(g.top-a.top)<1&&Math.abs(g.bottom-b.bottom)<1&&r.left>e.right-1&&Math.abs(e.top-r.top)<1&&Math.abs(e.bottom-m.bottom)<1});
   T(t,'電腦：緊急聯絡人、法定代理人右邊各疊「關係」「電話」兩格')}
  await p2.click('.p-photo .pbox >> nth=0');await p2.click('.p-agree .pbox');
  await sign(p2,'P');
  await p2.click('button[type=submit][form=wvForm]');await p2.waitForTimeout(500);
  T(await p2.locator('#wvForm .fld.bad').count()===2&&await p2.locator('[data-f="guardianRelation"].bad').count()===1&&await p2.locator('[data-f="guardianTel"].bad').count()===1&&await p2.isHidden('#main'),'未成年沒填法定代理人的關係、電話：兩格標紅、送不出去');
  await fill(p2,{guardianRelation:'母親',guardianTel:'0933444555'});
  {const [dl]=await Promise.all([p2.waitForEvent('download',{timeout:15000}),p2.click('#pdfBtn')]);fs.copyFileSync(await dl.path(),'/tmp/airpark1-minor-before.pdf');
   T(fs.readFileSync(await dl.path()).slice(0,5).toString()==='%PDF-','未成年送出前也能下載 PDF（代理人的關係／電話印在上面，簽名欄空白）')}
  await p2.screenshot({path:'/tmp/airpark1-desk-filled.png',fullPage:true});
  await p2.click('button[type=submit][form=wvForm]');await p2.waitForSelector('#main:not([hidden])',{timeout:10000});await p2.waitForTimeout(900);
  await p2.screenshot({path:'/tmp/airpark1-desk-wait.png'});
  const gid=await p2.evaluate(()=>JSON.parse(localStorage.getItem('airpark-pass')).id);
  T(/^[A-Za-z0-9]{20}$/.test(gid||'')&&await p2.evaluate(()=>document.getElementById('main').classList.contains('wait'))&&(await p2.textContent('#passTag'))==='等家長簽名'&&await p2.isVisible('#passTag')
    &&await p2.isHidden('#passCode')&&await p2.isHidden('#passStamp')&&(await p2.textContent('#shareBtn'))==='分享給監護人'&&await p2.isVisible('#shareBtn')&&await p2.isVisible('#hereBtn'),'未成年送出：票根「等家長簽名」、沒有入場碼和章、票根下面有「分享給監護人」「家長當場簽」');
  T(await p2.isHidden('#igBtn'),'等家長簽名時沒有「存成圖片發 IG 限動」（還不能入場）');
  docs=await count();let mf=byId(docs,gid),sf=byId(await count('airparkWaiverStatus'),gid);
  T(docs.length===2&&mf.status&&mf.status.stringValue==='pending'&&!mf.guardianSig&&!mf.guardianName&&mf.guardianRel&&mf.guardianRel.stringValue==='母親 / 0933444555'&&!mf.studentId&&sf.status&&sf.status.stringValue==='pending',
    'Firestore：未成年那份 pending、只有學生先填的代理人關係／電話（沒有簽名和姓名）、沒有系級欄位，公開狀態 pending');
  /* 傳給家長：有分享功能時叫出分享（帶 #g= 連結）；沒有時複製連結 */
  await p2.evaluate(()=>{navigator.share=d=>{window.__shared=d;return Promise.resolve()}});await p2.click('#shareBtn');
  const shared=await p2.evaluate(()=>window.__shared);
  T(shared&&shared.url.endsWith('#g='+gid)&&shared.text.includes('陳小華'),'「分享給監護人」叫出分享，帶家長簽名頁的連結');
  await c2.grantPermissions(['clipboard-read','clipboard-write']);await p2.evaluate(()=>{navigator.share=undefined});await p2.click('#shareBtn');await p2.waitForTimeout(300);
  T((await p2.evaluate(()=>navigator.clipboard.readText())).endsWith('#g='+gid)&&(await p2.textContent('#toast')).includes('連結已複製'),'沒有分享功能：改成複製連結');
  /* ---- 家長的手機：打開連結 ---- */
  const c3=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});await sdk(c3);
  const p3=await c3.newPage();const e3=[];p3.on('pageerror',e=>e3.push(e.message));p3.on('console',m=>{if(m.type()==='error')e3.push(m.text())});
  await p3.goto(SITE+'#g='+gid);await p3.waitForFunction(()=>document.querySelector('#wvForm [name=name]').value!=='',null,{timeout:10000});await p3.waitForTimeout(700);
  await p3.screenshot({path:'/tmp/airpark1-guardian.png'});
  {const st=await p3.evaluate(()=>({stage:getComputedStyle(document.getElementById('stage')).display,tag:document.getElementById('gTag').textContent,tagOn:document.querySelector('.g-head').getBoundingClientRect().height>0,
     name:document.querySelector('#wvForm [name=name]').value,ro:document.querySelector('#wvForm [name=name]').readOnly,birth:['by','bm','bd'].map(n=>document.querySelector(`#wvForm [name=${n}]`).value).join('-'),
     photo:document.querySelector('input[name=photo][value="1"]').checked,sigP:document.querySelector('.sigslot[data-sig="P"]').classList.contains('done'),send:document.getElementById('sendBtn').textContent,pdf:document.getElementById('pdfBtn').hidden}));
   T(st.stage==='none'&&st.tagOn&&st.tag==='請法定代理人簽名','家長頁：不跑舞台，紙上面貼「請法定代理人簽名」');
   T(st.name==='陳小華'&&st.ro&&st.birth==='2010-01-02'&&st.photo&&st.sigP,'家長頁：學生填的內容和簽名都在紙上、唯讀');
   T(st.send==='送出簽名'&&st.pdf&&!(await p3.isDisabled('.sigslot[data-sig="G"]'))&&!(await p3.isDisabled('[name=guardianName]')),'家長頁：只開法定代理人那一列，按鈕是「送出簽名」')}
  T(await p3.inputValue('[name=guardianRelation]')==='母親'&&await p3.inputValue('[name=guardianTel]')==='0933444555'&&await p3.isEditable('[name=guardianRelation]')&&await p3.isEditable('[name=guardianTel]')
    &&await p3.inputValue('[name=emgRelation]')==='母親'&&await p3.inputValue('[name=emgTel]')==='0933444555'&&!(await p3.isEditable('[name=emgTel]')),'家長頁：存成一欄的關係／電話拆回兩格；代理人的是學生填的、家長可以改，緊急聯絡人的唯讀');
  await p3.click('#sendBtn');await p3.waitForTimeout(400);
  T(await p3.locator('[data-f="guardianSig"].bad').count()===1&&await p3.locator('[data-f="guardianName"].bad').count()===1&&await p3.locator('[data-f="guardianRelation"].bad,[data-f="guardianTel"].bad').count()===0,'家長沒簽名、沒填姓名被擋下（關係、電話已經有了）');
  await sign(p3,'G');await fill(p3,{guardianName:'陳媽媽'});
  await p3.screenshot({path:'/tmp/airpark1-guardian-filled.png',fullPage:true});
  await p3.click('#sendBtn');await p3.waitForFunction(()=>document.getElementById('gTag').textContent==='簽好了，謝謝您',null,{timeout:10000});await p3.waitForTimeout(600);
  T(await p3.isHidden('#sendBtn')&&await p3.isVisible('#pdfBtn')&&await p3.isHidden('#gBackBtn'),'家長送出：顯示「簽好了」、可以下載 PDF（不是學生的手機，沒有「看入場憑證」）');
  await p3.screenshot({path:'/tmp/airpark1-guardian-done.png'});
  {const [dl]=await Promise.all([p3.waitForEvent('download',{timeout:15000}),p3.click('#pdfBtn')]);const pb=fs.readFileSync(await dl.path());fs.copyFileSync(await dl.path(),'/tmp/airpark1-guardian.pdf');
   T(pb.slice(0,5).toString()==='%PDF-'&&pb.length>60000,'家長下載整份 PDF（兩個簽名，'+Math.round(pb.length/1024)+' KB）')}
  mf=byId(await count(),gid);sf=byId(await count('airparkWaiverStatus'),gid);
  T(mf.status.stringValue==='signed'&&mf.guardianName.stringValue==='陳媽媽'&&mf.guardianRel.stringValue==='母親 / 0933444555'&&mf.guardianSig.stringValue.startsWith('data:image/png')&&mf.guardianAt&&sf.status.stringValue==='signed','Firestore：那一份變 signed、有代理人四欄（關係／電話照學生填的），公開狀態 signed');
  await p2.waitForFunction(()=>!document.getElementById('main').classList.contains('wait'),null,{timeout:10000});await p2.waitForTimeout(800);
  T((await p2.textContent('#passStampT'))==='家長已簽'&&await p2.isVisible('#passStamp')&&/^[A-Z0-9]{6}$/.test(await p2.textContent('#passCode'))&&await p2.isVisible('#passCode')&&await p2.isHidden('#shareBtn'),'學生的票根即時蓋「家長已簽」章、出現入場碼');
  await p2.screenshot({path:'/tmp/airpark1-desk-signed.png'});
  T(await p2.isVisible('#igBtn'),'家長簽好：票根下面出現「存成圖片發 IG 限動」');
  {const [dl]=await Promise.all([p2.waitForEvent('download',{timeout:15000}),p2.click('#igBtn')]);const pb=fs.readFileSync(await dl.path());fs.copyFileSync(await dl.path(),'/tmp/airpark1-story.png');
   T(dl.suggestedFilename()==='氣DAMN樂園票根.png'&&pb.readUInt32BE(0)===0x89504e47&&pb.readUInt32BE(16)===1080&&pb.readUInt32BE(20)===1920,'電腦按「存成圖片發 IG 限動」：直接下載 1080×1920 的 PNG（'+Math.round(pb.length/1024)+' KB）')}
  await p3.reload();await p3.waitForSelector('#gNote:not([hidden])',{timeout:10000});
  T((await p3.textContent('#gNoteTag'))==='已經簽好了'&&await p3.isHidden('#waiver'),'簽過的連結再打開：只顯示「已經簽好了」，看不到內容');
  await p3.screenshot({path:'/tmp/airpark1-guardian-closed.png'});
  const p4=await c3.newPage();await p4.goto(SITE+'#g=short');await p4.waitForSelector('#gNote:not([hidden])',{timeout:10000});
  T((await p4.textContent('#gNoteTag'))==='連結打不開','連結不完整：「連結打不開」');
  T(e3.length===0,'家長手機沒有錯誤訊息 '+e3.join(' | '));
  await p2.click('#againBtn');await p2.waitForTimeout(900);
  {const st=await p2.evaluate(()=>({wv:!document.getElementById('waiver').hidden,main:document.getElementById('main').hidden,on:document.body.classList.contains('on-main'),top:document.querySelector('.paper').getBoundingClientRect().top,name:document.querySelector('#wvForm [name=name]').value}));
   T(st.wv&&st.main&&!st.on&&st.top>0&&st.top<120&&st.name==='','幫另一個人簽：票根收起來，直接回到空白的切結書')}
  /* 家長就在旁邊：同一支手機簽 */
  await fill(p2,{name:'林小安',phone:'0955666777',by:'2011',bm:'03',bd:'04',emgName:'林爸爸',emgRelation:'父親',emgTel:'0966777888'});   /* 沒有系級那一列 */
  await p2.waitForTimeout(300);await fill(p2,{guardianRelation:'父親',guardianTel:'0966777888'});
  await p2.click('.p-photo .pbox >> nth=1');await p2.click('.p-agree .pbox');await sign(p2,'P');
  await p2.click('button[type=submit][form=wvForm]');await p2.waitForSelector('#main:not([hidden])',{timeout:10000});await p2.waitForTimeout(700);
  await p2.click('#hereBtn');await p2.waitForFunction(()=>document.body.classList.contains('gmode')&&document.querySelector('#wvForm [name=name]').value==='林小安',null,{timeout:10000});await p2.waitForTimeout(500);
  T(await p2.inputValue('[name=guardianRelation]')==='父親'&&await p2.inputValue('[name=guardianTel]')==='0966777888','家長當場簽：關係、電話是學生剛剛填的');
  await sign(p2,'G');await fill(p2,{guardianName:'林爸爸',guardianTel:'0911222333'});   /* 家長改成自己的手機 */
  await p2.click('#sendBtn');await p2.waitForSelector('#gBackBtn:not([hidden])',{timeout:10000});
  T(true,'家長當場簽：同一支手機打開家長頁、簽完出現「看入場憑證」');
  await p2.click('#gBackBtn');await p2.waitForSelector('#main:not([hidden])',{timeout:10000});await p2.waitForTimeout(600);
  T(!p2.url().includes('#')&&(await p2.textContent('#passName'))==='林小安'&&(await p2.textContent('#passStampT'))==='家長已簽'&&await p2.isVisible('#passCode'),'回到票根：已經蓋「家長已簽」、有入場碼');
  {const lid=await p2.evaluate(()=>JSON.parse(localStorage.getItem('airpark-pass')).code);const ld=(await count()).find(d=>d.name.split('/').pop().slice(0,6).toUpperCase()===lid);
   T(ld&&!ld.fields.studentId&&ld.fields.guardianRel.stringValue==='父親 / 0911222333'&&ld.fields.status.stringValue==='signed','沒有系級那一列也送得出去（資料裡沒有系級欄位）；家長改過的電話存進去了')}
  T(e2.length===0,'電腦沒有錯誤訊息 '+e2.join(' | '));
  await b.close();console.log(`airpark1：${ok} 項通過，${bad} 項失敗`);process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
