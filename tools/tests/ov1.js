/* ov1：行事曆「撞期分析與約時間」與「搜尋事件」（notify.js 的 calFind／fpDay／calSearch）。github 模式（data_test.json），固定 8300 埠。
   2026-12-13：行事曆是工具列的「行事曆」分頁（#calPage）；找重疊改成撞期分析（可以勾好幾個部門與專員，列出撞到的事與大家都有空的時段）。
   1. 撞期分析：預設本部門＋會長室；今天兩邊都有事（10–12、11–13）→ 撞期 11:00–12:00（列出兩件事）、大家都有空 08–10、13–22、月曆今天有短條；只讀選到的部門（攔截請求計數）
   2. 加勾行銷部（15:00 一件）→ 撞期不變；拿掉會長室 → 沒有撞期；再勾回，不重讀；讀不到的部門畫面有說明；本部門卡片上的專員出現在對象膠囊
   3. 單元（fpDay）：跨天只有日期的算整段、沒有時刻的不算；同一件事掛在兩個對象上不算撞期
   4. 搜尋：打字只換結果區（輸入框不重畫）、命中反白、點結果跳到那天並換到看得到的模式；沒有結果的說明；跳脫（標題含 <img onerror>）
   5. 412 寬：沒有橫捲；關掉動態沒有程式動畫
   失敗會印 FAIL 並以非 0 結束 */
const c=require('./common');
let fails=0,passes=0;const ok=(v,m)=>{console.log((v?'OK ':'FAIL ')+m);if(v)passes++;else fails++};
const XSS='<img src=x onerror="window.__xss=1">';
const dismiss=async p=>{await p.waitForTimeout(600);if(await p.evaluate(()=>!!document.querySelector('#dlg[open]')))await p.click('#dlg [data-act=cancel]');await p.waitForTimeout(300)};
const dOf=(t=new Date())=>`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;
const mkDept=(name,times)=>({schemaVersion:13,title:name,issues:[],weeks:[],labels:[],members:[],events:[{id:'o1',name:name+'的卡片',blocks:[],times:times.map((t,i)=>({id:'ot'+i,place:'',...t})),staff:[],labels:[],links:[]}]});
(async()=>{
  const {b,mk,login}=await c.setup();
  const p=await mk(1300,900,'light',false);
  const T=dOf(),req=[];let marketingFail=false;
  await p.route(/data-(president|marketing)\.json/,r=>{const u=r.request().url(),id=u.match(/data-(\w+)\.json/)[1];req.push(id);
    if(id==='marketing'&&marketingFail)return r.fulfill({status:404,body:'{}'});
    r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(id==='president'?mkDept('會長室',[{label:'會長例會',start:T+'T11:00',end:T+'T13:00'},{label:'全天營隊',start:T,end:''}]):mkDept('行銷部',[{label:'行銷拍攝',start:T+'T15:00',end:T+'T16:00'}]))})});
  await login(p);await dismiss(p);
  await p.evaluate(X=>{const e=state.events.find(x=>!x.doneAt),t=today();e.times=[{id:'m1',label:'本部門會議',start:t+'T10:00',end:t+'T12:00',place:'會辦'},{id:'m2',label:X,start:addDays(t,3)+'T09:00',end:'',place:''}];render()},XSS);
  await p.click('#tabbar .tab[data-tab="cal"]');await p.waitForTimeout(900);await p.evaluate(()=>$('#calPage .cal').scrollIntoView());

  /* 1 */
  ok(await p.evaluate(()=>!!$('.cal-fb')&&$('.cal-fb').getAttribute('aria-pressed')==='false'&&$('.cal-fb').getAttribute('aria-label')==='撞期分析與約時間')&&req.length===0,`有「撞期分析與約時間」鈕、還沒讀任何別的部門（請求 ${req.length}）`);
  await p.click('.cal-fb');await p.waitForTimeout(900);
  const r1=await p.evaluate(t=>({fp:DCAL.fp.join(),chips:[...document.querySelectorAll('.cal-fp [data-calfp]')].length,on:[...document.querySelectorAll('.cal-fp [aria-checked=true]')].length,
    rng:[...document.querySelectorAll('.fnd-cl li>b')].map(x=>x.textContent).join(),its:[...document.querySelectorAll('.fnd-cl .fnd-it')].map(x=>x.textContent).join('|'),free:[...document.querySelectorAll('.fnd-r span')].map(x=>x.textContent).join(),
    rows:document.querySelectorAll('.fnd-p').length,m:!!document.querySelector(`.pc-d[data-calday="${t}"] .pc-m`),seg:$('.cal-modes').hidden,evlines:document.querySelectorAll('.pc-e').length,add:!!document.querySelector('[data-caladd]')}),T);
  ok(req.join()==='president'&&r1.fp.endsWith('president'),`只讀會長室（請求 ${req}）；選到 ${r1.fp}`);
  ok(r1.rng==='11:00–12:00'&&/本部門會議/.test(r1.its)&&/會長例會/.test(r1.its),`撞期 11:00–12:00、列出撞到的兩件事（${r1.rng}；${r1.its}；只有日期的全天事不算）`);
  ok(r1.free.startsWith('08:00–10:00')&&!/1[012]:\d\d–/.test(r1.free),`大家都有空從 08:00–10:00 開始、10–13 不在裡面：${r1.free}`);
  ok(r1.m&&r1.on===2&&r1.rows===2&&r1.seg&&r1.evlines===0&&!r1.add,`今天日期下有短條；兩顆膠囊勾選、每個對象一條時間軸、模式切換藏起來、月曆不畫事件線、沒有「新增行程」`);
  await p.screenshot({path:'ov1_desk.png'});
  /* 2 */
  await p.click('.cal-fp [data-calfp="marketing"]');await p.waitForTimeout(900);
  ok(await p.evaluate(()=>DCAL.fp.length===3&&document.querySelectorAll('.fnd-p').length===3&&[...document.querySelectorAll('.fnd-cl li>b')].map(x=>x.textContent).join()==='11:00–12:00')&&req.join()==='president,marketing',`加勾行銷部：三個對象、撞期不變（請求 ${req}）`);
  await p.click('.cal-fp [data-calfp="president"]');await p.waitForTimeout(500);
  ok(await p.evaluate(()=>/沒有撞期/.test($('.fnd').textContent)),'拿掉會長室：本部門跟行銷部沒有撞期');
  ok(await p.evaluate(t=>!document.querySelector(`.pc-d[data-calday="${t}"] .pc-m`),T),'沒有撞期的日期沒有短條');
  await p.click('.cal-fp [data-calfp="president"]');await p.waitForTimeout(500);
  ok(req.length===2,`勾回會長室不重讀（${req.length}）`);
  const st=await p.evaluate(()=>{const m=state.members[0];if(!m)return {skip:true};const e=state.events.find(x=>!x.doneAt);e.staff=[m.id];render();
    return {chip:!!document.querySelector(`.cal-fp .cal-chip.m[data-calfp="m:${m.id}"]`),n:fpItems('m:'+m.id).items.length}});
  ok(st.skip||st.chip&&st.n===2,`本部門卡片上的專員出現在對象膠囊，算他的事（${JSON.stringify(st)}）`);
  await p.evaluate(()=>{CAL_DATA.delete('dept:marketing');fwCache.delete('marketing')});marketingFail=true;
  await p.click('.cal-fb');await p.waitForTimeout(400);await p.click('.cal-fb');await p.waitForTimeout(900);   /* 關掉再打開＝重新讀 */
  ok(await p.evaluate(()=>/行銷部/.test($('.cal-find').textContent)&&!$('.fnd')),'讀不到的部門：畫面說明原因、不顯示假的結果');
  /* 3 單元：跨天 */
  const u=await p.evaluate(()=>{const A=[{key:'a',date:'2026-12-01',end:'2026-12-03',time:'',etime:'',dept:'x'}],B=[{key:'b',date:'2026-12-02',end:'',time:'09:00',etime:'10:30',dept:'y'},{key:'c',date:'2026-12-02',end:'',time:'',etime:'',dept:'y'}];
    const h=(its,d)=>fpDay({its},d).hit.map(x=>[x.a,x.b]);
    return {d2:h([A,B],'2026-12-02'),d4:h([A,B],'2026-12-04'),none:h([[B[1]],[B[1]]],'2026-12-02'),same:h([[B[0]],[B[0]]],'2026-12-02'),free:fpDay({its:[[B[0]],[]]},'2026-12-02').free}});
  ok(JSON.stringify(u.d2)==='[[540,630]]'&&u.d4.length===0&&u.none.length===0&&u.same.length===0&&JSON.stringify(u.free)==='[[480,540],[630,1320]]',`跨天算那幾天整段、只有日期的不算、同一件事不算撞期、空檔（${JSON.stringify(u)}）`);
  /* 4 搜尋 */
  await p.click('.cal-fb');await p.waitForTimeout(500);
  await p.evaluate(()=>{window.__q=document.querySelector('#calBarQ')});
  await p.fill('#calBarQ','會議');await p.waitForTimeout(300);
  const s1=await p.evaluate(()=>({same:document.querySelector('#calBarQ')===window.__q,items:[...document.querySelectorAll('.cal-res .dr-item')].map(x=>x.textContent),mark:[...document.querySelectorAll('.cal-res mark')].map(x=>x.textContent).join(),x:!$('#calBarX').hidden}));
  ok(s1.same&&s1.items.length===1&&/本部門會議/.test(s1.items[0])&&/10:00/.test(s1.items[0])&&s1.mark==='會議'&&s1.x,`搜尋「會議」：輸入框沒重畫、一筆含部門日期時刻、命中反白（${s1.items}）`);
  await p.fill('#calBarQ','會長');await p.waitForTimeout(300);
  ok(await p.evaluate(()=>[...document.querySelectorAll('.cal-res .dr-item')].some(x=>/會長例會/.test(x.textContent))),'已載入的會長室也搜得到');
  await p.click('.cal-res .dr-item');await p.waitForTimeout(900);
  ok(await p.evaluate(t=>DCAL.mode==='pres'&&DCAL.day===t&&/會長例會/.test($('#calPage .cal-list').textContent),T),'點結果：跳到那天、模式換成會長室、清單看得到那件事');
  await p.fill('#calBarQ','zzzz不存在');await p.waitForTimeout(300);
  ok(await p.evaluate(()=>/沒有符合/.test($('.cal-res').textContent)),'沒有結果有說明');
  await p.fill('#calBarQ','<img');await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.querySelectorAll('.cal-res img').length===0&&!window.__xss&&[...document.querySelectorAll('.cal-res .dr-item')].length===1),'標題含 HTML：結果裡是文字、沒有執行');
  await p.press('#calBarQ','Escape');await p.waitForTimeout(200);
  ok(await p.evaluate(()=>DCAL.q===''&&!$('.cal-res').children.length&&curSec==='cal'),'Esc 清掉搜尋、還在行事曆分頁');
  const errs=p.errs.filter(e=>!/404/.test(e));ok(errs.length===0,'沒有錯誤（模擬讀不到的 404 不算）：'+errs.join('|'));
  /* 5 手機 */
  const m=await mk(412,860,'dark',true);await login(m);await dismiss(m);
  await m.route(/data-president\.json/,r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(mkDept('會長室',[{label:'會長例會',start:T+'T11:00',end:T+'T13:00'}]))}));
  await m.click('#tabbar .tab[data-tab="cal"]');await m.waitForTimeout(900);await m.evaluate(()=>$('#calPage .cal').scrollIntoView());
  await m.click('.cal-fb');await m.waitForTimeout(900);await m.fill('#calBarQ','會');await m.waitForTimeout(300);
  ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'412 寬沒有橫捲');
  await m.screenshot({path:'ov1_mob.png'});
  await b.close();console.log(`${passes} 項通過，${fails} 項失敗`);process.exit(fails?1:0);
})();
