/* 示範名牌：把 nametag.html 印成 PDF，放進 marketing/index.html 的 MM_DEMO（base64）。node tools/marketing-demo/build.js [另外存一份的檔名]
   要有全域的 playwright；字型從 CDN 抓，連不到時用 MMLIB=資料夾 指到放字型檔的地方（照網址最後的檔名找，跟 tools/tests/mm1.js 一樣） */
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const PAGE=path.join(__dirname,'../../marketing/index.html'),LIB=process.env.MMLIB,OUT=process.argv[2];
(async()=>{const b=await chromium.launch(),p=await b.newPage();
  if(LIB)await p.route(/cdn\.jsdelivr\.net/,r=>r.fulfill({path:path.join(LIB,path.basename(new URL(r.request().url()).pathname)),headers:{'access-control-allow-origin':'*'}}));
  await p.goto('file://'+path.join(__dirname,'nametag.html'));await p.evaluate(()=>document.fonts.ready);
  if(await p.evaluate(()=>[...document.fonts].some(f=>f.status!=='loaded')))throw new Error('字型沒有載到');
  const pdf=await p.pdf({preferCSSPageSize:true,printBackground:true,tagged:false,outline:false});await b.close();
  if(OUT)fs.writeFileSync(OUT,pdf);
  const s=fs.readFileSync(PAGE,'utf8'),rx=/const MM_DEMO="[^"]*";/;if(!rx.test(s))throw new Error('找不到 MM_DEMO');
  fs.writeFileSync(PAGE,s.replace(rx,`const MM_DEMO="${pdf.toString('base64')}";`));console.log('示範名牌',pdf.length,'bytes')})().catch(e=>{console.error(e.message);process.exit(1)});
