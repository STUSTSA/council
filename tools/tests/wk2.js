/* wk2：每週報告（week.js 的畫面、weekly.js 的 weekAutoSync／weekDotSync；2026-12-25 起在即時回報那一頁：電腦右欄 #wkPane、手機底部拉上來的 #wkSheet）。用 data_test.json，頁面時間固定在 2026-10-30（週五，那一週＝10/26 – 11/01）。
   週五起先出現下一週那一份、排最前面；沒有完成的卡片但有報告的週也列得出來、不重複；沒有報告的週寫「這週沒有報告」；這一輪的報告自動更新（不用按「生成」，沒有「新增」「編輯」），任何一次儲存順手存成一份、不會多一份；
   以前手動調整過的照舊不自動改、可以改回自動；設定裡沒有每週報告；沒產出報告的週五起，即時回報分頁鈕有紅點；全站沒有「每週概述」字樣。手機與桌面同時跑。 */
const c=require('./common');
const NOW=new Date('2026-10-30T10:00:00');
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
await Promise.all([[390,780,true,'mob'],[1366,800,false,'desk']].map(async([w,h,touch,tag])=>{
 const {b,mk,login,remote}=await c.setup(__dirname+'/data_test.json');
 const p=await mk(w,h,'light',touch);await p.context().clock.setFixedTime(NOW);await p.reload();await p.waitForTimeout(1800);
 await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});
 const R=touch?'#wkSheet':'#wkPane',show=async()=>{if(touch&&await p.evaluate(()=>!wsOn)){await p.click('#wkBar');await p.waitForTimeout(700)}},hide=async()=>{if(touch&&await p.evaluate(()=>wsOn)){await p.evaluate(()=>wsClose());await p.waitForTimeout(600)}};
 const go=async w=>{await p.evaluate(w=>wkGo(w),w);await p.waitForTimeout(600)},txt=()=>p.$eval(R,e=>e.innerText);
 /* 選一週的清單：最新到最舊、不重複 */
 await show();
 const weeks=await p.$$eval(R+' .wr-sel [data-v]',x=>x.map(e=>e.dataset.v)),sorted=[...new Set(weeks)].sort().reverse();
 ok(weeks.length>2&&weeks.join()===sorted.join(),tag+'：選一週：最新到最舊、沒有重複：'+weeks.join(','));
 ok(weeks.includes('2026-09-21'),tag+'：沒有完成的卡片、但有每週報告的週（9/21）也列得出來');
 ok(weeks[0]==='2026-11-02'&&await p.evaluate(()=>wkCur())==='2026-11-02'&&/下週/.test(await txt()),tag+'：週五：下一週（11/02）先出現、排最前面、標「下週」');
 ok(await p.evaluate(()=>repWeek('2026-10-28')==='2026-10-26'&&repWeek('2026-10-29')==='2026-10-26'&&repWeek('2026-10-30')==='2026-11-02'&&repWeek('2026-11-01')==='2026-11-02'&&repWeek('2026-11-02')==='2026-11-02'),tag+'：報告歸哪一週：週一到週四當週、週五到週日下一週');
 /* 沒有登入（不能編輯）、這一輪也沒有人存過：照看得到的卡片當場排，不是空的 */
 ok(/完成事項/.test(await txt())&&/週例行政工作回報/.test(await txt()),tag+'：還沒登入：這一輪的報告也看得到內容');
 await go('2026-10-26');
 ok(/每週報告/.test(await txt())&&/權益部/.test(await txt())&&await p.$$eval(R+' .wr-l',x=>x.length>3),tag+'：上一週：看得到那一週存起來的報告內容');
 ok(!(await p.$('[data-genweek],[data-addweek],[data-editweek]')),tag+'：沒有「生成」「新增」「編輯」');
 await p.screenshot({path:`wk2_${tag}_rep.png`});
 /* 沒有報告的週 */
 await p.evaluate(()=>{state.weeks=state.weeks.filter(x=>wkStart(x.date)!=='2026-10-26');renderWeek();weekDotSync()});await p.waitForTimeout(400);
 ok(await p.evaluate(()=>wkCur()==='2026-10-26')?/這週沒有報告/.test(await txt()):true,tag+'：沒有報告的週寫「這週沒有報告」');
 ok(await p.$eval('#tabbar [data-tab=live]',e=>e.classList.contains('due')),tag+'：週五起還沒產出：即時回報分頁鈕有紅點');
 await p.screenshot({path:`wk2_${tag}_none.png`});await go('2026-11-02');await hide();
 /* 自動更新（登入後）：做過的事自動出現 */
 await login(p);await p.waitForTimeout(600);await p.click('#tabbar [data-tab=live]');await p.waitForTimeout(600);
 const n0=await p.evaluate(()=>state.weeks.length);
 await p.evaluate(()=>{const e=state.events.find(x=>!x.doneAt);e.report=true;e.reportAt=nowStr();window.__ev=e.name;render()});await p.waitForTimeout(500);await show();
 const ev=await p.evaluate(()=>window.__ev),a1=await p.evaluate(R=>({w:wkCur(),auto:/自動更新/.test(document.querySelector(R+' .wr-d').textContent),txt:document.querySelector(R+' .wr-b').innerText,n:state.weeks.length}),R);
 ok(a1.w==='2026-11-02'&&a1.auto&&a1.n===n0&&/週例行政工作回報/.test(a1.txt)&&a1.txt.includes(ev),tag+'：下一週那一份：剛標的報告直接看得到（還沒存任何東西）、寫「自動更新」 '+JSON.stringify({...a1,txt:a1.txt.length}));
 await p.screenshot({path:`wk2_${tag}_next.png`});
 /* 編輯者這一輪已經自動排出內容（還沒存）＝紅點不亮（沒有可以按的事） */
 const dot=await p.evaluate(()=>{weekDotSync();return {n:weekLive().n,due:document.querySelector('#tabbar [data-tab=live]').classList.contains('due')}});
 ok(dot.n>0&&!dot.due,tag+'：編輯者、這一輪已有內容（還沒存）：分頁鈕沒有紅點 '+JSON.stringify(dot));
 await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 const a2=await p.evaluate(()=>state.weeks.filter(x=>x.date==='2026-11-02').map(x=>({live:wkLive(x),t:x.text})));
 ok(a2.length===1&&a2[0].live&&/週例行政工作回報/.test(a2[0].t)&&remote().weeks.some(x=>x.date==='2026-11-02'&&x.auto),tag+'：任何一次儲存都順手把這一輪的報告存起來（日期下週一、自動）');
 ok(await p.evaluate(()=>!weekDue('2026-10-30')&&!weekDue('2026-11-05')&&weekDue('2026-11-06')),tag+'：有了報告紅點熄掉，到下個週五再亮');
 await p.evaluate(()=>{const e=state.events.filter(x=>!x.doneAt)[1];e.doneAt=today();window.__ev2=e.name});
 await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>{const w=state.weeks.filter(x=>x.date==='2026-11-02');return w.length===1&&w[0].text.includes(window.__ev2)}),tag+'：完成一張卡片後再存：同一份報告跟著更新，不會多一份');
 ok(!(await p.$('[data-editweek],[data-addweek]')),tag+'：登入後也沒有「編輯」「新增」（只走自動產生）');
 /* 以前手動調整過（auto:false）的這一輪報告：照存的畫，出現「改回自動更新」 */
 await p.evaluate(()=>{state.weeks.filter(x=>x.date==='2026-11-02').forEach(x=>Object.assign(x,{text:'以前自己寫的報告',auto:false}));renderWeek()});await p.waitForTimeout(400);
 await p.evaluate(()=>{state.events.filter(x=>!x.doneAt)[0].doneAt=today()});await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 const a3=await p.evaluate(R=>({w:state.weeks.filter(x=>x.date==='2026-11-02').map(x=>[x.auto,x.text]),auto:/自動更新/.test(document.querySelector(R+' .wr-d').textContent),back:!!document.querySelector(R+' [data-autoweek]')}),R);
 ok(a3.w.length===1&&a3.w[0][0]===false&&a3.w[0][1]==='以前自己寫的報告'&&!a3.auto&&a3.back,tag+'：以前手動調整過的照舊不自動改，出現「改回自動更新」 '+JSON.stringify(a3));
 await p.click(R+' [data-autoweek]');await p.waitForTimeout(1500);
 ok(await p.evaluate(R=>{const w=state.weeks.filter(x=>x.date==='2026-11-02');return w.length===1&&wkLive(w[0])&&/週例行政工作回報/.test(w[0].text)&&/自動更新/.test(document.querySelector(R+' .wr-d').textContent)},R),tag+'：按「改回自動更新」：變回自動、內容重排');
 await p.screenshot({path:`wk2_${tag}_auto.png`});
 /* 設定與全站字樣 */
 ok(!(await p.evaluate(()=>/每週概述/.test(document.documentElement.innerText+document.title))),tag+'：畫面上沒有「每週概述」');
 await hide();await p.click('#setBtn');await p.waitForTimeout(900);
 ok(!(await p.$('#setOv [data-set=week],#weekWrap')),tag+'：設定裡沒有每週概述／每週報告入口');
 ok(p.errs.length===0,tag+'：沒有 console 錯誤 '+p.errs.join('|'));
 await b.close();
}));
console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
