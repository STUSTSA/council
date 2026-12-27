/* ts1：時間膠囊（dialog.js 的 tsHTML；2026-12-07 DievE：秘書處結束時間選不了、進度選時間沒有滾輪與新框框）。
   進度期間、完成日期、對話框的日期都用這一套：虛線「--:--」點了填預設值、滾輪與方向鍵一格一格調、清除鈕；值在隱藏欄，evTimeParts 讀得到。固定 8300 埠 */
const {chromium,devices}=require('playwright');
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
 const b=await chromium.launch();
 for(const mob of [true,false]){const tag=mob?'手機':'電腦';
 const ctx=await b.newContext(mob?{...devices['Pixel 7'],serviceWorkers:'block'}:{viewport:{width:1366,height:850},serviceWorkers:'block'});
 await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 await ctx.route(/gstatic|api\.github/,r=>r.fulfill({status:404,body:''}));
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://127.0.0.1:8300/index.html');await p.waitForFunction(()=>typeof state!=='undefined'&&state.events,null,{timeout:15000});await p.waitForTimeout(1200);
 await p.evaluate(()=>{window.__pk=[];HTMLInputElement.prototype.showPicker=function(){window.__pk.push(this.type)}});
 await p.evaluate(()=>{const T=(kind,k,label,value,clear)=>tsHTML({kind,attr:`data-e="${k}"`,value,label,clear});const d=document.createElement('div');d.className='evf open';d.id='tbox';d.style.cssText='position:fixed;left:10px;top:120px;right:10px;z-index:99;background:var(--bg)';d.innerHTML=`<div class="evf-ed"><span class="evf-when">${T('date','sd','日期',today())}${T('time','st','時刻','',true)}～${T('date','ed','結束日期','',true)}${T('time','et','結束時刻','',true)}</span></div>`;document.body.append(d)});
 const g=n=>p.$eval(`#tbox [data-e="${n}"]`,e=>e.value);
 ok(await p.$$eval('#tbox input[type=date],#tbox input[placeholder="時刻"]',x=>x.length)===0,tag+' 沒有原生日期框、手打時刻欄');
 await p.click('#tbox .ts-f:has([data-e="st"]) [data-tsset]');const st=await g('st');
 ok(/^\d\d:\d[05]$/.test(st),tag+' 開始時刻：點虛線填現在（取到 5 分鐘）'+st);
 await p.click('#tbox .ts-f:has([data-e="et"]) [data-tsset]');const et0=await g('et');
 ok(+et0.slice(0,2)===Math.min(23,+st.slice(0,2)+1)&&et0.slice(3)===st.slice(3),tag+' 結束時刻：點虛線＝開始＋1 小時 '+et0);
 const m=await p.$eval('#tbox .ts-f:has([data-e="et"]) .sg[data-sg="h"]',e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]});
 await p.mouse.move(...m);await p.mouse.wheel(0,-100);await p.waitForTimeout(120);
 const et1=await g('et');ok(+et1.slice(0,2)===(+et0.slice(0,2)+1)%24,tag+' 滾輪往上＝結束時 +1：'+et1);
 await p.keyboard.press('ArrowDown');ok(await g('et')===et0,tag+' 方向鍵往下＝-1');
 await p.click('#tbox .ts-f:has([data-e="et"]) .sg[data-sg="m"]');ok((await p.evaluate(()=>window.__pk))[0]==='time',tag+' 點分鐘＝叫出系統錶盤');
 await p.click('#tbox .ts-f:has([data-e="ed"]) [data-tsset]');const sd=await g('sd'),ed=await g('ed');
 ok(ed===await p.evaluate(d=>addDays(d,1),sd),tag+' 結束日期：點 + 填開始日的隔天');
 const pr=await p.evaluate(()=>{const v=n=>document.querySelector(`#tbox [data-e="${n}"]`).value;return evTimeParts({label:'開會',sd:v('sd'),st:v('st'),ed:v('ed'),et:v('et')})});
 ok(pr.start===sd+'T'+st&&pr.end===ed+'T'+et0,tag+' evTimeParts 讀得到隱藏欄：'+JSON.stringify(pr));
 await p.click('#tbox .ts-f:has([data-e="ed"]) [data-tsclr]');ok(await g('ed')===''&&!!await p.$('#tbox .ts-f:has([data-e="ed"]) [data-tsset]'),tag+' 清除結束日期回到虛線');
 /* 對話框的日期 */
 await p.evaluate(()=>{document.getElementById('tbox').remove();window.__r=ask('測試',[{name:'date',label:'日期',type:'date',value:'2026-12-07',hint:v=>v}])});await p.waitForTimeout(500);
 ok(!(await p.$('#dlgForm input[type=date]'))&&!!(await p.$('#dlgForm .ts-f [data-sg="d"]')),tag+' 對話框日期＝時間膠囊');
 await p.focus('#dlgForm .ts-f .sg');await p.keyboard.press('ArrowUp');
 ok(await p.$eval('#dlgForm [data-hint="date"]',e=>e.textContent)==='2026-12-08',tag+' 對話框：調整後旁邊的提示跟著變');
 await p.click('#dlgForm [data-act=ok]');ok((await p.evaluate(()=>window.__r)).date==='2026-12-08',tag+' 對話框送出的值');
 ok(!errs.length,tag+' 沒有頁面錯誤 '+errs.join('|'));
 await ctx.close()}
 await b.close();console.log(bad?`${bad} 項失敗`:'全部通過');process.exit(bad?1:0)})();
