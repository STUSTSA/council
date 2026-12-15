/* stk1：工具列長按浮出的選項（2026-12-13，DievE：「放棄智慧堆疊的呈現」；取代 2026-12-06 的翻面換套組；nav.js 的 tbMenu、config.js 的 EXT_SECS、follow.js 的 FAVV）。
   1. 一般部門（權益部）：四格（即時回報、完成紀錄、進度、行事曆），沒有一格有選項；長按不浮出東西、照舊換頁
   2. 秘書處手機：長按「完成紀錄」浮出「會議資料」「點名」（role=menu）；選了到那一頁、鏡片停在完成紀錄；放開那一下不算點完成紀錄；點背景收起、焦點回到那一格
   3. 秘書處鍵盤：完成紀錄上按往右鍵（桌面直立列；手機橫排是往上鍵）打開、上下鍵移動、Enter 選、Esc 收起；桌面選單在那一格右邊
   4. 會長室：四格，前三格長按浮出「自己」「收藏」（menuitemradio）；選收藏＝那一區換成收藏（標題、自己才用的面板藏起來、+ 圓鈕不出現）；選自己回來；
      預約審核在行事曆分頁左欄；舊網址 ?tab=book、?tab=fav、?tab=ext 照樣開得了；行事曆那一格沒有選項
   5. 沒有 console 錯誤
   node stk1.js [截圖資料夾] */
const c=require('./common');c.serveDept=true;const out=process.argv[2];
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const {b,mk}=await c.setup(__dirname+'/data_test.json');
const open=async(d,w,h,touch,q='')=>{c.q='?d='+d+q;const p=await mk(w,h,'light',touch);await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(600);return p};
const tabs=p=>p.evaluate(()=>[...document.querySelectorAll('#tabbar .tab')].map(b=>b.dataset.tab).join());
const at=(p,k)=>p.evaluate(k=>{const r=document.querySelector(`#tabbar .tab[data-tab=${k}]`).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,top:r.top,right:r.right}},k);
const hold=async(p,k,ms=650)=>{const r=await at(p,k);await p.mouse.move(r.x,r.y);await p.mouse.down();await p.waitForTimeout(ms);await p.mouse.up();await p.waitForTimeout(500)};
const menu=p=>p.evaluate(()=>{const m=document.getElementById('tbMenu');if(!m||m.hidden)return null;const box=m.querySelector('[role=menu]'),r=box.getBoundingClientRect(),os=[...box.querySelectorAll('.tbm-opt')];
  return {label:box.getAttribute('aria-label'),items:os.map(o=>o.textContent.trim()),roles:os.map(o=>o.getAttribute('role')),checked:os.map(o=>o.getAttribute('aria-checked')),
    focus:document.activeElement&&document.activeElement.textContent.trim(),top:r.top,bottom:r.bottom,left:r.left}});
const pick=async(p,t)=>{await p.evaluate(t=>[...document.querySelectorAll('#tbMenu .tbm-opt')].find(o=>o.textContent.trim()===t).click(),t);await p.waitForTimeout(800)};
/* 1 一般部門 */
{const p=await open('rights',390,844,true);
 ok(await tabs(p)==='live,done,progress,cal','權益部：四格（即時回報、完成紀錄、進度、行事曆）');
 ok(await p.evaluate(()=>!document.querySelector('#tabbar .tab[aria-haspopup]')),'權益部：沒有一格有選項');
 await hold(p,'done');ok(!(await menu(p))&&await p.evaluate(()=>curSec)==='done','權益部：長按完成紀錄不浮出選項，照舊到完成紀錄');
 ok(p.errs.length===0,'權益部沒有錯誤 '+p.errs.join('|'));await p.close()}
/* 2 秘書處手機 */
{const p=await open('secretariat',390,844,true);
 ok(await tabs(p)==='live,done,progress,cal','秘書處：跟各部門一樣四格');
 ok(await p.evaluate(()=>document.querySelector('#tabbar .tab[data-tab=done]').getAttribute('aria-haspopup')==='menu'&&document.querySelectorAll('#tabbar .tab[aria-haspopup]').length===1),'只有完成紀錄有選項（aria-haspopup=menu）');
 await hold(p,'done');const m=await menu(p);
 ok(m&&m.items.join()==='會議資料,點名'&&m.roles.every(r=>r==='menuitem'),'長按完成紀錄：浮出「會議資料」「點名」 '+JSON.stringify(m&&m.items));
 ok(await p.evaluate(()=>curSec)==='live','放開那一下不算點完成紀錄（還在即時回報）');
 const d=await at(p,'done');ok(m&&m.bottom<=d.top+1,'選單在那一格上面');
 ok(await p.evaluate(()=>document.querySelector('#tabbar .tab[data-tab=done]').getAttribute('aria-expanded'))==='true','那一格 aria-expanded=true');
 if(out)await p.screenshot({path:out+'/秘書處_手機_長按完成紀錄.png'});
 await pick(p,'點名');
 ok(await p.evaluate(()=>curSec)==='attend'&&await p.evaluate(()=>document.querySelector('#tabbar .tab.on')?.dataset.tab)==='done','選「點名」：到點名頁、鏡片停在完成紀錄');
 ok(await p.evaluate(()=>!!document.querySelector('.sgroup[data-sec=attend].cur #attPanel')&&!!document.querySelector('.sgroup[data-sec=agenda] #agEntry')),'點名、會議資料各自一頁');
 ok(await p.evaluate(()=>/點名/.test(document.querySelector('#tabbar .tab[data-tab=done]').getAttribute('aria-label'))),'螢幕閱讀器念得出現在在點名');
 await hold(p,'done');ok((await menu(p)).focus==='點名','再長按：焦點在現在那一項');
 await p.evaluate(()=>document.querySelector('#tbMenu [data-tbx]').click());await p.waitForTimeout(500);
 ok(!(await menu(p))&&await p.evaluate(()=>document.activeElement&&document.activeElement.dataset.tab)==='done','點背景收起、焦點回到完成紀錄');
 await hold(p,'done');await pick(p,'會議資料');ok(await p.evaluate(()=>curSec)==='agenda','選「會議資料」到會議資料頁');
 await p.click('#tabbar .tab[data-tab=done]');await p.waitForTimeout(700);ok(await p.evaluate(()=>curSec)==='done','點完成紀錄（不長按）照舊回完成紀錄');
 await p.click('#tabbar .tab[data-tab=live]');await p.waitForTimeout(700);ok(await p.evaluate(()=>curSec)==='live','點即時回報照舊');
 ok(p.errs.length===0,'秘書處手機沒有錯誤 '+p.errs.join('|'));await p.close()}
/* 3 秘書處鍵盤（桌面） */
{const p=await open('secretariat',1366,768,false);
 await p.focus('#tabbar .tab[data-tab=done]');await p.keyboard.press('ArrowRight');await p.waitForTimeout(500);
 const m=await menu(p),d=await at(p,'done');
 ok(m&&m.items.join()==='會議資料,點名'&&m.left>=d.right,'桌面：完成紀錄上按往右鍵打開，選單在那一格右邊');
 ok(m&&m.focus==='會議資料'&&m.label==='完成紀錄的選項','焦點在第一項；選單有名稱');
 await p.keyboard.press('ArrowDown');ok((await menu(p)).focus==='點名','往下鍵移到點名');
 await p.keyboard.press('ArrowDown');ok((await menu(p)).focus==='會議資料','到底再往下回到第一項');
 await p.keyboard.press('End');ok((await menu(p)).focus==='點名','End 到最後一項');
 await p.keyboard.press('Escape');await p.waitForTimeout(400);
 ok(!(await menu(p))&&await p.evaluate(()=>document.activeElement.dataset.tab)==='done'&&await p.evaluate(()=>curSec)==='live','Esc 收起、焦點回到完成紀錄、沒換頁');
 await p.keyboard.press('Shift+F10');await p.waitForTimeout(400);ok(!!(await menu(p)),'Shift+F10 也打開');
 await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');await p.waitForTimeout(800);
 ok(await p.evaluate(()=>curSec)==='attend'&&!(await menu(p)),'Enter 選點名、選單收起');
 if(out)await p.screenshot({path:out+'/秘書處_1366_點名.png'});
 ok(p.errs.length===0,'秘書處桌面沒有錯誤 '+p.errs.join('|'));await p.close()}
/* 4 會長室 */
{const p=await open('president',390,844,true);
 ok(await tabs(p)==='live,done,progress,cal','會長室：四格（即時回報、完成紀錄、進度、行事曆）');
 ok(await p.evaluate(()=>['live','done','progress'].every(k=>document.querySelector(`#tabbar .tab[data-tab=${k}]`).getAttribute('aria-haspopup')==='menu')&&!document.querySelector('#tabbar .tab[data-tab=cal]').hasAttribute('aria-haspopup')),'前三格有選項，行事曆沒有');
 ok(await p.evaluate(()=>!!document.querySelector('#calPage .calp-l #bkPanel')&&[...document.querySelectorAll('.sgroup-x')].map(g=>g.dataset.sec).join()==='attend'),'預約審核在行事曆分頁左欄；自己的頁只有點名（2026-12-15）');
 await hold(p,'live');const m=await menu(p);
 ok(m&&m.items.join()==='自己,收藏'&&m.roles.every(r=>r==='menuitemradio')&&m.checked.join()==='true,false','長按即時回報：「自己」「收藏」，自己勾著');
 await pick(p,'自己');await hold(p,'done');{const d=await menu(p);ok(d&&d.items.join()==='自己,收藏,點名','長按完成紀錄：多一項「點名」（2026-12-15）');}await pick(p,'點名');
 ok(await p.evaluate(()=>curSec==='attend'),'選點名：到點名頁');await p.click('#tabbar .tab[data-tab=live]');await p.waitForTimeout(600);await hold(p,'live');
 if(out)await p.screenshot({path:out+'/會長室_手機_長按即時回報.png'});
 await pick(p,'收藏');
 ok(await p.evaluate(()=>favOn('live')&&$('#evH').textContent==='收藏的即時回報'&&document.querySelector('.sgroup[data-sec=live]').classList.contains('fav-v')),'選收藏：即時回報換成收藏（標題跟著換）');
 ok(await p.evaluate(()=>$('#addEvent')?$('#addEvent').hidden:true),'收藏那一頁沒有 + 圓鈕');
 ok(await p.evaluate(()=>/收藏/.test(document.querySelector('#tabbar .tab[data-tab=live]').getAttribute('aria-label'))),'螢幕閱讀器念得出現在是收藏');
 await hold(p,'progress');await pick(p,'收藏');
 ok(await p.evaluate(()=>curSec==='progress'&&$('#ganttH').textContent.startsWith('收藏的')&&getComputedStyle($('#addIssue')).display==='none'),'進度選收藏：到進度、換成收藏，+ 議題藏起來');
 await hold(p,'done');await pick(p,'收藏');
 ok(await p.evaluate(()=>curSec==='done'&&!$('#doneFav').hidden&&getComputedStyle(document.querySelector('#donePanel .wks-cols')).display==='none'&&/收藏的完成紀錄/.test($('#doneH').textContent)),'完成紀錄選收藏：週疊卡藏起來、換成收藏的完成項目');
 if(out)await p.screenshot({path:out+'/會長室_手機_收藏的完成紀錄.png'});
 await hold(p,'live');ok((await menu(p)).checked.join()==='false,true','再長按：收藏勾著');await pick(p,'自己');
 ok(await p.evaluate(()=>curSec==='live'&&!favOn('live')&&$('#evH').textContent==='即時回報'),'選自己：回到自己的即時回報');
 ok(p.errs.length===0,'會長室沒有錯誤 '+p.errs.join('|'));await p.close()}
for(const [q,want] of [['&tab=book','cal'],['&tab=fav','live'],['&tab=ext','cal']]){const p=await open('president',390,844,true,q);
 ok(await p.evaluate(()=>curSec)===want,`會長室舊網址 ${q}：到 ${want}`);ok(p.errs.length===0,'沒有錯誤 '+p.errs.join('|'));await p.close()}
{const p=await open('secretariat',390,844,true,'&tab=ext');ok(await p.evaluate(()=>curSec)==='agenda','秘書處舊網址 ?tab=ext：到第一個自己的頁（會議資料）');await p.close()}
{const fs=require('fs');const src=fs.readFileSync(__dirname+'/../../core/js/home.js','utf8')+fs.readFileSync(__dirname+'/../../core/js/booking.js','utf8');
 ok(!/tab=ext|tab=book/.test(src)&&/tab=cal&cal=pres/.test(src),'首頁與預約卡的連結改成行事曆分頁')}
await b.close();console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
