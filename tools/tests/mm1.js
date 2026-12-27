/* 行銷部插件「合併列印」：現做一份一頁四格的卡片 PDF，照使用者的步驟走一遍（開檔 → 反白 → 名單 → 預覽 → 單獨調整 → 產生），再打開輸出檔檢查；
   另外走一遍「用示範名牌試試」（一按就到預覽 → 產生 → 換成自己的 PDF，示範名單要清掉）。
   本機 8300 開著網站就能跑：node mm1.js。pdf.js、pdf-lib、內建字型從 CDN 抓；連不到 CDN 時把檔案放在一個資料夾，用 MMLIB=資料夾 指過去（照網址最後的檔名找）。
   做出來的 PDF 放在系統的暫存資料夾。只測一條主線；各種 PDF、名單、字型的大量測試不在 repo（見 交接說明「行銷部插件」） */
const {chromium,devices}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os');
const SITE=process.env.SITE||'http://127.0.0.1:8300/marketing/',LIB=process.env.MMLIB;let bad=0;
const ok=(c,m)=>{console.log((c?'過  ':'錯  ')+m);if(!c)bad++};
const NAMES=['Bob Lin','Christina Huang','Ed Wu','Fiona Chang','Gina Lee'],MID=[159,436];   // MID＝左、右兩欄膠囊正中間的 x
/* 四張一樣的卡片：深色膠囊、白字置中的名字、固定的活動名稱 */
const makePdf=()=>getPdfLib().then(async P=>{const d=await P.PDFDocument.create(),f=await d.embedFont('Helvetica-Bold'),g=await d.embedFont('Helvetica'),p=d.addPage([595,842]);
  for(const [x,y] of [[30,440],[307,440],[30,40],[307,40]]){p.drawRectangle({x,y,width:258,height:362,color:P.rgb(.96,.93,.88)});p.drawRectangle({x:x+44,y:y+150,width:170,height:44,color:P.rgb(.36,.25,.2)});
    p.drawText('STUST Student Council',{x:x+64,y:y+300,size:12,font:g,color:P.rgb(.2,.2,.2)});p.drawText('Amy Wang',{x:x+129-f.widthOfTextAtSize('Amy Wang',22)/2,y:y+164,size:22,font:f,color:P.rgb(1,1,1)})}
  return [...await d.save()]});
/* 每一頁的字：內容、左右的中心、基線（頁面座標，左上為原點） */
const readPdf=bytes=>getPdfjs().then(async L=>{const d=await L.getDocument(pdfOpts(new Uint8Array(bytes))).promise,out=[];
  for(let i=1;i<=d.numPages;i++){const p=await d.getPage(i),h=p.view[3],t=await p.getTextContent(),rows=new Map();
    for(const s of t.items)if(s.str.trim()){const k=Math.round(s.transform[5])+'|'+(s.transform[4]>297?1:0),r=rows.get(k)||{s:'',a:1e9,b:-1e9,y:h-s.transform[5]};r.s+=s.str;r.a=Math.min(r.a,s.transform[4]);r.b=Math.max(r.b,s.transform[4]+s.width);rows.set(k,r)}
    out.push([...rows.values()].map(r=>({s:r.s.replace(/\s+/g,' ').trim(),c:(r.a+r.b)/2,y:r.y})))}
  return out});
(async()=>{
const b=await chromium.launch(),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mm1-'));
for(const [dev,opt] of [['電腦',{viewport:{width:1366,height:768}}],['手機',devices['iPhone 13']]]){
  const touch=dev==='手機',ctx=await b.newContext({...opt,acceptDownloads:true}),p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
  if(LIB)await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/,r=>{const f=path.join(LIB,path.basename(new URL(r.request().url()).pathname));return fs.existsSync(f)?r.fulfill({path:f,headers:{'access-control-allow-origin':'*'}}):r.abort()});
  const idle=()=>p.waitForFunction(()=>!document.querySelector('.busy.on'),null,{timeout:60000}),hit=(x,y)=>touch?p.touchscreen.tap(x,y):p.mouse.click(x,y);
  await p.goto(SITE);await p.waitForTimeout(1200);
  ok((await p.$$eval('#tabbar .tab',t=>t.map(x=>x.textContent.trim()))).join()==='合併列印,委託單',dev+'：分頁只有合併列印、委託單');
  const src=path.join(tmp,(touch?'m':'d')+'.pdf');fs.writeFileSync(src,Buffer.from(await p.evaluate(makePdf)));
  const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('#mmDrop')]);await fc.setFiles(src);await p.waitForFunction(()=>!!(MM.bytes&&MM.pages[0]&&MM.pages[0].G),null,{timeout:60000});await idle();await p.waitForTimeout(500);
  ok(await p.evaluate(()=>MM.grid.join())==='2,2',dev+'：自己認出一頁 4 格');
  /* 反白第一格的名字（電腦用拖的、手機點一下），按確認 */
  const at=()=>p.evaluate(()=>{const pg=MM.pages[0],L=pg.lines.find(l=>l.map(g=>g.u).join('').includes('Amy')).filter(g=>!g.ws),s=document.querySelector('.mm-stage').getBoundingClientRect(),k=s.width/pg.W;return [L[0].c,L[L.length-1].c].map(c=>[s.left+c[0]*k,s.top+c[1]*k])});
  let [u,v]=await at();await p.evaluate(y=>(isPhone()?document.querySelector('#sc'):document.querySelector('#page')).scrollBy(0,y),u[1]-p.viewportSize().height/2);await p.waitForTimeout(200);[u,v]=await at();
  if(touch)await hit(...u);else{await p.mouse.move(...u);await p.mouse.down();await p.mouse.move((u[0]+v[0])/2,v[1],{steps:4});await p.mouse.move(...v,{steps:4});await p.mouse.up()}
  await p.click('.mm-cfm:not([hidden]) [data-cf="new"]');await p.waitForTimeout(200);
  ok(await p.evaluate(()=>MM.fields.flatMap(f=>f.spots).map(s=>s.g.map(i=>MM.pages[0].G[i].u).join('').replace(/\s/g,'')).join())==='AmyWang',dev+'：反白的字變成欄位 1');
  await p.fill('#mmList',NAMES.join('\n'));await p.waitForTimeout(500);
  await p.click('#mmSeg [data-k="preview"]');await p.waitForFunction(()=>MM.mode==='preview'&&!document.querySelector('.mm-stage.wait')&&document.querySelectorAll('.hot').length===4,null,{timeout:60000});await p.waitForTimeout(500);
  /* 單獨調整：只把第 2 格往右移 */
  const hot=(await p.$$('.hot'))[1];await hot.scrollIntoViewIfNeeded();await p.waitForTimeout(300);const r=await hot.boundingBox();await hit(r.x+r.width/2,r.y+r.height/2);await p.waitForTimeout(700);
  for(let i=0;i<8;i++)await p.keyboard.press('ArrowRight');await p.waitForTimeout(400);
  const n=await p.evaluate(()=>Object.keys(MM.adj).length);ok(n===1,dev+'：單獨調整只記一筆（'+n+'）');await p.keyboard.press('Escape');await p.waitForTimeout(500);
  const [dl]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#mmGo')]),out=path.join(tmp,(touch?'m':'d')+'-out.pdf');await dl.saveAs(out);await idle();
  const pages=await p.evaluate(readPdf,[...fs.readFileSync(out)]),old=(await p.evaluate(readPdf,[...fs.readFileSync(src)]))[0].filter(q=>q.s==='Amy Wang');
  ok(pages.length===2,dev+'：5 個人排成 2 頁');
  ok(!pages.flat().some(q=>/Amy|Wang/.test(q.s)),dev+'：輸出檔裡找不到原本的名字');
  const got=pages[0].filter(q=>NAMES.includes(q.s));ok(got.map(q=>q.s).sort().join()===NAMES.slice(0,4).sort().join(),dev+'：第 1 頁是前四個人，搜尋得到');
  const d=Object.fromEntries(got.map(q=>{const o=old.find(z=>Math.abs(z.c-q.c)<60&&Math.abs(z.y-q.y)<30),m=MID.find(m=>Math.abs(m-q.c)<60);return [q.s,o&&m?[+(q.c-m).toFixed(2),+(q.y-o.y).toFixed(2)]:[99,99]]}));   // 左右跟膠囊正中間比、上下跟原本的字比
  ok(Object.keys(d).length===4&&[NAMES[0],NAMES[2],NAMES[3]].every(k=>Math.abs(d[k][0])<.6&&Math.abs(d[k][1])<1),dev+'：沒調整的三格在膠囊正中間，高低跟原本一樣（字型不同，基線差 1pt 以內） '+JSON.stringify(d));
  ok((d[NAMES[1]]||[0])[0]>.8,dev+'：調整過的那一格往右移了');
  /* 示範名牌：重新打開網頁，一按就到預覽 */
  await p.reload();await p.waitForTimeout(1200);await p.click('#mmDemo');
  await p.waitForFunction(()=>MM.mode==='preview'&&MM.seen&&!document.querySelector('.mm-stage.wait')&&document.querySelectorAll('.hot').length===12,null,{timeout:60000});await idle();await p.waitForTimeout(500);
  ok(await p.evaluate(()=>MM.fields.map(f=>f.spots.map(s=>s.g.map(i=>MM.pages[0].G[i].u).join('')).join()).join())==='名字,綽號,職稱'&&!await p.evaluate(()=>document.querySelector('#mmFix').classList.contains('on')),dev+'：示範名牌一按就到預覽，三個欄位都對到，沒有要修的地方');
  const [dl2]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#mmGo')]),out2=path.join(tmp,(touch?'m':'d')+'-demo.pdf');await dl2.saveAs(out2);await idle();
  const demo=await p.evaluate(readPdf,[...fs.readFileSync(out2)]),want=await p.evaluate(()=>DEMO_LIST.split('\n').flatMap(r=>r.split(','))),has=demo.flat().map(q=>q.s);
  ok(demo.length===2&&want.length===24&&want.every(w=>has.includes(w))&&!has.some(w=>/名字|綽號|職稱/.test(w)),dev+'：示範名牌印出 2 頁，八個人的名字、綽號、職稱都在，範本的字拿掉了');
  const [fc2]=await Promise.all([p.waitForEvent('filechooser'),p.click('#mmRepick')]);await fc2.setFiles(src);await p.waitForFunction(()=>/\.pdf$/.test(MM.name),null,{timeout:60000});await idle();await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.querySelector('#mmList').value===''&&!MM.rows.length&&MM.mode==='pick'),dev+'：換成自己的 PDF，示範名單清掉');
  await p.click('#tabbar .tab[data-k="cm"]');await p.waitForTimeout(500);ok(await p.evaluate(()=>document.querySelector('.sgroup.cur').dataset.sec)==='cm',dev+'：委託單打得開');
  ok(!errs.length,dev+'：沒有程式錯誤 '+errs.join('；'));await ctx.close()}
await b.close();console.log(bad?`${bad} 項沒過`:'全部通過');process.exit(bad?1:0)})().catch(e=>{console.error('FATAL',e);process.exit(1)});
