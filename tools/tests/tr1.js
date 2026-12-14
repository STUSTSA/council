/* tr1：跟著做一次的新手引導（core/js/tour.js，2026-12-06 改版）與卡片上的「刪除」鈕（live.js；「完成」鈕 2026-11-25 拿掉）。固定 8300 埠，github 模式。
   沒登入不出現；登入後＋鈕上面先問「要不要跟著做一次」（略過＝記在這台裝置）；開始後一步一步：開新卡片 → 標題自動填「測試使用教學」→ 收回（手機返回、電腦 Esc）→ 自動儲存（下一步）→
   標記報告 → 把自己那張拖到右上角完成 → 刪除「練習刪除」 → 完成紀錄分頁 →（手機）點這一週 → 看到剛完成的那張（結束練習）。
   練習模式：整個過程沒有任何寫入（沒有 GitHub PUT），結束後資料跟開始前一模一樣、練習的卡片都不見；中途「結束」也一樣。
   設定「重看新手引導」與使用說明頁的「跟著做一次」都直接開始。引導在自動化瀏覽器（navigator.webdriver）預設不問，這支測試把旗標蓋掉。
   手機 412（淺、深）、桌面 1366；截圖到 SHOTS */
const c=require('./common');const OUT=process.env.SHOTS||'.';
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
for(const [w,h,sc,tag] of [[412,880,'light','m'],[1366,800,'light','d'],[412,880,'dark','mdark']]){
const {b,mk,login,st:net}=await c.setup();const p=await mk(w,h,sc,w<500);const phone=w<500;
await p.context().addInitScript(()=>{Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false});localStorage.setItem('workboard:tour-nav1:guest','1')});   /* 看一遍的導覽（2026-12-13，vs1.js 測）先當看過，這支只測跟著做一次 */
await p.reload();await p.waitForTimeout(1800);
await p.waitForFunction(()=>!document.body.classList.contains('intro'));await p.waitForTimeout(1500);
const st=()=>p.evaluate(()=>{const t=document.querySelector('#tour');return {on:!!t&&!t.hidden,txt:t?t.querySelector('.tour-t').textContent:'',n:t?t.querySelector('.tour-n').textContent:'',go:t&&!t.querySelector('[data-tournext]').hidden?t.querySelector('[data-tournext]').textContent:'',hl:document.querySelectorAll('.tour-hl').length,mark:localStorage.getItem('workboard:tour-live3')}});
const until=async(f,ms=6000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await p.waitForTimeout(150)}return false};
const inView=()=>p.evaluate(()=>{const r=$('#tour').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1});
let s=await st();ok(!s.on,tag+' 沒登入：沒有引導 '+JSON.stringify(s));
await login(p);await p.waitForTimeout(1600);
s=await st();ok(s.on&&/跟著做一次/.test(s.txt)&&s.go==='開始',tag+' 第一次：＋鈕上面問要不要跟著做 '+JSON.stringify(s));
if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_0問.png`});
/* 略過＝記下、不再問 */
await p.click('[data-tourskip]');await p.waitForTimeout(400);
s=await st();ok(!s.on&&s.mark==='1',tag+' 略過：收掉並記下 '+JSON.stringify(s));
await p.evaluate(()=>render());await p.waitForTimeout(1200);s=await st();ok(!s.on,tag+' 看過了：重畫不再問');
await p.evaluate(()=>{localStorage.removeItem('workboard:tour-live3');fabSync()});await p.waitForTimeout(1200);
await p.click('[data-tournext]');await p.waitForTimeout(500);
const before=await p.evaluate(()=>JSON.stringify(state)),puts0=net.commits.length;
/* 1 開新卡片 */
s=await st();ok(/＋/.test(s.txt)&&s.n.startsWith('練習 1／')&&s.hl===1&&await p.evaluate(()=>$('#addEvent').classList.contains('tour-hl')),tag+' 第一步：指著＋鈕 '+JSON.stringify(s));
await p.click('#addEvent');await p.waitForTimeout(600);
s=await st();ok(/選「文字」/.test(s.txt)&&await p.evaluate(()=>$('[data-fabadd="text"]').classList.contains('tour-hl')),tag+' 選單打開：改指「文字」 '+JSON.stringify(s));
ok(await inView(),tag+' 氣泡在畫面內');
if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_1新卡片.png`});
await p.click('[data-fabadd="text"]');
ok(await until(async()=>/標題幫你填好了/.test((await st()).txt)),tag+' 第二步：標題幫他填好');
ok(await until(()=>p.evaluate(()=>$('.lc-ed [data-kptitle]').value==='測試使用教學'&&state.events.some(e=>e.name==='測試使用教學')))&&(await st()).go==='下一步',tag+' 名稱欄與卡片都是「測試使用教學」、有「下一步」');
ok(await p.evaluate(()=>!document.activeElement.matches('.lc-ed [data-kptitle]')),tag+' 游標不在名稱欄（手機不跳鍵盤）');
if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_2標題.png`});
await p.click('[data-tournext]');await p.waitForTimeout(500);
ok(await until(async()=>/還在編輯/.test((await st()).txt)),tag+' 按下一步：明確說還在編輯、要怎麼結束');
s=await st();ok(phone?/返回/.test(s.txt)&&await p.evaluate(()=>$('.lc [data-lcback]').classList.contains('tour-hl')):/Esc/.test(s.txt)&&await p.evaluate(()=>$('#events').classList.contains('tour-hl')),tag+' 收回：框起來的是真的要按的地方 '+s.txt);
await p.waitForTimeout(800);ok(/還在編輯/.test((await st()).txt),tag+' 還沒收回就不往下');
if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_3收回.png`});
if(phone)await p.click('.lc [data-lcback]');else await p.keyboard.press('Escape');
ok(await until(async()=>/自己儲存/.test((await st()).txt)),tag+' 收回後：卡片沒有消失、說明會自己儲存');
s=await st();ok(s.go==='下一步',tag+' 只要看的那步有「下一步」');
ok(await p.evaluate(()=>state.events.some(e=>e.name==='測試使用教學'&&!e.doneAt)),tag+' 卡片在畫面上（練習中）');
if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_4自動儲存.png`});
await p.click('[data-tournext]');await p.waitForTimeout(700);
/* 5 標記報告 */
s=await st();ok(/標記「報告」/.test(s.txt)&&/點開/.test(s.txt),tag+' 報告那步：先點開卡片 '+s.txt);
const pillOf=async n=>{await p.evaluate(n=>{const e=state.events.find(x=>x.name===n);document.querySelector(`#events [data-cp="${e.id}"]`).scrollIntoView({block:'center'})},n);await p.waitForTimeout(400)};
if(await p.evaluate(()=>!lvOpen)){await pillOf('測試使用教學');await p.click('#events .cp:has-text("測試使用教學")');await p.waitForTimeout(1200)}
s=await st();ok(/按框起來的「報告」/.test(s.txt)&&await p.evaluate(()=>$('.lc [data-evrep]').classList.contains('tour-hl')),tag+' 卡片打開：框起「報告」鈕 '+s.txt);
if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_5報告.png`});
await p.click('.lc [data-evrep]');
ok(await until(async()=>/右上角|返回/.test((await st()).txt)),tag+' 標了報告：進到完成那步');
ok(await p.evaluate(()=>reportOn(state.events.find(e=>e.name==='測試使用教學'))),tag+' 卡片標了報告（練習中）');
if(phone){ok(/返回/.test((await st()).txt),tag+' 手機：先請他返回清單');await p.click('.lc [data-lcback]');await p.waitForTimeout(1200)}
s=await st();ok(/右上角＝完成/.test(s.txt),tag+' 完成那步：拖到右上角 '+s.txt);
if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_6完成.png`});
/* 6 拖到右上角 */
await pillOf('測試使用教學');
const box=await p.locator('#events .cp:has-text("測試使用教學")').boundingBox();const x0=box.x+box.width/2,y0=box.y+box.height/2;
await p.mouse.move(x0,y0);await p.mouse.down();await p.waitForTimeout(phone?600:80);
for(let i=1;i<=20;i++){await p.mouse.move(x0+(w-50-x0)*i/20,y0+(50-y0)*i/20);await p.waitForTimeout(20)}await p.mouse.up();
ok(await until(async()=>/練習刪除/.test((await st()).txt),5000),tag+' 完成後：進到刪除那步 '+(await st()).txt);
ok(await p.evaluate(()=>state.events.some(e=>e.name==='測試使用教學'&&e.doneAt)&&state.events.some(e=>e.name==='練習刪除')),tag+' 練習卡片完成了、多一張「練習刪除」');
await p.waitForTimeout(1200);if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_7刪除.png`});
/* 7 刪除 */
await pillOf('練習刪除');await p.click(`#events .cp:has-text("練習刪除")`);await p.waitForTimeout(1200);
await p.click('[data-lcdel]');await p.waitForTimeout(600);await p.click('#dlgForm [data-act=delete]');await p.waitForTimeout(1200);
ok(await until(async()=>/完成紀錄/.test((await st()).txt)),tag+' 刪掉後：請按完成紀錄分頁 '+(await st()).txt);
if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_8分頁.png`});
await p.click('.tab[data-tab="done"]');
if(phone){ok(await until(async()=>/點這一週/.test((await st()).txt)),tag+' 手機：請點這一週');await p.waitForTimeout(900);if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_9這一週.png`});
  await p.evaluate(()=>doneWeekShow(wkStart(today())))}
ok(await until(async()=>(await st()).go==='結束練習'),tag+' 最後一步：結束練習');
s=await st();ok(s.hl===1&&await p.evaluate(()=>{const e=state.events.find(x=>x.name==='測試使用教學');return !!document.querySelector(`#doneList [data-done="${e.id}"].tour-hl`)}),tag+' 指著剛完成的那張 '+JSON.stringify(s));
ok(await inView(),tag+' 氣泡在畫面內');
await p.waitForTimeout(500);await p.screenshot({path:`${OUT}/tour_${tag}_10完成紀錄.png`});
await p.click('[data-tournext]');await p.waitForTimeout(900);
s=await st();ok(!s.on&&s.mark==='1'&&s.hl===0,tag+' 結束：收掉並記下 '+JSON.stringify(s));
ok(await p.evaluate(b=>JSON.stringify(state)===b,before),tag+' 結束後資料跟開始前一模一樣（練習的卡片都清掉）');
ok(net.commits.length===puts0,tag+' 練習中沒有任何寫入');
/* 中途結束也換回來；設定「重看新手引導」直接開始 */
await p.evaluate(()=>setSection('live'));await p.waitForTimeout(900);
await p.click('#setBtn');await p.waitForTimeout(900);
ok(await p.$('#setOv [data-tour-replay]')!==null,tag+' 設定有「重看新手引導」');
await p.click('#setOv [data-tour-replay]');await p.waitForTimeout(1300);
s=await st();ok(s.on&&s.n.startsWith('練習 1／')&&await p.evaluate(()=>!setOpen),tag+' 重看：設定關掉、直接從第一步開始 '+JSON.stringify(s));
await p.click('#addEvent');await p.waitForTimeout(500);await p.click('[data-fabadd="text"]');await p.waitForTimeout(900);await p.keyboard.type('中途');await p.waitForTimeout(300);
await p.click('[data-tourskip]');await p.waitForTimeout(1000);
ok(await p.evaluate(b=>!editing&&!lvOpen&&JSON.stringify(state)===b,before)&&!(await st()).on,tag+' 中途按「結束」：卡片收起、資料換回開始前');
ok(net.commits.length===puts0,tag+' 中途結束也沒有寫入');
/* 使用說明頁最上面「跟著做一次」 */
await p.evaluate(()=>{setShared('guide')});await p.waitForTimeout(1300);   /* 使用說明在主頁設定層；主頁點了進看板直接打開這一頁 */
ok(await p.locator('.gd-go [data-tour-replay]').count()===1,tag+' 使用說明最上面有「跟著做一次」');
if(tag==='m')await p.screenshot({path:`${OUT}/tour_${tag}_使用說明.png`});
await p.click('.gd-go [data-tour-replay]');await p.waitForTimeout(1300);
s=await st();ok(s.on&&s.n.startsWith('練習 1／')&&await p.evaluate(()=>!setOpen),tag+' 從使用說明開始 '+JSON.stringify(s));
await p.click('[data-tourskip]');await p.waitForTimeout(800);
/* 卡片上的刪除鈕（「完成」鈕 2026-11-25 拿掉：完成只有拖到右上角） */
await p.click('#events .cp');await p.waitForTimeout(1200);
let a=await p.evaluate(()=>({done:!!document.querySelector('.lc [data-lcdone]'),del:!!document.querySelector('.lc [data-lcdel]'),n:state.events.filter(e=>!e.doneAt).length}));
ok(!a.done&&a.del,tag+' 打開卡片：有「刪除」鈕、沒有「完成」鈕 '+JSON.stringify(a));
await p.click('.lc [data-lcdel]');await p.waitForTimeout(600);
ok(await p.evaluate(()=>$('#dlg').open&&/刪除/.test($('#dlgForm').textContent)),tag+' 刪除：先確認');
await p.click('#dlgForm [data-act=cancel]');await p.waitForTimeout(500);
ok(await p.evaluate(n=>state.events.filter(e=>!e.doneAt).length===n,a.n),tag+' 取消：卡片還在');
{const errs=p.errs.filter(e=>!/404/.test(e));ok(!errs.length,tag+' 沒有錯誤 '+errs.join('|'))}
await b.close()}
process.exitCode=bad?1:0})();
