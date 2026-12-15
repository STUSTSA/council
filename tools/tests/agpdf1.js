/* 會議資料存成 PDF 在深色主題也是白紙（2026-12-15，DievE：深色主題存出來的 PDF 四周邊界是深色）：列印時整頁（含紙張邊界）白底；
   列印時紙上的字不用網站的可變字型（同一天，DievE：PDF 在 iPhone 上文字會閃）。
   深色、淺色各印一份 PDF，量第一頁四個角落（邊界）的顏色。要有 pdftoppm（poppler）。SHOTS＝PDF 資料夾。壞了以非 0 結束 */
const c=require('./common');c.q='?d=secretariat';const OUT=process.env.SHOTS||'.';const {execFileSync}=require('child_process');(async()=>{const {b,mk,login,st}=await c.setup();
let bad=0;const A=(x,m)=>{if(!x){bad++;console.log('FAIL',m)}else console.log('ok',m)};const API=c.API;
st.puts[API+'data-secretariat.json']={schemaVersion:14,id:'board-secretariat',members:[],issues:[],events:[],weeks:[],savedAt:'2026-11-14 10:00',agendas:[],labels:[]};
for(const sc of ['dark','light']){const tag=sc;
const p=await mk(1366,768,sc,false);
await p.context().route(/127\.0\.0\.1:8300\/data-.*\.json/,r=>r.fulfill({status:404,body:''}));
await p.evaluate(([o,r])=>{localStorage.setItem('workboard:ghtoken','T');localStorage.setItem('workboard:board-secretariat',JSON.stringify({id:'board-secretariat',issues:[],events:[],members:[],weeks:[],savedAt:'2000-01-01 00:00',labels:[{id:'l1',kind:'地',name:'學生活動中心 S203'},{id:'l2',kind:'地',name:'圖書館會議室'}],sync:{owner:o,repo:r,branch:'main',path:'data-secretariat.json'}}))},API.split('/repos/')[1].split('/').slice(0,2).map(decodeURIComponent));await p.reload();await p.waitForTimeout(3500);await login(p);await p.waitForTimeout(800);
await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(1500);
await p.click('#agPeek');await p.waitForTimeout(1500);
A(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor!=='rgb(255, 255, 255)')===(sc==='dark')||sc==='light',tag+'：畫面主題是'+sc);
await p.evaluate(()=>document.body.classList.add('ag-open'));await p.emulateMedia({media:'print'});
A(await p.evaluate(()=>{const bad=[...document.querySelectorAll('#agDoc *')].filter(e=>e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())).map(e=>getComputedStyle(e).fontFamily).filter(f=>/^"?(Noto Sans TC|DM Sans)/.test(f));return !bad.length}),tag+'：列印時紙上的字都不用網站的可變字型（Noto Sans TC、DM Sans 存成 PDF 會變 Type 3，iPhone 上會閃）');
const f=`${OUT}/agpdf_${tag}.pdf`;await p.pdf({path:f,preferCSSPageSize:true,printBackground:true});await p.emulateMedia({media:'screen'});
{const fl=execFileSync('pdffonts',[f]).toString().split('\n').slice(2).filter(Boolean);A(fl.some(x=>/TW-?Kai/i.test(x)&&!/Bold/.test(x))&&fl.some(x=>/TW-?Kai.*Bold/i.test(x))&&!fl.some(x=>/Type 3/.test(x)),tag+'：PDF 用標楷體（一般＋粗體兩個字檔）、沒有 Type 3 字型（iPhone 才不會閃） '+JSON.stringify(fl.map(x=>x.replace(/\s+/g,' ').slice(0,60))));}
execFileSync('pdftoppm',['-r','30','-f','1','-l','2','-png',f,`${OUT}/agpdf_${tag}`]);
const fs=require('fs');const {PNG}=(()=>{try{return require('pngjs')}catch(_){return {}}})();
const pngs=fs.readdirSync(OUT).filter(x=>x.startsWith('agpdf_'+tag)&&x.endsWith('.png')).map(x=>OUT+'/'+x);
const px=pngs.map(fn=>{const out=execFileSync('python3',['-c','import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGB");w,h=im.size;print(min(min(im.getpixel((x,y))) for x,y in [(2,2),(w-3,2),(2,h-3),(w-3,h-3),(w//2,2)]))',fn]).toString().trim();return +out});
A(pngs.length>=2&&px.every(v=>v>=245),tag+'：PDF 第一、二頁四周邊界是白的 '+JSON.stringify(px));
await p.context().close();
}
await b.close();process.exit(bad?1:0)})();
