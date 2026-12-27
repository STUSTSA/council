/* bk1：手機的返回（主頁進部門、設定、拖曳返回停用、點標誌回主頁）。只印數值給人看，不判斷對錯 */
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:'dark',serviceWorkers:'block'});await ctx.addInitScript(sc=>{try{if(sc==='dark'&&!localStorage.getItem('stustsa-ui'))localStorage.setItem('stustsa-ui','{"pal":"fin","mode":"dark"}')}catch(_){}},'dark');   /* 沒選過深淺色一律淺色（2026-11-29）：要測深色就先選好 */
await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));await ctx.route('https://api.github.com/**',r=>r.fulfill({status:404,body:'{}'}));
const p=await ctx.newPage();const e=[];p.on('pageerror',x=>e.push(x.message));
await p.goto('http://127.0.0.1:8300/home.html');await p.waitForTimeout(1200);
await p.evaluate(()=>document.querySelector('.hm-wc[href="index.html?d=rights"]').click());   /* ui-07：主頁改成卡片堆，焦點卡（權益部）用鍵盤式的點擊進入（舊的 #srList 隱藏連結已拿掉） */await p.waitForTimeout(2000);console.log('on board',p.url());
const st=()=>p.evaluate(()=>({len:history.length,state:history.state,set:setOpen,week:document.querySelector('#pager').scrollLeft>40}));
await p.click('#setBtn');await p.waitForTimeout(700);console.log('settings open',await st());
await p.goBack();await p.waitForTimeout(700);console.log('after back',await st(),p.url());
// 拖曳返回手勢已停用（back.js 的 GESTURE=false）：拖了設定頁要還開著、沒有形變
await p.click('#setBtn');await p.waitForTimeout(700);
const cdp=await ctx.newCDPSession(p);
const tp=async(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:400}]});
await tp('touchStart',5);for(let x=20;x<=260;x+=20){await tp('touchMove',x);await p.waitForTimeout(16)}
console.log('mid-drag transform',await p.evaluate(()=>$('#setOv').style.transform));
await tp('touchEnd',260);await p.waitForTimeout(900);console.log('after gesture（停用，set 應為 true）',await st(),await p.evaluate(()=>$('#setOv').style.transform));
// cancel gesture short（設定還開著，不用再打開）
await tp('touchStart',5);for(let x=20;x<=60;x+=20){await tp('touchMove',x);await p.waitForTimeout(40)}await p.waitForTimeout(200);await tp('touchEnd',60);await p.waitForTimeout(700);console.log('short drag keeps',await st());
await p.click('#setBtn');   /* ui-08：設定頁沒有「關閉」，再按設定鍵＝關閉 */await p.waitForTimeout(600);
// gesture on main（停用，應該留在 index.html）
await tp('touchStart',5);for(let x=20;x<=300;x+=20){await tp('touchMove',x);await p.waitForTimeout(16)}await tp('touchEnd',300);await p.waitForTimeout(2000);console.log('main gesture ->',p.url());
// logo link
await p.goto('http://127.0.0.1:8300/index.html?d=finance');await p.waitForTimeout(1500);await p.click('.dh-home')   /* ui-04 起頁首換成標題列：首頁鍵 */;await p.waitForTimeout(1500);console.log('logo ->',p.url());
console.log('errs',e.filter(x=>!x.includes('404')));await b.close()})();
