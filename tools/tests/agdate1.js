/* agdate1：會議資料改日期、按「刷新」、存檔碰在一起時，人打的字不能不見（2026-12-27）。
   甲 訊號弱時改到同事寫好的那一天、馬上按「儲存」：先問，兩邊的字都在   乙 自動存還在路上就改日期：照樣換過去、原本那天存好
   丙 選好日期直接點「儲存」（電腦、手機）：存到新的日期   丁 斷線時連改兩次日期、連上後按「取消」：中間那一天同事寫的還在
   戊 視窗開著時同事又存了：按「確定」是最新的   己 帶過去後關掉那一頁、同事存了那一天、離開：先問
   庚 按「刷新」後馬上換到別天：點名統計不會寫到別天   辛 「換成最新週報？」開著時同事存了別的部門：按「確定」照樣換；同事改的就是那個部門：不換
   壬 以前的會議沒存到某個部門，同事補寫：這台的空白不會蓋掉   癸 只剩一段字、把它清空：存得進去   子 自動存還在路上按「刷新」、同事同時打字：同事的字還在
   丑 帶過去以後還在打字、同事存了那一天：問的時候按到空白鍵、Enter 不會把字丟掉   寅 第一次存還沒回來又打的：存得進去
   卯 存檔還在路上就問：按哪一顆都不會蓋掉同事寫的   辰 選好日期直接點「儲存」、那一天已經有了：按「取消」就不存；直接點左欄有反應
   巳 同事剛改的會議名稱、存的途中自己改的名稱：都在   午 監聽比存檔慢：剛存好的字不會退回去（一個人、兩個人）；裝置上剩的舊內容不拿來用
   未 自動存卡很久、按了「先關掉」：其他按鈕還能用，存好後照樣換日期   申 雲端的檔案記回別場的時候自動存剛好到：存得進去
   酉 監聽真的比存檔慢很多、同事在這台存之前連存兩次：剛存好的字不會退回去、接著打的也在；問伺服器拿到的是最新的，不是監聽手上的
   AGDATE1=甲丙 只跑那幾組。cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/agdate1.js" */
const fs=require('fs'),path=require('path'),E=require('./emu.js'),slowListen=require('./lagproxy.js'),{sleep,until}=E,{ok,done}=E.score(),ONLY=process.env.AGDATE1||'甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉';
const day=n=>new Date(Date.now()+8*36e5+n*864e5).toISOString().slice(0,10),T=day(0);
(async()=>{const s=await E.start(),TS=s.TS;let n=20,k=0;
  const put=(d,o,more={})=>s.admin(x=>x.doc('meetingMinutes/'+d).set({date:d,deptId:'secretariat',agenda:{id:'co'+d,date:d,title:'行政會議',by:'同事',at:T+' 00:01',items:Object.entries(o).map(([dept,v])=>({dept,deptName:dept,...(typeof v==='string'?{text:v}:v)})),...more}}));
  const upd=(d,dept,text)=>s.admin(x=>x.runTransaction(async t=>{const q=x.doc('meetingMinutes/'+d),v=(await t.get(q)).data().agenda;v.items.find(i=>i.dept===dept).text=text;t.update(q,{agenda:v})}));   /* 只改一段，其他照資料庫現在的 */
  const ag=async d=>{const v=await s.read('meetingMinutes/'+d);return v&&v.agenda||null},of=async(d,dept)=>{const a=await ag(d),i=a&&a.items.find(x=>x.dept===dept);return i?i.text||'':a?'（沒有這一段）':'（那天沒有）'};
  const week=(dept,text)=>s.admin(x=>x.doc('weeks/'+dept+'__ad').set({deptId:dept,date:T,text,auto:false,createdAt:TS.now(),updatedAt:TS.now(),updatedBy:'su'}));
  const open=async(o={})=>{const p=await s.open({dept:'secretariat',role:'editor',sub:'ad'+(++k),fast:true,...o});if(o.lag)p.lag=await slowListen(p,s);await sleep(1500);await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForFunction(()=>MT.depts.size&&!MT.loading);await sleep(300);await p.evaluate(()=>openAgenda('agenda'));await p.waitForFunction(()=>!$('#agOv').hidden&&AG.wDate&&AG.off);await sleep(300);return p};
  const go=async(p,d)=>{await p.evaluate(d=>{agTake(d);AG.sel='';renderAgenda()},d);await sleep(700)};
  const type=async(p,dept,t)=>{await p.evaluate(d=>{document.activeElement.blur();agSelect(d,false)},dept);await p.click('#agTx');await p.fill('#agTx',t)};
  const pick=async(p,d,key='Enter')=>{await p.click('#agDoc [data-ed="date"]');await p.fill('#agDoc [data-ed="date"] input',d);if(key)await p.keyboard.press(key)},at=(p,d,ms=15000)=>until(()=>p.evaluate(d=>AG.doc.date===d&&!Busy.n&&!AG.moving,d),ms);
  const scr=(p,dept)=>p.evaluate(d=>agItemOf(d).text||'',dept),on=p=>p.evaluate(()=>AG.doc.date),dlg=p=>p.evaluate(()=>$('#dlg').open?$('#dlg').innerText.replace(/\s+/g,' '):''),act=async(p,a)=>{await p.click(`#dlg [data-act="${a}"]`);await sleep(600)};
  const LS='**/Listen/channel**',weak=p=>p.ctx.route(LS,r=>r.abort('connectionreset')),slow=(p,re,ms)=>p.ctx.route(re,async r=>{const x=await r.fetch().catch(()=>null);await sleep(ms);if(x)await r.fulfill({response:x}).catch(()=>{})});
  const add=async(p,dept,t)=>{await p.evaluate(d=>{if(AG.sel!==d){document.activeElement.blur();agSelect(d,false)}const x=$('#agTx');x.focus();x.setSelectionRange(x.value.length,x.value.length)},dept);await p.keyboard.type(t,{delay:20})};   /* 接在後面打，像人打字 */
  const back=p=>p.evaluate(()=>{window.__m=[];const g=()=>(agItemOf('rights')||{}).text||'';let v=g();__m.push(v);setInterval(()=>{const x=g();if(x!==v){v=x;__m.push(x)}},15)}),worse=p=>p.evaluate(()=>__m.find((x,i)=>i&&x.length<__m[i-1].length)||'');   /* 記下畫面上那一段每次變成什麼；有沒有變短過 */
  const G={
    甲:async()=>{for(const yes of [false,true]){const A=day(n++),N=day(n++),p=await open();await go(p,A);await type(p,'rights','我打的重點');await put(N,{rights:'同事寫的權益',finance:'同事寫的財務'});
      await weak(p);await p.ctx.setOffline(true);await pick(p,N);await at(p,N);await p.ctx.setOffline(false);await p.click('#agGo');
      ok(await until(()=>dlg(p),20000)&&/已經有會議資料了/.test(await dlg(p))&&!(await p.toasts()).includes('已儲存'),'甲 監聽還沒連上就按「儲存」：先問，不說已儲存 '+(await dlg(p)).slice(0,30));
      ok(await scr(p,'rights')==='我打的重點'&&await of(N,'rights')==='同事寫的權益','甲 問的時候兩邊的字都還在');
      await act(p,yes?'ok':'cancel');await p.ctx.unroute(LS);await sleep(800);
      if(yes)ok(await on(p)===N&&await scr(p,'rights')==='同事寫的權益'&&await scr(p,'finance')==='同事寫的財務','甲 按「確定」：換成同事那一份');
      else{ok(await on(p)===A&&await scr(p,'rights')==='我打的重點','甲 按「取消」：回到原本的日期、字留著 '+await on(p));await p.click('#agGo');ok(await until(async()=>await of(A,'rights')==='我打的重點'),'甲 再按「儲存」：存在原本那一天')}
      ok(await of(N,'rights')==='同事寫的權益'&&await of(N,'finance')==='同事寫的財務','甲 同事那一天沒有被動到');await p.ctx.close()}},
    乙:async()=>{const A=day(n++),N=day(n++),p=await open();await put(A,{rights:'這週的權益'},{place:'甲地'});await sleep(500);await go(p,A);
      await p.ctx.route('**/documents:commit**',async r=>{const x=await r.fetch().catch(()=>null);await sleep(1200);if(x)await r.fulfill({response:x}).catch(()=>{})});
      await type(p,'finance','補一句');await p.waitForFunction(()=>AG.busy);await pick(p,N);ok(await at(p,N),'乙 自動存還沒回來就改日期：照樣換過去 '+await on(p));await p.ctx.unroute('**/documents:commit**');
      await type(p,'rights','下週的權益');await sleep(1500);ok(await of(A,'rights')==='這週的權益'&&await of(A,'finance')==='補一句','乙 原本那天存好、沒有被接著打的字蓋掉');ok(await scr(p,'finance')==='補一句','乙 整份帶過去');await p.ctx.close()},
    丙:async()=>{for(const ph of [false,true]){const nm='丙 '+(ph?'手機':'電腦'),A=day(n++),N=day(n++),p=await open(ph?{w:412,h:915,touch:true}:{});await go(p,A);
      await p.evaluate(()=>{agItemOf('rights').text='丙的草稿';delete agItemOf('rights').auto;agChanged();renderAgenda()});await pick(p,N,'');if(ph)await p.locator('#agGo').tap();else{const b=await p.locator('#agGo').boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await sleep(120);await p.mouse.up()}
      ok(await until(async()=>await of(N,'rights')==='丙的草稿')&&!(await ag(A))&&(await p.toasts()).includes('已儲存'),nm+'：選好日期直接點「儲存」，存到新的日期 '+await of(N,'rights'));await p.ctx.close()}},
    丁:async()=>{for(const typed of [true,false]){const A=day(n++),B=day(n++),C=day(n++),p=await open();if(!typed)await put(A,{rights:'甲日的權益'});await sleep(400);await go(p,A);if(typed)await type(p,'rights','甲日打的草稿');
      await put(B,{rights:'同事的乙日'},{place:'乙地'});await put(C,{rights:'同事的丙日'},{place:'丙地'});
      await p.ctx.setOffline(true);await pick(p,B);await at(p,B);if(!typed)await type(p,'finance','路上打的');await pick(p,C);await at(p,C);await p.ctx.setOffline(false);
      ok(await until(()=>dlg(p),20000),'丁 連上後問 '+(await dlg(p)).slice(0,30));await act(p,'cancel');for(let i=0;i<2&&await until(()=>dlg(p),5000);i++)await act(p,'cancel');await sleep(2500);
      ok(await of(B,'rights')==='同事的乙日'&&await of(C,'rights')==='同事的丙日','丁 按「取消」：兩天同事寫的都還在 '+[await of(B,'rights'),await of(C,'rights')]);
      ok(typed?await on(p)===A&&await scr(p,'rights')==='甲日打的草稿':await on(p)===B&&await scr(p,'finance')==='路上打的'&&await scr(p,'rights')==='同事的乙日','丁 自己打的還在 '+await on(p));await p.ctx.close()}},
    戊:async()=>{const A=day(n++),N=day(n++),p=await open();await go(p,A);await type(p,'finance','戊的草稿');await pick(p,N);await at(p,N);await sleep(400);await put(N,{rights:'打到一半'});await until(()=>dlg(p));await put(N,{rights:'打到一半的又補了三段'});await sleep(1500);await act(p,'ok');await sleep(500);
      ok(await scr(p,'rights')==='打到一半的又補了三段','戊 按「確定」看到同事最後存的那一版 '+await scr(p,'rights'));await p.ctx.close()},
    己:async()=>{const A=day(n++),N=day(n++),p=await open();await go(p,A);await type(p,'rights','己的草稿');await pick(p,N);await at(p,N);await sleep(400);await p.click('#agClose');await sleep(800);await put(N,{rights:'同事寫的'});await sleep(400);await p.evaluate(()=>acctFresh());await sleep(1200);
      await p.evaluate(()=>{window.__r=null;Promise.resolve(leaveWait()).then(v=>{window.__r=v})});await until(()=>dlg(p));ok(await dlg(p)&&await p.evaluate(()=>__r)===null,'己 離開前先問 '+(await dlg(p)).slice(0,30));for(let i=0;i<3&&await until(()=>dlg(p),2500);i++)await act(p,'cancel');
      ok(await scr(p,'rights')==='己的草稿'&&await of(N,'rights')==='同事寫的'&&await p.evaluate(()=>__r)===false,'己 按「取消」：留在這一頁、字還在，同事的也在');await p.ctx.close()},
    庚:async()=>{const N=day(n++);await s.admin(async x=>{for(const i of ['a1','a2'])await x.doc('attendanceMembers/'+i).set({name:'同學'+i,dept:'權益部',role:'部員',active:true,updatedAt:TS.now(),updatedBy:'su'});
        await x.doc('attendanceSessions/ad1').set({title:'點名',date:T,at:TS.now(),createdAt:TS.now(),createdBy:'su',updatedAt:TS.now(),updatedBy:'su'});await x.doc('attendanceRecords/ad1_a1').set({sessionId:'ad1',memberId:'a1',status:'present',at:TS.now(),updatedAt:TS.now(),updatedBy:'su'})});
      await put(T,{rights:'今天的權益'});await put(N,{rights:'下週的權益'},{attend:'下週列席：校長（手打）'});const p=await open();await go(p,T);
      await p.evaluate(()=>{const o=atSummary;atSummary=async d=>{const r=await o(d);await new Promise(r=>setTimeout(r,1500));return r}});
      await p.click('#agPull');await until(async()=>{if(await dlg(p))await act(p,'cancel');return p.evaluate(()=>!Busy.n&&!$('#dlg').open)});await sleep(200);await p.click('#agLeft .ag-mb');await p.click(`#agLeft [data-md-pick="${N}"]`);await sleep(4000);
      ok(await on(p)===N&&(await ag(N)).attend==='下週列席：校長（手打）'&&await p.evaluate(()=>AG.doc.attend)==='下週列席：校長（手打）','庚 換到別天，手打的出席人員沒有被換成今天的點名 '+(await ag(N)).attend);
      await go(p,T);await p.evaluate(()=>{delete AG.doc.attend});await p.click('#agPull');await until(async()=>{if(await dlg(p))await act(p,'cancel');return !!(await ag(T)).attend});ok(/出席 1/.test((await ag(T)).attend),'庚 停在那一天：點名統計照樣帶進來 '+(await ag(T)).attend);await p.ctx.close()},
    辛:async()=>{await week('rights','權益部最新週報');await put(T,{rights:'手打的權益',finance:'財務'});const p=await open();await go(p,T);await p.click('#agPull');await until(()=>dlg(p));await put(T,{rights:'手打的權益',finance:'同事補一句',pr:'同事剛寫的公關'});await until(async()=>await scr(p,'finance')==='同事補一句');await act(p,'ok');
      ok(await until(async()=>/權益部最新週報/.test(await of(T,'rights')))&&/權益部最新週報/.test(await scr(p,'rights')),'辛 按「確定」：真的換成最新週報 '+(await of(T,'rights')).slice(0,16));ok(await of(T,'finance')==='同事補一句'&&await of(T,'pr')==='同事剛寫的公關','辛 同事剛存的沒有被換掉');
      await put(T,{rights:'手打的權益',finance:'財務'});await until(async()=>await scr(p,'rights')==='手打的權益');await p.click('#agPull');await until(()=>dlg(p));await put(T,{rights:'同事剛改的權益',finance:'財務'});await until(async()=>await scr(p,'rights')==='同事剛改的權益');await act(p,'ok');await sleep(2500);
      ok(await of(T,'rights')==='同事剛改的權益'&&await scr(p,'rights')==='同事剛改的權益','辛 問的時候同事改的就是那個部門：按「確定」不會蓋掉 '+await of(T,'rights'));await p.ctx.close()},
    壬:async()=>{const P=day(-3);await put(P,{finance:'財務',pr:'公關'});const p=await open();const x=await p.evaluate(()=>['rights','marketing','events','affairs','works'].find(d=>agEvs(d).length));await go(p,P);const co={finance:'財務',pr:'公關'};co[x]='同事補寫的';
      await weak(p);await sleep(300);await put(P,co);await type(p,'finance','這台改財務');await sleep(3000);ok(!!x&&await of(P,x)==='同事補寫的'&&await of(P,'finance')==='這台改財務','壬 這台那一段是空的：不會蓋掉同事補寫的 '+x+' '+await of(P,x));await p.ctx.unroute(LS);await p.ctx.close()},
    癸:async()=>{const P=day(-5);await put(P,{rights:'打錯的一段'});const p=await open();await p.evaluate('agEvs=()=>[]');await go(p,P);await type(p,'rights','');ok(await until(async()=>await of(P,'rights')===''),'癸 清空最後一段：存得進去 '+await of(P,'rights'));await sleep(500);ok(!await p.evaluate(()=>AG.mod),'癸 不會一直寫「還沒存成」');await p.ctx.close()},
    子:async()=>{await week('rights','第一版週報');await put(T,{rights:{text:'第一版週報',weekDate:T,auto:true},finance:'財務'});const a=await open({lag:true}),b=await open();await go(a,T);await go(b,T);a.lag.ms=2500;await week('rights','第二版週報');
      await a.ctx.route(/:(batchGet|commit)/,async r=>{await sleep(900);await r.continue().catch(()=>{})});await type(b,'rights','同事手打的權益');await type(a,'finance','A 改財務');await a.waitForFunction(()=>AG.busy);await a.click('#agPull');
      await until(async()=>await of(T,'rights')==='同事手打的權益');await sleep(9000);if(await dlg(a))await act(a,'cancel');await sleep(1500);
      ok(await of(T,'rights')==='同事手打的權益'&&await of(T,'finance')==='A 改財務','子 同事手打的沒有被自動文字換掉 '+await of(T,'rights'));await a.ctx.close();await b.ctx.close()},
    丑:async()=>{for(const key of ['Space','Enter']){const A=day(n++),N=day(n++),p=await open();await go(p,A);await type(p,'rights','寫了很久的草稿');await pick(p,N);await at(p,N);await sleep(400);await add(p,'rights','，還在打');await put(N,{rights:'同事寫的'});
      for(let i=0;i<8;i++){await add(p,'rights','字');await sleep(250)}ok(!await dlg(p),'丑 正在打字的時候先不問');await until(()=>dlg(p),8000);await p.keyboard.press(key);await sleep(700);
      ok(await scr(p,'rights')==='寫了很久的草稿，還在打字字字字字字字字'&&await of(N,'rights')==='同事寫的',`丑 問的時候按到 ${key}：字還在 ${await scr(p,'rights')}`);await p.ctx.close()}},
    寅:async()=>{const A=day(n++),p=await open();await go(p,A);await type(p,'rights','第一段');await slow(p,/:commit/,2500);await p.click('#agGo');await p.waitForFunction(()=>AG.busy);
      await p.evaluate(()=>{const i=agItemOf('finance');i.text='等的時候又打的一大段';delete i.auto;agChanged()});ok(await until(async()=>await of(A,'finance')==='等的時候又打的一大段',9000),'寅 第一次存還沒回來又打的：自動存進去 '+await of(A,'finance'));
      await p.waitForFunction(()=>!AG.busy&&!AG.mod);await p.evaluate(()=>{agItemOf('rights').extra=[{id:'x1',title:'臨時',note:'一'}];agChanged()});await p.waitForFunction(()=>AG.busy);await sleep(700);await p.evaluate(()=>{agItemOf('rights').extra[0].note='一二';agChanged()});const ex=async()=>((await ag(A)).items.find(i=>i.dept==='rights').extra||[{}])[0].note;ok(await until(async()=>await ex()==='一二',12000),'寅 存的途中改臨時項目：存得進去 '+await ex());await p.ctx.close()},
    卯:async()=>{for(const yes of [false,true]){const A=day(n++),N=day(n++),p=await open();await go(p,A);await type(p,'rights','我的草稿');await pick(p,N);await at(p,N);await sleep(400);await type(p,'finance','換日期後打的');
      await p.ctx.route(/:batchGet/,async r=>{await sleep(2500);await r.continue().catch(()=>{})});await p.click('#agGo');await p.waitForFunction(()=>AG.busy);await put(N,{rights:'同事寫的權益',finance:'同事寫的財務'});await until(()=>dlg(p),12000);await act(p,yes?'ok':'cancel');await sleep(4500);
      ok(await of(N,'finance')==='同事寫的財務'&&await of(N,'rights')==='同事寫的權益'&&!(await p.toasts()).includes('已儲存'),`卯 按「${yes?'確定':'取消'}」：同事那一天沒有被蓋掉 `+await of(N,'finance'));
      ok(yes?await on(p)===N&&await scr(p,'finance')==='同事寫的財務':await on(p)===A&&await scr(p,'finance')==='換日期後打的','卯 畫面跟按的一樣');await p.ctx.close()}},
    辰:async()=>{const A=day(n++),N=day(n++),B=day(n++),p=await open();await put(N,{rights:'同事寫的'});await go(p,A);await type(p,'rights','我的草稿');await pick(p,N,'');const b=await p.locator('#agGo').boundingBox();await p.mouse.click(b.x+b.width/2,b.y+b.height/2);await until(()=>dlg(p));await act(p,'cancel');await sleep(1500);
      ok(!await ag(A)&&await scr(p,'rights')==='我的草稿'&&await of(N,'rights')==='同事寫的','辰 按「取消」：沒有存、字還在');
      await pick(p,B,'');await p.click('#agLeft [data-ag-trk]');await at(p,B);await sleep(300);ok(await p.evaluate(()=>AG.sel===AG_TRK),'辰 選好日期直接點「專案追蹤」：點一次就到');await p.ctx.close()},
    巳:async()=>{const A=day(n++);await put(A,{rights:'甲',finance:'乙'});const p=await open();await go(p,A);await slow(p,/:commit/,900);
      await add(p,'rights','改');await p.waitForFunction(()=>AG.busy);await p.evaluate(()=>{AG.doc.title='我改的名稱';agChanged()});await p.waitForFunction(()=>!AG.busy&&!AG.mod,null,{timeout:9000});ok((await ag(A)).title==='我改的名稱'&&await p.evaluate(()=>AG.doc.title)==='我改的名稱','巳 自動存的途中改會議名稱：存得進去 '+(await ag(A)).title);
      await add(p,'rights','再改');await sleep(300);const cur=await ag(A);await s.admin(x=>x.doc('meetingMinutes/'+A).update({agenda:{...cur,title:'同事改的名稱'}}));await p.waitForFunction(()=>!AG.busy&&!AG.mod,null,{timeout:9000});await sleep(1200);await add(p,'finance','補');await p.waitForFunction(()=>!AG.busy&&!AG.mod,null,{timeout:9000});await sleep(500);
      ok((await ag(A)).title==='同事改的名稱'&&await of(A,'rights')==='甲改再改','巳 同事剛改的名稱沒有被改回去 '+(await ag(A)).title);await p.ctx.close()},
    午:async()=>{
      {const A=day(-4);await put(A,{rights:'開頭'});const p=await open({lag:true});await go(p,A);p.lag.ms=1500;await back(p);for(const t of ['一一','二二','三三']){await add(p,'rights',t);await sleep(1300)}await until(async()=>await of(A,'rights')==='開頭一一二二三三',9000);ok(!await worse(p)&&await of(A,'rights')==='開頭一一二二三三','午 一個人連著打：畫面沒有退回舊的、都存進去 '+await of(A,'rights')+' '+await worse(p));await p.ctx.close()}
      {const A=day(-6);await put(A,{rights:'開頭',finance:'財務'});const p=await open({lag:true});await go(p,A);p.lag.ms=1500;await back(p);await put(A,{rights:'開頭',finance:'同事改的財務'});await add(p,'rights','一一');await sleep(1700);await add(p,'rights','三三');await until(async()=>await of(A,'rights')==='開頭一一三三',9000);await sleep(2000);
        ok(!await worse(p)&&await of(A,'rights')==='開頭一一三三'&&await of(A,'finance')==='同事改的財務'&&await scr(p,'finance')==='同事改的財務','午 同事剛存過：自己的沒有退回去、同事的也在 '+[await of(A,'rights'),await of(A,'finance'),await worse(p)]);await p.ctx.close()}
      {const src=fs.readFileSync(path.join(__dirname,'../../core/js/fb-app.js'),'utf8'),on=src.replace('if (!e) { try','if (true) { try');if(on===src)throw new Error('fb-app.js 開離線保存的那一行改過，這裡也要改');   /* 模擬器平常不開離線保存，正式站有開 */
        const A=day(-8);await put(A,{rights:'舊的'});const p=await s.open({dept:'secretariat',role:'editor',sub:'ad'+(++k),fast:true});await p.ctx.route('**/core/js/fb-app.js*',r=>r.fulfill({contentType:'text/javascript',body:on}));await p.reload();await p.mine();await sleep(2500);
        const got=()=>p.evaluate(async d=>{const W=await storeWriteGet(),v=[],off=W.watchAgenda(CFG.firebase,d,r=>v.push(r.agenda?r.agenda.items[0].text:''));await new Promise(r=>setTimeout(r,2500));off();return v},A);await got();await put(A,{rights:'新的'});const v=await got();ok(v.length>0&&v.every(x=>x==='新的'),'午 換回來聽同一天：不會先拿到裝置上剩的舊內容 '+v);await p.ctx.close()}},
    未:async()=>{const A=day(-10),N=day(n++);await put(A,{rights:'甲',finance:'乙'});const p=await open();await go(p,A);await slow(p,/:commit/,17000);await add(p,'rights','改');await p.waitForFunction(()=>AG.busy);await pick(p,N);await p.waitForSelector('#busy.long .busy-x',{timeout:25000});await p.click('#busy .busy-x');await sleep(500);
      await p.click('#agLeft [data-md-sel="finance"]');await sleep(300);ok(await p.evaluate(()=>AG.sel)==='finance','未 按了「先關掉」：部門還點得動');await p.click('#agLeft [data-ag-trk]');await sleep(300);ok(await p.evaluate(()=>AG.sel===AG_TRK),'未 專案追蹤也點得動');
      await p.ctx.unroute(/:commit/);ok(await at(p,N,40000)&&await until(async()=>await of(A,'rights')==='甲改'),'未 存好以後：原本那天有存、日期照樣換過去 '+[await on(p),N,await of(A,'rights')]);await p.ctx.close()},
    申:async()=>{const A=day(-12),B=day(-14);await put(A,{rights:'甲'});await put(B,{rights:'乙'});const p=await open();await go(p,B);await slow(p,/:commit/,900);await add(p,'rights','，補一句');await sleep(500);await p.evaluate(d=>{agCloudKeep(d,{id:'f1',folder:'x',folderName:'資料夾',at:nowStr(),sig:'s'})},A);
      ok(await until(async()=>await of(B,'rights')==='乙，補一句',9000)&&await until(()=>p.evaluate(()=>!AG.mod&&!AG.busy)),'申 自動存進去、不會一直寫「儲存中」 '+await of(B,'rights'));ok((await ag(A)).drive&&(await ag(A)).drive.id==='f1'&&await of(A,'rights')==='甲','申 雲端的檔案記在原本那一場');await p.ctx.close()},
    酉:async()=>{const p=await open({lag:true});
      {const A=day(-16);await put(A,{rights:'第一版'});await go(p,A);await sleep(800);p.lag.ms=3000;await put(A,{rights:'第二版'});ok(await p.evaluate(async d=>(await (await storeWriteGet()).readAgenda(CFG.firebase,d)).items[0].text,A)==='第二版','酉 監聽還停在前一版時問伺服器：拿到的是最新的');p.lag.ms=0;await sleep(3500)}
      for(const more of [false,true]){const A=day(more?-20:-18),want=more?'開頭甲甲乙乙':'開頭甲甲';await put(A,{rights:'開頭',finance:'同事'});await go(p,A);await sleep(1500);await back(p);p.lag.ms=2600;
        await upd(A,'finance','同事一');await sleep(250);await add(p,'rights','甲甲');await sleep(450);await upd(A,'finance','同事一二');await until(async()=>await of(A,'rights')==='開頭甲甲',8000);
        if(more){await until(()=>worse(p),4000);await add(p,'rights','乙乙')}await until(async()=>await of(A,'rights')===want&&!await p.evaluate(()=>AG.mod||AG.busy),9000);await sleep(3500);p.lag.ms=0;await sleep(3200);
        ok(!await worse(p)&&await of(A,'rights')===want&&await of(A,'finance')==='同事一二'&&await scr(p,'finance')==='同事一二','酉 同事連存兩次、這台再存'+(more?'、接著打':'')+'：字都在、沒有退回去 '+[await of(A,'rights'),await of(A,'finance'),await worse(p)])}
      await p.ctx.close()},
  };
  for(const g of Object.keys(G))if(ONLY.includes(g)){try{await G[g]()}catch(e){ok(false,g+' 例外 '+e.message.split('\n')[0])}}
  await s.close();done()})().catch(e=>{console.error('失敗 例外',e);process.exit(1)});
