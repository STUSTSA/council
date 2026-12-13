/* stk1：功能列的擴充套組（2026-12-06，DievE：會長室、秘書處改成各部門一樣的功能列，長按功能列再滑＝換到自己的擴充套組；nav.js 的換組手勢、config.js 的 EXT_TABS）。
   1. 一般部門（權益部）只有一組、沒有小點；長按滑動不會換組
   2. 秘書處：第一組跟各部門一樣（即時回報、完成紀錄、進度）；不用長按，在列上直接往上滑：一滑列就浮起（.stacking）、小點出現，整塊分頁列像雙面板翻到「點名｜會議資料」，畫面到點名頁（第一次＝第一格），鏡片在點名
   3. 往下滑回一般組＝回到原本那一頁（即時回報）；慢慢滑不夠（10px）彈回、不換組；先左右移動＝照舊拖鏡片，不換組；點分頁照舊；桌面在列上捲滾輪也能換組
   4. 桌面 1366：直立列往左滑＝換組；列的高度在兩組之間不變
   5. 會長室：擴充組＝預約審核｜收藏一覽；舊網址 ?tab=ext 到預約審核；首頁「預約會長」連到 ?tab=book
   6. 沒有 console 錯誤
   node stk1.js [截圖資料夾] */
const c=require('./common');c.serveDept=true;const out=process.argv[2];
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const {b,mk}=await c.setup(__dirname+'/data_test.json');
const open=async(d,w,h,touch,q='')=>{c.q='?d='+d+q;const p=await mk(w,h,'light',touch);await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(600);return p};
const tabs=p=>p.evaluate(()=>[...document.querySelectorAll('#tabbar .tb-tabs:not(.tb-ghost) .tab')].map(b=>b.dataset.tab).join());
const ctr=p=>p.evaluate(()=>{const e=document.querySelector('#tabbar .tb-tabs:not(.tb-ghost) .tab.on')||document.querySelector('#tabbar .tb-tabs:not(.tb-ghost) .tab');const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,rail:innerWidth>=900}});
const swipe=async(p,d,steps=10)=>{const r=await ctr(p);await p.mouse.move(r.x,r.y);await p.mouse.down();let st=null;
  for(let i=1;i<=steps;i++){const v=d*i/steps;await (r.rail?p.mouse.move(r.x+v,r.y):p.mouse.move(r.x,r.y+v));await p.waitForTimeout(steps>10?40:16);
    if(i===Math.ceil(steps/2)){await p.waitForTimeout(300);st=await p.evaluate(()=>({s:document.getElementById('tabbar').classList.contains('stacking'),dots:getComputedStyle(document.querySelector('#tabbar .tb-dots')||document.body).opacity,rot:document.querySelector('#tabbar .tb-main').style.rotate}))}}
  await p.mouse.up();await p.waitForTimeout(900);return st};
/* 1 一般部門 */
{const p=await open('rights',390,844,true);
 ok(await tabs(p)==='live,done,progress,cal'&&!(await p.$('#tabbar .tb-dots')),'權益部：只有一組（即時回報、完成紀錄、進度、行事曆），沒有小點');
 await swipe(p,-60);ok(await p.evaluate(()=>curSec)==='live'&&await tabs(p)==='live,done,progress,cal','權益部：長按往上滑不換組');
 ok(p.errs.length===0,'權益部沒有錯誤 '+p.errs.join('|'));await p.close()}
/* 2、3 秘書處手機 */
{const p=await open('secretariat',390,844,true);
 const t0=await tabs(p);ok(t0==='live,done,progress,cal','秘書處第一組跟各部門一樣四格（完成紀錄自己一格，2026-12-07；行事曆 2026-12-13）：'+t0);
 const st=await swipe(p,-60);ok(st.s&&st.dots==='1','直接往上滑（不用長按）：滑的時候列浮起、小點出現');
 ok(/^x /.test(st.rot||''),'滑到一半：整塊分頁列繞水平軸翻（雙面板）：'+st.rot);
 if(out)await p.screenshot({path:out+'/秘書處_手機_點名.png'});
 ok(await tabs(p)==='attend,agenda','往上滑：換到擴充組（點名、會議資料）：'+await tabs(p));
 ok(await p.evaluate(()=>curSec)==='attend'&&await p.evaluate(()=>document.querySelector('#tabbar .tab.on')?.dataset.tab)==='attend','畫面到點名頁、鏡片在點名');
 ok(await p.evaluate(()=>!!document.querySelector('.sgroup[data-sec=attend].cur #attPanel')&&!!document.querySelector('.sgroup[data-sec=agenda] #agEntry')),'點名、會議資料各自一頁');
 ok(await p.evaluate(()=>!document.querySelector('#tabbar .tb-main').style.rotate&&document.querySelectorAll('#tabbar .tab').length===2),'翻完板子轉正、只剩新的那一組');
 await p.click('#tabbar .tab[data-tab=agenda]');await p.waitForTimeout(700);ok(await p.evaluate(()=>curSec)==='agenda','點「會議資料」到會議資料頁');
 await swipe(p,60);ok(await p.evaluate(()=>curSec)==='live'&&await tabs(p)===t0,'往下滑：回一般組、回到即時回報');
 await swipe(p,-60);ok(await p.evaluate(()=>curSec)==='agenda','再滑回擴充組：回到上次停的會議資料');
 await swipe(p,60);
 await swipe(p,-14,14);ok(await p.evaluate(()=>curSec)==='live','慢慢滑 14px（扣掉起步 8px 只動 6px）不夠：彈回、不換組');
 {const r=await ctr(p);await p.mouse.move(r.x,r.y);await p.mouse.down();await p.mouse.move(r.x+20,r.y);await p.mouse.move(r.x+40,r.y);await p.waitForTimeout(100);await p.mouse.move(r.x+40,r.y-60);await p.mouse.up();await p.waitForTimeout(900);
  ok(await p.evaluate(()=>!document.getElementById('tabbar').classList.contains('stacking'))&&await tabs(p)===t0,'先左右移動＝拖鏡片，之後再往上也不換組')}
 await p.click('#tabbar .tab[data-tab=done]');await p.waitForTimeout(700);ok(await p.evaluate(()=>curSec)==='done'&&await tabs(p)===t0,'點分頁照舊（不會被當成換組）');
 ok(p.errs.length===0,'秘書處手機沒有錯誤 '+p.errs.join('|'));await p.close()}
/* 4 桌面 */
{const p=await open('secretariat',1366,768,false);
 const h0=await p.evaluate(()=>document.querySelector('#tabbar .tb-main').offsetHeight);
 await swipe(p,-60);ok(await p.evaluate(()=>curSec)==='attend','桌面：往左滑換到擴充組');
 ok(await p.evaluate(()=>document.querySelector('#tabbar .tb-main').offsetHeight)===h0,'桌面：列的高度不變 '+h0);
 if(out)await p.screenshot({path:out+'/秘書處_1366_點名.png'});
 await swipe(p,60);ok(await p.evaluate(()=>curSec)==='live','桌面：往右滑回一般組');
 {const r=await ctr(p);await p.mouse.move(r.x,r.y);await p.mouse.wheel(0,120);await p.waitForTimeout(900);ok(await p.evaluate(()=>curSec)==='attend','桌面：在列上往下捲滾輪＝換到擴充組');
  await p.waitForTimeout(400);await p.mouse.wheel(0,-120);await p.waitForTimeout(900);ok(await p.evaluate(()=>curSec)==='live','桌面：往上捲回一般組')}
 ok(p.errs.length===0,'桌面沒有錯誤 '+p.errs.join('|'));await p.close()}
/* 5 會長室 */
{const p=await open('president',390,844,true,'&tab=ext');
 ok(await p.evaluate(()=>curSec)==='book'&&await tabs(p)==='book,fav','會長室：舊網址 ?tab=ext 到預約審核，列上是擴充組（預約審核、收藏一覽）');
 ok(await p.evaluate(()=>!!document.querySelector('.sgroup[data-sec=fav] #favPanel')&&!!document.querySelector('.sgroup[data-sec=fav] #docsPanel')&&!document.querySelector('#attPanel,#agEntry')),'收藏一覽頁有收藏清單與文件；沒有秘書處的面板');
 await p.click('#tabbar .tab[data-tab=fav]');await p.waitForTimeout(700);if(out)await p.screenshot({path:out+'/會長室_手機_收藏一覽.png'});
 ok(p.errs.length===0,'會長室沒有錯誤 '+p.errs.join('|'));await p.close()}
{const fs=require('fs');const src=fs.readFileSync(__dirname+'/../../core/js/home.js','utf8')+fs.readFileSync(__dirname+'/../../core/js/booking.js','utf8');
 ok(!/tab=ext/.test(src)&&/president&tab=book/.test(src),'首頁與預約卡的連結改成 ?tab=book')}
await b.close();console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
