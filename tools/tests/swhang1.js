/* swhang1：網路連得上、但不回應（訊號很弱、要登入的公用 Wi-Fi）時，sw.js 用離線備份開頁，不會一直空白（2026-12-26）。不用模擬器：node swhang1.js
   1 整個網路都不回應：主頁、部門頁幾秒內畫出來，而且整頁是同一個版本   2 剛上線新版、網路不回應：整頁舊版，不混   3 只有一支檔案不回應：用備份那一支
   3b 剛上線新版、只有一支檔案不回應：等網路，不拿舊的那一支混進新版
   4 網路好了：馬上是新版，沒有一直停在備份   5 Google 字型沒回應：先用系統字型畫，不擋第一次畫面   6 慢但有在下載：照樣拿到新版 */
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),http=require('http');
const ROOT=path.resolve(__dirname,'..','..'),MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
let n=0,bad=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);c?n++:bad++};
const FN='https://fonts.googleapis.com/',listen=h=>new Promise(r=>{const s=http.createServer(h);s.listen(0,'127.0.0.1',()=>r(s))}),port=s=>s.address().port;
(async()=>{
  const once=async(run)=>{   /* 一組＝自己的伺服器與瀏覽器，幾組同時跑 */
    const st={hang:null,fhang:false,ver:1,slow:0};
    const font=await listen((q,r)=>{if(st.fhang)return;r.writeHead(200,{'content-type':'text/css','access-control-allow-origin':'*','cache-control':'no-store'});r.end('')});
    const F=`http://localhost:${port(font)}`;
    const srv=await listen(async(q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]),f=path.join(ROOT,u==='/'?'index.html':u);
      if(st.hang&&st.hang(u))return;if(st.hold)await st.hold(u);
      if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
      let b=fs.readFileSync(f);
      if(/\.(js|html)$/.test(f)){b=b.toString('utf8').split(FN).join(F+'/fonts/');
        if(u==='/sw.js')b=b.replace('/^fonts\\.(googleapis|gstatic)\\.com$/.test(url.hostname)',`url.origin==="${F}"`).replace(/board-cache-v(\d+)/,(_,v)=>'board-cache-v'+(+v+st.ver));
        else if(u==='/dept/config.js')b=b.replace(/firebase: \{[^}]*\}/,'firebase: { apiKey: "", authDomain: "", projectId: "", appId: "" }');
        if(f.endsWith('.js')&&u!=='/sw.js')b+=`\n;(window.__v=window.__v||{})[${JSON.stringify(u)}]=${st.ver};`;
        if(f.endsWith('.html'))b=b.replace('<body>',`<body data-v="${st.ver}">`)}
      r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream','cache-control':'max-age=600',etag:`"v${/\.(js|html)$/.test(f)?st.ver:0}"`});
      if(q.method==='HEAD')return r.end();
      if(st.slow&&/\.(js|css|html)$/.test(f)){b=Buffer.from(b);r.write(b.subarray(0,20));return setTimeout(()=>r.end(b.subarray(20)),st.slow)}
      r.end(b)});
    const BASE=`http://localhost:${port(srv)}`,b=await chromium.launch(),ctx=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,serviceWorkers:'allow',timezoneId:'Asia/Taipei'});
    await ctx.addInitScript(()=>{try{localStorage.setItem('workboard:onboard','{"st":"seen"}')}catch(_){}});
    let p=await ctx.newPage();
    await p.goto(BASE+'/home.html');await p.waitForSelector('#hmStage *');await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>1));
    /* 安裝清單收齊（兩頁都收得到最後一支） */
    await p.waitForFunction(async()=>{const k=(await caches.keys())[0];return k&&(await (await caches.open(k)).keys()).length>70},null,{timeout:20000});await p.waitForTimeout(400);
    const fresh=async()=>{const q=await ctx.newPage();await p.close();p=q;await p.waitForTimeout(200)};
    const go=async(u,sel,ms=20000)=>{await fresh();const t=Date.now();p.goto(BASE+u,{waitUntil:'commit',timeout:ms}).catch(()=>{});
      const t1=await p.waitForSelector(sel,{timeout:ms}).then(()=>Date.now()-t,()=>null);await p.waitForTimeout(500);
      const v=t1==null?[]:await p.evaluate(()=>[...new Set([document.body.dataset.v,...Object.values(window.__v||{}).map(String)])]);return {t:t1,v}};
    try{await run({st,go,page:()=>p,BASE,fresh})}finally{await b.close();for(const s of [srv,font]){s.closeAllConnections();s.close()}}
  };
  const H=['/home.html','#hmStage *'],B=['/index.html?d=rights','.tabbar button, #tabbar button'];
  await Promise.all([
    once(async({st,go})=>{
      st.hang=()=>true;let r=await go(...H);ok(r.t!=null&&r.t<9000,`整個網路不回應：主頁 ${r.t} 毫秒畫出來`);
      r=await go(...B);ok(r.t!=null&&r.t<9000&&r.v.length===1,`整個網路不回應：部門頁 ${r.t} 毫秒畫出來，同一個版本（${r.v}）`)}),
    once(async({st,go})=>{
      st.ver=2;st.hang=()=>true;let r=await go(...B);ok(r.t!=null&&r.v.length===1&&r.v[0]==='1',`剛上線新版、網路不回應：整頁舊版，不混（${r.v}）`);
      st.hang=null;r=await go(...B);ok(r.t<4000&&r.v.join()==='2',`網路好了：馬上是新版（${r.t} 毫秒，版本 ${r.v}）`)}),
    once(async({st,go})=>{
      st.hang=u=>u==='/core/js/notify.js';const r=await go(...B);ok(r.t!=null&&r.t<13000,`只有一支檔案不回應：${r.t} 毫秒畫出來`)}),
    once(async({st,go})=>{   /* sw.js 還是舊的（新的 sw.js 還沒來得及發現）：光看檔案本身就要知道是新版 */
      let go2;const open=new Promise(r=>go2=r);st.ver=2;st.hold=u=>u==='/core/js/notify.js'&&open;st.hang=u=>u==='/sw.js';setTimeout(go2,14000);
      const r=await go(...B,30000);ok(r.t>12000&&r.v.join()==='2',`剛上線新版、只有一支檔案一直沒回應：等到它回來，整頁同一版（${r.t} 毫秒，版本 ${r.v}）`)}),
    once(async({st,go,page})=>{
      st.ver=2;await go(...H);await page().waitForTimeout(1500);   /* 換新版：舊的字型備份跟著清掉 */
      st.fhang=true;const r=await go(...H);const f=await page().evaluate(()=>Math.round((performance.getEntriesByName('first-contentful-paint')[0]||{}).startTime||0));
      ok(r.t!=null&&f>0&&f<6000,`字型主機沒回應：第一次畫面 ${f} 毫秒`)}),
    once(async({st,go})=>{
      st.ver=2;st.slow=1100;const r=await go('/index.html?d=rights',B[1],60000);ok(r.t>8500&&r.v.join()==='2',`很慢但有在下載（檔案要排隊等超過 8 秒）：等到新版，不拿舊的（${r.t} 毫秒，版本 ${r.v}）`)}),
  ]);
  console.log(`\n${n} 通過，${bad} 失敗`);if(bad)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
