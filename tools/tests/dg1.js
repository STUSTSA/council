/* dg1：即時回報「長按拖到角落」被打斷時要回復原狀（core/js/live.js）。固定 8300 埠，github 模式，手機 412（觸控）。
   拖到標題列、搜尋列的位置：卡片在它們上面、沒被清單的捲動區裁掉，原本的位置空著（清單不塌）；
   拖到一半畫面重畫（別人存檔、雲端推新資料）：拖著的卡片還在最上層、放開後回原位；
   放開的訊號沒收到（手指下的節點被換掉、系統手勢）後再碰畫面、切到背景、換分頁：卡片、兩個角落、清單都回原狀。截圖到 SHOTS */
const c=require('./common');const OUT=process.env.SHOTS||'.';
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const {b,mk,login}=await c.setup();const p=await mk(412,880,'light',true);
await p.waitForFunction(()=>!document.body.classList.contains('intro'));await login(p);await p.waitForTimeout(1200);
const cdp=await p.context().newCDPSession(p);
const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y])=>({x,y}))});
const first=()=>p.evaluate(()=>{const r=document.querySelector('#events .cp').getBoundingClientRect();return [Math.round(r.left+r.width/2),Math.round(r.top+r.height/2)]});
const st=()=>p.evaluate(()=>{const e=document.querySelector('#events .cp'),r=e.getBoundingClientRect(),s=getComputedStyle(e);return {drag:e.classList.contains('drag'),tf:e.style.transform,bg:e.style.backgroundColor,z:s.zIndex,top:Math.round(r.top),
  zones:document.querySelectorAll('.lz.show,.lz.hot').length,html:document.documentElement.classList.contains('ev-drag-on'),over:document.querySelectorAll('.cp.over').length,hold:document.querySelectorAll('#events .cp-hold').length,pin:e.style.left||e.style.top||e.style.width||e.style.height}});
const clean=s=>!s.drag&&!s.tf&&!s.bg&&s.zones===0&&!s.html&&s.over===0&&s.hold===0&&!s.pin;
const hold=async()=>{const [x,y]=await first();await T('touchStart',[[x,y]]);await p.waitForTimeout(450);for(let i=1;i<=6;i++){await T('touchMove',[[x+i*5,y-i*20]]);await p.waitForTimeout(30)}return [x+30,y-120]};
const home=(await st()).top,next0=await p.evaluate(()=>Math.round(document.querySelectorAll('#events .cp')[1].getBoundingClientRect().top));
/* 一、拖到一半畫面重畫 */
let at=await hold();let s=await st();ok(s.drag&&s.zones===2&&s.html,'長按拖曳中：卡片浮起、兩個角落出現 '+JSON.stringify(s));
const top=await p.evaluate(()=>{const e=document.querySelector('#events .cp.drag'),r=e.getBoundingClientRect(),sr=document.querySelector('#dsRow').getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(sr.top+sr.height/2);
  const hit=document.elementFromPoint(x,y),nx=document.querySelectorAll('#events .cp')[1].getBoundingClientRect();return {onTop:!!hit&&hit.closest('.cp')===e,inSearch:r.top<y&&r.bottom>y,hold:document.querySelectorAll('#events .cp-hold').length,nextTop:Math.round(nx.top)}});
ok(top.inSearch&&top.onTop&&top.hold===1&&top.nextTop===next0,'拖到搜尋列的位置：卡片在最上面、沒被裁掉，清單沒塌 '+JSON.stringify(top));
await p.screenshot({path:`${OUT}/dg1_拖曳中.png`});
await p.evaluate(()=>render());await p.waitForTimeout(200);
const top2=await p.evaluate(()=>({hold:document.querySelectorAll('#events .cp-hold').length,nextTop:Math.round(document.querySelectorAll('#events .cp')[1].getBoundingClientRect().top)}));
ok(top2.hold===1&&top2.nextTop===next0,'重畫後佔位還在、清單沒塌 '+JSON.stringify(top2));
s=await st();ok(s.drag&&s.z==='33'&&s.tf,'拖到一半重畫：卡片還在最上層、沒掉到標題列下面 '+JSON.stringify(s));
await p.screenshot({path:`${OUT}/dg1_拖曳中重畫.png`});
await T('touchEnd',[]);await p.waitForTimeout(700);
s=await st();ok(clean(s)&&s.top===home,'放開：卡片回原位、角落收掉 '+JSON.stringify(s));
/* 二、放開的訊號沒收到（手指下的節點在拖曳中被換掉）：再碰一下畫面就回復 */
const [x0,y0]=await first();
await p.evaluate(([x,y])=>{window.__t=document.elementFromPoint(x,y)},[x0,y0]);
await T('touchStart',[[x0,y0]]);await p.waitForTimeout(450);await T('touchMove',[[x0+20,y0-60]]);await p.waitForTimeout(40);
await p.evaluate(()=>{const t=window.__t,cp=t.closest('.cp');if(t!==cp)t.replaceWith(t.cloneNode(true));else{const k=cp.firstElementChild;k.replaceWith(k.cloneNode(true))}});
await T('touchMove',[[x0+30,y0-120]]);await p.waitForTimeout(60);await T('touchEnd',[]);await p.waitForTimeout(700);
s=await st();ok(clean(s)&&s.top===home,'手指下的節點被換掉後放開：照樣回原狀 '+JSON.stringify(s));
await p.screenshot({path:`${OUT}/dg1_放開後.png`});
/* 三、拖到一半切到背景（按主畫面鍵、來電、系統手勢） */
at=await hold();await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))});await p.waitForTimeout(700);
s=await st();ok(clean(s)&&s.top===home,'拖到一半切到背景：回原狀 '+JSON.stringify(s));
await p.evaluate(()=>{delete document.hidden});await T('touchEnd',[]);await p.waitForTimeout(300);
/* 四、拖到一半換分頁（程式切換） */
at=await hold();await p.evaluate(()=>setSection('progress'));await p.waitForTimeout(900);
const z=await p.evaluate(()=>({zones:document.querySelectorAll('.lz.show,.lz.hot').length,html:document.documentElement.classList.contains('ev-drag-on')}));
ok(z.zones===0&&!z.html,'拖到一半換分頁：角落收掉 '+JSON.stringify(z));
await T('touchEnd',[]);await p.evaluate(()=>setSection('live'));await p.waitForTimeout(1200);
s=await st();ok(clean(s)&&s.top===home,'回即時回報：卡片在原位 '+JSON.stringify(s));
/* 五、拖到一半那張卡片被別人結案（重畫後不見了） */
at=await hold();await p.evaluate(()=>{liveOrder()[0].doneAt=today();render()});await p.waitForTimeout(500);
const g=await p.evaluate(()=>({zones:document.querySelectorAll('.lz.show,.lz.hot').length,html:document.documentElement.classList.contains('ev-drag-on'),stray:[...document.querySelectorAll('#events .cp')].filter(e=>e.classList.contains('drag')||e.style.transform).length+document.querySelectorAll('#events .cp-hold').length}));
ok(g.zones===0&&!g.html&&g.stray===0,'拖著的卡片在重畫後不見了：角落收掉、沒有殘留 '+JSON.stringify(g));
await T('touchEnd',[]);
/* 六、桌面 1366（滑鼠拖 6px 起）：拖到標題列上放開，回原位 */
{const h2=await c.setup(),q=await h2.mk(1366,800,'light',false);await q.waitForFunction(()=>!document.body.classList.contains('intro'));await h2.login(q);await q.waitForTimeout(1200);
 const r=await q.evaluate(()=>{const b=document.querySelector('#events .cp').getBoundingClientRect();return [Math.round(b.left+b.width/2),Math.round(b.top+b.height/2),Math.round(b.left),Math.round(b.top),Math.round(b.width)]});
 await q.mouse.move(r[0],r[1]);await q.mouse.down();await q.mouse.move(r[0]+10,r[1]-10,{steps:3});await q.mouse.move(r[0]+40,40,{steps:6});await q.waitForTimeout(150);
 const m=await q.evaluate(()=>{const e=document.querySelector('#events .cp.drag');if(!e)return null;const b=e.getBoundingClientRect(),x=Math.round(b.left+b.width/2),y=Math.round(b.top+b.height/2),h=document.elementFromPoint(x,y);return {onTop:!!h&&h.closest('.cp')===e,w:Math.round(e.offsetWidth),hold:document.querySelectorAll('#events .cp-hold').length}});
 ok(m&&m.onTop&&m.w===r[4]&&m.hold===1,'桌面拖曳中：卡片在最上面、寬度不變 '+JSON.stringify(m));
 await q.screenshot({path:`${OUT}/dg1_桌面拖曳中.png`});
 await q.mouse.up();await q.waitForTimeout(700);
 const a=await q.evaluate(()=>{const e=document.querySelector('#events .cp'),b=e.getBoundingClientRect();return {l:Math.round(b.left),t:Math.round(b.top),w:Math.round(b.width),drag:e.classList.contains('drag'),hold:document.querySelectorAll('#events .cp-hold').length,z:document.querySelectorAll('.lz.show').length}});
 ok(a.l===r[2]&&a.t===r[3]&&a.w===r[4]&&!a.drag&&a.hold===0&&a.z===0,'桌面放開：回原位 '+JSON.stringify(a));
 const e2=q.errs.filter(e=>!/404/.test(e));ok(!e2.length,'桌面沒有錯誤 '+e2.join(' | '));await h2.b.close()}
const errs=p.errs.filter(e=>!/404/.test(e));ok(!errs.length,'沒有錯誤 '+errs.join(' | '));
await b.close();process.exit(bad?1:0)})();
