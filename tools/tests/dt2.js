/* dt2：打日期變成的時間標記，Firestore 模式（2026-12-30；live.js「打日期就是時間標記」、store-write.js）。要模擬器：見 emu.js。
   一張 40 行都是日期的卡片按時鐘一次轉完、離開：40 筆時間事件都存進去、另一台看得到；「復原」（時間事件分批刪）後一筆不留、文字全回來；
   兩台同時編輯同一張：一台打日期、另一台改名稱，兩邊的都在；別人動過那幾行之後才按「復原」，別人動的都在；存到一半時別人改了時間那一列，接著存完也都在；轉出來的日期出現在行事曆。日期都用今年之後的，哪天跑都一樣 */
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
  /* 甲轉好存好，乙才動那幾行（只改時刻地點、加字、打勾、沒動），甲這時按「復原」：乙動過的那幾行照乙的，沒動的變回文字；沒有不連著行的時間 */
  await a.evaluate(async Y=>{const id='undo',ev={id,name:'復原',desc:'',blocks:['說明',`${Y}/7/1 開會`,`${Y}/7/2 交件`,`${Y}/7/3 典禮`,`${Y}/7/4 檢討`].map((x,i)=>({id:id+'L'+i,text:x,check:null,timeId:null})),createdAt:today(),staff:[],links:[],times:[],round:1,touched:[],issueId:null};ev.desc=StoreMap.descOf(ev.blocks);evTouch(ev);state.events.push(ev);if(!await fsPersist('',{quiet:true}))throw Error(fsLastErr);render()},Y);
  await open(a,'undo');await a.click('#evDetail [data-lctool="time"]');await sleep(600);await leave(a);await again();
  for(const how of ['只改時刻、地點','加字、打勾']){const r=await b.evaluate(async how=>{const e=state.events.find(x=>x.id==='undo'),at=i=>e.times.find(t=>t.id===e.blocks[i].timeId);
      if(how==='只改時刻、地點'){at(1).start+='T16:50';at(1).place='圖書館'}else{e.blocks[2].text=at(2).label='交件（乙）';e.blocks[3].check=true;e.desc=StoreMap.descOf(e.blocks)}return fsPersist('',{quiet:true})},how);ok(r,`乙${how}：存好`)}
  await a.click('#evDetail [data-kpundo]');await a.waitForFunction(()=>!editing&&!kpBusy(),null,{timeout:60000});await sleep(600);
  {const x=await cur(a,'undo'),e=await evs('undo'),c=await card('undo'),t=e.find(v=>v.label==='開會')||{};
    ok(x.b.join()===`說明,@開會,@交件（乙）,@典禮,${Y}/7/4 檢討`&&c.blocks.check[3]===true&&e.length===3&&e.every(v=>c.blocks.time.includes(v.id))&&t.startRaw===`${Y}-07-01T16:50`&&t.place==='圖書館',`別人動過之後才按復原 ${x.b.join('／')}（時間 ${e.length} 筆，開會 ${t.startRaw} ${t.place}）`)}
  /* 轉到一半（帶日期的字、時間另外一列）時別人改了那一列：接著存完，那一列改的要在那一行上 */
  {const pair=c=>c.blocks.text.map((t,i)=>c.blocks.time[i]?'@'+t:t),mk=(p,id,n,half)=>p.evaluate(async([id,n,half,Y])=>{const L=Array.from({length:n},(_,i)=>`${Y}/8/${i+1} 事${i+1}`),ev={id,name:id,desc:'',blocks:L.map((x,i)=>({id:id+'L'+i,text:x,check:null,timeId:null})),createdAt:today(),staff:[],links:[],times:half?L.map((x,i)=>({id:`t${id}_${id}L${i}`,label:'事'+(i+1),start:`${Y}-08-0${i+1}`,end:'',place:'',toIssue:false})):[],round:1,touched:[],issueId:null};ev.desc=StoreMap.descOf(ev.blocks);evTouch(ev);state.events.push(ev);if(!await fsPersist('',{quiet:true}))throw Error(fsLastErr);render()},[id,n,half,Y]);
    const far=(id,i,o)=>s.admin(async d=>{const r=d.doc(`events/${D}__t${id}_${id}L${i}`),x=(await r.get()).data();await r.update({...o,rev:x.rev+1,updatedAt:new Date()})});
    const same=async(id,want,what)=>{const c=await card(id),e=await evs(id),bad=c.blocks.text.filter((t,i)=>(e.find(v=>v.id===c.blocks.time[i])||{}).label!==t);ok(pair(c).join()===want&&!bad.length&&e.length===c.blocks.time.length,`${what}：${pair(c).join('／')}（名稱對不上的 ${bad.length} 行、時間 ${e.length} 筆）`);return e};
    await mk(a,'mid',3,true);await open(a,'mid');await a.click('#evDetail [data-lctool="time"]');await sleep(600);
    await a.exposeFunction('dtFar',async()=>{await far('mid',0,{label:'事1（乙）'});await far('mid',1,{startRaw:`${Y}-08-02T09:30`,place:'圖書館'})});
    await a.evaluate(async()=>{const W=await storeWriteGet(),f=W.saveDept;W.saveDept=async(...x)=>{W.saveDept=f;await dtFar();return f(...x)}});   /* 剛好在存的那一刻 */
    await leave(a);const e=await same('mid','@事1（乙）,@事2,@事3','存到一半的卡片接著轉，別人剛好改了那一列'),t=e.find(v=>v.label==='事2');ok(t.startRaw===`${Y}-08-02T09:30`&&t.place==='圖書館',`　別人改的時刻、地點也在（${t.startRaw} ${t.place}）`);
    const p=await s.open({dept:D,role:'editor',sub:'dte'});await mk(p,'slow',5,false);await open(p,'slow');await p.click('#evDetail [data-lctool="time"]');await sleep(600);
    const cdp=await p.ctx.newCDPSession(p);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:900,downloadThroughput:-1,uploadThroughput:-1});
    await p.mouse.click(500,30);for(let i=0;i<600&&(await evs('slow')).length<3;i++)await sleep(20);const mid=pair(await card('slow'));await far('slow',1,{label:'事2（乙）'});
    await p.waitForFunction(()=>!editing&&!kpBusy(),null,{timeout:60000});await sleep(1500);
    ok(mid.every(x=>x.startsWith(`${Y}/08/`)),`一次轉五行、還沒連起來時 ${mid[1]}`);await same('slow','@事1,@事2（乙）,@事3,@事4,@事5','這時別人改了一列的名稱');await p.ctx.close()}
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
