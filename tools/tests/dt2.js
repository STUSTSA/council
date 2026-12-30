/* dt2：打日期變成的時間標記，Firestore 模式（2026-12-30；live.js「打日期就是時間標記」、store-write.js）。要模擬器：見 emu.js。
   一張 40 行都是日期的卡片按時鐘一次轉完、離開：40 筆時間事件都存進去、另一台看得到；「復原」（時間事件分批刪）後一筆不留、文字全回來；
   兩台同時編輯同一張：一台打日期、另一台改名稱，兩邊的都在；轉出來的日期出現在行事曆。日期都用今年之後的，哪天跑都一樣 */
const {start,score,sleep}=require('./emu.js');const {ok,done}=score();
(async()=>{
  const s=await start({seed:true}),D='rights',Y=new Date().getFullYear()+1;
  const a=await s.open({dept:D,role:'editor',sub:'dta'});
  const T=Array.from({length:40},(_,i)=>`${Y}/${1+i%12}/${1+i%28} 第${i+1}件`);
  await a.evaluate(async([T])=>{const f=(id,name,ls)=>{const ev={id,name,desc:'',blocks:ls.map((x,i)=>({id:id+'L'+i,text:x,check:null,timeId:null})),createdAt:today(),staff:[],links:[],times:[],round:1,touched:[],issueId:null};ev.desc=StoreMap.descOf(ev.blocks);evTouch(ev);state.events.push(ev)};
    f('many','四十個日期',T);f('two','兩個人改',['說明']);const r=await fsPersist('',{quiet:true});if(!r)throw Error(fsLastErr);render()},[T]);
  const b=await s.open({dept:D,role:'editor',sub:'dtb'});await sleep(800);   /* 有了卡片才開第二台 */
  const again=()=>b.evaluate(()=>storeFsLoad(true).then(storeFsUse)).then(()=>sleep(300));
  const evs=async id=>{let n;await s.admin(async d=>{n=(await d.collection('events').get()).docs.filter(x=>x.data().cardId===`${D}__${id}`).map(x=>({...x.data(),id:x.id}))});return n},card=id=>s.read(`cards/${D}__${id}`);
  const cur=(p,id)=>p.evaluate(id=>{const e=state.events.find(x=>x.id===id);return {name:e.name,b:e.blocks.map(b=>(b.timeId?'@':'')+b.text),t:e.times.length}},id);
  const open=async(p,id)=>{await p.click(`#events .cp[data-cp="${id}"]`);await sleep(900)};
  const leave=async p=>{await p.mouse.click(500,30);await p.waitForFunction(()=>!editing&&!kpBusy(),null,{timeout:60000});await sleep(600)};
  const st=p=>p.$eval('#evDetail .kp-st',e=>e.textContent.trim()).catch(()=>'');
  await open(a,'many');await a.click('#evDetail [data-lctool="time"]');await sleep(900);
  let t0=Date.now(),m=await st(a);await leave(a);
  let E=await evs('many'),c=await card('many'),x=await cur(a,'many');
  ok(m==='40 行變成時間標記'&&E.length===40&&c.timeIds.length===40&&x.t===40&&x.b.every(v=>v.startsWith('@第')),`40 行一次轉、存進去 ${E.length} 筆（${m}；${Date.now()-t0} 毫秒；${await st(a)}）`);
  await again();x=await cur(b,'many');ok(x.t===40&&x.b.every(v=>v.startsWith('@第')),'另一台看得到 40 筆');
  await a.click('#evDetail [data-kpundo]');await a.waitForFunction(()=>!editing&&!kpBusy(),null,{timeout:90000});await sleep(800);
  E=await evs('many');c=await card('many');x=await cur(a,'many');
  ok(E.length===0&&c.timeIds.length===0&&JSON.stringify(x.b)===JSON.stringify(T),`復原：時間事件剩 ${E.length} 筆、文字${JSON.stringify(x.b)===JSON.stringify(T)?'全':'沒有全'}回來 ${await st(a)}`);
  await again();x=await cur(b,'many');ok(x.t===0&&JSON.stringify(x.b)===JSON.stringify(T),'另一台也變回來');
  /* 存到一半頁面被關掉（手機滑掉 App）：每一行不是時間行、就是字裡還寫著日期 */
  const half=async(p,id,go,what)=>{const v0=(await card(id)).version,cdp=await p.ctx.newCDPSession(p);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:300,downloadThroughput:-1,uploadThroughput:-1});
    await go();let c;for(let i=0;i<400;i++){c=await card(id);if(c.version>v0)break;await sleep(20)}await p.ctx.close();await sleep(900);c=await card(id);
    const has=new Set((await evs(id)).map(x=>x.id)),bad=c.blocks.text.filter((t,i)=>!(c.blocks.time[i]?has.has(c.blocks.time[i]):t.includes(`${Y}/`)));
    ok(c.version>v0&&!bad.length,`${what}：第 ${v0} 版之後停在第 ${c.version} 版，時間事件 ${has.size} 筆，少掉日期的 ${bad.length} 行${bad.length?'（'+bad.slice(0,3).join('、')+'）':''}`);return has.size};
  {const p=await s.open({dept:D,role:'editor',sub:'dtc'});await open(p,'many');await p.click('#evDetail [data-lctool="time"]');await sleep(600);
    const n=await half(p,'many',()=>p.mouse.click(500,30),'轉好、存到一半關掉');console.log('     寫進去的時間事件',n);
    const q=await s.open({dept:D,role:'editor',sub:'dtc'});await open(q,'many');await q.click('#evDetail [data-lctool="time"]');await sleep(600);await leave(q);
    let x=await cur(q,'many'),e=await evs('many');ok(x.t===40&&e.length===40&&x.b.every(v=>v.startsWith('@第')),`再打開按一次時鐘：40 行都轉好、沒有重複（${x.t}／${e.length}）`);
    await half(q,'many',()=>q.click('#evDetail [data-kpundo]'),'復原到一半關掉')}
  /* 兩台都轉同一行：各按各的時鐘，存得進去、只有一筆；一台還在同一行加字也一樣 */
  await again();await b.evaluate(async Y=>{const mk=(id,ls)=>{const ev={id,name:id,desc:'',blocks:ls.map((x,i)=>({id:id+'L'+i,text:x,check:null,timeId:null})),createdAt:today(),staff:[],links:[],times:[],round:1,touched:[],issueId:null};ev.desc=StoreMap.descOf(ev.blocks);evTouch(ev);state.events.push(ev)};
    mk('same',['說明',`${Y}/5/6 開會`,`${Y}/5/7 交件`]);mk('both',['說明',`${Y}/6/6 開會`,'尾巴']);if(!await fsPersist('',{quiet:true}))throw Error(fsLastErr);render()},Y);
  await a.evaluate(()=>storeFsLoad(true).then(storeFsUse).then(()=>render()));await sleep(500);
  await Promise.all([open(a,'same'),open(b,'same')]);await Promise.all([a,b].map(p=>p.click('#evDetail [data-lctool="time"]')));await sleep(600);await leave(b);await leave(a);
  {const x=await cur(a,'same'),e=await evs('same');ok(x.t===2&&e.length===2&&x.b.join()==='說明,@開會,@交件'&&!(await a.evaluate(()=>fsDlgOpen())),`兩台都按時鐘：存好、各一筆 ${x.b}（${await st(a)}）`)}
  await Promise.all([open(a,'both'),open(b,'both')]);
  for(const [p,t] of [[a,'（地點未定）'],[b,'（圖書館）']]){await p.click('#evDetail .lns [data-kpgo]');await sleep(400);await p.keyboard.press('Control+Home');await p.keyboard.press('ArrowDown');await p.keyboard.press('End');await p.keyboard.type(t)}
  await a.keyboard.press('Control+End');await a.keyboard.type('典禮');await leave(b);await leave(a);
  {const x=await cur(a,'both'),e=await evs('both');ok(x.b.join()===`說明,@開會（圖書館）,${Y}/06/06 開會（地點未定）,尾巴典禮`&&e.length===1&&!(await a.evaluate(()=>fsDlgOpen())),`兩台都在同一行加字：兩邊的字都在、日期也在 ${x.b.join('／')}`)}
  /* 只有離開時才轉的「復原」 */
  await open(a,'two');await a.click('#evDetail .lns [data-kpgo]');await sleep(500);await a.keyboard.press('End');await a.keyboard.press('Enter');await a.keyboard.type(`${Y}/5/5 交件`);
  await open(b,'two');await b.click('#evDetail .lc-title');await sleep(500);await b.keyboard.press('End');await b.keyboard.type('加一');await leave(b);
  await leave(a);m=await st(a);x=await cur(a,'two');c=await card('two');E=await evs('two');
  ok(x.name==='兩個人改加一'&&c.title==='兩個人改加一'&&x.b.join()==='說明,@交件'&&E.length===1&&E[0].startRaw===`${Y}-05-05`,`兩台同時改：名稱是另一台的、日期照樣轉（${m}）${JSON.stringify(x)}`);
  await a.evaluate(()=>setSection('cal'));await sleep(1500);
  ok(await a.evaluate(d=>notiMine().some(x=>x.date===d&&x.title==='交件'),`${Y}-05-05`).catch(e=>e.message),'行事曆那一天有「交件」');
  ok(!a.errs.length&&!b.errs.length,'沒有程式錯誤 '+[...a.errs,...b.errs].join('；'));
  await s.close();done();process.exit();
})().catch(e=>{console.error(e);process.exit(1)});
