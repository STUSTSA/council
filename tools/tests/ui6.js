/* ui6：通知（清點）與「未來一週」（DESIGN.md「通知頁」「未來一週」；notify.js）。
   2026-12-13：時間跟通知拆開，通知鈕的頁只剩清點。2026-12-25：工具列第四格改成「未來一週」（#calPage，一件一張卡片，點了展開），今日／明日、海報月曆、五類模式、撞期分析、公共版行事曆都拿掉（日曆在主頁，cal1.js 測）。
   github 模式（data_test.json），固定 8300 埠（run-tests.sh 換埠時會一起換）。
   1. 通知鈕進到部門內的一頁（只有清點區）：標題列同一個節點、鏡片不動、沒有搜尋列與新增圓鈕；返回四種：再按通知鈕、Esc、系統返回鍵、工具列分頁（到那個分頁）
   2. 未來一週：今天起七天、照時間排（過期的、七天以後的不列）；點一張展開、一次只開一張；「做完了」勾起那一行、卡片留在原位變淡，「還沒做完」改回來；「打開卡片」到那張即時回報
   3. 清點區：已過期／本週到期兩段；已過期是卡片堆（右滑完成、左滑改期、小按鈕、方向鍵）；完成與復原（含沒有核取行的舊時間標記）；改期打開那張卡片的時間頁
   6. 跳脫：事件名稱、時刻含 <img onerror>、<!--x；唯讀時沒有通知鈕、開著時變唯讀就回原分頁
   7. 關掉動態（reduced-motion）：進出、展開卡片都沒有程式動畫
   8. 412 寬：沒有橫捲、鏡片留在原分頁
   9. 沒登入／沒選身分時唯讀：清點區沒有完成／改期鈕、未來一週沒有「做完了」、notiDone 回 false 且沒有寫入；通知頁開著按設定鍵：瀏覽紀錄不為 null、系統返回關設定
   失敗會印 FAIL 並以非 0 結束 */
const c=require('./common');
let fails=0,passes=0;const ok=(v,m)=>{console.log((v?'OK ':'FAIL ')+m);if(v)passes++;else fails++};
const XSS='<img src=x onerror="window.__xss=1">';
/* 測試用的時間：逾期三筆（一筆跨天）、勾了的過期一筆（不算）、今天晚上一筆、明天一筆、明天起跨天兩筆、三週後一筆 */
const seed=p=>p.evaluate(X=>{const t=today(),e=state.events.find(x=>!x.doneAt);e.name='測試卡片';
  e.times=[{id:'tL1',label:'過期一',start:addDays(t,-3)+'T09:30',end:'',place:'會辦'},{id:'tL2',label:'過期二',start:addDays(t,-2),end:'',place:''},
    {id:'tL3',label:'跨天過期',start:addDays(t,-6),end:addDays(t,-1),place:''},{id:'tD',label:'勾了的',start:addDays(t,-4),end:'',place:''},
    {id:'tT',label:X,start:t+'T23:58',end:'',place:X},{id:'tFar',label:'三週後',start:addDays(t,21)+'T10:00',end:'',place:''},{id:'tM',label:'明天的事',start:addDays(t,1)+'T08:00',end:'',place:''},
    {id:'tS1',label:'跨天一',start:addDays(t,1),end:addDays(t,2),place:''}];
  e.blocks=[{id:'bL1',text:'過期一',check:false,timeId:'tL1'},{id:'bL2',text:'過期二',check:false,timeId:'tL2'},{id:'bL3',text:'跨天過期',check:false,timeId:'tL3'},
    {id:'bD',text:'勾了的',check:true,timeId:'tD'},{id:'bT',text:X,check:false,timeId:'tT'},{id:'bFar',text:'三週後',check:false,timeId:'tFar'},{id:'bM',text:'明天的事',check:false,timeId:'tM'},{id:'bS1',text:'跨天一',check:false,timeId:'tS1'}];
  const f=state.events.filter(x=>!x.doneAt)[1];f.times=[{id:'tS2',label:'跨天二',start:addDays(t,1),end:addDays(t,2),place:''}];f.blocks=[{id:'bS2',text:'跨天二',check:false,timeId:'tS2'}];
  render();return e.id},XSS);
const noAnims=p=>p.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running'&&!(a instanceof CSSAnimation)&&!(a instanceof CSSTransition)).length);
(async()=>{
  const {b,mk,login,st}=await c.setup();
  const p=await mk(1300,900,'light',false);
  await login(p);
  const evId=await seed(p);

  /* 1. 進到部門內的一頁、返回的四種方式 */
  {await p.click('#tabbar .tab[data-tab="progress"]');await p.waitForTimeout(700);
    const lens0=await p.evaluate(()=>{window.__h=document.querySelector('.dhead');const l=$('#tabbar .tb-lens').getBoundingClientRect();return [Math.round(l.top),Math.round(l.left)]});
    await p.click('#notiBtn');await p.waitForTimeout(900);
    const r=await p.evaluate(()=>{const l=$('#tabbar .tb-lens').getBoundingClientRect();return {open:notiOpen,cur:$('#notiPage').classList.contains('cur'),others:[...document.querySelectorAll('.layout>.sgroup.cur')].length,
      same:document.querySelector('.dhead')===window.__h,ov:!!document.querySelector('#notiOv,.set-ov.noti-ov'),search:$('#dSearch').hidden,fab:$('#addEvent').hidden,hist:history.state&&history.state.bl,
      pressed:$('#notiBtn').getAttribute('aria-pressed'),tab:$('#tabbar .tab.on').dataset.tab,lens:[Math.round(l.top),Math.round(l.left)],order:[...$('#notiPage').querySelectorAll('.nx-c,.nt-tally')].map(x=>x.className.split(' ')[0]).join(',')}});
    ok(r.open&&r.cur&&r.others===1&&!r.ov,`通知鈕進到部門內的一頁（#notiPage 是唯一顯示的一區、沒有全畫面疊層）`);
    ok(r.same,'標題列是同一個節點');
    ok(r.tab==='progress'&&JSON.stringify(r.lens)===JSON.stringify(lens0),`鏡片留在原分頁、不動（${JSON.stringify(lens0)} → ${JSON.stringify(r.lens)}）`);
    ok(r.search&&r.fab,'這一頁沒有搜尋列、沒有新增圓鈕');
    ok(r.hist==='noti'&&r.pressed==='true','推一筆瀏覽紀錄、通知鈕 aria-pressed');
    ok(r.order==='nt-tally',`通知頁只有清點區（${r.order}）`);
    await p.click('#notiBtn');await p.waitForTimeout(800);
    ok(await p.evaluate(()=>!notiOpen&&curSec==='progress'&&$('.sgroup[data-sec=progress]').classList.contains('cur')&&!history.state),'再按通知鈕：回到原分頁（進度）');
    await p.click('#notiBtn');await p.waitForTimeout(700);await p.keyboard.press('Escape');await p.waitForTimeout(700);
    ok(await p.evaluate(()=>!notiOpen&&curSec==='progress'),'Esc：回到原分頁');
    await p.click('#notiBtn');await p.waitForTimeout(700);await p.goBack();await p.waitForTimeout(700);
    ok(await p.evaluate(()=>!notiOpen&&curSec==='progress'&&location.pathname.endsWith('index.html')),'系統返回鍵：回到原分頁、沒有離開網站');
    await p.click('#notiBtn');await p.waitForTimeout(700);await p.click('#tabbar .tab[data-tab="progress"]');await p.waitForTimeout(700);
    ok(await p.evaluate(()=>!notiOpen&&curSec==='progress'&&!history.state),'按工具列原本那一格：回到原分頁');
    await p.click('#notiBtn');await p.waitForTimeout(700);await p.click('#tabbar .tab[data-tab="live"]');await p.waitForTimeout(700);
    ok(await p.evaluate(()=>!notiOpen&&curSec==='live'&&$('.sgroup[data-sec=live]').classList.contains('cur')&&!history.state),'按工具列別的分頁：離開這一頁、到那個分頁');}

  /* 2. 未來一週 */
  const nx=pg=>pg.evaluate(()=>[...document.querySelectorAll('#nxList .nx-c')].map(c=>({id:c.dataset.key,on:c.classList.contains('on'),done:c.classList.contains('done'),now:c.classList.contains('now'),exp:c.querySelector('.nx-h').getAttribute('aria-expanded'),
    shown:getComputedStyle(c.querySelector('.nx-m')).visibility==='visible',t:c.querySelector('.nx-t').textContent,btn:[...c.querySelectorAll('.nx-a button')].map(b=>b.textContent).join('|')})));
  const hit=(pg,id,q='.nx-h')=>pg.click(`#nxList .nx-c[data-key="${id}"] ${q}`);
  {await p.click('#tabbar .tab[data-tab="cal"]');await p.waitForTimeout(900);
    let r=await nx(p);const h=await p.evaluate(()=>[$('#calPage .sec-h').textContent,$('#tabbar .tab.on').getAttribute('aria-label'),!!$('#calPage [data-nxcal]'),$('#dSearch').hidden]);
    ok(h[0]==='未來一週'&&h[1]==='未來一週'&&h[2]&&!h[3],`分頁叫「未來一週」，右上有「日曆」，搜尋列照舊（${h}）`);
    ok(r.map(x=>x.id).join()==='tT,tS1,tS2,tM',`七天內的事照時間排，過期的、三週後的不列（${r.map(x=>x.id)}）`);
    ok(r[0].now&&!r[1].now&&r.every(x=>x.exp==='false'&&!x.shown),'今天的那張有標出來；一開始全部收著');
    ok(/到 \d+\/\d+/.test(r[1].t)&&/08:00/.test(r[3].t),`跨天的寫到哪一天、有時刻的寫時刻（${r[1].t}／${r[3].t}）`);
    await hit(p,'tT');await p.waitForTimeout(500);r=await nx(p);
    ok(r[0].exp==='true'&&r[0].shown&&r[0].btn==='做完了|打開卡片',`點一張：原地展開，有「做完了」「打開卡片」（${r[0].btn}）`);
    await hit(p,'tM');await p.waitForTimeout(500);r=await nx(p);ok(r[0].exp==='false'&&r[3].exp==='true'&&r.filter(x=>x.shown).length===1,'再點另一張：前一張收起來，一次只開一張');
    const n0=st.commits.length;await hit(p,'tM','[data-nxdone]');await p.waitForTimeout(1500);r=await nx(p);
    const ck=id=>p.evaluate(id=>state.events.flatMap(e=>e.blocks||[]).find(x=>x.timeId===id).check,id);
    ok(r[3].id==='tM'&&r[3].done&&r[3].exp==='false'&&await ck('tM')===true&&st.commits.length>n0,'做完了：勾起那一行、有存檔、卡片留在原位變淡並收起');
    await hit(p,'tM');await p.waitForTimeout(400);r=await nx(p);ok(r[3].btn==='還沒做完|打開卡片',`做完的再打開：「還沒做完」（${r[3].btn}）`);
    await hit(p,'tM','[data-nxdone]');await p.waitForTimeout(1500);r=await nx(p);ok(!r[3].done&&await ck('tM')===false,'還沒做完：改回沒勾');
    await p.evaluate(()=>NX.open='');await hit(p,'tT');await p.waitForTimeout(400);await hit(p,'tT','[data-nxcard]');await p.waitForTimeout(1200);
    ok(await p.evaluate(id=>curSec==='live'&&lvOpen===id,evId),'打開卡片：到即時回報、打開那一張');
    await p.click('#tabbar .tab[data-tab="cal"]');await p.waitForTimeout(900);ok((await nx(p)).every(x=>x.exp==='false'),'換分頁再回來：全部收著');}

  /* 6a. 跳脫 */
  {const r=await p.evaluate(()=>({img:document.querySelectorAll('#notiPage img,#calPage img').length,x:window.__xss,txt:$('#nxList .nx-c').textContent.split('<img').length-1}));
    ok(r.img===0&&!r.x&&r.txt>=2,`事件名稱、地點含 <img onerror>：照字面顯示、沒有產生元素（${JSON.stringify(r)}）`);}

  /* 3. 清點區（通知鈕的頁）：兩段、已過期是卡片堆（右滑完成、左滑改期，另有小按鈕與方向鍵）、完成與復原（含舊時間標記）、改期 */
  {await p.click('#notiBtn');await p.waitForTimeout(900);
    const r=await p.evaluate(()=>{const g=k=>[...document.querySelectorAll(`#notiTally .tl-g[data-g="${k}"] .tl-row`)].map(x=>x.dataset.tl);
      return {late:notiLate(),cards:[...document.querySelectorAll('#notiDeck .tl-card')].map(c=>c.dataset.tlcard),top:$('#notiDeck .tl-card[data-i="0"]').dataset.tlcard,gw:g('week'),gx:g('later'),badge:$('#notiBtn .noti-n').textContent,
        hs:[...document.querySelectorAll('#notiTally .tl-gh')].map(h=>h.firstChild.textContent).join(),btns:[...document.querySelectorAll('#notiTally .tl-btn')].map(b=>b.textContent).join('|'),
        inRows:document.querySelectorAll('#notiTally .tl-row .tl-btn').length,all:[...document.querySelectorAll('#notiTally .tl-row')].map(x=>x.dataset.tl)}});
    ok(r.cards.slice().sort().join()==='tL1,tL2,tL3'&&r.late===3&&r.badge==='3'&&r.top==='tL3',`已過期三筆是卡片堆、最早的在最上面（勾了的不列）：${r.cards}，上面那張 ${r.top}，通知鈕 ${r.badge}`);
    ok(r.hs.startsWith('已過期')&&r.gw.includes('tT')&&!r.all.includes('tD')&&r.gx.length===0&&!r.all.includes('tFar'),`本週到期列出（${r.gw}），勾了的不列、下週以後的不收（沒有「之後」段）`);
    ok(r.btns==='改期|完成'&&r.inRows===0,`只有卡片堆下面兩顆小按鈕「改期」「完成」，其他段沒有動作鈕（${r.btns}）`);
    await p.evaluate(()=>$('#notiDeck').scrollIntoView({block:'center'}));await p.waitForTimeout(300);
    const drag=async(dx)=>{const bb=await (await p.$('#notiDeck .tl-card[data-i="0"]')).boundingBox();await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height/2);await p.mouse.down();for(let i=1;i<=12;i++){await p.mouse.move(bb.x+bb.width/2+dx*i/12,bb.y+bb.height/2+i);await p.waitForTimeout(16)}};
    const n0=st.commits.length;
    await drag(300);
    const stamp=await p.evaluate(()=>[getComputedStyle($('#notiDeck .tl-card[data-i="0"] .tl-stp.r')).opacity,getComputedStyle($('#notiDeck .tl-card[data-i="0"] .tl-stp.l')).opacity]);
    ok(+stamp[0]>.5&&+stamp[1]===0,`往右拖浮出「完成」（${stamp}）`);
    await p.mouse.up();await p.waitForTimeout(1800);
    const a=await p.evaluate(()=>{const ev=state.events.find(e=>e.times&&e.times.some(t=>t.id==='tL3'));return {chk:ev.blocks.find(b=>b.timeId==='tL3').check,late:notiLate(),top:$('#notiDeck .tl-card[data-i="0"]').dataset.tlcard,u:$('.tl-undo .kp-st')?.textContent}});
    ok(a.chk===true&&a.late===2&&a.top!=='tL3'&&a.u==='已完成'&&st.commits.length>n0,`右滑＝完成：勾起那一行、換下一張（剩 ${a.late}）、有存檔、出現「已完成＋復原」`);
    const n1=st.commits.length;await p.click('[data-tlundo]');await p.waitForTimeout(1400);
    const b2=await p.evaluate(()=>{const ev=state.events.find(e=>e.times&&e.times.some(t=>t.id==='tL3'));return {chk:ev.blocks.find(b=>b.timeId==='tL3').check,late:notiLate(),u:!!$('[data-tlundo]'),top:$('#notiDeck .tl-card[data-i="0"]').dataset.tlcard}});
    ok(b2.chk===false&&b2.late===3&&!b2.u&&b2.top==='tL3'&&st.commits.length>n1,'復原：改回沒勾、卡片回到卡片堆最上面、有存檔');
    /* 舊時間標記（沒有連到任何一行）：也在卡片堆裡；完成當下才補一行核取行，只動這一張卡片；復原拿掉補的那一行 */
    const L0=await p.evaluate(()=>{const ev=state.events.find(e=>e.times&&e.times.some(t=>t.id==='tL1'));ev.times.push({id:'tLg',label:'舊的時間標記',start:addDays(today(),-9),end:'',place:''});render();renderNoti();return {n:ev.blocks.length,o:state.events.filter(e=>e!==ev).map(e=>JSON.stringify(e.blocks)).join()}});
    await p.waitForTimeout(500);
    ok(await p.evaluate(()=>$('#notiDeck .tl-card[data-i="0"]').dataset.tlcard==='tLg'&&notiLate()===4&&$('#notiBtn .noti-n').textContent==='4'),'舊時間標記也在已過期、最早的在最上面（通知鈕 4）');
    await p.click('[data-tlgo="r"]');await p.waitForTimeout(1800);
    const g1=await p.evaluate(()=>{const ev=state.events.find(e=>e.times.some(t=>t.id==='tLg')),b=ev.blocks.find(x=>x.timeId==='tLg');return {b:b&&{chk:b.check,tx:b.text},n:ev.blocks.length,late:notiLate()}});
    ok(g1.b&&g1.b.chk===true&&g1.b.tx==='舊的時間標記'&&g1.n===L0.n+1&&g1.late===3,`舊時間標記按完成：補一行核取行（${JSON.stringify(g1.b)}），只多這一行，已過期剩 ${g1.late}`);
    await p.click('[data-tlundo]');await p.waitForTimeout(1400);
    const g2=await p.evaluate(()=>{const ev=state.events.find(e=>e.times.some(t=>t.id==='tLg'));return {n:ev.blocks.length,b:!!ev.blocks.find(x=>x.timeId==='tLg'),o:state.events.filter(e=>!e.times.some(t=>t.id==='tLg')).map(e=>JSON.stringify(e.blocks)).join(),late:notiLate()}});
    ok(g2.n===L0.n&&!g2.b&&g2.o===L0.o&&g2.late===4,'復原：補的那一行拿掉，其他卡片沒動');
    await p.evaluate(()=>{const ev=state.events.find(e=>e.times.some(t=>t.id==='tLg'));ev.times=ev.times.filter(t=>t.id!=='tLg');render();renderNoti()});await p.waitForTimeout(400);
    /* 30px 快甩不算；方向鍵（鍵盤）右＝完成 */
    {const bb=await (await p.$('#notiDeck .tl-card[data-i="0"]')).boundingBox();const m=st.commits.length;await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height/2);await p.mouse.down();for(let i=1;i<=2;i++)await p.mouse.move(bb.x+bb.width/2-i*15,bb.y+bb.height/2);await p.mouse.up();await p.waitForTimeout(1200);
      ok(st.commits.length===m&&await p.evaluate(()=>notiLate()===3),'30px 快甩：不處理（卡片彈回）')}
    await p.focus('#notiDeck .tl-card[data-i="0"]');await p.keyboard.press('ArrowRight');await p.waitForTimeout(1800);
    ok(await p.evaluate(()=>notiLate()===2&&!!$('[data-tlundo]')),'鍵盤：Tab 到最上面那張按右方向鍵＝完成');
    await p.click('[data-tlundo]');await p.waitForTimeout(1400);
    await p.click('[data-tlgo="l"]');await p.waitForTimeout(1800);
    const rr=await p.evaluate(()=>({open:notiOpen,sec:curSec,lv:lvOpen,ed:editing,pane:lvPane,tid:lvSeg&&lvSeg.tid,foc:document.activeElement&&document.activeElement.matches('.lc-ed .sg.on')}));
    ok(!rr.open&&rr.sec==='live'&&rr.lv===evId&&rr.ed&&rr.pane==='time'&&rr.tid==='tL3'&&rr.foc,`改期（左滑／按鈕）：回到即時回報、打開那張卡片、進入時間頁選到那個時間（${JSON.stringify(rr)}）`);
    await p.keyboard.press('Escape');await p.waitForTimeout(900);await p.keyboard.press('Escape');await p.waitForTimeout(900);}

  /* 6c. 唯讀：開著時按眼睛（唯讀檢視）→ 通知鈕消失、回原分頁 */
  {await p.click('#notiBtn');await p.waitForTimeout(800);
    await p.click('#peekBtn');await p.waitForTimeout(800);
    ok(await p.evaluate(()=>!notiOpen&&$('#notiBtn').hidden&&!$('#notiPage').classList.contains('cur')),'通知頁開著時變成唯讀檢視：通知鈕不出現、回到原分頁');
    await p.click('#peekBtn');await p.waitForTimeout(600);}
  ok(p.errs.length===0,`1300 沒有頁面錯誤${p.errs.length?'：'+p.errs.join(' | '):''}`);

  /* 7. 關掉動態 */
  {await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>{window.__an=[];const o=Element.prototype.animate;Element.prototype.animate=function(...a){__an.push(this.className);return o.apply(this,a)}});
    await p.click('#notiBtn');await p.waitForTimeout(50);const a0=await noAnims(p);await p.click('#tabbar .tab[data-tab="cal"]');await p.waitForTimeout(50);const a1=a0+await noAnims(p);
    await hit(p,'tT');await p.waitForTimeout(50);const on=(await nx(p))[0].shown;
    const r=await p.evaluate(()=>({an:__an.length,run:document.getAnimations().filter(a=>a.playState==='running'&&!(a instanceof CSSAnimation)&&!(a instanceof CSSTransition)).length}));
    ok(a1===0&&on&&r.an===0&&r.run===0,`關掉動態：進出、展開卡片都直接到結果（animate() ${r.an}、在跑 ${r.run}）`);
    await p.emulateMedia({reducedMotion:'no-preference'});}
  await p.close();

  /* 8. 412 寬 */
  {const q=await mk(412,860,'light',true);
    await seed(q);   /* GitHub 模式沒登入也有通知鈕（登入就能編輯，不算沒有權限） */
    const l0=await q.evaluate(()=>$('#tabbar .tab.on').dataset.tab);
    await q.click('#notiBtn');await q.waitForTimeout(1000);
    const r=await q.evaluate(()=>({open:notiOpen,tab:$('#tabbar .tab.on').dataset.tab,sw:document.documentElement.scrollWidth,pw:$('#pageMain').scrollWidth,cw:$('#pageMain').clientWidth,w:innerWidth}));
    ok(r.open&&r.tab===l0&&r.sw<=r.w&&r.pw<=r.cw+1,`412：鏡片留在原分頁（${r.tab}）、沒有橫捲（${r.sw}/${r.pw}/${r.cw}）`);
    await q.click('#tabbar .tab[data-tab="cal"]');await q.waitForTimeout(1000);
    await hit(q,'tT');await q.waitForTimeout(500);
    const k=await q.evaluate(()=>({sw:document.documentElement.scrollWidth,w:innerWidth,pw:$('#pageMain').scrollWidth,cw:$('#pageMain').clientWidth,cards:[...new Set([...document.querySelectorAll('#nxList .nx-c')].map(c=>Math.round(c.getBoundingClientRect().width)))]}));
    ok(k.sw<=k.w&&k.pw<=k.cw+1&&k.cards.length===1&&k.cards[0]>=360,`412 未來一週：卡片填滿寬度、沒有橫捲（${JSON.stringify(k)}）`);
    ok((await nx(q))[0].btn==='打開卡片','412 沒登入：沒有「做完了」');
    await q.screenshot({path:'ui6_412.png'});
    ok(q.errs.length===0,`412 沒有頁面錯誤${q.errs.length?'：'+q.errs.join(' | '):''}`);
    await q.close();}

  /* 9. 審查修正 */
  const blk=(pg,id)=>pg.evaluate(id=>{const b=state.events.flatMap(e=>e.blocks||[]).find(x=>x.timeId===id);return b&&b.check},id);
  /* 9a. 沒選身分（GitHub 模式沒登入）＝唯讀：清點區看得到，沒有完成／改期鈕，notiDone、notiRetime 回 false 且沒有寫入 */
  {const q=await mk(1300,900,'light',false);const evId=await seed(q);await q.click('#notiBtn');await q.waitForTimeout(900);
    await q.evaluate(()=>$('#notiTally').scrollIntoView({block:'center'}));await q.waitForTimeout(300);
    const ls0=await q.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));const n0=st.commits.length,t0=await blk(q,'tL3');
    const r=await q.evaluate(()=>({btn:document.querySelectorAll('#notiTally .tl-btn').length,late:document.querySelectorAll('#notiDeck .tl-card').length}));
    ok(r.btn===0&&r.late===3,`沒選身分：清點區還看得到（已過期卡片堆 ${r.late} 張），沒有完成／改期鈕（${r.btn}）`);
    const v=await q.evaluate(id=>Promise.race([Promise.resolve(notiDone(id,'tL3')),new Promise(r=>setTimeout(()=>r('還在等'),1500))]),evId);
    const v2=await q.evaluate(id=>Promise.race([Promise.resolve(notiRetime(id,'tL3')),new Promise(r=>setTimeout(()=>r('還在等'),1500))]),evId);
    await q.evaluate(()=>{if($('#dlg').open)$('#dlg').close()});
    const ls1=await q.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
    ok(v===false&&v2===false&&st.commits.length===n0&&ls1===ls0&&await blk(q,'tL3')===t0&&await q.evaluate(()=>notiOpen),
      `沒選身分：notiDone、notiRetime 回 false（${v}、${v2}），沒有寫進 GitHub（${st.commits.length-n0}）或這台裝置（${ls1===ls0?'沒變':'變了'}）`);
    await q.close();}
  /* 9c. 時刻跳脫（固定在 2026-11-30）；已經開始的跨天事算在今天、排在今天最後 */
  {const q=await mk(1300,900,'light',false);await q.context().clock.setFixedTime(new Date(2026,10,30,10,0,0));await q.reload();await q.waitForTimeout(1800);
    await q.evaluate(()=>{const e=state.events.find(x=>!x.doneAt);e.times=[{id:'tW',label:'跨月',start:'2026-11-27',end:'2026-12-08',place:''},{id:'tH',label:'跨週',start:'2026-11-29',end:'2026-12-02',place:''},
      {id:'tX',label:'註解今天',start:'2026-11-30T<!--x',end:'',place:''},{id:'tY',label:'註解過期',start:'2026-11-29T<!--x',end:'',place:''},{id:'tL',label:'第七天',start:'2026-12-06T09:00',end:'',place:''},{id:'tO',label:'第八天',start:'2026-12-07T09:00',end:'',place:''}];
      e.blocks=e.times.map(t=>({id:'b'+t.id,text:t.label,check:false,timeId:t.id}));state.events.filter(x=>x!==e).forEach(x=>{x.times=[];x.blocks=(x.blocks||[]).filter(b=>!b.timeId)});render()});
    await q.click('#notiBtn');await q.waitForTimeout(900);
    const h0=await q.evaluate(()=>({dk:document.querySelectorAll('#notiDeck .tl-card').length,ed:Math.min(3,notiLateItems().length),txt:$('#notiPage').textContent.split('<!--x').length-1}));
    await q.click('#tabbar .tab[data-tab="cal"]');await q.waitForTimeout(900);const r=await nx(q),txt=await q.evaluate(()=>$('#calPage').textContent.split('<!--x').length-1);
    ok(h0.ed>=1&&h0.dk===h0.ed&&h0.txt>=1&&txt>=1,`時刻含 <!--x 版面不壞：已過期 ${h0.dk}/${h0.ed} 張，照字面顯示 ${h0.txt}＋${txt} 次`);
    ok(r.map(x=>x.id).join()==='tX,tW,tH,tL'&&r[1].now&&r[2].now,`11/30：已經開始的跨天事算在今天、排在有時刻的後面；第七天列、第八天不列（${r.map(x=>x.id)}）`);
    ok(q.errs.length===0,`9c 沒有頁面錯誤${q.errs.length?'：'+q.errs.join(' | '):''}`);
    await q.close();}
  /* 9e. P2-7：通知頁開著時按設定鍵 */
  {const S3=await c.setup(),q=await S3.mk(1300,900,'light',false);await S3.login(q);await q.click('#notiBtn');await q.waitForTimeout(800);
    await q.click('#setBtn');await q.waitForTimeout(1000);
    const a=await q.evaluate(()=>({st:history.state&&history.state.bl,set:setOpen,noti:notiOpen}));
    ok(a.st==='settings'&&a.set&&!a.noti,`通知頁開著按設定鍵：設定打開、瀏覽紀錄是設定那一筆（${JSON.stringify(a)}）`);
    await q.goBack();await q.waitForTimeout(900);
    const b2=await q.evaluate(()=>({set:setOpen,path:location.pathname,st:history.state}));
    ok(!b2.set&&b2.path.endsWith('index.html'),`系統返回：關掉設定、還在看板（${JSON.stringify(b2)}）`);
    await S3.b.close();}
  /* 9f. 手機：通知頁按改期 → 全螢幕卡片 → 系統返回只關卡片，不離開部門頁 */
  {const S4=await c.setup(),q=await S4.mk(412,860,'light',true);await S4.login(q);await seed(q);await q.click('#notiBtn');await q.waitForTimeout(900);
    await q.click('[data-tlgo="l"]');await q.waitForTimeout(1600);
    const a=await q.evaluate(()=>({st:history.state&&history.state.bl,card:!!lcCur(),noti:notiOpen,ed:!!editing}));
    ok(a.st==='card'&&a.card&&a.ed&&!a.noti,`412 通知頁按改期：打開卡片、瀏覽紀錄是卡片那一筆（${JSON.stringify(a)}）`);
    await q.goBack();await q.waitForTimeout(1200);
    const b3=await q.evaluate(()=>({path:location.pathname,card:typeof lcCur!=='undefined'&&!!lcCur(),st:history.state}));
    ok(!b3.card&&b3.path.endsWith('index.html'),`412 系統返回：關掉卡片、還在部門頁（${JSON.stringify(b3)}）`);
    ok(q.errs.length===0,`9f 沒有頁面錯誤${q.errs.length?'：'+q.errs.join(' | '):''}`);await S4.b.close();}

  console.log(`\n${passes} 通過、${fails} 失敗`);await b.close();process.exit(fails?1:0);
})().catch(e=>{console.log('FAIL 例外：'+e.message);process.exit(1)});
