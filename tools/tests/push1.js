/* 通知提醒（2026-12-21，core/js/push.js、sw.js 的 push／notificationclick、主頁設定層一列）：
   1 主頁設定層有「通知提醒」；2 沒登入＝登入列；3 瀏覽器開啟→存代號→試一則／關閉；4 Android App（假的 CouncilApp）開啟存成 android；
   5 iPhone 沒加入主畫面＝步驟；6 sw.js 的 push 事件顯示通知、點通知只開本站網址（node vm，不開瀏覽器）。
   截圖寫到 /tmp/push1-*.png（不 commit）。用法：在暫存站台（python3 -m http.server 8300）下 node push1.js */
const {chromium,devices}=require('playwright');const fs=require('fs'),vm=require('vm'),assert=require('assert');
const SITE='http://127.0.0.1:8300/';let fail=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)fail++};
const MOCK=`try{Object.defineProperty(Notification,'permission',{get:()=>'default'})}catch(_){}window.__pt={saved:[],removed:[]};window.BoardPush={init(){return this},webSupported:async()=>true,webToken:async()=>'web-token-'+'x'.repeat(30),webDrop:async()=>{},
  save:async(t,p)=>{__pt.saved.push(p);return 'f'.repeat(64)},remove:async id=>{__pt.removed.push(id)}};`;
async function ctxOf(b,o={}){
  const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',...o});
  await c.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
  await c.route(/\/dept\/config\.js(\?|$)/,async r=>{const res=await r.fetch();r.fulfill({response:res,body:(await res.text()).replace(/(\{ id: "[a-z]+",[^\n]*?), source: "[a-z]+"/g,'$1')})});   /* 全部當 github 模式：不連 Firebase */
  await c.route(/\/core\/js\/push\.js(\?|$)/,async r=>{const res=await r.fetch();r.fulfill({response:res,body:(await res.text()).replace('const PUSH_VAPID="";','const PUSH_VAPID="TEST-VAPID";')})});
  return c;
}
const hubText=p=>p.$eval('.set-hub',e=>e.innerText).catch(()=>'');
async function openPush(p,signed,role=true){
  await p.goto(SITE+'index.html?d=rights');await p.waitForTimeout(1500);
  if(signed)await p.evaluate(r=>{acct.user={uid:'u1',email:'u1@x',name:'u1'};acct.roles=r?{depts:{rights:'editor'}}:{depts:{}}},role);
  await p.evaluate(()=>setShared('push'));await p.waitForTimeout(900);
}
(async()=>{
  const b=await chromium.launch();
  { /* 1 主頁設定層 */
    const c=await ctxOf(b),p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
    await p.goto(SITE+'home.html');await p.waitForTimeout(1500);await p.click('#hmSet');await p.waitForTimeout(800);
    const rows=await p.$$eval('#hmSetLy .set-row .sr-t',a=>a.map(x=>x.textContent));
    ok(rows.includes('通知提醒')&&rows.indexOf('通知提醒')===1,'主頁設定層第二列是通知提醒：'+rows.join('、'));
    await p.screenshot({path:'/tmp/push1-home.png'});
    ok(!p.errs.length,'主頁沒有錯誤 '+p.errs.join(' | '));await c.close();
  }
  { /* 2 沒登入 */
    const c=await ctxOf(b),p=await c.newPage();await openPush(p,false);
    const t=await hubText(p);ok(/通知提醒/.test(t)&&/登入後才能開啟/.test(t)&&/用 Google 登入/.test(t),'沒登入：狀態與登入列');
    await openPush(p,true,false);const t2=await hubText(p);ok(/部門成員/.test(t2)&&!(await p.$('.set-hub [data-hub="on"]')),'登入但沒有部門角色：說明、沒有開啟列');await c.close();
  }
  { /* 3 瀏覽器 */
    const c=await ctxOf(b);await c.addInitScript(MOCK);await c.grantPermissions(['notifications'],{origin:SITE.slice(0,-1)});
    const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));await openPush(p,true);
    let t=await hubText(p);ok(/目前\s*關閉/.test(t)&&/開啟通知/.test(t),'登入、還沒開：狀態「關閉」＋開啟列');
    await p.screenshot({path:'/tmp/push1-off.png'});
    await p.click('.set-hub [data-hub="on"]');await p.waitForTimeout(800);
    const st=await p.evaluate(()=>({s:__pt.saved,d:localStorage.getItem('push-doc')}));
    ok(st.s[0]==='web'&&st.d==='f'.repeat(64),'開啟：存成 web、這台裝置記住文件 ID');
    t=await hubText(p);ok(/已開啟/.test(t)&&/試一則通知/.test(t)&&/關閉通知/.test(t),'開啟後：狀態已開啟、試一則、關閉');
    await p.screenshot({path:'/tmp/push1-on.png'});
    await p.click('.set-hub [data-hub="off"]');await p.waitForTimeout(800);
    const st2=await p.evaluate(()=>({r:__pt.removed,d:localStorage.getItem('push-doc')}));
    ok(st2.r.includes('f'.repeat(64))&&!st2.d,'關閉：刪掉那一份、忘記文件 ID');
    ok(!p.errs.length,'沒有錯誤 '+p.errs.join(' | '));
    /* 深色 */
    await p.evaluate(()=>{localStorage.setItem('stustsa-ui','{"pal":"fin","mode":"dark"}')});await openPush(p,true);await p.screenshot({path:'/tmp/push1-dark.png'});
    /* 電腦寬度（右側面板） */
    await p.setViewportSize({width:1366,height:800});await openPush(p,true);await p.screenshot({path:'/tmp/push1-1366.png'});
    ok(/開啟通知/.test(await hubText(p)),'電腦寬度：右側面板也有開啟列');
    await c.close();
  }
  { /* 4 Android App */
    const c=await ctxOf(b,{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36; wv'});
    await c.addInitScript(MOCK+`window.__app=[];window.CouncilApp={login(){},print(){},themeColor(){},pushState:()=>'default',
      pushEnable(){__app.push('enable');setTimeout(()=>dispatchEvent(new CustomEvent('app-push',{detail:{state:'granted',token:'app-token-'+'y'.repeat(30)}})),60)},
      pushDisable(){__app.push('disable')},pushTest(){__app.push('test')}};`);
    const p=await c.newPage();await openPush(p,true);
    await p.click('.set-hub [data-hub="on"]');await p.waitForTimeout(800);
    ok((await p.evaluate(()=>__pt.saved[0]))==='android','App：存成 android');
    await p.click('.set-hub [data-hub="test"]');await p.click('.set-hub [data-hub="off"]');await p.waitForTimeout(500);
    ok((await p.evaluate(()=>__app.join(',')))==='enable,test,disable','App：叫原生開啟、試一則、關閉');
    await p.evaluate(async()=>{pushDocSet('f'.repeat(64));await pushForget()});ok((await p.evaluate(()=>__app.join(',')))==='enable,test,disable,disable','App：登出前也叫原生取消');
    await c.close();
    const c2=await ctxOf(b,{userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36; wv'});
    await c2.addInitScript(`window.CouncilApp={login(){},print(){},themeColor(){}};`);
    const p2=await c2.newPage();await openPush(p2,true);
    ok(/下載新版重裝/.test(await hubText(p2)),'舊版 App：請重裝新版');await c2.close();
  }
  { /* 5 iPhone Safari 分頁 */
    const c=await ctxOf(b,{...devices['iPhone 13'],serviceWorkers:'block'});const p=await c.newPage();await openPush(p,true);
    const t=await hubText(p);ok(/加入主畫面/.test(t)&&/從主畫面的 Working 打開/.test(t)&&!(await p.$('.set-hub [data-hub="on"]')),'iPhone 沒加入主畫面：步驟、沒有開啟列');
    await p.screenshot({path:'/tmp/push1-ios.png'});await c.close();
  }
  await b.close();
  { /* 6 sw.js */
    const L={},shown=[],opened=[];const scope='https://stustsa.github.io/council/';
    const self={addEventListener:(k,f)=>(L[k]=f),registration:{scope,showNotification:(t,o)=>{shown.push([t,o]);return Promise.resolve()}},
      clients:{matchAll:async()=>[],openWindow:async u=>opened.push(u),claim:async()=>{}},skipWaiting(){}};
    vm.runInNewContext(fs.readFileSync(__dirname+'/../../sw.js','utf8'),{self,caches:{},URL,location:{origin:'https://stustsa.github.io'},Request:function(){},fetch:()=>{},Map,Date,Promise,console});
    const ev=d=>{let w;L.push({data:{json:()=>d},waitUntil:p=>(w=p)});return w};
    await ev({data:{title:'權益部・還沒有更新',body:'b',url:scope+'index.html?d=rights',tag:'remind-rights'}});
    ok(shown[0][0]==='權益部・還沒有更新'&&shown[0][1].data.url===scope+'index.html?d=rights'&&shown[0][1].tag==='remind-rights','sw：顯示通知、帶網址與 tag');
    await ev({data:{title:'x',url:'https://evil.example/'}});ok(shown[1][1].data.url===scope+'home.html','sw：外站網址改成首頁');
    let w;L.push({data:{json:()=>{throw new Error('bad')}},waitUntil:p=>(w=p)});await w;ok(shown[2][0]==='Working','sw：讀不懂也顯示一則（iPhone 規定）');
    let w2;L.notificationclick({notification:{data:{url:scope+'index.html?d=finance'},close(){}},waitUntil:p=>(w2=p)});await w2;
    ok(opened[0]===scope+'index.html?d=finance','sw：點通知開那個部門');
    /* 已開著別的頁（可能在編輯）：不換掉它，另開；開著同一頁：只切過去 */
    let nav=0,foc=0;const cli=u=>({url:u,focus:async()=>{foc++},navigate:async()=>{nav++}});
    self.clients.matchAll=async()=>[cli(scope+'index.html?d=rights')];
    let w3;L.notificationclick({notification:{data:{url:scope+'index.html?d=finance'},close(){}},waitUntil:p=>(w3=p)});await w3;
    ok(nav===0&&opened[1]===scope+'index.html?d=finance','sw：開著別的頁不換掉、另開');
    let w4;L.notificationclick({notification:{data:{url:scope+'index.html?d=rights'},close(){}},waitUntil:p=>(w4=p)});await w4;
    ok(foc===1&&opened.length===2,'sw：開著同一頁就切過去');
  }
  console.log(fail?`${fail} 項失敗`:'全部通過');process.exit(fail?1:0);
})();
