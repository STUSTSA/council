/* 分頁圖示（2026-12-06）：index.html、home.html 都指向單色的 tab-icon.svg＋深淺兩張 PNG 後備；
   SVG 跟著瀏覽器深淺色：淺色全黑、深色全白；左邊小人是線稿（不填色）、右邊小人實心。用法：node tabicon1.js（網站開在 http://localhost:8300） */
const {chromium}=require('playwright');
const BASE=process.env.BASE||'http://localhost:8300/';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'  ok  ':'FAIL  ')+m)};
(async()=>{
  const b=await chromium.launch();
  for(const pg of ['index.html','home.html']){
    const html=await (await fetch(BASE+pg)).text();
    const links=[...html.matchAll(/<link rel="icon"[^>]*>/g)].map(m=>m[0]);
    ok(links.length===3&&/tab-icon\.svg/.test(links[0])&&/tab-icon-light-32\.png.*prefers-color-scheme: light/.test(links[1])&&/tab-icon-dark-32\.png.*prefers-color-scheme: dark/.test(links[2]),`${pg}：三條分頁圖示（SVG、淺色 PNG、深色 PNG）`);
  }
  /* 把圖示畫到 canvas 上數顏色：不透明的點都要是同一個顏色 */
  const ink=async(scheme,file)=>{
    const p=await b.newPage({colorScheme:scheme});await p.goto(BASE+'dept/icons/tab-icon-light-32.png');   /* 同網域的一頁就好，canvas 才讀得到點 */
    const r=await p.evaluate(async src=>{
      const im=new Image();im.src=src;await im.decode();
      const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.drawImage(im,0,0,64,64);
      const d=x.getImageData(0,0,64,64).data;let n=0,blk=0,wht=0;
      for(let i=0;i<d.length;i+=4){if(d[i+3]<200)continue;n++;if(d[i]<8&&d[i+1]<8&&d[i+2]<8)blk++;if(d[i]>247&&d[i+1]>247&&d[i+2]>247)wht++}
      return{n,blk,wht}},BASE+'dept/icons/'+file);
    await p.close();return r};
  {const svg=await (await fetch(BASE+'dept/icons/tab-icon.svg')).text();
   ok((svg.match(/class="l"/g)||[]).length===2&&(svg.match(/class="m"/g)||[]).length===1&&/\.l\{fill:none/.test(svg),'SVG：左邊小人與眼睛是線稿（不填色）、右邊小人實心')}
  for(const [scheme,key,name] of [['light','blk','全黑'],['dark','wht','全白']]){
    const s=await ink(scheme,'tab-icon.svg');
    ok(s.n>400&&s[key]===s.n,`SVG 在瀏覽器${scheme==='light'?'淺色':'深色'}時${name}（${JSON.stringify(s)}）`);
    const g=await ink('light',`tab-icon-${scheme}-32.png`);
    ok(g.n>400&&g[key]===g.n,`後備 PNG（${scheme}）${name}（${JSON.stringify(g)}）`);
  }
  await b.close();console.log(`\n${pass} 通過、${fail} 失敗`);process.exit(fail?1:0);
})();
