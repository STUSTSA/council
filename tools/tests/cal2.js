/* cal2：網路不穩時的日曆（2026-12-27；cal.js 的 lost／take、cal-fs.js 的 read／wake／back，docs/architecture/calendar.md 第 5 節）。模擬器共用的準備在 emu.js。
   連不上的時候 Firestore 不會報錯，會把這台裝置上剩的當成讀到了（舊的、少的、空的）：要寫出「沒有連上網路」、不能存起來、不能拿來算誰有空或蓋掉資料庫，連上了要自己跟上。
   跟正式網站一樣打開 Firestore 自己的離線快取（fb-app.js 對模擬器是關的）。連不上＝擋掉讀取用的長連線（Listen），其他請求照通：訊號弱、連太久時就是這樣。
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/cal2.js" */
const fs=require('fs'),path=require('path');const E=require('./emu.js');const {ok,done}=E.score(),{sleep,until}=E;
const day=n=>new Date(Date.now()+8*36e5+n*864e5).toISOString().slice(0,10),D1=day(1),D2=day(2),D3=day(3);
(async()=>{
  const s=await E.start({seed:false}),TS=s.TS,ts=(d,t)=>TS.fromMillis(Date.parse(`${d}T${t}:00+08:00`)),slot=(d,a,b)=>`${d.replace(/-/g,'')}${a}-${d.replace(/-/g,'')}${b}`;
  const event=(id,label,d,a,b)=>s.admin(x=>x.doc('events/affairs__'+id).set({deptId:'affairs',cardId:null,blockId:null,label,place:'',start:ts(d,a),end:ts(d,b),startRaw:`${d}T${a}`,endRaw:`${d}T${b}`,allDay:false,toIssue:false,scope:'dept',visibility:'internal',rev:1,updatedAt:TS.now(),updatedBy:'su'}));
  const mine=(u,id,title,d,a,b)=>s.admin(x=>x.doc(`personalTimes/${u}/items/${id}`).set({title,place:'',start:ts(d,a),end:ts(d,b),allDay:false,updatedAt:TS.now()}));
  const FBA=fs.readFileSync(path.resolve(__dirname,'../../core/js/fb-app.js'),'utf8').replace('if (!e) { try','if (true) { try');if(!FBA.includes('if (true) { try'))throw new Error('fb-app.js 的離線快取那一行改過了，這裡要跟著改');
  const p=await s.open({page:'home.html',sub:'gil',role:'editor',dept:'affairs',w:412,h:860,touch:true}),u=p.uid,busy=async()=>((await s.read('freeBusy/'+u))||{busy:[]}).busy;
  await s.admin(async d=>{for(const [id,n] of [[u,'周子晴'],['hua','陳怡華']]){await d.doc('profiles/'+id).set({displayName:n,updatedAt:TS.now()});await d.doc('deptMembers/affairs__'+id).set({deptId:'affairs',uid:id,role:'editor',at:TS.now()})}
    await d.doc('freeBusy/'+u).set({week:['1-09'],busy:[slot(D1,'0900','1000')],updatedAt:TS.now()});await d.doc('freeBusy/hua').set({week:['2-09'],busy:[],updatedAt:TS.now()})});
  await event('cwork','社課',D2,'10:00','11:00');await event('cfar','期末大會',day(72),'10:00','11:00');await mine(u,'p1','看牙醫',D1,'09:00','10:00');
  await p.ctx.route('**/core/js/fb-app.js*',r=>r.fulfill({contentType:'text/javascript',body:FBA}));
  const cut=()=>p.ctx.route(/Listen\/channel/,r=>r.abort('connectionreset')),mend=()=>p.ctx.unroute(/Listen\/channel/);
  const look=()=>p.evaluate(()=>({net:[...document.querySelectorAll('.cy-r .cy-none')].map(x=>x.firstChild.textContent.trim()).join('｜'),its:[...document.querySelectorAll('.cy-days .cy-it b')].map(x=>x.textContent).join(),cells:document.querySelectorAll('.cy-g .cy-c').length,wait:!!document.querySelector('.cy.wait')}));
  const show=async()=>{if(!await p.$('#hmCal')){await sleep(900);await p.click('#hmCalBtn')}await p.waitForSelector('#hmCal .cy-days, #hmCal .cy-g, #hmCal .cy-pks')},net=async ms=>{await until(async()=>/沒有連上網路/.test((await look()).net),ms||15000);return look()},calm=ms=>until(async()=>{const x=await look();return !x.net&&!x.wait},ms);
  const kept=()=>p.evaluate(()=>new Promise(r=>{const o=indexedDB.open('board-fs-cache',1);o.onsuccess=()=>{const q=o.result.transaction('c').objectStore('c').getAllKeys();q.onsuccess=()=>r(q.result.map(k=>k.split('|')).filter(k=>/^cal(ev|my|mt|inb|ppl|free)$/.test(k[2])&&!/<$/.test(k[3]||'')).map(k=>k.slice(2).join('|')).join())}}));
  /* 隔天再打開：這台裝置存的那一份早就過期了（直接清掉），Firestore 自己的離線快取還在 */
  const again=async()=>{await p.reload();await p.ready();await show()},later=async()=>{await p.evaluate(()=>new Promise(r=>{const o=indexedDB.open('board-fs-cache',1);o.onsuccess=()=>{const t=o.result.transaction('c','readwrite');t.objectStore('c').clear();t.oncomplete=r}}));await again()};

  /* 1. 連著：看過一次，再自己加一筆（沒空的紀錄跟著寫） */
  await again();await until(async()=>/看牙醫/.test((await look()).its)&&/社課/.test((await look()).its));await p.click('.cy-seg [data-k=meet]');await p.waitForSelector('[data-cypk="u:hua"]');await p.click('.cy-seg [data-k=my]');await sleep(500);
  await p.click(`[data-cynew="${D1}"]`);await p.waitForSelector('#dlg[open]');await p.fill('#dlgForm [name=title]','家教');await p.click('#dlg [data-act=ok]');await p.waitForFunction(()=>!document.querySelector('#dlg[open]'));
  ok(await until(async()=>(await busy()).length===2),`連著：自己的、部門的都看得到，加一筆後沒空的紀錄是兩段（${await busy()}）`);
  /* 2. 隔天打開，連不上；另一台手機這時加了一筆 */
  await mine(u,'p9','面試',D3,'14:00','15:00');await s.admin(async d=>{const b=((await d.doc('freeBusy/'+u).get()).data()).busy;await d.doc('freeBusy/'+u).update({busy:[...b,slot(D3,'1400','1500')],updatedAt:TS.now()})});await event('cnew','臨時加的',D2,'16:00','17:00');
  await cut();await later();const a=await net();
  ok(a.net==='沒有連上網路，看到的可能不是最新的'&&['看牙醫','家教','社課'].every(x=>a.its.includes(x)),`連不上時打開：寫「沒有連上網路」，上次看到的還在（${a.its}）`);
  await sleep(2500);ok((await busy()).includes(slot(D3,'1400','1500')),`連不上時：另一台剛加的那一段沒空沒有被舊的蓋掉（${(await busy()).length} 段）`);
  for(let i=0;i<10;i++)await p.click('[data-cy=next]');await sleep(2500);const f=await look();ok(/沒有連上網路/.test(f.net),`翻到沒看過的那一週：照樣寫「沒有連上網路」，不是安靜的空白（${f.net}）`);await p.click('[data-cy=today]');
  await p.click('.cy-seg [data-k=meet]');await p.click('[data-cypk="d:affairs"]');await p.click('.cy-go');await sleep(1500);const g=await look();
  ok(g.net==='沒有連上網路，還看不到誰有空'&&!g.cells,`連不上時約時間：不畫格子，不會每一格都像有空（${g.net}｜${g.cells} 格）`);
  ok(!await kept(),`連不上時拿到的不存在這台裝置（${await kept()||'沒有'}）`);
  /* 3. 連上了：不用按，自己跟上 */
  await mend();ok(await until(async()=>(await look()).cells===98,70000)&&await p.evaluate(([a,b])=>document.querySelector(`[data-cyc="${a}"]`).classList.contains('bz')&&document.querySelector(`[data-cyc="${b}"]`).classList.contains('bz'),[`${D3} 14:00`,`${D2} 16:00`]),'連上了：格子自己出現，另一台加的、別人加的都算進去');
  await p.click('.cy-seg [data-k=my]');ok(await until(async()=>{const x=(await look()).its;return x.includes('面試')&&x.includes('臨時加的')}),`回到「我的」：新的都在（${(await look()).its}）`);
  /* 4. 斷了一陣子、剛恢復：按「再試一次」馬上連，不用等 Firestore 自己隔一陣子再連 */
  await cut();await later();await net();await sleep(9000);await mend();const t0=Date.now();await p.click('.cy-r [data-cy=retry]').catch(()=>{});const quick=await calm(20000),ms=Date.now()-t0;ok(quick&&ms<3000,`按「再試一次」：馬上重連（${ms} 毫秒）`);
  /* 5. 開著的時候整個斷線、再恢復 */
  await p.ctx.setOffline(true);for(let i=0;i<10;i++)await p.click('[data-cy=next]');const h=await net();await p.ctx.setOffline(false);
  ok(/沒有連上網路/.test(h.net)&&await until(async()=>{const x=await look();return !x.net&&/期末大會/.test(x.its)},30000),`開著時斷線、翻到兩個多月後：先寫沒連上，恢復後那天的自己出現（${(await look()).its}）`);
  ok(!p.errs.length,'全程沒有頁面錯誤 '+p.errs.slice(0,3).join('｜'));
  await s.close();done();process.exit(process.exitCode||0);
})().catch(e=>{console.error('失敗 例外',e);process.exit(1)});
