/* wkr1：電腦版完成紀錄左邊的週疊卡（2026-12-15，DievE：捲動會卡、位置奇怪）。1229×556（1536×695 的 125% 縮放），頁面時間 2026-12-15。
   檢查：頁面往下捲時週疊卡黏在搜尋列下面、不被蓋住；疊卡的陰影是小一號（--wal-shadow）；週卡上的張數寫「N 張完成」。截圖：wkr1_top.png、wkr1_sc.png */
const c=require('./common');
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const {b,mk}=await c.setup(__dirname+'/data_test.json');const dir=process.env.SHOTS||'.';
const p=await mk(1229,556,'light',false);await p.context().clock.setFixedTime(new Date('2026-12-15T10:00:00'));await p.reload();await p.waitForTimeout(2000);
await p.evaluate(()=>setSection('done',{instant:true}));await p.waitForTimeout(800);
await p.evaluate(()=>doneWeekShow('2026-10-19'));await p.waitForTimeout(1200);
await p.screenshot({path:dir+'/wkr1_top.png'});
await p.evaluate(()=>{pageSc().scrollTop=400});await p.waitForTimeout(600);
await p.screenshot({path:dir+'/wkr1_sc.png'});
const m=await p.evaluate(()=>{const ds=document.querySelector('.dsrow').getBoundingClientRect(),cards=[...document.querySelectorAll('#wksWal .hm-wc')].filter(x=>+getComputedStyle(x).opacity>.05).map(x=>x.getBoundingClientRect()).filter(r=>r.height),rail=document.querySelector('#doneRail').getBoundingClientRect();
 return {sc:pageSc().scrollTop,dsb:ds.bottom,rt:rail.top,minTop:Math.min(...cards.map(r=>r.top)),sh:getComputedStyle(document.querySelector('#wksWal .hm-wc')).boxShadow,n:document.querySelector('#wksWal .hm-wc.on .hm-n').textContent}});
console.log(JSON.stringify(m));
ok(m.sc>100,'頁面有往下捲：'+m.sc);
ok(m.rt>=m.dsb&&m.minTop>=m.dsb-1,'週疊卡在搜尋列下面（不被蓋住）：疊卡上緣 '+Math.round(m.minTop)+' ≥ 搜尋列下緣 '+Math.round(m.dsb));
ok(/-6px 14px -6px/.test(m.sh),'電腦版疊卡陰影小一號：'+m.sh);
ok(/^\d+張完成$/.test(m.n),'張數寫「N 張完成」：'+m.n);
await b.close();console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
