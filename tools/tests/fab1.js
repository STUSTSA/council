/* fab1：右下角圓鈕展開「時間／清單／文字」三個選項（nav.js fabOpen、events.js、live.js kpSeed）。固定 8300 埠。
   展開：背景淡暗、三顆膠囊、圓鈕轉 ×；點背景、再按圓鈕、Esc、系統返回都收起；選一個＝新卡片先放好那一種的第一行；沒填就點外面＝不留。手機 412 深色、桌面 1300
   手機的新卡片按系統返回：存好、回到清單，不離開部門頁（2026-12-26：選單那一筆瀏覽紀錄直接換成卡片的，events.js 的 [data-fabadd]） */
const c=require('./common');const OUT=process.env.SHOTS||'.';
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
for(const [w,h,sc,tag] of [[412,900,'dark','m'],[1300,860,'light','d']]){
const {b,mk,login}=await c.setup();const p=await mk(w,h,sc,w<500);
await p.waitForFunction(()=>!document.body.classList.contains('intro'));await p.waitForTimeout(600);await login(p);await p.waitForTimeout(600);
const st=()=>p.evaluate(()=>{const m=document.querySelector('#fabMenu'),f=$('#addEvent');return {open:!!m&&!m.hidden,cls:f.classList.contains('open'),opts:m?[...m.querySelectorAll('.fab-opt')].map(o=>o.textContent.trim()):[],depth:Back.depth(),editing}});
await p.screenshot({path:`${OUT}/fab_${tag}_before.png`});
await p.click('#addEvent');await p.waitForTimeout(700);
const hm=await p.evaluate(()=>$('.dhead .dh-home').classList.contains('up'));let s=await st();ok(!hm,tag+' 展開時左上鍵不換成上一頁（不閃）');ok(s.open&&s.cls&&s.opts.join()==='時間,清單,文字'&&s.depth===1,tag+' 展開：三個選項（由上到下 時間、清單、文字）、圓鈕變 ×、推一筆返回紀錄 '+JSON.stringify(s));
await p.screenshot({path:`${OUT}/fab_${tag}_open.png`});
const g=await p.evaluate(()=>{const f=$('#addEvent').getBoundingClientRect();return [...document.querySelectorAll('.fab-opt')].map(o=>{const r=o.getBoundingClientRect();return [Math.round(r.bottom),Math.round(r.right)]}).concat([[Math.round(f.top),Math.round(f.right)]])});
ok(g[0][0]<g[1][0]&&g[1][0]<g[2][0]&&g[2][0]<g[3][0],tag+' 選項在圓鈕上方依序排好 '+JSON.stringify(g));
/* 收起：背景、再按圓鈕、Esc、返回 */
await p.mouse.click(40,200);await p.waitForTimeout(500);s=await st();ok(!s.open&&!s.cls&&s.depth===0,tag+' 點背景收起 '+JSON.stringify(s));
await p.click('#addEvent');await p.waitForTimeout(500);await p.click('#addEvent');await p.waitForTimeout(500);s=await st();ok(!s.open&&s.depth===0,tag+' 再按圓鈕（×）收起');
await p.click('#addEvent');await p.waitForTimeout(500);await p.keyboard.press('Escape');await p.waitForTimeout(500);s=await st();ok(!s.open&&s.depth===0,tag+' Esc 收起');
await p.click('#addEvent');await p.waitForTimeout(500);await p.goBack().catch(()=>{});await p.waitForTimeout(700);s=await st();ok(!s.open&&s.depth===0,tag+' 返回手勢收起（沒離開頁面）');
/* 選一個：三種各一次 */
for(const [k,exp] of [['text',b0=>b0.check===null&&!b0.timeId],['check',b0=>b0.check===false&&!b0.timeId],['time',b0=>!!b0.timeId]]){
  await p.click('#addEvent');await p.waitForTimeout(500);await p.click(`[data-fabadd="${k}"]`);await p.waitForSelector('.lc-ed [data-kptitle]');await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{const e=kpEv();return {name:e.name,blocks:e.blocks,times:e.times.length,focusTitle:document.activeElement&&document.activeElement.dataset.kptitle!==undefined,menu:!document.querySelector('#fabMenu').hidden}});
  ok(r.name==='新的即時回報'&&r.blocks.length===1&&exp(r.blocks[0])&&r.focusTitle&&!r.menu,tag+` 選「${k}」：新卡片放好第一行、游標在名稱 `+JSON.stringify(r));
  if(k==='time')await p.screenshot({path:`${OUT}/fab_${tag}_picked.png`});
  /* 沒填就點外面＝不留 */
  const n0=await p.evaluate(()=>state.events.length);
  await p.keyboard.press('Escape');await p.waitForTimeout(900);
  const n1=await p.evaluate(()=>({n:state.events.length,editing}));
  ok(n1.n===n0-1&&!n1.editing,tag+` 「${k}」沒填就離開：不留卡片 `+JSON.stringify([n0,n1]));
  await p.waitForTimeout(500)}
/* 有填名稱就留 */
await p.click('#addEvent');await p.waitForTimeout(500);await p.click('[data-fabadd="check"]');await p.waitForSelector('.lc-ed [data-kptitle]');await p.fill('.lc-ed [data-kptitle]','三選項測試');await p.keyboard.press('Escape');await p.waitForTimeout(1500);
ok(await p.evaluate(()=>state.events.some(e=>e.name==='三選項測試')),tag+' 填了名稱就存下來');
if(tag==='m'){const url=p.url(),hs=()=>p.evaluate(()=>({url:location.href,depth:Back.depth(),top:Back.top(),bl:history.state&&history.state.bl||'',open:!!lcCur()}));
  if(await p.evaluate(()=>!!lcCur())){await p.keyboard.press('Escape');await p.waitForTimeout(900)}   /* 剛才存好的那張還開著：收起來 */
  await p.click('#addEvent');await p.waitForTimeout(500);await p.click('[data-fabadd="text"]');await p.waitForSelector('.lc-ed [data-kptitle]');await p.waitForTimeout(700);let h=await hs();
  ok(h.depth===1&&h.top==='card'&&h.bl==='card',tag+' 新卡片開著：瀏覽紀錄只多卡片那一筆 '+JSON.stringify(h));
  await p.keyboard.type('返回鍵測試');await p.goBack().catch(()=>{});await p.waitForTimeout(1500);
  ok(p.url()===url,tag+' 打字後按系統返回：還在部門頁 '+p.url());
  if(p.url()===url){h=await hs();ok(!h.open&&!h.depth&&!h.bl&&await p.evaluate(()=>state.events.some(e=>e.name==='返回鍵測試')),tag+' 卡片收起、剛打的字留著 '+JSON.stringify(h));
    const n=await p.evaluate(()=>state.events.length);await p.click('#addEvent');await p.waitForTimeout(500);await p.click('[data-fabadd="check"]');await p.waitForSelector('.lc-ed [data-kptitle]');await p.waitForTimeout(700);await p.goBack().catch(()=>{});await p.waitForTimeout(1500);
    ok(p.url()===url&&await p.evaluate(()=>state.events.length)===n,tag+' 什麼都沒填按系統返回：不留卡片、還在部門頁')}
  /* 什麼都沒填就點卡片裡那條每週報告的一行：空的那張不留（退一筆）、馬上打開那一張（推一筆）；按返回只關卡片 */
  if(p.url()===url){await p.evaluate(()=>settingSave(()=>{const e=state.events.find(x=>x.name==='返回鍵測試');e.report=1;evTouch(e)},'測試'));await p.waitForTimeout(1200);   /* 讓報告裡有這一張 */
    await p.click('#addEvent');await p.waitForTimeout(500);await p.click('[data-fabadd="check"]');await p.waitForSelector('.lc-ed [data-kptitle]');await p.waitForTimeout(700);
    if(!await p.$('.lc-wk.on'))await p.click('[data-lcwk]');await p.waitForTimeout(600);await p.click('.lc-wk [data-wr^="live:"]');await p.waitForTimeout(1300);h=await hs();
    ok(h.open&&h.depth===1&&h.bl==='card',tag+' 空的新卡片換到報告裡的一張：瀏覽紀錄是卡片那一筆 '+JSON.stringify(h));
    await p.goBack().catch(()=>{});await p.waitForTimeout(1200);ok(p.url()===url&&!(await hs()).open,tag+' 接著按系統返回：只關卡片、還在部門頁 '+p.url())}}
/* 同一個動作裡關一層又開一層（core/js/back.js）：等退的那一筆到了才推新的 */
{const r=await p.evaluate(async()=>{const w=()=>new Promise(r=>setTimeout(r,300)),s=()=>Back.depth()+(history.state&&history.state.bl||''),o=[];Back.opened('甲',()=>{});await w();Back.closed('甲');Back.opened('乙',()=>{});await w();o.push(s());
    Back.closed('乙');Back.opened('丙',()=>{});Back.closed('丙');await w();o.push(s());Back.opened('丁',()=>{});Back.opened('戊',()=>{});await w();Back.closed('戊');Back.closed('丁');Back.opened('己',()=>{});Back.replace('己','庚',()=>{});await w();o.push(s());history.back();await w();o.push(s());return o.join()});
  ok(r==='1乙,0,1庚,0',tag+' 關一層又開一層，瀏覽紀錄跟著對 '+r)}
/* 編輯紀錄關到一半又打開：留著、按一次返回就關（以前會自己關掉，還多一筆要按兩次返回） */
{const r=await p.evaluate(async()=>{const w=t=>new Promise(r=>setTimeout(r,t)),s=()=>(!$('#logOv').hidden?'開':'關')+Back.depth(),o=[];openLog();await w(900);closeLog();await w(120);openLog();await w(1100);o.push(s());history.back();await w(1000);o.push(s());return o.join()});
  ok(r==='開1,關0',tag+' 編輯紀錄關到一半又打開：留著、返回一次就關 '+r)}
ok(!p.errs.length,tag+' 沒有錯誤 '+p.errs.join('|'));
await b.close()}
process.exitCode=bad?1:0})();
