/* wk2：每週報告（views.js 的 repHTML、events.js、weekly.js）。用 data_test.json，頁面時間固定在 2026-10-30 10:00（週五）。
   2026-12-14 重做（DievE：0 學習成本；每週收哪天到哪天要清楚；卡片跟報告要連動，不要手打；介面要直覺）：
   - 收錄範圍＝週一 10:00 到下週一 10:00（util.js 的 rpKey／rpWin）；那一輪用結束的週一當名字（10/30 → 11/02），報告放在做事的那一週（10/26）的頁面。
   - 一張卡（.wr-card）：「11/02（一）的會議用」、「從 10/26（一）10:00 到 11/02（一）10:00」、時間條；兩個清單「這週完成的事」「這週還在推動的事」，全部從卡片自動帶。
   - 這一輪有更新的卡片自動進「還在推動」；沒更新的收在「沒有更新的卡片」，打開開關＝按「報告」。每一項點了打開那張卡。不能手打（沒有新增、編輯、自己改一份）。
   - 以前手打的版本：顯示、可以「換回自動整理」。即時回報最上面一張「這週的每週報告」，點了到那一週。手機與桌面各跑一次。 */
const c=require('./common');
const NOW=new Date('2026-10-30T10:00:00');
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
for(const [w,h,touch,tag] of [[390,780,true,'mob'],[1366,800,false,'desk']]){
 const {b,mk,login,remote}=await c.setup(__dirname+'/data_test.json');
 const p=await mk(w,h,'light',touch);await p.context().clock.setFixedTime(NOW);await p.reload();await p.waitForTimeout(1800);
 await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});
 await p.evaluate(()=>setSection('done',{instant:true}));await p.waitForTimeout(600);
 const R=touch?'#doneList .wk-rep':'#doneRep .wk-rep',CARD=R+' .wr-card';
 /* 一輪怎麼算 */
 ok(await p.evaluate(()=>repWeek()==='2026-11-02'&&rpKey('2026-11-02 09:59')==='2026-11-02'&&rpKey('2026-11-02 10:00')==='2026-11-09'&&rpKey('2026-10-26 10:00')==='2026-11-02'&&rpKey('2026-10-26 09:00')==='2026-10-26'),tag+'：週一 10:00 換下一份');
 ok(await p.evaluate(()=>wkKey({date:'2026-11-02'})==='2026-11-02'&&wkKey({date:'2026-10-30'})==='2026-11-02'&&wkKey({date:'2026-10-28'})==='2026-10-26'),tag+'：以前存的報告照以前的算法歸一輪（週五到週日歸下週一）');
 const weeks=await p.$$eval('#wksWal .hm-wc',x=>x.map(e=>e.dataset.week));
 ok(weeks[0]==='2026-10-26'&&weeks.includes('2026-09-14'),tag+'：最前面是這一週，不再先列下一週；9/21 那份報告放在做事的 9/14 那週：'+weeks.join(','));
 await p.evaluate(()=>doneWeekShow('2026-10-26',{instant:true}));await p.waitForTimeout(1200);
 const a0=await p.evaluate(CARD=>{const c=document.querySelector(CARD);return c?{t:c.textContent,bar:!!c.querySelector('.wr-bar i'),heads:[...c.querySelectorAll('.wr-h')].map(x=>x.firstChild.textContent),sw:c.querySelectorAll('.sw').length,hand:!!document.querySelector('[data-addweek],[data-editweek],[data-wkown]')}:null},CARD);
 ok(a0&&/11\/02（一）的會議用/.test(a0.t)&&/10\/26（一）10:00/.test(a0.t)&&/11\/02（一）10:00/.test(a0.t)&&a0.bar,tag+'：寫明哪天開會用、收哪天到哪天，有時間條 '+(a0&&a0.t.slice(0,80)));
 ok(a0&&a0.heads.join()==='這週完成的事,這週還在推動的事'&&!a0.sw&&!a0.hand,tag+'：兩個清單；沒登入沒有開關；沒有任何手打的入口 '+JSON.stringify(a0&&{h:a0.heads,sw:a0.sw,hand:a0.hand}));
 await p.screenshot({path:`wk2_${tag}_rep.png`});
 await p.evaluate(()=>doneWeekShow('2026-10-19',{instant:true}));await p.waitForTimeout(900);
 ok(await p.$eval(CARD,e=>/10\/26（一）的會議用/.test(e.textContent)&&/已截止/.test(e.textContent)&&/權益部 本週例行回報/.test(e.textContent)&&!e.querySelector('.sw')),tag+'：過去的週：顯示那時存的報告，寫「已截止」，只能看');
 ok(await p.evaluate(()=>{setSection('live',{instant:true});return !document.querySelector('#events .wr-live')}),tag+'：沒登入：即時回報沒有「這週的每週報告」');
 /* 登入：開關、自動帶 */
 await login(p);await p.waitForTimeout(600);await p.evaluate(()=>{setSection('done',{instant:true});doneWeekShow('2026-10-26',{instant:true})});await p.waitForTimeout(1200);
 const SYS=R+' [data-week="sys"]',AUTO='emvqlvpkgu9x6',STILL='emvpd2q3bes2i';
 const a1=await p.evaluate(([SYS,AUTO,STILL])=>{const c=document.querySelector(SYS);if(!c)return null;const pg=x=>c.querySelector(`[data-wkprog="${x}"]`);
   return {done:c.querySelectorAll('[data-wkskip]').length,auto:!!pg(AUTO)&&pg(AUTO).getAttribute('aria-checked')==='true'&&!pg(AUTO).closest('.wr-more'),still:!!pg(STILL)&&pg(STILL).getAttribute('aria-checked')==='false'&&!!pg(STILL).closest('.wr-more'),st:c.querySelector('.wr-st').textContent}},[SYS,AUTO,STILL]);
 ok(a1&&a1.done>0&&a1.auto&&a1.still&&a1.st==='還沒送出',tag+'：完成的卡片自動在「這週完成的事」；這一輪新增的卡片自動在「還在推動」；沒動過的收在「沒有更新的卡片」 '+JSON.stringify(a1));
 /* 2026-12-21（main #391）：編輯者這一輪已經自動排出內容＝紅點不亮 */
 const dot=await p.evaluate(()=>{weekDotSync();return {n:weekLive().n,due:document.querySelector('#tabbar [data-tab=done]').classList.contains('due')}});
 ok(dot.n>0&&!dot.due,tag+'：編輯者、這一輪已有內容：完成紀錄分頁鈕沒有紅點 '+JSON.stringify(dot));
 await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>{const w=state.weeks.filter(x=>x.date==='2026-11-02');return w.length===1&&wkLive(w[0])&&/週例行政工作回報/.test(w[0].text)&&w[0].text.includes('會議代表相關')&&remote().weeks.some(x=>x.date==='2026-11-02'&&x.auto)}),tag+'：任何一次儲存都把這一輪的報告存起來（日期是結束的週一），還在推動的卡片自動寫進去');
 ok(await p.$eval(SYS+' .wr-st',e=>e.textContent==='已送出'),tag+'：存起來之後狀態寫「已送出」');
 /* 完成的事：關掉＝拿掉、存進 skip；開回來 */
 const K=await p.$eval(SYS+' [data-wkskip]',e=>e.dataset.wkskip);
 await p.click(`${SYS} [data-wkskip="${K}"]`);await p.waitForTimeout(1500);
 ok(await p.evaluate(K=>{const w=state.weeks.find(x=>x.date==='2026-11-02'),b=document.querySelector(`[data-week="sys"] [data-wkskip="${K}"]`);return (w.skip||[]).includes(K)&&b.getAttribute('aria-checked')==='false'&&b.closest('.wr-li').classList.contains('off')},K),tag+'：關掉一項完成的事：記進 skip、變淡');
 ok(await p.evaluate(()=>{const h=document.querySelector('[data-week="sys"] .wr-h .num'),n=document.querySelectorAll('[data-week="sys"] .wr-sec:first-child .wr-li').length;return h.textContent===`${n-1}／${n}`}),tag+'：關掉一項後標題數字寫「放進報告的／列出的」，跟清單對得上');
 await p.click(`${SYS} [data-wkskip="${K}"]`);await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>!(state.weeks.find(x=>x.date==='2026-11-02').skip||[]).length),tag+'：再開回來：skip 拿掉');
 /* 還在推動：有更新的關掉＝skip；沒更新的打開＝按「報告」 */
 await p.click(`${SYS} [data-wkprog="${AUTO}"]`);await p.waitForTimeout(1500);
 ok(await p.evaluate(A=>{const w=state.weeks.find(x=>x.date==='2026-11-02');return (w.skip||[]).includes('p:'+A)&&!w.text.includes('會議代表相關')},AUTO),tag+'：關掉一張有更新的卡：報告拿掉');
 await p.click(`${SYS} [data-wkprog="${AUTO}"]`);await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>state.weeks.find(x=>x.date==='2026-11-02').text.includes('會議代表相關')),tag+'：開回來：報告放回去');
 await p.evaluate(SYS=>{const d=document.querySelector(SYS+' .wr-more');if(d)d.open=true},SYS);await p.waitForTimeout(300);
 await p.click(`${SYS} [data-wkprog="${STILL}"]`);await p.waitForTimeout(1500);
 ok(await p.evaluate(S=>{const e=state.events.find(x=>x.id===S);return reportOn(e)&&state.weeks.find(x=>x.date==='2026-11-02').text.includes(e.name)},STILL),tag+'：打開一張沒更新的卡：等於按「報告」，寫進報告');
 await p.evaluate(SYS=>{const d=document.querySelector(SYS+' .wr-more');if(d)d.open=true},SYS);
 await p.click(`${SYS} [data-wkprog="${STILL}"]`);await p.waitForTimeout(1500);
 ok(await p.evaluate(S=>!reportOn(state.events.find(x=>x.id===S)),STILL),tag+'：再關掉：取消「報告」');
 /* 以前手打的版本：顯示、可以換回自動整理 */
 await p.evaluate(()=>{const w=state.weeks.find(x=>x.date==='2026-11-02');w.auto=false;w.text='我自己寫的報告';renderDone();window.__asked=[];window.__ask0=ask;ask=async t=>{window.__asked.push(t);return true}});await p.waitForTimeout(600);
 ok(await p.$eval(CARD,e=>!!e.querySelector('.wr-own [data-wksys]')&&/我自己寫的報告/.test(e.textContent)),tag+'：以前手打的版本照樣顯示，有「換回自動整理」');
 await p.click(CARD+' [data-wksys]');await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>{const w=state.weeks.find(x=>x.date==='2026-11-02');return window.__asked[0]==='換回自動整理？'&&wkLive(w)&&/週例行政工作回報/.test(w.text)&&!!document.querySelector('[data-week="sys"]')}),tag+'：換回自動整理：問一次、變回自動整理');
 await p.evaluate(()=>{ask=window.__ask0});
 /* 點一項＝打開那張卡 */
 await p.click(`${SYS} [data-wrcard="live:${AUTO}"]`);await p.waitForTimeout(1500);
 ok(await p.evaluate(A=>{const c=lcCur();return curSec===secOf('live')&&!!c&&c[0]==='live'&&c[1]===A},AUTO),tag+'：點報告裡的一項：打開那張卡');
 await p.evaluate(()=>{const c=lcCur();if(c)lcShow(c[0],null)});await p.waitForTimeout(600);
 /* 即時回報最上面那張 */
 await p.evaluate(()=>setSection('live',{instant:true}));await p.waitForTimeout(600);
 const lv=await p.evaluate(()=>{const c=document.querySelector('#events .wr-live');return c?{first:c===document.querySelector('#events').firstElementChild,t:c.textContent}:null});
 ok(lv&&lv.first&&/這週的每週報告/.test(lv.t),tag+'：即時回報最上面一張「這週的每週報告」 '+JSON.stringify(lv));
 await p.click('#events .wr-live');await p.waitForTimeout(1200);
 ok(await p.evaluate(()=>curSec===secOf('done')&&doneWeek===addDays(repWeek(),-7)),tag+'：點了到完成紀錄、報告所在的那一週');
 await p.screenshot({path:`wk2_${tag}_auto.png`});
 ok(!(await p.evaluate(()=>/每週概述/.test(document.documentElement.innerText+document.title))),tag+'：畫面上沒有「每週概述」');
 ok(p.errs.length===0,tag+'：沒有 console 錯誤 '+p.errs.join('|'));
 await b.close();
}
console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
