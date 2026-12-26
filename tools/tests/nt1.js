/* 通知（notify.js）：鈴鐺數字（逾期數）、通知頁只有清點、Esc 回到原來的分頁；桌面 1300 深色、手機 412 淺色。固定 8300 埠。
   清點的內容與操作在 ui6.js；「未來一週」分頁也在 ui6.js。
   2026-12-25：今日／明日卡片、海報月曆、今日層、月份選單的斷言拿掉（那些畫面換成「未來一週」與主頁的日曆） */
const c=require('./common');(async()=>{const {b,mk}=await c.setup();let bad=0;const say=(v,m)=>{console.log((v?'OK ':'FAIL ')+m);if(!v)bad++};
for(const [w,h,sc,tc] of [[1300,900,'dark',false],[412,860,'light',true]]){const p=await mk(w,h,sc,tc);
 await p.evaluate(()=>{const t=today(),e=state.events.find(x=>!x.doneAt);e.times=[{id:'tA',label:'開會',start:t+'T23:58',end:'',place:'行政大樓'},{id:'tB',label:'問卷期間',start:t,end:addDays(t,4),place:''},{id:'tC',label:'明日回覆',start:addDays(t,1),end:'',place:''}];render()});
 /* 鈴鐺數字＝逾期數（ui-04）：上面的時間標記都沒有連到行（沒有勾選狀態）→ 不算，數字是空的；加一行連到過去時間、沒勾的 → 1 */
 {const bd=await p.evaluate(()=>{const e=state.events.find(x=>!x.doneAt),a=$('#notiBtn .noti-n').textContent;e.times.push({id:'tZ',label:'過期',start:addDays(today(),-2),end:'',place:''});e.blocks=[...(e.blocks||[]),{id:'bZ',text:'過期',check:false,timeId:'tZ'}];render();
    const b=$('#notiBtn .noti-n').textContent;e.times=e.times.filter(x=>x.id!=='tZ');e.blocks=e.blocks.filter(x=>x.id!=='bZ');render();return [a,b,$('#notiBtn .noti-n').textContent]});
  say(bd[0]===''&&bd[1]==='1'&&bd[2]==='',`${w} 鈴鐺＝逾期數：時間標記沒有連到行時是空的（${JSON.stringify(bd[0])}），加一行過期沒勾的變 ${bd[1]}，拿掉回到空的`)}
 /* 通知鈕：只有清點（沒有「未來一週」的卡片），Esc 回到原來的分頁 */
 await p.click('#tabbar .tab[data-tab="cal"]');await p.waitForTimeout(900);
 await p.click('#notiBtn');await p.waitForTimeout(900);
 const np=await p.evaluate(()=>[notiOpen,$('#notiPage').classList.contains('cur'),!!$('#notiPage .nt-tally'),document.querySelectorAll('#notiPage .nx-c').length,$('#dSearch').hidden]);
 say(np[0]&&np[1]&&np[2]&&np[3]===0&&np[4],`${w} 通知頁只有清點、沒有搜尋列 ${np}`);
 await p.keyboard.press('Escape');await p.waitForTimeout(800);const cl=await p.evaluate(()=>[notiOpen,$('#notiPage').classList.contains('cur'),curSec,$('#calPage').classList.contains('cur')]);say(!cl[0]&&!cl[1]&&cl[2]==='cal'&&cl[3],`${w} Esc 回到「未來一週」 ${cl}`);
 const er=p.errs.filter(x=>!x.includes('404'));say(!er.length,`${w} 沒有錯誤 ${JSON.stringify(er)}`)}
await b.close();process.exit(bad?1:0)})();
