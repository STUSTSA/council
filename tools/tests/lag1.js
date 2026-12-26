/* lag1：訊號弱（連不上資料庫，但 SDK 不報錯、給這台裝置上剩的）與斷線時才第一次進某一頁（2026-12-27）。Firestore＋Auth 模擬器（emu.js），跟正式網站一樣開著 Firestore 自己的離線保存。
   甲 會議資料，裝置上有昨天的：說沒有連上、不拿舊的換掉存過的字、連上後自己換成新的、舊的不留給部門頁   乙 會議資料，裝置上沒有：不寫成有幾個部門交了，連上後換回這一頁就讀到
   丙 點名：斷線時進去說讀取失敗，連上後換回這一頁自己再讀   丁 每週報告「七天前勾著哪些」：沒連上不算、不記
   戊 部門頁：什麼都沒讀到、拿到裝置上剩的，都說沒有連上，連上後自己讀回來；正在編輯時不換掉畫面
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/lag1.js"（單跑幾組：LAG1=甲乙） */
const E=require('./emu.js');const {ok,done}=E.score(),{sleep,until}=E,ONLY=process.env.LAG1||'甲乙丙丁戊';const fs=require('fs'),path=require('path');
const FBA=fs.readFileSync(path.join(__dirname,'../../core/js/fb-app.js'),'utf8').replace('if (!e) { try','if (true) { try');if(!FBA.includes('if (true) { try'))throw new Error('fb-app.js 開離線保存的那一行改過，這裡也要改');
(async()=>{
  const s=await E.start(),TS=s.TS,today=new Date(Date.now()+8*36e5).toISOString().slice(0,10);
  const open=async o=>{const p=await s.open(o);await p.ctx.route('**/core/js/fb-app.js*',r=>r.fulfill({contentType:'text/javascript',body:FBA}));
    p.cut=()=>p.ctx.route(/Listen\/channel/,r=>r.abort('connectionreset'));p.mend=()=>p.ctx.unroute(/Listen\/channel/);
    p.go=async(q='')=>{await p.goto(`${s.BASE}/index.html?d=${o.dept}${q}`);await p.mine();await sleep(2600)};
    /* 隔天再打開：Firestore 自己存的還在，讀過的結果（fs-cache.js）已經過期 */
    p.later=()=>p.evaluate(()=>new Promise(r=>{const o=indexedDB.open('board-fs-cache',1);o.onsuccess=()=>{const t=o.result.transaction('c','readwrite');t.objectStore('c').clear();t.oncomplete=()=>r()}}));
    p.tab=k=>p.evaluate(k=>setSection(k),k);p.peek=()=>p.evaluate(()=>document.querySelector('#agEntry .ag-pk-s').textContent.trim());p.read=()=>until(()=>p.evaluate(()=>MT.depts.size&&!MT.loading),60000);
    p.cards=id=>p.evaluate(id=>{const m=MT.depts.get(id);return m&&m.data?m.data.events.filter(e=>!e.doneAt).length:-1},id);
    return p};
  const more=async(tag,n)=>{const now=TS.now();await s.admin(async d=>{const b=(await d.collection('cards').where('deptId','==','rights').where('state','==','open').limit(1).get()).docs[0].data();for(let i=0;i<n;i++)await d.doc(`cards/rights__${tag}${i}`).set({...b,title:tag+i,updatedAt:now})})};
  const real=async()=>{let n=0;await s.admin(async d=>{n=(await d.collection('cards').where('deptId','==','rights').where('state','==','open').get()).size});return n};
  const fresh=t=>/^\d+／\d+ 個部門交了報告$/.test(t);
  const J={
  甲:async()=>{
    const p=await open({dept:'secretariat',role:'editor',sub:'lag-a'}),week=(text,k='rights')=>s.admin(d=>d.doc(`weeks/${k}__lagw`).set({deptId:k,date:today,text,updatedAt:TS.now(),updatedBy:'su'}));
    await week('昨天的報告');await week('財務昨天的','finance');await p.go();await p.tab('agenda');await p.read();ok(fresh(await p.peek()),'連得上：'+await p.peek());
    /* 之後：權益部多三張、報告換了，秘書處在別台存過今天的會議資料（裡面是新的報告） */
    await more('lagA',3);await week('今天的新報告');await week('財務今天的新報告','finance');const n=await real();
    await s.admin(d=>d.doc('meetingMinutes/'+today).set({date:today,deptId:'secretariat',agenda:{id:'lag',date:today,title:'行政會議',by:'別台',at:today+' 09:00',items:[{dept:'rights',deptName:'權益部',weekDate:today,text:'今天的新報告',auto:true,decision:'',notes:{},extra:[]}]}}));
    await p.later();await p.go();await p.cut();await sleep(300);await p.tab('agenda');await sleep(400);ok(/讀取/.test(await p.peek()),'訊號弱時剛進去：'+await p.peek());
    await p.read();const old=await p.cards('rights');ok(old===n-3&&await p.peek()==='沒有連上網路，還讀不到最新的報告',`拿到的是裝置上剩的（權益部 ${old} 張，實際 ${n}）：入口說「${await p.peek()}」`);
    await p.evaluate(()=>openAgenda('agenda'));await sleep(900);const st=await p.evaluate(()=>({st:document.querySelector('#agSt').textContent,rights:AG.doc.items.find(i=>i.dept==='rights').text,dev:agWeekOf('rights',AG.doc.date).text,miss:agMiss().length,msg:agMissMsg(agMiss().slice(0,1),'存的話 PDF 會')}));
    ok(/沒有連上網路，各部門的報告可能不是最新的/.test(st.st),'打開文件：狀態列也說');ok(st.dev==='昨天的報告'&&st.rights==='今天的新報告',`存過的「${st.rights}」沒有被裝置上的「${st.dev}」換掉`);ok(st.miss>5&&/最新的資料，現在存的話 PDF 會是舊的內容。$/.test(st.msg),'存 PDF 之前會問：'+st.msg);
    ok(!await p.evaluate(()=>new Promise(r=>{const o=indexedDB.open('board-fs-cache',1);o.onsuccess=()=>{const q=o.result.transaction('c').objectStore('c').getAllKeys();q.onsuccess=()=>r(q.result.filter(k=>/\|dept\|rights/.test(k)).length)}})),'裝置上剩的沒有當成剛讀到的存起來');
    await p.evaluate(()=>agSelect('finance',false));await p.click('#agTx');await p.keyboard.press('Control+End');const box=()=>p.evaluate(()=>[$('#agTx').value,AG.doc.items.find(i=>i.dept==='finance').text,document.activeElement===$('#agTx')].join('｜')),b0=await box();   /* 游標停在還是舊的框裡，還沒打字 */
    await p.mend();ok(await until(async()=>await p.cards('rights')===n&&await p.evaluate(()=>!MT.loading&&!MT.lag),70000),`連上後不用按、不用換頁，自己換成新的（${await p.cards('rights')} 張）`);
    ok(fresh(await p.peek())&&!/沒有連上/.test(await p.evaluate(()=>document.querySelector('#agSt').textContent)),'……提示也收掉：'+await p.peek());
    ok(b0==='財務昨天的｜財務昨天的｜true'&&await box()==='財務今天的新報告｜財務今天的新報告｜true',`游標停著的那一框也換成新的（${b0} → ${await box()}）`);await p.keyboard.type('，補充');ok(await until(async()=>await box()==='財務今天的新報告，補充｜財務今天的新報告，補充｜true',3000),'接著打字：接在新的後面');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.evaluate(()=>{AG.mod=false;AG.draft=null});await p.goto(s.BASE+'/index.html?d=rights');await p.ready();await sleep(1500);ok(await p.evaluate(()=>state.events.filter(e=>!e.doneAt).length)===n,'接著開權益部：也是新的');await p.ctx.close()},
  乙:async()=>{
    const p=await open({dept:'secretariat',role:'editor',sub:'lag-b'});await p.go();await p.cut();await sleep(300);await p.tab('agenda');await p.read();
    ok(await p.cards('rights')===-1&&await p.peek()==='沒有連上網路，還讀不到最新的報告','什麼都沒讀到：入口說「'+await p.peek()+'」');
    await p.tab('live');await sleep(500);await p.mend();await p.tab('agenda');ok(await until(async()=>fresh(await p.peek())&&await p.cards('rights')>0,8000),'連上後換回這一頁：馬上重連、讀得到（'+await p.peek()+'）');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  丙:async()=>{
    await s.admin(async d=>{for(let i=0;i<3;i++)await d.doc('attendanceMembers/lag'+i).set({name:'同學'+i,dept:'權益部',role:'部員',active:true,updatedAt:TS.now(),updatedBy:'su'})});
    const p=await open({dept:'secretariat',role:'editor',sub:'lag-c',w:412,h:915,touch:true}),see=()=>p.evaluate(()=>document.querySelector('#attBody').textContent.trim());
    await p.go();await p.cut();await sleep(300);await p.tab('attend');ok(await until(async()=>/讀取失敗/.test(await see()),20000),'訊號弱時進點名：'+(await see()).slice(0,20));
    await p.tab('live');await sleep(500);await p.mend();await p.tab('attend');ok(await until(async()=>/同學0/.test(await see()),8000),'連上後換回這一頁：名單出來了');
    await p.reload();await p.mine();await sleep(2600);await p.ctx.setOffline(true);await sleep(200);await p.tab('attend');await until(async()=>/讀取失敗/.test(await see()),45000);await p.ctx.setOffline(false);ok(await until(async()=>/同學0/.test(await see()),15000),'斷線時進點名、網路回來：不用換頁，自己讀到');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  丁:async()=>{
    const p=await open({dept:'rights',role:'editor',sub:'lag-d'});await p.go();await p.waitForFunction(()=>WKB.base);const keep=()=>p.evaluate(()=>new Promise(r=>{const o=indexedDB.open('board-fs-cache',1);o.onsuccess=()=>{const q=o.result.transaction('c').objectStore('c').getAllKeys();q.onsuccess=()=>r(q.result.filter(k=>/\|wkb\|/.test(k)).length)}}));
    ok(await keep()===1,'連得上：七天前勾著哪些存在這台裝置');await p.later();await p.cut();await sleep(300);
    const r=await p.evaluate(async()=>{WKB.day='';WKB.base=null;WKB.bad=0;weekBase();for(let i=0;i<300&&!WKB.bad;i++)await new Promise(r=>setTimeout(r,100));return {bad:!!WKB.bad,base:WKB.base}});ok(r.bad&&!r.base&&await keep()===0,'沒連上：當成還沒讀到，不拿裝置上剩的算，也不存');
    await p.mend();ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  戊:async()=>{
    const look=p=>p.evaluate(()=>({n:state.events.filter(e=>!e.doneAt).length,lag:storeLag,pill:!document.querySelector('#offlinePill').hidden,txt:document.querySelector('#events').innerText.trim(),wk:!document.querySelector('#wkPane').hidden,toast:(window.__toasts||[]).join('｜')}));
    const p=await open({dept:'rights',role:'editor',sub:'lag-e'});await p.later();await p.go();let n;   /* 清掉讀過的再進一次：Firestore 自己的離線保存才有內容 */
    /* 裝置上有昨天的 */
    await more('lagE',2);n=await real();await p.later();await p.cut();await p.goto(s.BASE+'/index.html?d=rights');await until(()=>p.evaluate(()=>storeLag),30000);await sleep(2500);let a=await look(p);
    ok(a.lag==='old'&&a.n===n-2&&a.pill&&/內容可能不是最新的/.test(a.toast),`拿到裝置上剩的（${a.n}／${n}）：看得到內容，標題列寫離線中、說可能不是最新的`);
    /* 連上的時候正在編輯：不換掉，存好之後才更新 */
    await p.waitForFunction(()=>fsWriter());const id=await p.evaluate(()=>document.querySelector('#events .cp[data-cp]').dataset.cp);await p.locator(`#events .cp[data-cp="${id}"]`).first().click();await sleep(700);await p.evaluate(id=>kpStart(id,{}),id);await sleep(400);await p.keyboard.type('訊號弱時打的字');
    await p.mend();await sleep(9000);ok(await p.evaluate(()=>editing&&!!kp&&!!storeLag&&document.activeElement.value.includes('訊號弱時打的字')),'連上時正在編輯：編輯器還開著，畫面沒有被換掉');
    await p.evaluate(()=>kpSave());ok(await until(async()=>!(await look(p)).lag&&(await look(p)).n===n,30000),'存好之後：自己換成最新的（'+(await look(p)).n+'）');
    ok(await p.evaluate(id=>JSON.stringify(state.events.find(e=>e.id===id).blocks).includes('訊號弱時打的字'),id)&&JSON.stringify((await s.read('cards/rights__'+id))||{}).includes('訊號弱時打的字'),'打的字存進去了');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close();
    /* 裝置上什麼都沒有 */
    const q=await open({dept:'rights',role:'editor',sub:'lag-f',w:412,h:915,touch:true});await q.later();await q.cut();await q.goto(s.BASE+'/index.html?d=rights');await until(()=>q.evaluate(()=>storeLag),30000);await sleep(2500);a=await look(q);
    ok(a.lag==='none'&&a.pill&&a.txt==='沒有連上網路，還讀不到內容。'&&!/沒有這個部門的編輯權限|資料庫/.test(a.toast),'什麼都沒讀到：寫「'+a.txt+'」，不寫成沒有即時回報、沒有權限');ok(!await q.evaluate(()=>{const b=document.querySelector('#wkBar');return b&&!b.hidden&&b.offsetParent}),'……也不列一份空的每週報告');
    ok(!await q.evaluate(()=>new Promise(r=>{const o=indexedDB.open('board-fs-cache',1);o.onsuccess=()=>{const g=o.result.transaction('c').objectStore('c').getAllKeys();g.onsuccess=()=>r(g.result.filter(k=>/\|profiles$/.test(k)).length)}})),'空的名單沒有當成剛讀到的存起來（存了，連上後卡片上的人會一陣子沒有名字）');
    await sleep(15000);await q.mend();ok(await until(async()=>(await look(q)).n===n,9000),'斷了一陣子再連上：不用重新整理，自己讀回來（'+(await look(q)).n+'／'+n+'）');a=await look(q);ok(!a.lag&&!a.pill&&await q.evaluate(()=>fsWriter()),'……可以編輯，「離線中」收掉');
    ok(!q.errs.length,'沒有例外 '+q.errs.slice(0,2));await q.ctx.close()}};
  for(const k of ONLY){console.log('—',k);await J[k]().catch(e=>ok(false,`${k} 中斷：${e.message.split('\n')[0]}`))}
  await s.close();done()})().catch(e=>{console.error(e);process.exit(1)});
