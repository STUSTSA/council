/* 氣墊樂園現場 QR 畫面（airpark/qr/）：平板直放、橫放、電腦、手機、A4 列印都排得下；QR 是頁面裡寫死的 SVG，不連外部 QR 服務；
   圖都載得到、沒有錯誤；白字不壓在下面的雲上（白字都在 QR 上緣以上，或橫放時在左欄）。
   不用模擬器：repo 根目錄開 python3 -m http.server 8300，再 node tools/tests/airpark-qr1.js。
   能不能掃是另外用 zxing-cpp 解截圖確認（python3 -c "import zxingcpp…"，見 docs/交接說明-歷史.md 該節）。截圖存 /tmp/airpark-qr1-*.png（不 commit） */
const {chromium}=require('playwright');
const SITE=(process.env.SITE||'http://127.0.0.1:8300/')+'airpark/qr/';
const URL_IN_QR='https://stustsa.github.io/council/airpark/';
let ok=0,bad=0;const T=(c,m)=>{if(c){ok++;console.log('  ok  '+m)}else{bad++;console.log('  FAIL '+m)}};
(async()=>{
  const b=await chromium.launch();
  for(const [name,w,h] of [['tablet',820,1180],['tablet-land',1180,820],['desktop',1920,1080],['phone',375,667]]){
    const page=await b.newPage({viewport:{width:w,height:h}});
    const errs=[],hosts=new Set(),missing=[];
    page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
    page.on('request',r=>hosts.add(new URL(r.url()).host));
    page.on('response',r=>{if(r.status()>=400)missing.push(r.url())});
    await page.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));
    await page.goto(SITE,{waitUntil:'networkidle'});await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(200);
    await page.screenshot({path:`/tmp/airpark-qr1-${name}.png`});
    console.log(`[${name} ${w}×${h}]`);
    T(errs.length===0&&missing.length===0,'沒有錯誤、圖和字型都載得到'+(errs.length+missing.length?'：'+errs.concat(missing).join(' | '):''));
    T([...hosts].every(x=>/^(127\.0\.0\.1:8300|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(x)),'只連自己和 Google 字型（QR 不靠外部服務）：'+[...hosts].join('、'));
    const m=await page.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();
      const imgs=[...document.images].every(i=>i.complete&&i.naturalWidth>0);
      const svg=document.querySelector('.card svg.qr-svg'),vb=svg&&svg.getAttribute('viewBox');
      const inView=el=>{const x=el.getBoundingClientRect();return x.left>=0&&x.top>=0&&x.right<=innerWidth+.5&&x.bottom<=innerHeight+.5};
      const card=r('.card'),tag=r('.tag'),qr=r('.qr-svg'),h1=r('.say h1'),p=r('.say p');
      return {imgs,vb,path:!!(svg&&svg.querySelector('path[d^="M4 4.5"]')),
        fits:['.logo','.say','.card','.tag'].every(s=>inView(document.querySelector(s)))&&document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight,
        qrSide:qr.width,minSide:Math.min(innerWidth,innerHeight),
        whiteAboveCard:p.bottom<=card.top+1||h1.right<=card.left,
        tagOnCardEdge:tag.top<card.bottom&&tag.bottom>card.bottom,
        tagClearOfQr:tag.top>=qr.bottom,
        lines:Math.round(p.height/parseFloat(getComputedStyle(document.querySelector('.say p')).lineHeight))}});
    T(m.imgs,'椰子樹、雲、標準字都有畫出來');
    T(m.vb==='0 0 41 41'&&m.path,'QR 是頁面裡寫死的 SVG（41×41 格，第 4 版）');
    T(m.fits,'標準字、大標、日期地點、QR、斜貼標都在畫面裡，不用捲');
    T(m.qrSide>=m.minSide*.34,'QR 夠大（'+Math.round(m.qrSide)+'px，短邊 '+m.minSide+'px）');
    T(m.whiteAboveCard,'白字在 QR 上面或左邊，不壓在下面的雲上');
    T(m.tagOnCardEdge&&m.tagClearOfQr,'「簽完出示票根入場」斜貼標壓在 QR 白底下緣、沒有蓋到 QR');
    T(m.lines<=2,'日期地點最多兩行（'+m.lines+' 行）');
    await page.close();
  }
  /* A4 列印：一頁、背景照印 */
  const page=await b.newPage({viewport:{width:794,height:1123}});
  await page.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));
  await page.goto(SITE,{waitUntil:'networkidle'});
  const pdf=await page.pdf({format:'A4',printBackground:true,preferCSSPageSize:true});
  require('fs').writeFileSync('/tmp/airpark-qr1-a4.pdf',pdf);
  const pages=(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)||[]).length;
  T(pages===1,'印 A4 剛好一頁（'+pages+' 頁）');
  await page.emulateMedia({media:'print'});
  const pm=await page.evaluate(()=>{const cs=getComputedStyle(document.body);return {adj:cs.printColorAdjust||cs.webkitPrintColorAdjust,w:document.querySelector('.wrap').getBoundingClientRect().width}});
  T(pm.adj==='exact','列印時背景照印（print-color-adjust: exact）');
  await page.screenshot({path:'/tmp/airpark-qr1-print.png'});
  T(await page.evaluate(u=>document.querySelector('.url').textContent==='stustsa.github.io/council/airpark'&&u.startsWith('https://stustsa.github.io/council/airpark'),URL_IN_QR),'QR 下面印著網址（掃不到的人可以自己打）');
  await b.close();
  console.log(`\n${ok} 項通過，${bad} 項失敗`);process.exit(bad?1:0);
})();
