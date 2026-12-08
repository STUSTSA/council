/* 氣墊樂園票根「ㄉㄨㄞ」：按住票根壓扁、拖著歪、放手果凍彈幾下回原位；手機直的滑照樣能捲頁（touch-action:pan-y）；陀螺儀一歪票跟著傾斜、反光跑出來。
   不用模擬器、不用伺服器：網址 http://airpark.test/ 用 route 讀 repo 裡的檔案，Firebase 擋掉（票根頁只要 localStorage 裡有簽過的紀錄）。
   node tools/tests/airpark-jelly1.js；截圖 /tmp/airpark-jelly1-*.png（不 commit） */
const {chromium,devices}=require('playwright');
const fs=require('fs'),path=require('path'),ROOT=path.resolve(__dirname,'../..');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.jpg':'image/jpeg'};
let ok=0,bad=0;const T=(c,m)=>{if(c){ok++;console.log('  ok  '+m)}else{bad++;console.log('  FAIL '+m)}};
(async()=>{
  const b=await chromium.launch();
  for(const [name,opt] of [['desktop',{viewport:{width:1280,height:800}}],['phone',{...devices['Pixel 7']}]]){
    const ctx=await b.newContext(opt),page=await ctx.newPage(),errs=[];
    page.on('pageerror',e=>errs.push(e.message));
    await page.route(/^http:\/\/airpark\.test\//,r=>{let u=decodeURIComponent(new URL(r.request().url()).pathname);if(u.endsWith('/'))u+='index.html';
      const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f))return r.fulfill({status:404,body:''});
      r.fulfill({status:200,contentType:MIME[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)})});
    await page.route(/googleapis|gstatic/,r=>r.abort());
    await page.addInitScript(()=>localStorage.setItem('airpark-pass',JSON.stringify({name:'測試甲',at:Date.now(),code:'ABC123'})));
    await page.goto('http://airpark.test/airpark/',{waitUntil:'load'});await page.waitForTimeout(1500);
    console.log(`[${name}]`);
    T(await page.isVisible('#pass'),'票根頁');
    T(await page.evaluate(()=>getComputedStyle(document.querySelector('#pass')).touchAction)==='pan-y','直的滑照樣捲頁（touch-action:pan-y）');
    const r=await page.locator('#pass').boundingBox(),cx=r.x+r.width/2,cy=r.y+r.height/2;
    await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+90,cy+30,{steps:6});await page.waitForTimeout(450);
    const h=await page.evaluate(()=>({...window.__tkJelly.state(),sx:document.querySelector('#pass').style.getPropertyValue('--jsx'),ry:document.querySelector('#pass').style.getPropertyValue('--jry')}));
    T(h.p>.8&&parseFloat(h.sx)>1.04&&parseFloat(h.ry)>5,'按住拖：壓扁（scaleX '+h.sx+'）、跟著歪（rotateY '+h.ry+'）');
    await page.screenshot({path:`/tmp/airpark-jelly1-${name}-hold.png`});
    await page.mouse.up();
    const ps=[];for(let i=0;i<20;i++){await page.waitForTimeout(30);ps.push(await page.evaluate(()=>window.__tkJelly.state().p))}
    T(Math.min(...ps)<-.08,'放手會彈過頭（像果凍）：最低 '+Math.min(...ps).toFixed(2));
    await page.waitForTimeout(2500);
    const e=await page.evaluate(()=>({...window.__tkJelly.state(),st:document.querySelector('#pass').getAttribute('style')||''}));
    T(!e.running&&!/--j/.test(e.st),'幾下之後停回原位、動畫停掉');
    /* 陀螺儀（測試網址不是 https，瀏覽器不給 DeviceOrientationEvent，直接呼叫處理函式）：第一筆當水平，往右歪 20° → 票往右轉、有反光；回正 → 回原位 */
    const fire=(b,g)=>page.evaluate(([b,g])=>window.__tkJelly.orient({beta:b,gamma:g}),[b,g]);
    await fire(40,0);await fire(40,20);await page.waitForTimeout(900);
    const gy=await page.evaluate(()=>({ry:parseFloat(document.querySelector('#pass').style.getPropertyValue('--jry')),go:parseFloat(document.querySelector('#pass').style.getPropertyValue('--go'))}));
    T(gy.ry>6&&gy.go>.1,'手機往右歪：票跟著轉（rotateY '+gy.ry+'°）、反光 '+gy.go);
    await fire(55,20);await page.waitForTimeout(700);
    const gx=await page.evaluate(()=>parseFloat(document.querySelector('#pass').style.getPropertyValue('--jrx')));
    T(gx<-4,'手機往後仰：票上下翻（rotateX '+gx+'°）');
    await fire(40,0);await page.waitForTimeout(2500);
    const g0=await page.evaluate(()=>window.__tkJelly.state());
    T(Math.abs(g0.x)<4&&Math.abs(g0.y)<6,'回正：票回到原位');
    T(errs.length===0,'沒有錯誤'+(errs.length?'：'+errs.join(' | '):''));
    await ctx.close();
  }
  await b.close();console.log(`\n${ok} ok, ${bad} fail`);process.exit(bad?1:0);
})();
