/* mtf1：會長室「秘書處會議編輯」的開關，與寫入的保護（Firestore＋Auth 模擬器，emu.js）。
   秘書處那塊編輯面板 2026-12-06 起不在畫面上、2026-12-27 連程式一起拿掉；開關、store-write.js 的 saveMeeting 與資料庫規則還在，這支看它們有沒有守住。
   1 開關：總管理員可以切，寫 grants/meetingEdit（到期＝今天結束）與紀錄；會長室管理員的是停用的
   2 開放中：秘書處改得到標了報告的卡片的名稱、內容、地點（多一版、作者是秘書處），專員改不了（畫面的寫入與直接寫都擋）
   3 關閉後：寫不進去
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/mtf1.js" */
const E=require('./emu.js');const {ok,done}=E.score(),{until}=E;
(async()=>{
  const s=await E.start(),oid=x=>x.split('__').slice(1).join('__');let A,T;
  await s.admin(async d=>{const cs=(await d.collection('cards').where('deptId','==','rights').get()).docs,c=cs.find(c=>c.data().state==='open'&&(c.data().timeIds||[]).length);
    A=c.id;T=c.data().timeIds[0];await c.ref.update({report:true,staff:['uidA']})});
  const sw=p=>p.evaluate(()=>[document.querySelector('#grantSw').getAttribute('aria-checked')==='true',document.querySelector('#grantSw').disabled,grantBusy]);
  const flip=async(p,on)=>{await p.evaluate(()=>setSection('live',{instant:true}));await p.click('#grantSw');return until(async()=>{const [v,,b]=await sw(p);return v===on&&!b})};

  /* 1 開關 */
  const boss=await s.open({dept:'president',role:'super'});
  ok(!(await sw(boss))[0]&&!(await sw(boss))[1],'總管理員：開關可以切，一開始是關的');
  ok(await flip(boss,true),'切成開放');
  const g=await s.read('grants/meetingEdit'),a=await s.read(`auditLogs/grants_meetingEdit_${g.rev}`),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(new Date());
  ok(g.until.toMillis()===Date.parse(day+'T00:00:00+08:00')+864e5&&g.updatedBy===boss.uid&&a&&a.action==='open'&&a.actor===boss.uid,'到期＝今天結束、留下開放的紀錄');
  ok(await boss.evaluate(()=>/今天開放中/.test(document.querySelector('#grantSt').textContent)),'狀態寫「今天開放中」');
  const pa=await s.open({dept:'president',role:'admin'});ok((await sw(pa))[1],'會長室管理員：開關停用（規則只允許總管理員）');

  /* 2 開放中 */
  const sec=await s.open({dept:'secretariat',role:'editor'}),before=await s.read('cards/'+A);
  const put=ch=>sec.evaluate(async([id,tid,ch])=>{const r=await storeDeptFull('rights',true),st=normalize(r.data),n=JSON.parse(JSON.stringify(st)),e=n.events.find(e=>e.id===id);
    if(ch.name)e.name=ch.name;if(ch.line)e.desc+='\n'+ch.line;if(ch.staff)e.staff=ch.staff;if(ch.place)e.times.find(t=>t.id===tid).place=ch.place;
    try{await (await storeWriteGet()).saveMeeting(CFG.firebase,'rights',{src:r.src,orig:r.orig,state:st},n);return 'ok'}catch(x){return x.code}},[oid(A),oid(T),ch]);
  const r1=await put({name:'秘書處改的名稱',line:'秘書處加的一行',place:'學生會辦公室'}),c=await s.read('cards/'+A),ev=await s.read('events/'+T),v=await s.read(`cards/${A}/versions/${c.version}`);
  ok(r1==='ok'&&c.title==='秘書處改的名稱'&&[c,v].every(x=>x&&x.blocks.text.includes('秘書處加的一行'))&&c.version===before.version+1&&ev.place==='學生會辦公室',`改名稱、內容、地點寫得進去（${r1}，第 ${before.version}→${c.version} 版）`);
  ok(v&&v.by===sec.uid&&JSON.stringify([c.staff,c.timeIds,c.touched])===JSON.stringify([before.staff,before.timeIds,before.touched]),'新的一版作者是秘書處；專員、時間、更新紀錄不變');
  const r2=await put({staff:['secUid']}),r3=await sec.evaluate(async a=>{const {fb}=await import('/core/js/fb-app.js'),F=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js');
    try{await F.updateDoc(F.doc(fb(CFG.firebase).db,'cards',a),{staff:['secUid'],updatedAt:F.serverTimestamp(),updatedBy:acct.user.uid});return 'ok'}catch(e){return e.code}},A);
  ok(r2==='meeting-field'&&r3==='permission-denied'&&JSON.stringify((await s.read('cards/'+A)).staff)===JSON.stringify(before.staff),`專員改不了（${r2}、${r3}）`);

  /* 3 關閉後 */
  ok(await flip(boss,false),'切成關閉');
  const g2=await s.read('grants/meetingEdit'),a2=await s.read(`auditLogs/grants_meetingEdit_${g2.rev}`);ok(g2.until.toMillis()<=Date.now()&&a2&&a2.action==='close','到期＝關閉那一刻、留下關閉的紀錄');
  const r4=await put({name:'關閉後才寫'});ok(r4==='permission-denied'&&(await s.read('cards/'+A)).title==='秘書處改的名稱',`關閉後寫不進去（${r4}）`);
  const errs=[boss,pa,sec].flatMap(p=>p.errs);ok(!errs.length,`沒有頁面錯誤（${errs.join('｜')||'無'}）`);
  await s.close();done()
})().catch(e=>{console.error(e);process.exit(1)});
