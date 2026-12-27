/* co3：多人同時改卡片，比較少見的情況（2026-12-27）。甲這台都是真的拖、真的打字、真的點；慢網路用瀏覽器自己的節流。要單跑幾組：CO3=甲丁。一般情況在 co2.js，怎麼併在 merge1.js。
   甲 拖一張、馬上改另一張（別人剛改過那一張）：不給「復原」，別人的字還在
   乙 一張被別人刪掉了：後面排隊的別張照存、只問一次、別張離得開；離開這一頁之前再問一次
   丙 議題名稱兩邊都改：按「取消」之後，接著改的卡片離得開、也存好了
   丁 議題存到一半斷線、中間看了別張：選「放棄修改」回到原本的，之後不會又被存進去
   戊 別人改了時間、這台正在打同一張的字：議題的處理紀錄跟卡片的時間一致
   己 要刪的卡片別人剛改過（對話框開著時、手快時）：沒有刪、有說，處理紀錄沒有變成兩筆
   庚 對話框開著時別人新增、排到最前面：關掉後還是最前面
   辛 存好了但馬上斷線，讀不到新的：這時選「放棄修改」，之後存別張不會把存好的改回舊的
   壬 一次刪四個時間行
   癸 活動專案頁存檔：整個部門的每週報告不會只剩這個專案
   子 背景還在存的時候改議題、換分頁：有存進去
   丑 名稱撞到的那張還在存，就把別張拖去完成：撞到的問一次，別張照存，選「重新載入」也不會把別張退掉
   寅 名稱撞到、按「取消」之後：看過別張再回來，還標著沒存；兩邊的名稱後來一樣了就自己接上；強制刷新不會丟掉；再改它時斷線、選「放棄修改」，不會把別人的寫回舊的
   執行：node tools/tests/run.js --emu co3 */
const {start,score,sleep,until}=require('./emu.js');
const {ok,done}=score(),ONLY=process.env.CO3||'甲乙丙丁戊己庚辛壬癸子丑寅',LAT=350;
const mk=([id,name,o={}])=>{const ev={id,name,desc:'',blocks:['第一行','第二行'].map((x,i)=>({id:'L'+i,text:x,check:o.check?false:null,timeId:null})),createdAt:today(),staff:[],links:[],times:[],round:1,touched:[],issueId:o.issue||null};
  (o.times||[]).forEach((x,i)=>{const t={id:id+'t'+i,label:'開會'+i,start:x,end:'',place:'',toIssue:!!o.issue};ev.times.push(t);ev.blocks.push({id:'T'+i,text:t.label,check:false,timeId:t.id})});
  ev.desc=StoreMap.descOf(ev.blocks);if(!o.plain){ev.report=true;ev.reportAt=nowTaipei()}evTouch(ev);state.events.push(ev);syncLink(ev)};
const mkI=()=>{state.issues.push({id:'q1',title:'母議題',tags:['一','二'],cur:0,start:'',end:'',doneAt:null,markers:[],links:[],labels:[],staff:[],note:'原本的備註'})};
(async()=>{
  const s=await start({seed:true}),pages=[];
  const open=async(D,sub)=>{const p=await s.open({dept:D,role:'editor',sub:sub+D,h:1000,fast:true});p.D=D;pages.push(p);p.cdp=await p.ctx.newCDPSession(p);await p.cdp.send('Network.enable');return p};
  /* 網路：慢 ms 毫秒；off＝斷線 */
  const net=(p,ms,off)=>p.cdp.send('Network.emulateNetworkConditions',{offline:!!off,latency:ms,downloadThroughput:ms?1.8e5:-1,uploadThroughput:ms?8.4e4:-1});
  const save=(p,fn)=>p.evaluate(async src=>{(0,eval)('('+src+')')();const ok=await fsPersist('',{quiet:true});return ok?'ok':fsLastErr||'失敗'},fn.toString());
  const put=async(p,cards)=>{const r=await p.evaluate(async([src,cs])=>{const f=(0,eval)('('+src+')');cs.forEach(f);return await fsPersist('',{quiet:true})||fsLastErr},[mk.toString(),cards]);if(r!==true)throw new Error('準備失敗 '+r);await p.evaluate(()=>render())};
  const C=(D,id)=>s.read(`cards/${D}__${id}`),I=D=>s.read(`issues/${D}__q1`),lines=async(D,id)=>((await C(D,id)||{blocks:{text:['（沒有這張）']}}).blocks.text||[]).join('｜');
  const marks=async D=>(await I(D)).markers.map(m=>`${m.date}${m.evId?'':'（沒連著卡片）'}`);
  const box=id=>`.lc[data-ev="${id}"]`,st=p=>p.evaluate(()=>({editing,busy:!!fsBusy(),msg:kpSt&&kpSt.st||'',dlg:(document.querySelector('dialog[open]:not(.dlg-ghost)')||{}).textContent||''}));
  const idle=async p=>{await until(()=>p.evaluate(()=>!fsBusy()&&!kpBusy()&&(!kpSt||kpSt.st!=='saving')),40000);await sleep(300)};
  const dlg=p=>until(async()=>(await st(p)).dlg,40000),press=(p,t)=>p.locator('dialog[open]:not(.dlg-ghost) button',{hasText:t}).first().click();
  const show=async(p,id)=>{if(await p.evaluate(id=>lvOpen!==id,id)){await p.click(`#events .cp[data-cp="${id}"]`);await sleep(500)}};
  const type=async(p,id,n,text)=>{await show(p,id);await p.click(`${box(id)} .lns .ln:nth-child(${n}) [data-kpgo]`);await p.waitForFunction(()=>editing);await sleep(120);await p.keyboard.press('End');await p.keyboard.type(text,{delay:12})};
  const out=p=>p.click('#evH',{position:{x:20,y:12}}),tab=async(p,k)=>{await p.click(`#tabbar [data-tab="${k}"]`);await sleep(500)};
  /* 存一張：點外面、等它存完；有問就按取消。回傳問了幾次 */
  const leave=async p=>{let n=0;for(let i=0;i<4&&(await st(p)).editing;i++){await out(p);await sleep(300);await until(async()=>{const x=await st(p);return x.dlg||!x.busy&&x.msg!=='saving'},30000);if((await st(p)).dlg){n++;await press(p,'取消');await sleep(500)}}return n};
  /* 真的拖：to＝另一張的 id、'ok'＝右上角（完成） */
  const mid=(p,id)=>p.evaluate(id=>{const e=document.querySelector(`#events .cp[data-cp="${id}"]`);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]},id);
  const drag=async(p,id,to)=>{const [x,y]=await mid(p,id),t=to==='ok'?[p.viewportSize().width-40,40]:await p.evaluate(id=>{const r=document.querySelector(`#events .cp[data-cp="${id}"]`).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]},to);
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+4,y+8,{steps:3});await p.mouse.move(t[0],t[1],{steps:8});await sleep(60);await p.mouse.up();await sleep(50)};
  /* 進度分頁開著的議題：改備註（不存） */
  const note=async(p,text)=>{const F='#cardDetail .evf.open textarea[data-e]';await p.locator('#cardDetail [data-edit^="i:"]').first().click();await p.waitForFunction(()=>editing);await p.locator('#cardDetail [data-iffk="note"] button').first().click();await p.waitForSelector(F);await p.fill(F,text)};
  /* 打開名稱那一格、改成 t（不存） */
  const name=async(p,id,t)=>{await show(p,id);await p.click(`${box(id)} [data-kpgo="title"]`);await p.waitForSelector('.lc-ed [data-kptitle]');await p.fill('.lc-ed [data-kptitle]',t)};
  /* 另一台改好名稱（可以多加一行）、存好 */
  const rename=async(p,id,t,add)=>{const r=await p.evaluate(async([id,t,add])=>{const e=state.events.find(x=>x.id===id);e.name=t;if(add)e.blocks.push({id:uid('b'),text:add,check:null,timeId:null});kpSync(e);evTouch(e);return await fsPersist('',{quiet:true})||fsLastErr},[id,t,add]);if(r!==true)throw new Error('另一台沒存成 '+r)};
  const K3=[['c1','甲卡'],['c2','乙卡'],['c3','丙卡']],B3=b=>[['f1','墊著的一'],['f2','墊著的二'],['f3','墊著的三'],...b];   /* 膠囊多幾個，拖的時候位置才像平常 */
  const G={
   甲:async()=>{const D='marketing',a=await open(D,'a');await put(a,B3([['c1','甲卡',{check:true}],['c2','乙卡'],['c3','丙卡']]));const b=await open(D,'b');await show(a,'c1');
     await type(b,'c1',2,' 乙補的');await out(b);await idle(b);await net(a,LAT);await drag(a,'c3','c2');await a.click(`${box('c1')} .lns .ln:nth-child(1) [data-kpck]`);await sleep(250);await out(a);await idle(a);
     const u=a.locator(`${box('c1')} [data-kpundo]`),had=await u.count();if(had){await u.click();await sleep(200);await idle(a)}const c=await C(D,'c1');
     ok(!had&&c.blocks.check[0]===true&&c.blocks.text[1]==='第二行 乙補的',`甲：勾好了、乙的字還在（${c.blocks.text}；有沒有給復原 ${!!had}）`)},
   乙:async()=>{const D='affairs',a=await open(D,'a');await put(a,B3([['x1','被刪的'],...K3]));const b=await open(D,'b');
     await save(b,()=>{state.events=state.events.filter(e=>e.id!=='x1')});await net(a,LAT);await drag(a,'x1','ok');await sleep(400);await drag(a,'c2','ok');await dlg(a);await press(a,'取消');await sleep(500);await idle(a);
     ok(!!(await C(D,'c2')).doneAt&&!await C(D,'x1'),'乙：排在後面的那張照樣存進去，被刪的沒有又跑回來');
     await net(a,0);await type(a,'c3',1,'之後');const n=await leave(a);ok(!(await st(a)).editing&&!n&&await lines(D,'c3')==='第一行之後｜第二行',`乙：之後改別張，不再問、存得進去（又問 ${n} 次）`);
     const warn=await a.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});dispatchEvent(e);return e.defaultPrevented});
     a.evaluate(()=>leaveGo('home.html')).catch(()=>{});const d=await dlg(a);await press(a,'取消');await sleep(500);const stay=/index\.html/.test(a.url());
     a.evaluate(()=>leaveGo('home.html')).catch(()=>{});await dlg(a);await press(a,'重新載入');const gone=await until(()=>/home\.html/.test(a.url()),15000);
     ok(warn&&/還沒有儲存/.test(d)&&stay&&gone,`乙：還有沒存進去的，離開這一頁之前再問一次；取消＝留下、重新載入＝走（${warn}／${d.slice(0,40)}／${stay}／${!!gone}）`)},
   丙:async()=>{const D='pr',a=await open(D,'a');await save(a,mkI);await put(a,K3);const b=await open(D,'b');
     await tab(a,'progress');await a.evaluate(()=>progShow('q1'));await sleep(400);await a.click('#cardDetail [data-iname-go]');await a.fill('#cardDetail [data-iname]','甲取的議題名');
     await save(b,()=>{state.issues.find(i=>i.id==='q1').title='乙取的議題名'});await net(a,LAT);await a.keyboard.press('Enter');await sleep(100);await a.click('#tabbar [data-tab="live"]');await sleep(250);await type(a,'c1',1,'甲接著打');
     await dlg(a);await net(a,0);await press(a,'取消');await sleep(500);const n=await leave(a);
     ok(!(await st(a)).editing&&!n&&await lines(D,'c1')==='第一行甲接著打｜第二行'&&(await I(D)).title==='乙取的議題名',`丙：議題併不起來，不影響接著改的卡片（又問 ${n} 次；${await lines(D,'c1')}）`)},
   丁:async()=>{const D='finance',a=await open(D,'a');await save(a,mkI);await put(a,K3);
     await tab(a,'progress');await a.evaluate(()=>progShow('q1'));await sleep(400);await note(a,'寫錯的備註');await net(a,2500);await a.locator('#cardDetail [data-edsave]').first().click();await sleep(300);
     await a.click('#tabbar [data-tab="live"]');await sleep(300);await show(a,'c1');await a.click(`${box('c1')} .lns .ln:nth-child(1) [data-kpgo]`);await sleep(300);await out(a);await sleep(150);await net(a,0,true);
     await dlg(a);await press(a,'放棄修改');await sleep(900);const x=await a.evaluate(()=>state.issues.find(i=>i.id==='q1').note);await net(a,0);await sleep(3000);await type(a,'c1',1,'之後');await leave(a);await idle(a);
     ok(x==='原本的備註'&&(await I(D)).note==='原本的備註'&&await lines(D,'c1')==='第一行之後｜第二行',`丁：放棄修改回到原本的，之後改別張也沒有被存進去（畫面 ${x}；伺服器 ${(await I(D)).note}；${await lines(D,'c1')}）`)},
   戊:async()=>{const D='secretariat',a=await open(D,'a');await save(a,mkI);await put(a,B3([['c1','甲卡',{issue:'q1',times:['2026-12-30T10:00']}],['c2','乙卡'],['c3','丙卡']]));const b=await open(D,'b');await show(a,'c1');
     await save(b,()=>{const e=state.events.find(x=>x.id==='c1');e.times[0].start='2026-12-31T15:00';kpSync(e);evTouch(e);syncLink(e)});
     await net(a,LAT);await drag(a,'c3','c2');await type(a,'c1',1,'甲在打');await until(async()=>!(await st(a)).busy,20000);await a.keyboard.type('完',{delay:12});await leave(a);await idle(a);const m=await marks(D);
     ok(m.join()==='2026-12-31'&&(await C(D,'c1')).blocks.text.includes('第一行甲在打完')&&await a.evaluate(()=>state.events.find(x=>x.id==='c1').times[0].start)==='2026-12-31T15:00',`戊：卡片與處理紀錄都是新的時間（${m}；${await lines(D,'c1')}）`)},
   己:async()=>{const D='works',a=await open(D,'a');await save(a,mkI);await put(a,B3([['c1','要刪的',{issue:'q1',times:['2026-12-30T10:00']}],['c4','手快刪的'],['c2','乙卡'],['c3','丙卡']]));const b=await open(D,'b');
     const go=async(id,wait)=>{await show(a,id);await type(b,id,2,' 乙剛補的');await out(b);await idle(b);await net(a,LAT);await drag(a,'c3','c2');await a.click(`${box(id)} [data-lcdel]`);await dlg(a);if(wait)await idle(a);await press(a,'刪除');await sleep(400);if((await st(a)).dlg){await press(a,'刪除');await sleep(300)}await idle(a);await sleep(1500);await net(a,0);
       const t=(await a.toasts()).slice(-2);return !!await C(D,id)&&t.some(x=>/沒有刪除/.test(x))&&await a.evaluate(id=>state.events.some(e=>e.id===id),id)};
     const x=await go('c1',true);await type(a,'c1',1,'再改');await leave(a);await idle(a);const m=await marks(D);ok(x&&m.join()==='2026-12-30',`己：對話框開著時別人改了：沒有刪、有說；再改它，處理紀錄還是一筆（${m}）`);
     await drag(a,'c3','c2');await idle(a);ok(await go('c4',false),'己：不等背景存完就按確定，也是沒有刪、有說')},
   庚:async()=>{const D='rights',a=await open(D,'a');await put(a,K3);const b=await open(D,'b');const ord=p=>p.evaluate(()=>state.events.filter(e=>/^(c\d|n1)$/.test(e.id)).map(e=>e.id).join());
     await put(b,[['n1','乙新增']]);await drag(b,'n1','c1');await idle(b);await show(a,'c1');await net(a,LAT);await drag(a,'c3','c2');await a.click(`${box('c1')} [data-lcdel]`);await dlg(a);await idle(a);await press(a,'取消');await sleep(1500);
     await net(a,0);await type(a,'c1',1,'甲');await leave(a);await idle(a);await b.evaluate(()=>storeFsLoad(true).then(storeFsUse));const [x,y]=[await ord(a),await ord(b)];ok(x===y&&x.startsWith('n1,c1,'),`庚：別人排到最前面的還在最前面（${x}／重新讀到 ${y}）`)},
   辛:async()=>{const D='president',a=await open(D,'a');await put(a,K3);await a.reload();await a.mine();let cut=false,drop=true;
     await a.ctx.route(/documents:(commit|batchGet)|Listen\/channel/,async r=>{if(cut)return r.abort('connectionreset');if(drop&&/documents:commit/.test(r.request().url())){drop=false;const x=await r.fetch(),body=await x.body();cut=true;return r.fulfill({response:x,body})}return r.continue().catch(()=>{})});
     await type(a,'c1',1,'很重要的字');await out(a);await idle(a);await show(a,'c2');await a.click(`${box('c2')} [data-evrep]`);const d=await dlg(a);await press(a,'放棄修改');await sleep(700);cut=false;await sleep(2500);
     await show(a,'c3');await a.click(`${box('c3')} [data-evrep]`);await sleep(300);await idle(a);ok(/放棄修改/.test(d)&&await lines(D,'c1')==='第一行很重要的字｜第二行'&&(await C(D,'c3')).report===false,`辛：存好的沒有被改回舊的（${await lines(D,'c1')}）`)},
   壬:async()=>{const D='secretariat',a=await open(D,'t');await put(a,[['t5','很多時間',{plain:true,times:['2026-12-20','2026-12-21','2026-12-22','2026-12-23','2026-12-24']}]]);await a.reload();await a.mine();await show(a,'t5');
     await a.click(`${box('t5')} .lns .ln:nth-child(1) [data-kpgo]`);await sleep(400);for(let i=0;i<4;i++){const l=a.locator('.lc-ed .ln[data-k="time"]').first();await l.hover();await l.locator('[data-kpdel]').click();await sleep(250)}
     const n=await leave(a);await idle(a);const c=await C(D,'t5');let e=0;await s.admin(async d=>{e=(await d.collection('events').where('cardId','==',D+'__t5').get()).size});ok(!n&&c.timeIds.length===1&&e===1,`壬：刪四個時間行存得進去（剩 ${c.timeIds.length} 個、時間 ${e} 份）`)},
   癸:async()=>{const D='events',a=await open(D,'a'),wk=async()=>{let v;await s.admin(async d=>{v=(await d.collection('weeks').where('deptId','==',D).get()).docs.filter(x=>x.data().auto).map(x=>x.data().text).join('\n')});return v};
     await a.evaluate(()=>{state.issues.push({id:'p1',title:'校慶',tags:['一'],cur:0,start:'',end:'',doneAt:null,markers:[],links:[],labels:[],staff:[],note:''})});await put(a,[['c1','部門的卡'],['c2','校慶的卡',{issue:'p1'}]]);const w=await wk();
     await a.goto(`${s.BASE}/index.html?d=events&proj=p1`);await a.mine();await sleep(1500);await type(a,'c2',1,'在專案頁打字');await leave(a);await idle(a);await sleep(500);const v=await wk();
     ok(w.includes('部門的卡')&&v.includes('部門的卡')&&v.includes('校慶的卡')&&await lines(D,'c2')==='第一行在專案頁打字｜第二行','癸：在專案頁存檔，部門的每週報告還是整個部門的')},
   子:async()=>{const D='works',a=await open(D,'s');if(!await I(D))await save(a,mkI);await put(a,[['s1','換位置一'],['s2','換位置二']]);
     await tab(a,'progress');await a.evaluate(()=>progShow('q1'));await sleep(300);await tab(a,'live');await net(a,1200);await drag(a,'s2','s1');await a.click('#tabbar [data-tab="progress"]');await sleep(250);await note(a,'新的備註');await a.locator('#cardDetail .evf.open [data-iffx="ok"]').click();
     const busy=(await st(a)).busy;await until(async()=>!(await st(a)).busy,30000);await sleep(300);await net(a,0);await tab(a,'live');await idle(a);ok(busy&&(await I(D)).note==='新的備註',`子：背景存完，正在改的議題離開時照樣存（${(await I(D)).note}）`)},
   丑:async()=>{const D='rights',a=await open(D,'x');await put(a,[['u1','原名一'],['u2','完成一'],['u3','原名二'],['u4','完成二']]);const b=await open(D,'y');
     const go=async(id,other,key)=>{await name(a,id,'甲取的名');await b.evaluate(()=>storeFsLoad(true).then(storeFsUse));await rename(b,id,'乙取的名');await net(a,LAT);await out(a);await sleep(150);await drag(a,other,'ok');await dlg(a);await sleep(2500);await press(a,key);await sleep(500);await net(a,0);await idle(a);await sleep(1500);
       return [!!(await C(D,other)).doneAt,await a.evaluate(id=>!!state.events.find(e=>e.id===id).doneAt,other),(await C(D,id)).title]};
     const x=await go('u1','u2','取消'),y=await go('u3','u4','重新載入');ok(x.join()==='true,true,乙取的名'&&y.join()==='true,true,乙取的名',`丑：撞名那張在存的時候完成別張，別張有存進去、沒有被退掉（取消 ${x}；重新載入 ${y}）`)},
   寅:async()=>{const D='marketing',a=await open(D,'x');await put(a,[['y1','原名一'],['y2','原名二'],['y3','別張']]);const b=await open(D,'y');
     const clash=async(id,add)=>{await name(a,id,'甲取的名');await a.click('.lc-ed .lns .ln:nth-child(1) textarea.tx');await a.keyboard.press('End');await a.keyboard.type('甲寫的',{delay:12});await b.evaluate(()=>storeFsLoad(true).then(storeFsUse));await rename(b,id,'乙取的名',add);await out(a);await dlg(a);await press(a,'取消');await sleep(600)};
     const mark=()=>a.evaluate(()=>{const x=document.querySelector('.lc[data-ev="y1"] .kp-st');return x?`${x.dataset.st||''} ${x.textContent}`:''});
     await clash('y1');await show(a,'y3');await show(a,'y1');const m1=await mark();await a.click('#setBtn');await sleep(1200);await a.locator('#setOv [data-fb-refresh]').click();await sleep(2500);const kept=await a.evaluate(()=>state.events.find(e=>e.id==='y1').blocks[0].text);await a.keyboard.press('Escape');await sleep(800);
     await b.evaluate(()=>storeFsLoad(true).then(storeFsUse));await rename(b,'y1','甲取的名');await type(a,'y3',1,'一');const n=await leave(a);await idle(a);await type(a,'y3',1,'二');const m=await leave(a);await idle(a);
     ok(kept==='第一行甲寫的'&&!n&&!m&&await lines(D,'y1')==='第一行甲寫的｜第二行',`寅：強制刷新字還在；名稱後來一樣了就接上、存進去（${kept}；${await lines(D,'y1')}；又問 ${n+m} 次）`);
     await show(a,'y1');const m2=await mark();ok(/^fail 還沒儲存/.test(m1)&&!/fail/.test(m2),`寅：看過別張再回來還標著沒存，接上之後就不標了（${m1}／${m2.trim()||'沒有'}）`);
     await clash('y2','乙補的');await name(a,'y2','原名二');await net(a,0,true);await out(a);await until(async()=>/fail/.test((await st(a)).msg),40000);if(!(await st(a)).dlg){await out(a);await dlg(a)}await press(a,'放棄修改');await sleep(600);
     await net(a,0);await sleep(1500);await type(a,'y3',2,'三');await leave(a);await idle(a);const c=await C(D,'y2');ok(c.title==='乙取的名'&&c.blocks.text.includes('乙補的')&&await lines(D,'y3')==='第一行一二｜第二行三',`寅：放棄修改之後存別張，乙寫的還在（${c.title}；${c.blocks.text}；${await lines(D,'y3')}）`)},
  };
  /* 同一個部門的排前後，其他三組三組一起跑 */
  const run=async k=>{if(ONLY.includes(k))try{await G[k]()}catch(e){ok(false,`${k}：${e.message.split('\n').slice(0,4).join(' ')}`)}},Q=[['戊','壬'],['己','子'],['甲','寅'],['庚','丑'],['乙'],['丙'],['丁'],['辛'],['癸']];
  await Promise.all([0,1,2].map(async()=>{for(let q;q=Q.shift();)for(const k of q)await run(k)}));
  const errs=pages.flatMap(p=>p.errs.map(e=>`${p.D} ${e}`));ok(!errs.length,`沒有程式錯誤${errs.length?'：'+[...new Set(errs)].slice(0,4):''}`);
  await s.close();done();process.exit();
})();
