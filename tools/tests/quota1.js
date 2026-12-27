/* quota1：少讀、少重畫（2026-12-26 整體優化）。Firestore＋Auth 模擬器（emu.js），裝置快取開著。
   甲 秘書處、點名：進到那一頁才讀別的部門與名冊   乙 每週報告：版本歷史一天讀一次，剛勾的照樣算、從學期資料放回來的不算；往前翻週只補讀那一段，結果跟整段讀一樣
   丙 名稱：開頁用這台裝置上存的；自己在別台改的、剛加入的人馬上看得到   丁 畫面：甘特圖進來才畫、存一次只畫一次、比對的捷徑跟逐一比對結果相同
   改到這些檔要跑：core/js/store-firestore.js、store.js、morph.js、render.js
   執行：cd backend && npx firebase emulators:exec --only firestore,auth --project demo-stustsa-board "node ../tools/tests/quota1.js"（單跑幾組：QUOTA1=甲乙） */
const E=require('./emu.js');const {ok,done}=E.score(),{sleep,until}=E,ONLY=process.env.QUOTA1||'甲乙丙丁';
(async()=>{
  const s=await E.start(),TS=s.TS,docs=p=>p.evaluate(()=>BoardFirestore.stats.docs);
  const calm=async(p,ms=1500)=>{let n=-1,t=Date.now();for(;;){const m=await docs(p);if(m!==n){n=m;t=Date.now()}else if(Date.now()-t>ms)return n;await sleep(150)}};
  const base=p=>p.waitForFunction(()=>WKB.base&&WKB.day===today());
  const J={
  甲:async()=>{
    await s.admin(async d=>{for(let i=0;i<4;i++)await d.doc('attendanceMembers/q'+i).set({name:'同學'+i,dept:'權益部',role:'部員',active:true,updatedAt:TS.now(),updatedBy:'su'})});
    const p=await s.open({dept:'secretariat',role:'editor',w:412,h:915,touch:true});await calm(p);
    ok(await p.evaluate(()=>MT.depts.size===0&&!AT.members),'打開秘書處（停在即時回報）：沒有讀別的部門，也沒有讀名冊');
    const own=await docs(p);await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await sleep(800);ok(await docs(p)===own,'切回這個分頁也不讀');
    await p.evaluate(()=>setSection('attend'));ok(await until(()=>p.evaluate(()=>AT.members&&AT.members.length===4&&!AT.wait)),'進點名：這時才讀名冊');
    await p.evaluate(()=>setSection('agenda'));ok(await until(()=>p.evaluate(()=>MT.depts.size>5&&!MT.loading)),'進會議資料：這時才讀別的部門');
    /* 從通知頁按分頁過去（不經過 setSection）也要讀；讀的時候寫「讀取中」，不是空白頁或 0 個部門 */
    for(const [k,sel,busy,fin] of [['attend','#attBody','讀取中','同學0'],['agenda','#agPeek .ag-pk-s','讀取各部門','個部門交了報告']]){
      await p.goto(`${s.BASE}/index.html?d=secretariat`);await p.mine();await calm(p,800);
      const txt=await p.evaluate(async([k,sel])=>{const T=[],see=()=>{const x=document.querySelector(sel),t=x&&x.offsetParent?x.textContent.trim():document.querySelector('.layout').innerText.includes('權限才看得到')?'要有權限':'';if(t&&T[T.length-1]!==t)T.push(t)};
        openNoti();await new Promise(r=>setTimeout(r,500));T.length=0;tabGo(k);see();for(let i=0;i<120;i++){await new Promise(requestAnimationFrame);see()}return T},[k,sel]);
      ok(txt[0]&&txt[0].includes(busy)&&!txt.some(t=>t==='要有權限'),`從通知頁進「${k==='attend'?'點名':'會議資料'}」：先寫讀取中（${txt.map(t=>t.slice(0,14)).join('、')}）`);
      ok(await until(()=>p.evaluate(([sel,f])=>document.querySelector(sel).textContent.includes(f),[sel,fin])),'……讀完看得到內容')}
    await p.goto(`${s.BASE}/index.html?d=secretariat&tab=agenda`);await p.mine();ok(await until(()=>p.evaluate(()=>MT.depts.size>5&&!MT.loading)),'網址直接開會議資料：照樣讀得到');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  乙:async()=>{
    const now=Date.now(),day=864e5,rows=[['聯絡場地',0],['整理會議紀錄',1],['補上照片',2]];
    /* 十週、每週都有存檔的卡片：同一套資料，往前翻的結果要跟整段重讀一樣 */
    await s.admin(async d=>{const old=await d.collectionGroup('versions').where('deptId','==','events').get();for(const x of old.docs)await x.ref.update({at:TS.fromMillis(now-200*day)});
      for(let c=0;c<6;c++){const v=n=>({cardId:'events__qc'+c,deptId:'events',version:n+1,title:'卡片'+c,blocks:{id:['a','b','c'],text:rows.map(r=>r[0]+c),check:rows.map(r=>(n>>r[1]&1)===1),time:[null,null,null]},times:[],state:'open',by:'su',at:TS.fromMillis(now-(10-n)*7*day-c*day/2-6e5)});
        for(let n=0;n<10;n++)await d.doc(`cards/events__qc${c}/versions/${n+1}`).set(v(n));
        await d.doc('cards/events__qc'+c).set({deptId:'events',title:'卡片'+c,blocks:v(9).blocks,state:'open',flags:[],tags:[],staff:[],order:c,version:10,createdAt:TS.fromMillis(now-80*day),createdBy:'su',updatedAt:TS.fromMillis(now-day),updatedBy:'su',doneAt:null,deletedAt:null,deletedBy:null,parentIssueId:null},{merge:true})}});
    const p=await s.open({dept:'events',role:'editor',sub:'ed',w:1366,h:900});await base(p);await calm(p);
    const live=await p.evaluate(()=>weekLive().text),cold=await docs(p);
    await p.reload();await p.mine();await base(p);const warm=await calm(p);
    ok(warm<cold/3&&await p.evaluate(()=>weekLive().text)===live,`再進同一個部門：讀 ${cold} 份變 ${warm} 份，報告一字不差`);
    const tick=await p.evaluate(async()=>{const e=state.events.find(e=>e.name==='卡片1'),b=e.blocks.find(b=>!b.check);await kpStart(e.id,{toggle:b.id});await kpSave();return b.text});await p.reload();await p.mine();await base(p);
    ok(await p.evaluate(t=>weekLive().text.includes(t),tick)&&!live.includes(tick),'剛勾的那一行：重新整理後照樣在報告裡');
    await s.admin(d=>d.doc('cards/events__qold').set({deptId:'events',title:'以前的卡片',blocks:{id:['a'],text:['很久以前勾的'],check:[true],time:[null]},state:'open',flags:[],tags:[],staff:[],order:99,version:1,createdAt:TS.fromMillis(now-90*day),createdBy:'su',updatedAt:TS.fromMillis(now-60*day),updatedBy:'su',doneAt:null,deletedAt:null,deletedBy:null,parentIssueId:null}));
    await p.evaluate(()=>acctFresh());await sleep(300);
    ok(await p.evaluate(()=>state.events.some(e=>e.name==='以前的卡片')&&!weekLive().text.includes('很久以前勾的')),'今天才又出現的舊卡片：以前勾的不會變成這週做的');
    const weeks=await p.evaluate(()=>[...Array(8)].map((_,i)=>addDays(wkStart(today()),-7*i)));
    const all=async f=>{const o={};for(const w of weeks){o[w]=await until(()=>p.evaluate(w=>{const r=wkChecks(w);return r&&![...WKC.values()].some(v=>v.busy)?r.map(x=>x.ev.id+'|'+x.text).sort().join('\n')||'（無）':null},w));if(f)await p.evaluate(()=>WKC.clear())}return o};
    await p.evaluate(()=>WKC.clear());let a=await docs(p);const step=await all(false),n1=await docs(p)-a;await p.evaluate(()=>WKC.clear());a=await docs(p);const full=await all(true),n2=await docs(p)-a;
    ok(JSON.stringify(step)===JSON.stringify(full)&&Object.values(step).filter(x=>x!=='（無）').length>4,'往前翻八週：勾選項目跟每一週都整段重讀的結果一樣');ok(n1<n2*.6,`往前翻八週：讀 ${n2} 份變 ${n1} 份`);
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  丙:async()=>{
    const p=await s.open({dept:'rights',role:'editor',sub:'nm',w:1366,h:900}),nm=()=>p.evaluate(()=>[acct.names.other,acctName(),acct.names.fresh]);
    const set=(u,n)=>s.admin(d=>d.doc('profiles/'+u).set({displayName:n,photoURL:null,updatedAt:TS.now()}));
    await set('other','王小明');await p.evaluate(()=>acctMod.then(A=>A.profiles(0)));await p.reload();await p.mine();await until(async()=>(await nm())[0]);
    await set('other','王大明');await set(p.uid,'我的新名字');await p.reload();await p.mine();await until(async()=>(await nm())[1]==='我的新名字',6000);
    let r=await nm();ok(r[0]==='王小明','別人的名稱：開頁用這台裝置上存的');ok(r[1]==='我的新名字','自己的名稱：在別台改過，重新整理就是新的');
    await set('fresh','剛加入的人');const id=await p.evaluate(()=>state.events.find(e=>!e.doneAt).id);await s.admin(d=>d.doc('cards/rights__'+id).update({staff:['fresh']}));
    await p.ctx.addInitScript(()=>{const n=Date.now;Date.now=()=>n()+11*6e4});await p.reload();   /* 過 11 分鐘：部門資料重讀，名稱還在半天內 */
    await p.mine();
    await until(async()=>(await nm())[2],8000);r=await nm();ok(r[2]==='剛加入的人','卡片上有剛加入的人：名單重讀一次，名字看得到');
    /* 專員名單、編輯紀錄裡才出現的人（卡片上沒有）：打開時補讀 */
    const later=()=>p.ctx.addInitScript(()=>{const n=Date.now;Date.now=()=>n()+11*6e4});
    await later();await p.reload();await p.mine();await calm(p,800);await set('pick','新來的專員');await s.admin(d=>d.doc('deptMembers/rights__pick').set({deptId:'rights',uid:'pick',role:'editor',at:TS.now()}));
    await p.evaluate(()=>{const n=Date.now;Date.now=()=>n()+11*6e4;return kpStart(state.events.find(e=>!e.doneAt).id)});
    ok(await until(()=>p.evaluate(()=>staffOptsFor(state.events.find(e=>e.id===kp.id)).some(o=>o[1]==='新來的專員')),8000),'編輯卡片：專員選單裡剛加入的人有名字，不是一串代號');
    await later();await p.reload();await p.mine();await calm(p,800);await set('wrote','剛改過的人');await s.admin(async d=>{const c=await d.doc('cards/rights__'+id).get(),v=(c.data().version||1)+50;/* 跳號：下一組存同一張卡片時用的版本號不能先被佔走 */await d.doc(`cards/rights__${id}/versions/${v}`).set({...c.data(),cardId:'rights__'+id,version:v,by:'wrote',at:TS.now()})});
    await p.evaluate(()=>{const n=Date.now;Date.now=()=>n()+11*6e4;openLog()});
    ok(await until(()=>p.evaluate(()=>document.querySelector('#logList').textContent.includes('剛改過的人')),8000),'編輯紀錄：剛加入的人有名字，不是一串代號');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  丁:async()=>{
    const p=await s.open({dept:'rights',role:'editor',sub:'dw',w:1366,h:900});await calm(p,800);
    await p.evaluate(()=>{window.__r=0;window.__g=0;const r=render,g=renderGantt;render=function(){window.__r++;return r()};renderGantt=function(){window.__g++;return g()}});
    await p.evaluate(()=>{render();render()});ok(await p.evaluate(()=>window.__g)===0,'停在即時回報：甘特圖不重畫');
    await p.evaluate(()=>{const i=state.issues.find(i=>!i.doneAt);i.title='改過的議題名稱';render();dispatchEvent(new Event('beforeprint'))});ok(await p.evaluate(()=>document.querySelector('#gantt').textContent.includes('改過的議題名稱')),'列印前：甘特圖補畫成最新的');
    await p.evaluate(()=>{const i=state.issues.find(i=>i.title==='改過的議題名稱');i.title='又改了一次';render();setSection('progress',{instant:true})});ok(await p.evaluate(()=>document.querySelector('#gantt').textContent.includes('又改了一次')),'換到進度：一進來就是最新的');
    await p.reload();await p.mine();await calm(p,800);
    await p.evaluate(()=>{window.__r=0;const r=render;render=function(){window.__r++;return r()};return kpStart(state.events.find(e=>!e.doneAt).id)});await sleep(500);
    await p.evaluate(()=>{const e=state.events.find(e=>e.id===kp.id);e.name='存一次畫幾次';dirty=true;window.__r=0;return kpSave()}).then(v=>ok(v,'卡片存好了'));await sleep(300);
    const n=await p.evaluate(()=>window.__r);ok(n===2&&await p.evaluate(()=>state.events.some(e=>e.name==='存一次畫幾次')),`存一張卡片：收起編輯、存好各畫一次，沒有多畫（${n} 次）`);
    /* 比對的捷徑（整段一樣就跳過）：同一串隨機改動，跟關掉捷徑的結果逐字比 */
    const r=await p.evaluate(()=>{let sd=7;const rn=n=>{sd=(sd*1103515245+12345)&0x7fffffff;return sd%n},A=document.createElement('div'),B=document.createElement('div');document.body.append(A,B);
      const evs=state.events.filter(e=>!e.doneAt),iss=state.issues.slice(0,12),bad=[];
      const gens=[()=>`<div class="cps">${evs.slice(rn(5),8+rn(20)).sort(()=>rn(3)-1).map(e=>cpHTML(e,{sel:rn(6)===0})).join("")}</div>`,()=>cardHTML(iss[rn(3)]),()=>wrHTML(wkCur()),
        ()=>`<div class="evfs">${rn(2)?'<input value="a'+rn(3)+'"><input type="checkbox"'+(rn(2)?' checked':'')+'>':''}<textarea>${rn(3)}</textarea><p${rn(2)?' style="left:'+rn(3)+'px"':''}>x</p><details${rn(2)?' open':''}><summary>s</summary><i>q${rn(2)}</i></details></div>`];
      const mut=(el,q)=>{const r=n=>{q=(q*16807)%2147483647;return q%n},all=[...el.querySelectorAll("*")];for(let i=0;i<4&&all.length;i++){const x=all[r(all.length)],k=r(5);if(k===0)x.style.left=r(3)+"px";else if(k===1)x.classList.add("lit");else if(k===2)x.removeAttribute("style");else if(k===3&&"value" in x)x.value="改"+r(4);else if(k===4&&x.type==="checkbox")x.checked=!x.checked}};
      const live=el=>[...el.querySelectorAll("input,textarea")].map(x=>x.value+"|"+x.checked).join(),eq=Node.prototype.isEqualNode;let g=0;
      for(let i=0;i<900;i++){if(!rn(9))g=rn(gens.length);const h=gens[g]();Node.prototype.isEqualNode=()=>false;morphTo(A,h);Node.prototype.isEqualNode=eq;morphTo(B,h);
        if(A.innerHTML!==B.innerHTML||live(A)!==live(B))bad.push(i);if(!rn(2)){const z=1+rn(1e6);mut(A,z);mut(B,z)}}
      A.remove();B.remove();return bad.length});ok(r===0,`畫面比對的捷徑：900 次隨機改動，結果都一樣（${r} 筆不同）`);
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()}};
  for(const k of ONLY)await J[k]().catch(e=>ok(false,`${k} 組中斷：${e.message.split('\n')[0]}`));
  await s.close();done()})().catch(e=>{console.error(e);process.exit(1)});
