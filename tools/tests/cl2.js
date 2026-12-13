/* cl2：行事曆「這一天」的事項可以勾選（notify.js 的 calListHTML／notiDone）。github 模式（data_test.json），固定 8300 埠。
   1. 有編輯權：本部門當天的事有勾選框；勾＝存檔（PUT）、核取行 check＝true、desc 跟 blocks 對齊（重建不會還原）、標題淡化加刪除線、事項還在
   2. 取消勾＝還原；舊時間標記（沒有核取行）勾了補一行、取消後保留那一行但沒勾
   3. 別的部門（會長室）的事沒有框；沒有編輯權（canEdit 為假）整頁沒有框
   4. 存檔失敗：框回到實際狀態、有提示（不當成已勾）
   5. 沒有錯誤；412 寬沒有橫捲
   6. 新增行程（2026-12-13）：本部門模式選到的那一天下面有「+ 新增行程」；沒填名稱有提示、不存；存成新的卡片（卡片名稱＝行程名稱、一個時間行＋連到它的核取行）並跳到那一天；
      也可以放進一張還沒結案的卡片；會長室模式、沒有編輯權沒有這顆鈕
   失敗會印 FAIL 並以非 0 結束 */
const c=require('./common');
let fails=0,passes=0;const ok=(v,m)=>{console.log((v?'OK ':'FAIL ')+m);if(v)passes++;else fails++};
const dOf=(t=new Date())=>`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;
const dismiss=async p=>{await p.waitForTimeout(600);if(await p.evaluate(()=>!!document.querySelector('#dlg[open]')))await p.click('#dlg [data-act=cancel]');await p.waitForTimeout(300)};
(async()=>{
  const {b,mk,login,st}=await c.setup();
  const p=await mk(1300,900,'light',false),T=dOf();
  await p.route(/data-president\.json/,r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({schemaVersion:13,title:'會長室',issues:[],weeks:[],labels:[],members:[],events:[{id:'o1',name:'卡',blocks:[],times:[{id:'ot',label:'會長行程',start:T+'T15:00',end:'',place:''}],staff:[],labels:[],links:[]}]})}));
  await login(p);await dismiss(p);
  await p.evaluate(()=>{const e=state.events.find(x=>!x.doneAt),t=today();window.__ev=e.id;
    e.times=[{id:'tA',label:'世新報導初版',start:t+'T10:00',end:'',place:''},{id:'tB',label:'舊的時間標記',start:t+'T11:00',end:'',place:''}];
    e.blocks=[{id:'bA',text:'世新報導初版',check:false,timeId:'tA'}];e.desc='';render()});
  await p.click('#tabbar .tab[data-tab="cal"]');await p.waitForTimeout(900);await p.evaluate(()=>$('#calPage .cal').scrollIntoView());   /* 2026-12-13：行事曆是工具列的分頁 */await p.waitForTimeout(300);
  const n0=st.commits.length;
  ok(await p.evaluate(()=>document.querySelectorAll('.cal-list .ce-n.ck [data-calck]').length===2),'有編輯權：當天兩件事各有勾選框');
  await p.click('.cal-list [data-caltid="tA"]');await p.waitForTimeout(1500);
  const r1=await p.evaluate(()=>{const e=state.events.find(x=>x.id===window.__ev),b=e.blocks.find(x=>x.id==='bA'),i=$('[data-caltid="tA"]');
    return {check:b.check,desc:/世新報導初版/.test(e.desc||''),dn:i&&i.closest('.ce-n').classList.contains('done'),checked:i&&i.checked,still:document.querySelectorAll('.cal-list .cal-ev').length,ln:i&&getComputedStyle(i.closest('.ce-n').querySelector('span')).textDecorationLine}});
  ok(r1.check&&r1.dn&&r1.checked&&r1.still===2&&/line-through/.test(r1.ln),`勾：核取行 check、標題淡化加刪除線、事項還在（${JSON.stringify(r1)}）`);
  ok(st.commits.length>n0,`勾了會存檔（commit ${st.commits.length-n0}）`);
  ok(await p.evaluate(()=>StoreMap.descOf(state.events.find(x=>x.id===window.__ev).blocks)===state.events.find(x=>x.id===window.__ev).desc),'desc 跟 blocks 對齊');
  await p.screenshot({path:'cl2_desk.png'});
  await p.click('.cal-list [data-caltid="tA"]');await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>{const e=state.events.find(x=>x.id===window.__ev);return e.blocks.find(x=>x.id==='bA').check===false&&!$('[data-caltid="tA"]').checked&&!$('[data-caltid="tA"]').closest('.ce-n').classList.contains('done')}),'取消勾＝還原');
  await p.click('.cal-list [data-caltid="tB"]');await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>{const e=state.events.find(x=>x.id===window.__ev),b=e.blocks.find(x=>x.timeId==='tB');return !!b&&b.check}),'舊時間標記：勾了補一行核取行');
  await p.click('.cal-list [data-caltid="tB"]');await p.waitForTimeout(1500);
  ok(await p.evaluate(()=>{const e=state.events.find(x=>x.id===window.__ev),b=e.blocks.find(x=>x.timeId==='tB');return !!b&&!b.check}),'取消：那一行保留、沒勾');
  /* 3 */
  await p.click('.cal-seg [data-k="pres"]');await p.waitForTimeout(1000);
  ok(await p.evaluate(()=>/會長行程/.test($('.cal-list').textContent)&&!document.querySelector('[data-calck]')),'別的部門的事沒有勾選框');
  await p.click('.cal-seg [data-k="mine"]');await p.waitForTimeout(500);
  await p.evaluate(()=>{roView=true;renderCal()});await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!document.querySelector('[data-calck]')&&document.querySelectorAll('.cal-list .cal-ev').length===2),'沒有編輯權：沒有框、事項照樣列出');
  await p.evaluate(()=>{roView=false;renderCal()});await p.waitForTimeout(300);
  /* 6 新增行程 */
  {const add=async v=>{await p.click('#calPage [data-caladd]');await p.waitForSelector('#dlgForm [name=label]',{state:'attached'});
      await p.evaluate(v=>{const f=$('#dlgForm');Object.entries(v).forEach(([k,x])=>{f.querySelector(`[name="${k}"]`).value=x})},v);await p.click('#dlgForm [data-act=ok]');await p.waitForTimeout(1500)};
    ok(await p.evaluate(()=>!!$('#calPage .cal-list [data-caladd]')),'本部門模式、可以編輯：那一天下面有「+ 新增行程」');
    const D=await p.evaluate(()=>addDays(today(),2)),c0=st.commits.length,n0=await p.evaluate(()=>state.events.length);
    await add({label:'',sd:D,st:'10:00',et:'11:00'});
    ok(await p.evaluate(()=>/請填/.test(($('#dlgForm .dlg-err')||{}).textContent||''))&&st.commits.length===c0,'沒填名稱：對話框提示、沒有存檔');
    await p.click('#dlgForm [data-act=cancel]');await p.waitForTimeout(500);
    await add({label:'場地會勘',sd:D,st:'10:00',et:'11:30',to:'new'});
    const a=await p.evaluate(D=>{const e=state.events[state.events.length-1],t=(e.times||[])[0]||{};return {n:state.events.length,name:e.name,t:[t.label,t.start,t.end].join('|'),blk:e.blocks.length===1&&e.blocks[0].timeId===t.id&&!e.blocks[0].check,
      day:DCAL.day,list:/場地會勘/.test($('#calPage .cal-list').textContent)}},D);
    ok(a.n===n0+1&&a.name==='場地會勘'&&a.t===`場地會勘|${D}T10:00|${D}T11:30`&&a.blk&&st.commits.length>c0,`新的卡片：名稱＝行程名稱、一個時間行＋核取行、有存檔（${JSON.stringify(a)}）`);
    ok(a.day===D&&a.list,'存完跳到那一天、清單有這件事');
    const c1=st.commits.length;
    await add({label:'補拍照片',sd:D,st:'14:00',et:'',to:await p.evaluate(()=>window.__ev)});
    const b2=await p.evaluate(D=>{const e=state.events.find(x=>x.id===window.__ev),t=e.times.find(x=>x.label==='補拍照片');return {n:state.events.length,t:t&&t.start,blk:!!t&&e.blocks.some(b=>b.timeId===t.id)}},D);
    ok(b2.n===n0+1&&b2.t===`${D}T14:00`&&b2.blk&&st.commits.length>c1,`放進選的卡片：多一個時間行、沒有多開卡片（${JSON.stringify(b2)}）`);
    await p.click('.cal-seg [data-k="pres"]');await p.waitForTimeout(500);
    ok(await p.evaluate(()=>!$('#calPage [data-caladd]')),'會長室模式（不是會長室的看板）：沒有「+ 新增行程」');
    await p.click('.cal-seg [data-k="mine"]');await p.waitForTimeout(500);
    await p.evaluate(()=>{roView=true;renderCal()});await p.waitForTimeout(300);
    ok(await p.evaluate(()=>!$('#calPage [data-caladd]')),'沒有編輯權：沒有「+ 新增行程」');
    await p.evaluate(()=>{roView=false;DCAL.day=today();renderCal()});await p.waitForTimeout(500);}
  /* 4 存檔失敗 */
  await p.route('https://api.github.com/**',r=>r.request().method()==='PUT'?r.fulfill({status:500,body:'{}'}):r.fallback());
  await p.click('.cal-list [data-caltid="tA"]');await p.waitForTimeout(2500);
  const f=await p.evaluate(()=>({txt:document.body.innerText.slice(0,0),dlg:!!document.querySelector('#dlg[open]'),toast:!!document.querySelector('.toast,#toast')&&document.querySelector('.toast,#toast').textContent}));
  console.log('INFO 失敗後',JSON.stringify(f));
  ok(await p.evaluate(()=>{const i=$('[data-caltid="tA"]');return !!i&&!i.disabled&&i.checked===state.events.find(x=>x.id===window.__ev).blocks.find(x=>x.id==='bA').check}),'存檔失敗：框跟資料一致、可以再按');
  ok(p.errs.filter(e=>!/500/.test(e)).length===0,'沒有錯誤：'+p.errs.join('|'));
  const m=p;await m.setViewportSize({width:412,height:860});await m.evaluate(m=>UI.set({mode:m}),'dark');await m.waitForTimeout(600);
  await m.evaluate(()=>{const e=state.events.find(x=>!x.doneAt),t=today();e.times=[{id:'tA',label:'世新學運報導初版',start:t+'T10:00',end:'',place:'學生會辦公室'}];e.blocks=[{id:'bA',text:'x',check:true,timeId:'tA'}];render()});
  await m.evaluate(()=>{renderCal();$('#calPage .cal-list').scrollIntoView()});   /* 手機的行事曆分頁直接就是行事曆，沒有疊卡 */await m.waitForTimeout(600);await m.waitForTimeout(300);
  ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&!!$('[data-calck]:checked')),'412 寬沒有橫捲、已勾的顯示為勾');
  await m.screenshot({path:'cl2_mob.png'});
  await b.close();console.log(`${passes} 項通過，${fails} 項失敗`);process.exit(fails?1:0);
})();
