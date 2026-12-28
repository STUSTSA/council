/* 會議資料的標楷體（2026-12-28，DievE：iPhone 上標楷體有時候會閃一下、壞掉）：core/fonts/、core/board.css 的 @font-face 與 data-kai、core/js/meeting.js 的 agKai／kaiLoad、core/js/pdf.js 的 fontsIn、sw.js 的 FONTS。
   A 粗體字檔逐字蓋得住一般體（缺一筆、整個字偏掉都會抓到）；B sw.js 的 FONTS 名稱＝字檔內容；C 網路慢、第一次打開：紙亮出來時一般、粗體都到了，不會先出現別的字型再換；
   D 重新整理、網站換版都不再下載字檔，字檔換了才重抓、舊的刪掉；E 沒網路再打開也是標楷體；F 下載斷掉會自己補，一直斷就先用裝置的字型、連上後一次換回來；
   G ①、✓ 不會去抓次常用字檔，罕用字才會；H 存成 PDF 等字檔到了才送出，一直下載不到會先問；I 存到雲端的 PDF 拿不到字檔就報錯，不會悄悄用別的字型；J 減少動態時不播淡入；K 罕用字與列印的組合（還空著時從選單列印、慢到先用裝置的字型又有罕用字、紙亮著才多一個罕用字）。
   執行：node tools/tests/kai1.js（自己開網站，不用模擬器）。每一段各開一個埠（一個來源一份 Service Worker），同時跑 */
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const ROOT=path.resolve(__dirname,'..','..'),FD=path.join(ROOT,'core/fonts');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
let fails=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);if(!c)fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),until=async(fn,ms=15000)=>{const t0=Date.now();for(;;){const v=await fn();if(v||Date.now()-t0>ms)return v;await sleep(50)}};
const today=new Date(Date.now()+8*36e5).toISOString().slice(0,10);
/* 假的網站：S.bps＝字檔每秒幾個位元組、S.cut＝接下來幾次字檔下載到一半斷線、S.off＝整個連不上、S.ver＝部署的版本（etag）、S.sw＝改寫 sw.js、S.extra＝週報多寫的字；S.log＝字檔的請求 */
function site(){
  const S={bps:0,cut:0,off:false,ver:'d1',sw:x=>x,extra:'',log:[]};
  const srv=http.createServer(async(q,r)=>{
    const u=new URL(q.url,'http://x'),p=decodeURIComponent(u.pathname),dept=/^\/data-?([a-z]*)\.json$/.exec(p),f=path.join(ROOT,p==='/'?'index.html':p);let b;
    if(S.off)return q.socket.destroy();
    if(p.startsWith('/_gh/')){r.writeHead(404);return r.end('{}')}
    if(dept)b=JSON.stringify({schemaVersion:14,id:'board-'+(dept[1]||'rights'),members:[],issues:[],events:[],labels:[],weeks:[{id:'w1',date:today,text:`部門\n    （一）完成事項\n        1. 校園路況與交通安全調查${S.extra}`}]});
    else if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
    else b=fs.readFileSync(f);
    if(p==='/dept/config.js')b=String(b).replace(/(\{ id: "[a-z]+",[^\n]*?), source: "[a-z]+"/g,'$1');   /* 不連 Firebase */
    if(p==='/sw.js')b=S.sw(String(b));
    if(/\.(html|js|css)$/.test(p)||p==='/')b=String(b).replace(/https:\/\/fonts\.googleapis\.com\/css2[^"]*/g,'data:text/css,').replaceAll('https://api.github.com/','/_gh/');
    b=Buffer.from(b);const font=p.endsWith('.woff2'),et=`"${S.ver}${b.length}"`,h={'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Content-Length':b.length,ETag:et,'Cache-Control':'max-age=0'};
    if(font)S.log.push(path.basename(p,'.woff2').replace('tw-kai-',''));
    if(font&&S.cut>0){S.cut--;r.writeHead(200,h);r.write(b.subarray(0,b.length>>2));return setTimeout(()=>q.socket.destroy(),50)}
    if(q.headers['if-none-match']===et){r.writeHead(304,{ETag:et});return r.end()}
    r.writeHead(200,h);if(q.method==='HEAD')return r.end();if(!font||!S.bps)return r.end(b);
    for(let i=0,n=S.bps/20|0;i<b.length&&!r.destroyed;i+=n){r.write(b.subarray(i,i+n));await sleep(50)}r.end();
  });
  return new Promise(res=>srv.listen(0,'127.0.0.1',()=>res({S,base:'http://127.0.0.1:'+srv.address().port,close:()=>{srv.closeAllConnections();srv.close()}})));
}
/* 逐格記下紙上看到的：頁碼的寬（數字，標楷體跟備用字型差很多）、粗體到了沒 */
const watch=()=>{window.__seen=[];let last='';const f=()=>{const d=document.querySelector('#agDoc'),m=d&&d.querySelector('.ag-cv-mid');
  if(m&&m.getClientRects().length&&getComputedStyle(m).visibility==='visible'){const g=document.createRange();g.selectNodeContents(d.querySelector('.ag-pn'));
    const k=JSON.stringify([d.dataset.kai||'',Math.round(g.getBoundingClientRect().width*10)/10,[...document.fonts].some(x=>/TW-Kai Web["']?$/.test(x.family)&&x.weight==='700'&&x.status==='loaded')]);if(k!==last){last=k;window.__seen.push(JSON.parse(k))}}
  requestAnimationFrame(f)};f()};
let br;const EACH=[];const part=(name,fn)=>EACH.push([name,fn]);
async function page(w,o={}){
  const c=await br.newContext({viewport:{width:390,height:844},reducedMotion:o.reduce?'reduce':'no-preference',locale:'zh-TW',timezoneId:'Asia/Taipei'}),p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
  await p.addInitScript(()=>{window.print=()=>{window.__print={t:performance.now(),got:[...document.fonts].filter(f=>/TW-Kai Web( 2)?["']?$/.test(f.family)&&f.status==='loaded').length,kai:document.querySelector('#agDoc').dataset.kai||'',op:+getComputedStyle(document.querySelector('.ag-cv-mid')).opacity};setTimeout(()=>dispatchEvent(new Event('afterprint')),0)}});
  p.enter=async()=>{await p.goto(w.base+'/index.html?d=secretariat');await p.waitForFunction(()=>typeof openAgenda==='function'&&!document.getElementById('splash'));await p.evaluate(watch)};
  p.open=()=>p.evaluate(()=>{setSection('agenda',{instant:true});openAgenda('agenda')});   /* 一進分頁就打開：來不及先下載，最容易看到閃 */
  p.seen=()=>p.evaluate(()=>window.__seen);p.lit=ms=>p.waitForFunction(()=>{const s=window.__seen;return s.length&&!s[s.length-1][0]},null,{timeout:ms||20000}).then(()=>true,()=>false);
  p.sw=()=>p.evaluate(()=>navigator.serviceWorker.ready.then(()=>new Promise(r=>{const f=()=>navigator.serviceWorker.controller?r():setTimeout(f,30);f()})));
  p.kept=()=>p.evaluate(async()=>{const o={};for(const k of await caches.keys())if(k.startsWith('board-fonts-'))o[k]=(await(await caches.open(k)).keys()).length;return o});
  return p}
const KAIW=25.6,near=x=>Math.abs(x-KAIW)<1.5,good=s=>s.length>0&&s.every(x=>!x[0]&&near(x[1])&&x[2]);

part('A',async()=>{const w=await site(),p=await page(w);await p.goto(w.base+'/_x').catch(()=>{});
  const r=await p.evaluate(async()=>{
    for(const [n,f] of [['R','common'],['B','common-bold']])document.fonts.add(await new FontFace(n,`url(/core/fonts/tw-kai-${f}.woff2)`).load());
    const td=new TextDecoder('big5'),cs=[..."0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz²³"];   /* 常用字＝Big5 第一級 */
    for(let a=0xA4;a<=0xC6;a++)for(let b=0x40;b<=0xFE;b++){if(b>0x7E&&b<0xA1||a===0xC6&&b>0x7E)continue;const s=td.decode(new Uint8Array([a,b]));if(s.length===1&&s!=='\uFFFD')cs.push(s)}
    const Z=60,C=70,R=Math.ceil(cs.length/C),px=f=>{const c=new OffscreenCanvas(C*Z,R*Z),x=c.getContext('2d',{willReadFrequently:true});x.font=`48px ${f}`;x.textBaseline='alphabetic';cs.forEach((s,i)=>x.fillText(s,i%C*Z+6,(i/C|0)*Z+46));return x.getImageData(0,0,C*Z,R*Z).data},a=px('R'),b=px('B'),bad=[];let fat=0;
    cs.forEach((s,i)=>{let miss=0,extra=0;const X=i%C*Z,Y=(i/C|0)*Z,at=(d,x,y)=>x<0||y<0||x>=Z||y>=Z?0:d[((Y+y)*C*Z+X+x)*4+3];
      for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){if(at(a,x,y)>200&&at(b,x,y)<128)miss++;
        if(at(b,x,y)>200){let n=0;for(let j=-3;j<=3&&!n;j++)for(let k=-3;k<=3;k++)if(at(a,x+k,y+j)>60){n=1;break}if(!n)extra++}
        fat+=at(b,x,y)-at(a,x,y)}
      if(miss>2||extra>2)bad.push(s+miss+'/'+extra)});
    return {n:cs.length,bad,fat}});
  ok(r.n>5400&&!r.bad.length&&r.fat>0,`A ${r.n} 個常用字，粗體都蓋得住一般體、沒有多出來的塊（缺筆畫／多一塊：${r.bad.length} 個 ${r.bad.slice(0,20).join(' ')}）`);w.close()});

part('B',async()=>{const h=crypto.createHash('sha256');for(const f of ['common','common-bold','more'])h.update(fs.readFileSync(path.join(FD,`tw-kai-${f}.woff2`)));const want='board-fonts-'+h.digest('hex').slice(0,8),has=/FONTS="([^"]+)"/.exec(fs.readFileSync(path.join(ROOT,'sw.js'),'utf8'));
  ok(has&&has[1]===want,`B sw.js 的 FONTS＝${want}（現在是 ${has&&has[1]}；字檔換了就把 FONTS 改成前面這個）`)});

part('CDE',async()=>{const w=await site(),S=w.S,p=await page(w);S.bps=2.5e6;
  await p.enter();await p.open();const mid=await until(()=>p.evaluate(()=>document.querySelector('#agDoc').dataset.kai==='wait'&&!document.querySelector('#agOv').hidden),3000);
  ok(mid&&!(await p.seen()).length,'C 字檔還沒到：紙先空著，不拿別的字型頂');
  await p.lit();const s=await p.seen();ok(good(s),'C 慢速第一次打開：亮出來的時候一般、粗體都到了，之後沒有再換 '+JSON.stringify(s));
  ok(await p.evaluate(()=>Math.max(...document.querySelector('.ag-cv-mid').getAnimations().map(a=>a.effect.getTiming().duration),0)>0),'C 亮出來有淡入');
  await p.sw();await until(async()=>Object.values(await p.kept())[0]===2,9000);ok(Object.values(await p.kept())[0]===2,'D 用過的兩個字檔存起來了 '+JSON.stringify(await p.kept()));
  const again=async(m,n)=>{S.log=[];await p.enter();await p.open();await p.lit();const s=await p.seen();ok(good(s)&&(n?S.log.length>=n:!S.log.length),`${m}（下載 ${S.log.length} 次）`+(good(s)?'':JSON.stringify(s)))};
  await again('D 重新整理：不再下載字檔');
  S.ver='d2';await again('D 網站重新部署：不再下載字檔');
  S.sw=x=>x.replace(/board-cache-v\d+/,'board-cache-v9999');await p.enter();await until(()=>p.evaluate(async()=>{const k=await caches.keys();return k.includes('board-cache-v9999')&&k.filter(x=>x.startsWith('board-cache-')).length===1}));
  ok(Object.values(await p.kept())[0]===2,'D 換了 sw.js 版號：字檔還在');await again('D 換了 sw.js 版號：不再下載字檔');
  S.off=true;await again('E 沒網路時再打開：照樣是標楷體');S.off=false;
  S.sw=x=>x.replace(/board-fonts-\w+/,'board-fonts-new');await p.enter();await until(async()=>Object.keys(await p.kept()).every(k=>k==='board-fonts-new'));await p.reload();await sleep(300);await again('D 字檔換了（FONTS 換名）：重新下載',2);
  ok(Object.keys(await p.kept()).join()==='board-fonts-new','D 舊的那一份字檔刪掉了');ok(!p.errs.length,'C～E 沒有程式錯誤 '+p.errs);w.close()});

part('F',async()=>{const w=await site(),S=w.S;
  for(const n of [1,2,4]){S.cut=n;const p=await page(w);await p.enter();await p.open();await p.lit(12000);const s=await p.seen();ok(good(s)&&!S.log.includes('more'),`F 下載斷 ${n} 次：自己補回來，中間沒有出現別的字型，也沒有白抓次常用字檔 `+(good(s)?S.log:JSON.stringify(s)));S.log=[];await p.context().close()}
  S.cut=999;const p=await page(w);await p.enter();await p.open();await p.waitForFunction(()=>document.querySelector('#agDoc').dataset.kai==='off',null,{timeout:12000});await sleep(400);
  const a=await p.seen();ok(a.length===1&&a[0][0]==='off'&&!near(a[0][1]),'F 一直下載不到：整份先用裝置的字型 '+JSON.stringify(a));ok(/標楷體還沒下載好/.test(await p.evaluate(()=>document.body.innerText)),'F 有說一聲');
  await p.evaluate(()=>{closeAgenda(true);openAgenda('agenda')});await p.waitForFunction(()=>!document.querySelector('#agOv').hidden);ok(await p.evaluate(()=>document.querySelector('#agDoc').dataset.kai==='off'),'F 關掉再打開：不再空等');
  S.cut=0;await p.evaluate(()=>dispatchEvent(new Event('online')));await p.lit(8000);const b=await p.seen(),l=b[b.length-1];ok(b.every(x=>x[0]==='off'?!near(x[1]):near(x[1])&&x[2])&&!l[0]&&near(l[1]),'F 網路回來：一次整份換成標楷體 '+JSON.stringify(b));ok(!p.errs.length,'F 沒有程式錯誤 '+p.errs);w.close()});

part('G',async()=>{for(const [x,want] of [['①②✓€',false],['珅',true]]){const w=await site();w.S.extra=x;const p=await page(w);await p.enter();await p.open();await p.lit();await sleep(400);
  ok((await p.evaluate(()=>document.querySelector('#agDoc').textContent)).includes(x)&&w.S.log.includes('more')===want,`G 紙上有「${x}」：${want?'會':'不'}下載次常用字檔 ${w.S.log}`);ok(good(await p.seen()),`G 「${x}」亮出來就是完整的`);w.close()}});

part('H',async()=>{const w=await site(),S=w.S;S.bps=1.2e6;const p=await page(w);await p.enter();await p.open();await sleep(700);await p.evaluate(()=>{window.__click=performance.now();document.querySelector('#agPdf').click()});
  await p.waitForFunction(()=>window.__print,null,{timeout:20000}).catch(()=>{});const r=await p.evaluate(()=>window.__print&&{ms:Math.round(window.__print.t-window.__click),got:window.__print.got,kai:window.__print.kai,op:window.__print.op});ok(r&&r.got===2&&!r.kai&&r.ms>300&&r.op===1,'H 字檔還在下載就按存成 PDF：等到了才送出，字不是淡入到一半 '+JSON.stringify(r));
  await p.evaluate(()=>{window.__print=null;window.__click=performance.now();document.querySelector('#agPdf').click()});await p.waitForFunction(()=>window.__print,null,{timeout:3000}).catch(()=>{});ok(await p.evaluate(()=>window.__print&&window.__print.t-window.__click<300),'H 字檔都在的時候：按了馬上送出');await p.context().close();
  S.bps=0;S.cut=999;const q=await page(w);await q.enter();await q.open();await sleep(300);await q.evaluate(()=>document.querySelector('#agPdf').click());const dlg=await q.waitForFunction(()=>{const d=document.querySelector('#dlg');return d&&d.open&&/標楷體還沒下載好/.test(d.innerText)},null,{timeout:15000}).then(()=>true,()=>false);
  ok(dlg&&!(await q.evaluate(()=>window.__print)),'H 一直下載不到：先問，不會悄悄存成別的字型');
  if(dlg){await q.evaluate(()=>document.querySelector('#dlgForm [data-act=cancel]').click());await sleep(400);ok(!(await q.evaluate(()=>window.__print)),'H 按取消：不存');
    S.cut=0;await q.evaluate(()=>document.querySelector('#agPdf').click());await q.waitForFunction(()=>window.__print,null,{timeout:8000}).catch(()=>{});const z=await q.evaluate(()=>window.__print);ok(z&&!z.kai&&z.got===2,'H 網路好了再按一次：是標楷體 '+JSON.stringify(z))}
  ok(!p.errs.length&&!q.errs.length,'H 沒有程式錯誤 '+p.errs+q.errs);w.close()});

part('K',async()=>{const w=await site(),S=w.S;S.extra='珅';S.bps=3.4e5;const p=await page(w);await p.enter();await p.open();await p.waitForSelector('#agDoc[data-kai=wait] .ag-cv-mid',{state:'attached'});
  await p.emulateMedia({media:'print'});const one=await p.evaluate(()=>{const c=getComputedStyle(document.querySelector('.ag-cv-mid'));return [document.querySelector('#agDoc').dataset.kai,c.visibility,c.fontFamily]});await p.emulateMedia({media:null});
  ok(one[0]==='wait'&&one[1]==='visible'&&!/TW-Kai/.test(one[2]),'K 還空著時從瀏覽器選單列印：用裝置的字型印，不是白紙 '+one);
  await p.waitForFunction(()=>document.querySelector('#agDoc').dataset.kai==='off',null,{timeout:12000});S.bps=2e6;await p.evaluate(()=>document.querySelector('#agPdf').click());await p.waitForFunction(()=>window.__print,null,{timeout:30000}).catch(()=>{});const r=await p.evaluate(()=>window.__print);
  ok(r&&r.got===3&&!r.kai,'K 慢到先用裝置的字型、紙上又有罕用字：按存成 PDF 三個字檔都等到 '+JSON.stringify(r));await p.lit();ok((await p.seen()).filter(x=>x[0]==='').length===1,'K 換回標楷體只換一次');
  w.close();
  const v=await site(),q=await page(v);await q.enter();await q.open();await q.lit();await sleep(500);v.S.bps=2e6;   /* 紙已經亮著，才多一個罕用字 */
  const cdp=await q.context().newCDPSession(q),clip=await q.evaluate(()=>{const e=document.querySelector('.ag-cv-mid').getBoundingClientRect();return {x:e.x,y:e.y,width:e.width,height:e.height,scale:1}}),ink=()=>cdp.send('Page.captureScreenshot',{clip}).then(r=>r.data.length),a=await ink();   /* page.screenshot 會先等字型，看不到中間 */
  await q.evaluate(()=>{const t=document.querySelector('.ag-cv-mid .md-title')||document.querySelector('.ag-cv-mid');t.append('珅');agKai()});const L=[];for(let i=0;i<6;i++){await sleep(120);L.push(await ink())}
  ok(L.every(x=>x>a*.9),'K 紙亮著時多一個罕用字：整行不會先消失 '+a+'→'+L);ok(await q.evaluate(()=>!document.querySelector('#agDoc').dataset.kai),'K 也不會再把整張紙藏起來');v.close()});

part('I',async()=>{const w=await site();w.S.cut=999;const p=await page(w);await p.enter();await p.open();const e=await p.evaluate(()=>agPdfBlob().then(()=>'存成了',e=>e.message));ok(e==='font','I 存到雲端：字檔下載不到就停下來說（'+e+'）');
  w.S.cut=0;const n=await p.evaluate(()=>agPdfBlob().then(b=>b.size,e=>e.message));ok(n>20000,'I 網路好了再存：成功 '+n);w.close()});

part('J',async()=>{const w=await site();w.S.bps=4e6;const p=await page(w,{reduce:true});await p.enter();await p.open();await p.lit();ok(good(await p.seen())&&await p.evaluate(()=>!document.querySelector('.ag-cv-mid').getAnimations().length),'J 減少動態：直接出現，不播淡入');w.close()});

(async()=>{const only=process.argv[2];br=await chromium.launch();
  await Promise.all(EACH.filter(([n])=>!only||n===only).map(async([n,fn])=>{try{await fn()}catch(e){ok(false,n+' 沒跑完：'+(e.stack||e).toString().slice(0,400))}}));
  await br.close();console.log(fails?`失敗 ${fails} 項`:'全部通過');process.exit(fails?1:0)})();
