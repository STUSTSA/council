/* dn1：完成時間帶時間（"2026-11-21 07:54"，firestore 模式讀回來的樣子）時的歸類。
   修正前 pd() 把它解成當月 1 號，剛完成的卡片掉進很舊的一週；這裡確認：剛完成的卡片歸在本週、
   每週報告也算進去。頁面時間固定在 2026-11-21 08:00（台北，週六：最新的一份是下一週）。2026-12-25：完成紀錄分頁拿掉，改看即時回報右欄的每週報告（week.js） */
const c=require('./common');
const NOW=new Date('2026-11-21T08:00:00');
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const {b,mk}=await c.setup(__dirname+'/data_test.json');
const p=await mk(1366,800,'light',false);await p.context().clock.setFixedTime(NOW);await p.reload();await p.waitForTimeout(1800);
await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});
await p.evaluate(()=>{const e=state.events.find(x=>!x.doneAt)||state.events[0];e.name='剛完成的卡片';e.doneAt='2026-11-21 07:54';e.report=false;window.__id=e.id;render()});
await p.waitForTimeout(600);
const r=await p.evaluate(()=>{const x=doneItems().find(y=>y.id===window.__id);return {wk:wkStart(x.d),pd:ymd(pd('2026-11-21 07:54')),weekly:buildWeekly().text.includes('剛完成的卡片')}});
ok(r.pd==='2026-11-21','pd 認得帶時間的日期：'+r.pd);
ok(r.wk==='2026-11-16','剛完成的卡片歸在 11/16 – 11/22 那一週：'+r.wk);
ok(r.weekly,'每週報告的完成事項有它');
const t=await p.$$eval('#wkPane .wr-sel [role=option]',x=>x.map(e=>e.textContent));
ok(t[0].includes('11/23 – 11/29')&&t[1].includes('11/16 – 11/22'),'選週的清單：週六先出現下一週（2026-12-06 起），第二個是本週：'+t.slice(0,2).join('｜'));
ok((await p.$$eval('#wkPane .wr-l.lv2',x=>x.map(e=>e.textContent))).some(x=>x.includes('剛完成的卡片')),'右邊這一輪的報告有它');
await p.click('#wkPane [data-wrstep="1"]');await p.waitForTimeout(700);
ok(await p.evaluate(()=>!!document.querySelector(`#wkPane [data-wr="done:${window.__id}"]`)),'換到本週：這週完成的卡片裡也有它');
ok(p.errs.length===0,'沒有 console 錯誤 '+p.errs.join('|'));
await b.close();console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
