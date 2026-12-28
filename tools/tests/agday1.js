/* agday1：會議資料左欄的會議卡片與預設的報告順序（2026-12-28，meeting.js 的 agDaysHTML、agDays、AG_FIRST、agFill；board.css「行政會議資料」左欄）。Firestore＋Auth 模擬器（emu.js）。
   甲 報告順序：還沒存過的權益部第三個，打開會長室報告一樣第三個；存過的照存的順序；晚讀到的部門插回原本的位置   乙 電腦：平常只有現在這一場，打開是全部、選了就換過去收起來，鍵盤、Esc
   丙 還沒存過、改過的：點現在這一場不會問、字還在，換別場先問   丁 手機：一行一行，點得到、不超出畫面   戊 很多場：在卡片裡捲、打開就看得到現在這一場；半年以前的帶年份；名稱裡的 HTML 不變標籤
   執行：node tools/tests/run.js agday1（單跑幾組：AGDAY1=甲乙） */
const E=require('./emu.js');const {ok,done}=E.score(),{sleep,until}=E,ONLY=process.env.AGDAY1||'甲乙丙丁戊';
(async()=>{
  const s=await E.start(),p0=await s.open({dept:'secretariat',fast:true}),T=await p0.evaluate(()=>today());await p0.ctx.close();
  const day=n=>new Date(Date.parse(T+'T00:00Z')+n*864e5).toISOString().slice(0,10),md=d=>d.slice(5).replace('-','/');
  const put=(d,o={})=>s.admin(x=>x.doc('meetingMinutes/'+d).set({date:d,deptId:'secretariat',agenda:{id:'ag'+d,date:d,title:'行政會議',by:'同事',at:d+' 00:01',items:[{dept:'rights',deptName:'權益部',text:'寫過的 '+d}],...o}}));
  const wipe=()=>s.admin(async d=>{for(const x of (await d.collection('meetingMinutes').get()).docs)await x.ref.delete()});
  const load=async p=>{await p.evaluate(()=>setSection('agenda',{instant:true}));await until(()=>p.evaluate(()=>!MT.loading&&MT.depts.size>5));await p.evaluate(()=>openAgenda('agenda'));await p.waitForSelector('#agLeft .ag-mb')};
  const open=async(o={})=>{const p=await s.open({dept:'secretariat',role:'editor',sub:'day1',w:1366,h:768,fast:true,...o});await load(p);return p};
  const order=p=>p.evaluate(()=>[...document.querySelectorAll('#agLeft [data-md-sel]')].map(x=>x.dataset.mdSel).join(' '));
  const card=p=>p.evaluate(()=>{const m=$('#agLeft .ag-mt'),b=m.querySelector('.ag-mb'),l=$('#agPast');return {open:m.classList.contains('is-open'),exp:b.getAttribute('aria-expanded'),v:b.querySelector('.ag-mv').textContent+'｜'+b.querySelector('.ag-tr').textContent,h:Math.round(m.getBoundingClientRect().height),vis:getComputedStyle(l).visibility,
    rows:[...l.children].map(x=>x.querySelector('.ag-dn').textContent+'｜'+x.querySelector('.ag-tr').textContent),sel:[...l.querySelectorAll('[aria-pressed=true]')].map(x=>x.dataset.mdPick).join()}});
  const on=p=>p.evaluate(()=>AG.doc.date),dlg=p=>p.evaluate(()=>$('#dlg').open?$('#dlg').innerText.replace(/\s+/g,' '):''),act=(p,a)=>p.evaluate(a=>document.querySelector(`#dlg [data-act=${a}]`).click(),a);
  const D='secretariat marketing rights finance events affairs pr works';
  const J={
  甲:async()=>{
    await put(day(-7),{items:['works','rights','secretariat'].map(d=>({dept:d,deptName:d,text:'x'}))});const p=await open();
    ok(await order(p)===D,'新的會議：權益部第三個，其他照原本的先後 '+await order(p));
    ok(await p.evaluate(()=>[...document.querySelectorAll('#agDoc .ag-toc *')].filter(x=>!x.children.length).map(x=>x.textContent).join('').match(/權益部|行銷部|秘書處|財務部/g).slice(0,4).join())==='秘書處,行銷部,權益部,財務部','紙上的目錄也是這個順序');
    await p.click('[data-ag-pres]');await until(async()=>/president/.test(await order(p)));ok((await order(p)).split(' ')[2]==='rights'&&(await order(p)).split(' ')[3]==='president','打開「會長室報告」：權益部還是第三個，會長室接在後面 '+await order(p));
    await p.evaluate(()=>{delete AG.doc.pres;AG.mod=false;AG.draft=null});await p.evaluate(d=>{agTake(d);renderAgenda()},day(-7));ok((await order(p)).startsWith('works rights secretariat'),'存過的會議：照存的順序 '+await order(p));
    /* 第一次讀的時候行銷部、權益部沒讀到，後來才讀到 */
    await p.evaluate(()=>{window.__m=['marketing','rights'].map(k=>[k,MT.depts.get(k)]);window.__m.forEach(([k])=>MT.depts.set(k,{id:k,data:null,err:'x',lag:true}));agTake(today());renderAgenda()});const a=await order(p);
    await p.evaluate(()=>{window.__m.forEach(([k,v])=>MT.depts.set(k,v));renderAgenda()});ok(a==='secretariat finance events affairs pr works'&&await order(p)===D,'晚讀到的部門：插回原本的位置，不會掉到最後 '+await order(p));
    await p.evaluate(()=>{const i=AG.doc.items,k=i.findIndex(x=>x.dept==='rights');i.unshift(i.splice(k,1)[0]);agItemOf('rights').text='自己排的';delete agItemOf('rights').auto;agChanged();renderAgenda()});await p.click('#agGo');await until(()=>p.evaluate(()=>agSaved()&&!AG.busy&&!AG.mod));await p.reload();await p.mine();await load(p);
    ok((await order(p)).startsWith('rights secretariat marketing finance'),'自己拖過、存過的：重新整理還是自己排的 '+await order(p));ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  乙:async()=>{
    const ds=[7,-6,-13,-20,-27,-34,-41,-48].map(day);for(const d of ds)await put(d,d===day(-13)?{title:'第十五週行政會議'}:{});const p=await open({fast:false});await sleep(700);let c=await card(p);
    ok(!c.open&&c.exp==='false'&&c.vis==='hidden'&&c.h<70&&c.v==='今天｜'+md(T),'平常：只有現在這一場，日期都收著 '+JSON.stringify([c.v,c.h]));
    ok(await p.evaluate(()=>[...document.querySelectorAll('#agLeft button')].filter(x=>x.checkVisibility({visibilityProperty:true})&&x.dataset.mdPick!==undefined).length)===0,'收著的時候鍵盤也走不到裡面的日期');
    await p.click('#agLeft .ag-mb');await sleep(450);c=await card(p);
    ok(c.open&&c.exp==='true'&&c.rows.length===9&&c.sel===''&&c.rows[0]==='今天｜'+md(T)&&c.rows[1].startsWith(md(day(7)))&&c.rows[3]===md(day(-13))+'｜第十五週','點一下打開：今天和每一場都在（不只六場），由新到舊 '+c.rows.join(' '));
    ok(await p.evaluate(()=>{const l=$('#agLeft').getBoundingClientRect();return [...document.querySelectorAll('#agLeft .ag-mt *')].every(x=>{const r=x.getBoundingClientRect();return r.left>=l.left&&r.right<=l.right})}),'卡片裡沒有東西超出左欄');
    await p.evaluate(()=>{for(let i=0;i<3;i++)renderAgenda()});ok((await card(p)).open,'重畫（別人存了、週報更新）：還是打開著');
    await p.click(`#agPast [data-md-pick="${day(-13)}"]`);await sleep(60);const mid=await p.evaluate(()=>$('#agLeft .ag-mw').getBoundingClientRect().height);await sleep(500);c=await card(p);
    ok(await on(p)===day(-13)&&!c.open&&c.h<70&&c.v===md(day(-13))+'｜第十五週','選一場：換過去，卡片收起來寫著那一場 '+c.v);ok(mid>8,'收起來有過渡，不是一下子不見 '+mid);
    ok(await p.evaluate(()=>document.activeElement.classList.contains('ag-mb')),'焦點留在卡片上');await p.keyboard.press('Enter');await sleep(400);ok((await card(p)).sel===day(-13),'鍵盤 Enter 再打開：反白的是這一場');
    await p.keyboard.press('Escape');await sleep(400);ok(!(await card(p)).open&&await p.evaluate(()=>!$('#agOv').hidden),'Esc：先收卡片，不會整頁關掉');
    await p.click('#agLeft .ag-mb');await p.click('#agPast [data-md-pick=""]');await sleep(300);ok(await on(p)===T,'選「今天」：回到今天');
    await p.click('#agLeft .ag-mb');await p.click('#agClose');await sleep(900);await p.evaluate(()=>openAgenda('agenda'));await sleep(900);ok(!(await card(p)).open,'關掉會議資料再打開：卡片是收著的');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  丙:async()=>{
    await put(day(-7));const p=await open();await p.evaluate(()=>agSelect('finance'));await p.fill('#agTx','財務打到一半');await sleep(500);
    await p.click('#agLeft .ag-mb');await p.click('#agPast [data-md-pick=""]');await sleep(300);ok(!await dlg(p)&&!(await card(p)).open&&await p.evaluate(()=>agItemOf('finance').text)==='財務打到一半','點的就是現在這一場：只收起來，不問、字還在');
    await p.click('#agLeft .ag-mb');await p.click(`#agPast [data-md-pick="${day(-7)}"]`);await until(()=>dlg(p));ok(/還沒存過/.test(await dlg(p)),'換到別場：先問 '+(await dlg(p)).slice(0,20));await act(p,'cancel');await sleep(500);ok(await on(p)===T&&await p.evaluate(()=>agItemOf('finance').text)==='財務打到一半','……按「取消」：留在這一場、字還在');
    await p.evaluate(d=>agDateTo(d),day(3));await sleep(300);const c=await card(p);ok(c.v.startsWith(md(day(3)))&&c.sel===day(3)&&c.rows.length===3,'封面改到還沒有會議的那一天：卡片寫那一天，清單裡也有 '+c.rows.join(' '));
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  丁:async()=>{
    for(let i=1;i<9;i++)await put(day(-7*i),i===2?{title:'臨時幹部會議與場地協調會討論事項一二三四五六七八九十'}:{});
    for(const w of [412,360]){const p=await open({w,h:800,touch:true,sub:'day'+w});let c=await card(p);ok(!c.open&&c.h<=44&&await p.evaluate(()=>!$('#agLeft').classList.contains('is-open')),w+'：平常兩列：會議、報告順序 '+c.h);
      await p.locator('#agLeft .ag-mb').tap();await sleep(100);c=await card(p);ok(c.open&&await p.evaluate(()=>!$('#agLeft').classList.contains('is-open')),w+'：點一下就看到日期，不用先展開報告順序');
      ok(await p.evaluate(w=>[...document.querySelectorAll('#agLeft .ag-md')].every(x=>{const r=x.getBoundingClientRect();return r.height>=40&&r.left>=0&&r.right<=w&&x.scrollWidth<=x.clientWidth+1})&&document.documentElement.scrollWidth<=w,w),w+'：每一場 40px 高、長名稱不超出');
      await p.locator(`#agPast [data-md-pick="${day(-14)}"]`).tap();await sleep(200);ok(await on(p)===day(-14)&&!(await card(p)).open,w+'：選了換過去、收起來');
      await p.locator('#agLeft .ag-tg').tap();await sleep(100);ok(await p.evaluate(()=>$('#agLeft').classList.contains('is-open')&&!AG.days&&$('.ag-chips').getBoundingClientRect().height>300),w+'：報告順序另外展開');ok(!p.errs.length,w+'：沒有例外 '+p.errs.slice(0,2));await p.ctx.close()}},
  戊:async()=>{
    const old=(+T.slice(0,4)-1)+'-05-06';for(let i=1;i<30;i++)await put(day(-7*i));await put(old,{title:'<img src=x onerror="window.__x=1">'});const p=await open();
    await p.click('#agLeft .ag-mb');await sleep(100);const m=await p.evaluate(()=>{const l=$('#agPast');return [l.children.length,l.clientHeight,l.scrollHeight,l.lastElementChild.textContent,!!l.querySelector('img'),!!window.__x]});
    ok(m[0]===31&&m[1]<=240&&m[2]>900,'三十一場：左欄只多出一塊，其他在卡片裡捲 '+m.slice(0,3));ok(m[3].startsWith(old.replaceAll('-','/'))&&!m[4]&&!m[5],'半年以前的帶年份；名稱裡的 HTML 不變標籤 '+m[3].slice(0,16));
    const k=day(-7*20);await p.evaluate(d=>{agDays(false);agTake(d);renderAgenda()},k);await p.click('#agLeft .ag-mb');await sleep(150);const see=()=>p.evaluate(()=>{const l=$('#agPast'),a=l.getBoundingClientRect(),b=l.querySelector('[aria-pressed=true]').getBoundingClientRect();return b.top>=a.top&&b.bottom<=a.bottom});
    ok(await see(),'打開就捲到現在這一場');await p.evaluate(()=>renderAgenda());ok(await see(),'……重畫後還停在原本的位置');ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()}};
  for(const k of Object.keys(J))if(ONLY.includes(k)){console.log('— '+k);await wipe();try{await J[k]()}catch(e){ok(false,k+' 組中斷：'+String(e.message).split('\n')[0])}}
  await s.close();done();
})().catch(e=>{console.error(e);process.exit(1)});
