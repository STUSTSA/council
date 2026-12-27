/* steady1：網路不穩、兩台一起用、讀取比人慢的時候，內容不會不見、畫面不會卡住（2026-12-27 整體優化）。Firestore＋Auth 模擬器（emu.js），裝置快取與動畫都開著。
   甲 點名：讀不到不能畫成「全部還沒點」、可以再試、兩台同一天只有一筆、「其餘都出席」不蓋掉別人點的
   乙 會議資料：打完字馬上換一場也存進去、沒存過的草稿先問、存過的那場重新進來還在
   丙 看板：強制刷新讀到一半開始打字、每週報告在勾選紀錄還沒讀到時不會被改短、完成的卡片編輯中按返回
   丁 帳號與設定：帳號頁先畫、成員頁連續審核、紀錄連點、離線登出、程式第一次沒載到會自己再試、會長室收藏重讀失敗
   戊 半夜快 12 點新增時間
   己 打到一半離開：議題（上一頁、換分頁、搜尋、返回鍵、斷線）、已完成的卡片回主頁都先存好；手機帳號頁點名字改名
   庚 存不成時的離開：即時回報卡片換分頁、回主頁都回到那張、頁面不空白；進入專案頁先等存好；「先關掉」後再按有反應；會議資料馬上按儲存不再問、沒斷線的失敗自己再存
   辛 怎麼存都不會成：沒有權限、那張被刪掉、一直沒有網路，問一次就放得掉、照原本要去的地方走；正在離開時每週報告不再自己存
   改到這些檔要跑：core/js/live.js、events.js、store.js、meeting.js、attendance.js、account.js
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/steady1.js"（單跑幾組：STEADY1=甲乙） */
const E=require('./emu.js');const {ok,done}=E.score(),{sleep,until}=E,ONLY=process.env.STEADY1||'甲乙丙丁戊己庚辛';
const day=n=>new Date(Date.now()+8*36e5+n*864e5).toISOString().slice(0,10);
(async()=>{
  const s=await E.start(),TS=s.TS,at=x=>TS.fromMillis(Date.parse(x+'T00:00:00+08:00'));
  const press=(p,re)=>p.evaluate(re=>[...document.querySelectorAll('#dlg button')].find(b=>new RegExp(re).test(b.textContent)).click(),re);
  const dlgOn=p=>p.evaluate(()=>document.querySelector('#dlg').open);
  const J={
  甲:async()=>{
    const old=day(-9);
    await s.admin(async d=>{const w={updatedAt:TS.now(),updatedBy:'su'};
      for(let i=0;i<9;i++)await d.doc('attendanceMembers/mm'+i).set({name:'同學'+i,dept:['會長室','秘書處','權益部'][i%3],role:i<3?'部長':'部員',active:true,...w});
      await d.doc('attendanceSessions/sold').set({title:'點名',date:old,at:at(old),createdAt:TS.now(),createdBy:'su',...w});
      for(let i=0;i<9;i++)await d.doc('attendanceRecords/sold_mm'+i).set({sessionId:'sold',memberId:'mm'+i,status:i<5?'present':i<7?'leave':'absent',sessionAt:at(old),...w})});
    const recs=async sid=>{const o={};await s.admin(async d=>(await d.collection('attendanceRecords').where('sessionId','==',sid).get()).docs.forEach(x=>{const k=x.data().status;o[k]=(o[k]||0)+1}));return o};
    const p=await s.open({dept:'secretariat',role:'editor',w:412,h:915,touch:true});await p.evaluate(()=>setSection('attend',{instant:true}));await p.waitForFunction(()=>AT.members&&!AT.loading);
    const body=()=>p.evaluate(()=>document.querySelector('#attBody').innerText.replace(/\s+/g,' ')),tap=k=>p.evaluate(k=>document.querySelector(`#attPanel ${k}`).click(),k);
    await p.evaluate(()=>{AT.page='past';renderAttendance(true)});
    await p.ctx.setOffline(true);await tap('[data-at=pick][data-id=sold]');
    ok(/讀取中/.test(await body()),'換看之前的點名：先寫「讀取中…」，不是「全部還沒點」');
    await until(async()=>/讀取失敗/.test(await body()),20000);
    ok(/讀取失敗/.test(await body())&&!await p.$('#attPanel [data-at=rest]'),`沒有網路：寫「讀取失敗」，沒有「其餘都出席」可以按（${(await body()).slice(0,40)}）`);
    await p.ctx.setOffline(false);const back=()=>until(async()=>!/讀取失敗|讀取中/.test(await body())&&await p.evaluate(()=>!AT.loading),20000);await back();   /* 網路回來自己再讀一次 */
    ok(await p.evaluate(()=>{const c=atCount(AT.members);return c.present===5&&c.leave===2&&c.absent===2}),'連回來：不用按，出席 5、請假 2、缺席 2 都在');
    await p.evaluate(()=>{AT.recs={};AT.err='讀取失敗，請稍後再試';renderAttendance(true)});await tap('[data-at=retry]');await back();ok(await p.evaluate(()=>atCount(AT.members).present===5),'「再試一次」按得動');
    ok(JSON.stringify(await recs('sold'))===JSON.stringify({present:5,leave:2,absent:2}),'資料庫那一次沒有被動到');
    /* 讀 A 的時候改看今天：不能把 A 的結果當成今天的 */
    await p.evaluate(()=>{const o=BoardAttendance.records;BoardAttendance.records=async(...a)=>{const r=await o(...a);await new Promise(x=>setTimeout(x,900));return r};AT.page='past';renderAttendance(true)});
    await p.evaluate(()=>atOpen('sold'));await p.evaluate(()=>{atOpen('sold');setTimeout(()=>atOpen(''),1200)});await sleep(1500);await until(()=>p.evaluate(()=>!AT.loading));
    ok(await p.evaluate(()=>AT.sel===''&&!Object.keys(AT.recs).length&&!AT.wait),'讀到一半改看今天：畫面是今天的，不是上一次的結果');
    /* 兩台同一天一起點 */
    await p.reload();await p.mine();await p.evaluate(()=>setSection('attend',{instant:true}));await p.waitForFunction(()=>AT.members&&!AT.loading);
    const q=await s.open({dept:'president',role:'editor',w:412,h:915,touch:true});await q.evaluate(()=>{if(typeof setSection==='function')setSection('attend',{instant:true})});await q.waitForFunction(()=>AT.members&&!AT.loading);
    await p.evaluate(()=>atSet('mm0','leave'));await until(async()=>(await p.evaluate(()=>AT.sel))!=='');await sleep(400);await q.evaluate(()=>atSet('mm1','leave'));await sleep(1200);
    let ss=[];await s.admin(async d=>{ss=(await d.collection('attendanceSessions').where('date','==',day(0)).get()).docs.map(x=>x.id)});
    ok(ss.length===1&&await q.evaluate(()=>AT.recs.mm0==='leave'&&AT.recs.mm1==='leave'),`兩台同一天一起點：只有一筆，後點的那台看得到先點的（${ss.length} 筆）`);
    await q.evaluate(()=>atSet('mm4','leave'));await sleep(800);await tap('[data-at=rest]');await until(()=>dlgOn(p));await press(p,'確定|完成');await until(async()=>(await recs(ss[0])).present===6);
    const r=await recs(ss[0]);ok(r.leave===3&&r.present===6,`「其餘都出席」沒有蓋掉另一台剛點的請假（${JSON.stringify(r)}）`);
    /* 名冊讀不到 */
    await p.evaluate(()=>{const o=BoardAttendance.members;let n=0;BoardAttendance.members=async c=>{if(n++<1)throw Object.assign(new Error('x'),{code:'unavailable'});return o(c)};AT.key='';AT.members=undefined;renderAttendance()});
    await until(async()=>/讀取失敗/.test(await body()));await tap('[data-at=retry]');await until(()=>p.evaluate(()=>!!AT.members&&!AT.err&&!AT.loading));
    ok(/其餘|出席/.test(await body())&&!/讀取失敗/.test(await body()),'名冊第一次讀失敗：按「再試一次」就好，不用整頁重新整理');
    ok(!p.errs.length&&!q.errs.length,'點名：沒有例外'+(p.errs[0]||q.errs[0]||''));await p.ctx.close();await q.ctx.close()},
  乙:async()=>{
    const p=await s.open({dept:'secretariat',sub:'ag-sec',role:'editor'});const T=day(0),D1=day(2),D2=day(-4);
    const start=async()=>{await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForFunction(()=>MT.depts.size&&!MT.loading);await sleep(400);await p.evaluate(()=>openAgenda('agenda'));await sleep(900)};
    const has=async(d,t)=>JSON.stringify(await s.read('meetingMinutes/'+d)||{}).includes(t),type=async t=>{await p.evaluate(()=>agSelect('rights',true));await p.click('#agTx');await p.keyboard.press('Control+End');await p.keyboard.type(t,{delay:5})};
    const pick=d=>p.evaluate(d=>document.querySelector(`#agPast [data-md-pick="${d}"]`).click(),d);
    await start();
    await p.evaluate(async d=>{AG.doc.date=d;await agSaveDoc(false)},D2);await sleep(500);await p.evaluate(()=>{AG.doc=agDraftOf(today());renderAgenda()});
    /* 沒存過的草稿：離開這一頁也先問；確定要丟就直接走，瀏覽器不再問一次 */
    let native=0;p.on('dialog',d=>{native++;d.accept().catch(()=>{})});
    await type('不要的草稿');await p.evaluate(()=>PageFx.leave('home.html',true));await until(()=>dlgOn(p));ok(await dlgOn(p)&&/離開這一頁/.test(await p.evaluate(()=>document.querySelector('#dlg').innerText)),'還沒存過的草稿，離開這一頁先問');
    await press(p,'取消');await sleep(500);ok(await p.evaluate(()=>agItemOf('rights').text.includes('不要的草稿'))&&/index/.test(p.url()),'按「取消」：留在這一頁，草稿還在');
    await p.evaluate(()=>PageFx.leave('home.html',true));await until(()=>dlgOn(p));await press(p,'確定');await p.waitForURL('**/home.html');ok(!native,'確定不要了：直接離開，不會再問一次');
    await p.goto(s.BASE+'/index.html?d=secretariat');await p.mine();await start();
    await type('草稿先打的內容');await pick(D2);await until(()=>dlgOn(p));
    ok(await dlgOn(p)&&await p.evaluate(()=>AG.doc.date===today()),'還沒存過的草稿，換到另一場先問');
    await press(p,'取消');await sleep(500);ok(await p.evaluate(()=>agItemOf('rights').text.includes('草稿先打的內容')),'按「取消」：草稿還在');
    await p.evaluate(async()=>{await agSaveDoc(false)});await sleep(500);
    await type('馬上換場前打的');await sleep(150);await pick(D2);await until(()=>p.evaluate(d=>AG.doc.date===d,D2));
    ok(await has(T,'馬上換場前打的'),'打完字馬上換到另一場：剛才打的有存進去');
    await pick('');await sleep(500);ok(await p.evaluate(()=>agItemOf('rights').text.includes('馬上換場前打的')),'換回來：剛才打的在');
    /* 日期改成已經有會議資料的那一天 */
    await type('改日期前打的');await p.click('#agDoc [data-ed="date"]');await p.fill('#agDoc [data-ed="date"] input',D2);await p.keyboard.press('Enter');await until(()=>p.evaluate(d=>AG.doc.date===d,D2));
    ok(await has(T,'改日期前打的'),'日期改成已經有資料的那一天：原本那場剛打的有存進去');
    /* 存好的那一場，重新進來還在（這台裝置存的讀取結果要作廢） */
    await pick('');await p.click('#agDoc [data-ed="date"]');await p.fill('#agDoc [data-ed="date"] input',D1);await p.keyboard.press('Enter');await sleep(400);await p.evaluate(()=>document.querySelector('#agGo').click());
    await until(()=>has(D1,'馬上換場前打的'));await sleep(600);
    await p.goto(s.BASE+'/home.html');await sleep(500);await p.goto(s.BASE+'/index.html?d=secretariat');await p.mine();await start();
    ok(await p.evaluate(d=>!!document.querySelector(`#agPast [data-md-pick="${d}"]`),D1),'提前做好的那一場，回主頁再進來還在');
    /* 斷線時沒存成：換場先問，連回來自己存 */
    await p.ctx.setOffline(true);await type('斷線時打的');await until(()=>p.evaluate(()=>AG.mod&&!AG.t&&!AG.busy),40000);
    ok(await p.evaluate(()=>$('#agSt').textContent.startsWith('剛才改的還沒存成')),'斷線沒存成：狀態列寫還沒存成，不寫「已存」');
    await pick(D2);await until(()=>dlgOn(p),40000);ok(await dlgOn(p)&&await p.evaluate(()=>AG.doc.date===today()),'斷線沒存成時換到另一場：先問，不會直接換掉');
    await press(p,'取消');await sleep(300);await p.ctx.setOffline(false);await until(()=>has(T,'斷線時打的'),40000);
    ok(await has(T,'斷線時打的')&&await until(()=>p.evaluate(()=>!AG.mod)),'連回來：剛才沒存成的自己存進去');
    /* 打完字馬上離開這一頁：等它寫完 */
    await type('離開前最後一句');ok(await p.evaluate(()=>!!fsIdle()),'自動存還沒送出：離開這一頁會等它');await until(()=>has(T,'離開前最後一句'));
    ok(await has(T,'離開前最後一句'),'離開前最後一句有存進去');
    ok(!p.errs.length,'會議資料：沒有例外'+(p.errs[0]||''));await p.ctx.close()},
  丙:async()=>{
    const slow=p=>p.evaluate(()=>{const o=BoardFirestore.loadDept;BoardFirestore.loadDept=async(...a)=>{const r=await o(...a);if(window.__slow)await new Promise(x=>setTimeout(x,window.__slow));return r}});
    const p=await s.open({dept:'rights',sub:'ed-1',role:'editor',w:412,h:915,touch:true});await slow(p);await sleep(500);
    await p.evaluate(()=>openSettings());await sleep(700);await p.evaluate(()=>{window.__slow=3000});await p.locator('#setOv [data-fb-refresh]').tap();await sleep(200);await p.goBack();await sleep(800);
    const id=await p.evaluate(()=>document.querySelector('#events .cp[data-cp]').dataset.cp);await p.locator(`#events .cp[data-cp="${id}"]`).first().tap();await sleep(700);
    await p.evaluate(id=>kpStart(id,{}),id);await sleep(400);await p.keyboard.type('剛剛打的這一句');
    await until(async()=>(await p.toasts()).some(t=>/正在編輯，先不換上/.test(t)),9000);
    ok((await p.toasts()).some(t=>/正在編輯，先不換上/.test(t)),'強制刷新讀到一半開始打字：不換上，說清楚');
    await p.evaluate(()=>{window.__slow=0});await p.goBack();await until(async()=>JSON.stringify(await s.read('cards/rights__'+id)).includes('剛剛打的這一句'));
    ok(JSON.stringify(await s.read('cards/rights__'+id)).includes('剛剛打的這一句'),'收起卡片後，剛打的字有存進資料庫');
    await p.ctx.close();
    /* 每週報告 */
    const wk=async()=>{let v=[];await s.admin(async d=>{v=(await d.collection('weeks').where('deptId','==','events').where('auto','==',true).get()).docs.map(x=>x.data().text)});return v.join('\n')};
    const idle=p=>p.waitForFunction(()=>!fsIdle()&&!kpBusy()&&!editing).then(()=>sleep(500));
    const edit=(p,id,src)=>p.evaluate(async([id,src])=>{await kpStart(id,{focus:null});const ev=kpEv();(new Function('ev',src))(ev);kpSync(ev);await kpCommit()},[id,src]);
    const a=await s.open({dept:'events',sub:'ed-2',role:'editor'});await a.waitForFunction(()=>WKB.base);
    const [x,y]=await a.evaluate(()=>state.events.filter(e=>!e.doneAt&&!e.report).slice(0,2).map(e=>e.id));
    await edit(a,x,"ev.blocks.push({id:uid('b'),text:'買十把椅子',check:false,timeId:null})");await idle(a);await edit(a,x,"ev.blocks.find(b=>b.text==='買十把椅子').check=true");await idle(a);
    ok((await wk()).includes('買十把椅子'),'勾起來的項目有寫進這週的報告');
    for(const m of ['慢','壞']){
      const q=await a.ctx.newPage();q.setDefaultTimeout(20000);await q.addInitScript(m=>addEventListener('board-firestore-ready',()=>{const o=BoardFirestore.checkedBefore;BoardFirestore.checkedBefore=async(...a)=>{if(m==='壞')throw Object.assign(new Error('x'),{code:'unavailable'});await new Promise(r=>setTimeout(r,6000));return o(...a)}}),m);
      await q.goto(s.BASE+'/index.html?d=events');await q.waitForFunction(()=>typeof storeFsBase!=='undefined'&&storeFsBase&&acct.user&&fsWriter());await sleep(500);
      await edit(q,y,`ev.blocks.push({id:uid('b'),text:'勾好${m}',check:true,timeId:null})`);await idle(q);
      ok((await wk()).includes('買十把椅子'),`勾選紀錄${m==='慢'?'還沒讀到':'讀不到'}時存別張卡：報告沒有少掉勾起來的項目`);if(m==='慢')ok(await until(async()=>(await wk()).includes('勾好慢'),15000),'……讀到之後自己補上剛才存的那一項，不用等下一次儲存');await q.close()}
    await a.ctx.close();
    /* 完成的卡片 */
    const c=await s.open({dept:'rights',sub:'ed-3',role:'editor',w:412,h:915,touch:true}),dn=await c.evaluate(()=>doneItems().filter(x=>x.k==='e')[0].id);
    const openEd=async()=>{await c.evaluate(id=>{lcSet('done',id);render();lcOpened()},dn);await sleep(600);await c.evaluate(()=>[...document.querySelectorAll('.lc button')].find(b=>b.textContent.trim()==='編輯').click());await sleep(500)};
    await openEd();ok(await c.evaluate(()=>editing&&!kp),'完成的卡片：進到編輯');await c.goBack();await sleep(900);
    ok(await c.evaluate(()=>!editing&&!lcCur())&&/index\.html/.test(c.url()),'沒改就按返回：直接收起卡片，不多存一次');
    ok((await s.read('cards/rights__'+dn)).version===1,'沒改的那張，資料庫的版本沒有變');
    await openEd();await c.evaluate(()=>{state.events.find(e=>e.id===lcCur()[1]).name='改過的名稱';dirty=true});await c.locator('.lc [data-lcback]').first().tap();await until(()=>c.evaluate(()=>!lcCur()));
    ok(await c.evaluate(()=>!lcCur()&&!editing)&&(await s.read('cards/rights__'+dn)).title==='改過的名稱','改過再按左上的返回：存好才收起');
    await openEd();await c.evaluate(()=>{state.events.find(e=>e.id===lcCur()[1]).name='存不進去的';dirty=true;const o=BoardStoreWrite.saveDept;BoardStoreWrite.saveDept=async()=>{BoardStoreWrite.saveDept=o;throw Object.assign(new Error('x'),{code:'unavailable'})}});
    await c.locator('.lc [data-lcback]').first().tap();await sleep(1500);if(await dlgOn(c))await press(c,'取消|關閉|知道');await sleep(300);
    ok(await c.evaluate(()=>editing&&!!lcCur()&&state.events.find(e=>e.id===lcCur()[1]).name==='存不進去的'),'存不進去：卡片留著、還在編輯，改的內容還在');
    ok(!c.errs.length,'完成的卡片：沒有例外'+(c.errs[0]||''));await c.ctx.close()},
  丁:async()=>{
    await s.admin(async d=>{const b=d.batch();for(let i=0;i<130;i++)b.set(d.doc('auditLogs/zz'+i),{col:'cards',docId:'rights__x'+i,rev:i+1,action:'purge',actor:'su',at:TS.fromMillis(Date.now()-864e5-i*6e4),before:{title:'第'+i+'筆',deptId:'rights'},after:{}});
      for(let i=0;i<3;i++){b.set(d.doc('profiles/new'+i),{name:'新同學'+i,updatedAt:TS.now()});b.set(d.doc('users/new'+i),{email:`new${i}@example.test`,createdAt:TS.now()});
        b.set(d.doc('roleRequests/rq'+i),{uid:'new'+i,deptId:'rights',role:'editor',note:'',status:'pending',rev:1,createdAt:TS.fromMillis(Date.now()-i*1000),updatedAt:TS.now(),updatedBy:'new'+i})}
      await b.commit()});
    /* 帳號頁：申請還沒讀到也先畫 */
    const h=await s.open({dept:'rights',sub:'nobody',w:412,h:915,touch:true});await until(()=>h.evaluate(()=>acct.ready&&!!acct.user));
    await h.evaluate(async()=>{const A=await acctLoad(),o=A.requestsMine;A.requestsMine=async()=>{await new Promise(r=>setTimeout(r,2500));return o()}});
    await h.evaluate(()=>openSettings());await sleep(800);await h.locator('#setOv [data-set="apply"]').tap();await sleep(700);
    ok(/@example\.test/.test(await h.evaluate(()=>document.querySelector('#setSub').innerText)),'帳號頁：申請還在讀，名稱與信箱先出來');
    await until(async()=>/還沒有編輯權限/.test(await h.evaluate(()=>document.querySelector('#setSub').innerText)));
    ok(/還沒有編輯權限/.test(await h.evaluate(()=>document.querySelector('#setSub').innerText)),'讀到之後補上目前的狀態');
    await h.goBack();await sleep(900);ok(await h.evaluate(()=>setOpen&&!subOpen),'按一次返回就回到設定清單');await h.ctx.close();
    /* 成員頁：連續審核 */
    const p=await s.open({dept:'rights',sub:'boss',role:'super',w:412,h:915,touch:true});
    await p.evaluate(async()=>{const A=await acctLoad();for(const k of ['rosterFull','requestsDept']){const o=A[k];A[k]=async(...a)=>{if(window.__late)await new Promise(r=>setTimeout(r,2500));return o(...a)}}});
    await p.evaluate(()=>openSettings());await sleep(700);await p.locator('#setOv [data-set="members"]').tap();await p.waitForSelector('#setSub [data-rok]');
    await p.evaluate(()=>{window.__late=1});const n0=await p.locator('#setSub [data-rok]').count();
    await p.locator('#setSub [data-rok]').first().tap();await until(()=>dlgOn(p));await press(p,'核准');await until(async()=>(await p.toasts()).includes('已核准'));await sleep(250);
    ok(await p.locator('#setSub [data-rok]').count()===n0-1,'核准一筆：那一筆馬上從名單拿掉');
    await p.locator('#setSub [data-rno]').first().tap();ok(await until(()=>dlgOn(p),1200),'名單還在重讀，下一筆按了就有反應');await press(p,'拒絕');await until(async()=>(await p.toasts()).includes('已拒絕'));
    await sleep(6000);ok(await p.locator('#setSub [data-rok]').count()===n0-2,'重讀完：處理過的沒有跑回來');await p.evaluate(()=>{window.__late=0});
    /* 紀錄：連點 */
    await p.goBack();await sleep(700);await p.locator('#setOv [data-set="council"]').tap();await sleep(900);await p.evaluate(()=>[...document.querySelectorAll('#setSub button')].find(b=>b.textContent.trim()==='紀錄').click());await p.waitForSelector('#setSub [data-more]');
    const cnt=()=>p.evaluate(()=>{const a=[...document.querySelectorAll('.acct-log li')].map(x=>x.textContent);return [a.length,new Set(a).size]});
    await p.evaluate(()=>{const b=document.querySelector('#setSub [data-more]');b.click();b.click()});await until(async()=>(await cnt())[0]>=100);await sleep(600);
    {const [a,b]=await cnt();ok(a===100&&a-b<3,`「更早的紀錄」連點兩下：同一頁不會列兩次（${a} 列）`)}
    await p.evaluate(()=>acctLoad().then(A=>{A.auditList=async()=>{throw Object.assign(new Error('x'),{code:'unavailable'})}}));await p.evaluate(()=>document.querySelector('#setSub [data-more]').click());
    ok(await until(async()=>(await p.toasts()).some(t=>/沒有連上網路/.test(t))),'讀不到更早的紀錄：有提示');
    ok(!p.errs.length,'成員與紀錄：沒有例外'+(p.errs[0]||''));
    /* 通知、QR 的程式第一次沒載到 */
    const twice=async(url,fn)=>{await p.ctx.route(url,r=>r.abort());const a=await p.evaluate(f=>(0,eval)(f)().then(()=>true,()=>false),fn);await p.ctx.unroute(url);return [a,await p.evaluate(f=>(0,eval)(f)().then(()=>true,()=>false),fn)]};
    ok(String(await twice('**/core/js/fb-push.js*','()=>pushMod()'))==='false,true','通知的程式第一次沒載到：再按就好');
    ok(String(await twice('**/qrcode-generator/**','()=>qrLoad()'))==='false,true','QR 的程式第一次沒載到：再按就好');
    /* 離線登出 */
    await p.evaluate(()=>{localStorage.setItem('push-doc','a'.repeat(64));window.__unsub=0;navigator.serviceWorker.getRegistration=async()=>({pushManager:{getSubscription:async()=>({unsubscribe:async()=>{window.__unsub++}})}});return pushMod()});await p.ctx.setOffline(true);await sleep(300);
    ok(await p.evaluate(()=>Promise.race([acctSignOut().then(()=>true,()=>true),new Promise(r=>setTimeout(()=>r(false),8000))]))&&!await p.evaluate(()=>acct.user),'開過通知的裝置沒有網路：照樣登得出去');
    ok(await p.evaluate(()=>window.__unsub)===1,'沒有網路時登出：這台的通知訂閱自己取消');await p.ctx.close();
    /* 帳號的程式沒載到：自己再試 */
    const q=await s.open({dept:'rights',sub:'ed-9',role:'editor'});await q.ctx.route('**/core/js/fb-account.js*',r=>r.abort());await q.reload();await q.ready();await sleep(1500);
    const was=await q.evaluate(()=>acct.ready);await q.ctx.unroute('**/core/js/fb-account.js*');ok(!was&&await until(()=>q.evaluate(()=>acct.ready&&!!acct.user),14000),'帳號的程式開頁時沒載到：幾秒後自己補上，不用重新整理');await q.ctx.close();
    /* 會長室收藏 */
    await s.admin(async d=>{const ids=(await d.collection('cards').where('deptId','==','rights').where('state','==','open').limit(3).get()).docs.map(x=>x.id);await d.doc('deptSettings/president').set({follows:ids.map((r,i)=>({id:'f'+i,dept:'rights',kind:'live',ref:r}))},{merge:true})});
    const w=await s.open({dept:'president',sub:'boss',role:'super'});await until(()=>w.evaluate(()=>favItems().live.length===3));
    await w.evaluate(()=>{const o=BoardFirestore.loadDept;BoardFirestore.loadDept=async(...a)=>{if(a[1]==='rights'&&window.__f)throw Object.assign(new Error('x'),{code:window.__f});return o(...a)}});
    ok(await w.evaluate(async()=>{window.__f='unavailable';await fwLoad('rights',true);return favItems().live.length})===3,'會長室收藏：重讀時斷線一下，收藏還在');
    ok(await w.evaluate(async()=>{window.__f='permission-denied';await fwLoad('rights',true);return favItems().live.length})===0,'沒有權限讀了：不留著舊的');await w.ctx.close()},
  戊:async()=>{
    const p=await s.open({dept:'rights',sub:'ed-n',role:'editor'});
    const v=await p.evaluate(()=>{const D=Date,out=[];for(const t of ['23:58','23:59','23:52','09:03','12:58']){const at=new D(`2026-12-31T${t}:00`).getTime();window.Date=class extends D{constructor(...a){a.length?super(...a):super(at)}static now(){return at}};out.push(nowHM())}window.Date=D;return out});
    ok(String(v)==='23:55,23:55,23:50,09:05,13:00',`現在的時刻：取最近的 5 分鐘，最晚 23:55，不會變成今天 00:00（${v}）`);await p.ctx.close()},
  己:async()=>{
    const db=async t=>{let r=false;await s.admin(async d=>{for(const c of ['cards','issues'])for(const x of (await d.collection(c).where('deptId','==','rights').get()).docs)if(JSON.stringify(x.data()).includes(t))r=true});return r};
    const st=p=>p.evaluate(()=>({ed:editing,prog:!!progOpen,sec:curSec})),FL='#cardDetail .evf.open textarea[data-e],#cardDetail .evf.open input[data-e]';
    const issue=async(p,n,t)=>{await p.evaluate(()=>setSection('progress',{instant:true}));await sleep(500);await p.evaluate(n=>progShow(activeIssues()[n].id),n);await sleep(700);await p.locator('#cardDetail [data-edit^="i:"]').first().click();await p.waitForFunction(()=>editing);await sleep(300);
      await p.locator('#cardDetail [data-iffk="note"] button').first().click();await p.waitForSelector(FL);await p.fill(FL,t)};
    const other=p=>p.evaluate(async()=>{await setSection('live',{instant:true});const r=await startEdit('e:'+state.events.find(e=>!e.doneAt).id);if(r)cancelEdit();return r});
    const p=await s.open({dept:'rights',sub:'lv-1',role:'editor',w:412,h:915,touch:true});let native=0;p.on('dialog',d=>{native++;d.dismiss().catch(()=>{})});await sleep(500);
    await issue(p,0,'按上一頁前打的');await p.locator('.dhead .dh-home').tap();await until(()=>p.evaluate(()=>!progOpen));let v=await st(p);ok(await db('按上一頁前打的')&&!v.ed&&!v.prog&&v.sec==='progress','議題打到一半按「上一頁」：先存好，回到甘特圖');ok(await other(p),'……之後別張卡照樣能編輯');
    await issue(p,1,'換分頁前打的');await p.evaluate(()=>document.querySelector('#tabbar .tab[data-tab="live"]').click());await until(()=>p.evaluate(()=>curSec==='live'));ok(await db('換分頁前打的')&&!(await st(p)).ed,'議題打到一半換分頁：先存好');
    await issue(p,2,'按返回鍵時打的');await p.goBack().catch(()=>{});await sleep(600);ok(native===1&&await p.evaluate(f=>document.querySelector(f).value==='按返回鍵時打的',FL),'議題打到一半按手機返回鍵：瀏覽器先問，留下來字還在');
    await p.ctx.setOffline(true);await p.locator('.dhead .dh-home').tap();await until(async()=>(await dlgOn(p))||(await p.toasts()).some(t=>/失敗|沒有/.test(t)),45000);if(await dlgOn(p))await press(p,'取消|關閉|知道');await sleep(600);
    v=await st(p);ok(v.ed&&v.prog&&await p.evaluate(()=>JSON.stringify(state).includes('按返回鍵時打的')),'斷線存不成：留在那個議題、還在編輯，打的內容還在');
    await p.ctx.setOffline(false);await sleep(800);await p.locator('.dhead .dh-home').tap();await until(()=>db('按返回鍵時打的'),30000);ok(await db('按返回鍵時打的')&&await until(async()=>!(await st(p)).prog),'連回來再按「上一頁」：存好、回到甘特圖');
    ok(!p.errs.length,'手機：沒有例外'+(p.errs[0]||''));await p.ctx.close();
    const h=await s.open({dept:'rights',sub:'lv-3',w:412,h:915,touch:true});await until(()=>h.evaluate(()=>acct.ready&&!!acct.user));
    await h.evaluate(()=>openSettings());await sleep(700);await h.locator('#setOv [data-set="apply"]').tap();await h.waitForSelector('#setSub [data-acct-name]');await sleep(500);await h.locator('#setSub [data-acct-name]').tap();
    ok(await h.waitForSelector('#setSub [data-acct-name] input',{timeout:3000}).then(()=>1,()=>0),'手機帳號頁：點自己的名字可以改');await h.keyboard.type('手機改的名字');await h.keyboard.press('Enter');
    ok(await until(async()=>((await s.read('profiles/'+h.uid))||{}).displayName==='手機改的名字'),'……Enter 就存好');await h.ctx.close();
    /* 電腦 */
    const c=await s.open({dept:'rights',sub:'lv-2',role:'editor'});native=0;c.on('dialog',d=>{native++;d.accept().catch(()=>{})});await sleep(500);
    await issue(c,3,'點搜尋結果前打的');await c.evaluate(()=>{const e=state.events.find(e=>!e.doneAt);return hsGo({k:'live',id:e.id})});ok(await db('點搜尋結果前打的')&&await until(()=>c.evaluate(()=>!editing&&!!lcCur())),'議題打到一半點搜尋結果：先存好再過去');
    /* 改議題名稱（原位編輯）打到一半，連按兩下別的分頁；存不成就不換 */
    const nmGo=async t=>{await c.evaluate(()=>setSection('progress',{instant:true}));await sleep(500);await c.evaluate(()=>progShow(activeIssues()[3].id));await sleep(700);await c.locator('#cardDetail [data-iname-go]').first().click();await c.waitForSelector('#cardDetail [data-iname]');await c.fill('#cardDetail [data-iname]',t);await c.locator('#tabbar .tab[data-tab="live"]').click();await c.evaluate(()=>document.querySelector('#tabbar .tab[data-tab="live"]').click())};
    await nmGo('換分頁前改的議題名稱');await until(()=>c.evaluate(()=>curSec==='live'));ok(await db('換分頁前改的議題名稱')&&!(await st(c)).ed,'改議題名稱到一半換分頁：先存好');
    await c.evaluate(()=>{const o=BoardStoreWrite.saveDept;BoardStoreWrite.saveDept=async()=>{await new Promise(r=>setTimeout(r,700));BoardStoreWrite.saveDept=o;throw Object.assign(new Error('x'),{code:'unavailable'})}});
    await nmGo('存不進去的議題名稱');await until(()=>dlgOn(c),8000);await press(c,'取消|關閉|知道');await sleep(500);v=await st(c);ok(v.ed&&v.sec==='progress'&&v.prog&&await c.evaluate(()=>JSON.stringify(state).includes('存不進去的議題名稱')),`連按兩下、結果存不進去：留在那個議題，改的名稱還在（${JSON.stringify(v)}）`);
    await c.evaluate(()=>{cancelEdit();setSection('live',{instant:true})});await sleep(400);
    const dn=await c.evaluate(()=>doneItems().filter(x=>x.k==='e')[3].id);await c.evaluate(id=>lcShow('done',id),dn);await sleep(600);await c.evaluate(()=>[...document.querySelectorAll('.lc button')].find(b=>b.textContent.trim()==='編輯').click());await sleep(400);
    await c.locator('.lc:not(.lc-ghost) [data-iffk="name"] button').first().click();await c.fill('.lc:not(.lc-ghost) .evf.open input[data-e]','回主頁前改的名稱');await c.evaluate(()=>PageFx.leave('home.html',true));await c.waitForURL('**/home.html');
    ok((await s.read('cards/rights__'+dn)).title==='回主頁前改的名稱'&&!native,'完成的卡片改到一半回主頁：先存好才離開');ok(!c.errs.length,'電腦：沒有例外'+(c.errs[0]||''));await c.ctx.close()},

  庚:async()=>{
    const db=async(t,d='rights')=>{let r=false;await s.admin(async f=>{for(const c of ['cards','issues'])for(const x of (await f.collection(c).where('deptId','==',d).get()).docs)if(JSON.stringify(x.data()).includes(t))r=true});return r};
    const fail=(p,k,ms=500)=>p.evaluate(async([k,ms])=>{const W=await storeWriteGet(),o=W[k];W[k]=async()=>{await new Promise(r=>setTimeout(r,ms));W[k]=o;throw Object.assign(new Error('x'),{code:'unavailable'})}},[k,ms]);
    const slow=(p,ms)=>p.evaluate(async ms=>{const W=await storeWriteGet(),o=W.saveDept;W.saveDept=async(...a)=>{await new Promise(r=>setTimeout(r,ms));W.saveDept=o;return o(...a)}},ms);
    const p=await s.open({dept:'rights',sub:'kg-1',role:'editor',w:1440,h:900});let native=0;p.on('dialog',d=>{native++;d.dismiss().catch(()=>{})});await sleep(2600);
    const id=await p.evaluate(()=>state.events.filter(e=>!e.doneAt).slice(-1)[0].id),seen=()=>p.evaluate(()=>({sec:curSec,ed:editing,o:getComputedStyle(document.body).opacity}));   /* 最後一張：第一張別組同時在改 */
    const type=async t=>{await p.evaluate(id=>lcCur()||lcShow('live',id),id);await sleep(500);if(!await p.evaluate(()=>editing))await p.locator('.lc:not(.lc-ghost) [data-kpgo]').first().click();await p.waitForFunction(()=>editing&&kp);await p.keyboard.press('End');await p.keyboard.type(t,{delay:5})};
    /* 換分頁：不等存檔；沒存成就回到那張 */
    await type('換分頁時沒存成');await fail(p,'saveDept',900);await p.locator('#tabbar .tab[data-tab="progress"]').click();await sleep(400);ok((await seen()).sec==='progress','卡片改到一半換分頁：馬上換，不等存檔');
    await until(async()=>(await seen()).sec==='live');await sleep(400);let v=await seen();ok(v.sec==='live'&&v.ed&&(await p.toasts()).some(t=>/儲存失敗/.test(t))&&await p.evaluate(()=>/換分頁時沒存成/.test(JSON.stringify(state))),`……沒存成：說一聲、回到那張卡片，字還在（${JSON.stringify(v)}）`);
    /* 回主頁：沒存成就留下來，頁面不空白；存得成就離開 */
    await fail(p,'saveDept');await p.locator('.dhead .dh-home').click();await sleep(1800);v=await seen();await press(p,'取消');await sleep(500);ok(/index/.test(p.url())&&v.ed&&v.o==='1'&&!native,`沒存成時按首頁：留在那張卡片、頁面沒有變空白、瀏覽器沒有問（${JSON.stringify(v)}）`);
    /* 按過「先關掉」、還在存：再按一次看得到還在等 */
    await slow(p,2500);await p.locator('.dhead .dh-home').click();await sleep(300);await p.evaluate(()=>document.querySelector('#busy .busy-x').click());const off=await p.evaluate(()=>document.querySelector('#busy').classList.contains('on'));await p.locator('.dhead .dh-home').click();
    ok(!off&&await p.evaluate(()=>document.querySelector('#busy').classList.contains('on')),'很慢時按「先關掉」再按首頁：「儲存中…」再出現');await until(()=>/home/.test(p.url()),30000);ok(/home/.test(p.url())&&!native&&await db('換分頁時沒存成'),'……存好就離開');
    /* 瀏覽器問要不要離開、選留下來：頁面還原 */
    await p.goto(`${s.BASE}/index.html?d=rights`);await p.mine();await sleep(2600);await slow(p,2500);await type('留下來');await p.evaluate(()=>{kpCommit();PageFx.leave('home.html',true,true)});await until(()=>native>0);await sleep(900);v=await seen();ok(native===1&&v.o==='1','瀏覽器問要不要離開、選留下來：頁面還看得到');await until(()=>db('留下來'));ok(!p.errs.length,'部門頁：沒有例外'+(p.errs[0]||''));await p.ctx.close();
    /* 活動部：改專案名稱到一半按「進入專案頁」 */
    const e=await s.open({dept:'events',sub:'kg-2',role:'admin',w:1440,h:900});native=0;e.on('dialog',d=>{native++;d.dismiss().catch(()=>{})});await sleep(2600);
    await e.evaluate(()=>setSection('progress',{instant:true}));await sleep(500);await e.locator('#addIssue').click();await e.waitForSelector('#cardDetail [data-iname]');await sleep(500);await e.fill('#cardDetail [data-iname]','新專案庚');await e.keyboard.press('Enter');await until(()=>db('新專案庚','events'));await until(()=>e.evaluate(()=>!fsRun&&!fsNext&&!editing));await sleep(400);
    await e.locator('#cardDetail [data-iname-go]').first().click();await e.waitForSelector('#cardDetail [data-iname]');await e.fill('#cardDetail [data-iname]','改名庚');await slow(e,600);await e.locator('#cardDetail [data-projgo]').first().click();await until(()=>/proj=/.test(e.url())||native>0);
    ok(/proj=/.test(e.url())&&!native&&await db('改名庚','events'),'改專案名稱到一半按「進入專案頁」：存好再進去，瀏覽器沒有問');await e.ctx.close();
    /* 會議資料 */
    const g=await s.open({dept:'secretariat',sub:'kg-3',role:'editor',w:1440,h:900});await sleep(2600);await g.evaluate(()=>setSection('agenda',{instant:true}));await g.waitForFunction(()=>MT.depts.size&&!MT.loading);await sleep(300);await g.evaluate(()=>openAgenda('agenda'));await sleep(900);
    const T=day(20),has=async(t,d=T)=>JSON.stringify(await s.read('meetingMinutes/'+d)||{}).includes(t),draft=(p,d)=>p.evaluate(d=>{AG.doc=agDraftOf(d);AG.sel='rights';renderAgenda();agSelect('rights',true)},d);   /* 日期跟「乙」錯開，才能同時跑 */
    await draft(g,T);const ag=async t=>{await g.click('#agTx');await g.keyboard.press('Control+End');await g.keyboard.type(t,{delay:4})};
    await ag('庚先存');await g.locator('#agGo').click();await until(()=>has('庚先存'));await until(()=>g.evaluate(()=>!AG.busy));await sleep(500);await ag('馬上按');await g.locator('#agGo').click();await until(()=>has('馬上按'));await until(()=>g.evaluate(()=>!AG.busy));
    ok(!await g.evaluate(()=>agAsks()),'會議資料打完馬上按「儲存」：存好就不再問');
    await fail(g,'saveAgenda',100);await ag('訊號差');await sleep(1500);ok(!await has('訊號差')&&/還沒存成/.test(await g.textContent('#agSt')),'沒有斷線、但沒存成：狀態列照實寫');ok(await until(()=>has('訊號差'),9000)&&await until(()=>g.evaluate(()=>!AG.mod)),'……過幾秒自己再存');
    /* 草稿打了字、關掉那一頁，別人先存了同一天：重新打開，兩邊打的都在 */
    const g2=await s.open({dept:'secretariat',sub:'kg-4',role:'editor'});await g2.evaluate(()=>setSection('agenda',{instant:true}));await g2.waitForFunction(()=>MT.depts.size&&!MT.loading);await sleep(300);await g2.evaluate(()=>openAgenda('agenda'));await sleep(700);
    for(const [d,told] of [[day(21),false],[day(22),true]]){
      await draft(g,d);await ag('草稿裡先打的');await g.evaluate(()=>closeAgenda(true));await sleep(400);
      await g2.evaluate(async d=>{AG.doc=agDraftOf(d);renderAgenda();agItemOf('marketing').text='別人先存的';agItemOf('marketing').auto=false;await agSaveDoc(false)},d);await until(()=>has('別人先存的',d));
      if(told)await g.evaluate(a=>agPut(a),(await s.read('meetingMinutes/'+d)).agenda);   /* 這一頁已經知道別人存了 */
      await g.evaluate(()=>openAgenda('agenda'));const both=()=>g.evaluate(()=>agItemOf('rights').text.includes('草稿裡先打的')&&agItemOf('marketing').text==='別人先存的');
      ok(await until(both,8000),`草稿關掉、別人先存了同一天${told?'（這一頁已經讀到）':''}：重新打開，兩邊打的都在`);ok(await until(async()=>await has('草稿裡先打的',d)&&await has('別人先存的',d),8000),'……也都存進去')}
    await g2.ctx.close();
    ok(!g.errs.length,'會議資料：沒有例外'+(g.errs[0]||''));await g.ctx.close()},
  辛:async()=>{
    const dept='affairs';   /* 別組沒有用到的部門 */
    await s.admin(async d=>{const x=(await d.collection('cards').where('deptId','==','rights').where('state','==','open').limit(1).get()).docs[0].data(),i0=(await d.collection('issues').where('deptId','==','rights').limit(1).get()).docs[0].data();
      for(let i=0;i<5;i++)await d.doc('cards/affairs__xin'+i).set({...x,deptId:dept,title:'辛卡'+i,issueId:null,timeIds:[],blocks:{id:['L0'],text:['內容'],check:[null],time:[null]},staff:[],updatedAt:TS.now()});await d.doc('issues/affairs__xini').set({...i0,deptId:dept,title:'辛議題',doneAt:null,updatedAt:TS.now()})});
    const dlg=p=>p.evaluate(()=>{const d=document.querySelector('#dlg');return d.open&&!d._fade?d.innerText.replace(/\s+/g,' '):''}),asked=(p,re)=>until(async()=>re.test(await dlg(p)),25000);
    const see=p=>p.evaluate(()=>({sec:curSec,ed:editing,card:lvOpen,dlg:document.querySelector('#dlg').open,names:state.events.map(e=>e.name),same:JSON.stringify(state)===JSON.stringify(storeFsBase.state)}));
    const calm=p=>until(()=>p.evaluate(()=>!fsRun&&!fsNext&&!kpSaving&&!lvEnding&&!editing&&!fsAsk));
    const write=async(p,id,t,hit)=>{await hit(p.locator(`#events .cp[data-cp="${id}"]`).first());await sleep(900);await hit(p.locator('.lc:not(.lc-ghost) [data-kpgo]').first());await p.waitForFunction(()=>editing&&kp);await p.keyboard.press('End');await p.keyboard.type(t)};
    /* 電腦 */
    const p=await s.open({dept,sub:'xin-1',role:'editor',w:1440,h:900}),click=l=>l.click();let native=0;p.on('dialog',d=>{native++;d.dismiss().catch(()=>{})});await sleep(2600);const tab=k=>p.locator(`#tabbar .tab[data-tab="${k}"]`).click();
    await write(p,'xin0','被刪掉',click);await s.admin(d=>d.doc('cards/affairs__xin0').delete());await tab('progress');ok(await asked(p,/已經被別人刪掉.*還沒存進去的修改會不見.*重新載入/),'卡片被別人刪掉、換分頁：問要不要重新載入（'+await dlg(p)+'）');
    await press(p,'取消');await sleep(700);let v=await see(p);ok(!v.ed&&v.sec==='live'&&v.card==='xin0'&&v.names.includes('辛卡0被刪掉')&&await p.evaluate(()=>document.querySelector('.lc[data-ev="xin0"] .kp-st').dataset.st==='fail'),'……按「取消」：回到那張卡片，字還在、標著沒存成（'+JSON.stringify(v)+'）');
    await p.locator('.lc:not(.lc-ghost) [data-kpgo]').first().click();await p.waitForFunction(()=>editing&&kp);await p.keyboard.press('End');await p.keyboard.type('又改');await tab('progress');await asked(p,/重新載入/);await press(p,'重新載入');await calm(p);v=await see(p);ok(!v.ed&&v.sec==='progress'&&!v.names.some(n=>/辛卡0/.test(n))&&v.same,'……選「重新載入」：留在要去的那一頁，那張不在了');
    await tab('live');await sleep(600);await write(p,'xin1','沒網路',click);await p.ctx.setOffline(true);await tab('progress');await until(()=>p.evaluate(()=>editing&&curSec==='live'&&!fsRun),25000);v=await see(p);ok(v.ed&&!v.dlg&&v.card==='xin1','沒有網路第一次：回到那張卡片，不跳視窗');
    await p.locator('#events .cp[data-cp="xin2"]').first().click();ok(await asked(p,/沒有連上網路.*放棄修改/),'……第二次（點別張）：問要不要放棄（'+await dlg(p)+'）');await press(p,'放棄');await calm(p);await sleep(500);v=await see(p);
    ok(!v.ed&&v.card==='xin2'&&v.names.includes('辛卡1')&&v.same,'……選「放棄修改」：沒有網路也回到改之前的樣子，並打開剛才點的那一張');
    /* 沒在編輯時改的（報告標記）：一樣放得掉 */
    await p.evaluate(()=>{const e=state.events.find(e=>e.id==='xin2');settingSave(()=>{e.report=!e.report},'x')});await asked(p,/放棄修改/);await press(p,'放棄');await calm(p);ok((await see(p)).same,'報告標記沒存成、選「放棄修改」：回到上次讀到的樣子');
    await p.evaluate(()=>{const e=state.events.find(e=>e.id==='xin2');settingSave(()=>{e.report=!e.report},'x')});await p.locator('.dhead .dh-home').click();await asked(p,/放棄修改/);await press(p,'取消');await sleep(1200);v=await see(p);ok(/index/.test(p.url())&&!v.same&&!native,'……還在存就按首頁、選「取消」：留在這一頁，修改還在');
    await p.evaluate(()=>{fsPersist('')});await asked(p,/放棄修改/);await press(p,'放棄');await calm(p);await p.ctx.setOffline(false);await until(()=>p.evaluate(()=>canEdit()));
    /* 議題 */
    const iid=await p.evaluate(()=>activeIssues()[0].id),name=await p.evaluate(()=>activeIssues()[0].title);await p.evaluate(()=>setSection('progress',{instant:true}));await sleep(600);await p.evaluate(id=>progShow(id),iid);await sleep(900);
    await p.locator('#cardDetail [data-iname-go]').first().click();await p.waitForSelector('#cardDetail [data-iname]');await p.fill('#cardDetail [data-iname]','議題沒網路');await p.ctx.setOffline(true);await tab('live');await asked(p,/放棄修改/);await press(p,'放棄');await calm(p);v=await see(p);
    ok(!v.ed&&v.sec==='live'&&await p.evaluate(([i,n])=>state.issues.find(x=>x.id===i).title===n,[iid,name]),'議題沒有網路：選「放棄修改」就到要去的那一頁');
    await p.ctx.setOffline(false);await sleep(500);
    /* 權限被拿掉、問的時候又斷線：重新載入讀不到，再給一次「放棄修改」；然後回主頁 */
    await write(p,'xin3','沒權限',click);const role=await s.read('roles/'+p.uid);await s.admin(d=>d.doc('roles/'+p.uid).set({...role,depts:{},rev:2,updatedAt:TS.now()}));await sleep(900);await p.locator('.dhead .dh-home').click();ok(await asked(p,/沒有權限.*重新載入/),'權限被拿掉、按首頁：問要不要重新載入');
    await p.ctx.setOffline(true);await press(p,'重新載入');ok(await asked(p,/讀不到最新.*放棄修改/),'……這時沒有網路：改問要不要放棄修改');await p.ctx.setOffline(false);await press(p,'放棄');await until(()=>/home/.test(p.url()));ok(/home/.test(p.url())&&!native,'……選了就回主頁，瀏覽器沒有再問');ok(!p.errs.length,'電腦：沒有例外 '+p.errs.slice(0,2));await p.ctx.close();
    /* 手機：返回鍵、新增的卡片 */
    const m=await s.open({dept,sub:'xin-2',role:'editor',w:412,h:915,touch:true}),tap=l=>l.tap();await sleep(2600);await write(m,'xin4','手機',tap);await m.ctx.setOffline(true);
    await m.goBack();await until(()=>m.evaluate(()=>editing&&!!document.querySelector('.lc.full:not(.lc-ghost)')),25000);await sleep(500);await m.goBack();ok(await asked(m,/放棄修改/),'手機、沒有網路：返回鍵第二次就問');await press(m,'取消');await sleep(900);ok(await m.evaluate(()=>editing&&lvOpen==='xin4'&&!!document.querySelector('.lc.full:not(.lc-ghost)')&&history.state.bl==='card'),'……按「取消」：卡片又打開、返回鍵照樣管用');
    await m.goBack();await asked(m,/放棄修改/);await press(m,'放棄');await calm(m);await sleep(500);v=await see(m);ok(!v.ed&&!v.card&&v.same&&/index/.test(m.url())&&await m.evaluate(()=>!Back.depth()&&!(history.state&&history.state.bl)),'……放棄：回到清單，沒有多出來的返回紀錄');
    await m.ctx.setOffline(false);await until(()=>m.evaluate(()=>canEdit()));const n0=await m.evaluate(()=>state.events.length);await m.locator('#addEvent').tap();await sleep(400);await m.locator('[data-fabadd="text"]').tap();await m.waitForFunction(()=>editing&&kp);await sleep(500);await m.evaluate(()=>{const f=document.querySelector('.lc-ed [data-kptitle]');f.focus();f.select()});await m.keyboard.type('手機新卡');await m.ctx.setOffline(true);
    await m.goBack();await until(()=>m.evaluate(()=>editing&&kpSt&&kpSt.st==='fail'),25000);await sleep(500);await m.locator('.lc.full:not(.lc-ghost) [data-lcback]').tap();await asked(m,/放棄修改/);await press(m,'放棄');await calm(m);await sleep(500);
    ok(await m.evaluate(n=>state.events.length===n&&!lvOpen&&!Back.depth()&&!(history.state&&history.state.bl),n0),'新增的卡片：放棄就不留，返回紀錄也清掉');ok(!m.errs.length,'手機：沒有例外 '+m.errs.slice(0,2));await m.ctx.close();
    /* 每週報告的「七天前勾著哪些」剛好在離開的動畫裡讀到：不再自己存一次 */
    const w=await s.open({dept,sub:'xin-3',role:'editor',w:1440,h:900});native=0;w.on('dialog',d=>{native++;d.dismiss().catch(()=>{})});await sleep(2600);
    await w.evaluate(async()=>{const W=await storeWriteGet(),sd=W.saveDept,k=BoardFirestore.weekKeep;let open;const gate=new Promise(r=>open=r);BoardFirestore.weekKeep=(...a)=>gate.then(()=>k(...a));W.saveDept=(...a)=>{if(window.__t)sessionStorage.__late=1;return sd(...a)};WKB.day='';WKB.base=null;WKB.busy=false;WKB.bad=0;if(!state.weeks.some(x=>wkLive(x)&&wkStart(x.date)===repWeek()))state.weeks.push({id:uid('wauto'),date:repWeek(),text:'x',auto:true});
      renderWeek();const o=Element.prototype.animate;Element.prototype.animate=function(...a){if(this===document.body&&!window.__t){window.__t=1;setTimeout(open,120)}return o.apply(this,a)}});
    await write(w,'xin2','週報',click);await w.locator('.dhead .dh-home').click();await until(()=>/home/.test(w.url())||native>0,15000);ok(/home/.test(w.url())&&!native&&await w.evaluate(()=>!sessionStorage.__late),'離開的動畫裡才讀到「七天前勾著哪些」：不再存一次，瀏覽器不會問');ok(JSON.stringify(await s.read('cards/affairs__xin2')).includes('週報'),'……剛才改的有存');await w.ctx.close()}};
  const run=[...ONLY].filter(k=>J[k]);
  await Promise.all(run.map(k=>J[k]().catch(e=>ok(false,`${k} 組中斷：${e.message.split('\n')[0]}`))));
  await s.close();done();
})().catch(e=>{console.error(e);process.exit(1)});
