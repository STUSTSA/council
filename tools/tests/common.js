/* 測試共用：開 Chromium、模擬 Google Fonts 與 GitHub API（GET 回 remote、PUT 更新 sha 並記下 commit 訊息）、登入（共用密碼 0000 → 建立身分「王」）。
   nt1.js 等用；舊的測試各自寫在檔案裡
   exports.site＝網站網址（預設本機 http://127.0.0.1:8300/）；設成 https://帳號.github.io/repo/ 時用 route 轉到本機 8300，模擬正式網域（mv1.js）
   exports.API＝本機（不是 github.io）時資料檔 sync 指到的 Contents API 網址，從 data_test.json 的 sync 組出來；st.api 記下每次打 GitHub API 的「方法 網址」 */
const {chromium}=require('playwright');const fs=require('fs');
/* 打開一張完成的卡片（2026-12-25 起沒有「完成紀錄」分頁，完成的都在即時回報那一頁的每週報告裡）：窄的畫面先把底部的報告拉上來，換到完成的那一週，點報告裡的那一行（或下面「這週完成」的膠囊） */
exports.openDone=async(p,id)=>{
  await p.evaluate(()=>{if(curSec!=='live')setSection('live',{instant:true})});await p.waitForTimeout(400);
  if(await p.evaluate(()=>!lvWide()&&!wsOn)){await p.click('#wkBar');await p.waitForTimeout(700)}
  await p.evaluate(id=>wkGo(wkStart(doneItems().find(x=>x.id===id).d)),id);await p.waitForTimeout(700);
  await p.click(`${await p.evaluate(()=>lvWide())?'#wkPane':'#wkSheet'} [data-wr="done:${id}"]`);await p.waitForTimeout(900)};
/* github 模式的測試：每個部門都當成 github（正式設定裡都是 firestore）；自己開網頁的測試（v2.js…）也用這個 */
exports.github=(ctx,to=u=>u)=>ctx.route(/\/dept\/config\.js(\?|$)/,async r=>{const res=await r.fetch({url:to(r.request().url())});r.fulfill({response:res,body:(await res.text()).replace(/(\{ id: "[a-z]+",[^\n]*?), source: "[a-z]+"/g,'$1')})});
/* 點日期、時、分會叫出系統的選擇器，headless 裡沒有畫面卻會吃掉鍵盤：關掉，直接打數字（要驗選擇器的測試自己再換，見 tp1.js） */
exports.noPicker=ctx=>ctx.addInitScript(()=>{HTMLInputElement.prototype.showPicker=function(){}});
exports.setup=async(dataFile)=>{const b=await chromium.launch();
let remote=JSON.parse(fs.readFileSync(dataFile||__dirname+'/data_test.json','utf8')),sha='s0';const st={commits:[],puts:{},api:[]};
const SITE=exports.site||'http://127.0.0.1:8300/';
const mk=async(w,h,sc,touch)=>{const ctx=await b.newContext({viewport:{width:w,height:h},colorScheme:sc,hasTouch:touch,isMobile:touch,serviceWorkers:'block'});await ctx.addInitScript(sc=>{try{if(sc==='dark'&&!localStorage.getItem('stustsa-ui'))localStorage.setItem('stustsa-ui','{"pal":"fin","mode":"dark"}')}catch(_){}},sc);   /* 沒選過深淺色一律淺色（2026-11-29）：要測深色就先選好 */
await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
if(!SITE.startsWith('http://127.0.0.1:8300/'))await ctx.route(SITE+'**',async r=>{const res=await r.fetch({url:r.request().url().replace(SITE,'http://127.0.0.1:8300/')});return r.fulfill({response:res})});
await exports.github(ctx,u=>u.replace(SITE,'http://127.0.0.1:8300/'));await exports.noPicker(ctx);
await ctx.route('https://api.github.com/**',async r=>{const q=r.request(),u=q.url();st.api.push(q.method()+' '+u.split('?')[0]);if(u.includes('/commits?'))return r.fulfill({status:200,contentType:'application/json',body:'[]'});
 if(q.method()==='GET'){if(!/data(-[a-z]+)?\.json/.test(u)&&!st.puts[u.split('?')[0]])return r.fulfill({status:404,body:'{}'});const body=st.puts[u.split('?')[0]]||remote;if(/raw/.test(q.headers().accept||''))return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({sha,content:Buffer.from(JSON.stringify(body)).toString('base64')})})}   /* Accept 是 raw（follow.js 的 fwLoad）時直接回檔案內容 */
 const bd=JSON.parse(q.postData());const j=JSON.parse(Buffer.from(bd.content,'base64').toString());if(/data(-[a-z]+)?\.json/.test(u))remote=j;else st.puts[u.split('?')[0]]=j;sha='s'+Date.now();st.commits.unshift(bd.message);return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({content:{sha}})})});
if(exports.serveRemote)await ctx.route('http://127.0.0.1:8300/data.json*',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(remote)}));   /* 網站上的 data.json 也回測試資料（別的部門讀權益部時用） */
if(exports.serveDept)await ctx.route(/127\.0\.0\.1:8300\/data-[a-z]+\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(remote)}));   /* 各部門的 data-部門.json 也回測試資料（hp2.js：活動部的專案頁） */
const p=await ctx.newPage();p.errs=[];p.on('pageerror',x=>p.errs.push(x.message));p.on('console',m=>{if(m.type()==='error')p.errs.push('console:'+m.text())});await p.goto(SITE+'index.html'+(exports.q||''));await p.waitForTimeout(1800);return p};
const login=async p=>{await p.evaluate(()=>localStorage.setItem('workboard:ghtoken','T'));await p.click('#setBtn');await p.waitForTimeout(800);await p.click('#setOv .set-gate .primary');await p.waitForTimeout(400);   /* 2026-11-06：頁首「編輯」拿掉，從設定頁的鎖頭登入 */
await p.fill('#dlgForm input[name=pw]','0000',{timeout:3000}).catch(()=>{});await p.click('#dlgForm [data-act=ok]',{timeout:3000}).catch(()=>{});await p.waitForTimeout(500);
await p.fill('#dlgForm input[name=name]','王',{timeout:3000}).catch(()=>{});await p.fill('#dlgForm input[name=p1]','password-long-1',{timeout:3000}).catch(()=>{});await p.fill('#dlgForm input[name=p2]','password-long-1',{timeout:3000}).catch(()=>{});await p.click('#dlgForm [data-act=ok]',{timeout:3000}).catch(()=>{});await p.waitForTimeout(1500);await (async()=>{for(let i=0;i<4;i++){await p.waitForTimeout(500);const t=await p.$eval('#dlg[open] #dlgForm>b',b=>b.textContent).catch(()=>'');if(/共用密碼太短|沒有連上雲端/.test(t))await p.click('#dlgForm [data-act=cancel]').catch(()=>{})}})();await p.evaluate(()=>{if(setOpen)closeSettings(true)});await p.waitForTimeout(300);};   /* 2026-11-05：建立第一個身分後，共用密碼 0000 會請管理員換（team.js 的 sharedPwFix），測試先取消 */
return {b,mk,login,st,remote:()=>remote}};
{const s=(JSON.parse(fs.readFileSync(__dirname+'/data_test.json','utf8')).sync)||{};exports.API=`https://api.github.com/repos/${encodeURIComponent(s.owner||'')}/${encodeURIComponent(s.repo||'')}/contents/`}
