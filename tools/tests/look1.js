/* look1：看得清楚、對得齊、按得到（2026-12-26 整體優化）。Firestore＋Auth 模擬器（emu.js）。
   甲 十三組主題 × 深淺色：連結與日期時間膠囊的字 ≥ 4.5（還沒填的灰字 ≥ 4）、「拖到完成」綠角落的字 ≥ 4.5   乙 手機：進度沒有議題時整句看得到、卡片上的按鈕按得到的範圍、專案頁看得到倒數、點名進度條貼齊
   丙 設定：1920 清單跟標題列對齊、手機子頁連按兩次返回兩次都有退   丁 沒有編輯權限時的提示不再提搬資料庫
   改到這些檔要跑：core/board.css、core/js/pagefx.js、nav.js
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/look1.js"（單跑幾組：LOOK1=甲乙） */
const E=require('./emu.js');const {ok,done}=E.score(),{sleep,until}=E,ONLY=process.env.LOOK1||'甲乙丙丁';
(async()=>{
  const s=await E.start(),TS=s.TS;
  const gear=p=>p.evaluate(()=>document.querySelector('#gear,.tb-gear,#setBtn').click());
  const row=(p,t)=>p.evaluate(t=>[...document.querySelectorAll('#setOv [data-set]')].find(b=>b.textContent.includes(t)).click(),t);
  const J={
  甲:async()=>{
    const p=await s.open({w:900,h:700,dept:'rights',fast:true});
    const r=await p.evaluate(()=>{const h=document.documentElement,box=document.createElement('div');
      box.innerHTML='<div style="background:var(--blk)"><a class="lnk">連結</a><span class="te-pl">12/26</span><button class="te-pl dsh">＋時間</button><span class="lz ok">完成</span></div>';document.body.append(box);
      const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true}),px=v=>{c.clearRect(0,0,1,1);c.fillStyle=v;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data]};
      const L=a=>{const f=a.slice(0,3).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*f[0]+.7152*f[1]+.0722*f[2]};
      const bg=el=>{for(;el;el=el.parentElement){const v=px(getComputedStyle(el).backgroundColor);if(v[3]>250)return v}return [255,255,255]};
      const k=el=>{const a=L(px(getComputedStyle(el).color)),b=L(bg(el));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
      const o={pal:0,low:[],min:99,ok:99};const pals=UI.PALS?UI.PALS.map(x=>x.id||x[0]):[...new Set([...document.styleSheets].flatMap(s=>{try{return [...s.cssRules]}catch(_){return []}}).flatMap(r=>[...(r.selectorText||'').matchAll(/data-pal="([\w-]+)"/g)].map(m=>m[1])))];
      for(const pal of pals)for(const t of ['light','dark']){h.dataset.pal=pal;h.dataset.theme=t;o.pal++;box.querySelectorAll('.lnk,.te-pl').forEach(el=>{const v=k(el),d=el.matches('.dsh');if(!d)o.min=Math.min(o.min,v);if(v<(d?4:4.5))o.low.push(`${pal} ${t} ${el.textContent} ${v.toFixed(1)}`)});o.ok=Math.min(o.ok,k(box.querySelector('.lz')))}
      box.remove();return o});
    ok(r.pal>=26&&!r.low.length,`連結、日期時間膠囊的字：${r.pal} 種配色最低 ${r.min.toFixed(1)}（不夠的：${r.low.join('、')||'無'}）`);
    ok(r.ok>=4.5,`「拖到完成」綠角落的字：最低 ${r.ok.toFixed(1)}`);await p.ctx.close()},
  乙:async()=>{
    const p=await s.open({dept:'pr',role:'editor',w:390,h:844,touch:true});
    await p.evaluate(()=>{state.issues=[];render();setSection('progress',{instant:true})});await sleep(900);
    const g=await p.evaluate(()=>{const e=document.querySelector('#gantt .empty'),r=document.createRange();r.selectNodeContents(e);const a=r.getBoundingClientRect(),b=document.querySelector('#gantt').getBoundingClientRect();return {t:e.textContent,l:a.left-b.left,r:b.right-a.right}});
    ok(g.l>=-1&&g.r>=-1,`沒有議題的進度：「${g.t}」整句在畫面裡（左 ${Math.round(g.l)}、右 ${Math.round(g.r)}）`);await p.ctx.close();
    const q=await s.open({dept:'rights',role:'editor',sub:'lk',w:390,h:844,touch:true});await q.tap('#events .cp');await sleep(900);
    const hit=await q.evaluate(()=>['.lc-tri:not(:disabled)','.lc-rep','.lc-act'].map(k=>{const el=document.querySelector('.lc '+k);if(!el||!el.getClientRects().length)return null;const r=el.getBoundingClientRect(),x=r.left+r.width/2,on=y=>{const t=document.elementFromPoint(x,y);return !!t&&(t===el||el.contains(t))};let a=0;for(let y=r.top-12;y<=r.bottom+12;y++)if(on(y))a++;return [k,a]}).filter(Boolean));
    ok(hit.length>1&&hit.every(x=>x[1]>=36),`卡片上的按鈕：上下按得到的高度 ${hit.map(x=>x.join(' ')).join('、')}`);await q.ctx.close();
    await s.admin(async d=>{for(let i=0;i<4;i++)await d.doc('attendanceMembers/lk'+i).set({name:'同學'+i,dept:'權益部',role:'部員',active:true,updatedAt:TS.now(),updatedBy:'su'})});
    const a=await s.open({dept:'secretariat',role:'editor',w:390,h:844,touch:true});await a.evaluate(()=>setSection('attend',{instant:true}));await until(()=>a.evaluate(()=>AT.members&&!AT.wait));await sleep(300);
    const b=await a.evaluate(()=>{const p=document.querySelector('.at-prog').getBoundingClientRect(),on=[...document.querySelectorAll('.at-prog i')].map(i=>i.getBoundingClientRect()).filter(r=>r.width>1);return [on[0].left-p.left,p.right-on[on.length-1].right,on.length]});
    ok(Math.abs(b[0])<1&&Math.abs(b[1])<1&&b[2]===1,`點名進度條：還沒點時一整條貼齊兩邊（左 ${b[0].toFixed(1)}、右 ${b[1].toFixed(1)}）`);await a.ctx.close()},
  丙:async()=>{
    const p=await s.open({dept:'rights',role:'super',w:1920,h:1000});await gear(p);await sleep(900);await row(p,'部門成員');await sleep(1500);
    const x=await p.evaluate(()=>[document.querySelector('.dhead .dh-home').getBoundingClientRect().left,document.querySelector('#setOv [data-set]').getBoundingClientRect().left]);
    ok(Math.abs(x[0]-x[1])<=40,`1920 設定：清單左邊 ${Math.round(x[1])}，標題列左邊 ${Math.round(x[0])}`);await p.ctx.close();
    const q=await s.open({dept:'rights',role:'super',sub:'su2',w:390,h:844,touch:true});let good=0;const N=3;
    for(let i=0;i<N;i++){await gear(q);await sleep(1100);await row(q,'部門成員');await sleep(1400);
      const h=await q.evaluate(()=>{const r=document.querySelector('.dhead .dh-home').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]});
      await q.touchscreen.tap(...h);await sleep(350);await q.touchscreen.tap(...h);await sleep(1300);
      if(await q.evaluate(()=>document.querySelector('#setOv').hidden))good++;else{await q.reload();await q.mine()}}
    ok(good===N,`手機設定子頁：0.35 秒內連按兩次返回，兩次都有退（${good}／${N}）`);ok(!q.errs.length,'沒有例外 '+q.errs.slice(0,2));await q.ctx.close()},
  丁:async()=>{
    const p=await s.open({dept:'finance',sub:'nobody',depts:{rights:'editor'},w:1366,h:850});
    await until(async()=>(await p.toasts()).length,5000);const t=(await p.toasts()).join('｜'),n=await p.evaluate(()=>[STORE_NOTE.firestore,STORE_XERR({code:'permission-denied'})].join('｜'));
    ok(!/搬到新資料庫/.test(t+n)&&/沒有這個部門的編輯權限/.test(t),`看別的部門：提示「${t}」`);
    ok(await p.evaluate(()=>{const b=storeFsBase;storeFsBase=null;const a=storeNote();storeFsBase=b;acctSeen=false;const c=storeNote();acctSeen=true;return !/沒有這個部門/.test(a+c)&&/還沒讀到/.test(a)&&/還沒讀到/.test(c)}),'資料或角色還沒讀到：不說沒有權限');await p.ctx.close()}};
  for(const k of ONLY)await J[k]().catch(e=>ok(false,`${k} 組中斷：${e.message.split('\n')[0]}`));
  await s.close();done()})().catch(e=>{console.error(e);process.exit(1)});
