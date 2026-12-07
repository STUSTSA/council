/* sg1：時間頁按住時、分、日期上下滑（觸控）或滾輪（電腦）調整時，整個畫面不能跟著動（2026-12-07 DievE 回報）。
   以前頁面在頂端／底端時，頁面的拉到底回彈（nav.js 的 elastic）也收到同一個手勢，整頁被拉著走。固定 8300 埠 */
const c=require('./common');
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
let {b,mk,login}=await c.setup();
const open=async p=>{await p.waitForFunction(()=>!document.body.classList.contains('intro'));await p.waitForTimeout(600);await login(p);await p.waitForTimeout(1200);
  await p.evaluate(()=>{HTMLInputElement.prototype.showPicker=function(){}});
  if(await p.locator('#addEvent').isVisible()){await p.click('#addEvent');await p.waitForTimeout(500);await p.click('[data-fabadd="time"]')}else{await p.evaluate(()=>fabOpen());await p.waitForTimeout(500);await p.click('[data-fabadd="time"]')}await p.waitForSelector('.lc-ed [data-kptitle]');await p.waitForTimeout(400);
  await p.click('[data-lctool="time"]');await p.waitForTimeout(700)};
/* 頁面有沒有被拉走：所有捲動容器的內層 transform、捲動位置 */
const look=p=>p.evaluate(()=>[...document.querySelectorAll('#wrapIn,#pageMain .wrap')].map(x=>x.style.transform||'').join('|')+'#'+[$('#wrapSc'),$('#pageMain'),document.scrollingElement].map(x=>x?Math.round(x.scrollTop):'').join(','));
const t=p=>p.evaluate(()=>{const e=kpEv();return e.times[0].start});
/* 手機：按住「時」往下滑、往上滑 */
{const p=await mk(412,900,'light',true);await open(p);
  const cdp=await p.context().newCDPSession(p);const base=await look(p);
  for(const [dir,off] of [[1,0],[-1,0],[-1,-7]]){const bx=await p.locator('.lc-ed .sg[data-sg="h"]').boundingBox(),x=bx.x+bx.width/2,y=bx.y+bx.height/2+off,t0=await t(p);let moved=[];
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=10;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dir*i*12}]});await p.waitForTimeout(16);const l=await look(p);if(l!==base)moved.push(l)}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(700);
    ok(!moved.length,`手機${dir>0?'往下':'往上'}滑時間${off?'（按在數字上方一點）':''}：頁面不動 ${moved.slice(0,2).join(' / ')}`);ok((await t(p))!==t0,'時間有跟著調整 '+t0+' → '+await t(p))}
  ok(!p.errs.length,'手機沒有錯誤 '+p.errs.join('|'));await p.context().close()}
/* 電腦：滑鼠停在「分」上滾輪（另開一份測試資料：同一份資料第二次登入會變成選既有身分） */
await b.close();({b,mk,login}=await c.setup());
{const p=await mk(1366,768,'light',false);await open(p);const base=await look(p);
  const bx=await p.locator('.lc-ed .sg[data-sg="m"]').boundingBox();await p.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);const t0=await t(p);let moved=[];
  for(const d of [-100,-100,-100,100,100,100,100]){await p.mouse.wheel(0,d);await p.waitForTimeout(90);const l=await look(p);if(l!==base)moved.push(l)}
  ok(!moved.length,'電腦滾輪調時間：頁面不回彈 '+moved.slice(0,2).join(' / '));ok((await t(p))!==t0,'時間有跟著調整 '+t0+' → '+await t(p));
  ok(!p.errs.length,'電腦沒有錯誤 '+p.errs.join('|'));await p.context().close()}
await b.close();process.exitCode=bad?1:0})();
