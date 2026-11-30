/* toast1：提示訊息（util.js 的 toast，board.css「提示訊息」段）在最上層、位置在底部分頁列上面。github 模式，固定 8300 埠。
   手機淺色／深色、桌面：提示在最上層（popover）、整個在畫面內、手機不跟分頁列重疊；對話框開著、設定頁開著時也在最上層；淡出後收起。
   SHOTS＝資料夾時存截圖（不 commit）。執行：node toast1.js */
const C=require('./common.js');const fs=require('fs');
let fails=0,passes=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(c)passes++;else fails++};
const DIR=process.env.SHOTS||'';
(async()=>{
  const {b,mk}=await C.setup();
  for(const [name,w,h,sc,touch] of [['手機淺色',412,900,'light',true],['手機深色',412,900,'dark',true],['桌面',1366,820,'light',false]]){
    const p=await mk(w,h,sc,touch);await p.waitForTimeout(1200);
    const st=()=>p.evaluate(()=>{const t=document.getElementById('toast'),r=t.getBoundingClientRect(),tb=document.querySelector('.tabbar'),br=tb&&tb.getBoundingClientRect();let top=false;try{top=t.matches(':popover-open')}catch(_){}
      return {top,op:+getComputedStyle(t).opacity,l:r.left,r:r.right,t:r.top,b:r.bottom,w:innerWidth,h:innerHeight,cx:Math.abs((r.left+r.right)/2-innerWidth/2),
        overlap:!!br&&!(r.bottom<=br.top||r.top>=br.bottom||r.right<=br.left||r.left>=br.right)}});
    await p.evaluate(()=>toast('已儲存'));await p.waitForTimeout(450);
    let s=await st();
    ok(s.top&&s.op>0.95,`${name}：提示在最上層、看得到（${JSON.stringify(s)}）`);
    ok(s.l>=0&&s.r<=s.w&&s.t>=0&&s.b<=s.h&&s.cx<1.5,`${name}：整個在畫面內、左右置中`);
    ok(!s.overlap,`${name}：不跟分頁列重疊`);
    if(DIR)await p.screenshot({path:`${DIR}/${name}_一般.png`});
    /* 很長的提示不超出畫面 */
    await p.evaluate(()=>toast('部分修改已寫入；有的資料剛被別人改過，那部分沒有儲存（還在畫面上）'));await p.waitForTimeout(450);
    s=await st();ok(s.l>=0&&s.r<=s.w&&!s.overlap,`${name}：很長的提示不超出畫面、不壓到分頁列`);
    /* 對話框開著 */
    await p.evaluate(()=>{ask('測試對話框',[],{note:'提示要蓋在對話框上面'})});await p.waitForTimeout(500);
    await p.evaluate(()=>toast('儲存失敗'));await p.waitForTimeout(450);
    s=await st();
    const order=await p.evaluate(()=>{const t=document.getElementById('toast'),d=document.getElementById('dlg');return {dlg:d.open,after:!!(d.compareDocumentPosition(t)&4)||t.matches(':popover-open')}});
    ok(s.top&&s.op>0.95&&order.dlg,`${name}：對話框開著時提示也在最上層`);
    if(DIR)await p.screenshot({path:`${DIR}/${name}_對話框.png`});
    await p.evaluate(()=>document.getElementById('dlg').close());await p.waitForTimeout(300);
    /* 設定頁開著 */
    await p.click('#setBtn');await p.waitForTimeout(900);
    await p.evaluate(()=>toast('已更新'));await p.waitForTimeout(450);
    s=await st();ok(s.top&&s.op>0.95,`${name}：設定頁開著時提示在最上層`);
    if(DIR)await p.screenshot({path:`${DIR}/${name}_設定頁.png`});
    await p.waitForTimeout(2400);
    ok(await p.evaluate(()=>{const t=document.getElementById('toast');let o=true;try{o=t.matches(':popover-open')}catch(_){}return !o&&!t.classList.contains('show')}),`${name}：淡出後收起`);
    ok(!p.errs.filter(e=>!/404|Failed to load resource/.test(e)).length,`${name}：沒有頁面錯誤 ${p.errs.join(' | ')}`);
    await p.context().close();
  }
  await b.close();console.log(fails?`失敗 ${fails} 項（通過 ${passes}）`:`全部通過（${passes} 項）`);process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
