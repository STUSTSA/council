/* lag1：訊號弱（連不上資料庫，但 SDK 不報錯、給這台裝置上剩的）與斷線時才第一次進某一頁（2026-12-27）。Firestore＋Auth 模擬器（emu.js），跟正式網站一樣開著 Firestore 自己的離線保存。
   甲 會議資料，裝置上有昨天的：說沒有連上、不拿舊的換掉存過的字、連上後自己換成新的、舊的不留給部門頁   乙 會議資料，裝置上沒有：不寫成有幾個部門交了，連上後換回這一頁就讀到
   丙 點名：斷線時進去說讀取失敗，連上後換回這一頁自己再讀   丁 每週報告「七天前勾著哪些」：沒連上不算、不記
   戊 部門頁：什麼都沒讀到、拿到裝置上剩的，都說沒有連上，連上後自己讀回來；正在編輯時不換掉畫面
   己 連回來那一刻：存檔失敗後選了留著的還在、存檔很慢時不會一直重複存、資料庫的程式載不到或重讀失敗也會再試、名字會回來
   庚 會議資料：看過那一頁之後別台又存了，存自己的卡片、強制刷新、重新連線都會拿到新的；這時打開來打字，別人的都在
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/lag1.js"（單跑幾組：LAG1=甲乙） */
const E=require('./emu.js');const {ok,done}=E.score(),{sleep,until}=E,ONLY=process.env.LAG1||'甲乙丙丁戊己庚';const fs=require('fs'),path=require('path');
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
    await p.waitForFunction(()=>fsWriter());const id=await p.evaluate(()=>document.querySelector('#events .cp[data-cp]').dataset.cp);ok(await p.evaluate(()=>canEdit()),'……照樣可以改');await p.locator(`#events .cp[data-cp="${id}"]`).first().click();await sleep(900);await p.locator('[data-kpgo]').first().click();await until(()=>p.evaluate(()=>editing&&!!kp),4000);await sleep(400);await p.keyboard.press('End');await p.keyboard.type('訊號弱時打的字');
    await p.mend();await sleep(9000);ok(await p.evaluate(()=>editing&&!!kp&&!!storeLag&&document.activeElement.value.includes('訊號弱時打的字')),'連上時正在編輯：編輯器還開著，畫面沒有被換掉');
    await p.evaluate(()=>kpSave());ok(await until(async()=>!(await look(p)).lag&&(await look(p)).n===n,30000),'存好之後：自己換成最新的（'+(await look(p)).n+'）');
    ok(await p.evaluate(id=>JSON.stringify(state.events.find(e=>e.id===id)).includes('訊號弱時打的字'),id)&&JSON.stringify((await s.read('cards/rights__'+id))||{}).includes('訊號弱時打的字'),'打的字存進去了');ok(await p.evaluate(()=>JSON.stringify(state)===JSON.stringify(storeFsBase.state)),'畫面跟讀到的一樣，沒有多出「還沒存」的東西');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close();
    /* 裝置上什麼都沒有 */
    const q=await open({dept:'rights',role:'editor',sub:'lag-f',w:412,h:915,touch:true});await q.waitForFunction(()=>namesSeen&&!!WKB.base);await sleep(500);await q.later();await q.cut();await q.goto(s.BASE+'/index.html?d=rights');await until(()=>q.evaluate(()=>storeLag),30000);await sleep(2500);a=await look(q);
    ok(a.lag==='none'&&a.pill&&a.txt==='沒有連上網路，還讀不到內容。'&&!/沒有這個部門的編輯權限|資料庫/.test(a.toast),'什麼都沒讀到：寫「'+a.txt+'」，不寫成沒有即時回報、沒有權限');ok(!await q.evaluate(()=>{const b=document.querySelector('#wkBar');return b&&!b.hidden&&b.offsetParent}),'……也不列一份空的每週報告');
    ok(!await q.evaluate(()=>new Promise(r=>{const o=indexedDB.open('board-fs-cache',1);o.onsuccess=()=>{const g=o.result.transaction('c').objectStore('c').getAllKeys();g.onsuccess=()=>r(g.result.filter(k=>/\|profiles$/.test(k)).length)}})),'空的名單沒有當成剛讀到的存起來（存了，連上後卡片上的人會一陣子沒有名字）');
    await sleep(15000);await q.mend();ok(await until(async()=>(await look(q)).n===n,9000),'斷了一陣子再連上：不用重新整理，自己讀回來（'+(await look(q)).n+'／'+n+'）');a=await look(q);ok(!a.lag&&!a.pill&&await q.evaluate(()=>fsWriter()),'……可以編輯，「離線中」收掉');
    ok(!q.errs.length,'沒有例外 '+q.errs.slice(0,2));await q.ctx.close()},
  己:async()=>{
    /* 存檔失敗、選了留著：連上後不能不見 */
    const p=await open({dept:'rights',role:'admin',sub:'lag-g'}),lag=()=>p.evaluate(()=>storeLag);await p.later();await p.go();await more('lagG',2);const n=await real();
    await p.later();await p.cut();await p.goto(s.BASE+'/index.html?d=rights');await until(lag,30000);await p.waitForFunction(()=>fsWriter()&&!!window.BoardStoreWrite);
    await p.ctx.route(/documents:commit/,r=>r.abort('connectionreset'));await p.evaluate(()=>{settingSave(()=>{state.labels.push({id:'lbl-lag',name:'留著的標籤',color:'#3d7fe0',group:'事'})},'')});
    await p.waitForFunction(()=>document.querySelector('#dlg').open&&/儲存失敗/.test(document.querySelector('#dlg').textContent),null,{timeout:60000});await p.mend();await p.ctx.unroute(/documents:commit/);await sleep(9000);
    ok(await lag()==='old','問「儲存失敗」的時候連上：先等回答，不換掉畫面');await p.locator('#dlg button',{hasText:'取消'}).first().click();
    ok(await until(async()=>!await lag(),20000),'按「取消」之後才重讀');ok(await p.evaluate(n=>state.labels.some(l=>l.id==='lbl-lag')&&state.events.filter(e=>!e.doneAt).length===n,n),'剛才沒存成的標籤還在畫面上，別人新增的卡片也進來了');
    await p.evaluate(()=>settingSave(()=>{},''));ok(await until(async()=>!!await (async()=>{let v;await s.admin(async d=>{v=(await d.collection('labels').where('deptId','==','rights').get()).docs.some(x=>x.data().name==='留著的標籤')});return v})()),'下一次儲存就一起存進去');
    /* 重讀失敗兩次：不放棄 */
    await p.evaluate(()=>{const l=BoardFirestore.loadDept;let k=0;BoardFirestore.loadDept=(...a)=>k++<2?Promise.reject(Object.assign(new Error('x'),{code:'unavailable'})):l(...a);storeLagSet('old')});ok(await until(async()=>!await lag(),20000),'重讀失敗兩次之後還會再試');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close();
    /* 一次存要分兩批（一批最多清三個時間）：第一批寫進去、第二批沒成，補寫時又斷線；這段期間別人改了另一張 */
    const h=await open({dept:'rights',role:'admin',sub:'lag-h2'});await h.waitForFunction(()=>fsWriter()&&!!window.BoardStoreWrite);const id=await h.evaluate(()=>{const e=state.events.find(e=>/^e/.test(e.id)&&!e.doneAt&&!e.times.length);for(let i=1;i<=5;i++)e.times.push({id:'tlag'+i,label:'分批'+i,start:'2027-03-0'+i,end:'',place:'',toIssue:false});evBlocksFix(e);return e.id});
    ok(await h.evaluate(()=>fsPersist('',{quiet:true})),'先放五個時間');const nm=await h.evaluate(id=>state.events.find(e=>/^e/.test(e.id)&&e.id!==id&&!e.doneAt).id,id),card=`cards/rights__${nm}`;await until(()=>h.evaluate(()=>!!WKB.base&&!fsBusy()));await sleep(800);
    let k=0;await h.ctx.route(/documents:commit/,async r=>{k++;if(k===1)await s.admin(async d=>{const x=(await d.doc(card).get()).data();await d.doc(card).update({title:'別人剛改的',version:x.version+1,updatedAt:TS.now(),updatedBy:'su'})});return k===1?r.continue():k===2?r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:{code:403,message:'test',status:'PERMISSION_DENIED'}})}):r.abort('connectionreset')});
    const r1=await h.evaluate(async id=>{const e=state.events.find(e=>e.id===id);e.times=e.times.filter(t=>t.id==='tlag5');evBlocksFix(e);const ok=await fsPersist('',{quiet:true});return [ok,fsLastErr,state.events.find(e=>e.name==='別人剛改的')?1:0,JSON.stringify(state)===JSON.stringify(storeFsBase.state)]},id);
    ok(!r1[0]&&r1[1]==='部分修改已寫入'&&r1[2]===1&&!r1[3],`寫到一半斷線：沒存完的還在畫面上，別人這段期間改的換成新的（commit ${k} 次，${JSON.stringify(r1)}）`);
    await h.ctx.unroute(/documents:commit/);ok(await h.evaluate(()=>fsPersist('',{quiet:true}))&&(await s.read(card)).title==='別人剛改的'&&(await s.read('cards/rights__'+id)).timeIds.length===1,'……再存一次：剩下的存完，別人改的還在');ok(!h.errs.length,'沒有例外 '+h.errs.slice(0,2));await h.ctx.close();
    /* 存一次要兩秒：連上後不會一直重複存 */
    const q=await open({dept:'secretariat',role:'editor',sub:'lag-h'});await s.admin(d=>d.doc('meetingMinutes/'+today).set({date:today,deptId:'secretariat',agenda:{id:'lagh',date:today,title:'行政會議',by:'別台',at:today+' 09:00',items:[{dept:'rights',deptName:'權益部',text:'存過的'}]}}));
    await q.later();await q.go();await q.later();await q.cut();await q.goto(s.BASE+'/index.html?d=secretariat');await until(()=>q.evaluate(()=>storeLag),30000);await q.waitForFunction(()=>fsWriter()&&!!window.BoardStoreWrite);await q.tab('agenda');await q.read();
    let c=0;await q.ctx.route(/documents:commit/,async r=>{c++;await sleep(2000);r.continue().catch(()=>{})});await q.evaluate(()=>openAgenda('agenda'));await sleep(900);await q.evaluate(()=>agSelect('finance',false));await q.click('#agTx');
    await q.mend();for(let i=0;i<12;i++){await q.keyboard.type('字');await sleep(700)}ok(await until(()=>q.evaluate(()=>!AG.mod&&!AG.busy),20000),'每存一次要兩秒、連上時還在打字：打完就存完');const c1=c;await sleep(9000);ok(c===c1,`……之後沒有再重複存（${c1} → ${c} 次）`);
    ok(await until(()=>q.evaluate(()=>!storeLag),15000),'……部門頁也讀回來了');ok(!q.errs.length,'沒有例外 '+q.errs.slice(0,2));await q.ctx.close();
    /* 第一次開、訊號弱：連資料庫的程式都載不到；名字 */
    let wd='';await s.admin(async d=>{await d.doc('profiles/lagmate').set({displayName:'同事小明',photoURL:null,updatedAt:TS.now()});const x=(await d.collection('cards').where('state','==','open').get()).docs.find(x=>!['rights','secretariat','fruit'].includes(x.data().deptId));wd=x.data().deptId;await x.ref.update({staff:['lagmate']})});
    const w=await open({dept:wd,role:'editor',sub:'lag-i'});await w.goto(s.BASE+'/core/splash.css');await w.later();await w.evaluate(async()=>{for(const x of await indexedDB.databases())if(/^firestore/.test(x.name))await new Promise(r=>{const q=indexedDB.deleteDatabase(x.name);q.onsuccess=q.onerror=q.onblocked=r})});
    const sdk=/firebase-firestore\.js/;await w.ctx.route(sdk,r=>r.abort('connectionreset'));await w.goto(s.BASE+'/index.html?d='+wd);await until(()=>w.evaluate(()=>storeLag),30000);ok(await w.evaluate(()=>storeLag)==='none','資料庫的程式載不到：'+await w.evaluate(()=>document.querySelector('#events').innerText.trim()));
    await sleep(7000);await w.ctx.unroute(sdk);await w.ctx.route('https://www.gstatic.com/firebasejs/11.10.0/**',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(__dirname,'../../backend/node_modules/firebase',new URL(r.request().url()).pathname.split('/').pop()),'utf8')}));ok(await until(()=>w.evaluate(()=>!storeLag&&state.events.length>0),45000),'訊號好了：不用重新整理，自己讀到');
    ok(await until(()=>w.evaluate(()=>staffNames(['lagmate']).join()==='同事小明'),15000),'卡片上的名字也回來了');await w.ctx.close()},
  庚:async()=>{
    const other=(ag,title,fin)=>s.admin(d=>d.doc('meetingMinutes/'+today).set({date:today,deptId:'secretariat',agenda:{id:'lagk',date:today,title,place:'第一會議室',by:'別台',at:today+' 0'+ag+':00',items:[{dept:'finance',deptName:'財務部',text:fin},{dept:'works',deptName:'工務部',text:'工務寫的',rec:'記一筆'}]}}));
    const get=async()=>{const a=((await s.read('meetingMinutes/'+today))||{}).agenda||{items:[]},t=k=>(a.items.find(i=>i.dept===k)||{}).text;return [a.title,a.place,t('finance'),t('works'),(a.items.find(i=>i.dept==='works')||{}).rec,t('marketing')].join('｜')};
    const doc=p=>p.evaluate(()=>[AG.doc.title,(AG.doc.items.find(i=>i.dept==='finance')||{}).text].join('｜'));
    const type=async(p,t)=>{await p.evaluate(()=>openAgenda('agenda'));await sleep(900);const see=await doc(p);await p.evaluate(()=>agSelect('marketing',false));await p.click('#agTx');await p.keyboard.press('Control+A');await p.keyboard.type(t);await until(async()=>(await get()).endsWith(t));await sleep(600);await p.evaluate(()=>closeAgenda(true));return see};
    await s.admin(d=>d.doc('meetingMinutes/'+today).delete());const p=await open({dept:'secretariat',role:'editor',sub:'lag-k'});await p.later();await p.go();await p.tab('agenda');await p.read();await p.tab('live');
    /* 看過會議資料那一頁（還沒有今天的）→ 別台存了 → 這台存一張自己的卡片 */
    await other(1,'期末檢討會議','財務一');await p.waitForFunction(()=>fsWriter()&&!!window.BoardStoreWrite);await p.evaluate(()=>settingSave(()=>{state.labels.push({id:'lbl-k',name:'庚',color:'#3d7fe0',group:'事'})},''));await until(()=>p.evaluate(()=>state.agendas.length>0));
    let v=await type(p,'行銷甲'),g=await get();ok(v==='期末檢討會議｜財務一','別台存過、這台存了自己的東西：打開是別台那一份（'+v+'）');ok(g==='期末檢討會議｜第一會議室｜財務一｜工務寫的｜記一筆｜行銷甲','打一段再存：別人的都在（'+g+'）');
    /* 關掉 → 別台又改 → 強制刷新 */
    await sleep(500);await other(2,'改過的會議','財務二');await p.evaluate(()=>acctFresh());await sleep(500);v=await type(p,'行銷乙');g=await get();ok(v==='改過的會議｜財務二'&&g==='改過的會議｜第一會議室｜財務二｜工務寫的｜記一筆｜行銷乙','強制刷新之後：'+v+' → '+g);
    /* 訊號弱時看過那一頁 → 別台又改 → 連上、自己重讀 */
    await p.later();await p.cut();await p.goto(s.BASE+'/index.html?d=secretariat');await until(()=>p.evaluate(()=>storeLag),30000);await p.tab('agenda');await p.read();await other(3,'第三版會議','財務三');await p.mend();ok(await until(()=>p.evaluate(()=>!storeLag),30000),'訊號弱時看過會議資料，連上後自己重讀');await p.waitForFunction(()=>fsWriter()&&!!window.BoardStoreWrite);
    v=await type(p,'行銷丙');g=await get();ok(v==='第三版會議｜財務三'&&g==='第三版會議｜第一會議室｜財務三｜工務寫的｜記一筆｜行銷丙','再打開：'+v+' → '+g);ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()}};
  for(const k of ONLY){console.log('—',k);await J[k]().catch(e=>ok(false,`${k} 中斷：${e.message.split('\n')[0]}`))}
  await s.close();done()})().catch(e=>{console.error(e);process.exit(1)});
