/* wk2：每週報告（原「每週概述」，2026-11-21 搬進完成紀錄；views.js 的 repHTML、events.js、weekly.js 的 weekDotSync）。用 data_test.json，頁面時間固定在 2026-10-30（週五，那一週＝10/26 – 11/01）。
   進到某一週：最上方固定一張「每週報告」卡，點開是那一週的報告（畫成「這週做完的事」「要在會議上說的事」兩個清單）；沒有完成紀錄的週也列得出來、也進得去；沒有報告的週寫「這週還沒有報告」；
   這一輪那一週：上面一顆送出狀態，「系統幫你整理好的」一直在最上面（不用按「生成」），每一項右邊有開關；「自己改一份」存了就交那份，「換回系統版本」回去（2026-12-13，DievE）；
   即時回報最上面一張「這週的每週報告」，點了到完成紀錄那一週；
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
 ok(await p.$eval(R+' .week',e=>(e.open||e.classList.contains('flat'))&&(e.querySelector('.wr-lists')||e.querySelector('.week-text'))&&/這週做完的事|權益部/.test(e.textContent)),tag+'：點開看到那一週的報告內容（兩個清單）');
 ok(await p.$$eval(R+' [data-addweek]',x=>x.length&&x.every(e=>getComputedStyle(e).display==='none')),tag+'：沒登入看不到「新增」');
 ok(!(await p.$(R+' [data-genweek]')),tag+'：週五：本週那張沒有「生成」（改在下一週那張）');
 await p.screenshot({path:`wk2_${tag}_rep.png`});
 /* 沒有報告的週 */
 await p.evaluate(()=>{state.weeks=state.weeks.filter(x=>wkStart(x.date)!=='2026-10-26');renderDone();weekDotSync()});await p.waitForTimeout(400);
 ok(/這週還沒有報告/.test(await p.$eval(R,e=>e.textContent)),tag+'：沒有報告的週寫「這週還沒有報告」');
 ok(await p.$eval('#tabbar [data-tab=done]',e=>e.classList.contains('due')),tag+'：週五起還沒產出：完成紀錄分頁鈕有紅點');
 await p.screenshot({path:`wk2_${tag}_none.png`});
 /* 即時回報最上面那張「這週的每週報告」：沒登入沒有 */
 ok(await p.evaluate(()=>{setSection('live',{instant:true});return !document.querySelector('#events .wr-live')}),tag+'：沒登入：即時回報沒有「這週的每週報告」');
 await p.evaluate(()=>setSection('done',{instant:true}));await p.waitForTimeout(400);
 /* 系統幫你整理好的（登入後；不用按「生成」，做過的事自動出現；兩個清單、每一項一個開關） */
 await login(p);await p.waitForTimeout(600);await p.click('#tabbar [data-tab=done]');await p.waitForTimeout(600);
 const n0=await p.evaluate(()=>state.weeks.length);
 await p.evaluate(()=>{const e=state.events.find(x=>!x.doneAt);e.report=true;e.reportAt=nowStr();window.__ev=e.name;window.__evId=e.id});
 const repOk=await p.evaluate(()=>reportOn(state.events.find(x=>x.name===window.__ev)));
 await p.evaluate(()=>doneWeekShow('2026-11-02',{instant:true}));await p.waitForTimeout(1200);
 const SYS=R+' [data-week="sys"]';
 const a1=await p.evaluate(([R,SYS])=>{const c=document.querySelector(SYS),h=c&&c.querySelector('.wk-hd');return {card:!!c,title:h?h.textContent:'',use:!!(h&&h.querySelector('.wr-use')),heads:c?[...c.querySelectorAll('.wr-h')].map(x=>x.firstChild.textContent):[],sw:c?c.querySelectorAll('.wr-li .sw[role=switch]').length:0,own:!!(c&&c.querySelector('[data-wkown]')),st:(document.querySelector(R+' .wr-top .wr-st')||{}).textContent,gen:!!document.querySelector('[data-genweek]'),n:state.weeks.length}},[R,SYS]);
 ok(a1.card&&/系統幫你整理好的/.test(a1.title)&&a1.use&&a1.heads.join()==='這週做完的事,要在會議上說的事'&&a1.sw>0&&a1.own&&!a1.gen&&a1.n===n0,tag+'：下一週那張：直接看到系統整理好的兩個清單與開關（還沒存任何東西）、沒有「生成」鈕 '+JSON.stringify(a1));
 ok(a1.st==='還沒送出',tag+'：還沒存過：狀態寫「還沒送出」 '+a1.st);
 ok(!repOk||await p.evaluate(SYS=>[...document.querySelectorAll(SYS+' [data-wkrep]')].some(x=>x.dataset.wkrep===window.__evId&&x.getAttribute('aria-checked')==='true'),SYS),tag+'：標了「報告」的卡片在「要在會議上說的事」、開關是開的');
 if(tag==='mob')await p.screenshot({path:'wk2_mob_next.png'});
 await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 const a2=await p.evaluate(()=>state.weeks.filter(x=>x.date==='2026-11-02').map(x=>({live:wkLive(x),t:x.text})));
 ok(a2.length===1&&a2[0].live&&/週例行政工作回報/.test(a2[0].t)&&remote().weeks.some(x=>x.date==='2026-11-02'&&x.auto),tag+'：任何一次儲存都順手把這一週的報告存起來（日期下週一、系統版本、公文格式）');
 ok(await p.$eval(R+' .wr-top .wr-st',e=>e.textContent==='已送出'),tag+'：存起來之後狀態寫「已送出」（不是雲端模式，沒有秘書處已閱）');
 ok(await p.evaluate(()=>!weekDue('2026-10-30')&&!weekDue('2026-11-05')&&weekDue('2026-11-06')),tag+'：有了報告紅點熄掉，到下個週五再亮');
 await p.evaluate(()=>{const e=state.events.filter(x=>!x.doneAt)[1];e.doneAt=today();window.__ev2=e.name;window.__ev2id=e.id});
 await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>{const w=state.weeks.filter(x=>x.date==='2026-11-02');return w.length===1&&w[0].text.includes(window.__ev2)}),tag+'：完成一張卡片後再存：同一份報告跟著更新，不會多一份');
 /* 開關：關掉「這週做完的事」的一項＝不放進報告（存在 skip，公文格式跟著拿掉）；再開回來 */
 const K=await p.evaluate(()=>'e:'+window.__ev2id);
 await p.click(`${SYS} [data-wkskip="${K}"]`);await p.waitForTimeout(1500);
 const a4=await p.evaluate(([SYS,K])=>{const w=state.weeks.find(x=>x.date==='2026-11-02'),b=document.querySelector(`${SYS} [data-wkskip="${K}"]`);return {skip:w.skip||[],has:w.text.includes(window.__ev2),off:!!b&&b.getAttribute('aria-checked')==='false'&&b.closest('.wr-li').classList.contains('off'),rem:(remote().weeks.find(x=>x.date==='2026-11-02')||{}).skip||[]}},[SYS,K]);
 ok(a4.skip.includes(K)&&!a4.has&&a4.off&&a4.rem.includes(K),tag+'：關掉一項：報告拿掉、這一項變淡、存進 skip '+JSON.stringify(a4));
 await p.click(`${SYS} [data-wkskip="${K}"]`);await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>{const w=state.weeks.find(x=>x.date==='2026-11-02');return !(w.skip||[]).length&&w.text.includes(window.__ev2)&&!('skip' in (remote().weeks.find(x=>x.date==='2026-11-02')||{}))}),tag+'：再開回來：報告放回去、skip 欄位拿掉');
 /* 「要在會議上說的事」的開關＝卡片的「報告」標記 */
 if(repOk){await p.click(`${SYS} [data-wkrep="${await p.evaluate(()=>window.__evId)}"]`);await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>{const e=state.events.find(x=>x.id===window.__evId);return !reportOn(e)}),tag+'：關掉要在會議上說的一項＝卡片不再標「報告」');
  await p.click(`${SYS} [data-wkrep="${await p.evaluate(()=>window.__evId)}"]`);await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>reportOn(state.events.find(x=>x.id===window.__evId))),tag+'：再開回來＝又標「報告」')}
 /* 自己改一份：存了就交這份，系統版本照樣在上面；換回系統版本 */
 await p.evaluate(()=>{window.__asked=[];window.__ask0=ask;ask=async(t,f)=>{window.__asked.push({t,v:f[0]&&f[0].value});return {text:'我自己寫的報告'}}});
 await p.click(`${SYS} [data-wkown]`);await p.waitForTimeout(1500);
 await p.evaluate(()=>{state.events.filter(x=>!x.doneAt)[0].doneAt=today()});await p.evaluate(()=>settingSave(()=>{},'已儲存'));await p.waitForTimeout(1500);
 const a3=await p.evaluate(([R,SYS])=>{const own=[...document.querySelectorAll(R+' .week')].find(x=>x.dataset.week!=='sys');return {t:window.__asked[0]&&window.__asked[0].t,v:window.__asked[0]&&window.__asked[0].v,w:state.weeks.filter(x=>x.date==='2026-11-02').map(x=>[x.auto,x.text]),sys:!!document.querySelector(SYS),sysUse:!!document.querySelector(SYS+' .wr-use'),own:own?own.textContent:'',ownUse:!!(own&&own.querySelector('.wr-use')),back:!!document.querySelector(R+' [data-wksys]'),ownBtn:!!document.querySelector(R+' [data-wkown]')}},[R,SYS]);
 ok(a3.t==='自己改一份每週報告'&&/週例行政工作回報/.test(a3.v||'')&&a3.w.length===1&&a3.w[0][0]===false&&a3.w[0][1]==='我自己寫的報告'&&a3.sys&&!a3.sysUse&&/你改過的版本/.test(a3.own)&&a3.ownUse&&a3.back&&!a3.ownBtn,tag+'：自己改一份：照公文格式起頭，存了交這份、之後存檔不再自動改；系統版本照樣在上面，出現「換回系統版本」 '+JSON.stringify(a3));
 await p.evaluate(R=>{const d=document.querySelector(R+' details.week');if(d)d.open=true},R);await p.waitForTimeout(300);   /* 手機：你改過的版本是可收合的卡片，先打開 */
 await p.click(R+' [data-wksys]');await p.waitForTimeout(1500);
 ok(await p.evaluate(([R,SYS])=>{const w=state.weeks.filter(x=>x.date==='2026-11-02');return window.__asked[1]&&window.__asked[1].t==='換回系統版本？'&&w.length===1&&wkLive(w[0])&&/週例行政工作回報/.test(w[0].text)&&!!document.querySelector(SYS+' .wr-use')&&!document.querySelector(R+' [data-wksys]')},[R,SYS]),tag+'：按「換回系統版本」：問一次、變回系統版本、內容重排');
 await p.evaluate(()=>{ask=window.__ask0});
 /* 即時回報最上面那張：登入後有，一句話說好了沒；點了到完成紀錄那一週 */
 await p.evaluate(()=>setSection('live',{instant:true}));await p.waitForTimeout(600);
 const lv=await p.evaluate(()=>{const c=document.querySelector('#events .wr-live');return c?{first:c===document.querySelector('#events').firstElementChild,t:c.textContent}:null});
 ok(lv&&lv.first&&/這週的每週報告/.test(lv.t)&&/已送出/.test(lv.t)&&/秘書處開會時會自動拿到/.test(lv.t),tag+'：即時回報最上面一張「這週的每週報告」 '+JSON.stringify(lv));
 await p.click('#events .wr-live');await p.waitForTimeout(1200);
 ok(await p.evaluate(()=>curSec===secOf('done')&&doneWeek===repWeek()),tag+'：點了到完成紀錄那一週');
 await p.screenshot({path:`wk2_${tag}_auto.png`});
 /* 設定與全站字樣 */
 ok(!(await p.evaluate(()=>/每週概述/.test(document.documentElement.innerText+document.title))),tag+'：畫面上沒有「每週概述」');
 await p.click('#setBtn');await p.waitForTimeout(900);
 ok(!(await p.$('#setOv [data-set=week],#weekWrap')),tag+'：設定裡沒有每週概述／每週報告入口');
 ok(p.errs.length===0,tag+'：沒有 console 錯誤 '+p.errs.join('|'));
 await b.close();
}
console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
