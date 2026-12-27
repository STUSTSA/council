/* co2：多人同時改卡片，照真的用法操作（2026-12-27）。滑鼠、手指、鍵盤；十二組同時跑（要單跑幾組：CO2=甲丁）。
   甲 電腦：各開一張、同時打字、同時點外面；兩邊都存進去、都看得到對方的、都還能「復原」
   乙 手機＋電腦：一邊打字一邊別人存了別張；游標與打到一半的字不動，之後各自再存
   丙 同一張卡、不同行：兩邊都留著；正在編輯的人手底下不換內容，存完才併進來
   丁 同一張卡、名稱兩邊都改：只問一次；取消＝字留著、離開編輯、別張照樣能存；又改那一張才再問；重新載入＝換成最新的
   戊 網路不穩：回覆掉了、存到一半斷線，中間別人又存了別張
   己 開很久的分頁、這台裝置上存的舊內容：不會把別人的蓋回舊的
   庚 存檔途中又去改別張、又改同一張；別人這時也在存
   辛 同一個帳號兩台裝置
   壬 五個人同時一直存
   子 別人新增時間寫到一半（卡片寫了、時間還沒）那一刻這台剛好重讀，接著改同一張：時間不會不見
   丑 議題：正在改備註時，別人的卡片在同一個議題寫了一筆紀錄、又改了議題名稱
   癸 刪除：一邊刪、一邊剛改（不刪）；一邊刪、一邊改別張（照刪）
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/co2.js" */
const {start,score,sleep,until}=require('./emu.js');
const {ok,done}=score(),ONLY=process.env.CO2||'甲乙丙丁戊己庚辛壬癸子丑';
/* 準備用的卡片：直接放進資料再存 */
const mk=([id,name,o={}])=>{const ev={id,name,desc:'',blocks:(o.lines||['第一行','第二行']).map((x,i)=>({id:'L'+i,text:x,check:o.check?false:null,timeId:null})),createdAt:today(),staff:[],links:[],times:[],round:1,touched:[],issueId:null};
  ev.desc=StoreMap.descOf(ev.blocks);if(o.report){ev.report=true;ev.reportAt=nowTaipei()}evTouch(ev);state.events.push(ev)};
(async()=>{
  const s=await start({seed:true}),pages=[];
  /* 一台裝置；net：接下來每一次寫入怎麼了——lost＝伺服器收下了但回覆掉了、dead＝沒送到、slow:毫秒＝慢；用完照常。before＝送出前先做一件事 */
  const open=async(D,sub,o={})=>{const p=await s.open({dept:D,role:'editor',sub:sub+D,...o});p.D=D;p.net={plan:[],before:null};pages.push(p);
    await p.ctx.route(/documents:commit/,async r=>{const how=p.net.plan.shift()||'';
      if(p.net.before){const f=p.net.before;p.net.before=null;await f()}
      if(how==='dead')return r.abort('connectionreset');
      if(how.startsWith('slow'))await sleep(+how.split(':')[1]);
      const x=await r.fetch(),body=await x.body();return how==='lost'?r.abort('connectionreset'):r.fulfill({response:x,body})});return p};
  const save=(p,fn,arg)=>p.evaluate(async([src,arg])=>{if(src)(0,eval)('('+src+')')(arg);const ok=await fsPersist('',{quiet:true});return ok?'ok':fsLastErr||'失敗'},[fn?fn.toString():'',arg]);
  const put=async(p,cards)=>{const r=await p.evaluate(async([src,cs])=>{const f=(0,eval)('('+src+')');cs.forEach(f);return await fsPersist('',{quiet:true})||fsLastErr},[mk.toString(),cards]);if(r!==true)throw new Error('準備失敗 '+r)};
  const C=(D,id)=>s.read(`cards/${D}__${id}`),lines=async(D,id)=>((await C(D,id)||{blocks:{text:['（沒有這張）']}}).blocks.text||[]).join('｜');
  const see=(p,id)=>p.evaluate(id=>{const e=state.events.find(x=>x.id===id);return e?[e.name,...e.blocks.map(b=>b.text)].join('｜'):''},id);
  const wide=p=>p.viewportSize().width>=1000,box=id=>`.lc[data-ev="${id}"]`,hit=(p,q)=>wide(p)?p.click(q):p.tap(q);
  const idle=p=>until(()=>p.evaluate(()=>!fsBusy()&&!kpBusy()&&(!kpSt||kpSt.st!=='saving')),25000);
  const show=async(p,id)=>{if(!wide(p)&&await p.evaluate(id=>!!lvOpen&&lvOpen!==id&&!editing,id)){await p.keyboard.press('Escape');await sleep(800)}   /* 手機：先收回開著的那張 */
    if(await p.evaluate(id=>lvOpen!==id,id)){await hit(p,`#events .cp[data-cp="${id}"]`);await sleep(900)}};
  /* 點第 n 行開始打字（接在行尾），不存 */
  const type=async(p,id,n,text)=>{await show(p,id);await hit(p,`${box(id)} .lns .ln:nth-child(${n}) [data-kpgo]`);await sleep(450);await p.keyboard.press('End');await p.keyboard.type(text,{delay:12})};
  const out=p=>wide(p)?p.click('#evH',{position:{x:20,y:12}}):p.keyboard.press('Escape');
  const st=p=>p.evaluate(()=>({editing,card:cardEdit,msg:kpSt&&kpSt.st+(kpSt.msg?'：'+kpSt.msg:''),dlg:(document.querySelector('dialog[open]:not(.dlg-ghost)')||{}).textContent||''}));
  const undo=p=>p.evaluate(()=>!!kpSt&&!!kpSt.before);
  const press=(p,t)=>p.locator('dialog[open]:not(.dlg-ghost) button',{hasText:t}).first().click();
  const fresh=async(p,id)=>until(async()=>(await lines(p.D,id))===(await see(p,id)).split('｜').slice(1).join('｜'),6000);

  const G={
   甲:async()=>{const D='rights',a=await open(D,'a');await put(a,[['c1','甲卡',{report:true}],['c2','乙卡',{report:true}]]);const b=await open(D,'b');await sleep(600);
     await Promise.all([type(a,'c1',1,'甲打的'),type(b,'c2',1,'乙打的')]);await Promise.all([out(a),out(b)]);await idle(a);await idle(b);
     const [x,y,sa,sb]=[await lines(D,'c1'),await lines(D,'c2'),await st(a),await st(b)];
     ok(x==='第一行甲打的｜第二行'&&y==='第一行乙打的｜第二行'&&sa.msg==='ok'&&sb.msg==='ok'&&!sa.dlg&&!sb.dlg,`甲：同時點外面，兩張都存進去（${x}／${y}；${sa.msg}／${sb.msg}）`);
     ok(await undo(a)&&await undo(b),'甲：各自的「復原」都還在');
     for(let i=0;i<3;i++){await Promise.all([type(a,'c1',2,'一'),type(b,'c2',2,'二')]);await Promise.all([out(a),out(b)]);await idle(a);await idle(b)}
     ok(await lines(D,'c1')==='第一行甲打的｜第二行一一一'&&await lines(D,'c2')==='第一行乙打的｜第二行二二二',`甲：接著再同時改三次，都存進去（${await lines(D,'c1')}／${await lines(D,'c2')}）`);
     await b.click(`${box('c2')} [data-kpundo]`);await idle(b);await type(a,'c1',1,'尾');await out(a);await idle(a);
     ok(await lines(D,'c2')==='第一行乙打的｜第二行二二'&&(await lines(D,'c1')).startsWith('第一行甲打的尾')&&await see(a,'c2')==='乙卡｜第一行乙打的｜第二行二二',`甲：乙按「復原」只退自己那一次；甲再存，也看到乙的（${await lines(D,'c2')}／${await see(a,'c2')}）`)},
   乙:async()=>{const D='marketing',a=await open(D,'a',{w:412,h:915,touch:true});await put(a,[['c1','甲卡'],['c2','乙卡',{report:true}]]);const b=await open(D,'b');await sleep(600);
     await type(a,'c1',1,'手機打到一半');const r=await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.name='乙改的卡名';evTouch(e)});
     const mid=await a.evaluate(()=>{const t=document.activeElement;return t&&t.value||''});await a.keyboard.type('，接著打',{delay:12});await out(a);await idle(a);await sleep(900);
     ok(r==='ok'&&mid.includes('手機打到一半')&&await lines(D,'c1')==='第一行手機打到一半，接著打｜第二行'&&(await C(D,'c2')).title==='乙改的卡名'&&!(await st(a)).dlg,`乙：手機打字中別人存了別張，字接著打、照樣存進去（${await lines(D,'c1')}）`);
     ok(await until(async()=>(await see(a,'c2')).startsWith('乙改的卡名')),'乙：手機上看得到對方改的卡名');
     await type(b,'c2',1,'電腦');await out(b);await idle(b);ok(await lines(D,'c2')==='第一行電腦｜第二行'&&await see(b,'c1')==='甲卡｜第一行手機打到一半，接著打｜第二行',`乙：電腦接著改也存進去、看得到手機改的（${await see(b,'c1')}）`)},
   丙:async()=>{const D='finance',a=await open(D,'a');await put(a,[['c1','同一張'],['c2','別張']]);const b=await open(D,'b');await sleep(600);
     await type(a,'c1',1,'甲');await save(b,()=>{const e=state.events.find(x=>x.id==='c1');e.blocks[1].text='第二行乙';kpSync(e);evTouch(e)});await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.name='別張乙';evTouch(e)});
     /* 甲這時在同一個分頁先存了別的（背景存），正在編輯的這張不換內容 */
     const before=await see(a,'c1');await a.evaluate(()=>fsPersist('',{quiet:true}));const held=await see(a,'c1');
     await a.keyboard.type('接著',{delay:12});await out(a);await idle(a);
     ok(before===held&&await lines(D,'c1')==='第一行甲接著｜第二行乙'&&(await st(a)).msg==='ok',`丙：同一張、不同行，兩邊都留著（${await lines(D,'c1')}）；編輯中手底下沒有換內容（${held}）`);
     ok(!await undo(a)&&await see(a,'c1')==='同一張｜第一行甲接著｜第二行乙'&&(await see(a,'c2')).startsWith('別張乙'),'丙：併過別人修改的那一次不給「復原」（會連別人的一起退掉），畫面是併好的');
     /* 編輯一半按取消（Esc 不是取消：用 cancelEdit）：回到的是最新的，不是舊的 */
     await type(a,'c1',1,'不要的');await save(b,()=>storeFsLoad(true).then(storeFsUse));await b.evaluate(()=>storeFsLoad(true).then(storeFsUse));await save(b,()=>{const e=state.events.find(x=>x.id==='c1');e.blocks[1].text='乙再改';kpSync(e);evTouch(e)});
     await a.evaluate(()=>{dirty=true;cancelEdit()});await sleep(1500);const r=await save(a,()=>{const e=state.events.find(x=>x.id==='c2');e.name='別張甲';evTouch(e)});await sleep(1200);
     ok(r==='ok'&&await lines(D,'c1')==='第一行甲接著｜乙再改'&&await see(a,'c1')==='同一張｜第一行甲接著｜乙再改',`丙：甲放棄修改後存別張，乙的還在（${await see(a,'c1')}）`)},
   丁:async()=>{const D='secretariat',a=await open(D,'a');await put(a,[['c1','原名'],['c2','別張']]);const b=await open(D,'b');await sleep(600);
     await show(a,'c1');await hit(a,`${box('c1')} [data-kpgo="title"], ${box('c1')} .lc-title`);await sleep(400);await a.waitForSelector('.lc-ed [data-kptitle]');await a.fill('.lc-ed [data-kptitle]','甲取的名');
     await save(b,()=>{const e=state.events.find(x=>x.id==='c1');e.name='乙取的名';evTouch(e)});await out(a);
     await until(async()=>(await st(a)).dlg);let x=await st(a);ok(/重新載入/.test(x.dlg)&&(await C(D,'c1')).title==='乙取的名',`丁：名稱兩邊都改，問一次、沒有默默蓋掉（${x.dlg.slice(0,60)}）`);
     await press(a,'取消');await sleep(800);x=await st(a);ok(!x.editing&&/^fail/.test(x.msg)&&(await see(a,'c1')).startsWith('甲取的名'),`丁：按取消，打的字留在畫面上、標著沒存成、離開編輯（${await see(a,'c1')}；${x.msg}）`);
     await type(a,'c2',1,'甲');await out(a);await idle(a);await sleep(600);ok(await lines(D,'c2')==='第一行甲｜第二行'&&!(await st(a)).dlg&&(await see(a,'c1')).startsWith('甲取的名'),'丁：接著改別張，存得進去、不再問');
     /* 又改了那一張才會再問；不改了：重新載入 */
     await type(a,'c1',1,'又改');await out(a);await until(async()=>(await st(a)).dlg);await press(a,'重新載入');await until(async()=>!(await st(a)).editing);await sleep(700);
     ok((await see(a,'c1')).startsWith('乙取的名')&&!(await st(a)).dlg,`丁：又改了那一張才再問，選重新載入就換成最新的（${await see(a,'c1')}）`);
     /* 兩邊改同一行：兩行都留著 */
     await type(a,'c2',2,'甲寫');await save(b,()=>storeFsLoad(true).then(storeFsUse));await b.evaluate(()=>storeFsLoad(true).then(storeFsUse));await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.blocks[1].text='第二行乙寫';kpSync(e);evTouch(e)});await out(a);await idle(a);
     const l=(await lines(D,'c2')).split('｜');ok(l.length===3&&l.includes('第二行甲寫')&&l.includes('第二行乙寫')&&(await a.toasts()).some(t=>/兩邊寫的都留著/.test(t)),`丁：同一行兩邊都改，兩行都留著、說一聲（${l}）`)},
   戊:async()=>{const D='president',a=await open(D,'a');await put(a,[['c1','甲卡',{report:true}],['c2','乙卡',{report:true}]]);const b=await open(D,'b');await sleep(600);
     const bEdit=n=>save(b,n=>{const e=state.events.find(x=>x.id==='c2');e.name='乙第'+n+'次';evTouch(e)},n);
     a.net.plan=['lost'];await type(a,'c1',1,'一');a.net.before=()=>bEdit(1);await out(a);await idle(a);await sleep(500);let x=await st(a);
     if(x.dlg){await press(a,'取消');await sleep(400)}if((await st(a)).editing){await out(a);await idle(a)}
     ok(await lines(D,'c1')==='第一行一｜第二行'&&(await C(D,'c2')).title==='乙第1次',`戊：回覆掉了、別人同時存：兩張都在（${await lines(D,'c1')}；${x.msg}）`);
     /* 整個斷線：改了存不進去，連回來再存；這段時間別人改了別張 */
     await type(a,'c1',2,'二');await a.ctx.setOffline(true);await out(a);await until(async()=>{const y=await st(a);return y.editing&&/fail/.test(y.msg)},20000);x=await st(a);await bEdit(2);await a.ctx.setOffline(false);await sleep(600);
     if((await st(a)).dlg){await press(a,'取消');await sleep(400)}await out(a);await idle(a);await sleep(400);
     ok(await lines(D,'c1')==='第一行一｜第二行二'&&(await C(D,'c2')).title==='乙第2次'&&(await st(a)).msg==='ok',`戊：斷線時沒存成（${x.msg}），連回來再點外面就存進去，別人的也在（${await lines(D,'c1')}）`);
     /* 沒送到 */
     await type(a,'c1',1,'三');a.net.plan=['dead','lost'];a.net.before=()=>bEdit(3);await out(a);await idle(a);await sleep(500);for(let i=0;i<3&&(await st(a)).editing;i++){if((await st(a)).dlg){await press(a,'取消');await sleep(400)}await out(a);await idle(a);await sleep(400)}
     ok(await lines(D,'c1')==='第一行一三｜第二行二'&&(await C(D,'c2')).title==='乙第3次',`戊：沒送到、又掉回覆，最後都存進去、沒有重複（${await lines(D,'c1')}）`)},
   己:async()=>{const D='events',a=await open(D,'a');await put(a,[['c1','甲卡',{report:true}],['c2','乙卡',{report:true}],['c3','丙卡']]);const b=await open(D,'b');await sleep(600);
     await a.reload();await a.mine();await sleep(500);   /* 這台裝置上存了一份 */
     await type(b,'c2',1,'乙改');await out(b);await idle(b);await save(b,()=>{const e=state.events.find(x=>x.id==='c3');e.doneAt=today();evTouch(e)});
     await a.reload();await a.mine();await sleep(400);const old=await see(a,'c2');   /* 十分鐘內重新整理：先用這台裝置上的舊內容 */
     await type(a,'c1',1,'甲改');await out(a);await idle(a);
     ok(await lines(D,'c1')==='第一行甲改｜第二行'&&await lines(D,'c2')==='第一行乙改｜第二行'&&!!(await C(D,'c3')).doneAt&&(await st(a)).msg==='ok',`己：畫面上是舊的（${old}）時改別張，存得進去、別人的沒有變回舊的（${await lines(D,'c2')}）`);
     await fresh(a,'c2');ok(await see(a,'c2')==='乙卡｜第一行乙改｜第二行'&&await a.evaluate(()=>!!state.events.find(e=>e.id==='c3').doneAt),'己：存完畫面是最新的（別人完成的那張也是）')},
   庚:async()=>{const D='affairs',a=await open(D,'a');await put(a,[['c1','甲卡',{report:true}],['c2','乙卡',{report:true}],['c3','丙卡']]);const b=await open(D,'b');await sleep(600);
     const bEdit=n=>save(b,n=>{const e=state.events.find(x=>x.id==='c2');e.name='乙第'+n+'次';evTouch(e)},n);
     a.net.plan=['slow:1500'];a.net.before=()=>bEdit(1);await type(a,'c1',1,'一');await out(a);await sleep(250);
     await a.evaluate(()=>{const e=state.events.find(x=>x.id==='c3');e.name='存檔途中改的';evTouch(e);fsPersist('',{quiet:true})});   /* 還在存的時候改別張（膠囊上直接做的動作：背景排隊） */
     await until(()=>a.evaluate(()=>!kpBusy()),15000);await type(a,'c1',2,'二');await sleep(1200);const held=await a.evaluate(()=>editing&&document.activeElement&&/二/.test(document.activeElement.value||''));await out(a);await idle(a);
     ok(held&&await lines(D,'c1')==='第一行一｜第二行二'&&(await C(D,'c2')).title==='乙第1次'&&(await C(D,'c3')).title==='存檔途中改的',`庚：存檔途中改別張、接著又改同一張，全部存進去（${await lines(D,'c1')}；${(await C(D,'c2')).title}；${(await C(D,'c3')).title}）`);
     const bad=await a.evaluate(()=>storeFsBase.late.size);ok(bad===0,`庚：沒有留著沒接上的（${bad}）`)},
   辛:async()=>{const D='pr',a=await open(D,'me');await put(a,[['c1','甲卡',{report:true}],['c2','乙卡',{report:true}]]);const b=await open(D,'me',{w:412,h:915,touch:true});await sleep(600);
     await Promise.all([type(a,'c1',1,'電腦'),type(b,'c2',1,'手機')]);await Promise.all([out(a),out(b)]);await idle(a);await idle(b);
     ok(await lines(D,'c1')==='第一行電腦｜第二行'&&await lines(D,'c2')==='第一行手機｜第二行'&&!(await st(a)).dlg&&!(await st(b)).dlg,`辛：同一個人兩台裝置同時改（${await lines(D,'c1')}／${await lines(D,'c2')}）`);
     await b.evaluate(()=>storeFsLoad(true).then(r=>{storeFsUse(r);render()}));await type(b,'c1',1,'再加');await out(b);await idle(b);ok(await lines(D,'c1')==='第一行電腦再加｜第二行',`辛：手機刷新後接著改電腦那一張（${await lines(D,'c1')}）`)},
   壬:async()=>{const D='works',a=await open(D,'p0',{fast:true});await put(a,[0,1,2,3,4].map(i=>['c'+i,'卡'+i,{report:true}]));const ps=[a];for(let i=1;i<5;i++)ps.push(await open(D,'p'+i,{fast:true}));await sleep(500);
     const t=Date.now(),rs=await Promise.all(ps.map(async(p,i)=>{const r=[];for(let k=1;k<=4;k++)r.push(await save(p,([i,k])=>{const e=state.events.find(x=>x.id==='c'+i);e.blocks[0].text+=k;e.name='卡'+i+'改'+k;kpSync(e);evTouch(e)},[i,k]));return r}));
     const got=await Promise.all([0,1,2,3,4].map(i=>lines(D,'c'+i))),all=rs.flat();
     ok(all.every(x=>x==='ok')&&got.every(x=>x==='第一行1234｜第二行'),`壬：五個人各存四次，全部存進去（${all.filter(x=>x==='ok').length}／20，${((Date.now()-t)/1000).toFixed(1)} 秒；${[...new Set(got)]}）`);
     await sleep(9000);const w=await a.evaluate(async()=>{await storeFsLoad(true).then(storeFsUse);return state.weeks.filter(w=>w.auto).map(w=>JSON.stringify(w))});ok(w.length===1&&[0,1,2,3,4].every(i=>w[0].includes(`卡${i}改4`)),`壬：每週報告只有一份，五張都是最新的卡名（${w.length} 份）`)},
   子:async()=>{const D='marketing',N=x=>`${D}__${x}`,a=await open(D,'z',{fast:true});await put(a,[['z1','時間那張']]);
     /* 照 store-write.js 的順序：第一批卡片（timeIds 已經列了）、過一下第二批時間 */
     await s.admin(async d=>{const c=(await d.doc('cards/'+N('z1')).get()).data();await d.doc('cards/'+N('z1')).update({version:2,timeIds:[N('zt')],blocks:{id:[...c.blocks.id,'zb'],text:[...c.blocks.text,'開會'],check:[...c.blocks.check,false],time:[...c.blocks.time,N('zt')]},updatedAt:s.TS.now(),updatedBy:'other'});
       await d.doc(`cards/${N('z1')}/versions/2`).set({cardId:N('z1'),deptId:D,version:2,title:c.title,blocks:c.blocks,times:[],state:'open',by:'other',at:s.TS.now(),imported:false})});
     const go=save(a,()=>{const e=state.events.find(x=>x.id==='z1');e.blocks[0].text='第一行也改';kpSync(e);evTouch(e)});await sleep(500);
     const at=s.TS.fromMillis(Date.parse('2026-12-30T10:00:00+08:00'));await s.admin(d=>d.doc('events/'+N('zt')).set({deptId:D,cardId:N('z1'),blockId:'zb',label:'開會',start:at,end:at,startRaw:'2026-12-30T10:00',endRaw:'',allDay:false,place:'',toIssue:false,scope:'dept',visibility:'internal',rev:1,updatedAt:s.TS.now(),updatedBy:'other'}));
     const r=await go,c=await C(D,'z1'),t=await s.read('events/'+N('zt'));
     ok(r==='ok'&&!!t&&c.timeIds.length===1&&c.blocks.time.includes(N('zt'))&&c.blocks.text[0]==='第一行也改'&&await a.evaluate(()=>state.events.find(x=>x.id==='z1').times.length===1),`子：對方新增的時間還在、這台的字也存進去（${r}；時間 ${c.timeIds.length} 個、${t?'在':'不見了'}）`)},
   丑:async()=>{const D='pr',a=await open(D,'q'),I=()=>s.read(`issues/${D}__q1`);await put(a,[['q2','掛議題的卡']]);
     await save(a,()=>{state.issues.push({id:'q1',title:'議題原名',tags:['一','二'],cur:0,start:'',end:'',doneAt:null,markers:[],links:[],labels:[],staff:[],note:''})});const b=await open(D,'r',{fast:true});
     const FL='#cardDetail .evf.open textarea[data-e],#cardDetail .evf.open input[data-e]';
     await a.evaluate(()=>setSection('progress',{instant:true}));await sleep(500);await a.evaluate(()=>progShow('q1'));await sleep(700);await a.locator('#cardDetail [data-edit^="i:"]').first().click();await a.waitForFunction(()=>editing);await sleep(300);
     await a.locator('#cardDetail [data-iffk="note"] button').first().click();await a.waitForSelector(FL);await a.fill(FL,'甲寫的備註');
     const r=await save(b,()=>{const e=state.events.find(x=>x.id==='q2');e.issueId='q1';e.times.push({id:'qt',label:'場勘',start:'2026-12-30',end:'',place:'',toIssue:true});e.blocks.push({id:'qb',text:'場勘',check:false,timeId:'qt'});kpSync(e);evTouch(e);syncLink(e);state.issues.find(i=>i.id==='q1').title='乙改的議題名'});
     const held=await a.evaluate(F=>document.querySelector(F).value,FL);await a.evaluate(async()=>{if(fldCommitOpen())await saveFlow()});await idle(a);await sleep(500);const i=await I();
     ok(r==='ok'&&held==='甲寫的備註'&&i.note==='甲寫的備註'&&i.title==='乙改的議題名'&&i.markers.length===1&&!(await st(a)).dlg&&!(await st(a)).editing,`丑：同一個議題，備註、名稱、處理紀錄三樣都在（${r}；${i.title}、${i.note}、紀錄 ${i.markers.length}）`)},
   癸:async()=>{const D='fruit',a=await open(D,'a',{fast:true});await put(a,[['c1','要刪的'],['c2','別張'],['c3','也要刪的']]);const b=await open(D,'b',{fast:true});await sleep(500);
     const del=id=>save(a,id=>{state.events=state.events.filter(e=>e.id!==id)},id);
     await save(b,()=>{const e=state.events.find(x=>x.id==='c1');e.blocks[0].text='乙剛寫的';kpSync(e);evTouch(e)});const r=await del('c1');
     ok(r==='剛被別人改過'&&await lines(D,'c1')==='乙剛寫的｜第二行'&&await see(a,'c1')==='要刪的｜乙剛寫的｜第二行',`癸：要刪的那張別人剛改過，不刪、放回來、說一聲（${r}；${await see(a,'c1')}）`);
     await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.name='別張乙';evTouch(e)});const r2=await del('c3');ok(r2==='ok'&&!await C(D,'c3')&&(await C(D,'c2')).title==='別張乙',`癸：一邊刪、一邊改別張，照刪（${r2}）`);
     const r3=await save(b,()=>{const e=state.events.find(x=>x.id==='c3');if(e){e.name='乙改了已經刪掉的';evTouch(e)}});ok(/刪掉/.test(r3)&&!await C(D,'c3'),`癸：改到已經被刪掉的，說是被刪掉了，不會默默不見（${r3}）`);
     const r4=await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.blocks[0].text='乙又改';kpSync(e);evTouch(e)});ok(await lines(D,'c2')==='乙又改｜第二行',`癸：那張還卡著時，別張照樣存進去（${r4}）`)},
  };
  /* 全部存完之後：每一台的畫面跟它讀到的一模一樣，沒有多出「還沒存」的、也沒有少東西 */
  const clean=async(k,D)=>{for(const p of pages.filter(p=>p.D===D)){await idle(p);const v=await p.evaluate(()=>{if(editing||storeFsBase.late.size)return '';const b=storeFsBase.state,j=v=>JSON.stringify(sortKeys(v));return [...new Set([...Object.keys(state),...Object.keys(b)])].filter(k=>!/^saved/.test(k)&&j(state[k])!==j(b[k])).map(k=>{const x=[].concat(state[k]||[]),y=[].concat(b[k]||[]),i=x.findIndex((v,i)=>j(v)!==j(y[i]));return `${k}（${x.length}／${y.length}）：${j(x[i])} ≠ ${j(y[i])}`}).join('；')});if(v)ok(false,`${k}：畫面跟讀到的不一樣（${v}）`)}};
  const t0=Date.now();
  await Promise.all(Object.entries(G).filter(([k])=>ONLY.includes(k)).map(async([k,f])=>{try{await f();await clean(k,/D='(\w+)'/.exec(f)[1])}catch(e){ok(false,`${k}：${e.message.split('\n').slice(0,3).join(' ')}`)}}));
  const errs=pages.flatMap(p=>p.errs.map(e=>`${p.D} ${e}`));ok(!errs.length,`沒有程式錯誤${errs.length?'：'+[...new Set(errs)].slice(0,4):''}`);
  console.log('秒',(Date.now()-t0)/1000);
  await s.close();done();process.exit();
})();
