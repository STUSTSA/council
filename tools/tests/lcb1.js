/* lcb1.js：手機新增即時回報後，左上的返回一定退得出去、打的字都在（DievE 2026-12-28：iPhone 新增卡片後按左上返回退不出去）。在模擬器裡跑（emu.js）：
   live.js 的新卡片名稱（LV_NEW、kpNew）、返回鍵的觸控保險、board.css 的 .lc-back 按的範圍
   甲 新卡片（文字／清單／時間）名稱欄是空的、沒有選取；沒動就返回＝不留、還在部門頁
   乙 打了字、注音組字中、打了又清掉（沒寫內容＝不留；有內容＝用預設名稱留下）按返回、按系統返回鍵都走得出去，字有存到伺服器；原本就有名稱的卡片清空照舊「請填名稱」
   丙 iPhone 只送觸控不送點擊時照樣退出；手機卡住、點擊晚到只算一次；手指滑開不算
   丁 螢幕鍵盤開著、收起時按得到；按的範圍補到左上角，不蓋到旁邊的鍵
   戊 網路慢：馬上退出，字之後存到
   己 電腦版：清單那一顆照樣寫著預設名稱，點外面的規則一樣
   LCB1=甲丙 只跑這幾組 */
const E=require('./emu.js');const {sleep,until}=E,{ok,done}=E.score();const G=process.env.LCB1||'甲乙丙丁戊己';
const NEW='新的即時回報',BACK='.lc.full:not(.lc-ghost) [data-lcback]';
(async()=>{
  const s=await E.start({seed:false});
  const cards=async()=>{const a=[];await s.admin(async d=>(await d.collection('cards').get()).forEach(x=>a.push(JSON.stringify(x.data()))));return a};
  const saved=(...w)=>until(async()=>(await cards()).some(c=>w.every(x=>c.includes(x))));
  const V=p=>p.evaluate(()=>({ed:editing,cur:lcCur(),bl:history.state&&history.state.bl||'',names:state.events.map(e=>e.name),here:!!document.querySelector('#events'),st:kpSt&&kpSt.msg||''}));
  const out=(p,ms=6000)=>until(async()=>{const v=await V(p);return !v.ed&&!v.cur&&!v.bl&&v.here},ms);
  const phone=async sub=>{const p=await s.open({dept:'rights',role:'editor',w:393,h:852,touch:true,sub});await until(()=>p.evaluate(()=>{const b=document.querySelector('#addEvent');return b&&!b.hidden&&canEdit()}));await sleep(1200);
    p.add=async(k='text')=>{await p.locator('#addEvent').tap();await sleep(450);await p.locator(`[data-fabadd="${k}"]`).tap();await until(()=>p.evaluate(()=>editing&&document.activeElement.dataset.kptitle!==undefined));await sleep(500)};
    p.back=()=>p.locator(BACK).tap();p.cdp=await p.ctx.newCDPSession(p);
    p.touch=(type,x,y)=>p.cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    p.mid=()=>p.evaluate(q=>{const r=document.querySelector(q).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}},BACK);return p};

  if(G.includes('甲')){const p=await phone('a');
    for(const k of ['text','check','time']){await p.add(k);
      const r=await p.evaluate(()=>{const a=document.activeElement;return {v:a.value,sel:a.selectionEnd-a.selectionStart,ph:a.placeholder,name:kpEv().name}});
      ok(r.v===''&&r.sel===0&&r.ph==='請輸入文字'&&r.name===NEW,`甲 ${k}：名稱欄空的、沒有選取，資料裡是預設名稱 ${JSON.stringify(r)}`);
      await p.back();const o=await out(p);ok(o&&!(await V(p)).names.length,`甲 ${k}：沒動就按返回＝退到清單、不留空白卡片`);await sleep(500)}
    ok(!(await cards()).length&&!p.errs.length,'甲 伺服器上也沒有空白卡片 '+p.errs.join());await p.ctx.close()}

  if(G.includes('乙')){const p=await phone('b');
    await p.add();await p.keyboard.type('乙一般');await p.back();ok(await out(p)&&await saved('乙一般'),'乙 打字中按返回：退出、存好');await sleep(400);
    await p.add();for(const x of ['ㄒ','ㄒㄧ','ㄒㄧㄣ'])await p.cdp.send('Input.imeSetComposition',{text:x,selectionStart:x.length,selectionEnd:x.length});await p.back();ok(await out(p)&&await saved('ㄒㄧㄣ'),'乙 注音組字中按返回：退出、打到一半的字也在');await sleep(400);
    for(const [n,go] of [['左上返回',()=>p.back()],['系統返回鍵',()=>p.goBack()]]){
      const n0=(await V(p)).names.length;
      await p.add();await p.keyboard.type('x');await p.keyboard.press('Backspace');await p.keyboard.press('Backspace');await go();
      ok(await out(p)&&(await V(p)).names.length===n0,`乙 ${n}：名稱清掉、沒寫內容＝退出、不留`);await sleep(400);
      await p.add();await p.keyboard.press('Space');await p.locator('.lc-ed textarea.tx').first().tap();await p.keyboard.type('內容'+n);await go();
      ok(await out(p)&&await saved(NEW,'內容'+n),`乙 ${n}：名稱沒填、寫了內容＝退出，用預設名稱存好`);await sleep(400)}
    await p.locator('#events .cp',{hasText:'乙一般'}).tap();await sleep(900);await p.locator('.lc.full [data-kpgo="title"]').tap();await sleep(500);
    await p.keyboard.press('Control+A');await p.keyboard.press('Backspace');await p.back();await sleep(900);const v=await V(p);
    ok(v.ed&&v.st==='請填名稱','乙 原本有名稱的卡片清空：照舊留在編輯、「請填名稱」 '+v.st);
    await p.keyboard.type('乙改名');await p.back();ok(await out(p)&&await saved('乙改名'),'乙 補上名稱再按返回：退出、存好');ok(!p.errs.length,'乙 沒有例外 '+p.errs.join());await p.ctx.close()}

  if(G.includes('丙')){const p=await phone('c');
    await p.evaluate(()=>{window.__drop=false;addEventListener('click',e=>{if(e.isTrusted&&window.__drop){e.preventDefault();e.stopImmediatePropagation()}},true);
      window.__jam=0;document.addEventListener('pointerup',()=>{const t=performance.now()+window.__jam;while(performance.now()<t);});
      window.__lb=0;const f=lcBack;window.lcBack=function(){window.__lb++;return f.apply(this,arguments)}});
    const n0=(await V(p)).names.length;await p.add();await p.evaluate(()=>{window.__drop=true});await p.back();ok(await out(p,4000)&&(await V(p)).names.length===n0,'丙 只有觸控、沒有點擊，沒動＝照樣退出、不留');
    await p.evaluate(()=>{window.__drop=false});await sleep(400);await p.add();await p.keyboard.type('丙沒點擊');await p.locator('.lc-ed [data-kptitle]').evaluate(a=>a.select());
    await p.evaluate(()=>{window.__drop=true});await p.back();ok(await out(p,4000)&&await saved('丙沒點擊'),'丙 只有觸控、沒有點擊，文字整段選取著＝照樣退出、存好');
    await p.evaluate(()=>{window.__drop=false});await sleep(400);
    /* 卡片退回後，返回鍵的位置底下若有膠囊不能被晚到的點擊打開 */
    await p.add();await p.keyboard.type('丙卡住');await p.evaluate(()=>{window.__jam=700;window.__lb=0});await p.back();await sleep(1800);await p.evaluate(()=>{window.__jam=0});
    ok(await out(p)&&await saved('丙卡住')&&await p.evaluate(()=>window.__lb)===1,'丙 手機卡住 0.7 秒：只退出一次、存好、沒有打開別張');await sleep(400);
    await p.add();const c=await p.mid();await p.touch('touchStart',c.x,c.y);await p.touch('touchMove',c.x+30,c.y+60);await p.touch('touchMove',c.x+60,c.y+160);await p.touch('touchEnd');await sleep(900);
    ok((await V(p)).ed,'丙 按著返回鍵滑開再放手＝不算，還在編輯');
    await p.evaluate(()=>{window.__lb=0});await p.back();const o=await out(p);await sleep(700);const n=await p.evaluate(()=>window.__lb);
    ok(o&&n===1,`丙 一般點一下：只退出一次（${n}）`);ok(!p.errs.length,'丙 沒有例外 '+p.errs.join());await p.ctx.close()}

  if(G.includes('丁')){const p=await phone('d');
    const kb=n=>p.evaluate(n=>{Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>innerHeight-n});visualViewport.dispatchEvent(new Event('resize'))},n);
    const at=(x,y)=>p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return e.closest('[data-lcback]')?'back':e.closest('.lc-nav')?'step':e.closest('[data-kptitle]')?'title':e.className||e.tagName},[x,y]);
    for(const n of [380,0]){await p.add();await kb(380);await sleep(500);if(!n){await kb(0);await sleep(500)}
      const c=await p.mid(),q=await p.evaluate(()=>{const r=s=>{const b=document.querySelector('.lc.full:not(.lc-ghost) '+s).getBoundingClientRect();return [b.x+3,b.y+3]};return {t:r('[data-kptitle]'),s:r('[data-lcstep]')}});
      const r=[await at(3,3),await at(c.x,c.y),await at(c.x,c.y+23),await at(...q.t),await at(...q.s)];
      ok(r.join()==='back,back,back,title,step',`丁 鍵盤${n?'開著':'收起後'}：左上角、鍵上、鍵的下緣都是返回，名稱與上下張照舊 ${r}`);
      await p.keyboard.type('丁'+n);await p.touch('touchStart',4,4);await p.touch('touchEnd');ok(await out(p)&&await saved('丁'+n),`丁 鍵盤${n?'開著':'收起後'}按最左上角：退出、存好`);await kb(0);await sleep(400)}
    ok(!p.errs.length,'丁 沒有例外 '+p.errs.join());await p.ctx.close()}

  if(G.includes('戊')){const p=await phone('e');
    await p.cdp.send('Network.enable');await p.cdp.send('Network.emulateNetworkConditions',{offline:false,latency:2500,downloadThroughput:8000,uploadThroughput:8000});
    await p.add();await p.keyboard.type('戊慢慢存');const t=Date.now();await p.back();const o=await out(p,3000);ok(o,`戊 網路慢：${Date.now()-t} 毫秒就退出`);
    ok(await until(async()=>(await cards()).some(c=>c.includes('戊慢慢存')),40000),'戊 之後有存到伺服器');ok(!p.errs.length,'戊 沒有例外 '+p.errs.join());await p.ctx.close()}

  if(G.includes('己')){const p=await s.open({dept:'rights',role:'editor',w:1366,h:850,sub:'f'});await sleep(1500);
    const add=async()=>{await p.click('#addEvent');await sleep(400);await p.click('[data-fabadd="text"]');await sleep(900)},off=async()=>{await p.click('#evH',{position:{x:20,y:12}});await sleep(1500)};
    const n0=(await V(p)).names.length;await add();await p.keyboard.type('a');await p.keyboard.press('Backspace');
    ok(await p.evaluate(N=>document.querySelector(`#events .cp[data-cp="${CSS.escape(kp.id)}"]>b`).textContent===N,NEW),'己 電腦：名稱清掉時清單那一顆寫著預設名稱');
    await off();let v=await V(p);ok(!v.ed&&v.names.length===n0,'己 電腦：沒填就點外面＝不留');
    await add();await p.keyboard.press('Enter');await p.keyboard.type('己的內容');await off();ok(!(await V(p)).ed&&await saved(NEW,'己的內容'),'己 電腦：只寫內容點外面＝用預設名稱存好');
    ok(!p.errs.length,'己 沒有例外 '+p.errs.join());await p.ctx.close()}
  await s.close();done()})().catch(e=>{console.error(e);process.exit(1)});
