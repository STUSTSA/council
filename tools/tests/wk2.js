/* wk2：每週報告（原「每週概述」，2026-11-21 搬進完成紀錄；views.js 的 repHTML、events.js、weekly.js 的 weekDotSync）。用 data_test.json，頁面時間固定在 2026-10-30（週五，那一週＝10/26 – 11/01）。
   進到某一週：最上方固定一張「每週報告」卡，點開是那一週的報告；沒有完成紀錄的週也列得出來、也進得去；沒有報告的週寫「這週還沒有報告」；這一輪那一週的報告自動更新（不用按「生成」；2026-12-19 起沒有手動編輯、新增，以前手動調整過的可以改回自動）；
   設定裡不再有「每週概述」；沒產出報告的週五起，完成紀錄分頁鈕有紅點；全站沒有「每週概述」字樣。手機與桌面各跑一次。 */
const c=require('./common');
const NOW=new Date('2026-10-30T10:00:00');
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
for(const [w,h,touch,tag] of [[390,780,true,'mob'],[1366,800,false,'desk']]){
 const {b,mk,login,remote}=await c.setup(__dirname+'/data_test.json');
 const p=await mk(w,h,'light',touch);await p.context().clock.setFixedTime(NOW);await p.reload();await p.waitForTimeout(1800);
 await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});
 await p.evaluate(()=>setSection('done',{instant:true}));await p.waitForTimeout(600);
 /* 電腦三欄（2026-12-06）：每週報告在中間那欄 #doneRep、直接攤開（標題列 .wk-hd，不是可收合的 summary）；手機照舊在 #doneList 裡、可收合 */
 const R=touch?'#doneList .wk-rep':'#doneRep .wk-rep',HD=touch?'summary':'.wk-hd';
 const weeks=await p.$$eval('#wksWal .hm-wc',x=>x.map(e=>e.dataset.week));
 ok(weeks.includes('2026-09-21'),tag+'：沒有完成紀錄、但有每週報告的週（9/21）也列得出來：'+weeks.join(','));
 /* 2026-12-06：週五起下一週那張卡先出現、排最前面（這一週做的事是下一週開會用的），「生成」在那張卡；週一到週四不提前 */
 ok(weeks[0]==='2026-11-02',tag+'：週五：下一週（11/02）的卡先出現在最前面：'+weeks[0]);
 ok(await p.evaluate(()=>repWeek('2026-10-28')==='2026-10-26'&&repWeek('2026-10-29')==='2026-10-26'&&repWeek('2026-10-30')==='2026-11-02'&&repWeek('2026-11-01')==='2026-11-02'&&repWeek('2026-11-02')==='2026-11-02'),tag+'：報告歸哪一週：週一到週四當週、週五到週日下一週');
 await p.evaluate(()=>doneWeekShow('2026-10-26',{instant:true}));await p.waitForTimeout(1200);
 ok(await p.evaluate(()=>(doneWeek||doneWeeks(doneItems())[0][0])==='2026-10-26')&&!!(await p.$(R+' .week')),tag+'：進到本週：最上方有每週報告卡');
 const top=await p.evaluate(R=>{const r=document.querySelector(R).getBoundingClientRect(),c=document.querySelector('#doneList .cps').getBoundingClientRect();return r.top<c.top||r.right<=c.left},R);   /* 手機在上面、電腦三欄在左邊 */
 ok(top,tag+'：每週報告在完成紀錄卡片上面');
 ok(/每週報告/.test(await p.$eval(R+' .week '+HD,e=>e.textContent)),tag+'：卡片標題寫「每週報告」');
 if(touch){await p.click(R+' .week summary');await p.waitForTimeout(900)}
 ok(await p.$eval(R+' .week',e=>(e.open||e.classList.contains('flat'))&&e.querySelector('.week-text').textContent.includes('權益部')),tag+'：點開看到那一週的報告內容');
 ok(!(await p.$(R+' [data-addweek],'+R+' [data-editweek]')),tag+'：沒有「新增」「編輯」');
 ok(!(await p.$(R+' [data-genweek]')),tag+'：週五：本週那張沒有「生成」（改在下一週那張）');
 await p.screenshot({path:`wk2_${tag}_rep.png`});
 /* 沒有報告的週 */
 await p.evaluate(()=>{state.weeks=state.weeks.filter(x=>wkStart(x.date)!=='2026-10-26');renderDone();weekDotSync()});await p.waitForTimeout(400);
 ok(/這週還沒有報告/.test(await p.$eval(R,e=>e.textContent)),tag+'：沒有報告的週寫「這週還沒有報告」');
 ok(await p.$eval('#tabbar [data-tab=done]',e=>e.classList.contains('due')),tag+'：週五起還沒產出：完成紀錄分頁鈕有紅點');
 await p.screenshot({path:`wk2_${tag}_none.png`});
 /* 自動更新（登入後；2026-12-06：不用再按「生成」，做過的事自動出現，可以手動調整、改回自動） */
 await login(p);await p.waitForTimeout(600);await p.click('#tabbar [data-tab=done]');await p.waitForTimeout(600);
 const n0=await p.evaluate(()=>state.weeks.length);
 await p.evaluate(()=>{const e=state.events.find(x=>!x.doneAt);e.report=true;e.reportAt=nowStr();window.__ev=e.name});
 const repOk=await p.evaluate(()=>reportOn(state.events.find(x=>x.name===window.__ev)));
 await p.evaluate(()=>doneWeekShow('2026-11-02',{instant:true}));await p.waitForTimeout(1200);
 const a1=await p.evaluate(([R,HD])=>{const c=document.querySelector(R+' [data-weekauto]');return {card:!!c,badge:!!c&&/自動更新/.test(c.querySelector(HD).textContent),txt:c?c.querySelector('.week-text').textContent:'',gen:!!document.querySelector('[data-genweek]'),n:state.weeks.length}},[R,HD]);
 ok(a1.card&&a1.badge&&!a1.gen&&a1.n===n0&&/週例行政工作回報/.test(a1.txt)&&(!repOk||a1.txt.includes(await p.evaluate(()=>window.__ev))),tag+'：下一週那張：直接看到自動更新的報告（還沒存任何東西）、沒有「生成」鈕 '+JSON.stringify({...a1,txt:a1.txt.length}));
 if(tag==='mob')await p.screenshot({path:'wk2_mob_next.png'});
 /* 2026-12-21：編輯者這一輪已經自動排出內容（還沒存）＝紅點不亮（沒有可以按的事） */
 const dot=await p.evaluate(()=>{weekDotSync();return {n:weekLive().n,due:document.querySelector('#tabbar [data-tab=done]').classList.contains('due')}});
 ok(dot.n>0&&!dot.due,tag+'：編輯者、這一輪已有內容（還沒存）：完成紀錄分頁鈕沒有紅點 '+JSON.stringify(dot));
 await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 const a2=await p.evaluate(()=>state.weeks.filter(x=>x.date==='2026-11-02').map(x=>({live:wkLive(x),t:x.text})));
 ok(a2.length===1&&a2[0].live&&/週例行政工作回報/.test(a2[0].t)&&remote().weeks.some(x=>x.date==='2026-11-02'&&x.auto),tag+'：任何一次儲存都順手把這一週的報告存起來（日期下週一、自動）');
 ok(await p.evaluate(()=>!weekDue('2026-10-30')&&!weekDue('2026-11-05')&&weekDue('2026-11-06')),tag+'：有了報告紅點熄掉，到下個週五再亮');
 await p.evaluate(()=>{const e=state.events.filter(x=>!x.doneAt)[1];e.doneAt=today();window.__ev2=e.name});
 await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>{const w=state.weeks.filter(x=>x.date==='2026-11-02');return w.length===1&&w[0].text.includes(window.__ev2)}),tag+'：完成一張卡片後再存：同一份報告跟著更新，不會多一份');
 ok(!(await p.$(R+' [data-editweek],'+R+' [data-addweek]')),tag+'：登入後也沒有「編輯」「新增」（只走自動產生）');
 /* 以前手動調整過（auto:false）的這一週報告：照存的畫，出現「改回自動更新」 */
 await p.evaluate(()=>{state.weeks.filter(x=>x.date==='2026-11-02').forEach(x=>Object.assign(x,{text:'以前自己寫的報告',auto:false}));renderDone()});await p.waitForTimeout(500);
 await p.evaluate(()=>{state.events.filter(x=>!x.doneAt)[0].doneAt=today()});await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 const a3=await p.evaluate(R=>({w:state.weeks.filter(x=>x.date==='2026-11-02').map(x=>[x.auto,x.text]),badge:!!document.querySelector(R+' [data-weekauto]'),back:!!document.querySelector(R+' [data-autoweek]')}),R);
 ok(a3.w.length===1&&a3.w[0][0]===false&&a3.w[0][1]==='以前自己寫的報告'&&!a3.badge&&a3.back,tag+'：以前手動調整過的照舊不自動改，出現「改回自動更新」 '+JSON.stringify(a3));
 await p.click(R+' [data-autoweek]');await p.waitForTimeout(1500);
 ok(await p.evaluate(R=>{const w=state.weeks.filter(x=>x.date==='2026-11-02');return w.length===1&&wkLive(w[0])&&/週例行政工作回報/.test(w[0].text)&&!!document.querySelector(R+' [data-weekauto]')},R),tag+'：按「改回自動更新」：變回自動、內容重排');
 await p.screenshot({path:`wk2_${tag}_auto.png`});
 /* 設定與全站字樣 */
 ok(!(await p.evaluate(()=>/每週概述/.test(document.documentElement.innerText+document.title))),tag+'：畫面上沒有「每週概述」');
 await p.click('#setBtn');await p.waitForTimeout(900);
 ok(!(await p.$('#setOv [data-set=week],#weekWrap')),tag+'：設定裡沒有每週概述／每週報告入口');
 ok(p.errs.length===0,tag+'：沒有 console 錯誤 '+p.errs.join('|'));
 await b.close();
}
console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
