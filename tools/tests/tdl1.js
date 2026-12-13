/* 手機「今日」卡片：點了展開成全螢幕、關閉時收回卡片的那一段（tdCardLand），卡片要留在原本的位置（只縮放，不跳到頂端）。
   2026-12-13：手機通知頁的四張疊卡拿掉，今日／明日卡片搬到工具列的「行事曆」分頁（#calPage）；明日卡片改成跳到行事曆的那一天（不展開），所以只量今日。
   逐格記錄被點那張卡片的實際位置（getBoundingClientRect 的 top）與縮放；4 倍 CPU 降速。固定 8300 埠 */
const c=require('./common');(async()=>{const {b,mk}=await c.setup();let bad=0;
for(const i of [0]){const p=await mk(412,860,'light',true);
 const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 await p.click('#tabbar .tab[data-tab="cal"]');await p.waitForTimeout(1200);
 const sel='#calPage .nd-card.today',top0=await p.evaluate(s=>$(s).getBoundingClientRect().top,sel);
 await p.click(sel);await p.waitForTimeout(1500);
 const open=await p.evaluate(()=>todayOpen);
 await p.keyboard.press('Escape');
 const tr=await p.evaluate(s=>new Promise(res=>{const out=[],t0=performance.now(),card=$(s);(function f(){const t=performance.now()-t0,r=card.getBoundingClientRect();
   out.push([Math.round(t),Math.round(r.top),+(r.width/card.offsetWidth).toFixed(3),$('#todayOv').hidden?'card':'ov']);if(t<1600)requestAnimationFrame(f);else res(out)})()}),sel);
 const land=tr.filter(x=>x[3]==='card'),jump=Math.max(...land.map(x=>Math.abs(x[1]-top0)));
 console.log('今日','open',open,'top0',top0,'land 最大位移',jump,'px; 縮放 min',Math.min(...land.map(x=>x[2])),'end',land.at(-1));
 console.log('  samples',tr.filter((x,k)=>k%3===0).map(x=>x.join(':')).join(' '));
 if(jump>12)bad++;console.log('  errs',p.errs);await p.close()}
console.log(bad?'FAIL':'PASS');await b.close()})();
