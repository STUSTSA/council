#!/usr/bin/env node
/* tools/tests/run.js：一個指令跑測試（只用 Node 內建模組；瀏覽器用測試本來就要的 playwright）
   node tools/tests/run.js                      這次改到的檔案相關的測試（跟 origin/main 比；不含要模擬器的）
   node tools/tests/run.js lw1 who1             指定幾支
   node tools/tests/run.js --for core/js/week.js,core/js/live.js   指定程式檔，找相關的測試
   node tools/tests/run.js --all                不用模擬器的全部；--emu 連要模擬器的一起（沒有現成的模擬器就自己開）
   選項：--jobs 3（同時幾支）、--timeout 900（秒；kp2、agdate1 要五到九分鐘）、--list（只列不跑）、--keep（留著暫存網站）
   做的事：repo 複製到系統暫存資料夾、網站上的 data.json 換成 data_test.json、開靜態伺服器（自己挑埠）、把測試裡寫死的 8300 換成那個埠、
   Firebase SDK 改讀 backend/node_modules（連不到 gstatic 也能跑）、要模擬器的每支換自己的 demo- 專案（才能同時跑）、
   跑完跟 known.json（已知舊有失敗：{"ag2":"原因"}）比對。結束碼：有「新的失敗」或有測試沒跑到才是 1。
   沒有判斷、只把數值印出來給人看的幾支（bk1、gt1…）標「印」，不算過；指定名稱單獨跑就印出內容。不寫 repo、不連正式環境 */
const {spawn,execFileSync}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os'),http=require('http');
const ROOT=path.resolve(__dirname,'../..'),T=path.join(ROOT,'tools/tests');
const a=process.argv.slice(2),opt=(k,d)=>{const i=a.indexOf('--'+k);if(i<0)return d;const v=a[i+1];a.splice(i,2);return v},flag=k=>{const i=a.indexOf('--'+k);if(i<0)return false;a.splice(i,1);return true};
const JOBS=+opt('jobs',3),TO=+opt('timeout',900)*1000,FOR=opt('for',''),ALL=flag('all'),EMU=flag('emu'),LIST=flag('list'),KEEP=flag('keep');
if(!(JOBS>0)||!(TO>0)){console.error('--jobs、--timeout 後面要接數字');process.exit(2)}
const LIB=new Set(['common','emu','fakenet','lagproxy','ctr1-scenes','run']);
const proj=n=>'demo-t-'+n.replace(/[^a-z0-9]/g,'');
const names=fs.readdirSync(T).filter(f=>f.endsWith('.js')).map(f=>f.slice(0,-3)).filter(n=>!LIB.has(n));
const src=Object.fromEntries(names.map(n=>[n,fs.readFileSync(path.join(T,n+'.js'),'utf8')])),isEmu=n=>/EMULATOR_HOST|\.\/emu\.js/.test(src[n]),printOnly=n=>!/process\.exit|exitCode|assert/.test(src[n]);
let known={};try{known=JSON.parse(fs.readFileSync(path.join(__dirname,'known.json'),'utf8'))}catch(_){}
/* 相關：測試檔頭（前 40 行）提到這個檔名、或測試裡用到這個檔定義的函式（函式名字三個字以上，只在少數測試出現的才算） */
function related(files){
  const hit=new Map(),add=(n,w)=>hit.set(n,(hit.get(n)||0)+w);
  for(const f of files){const b=path.basename(f);if(/^tools\/tests\/[^/]+\.js$/.test(f)){const k=b.slice(0,-3);if(src[k])add(k,9);else names.forEach(n=>src[n].includes('./'+k)&&add(n,2));continue}   /* 共用的（common、emu…）：用到它的都算 */
    if(/^(airpark|marketing)\//.test(f)){const d=f.split('/')[0]+'/';names.forEach(n=>src[n].split('\n').slice(0,40).join('\n').includes(d)&&add(n,3));continue}   /* 另外的小網站：檔頭寫到那個資料夾的測試 */
    if(!/^(core|dept|home\.html|index\.html|sw\.js|backend)/.test(f))continue;
    for(const n of names)if(src[n].split('\n').slice(0,40).join('\n').includes(b))add(n,3);
    if(!f.endsWith('.js')||!fs.existsSync(path.join(ROOT,f)))continue;
    const fn=new Set([...fs.readFileSync(path.join(ROOT,f),'utf8').matchAll(/^(?:async )?(?:function|const|let) ([A-Za-z_$][\w$]{3,})/gm)].map(m=>m[1]));
    for(const w of fn){const us=names.filter(n=>new RegExp('\\b'+w.replace(/\$/g,'\\$')+'\\b').test(src[n]));if(us.length&&us.length<=8)us.forEach(n=>add(n,1))}}
  return [...hit].filter(([,w])=>w>=2).sort((x,y)=>y[1]-x[1]).map(([n])=>n)}
let pick=a.map(x=>path.basename(x,'.js'));
if(!pick.length&&ALL)pick=names;
if(!pick.length){const fs0=FOR?FOR.split(','):execFileSync('git',['-C',ROOT,'diff','--name-only','origin/main...HEAD'],{encoding:'utf8'}).split('\n').concat(execFileSync('git',['-C',ROOT,'diff','--name-only','HEAD'],{encoding:'utf8'}).split('\n')).filter(Boolean);
  pick=related([...new Set(fs0)]);console.log(`改到 ${fs0.length} 個檔 → 相關測試 ${pick.length} 支`)}
const bad=pick.filter(n=>!src[n]);if(bad.length){console.error('沒有這幾支：'+bad.join('、'));process.exit(2)}
const skip=pick.filter(n=>isEmu(n)&&!EMU&&(ALL||!a.length));pick=pick.filter(n=>!skip.includes(n));
if(LIST){console.log(pick.join(' '));if(skip.length)console.log('要模擬器（加 --emu）：'+skip.join(' '));process.exit(0)}
if(!pick.length){console.log('沒有要跑的'+(skip.length?`；要模擬器的 ${skip.length} 支加 --emu`:''));process.exit(0)}
/* 要模擬器又沒有現成的：交給 firebase emulators:exec 再叫自己一次 */
if(pick.some(isEmu)&&!process.env.FIRESTORE_EMULATOR_HOST){
  const c=spawn('npx',['firebase','emulators:exec','--only','firestore,auth','--project','demo-stustsa-board',[process.execPath,__filename,...pick,'--emu','--jobs',JOBS,'--timeout',TO/1000].join(' ')],{cwd:path.join(ROOT,'backend'),stdio:'inherit'});c.on('close',x=>process.exit(x??1))
}else main();
async function main(){
  const [EH,EP]=(process.env.FIRESTORE_EMULATOR_HOST||'127.0.0.1:8080').split(':'),EA=process.env.FIREBASE_AUTH_EMULATOR_HOST||'127.0.0.1:9099';
  const S=fs.mkdtempSync(path.join(os.tmpdir(),'council-test-')),OUT=path.join(S,'_out');
  fs.cpSync(ROOT,S,{recursive:true,filter:p=>!/(^|\/)(node_modules|\.git)$/.test(p)});fs.mkdirSync(OUT);const TMP=path.join(S,'_tmp');fs.mkdirSync(TMP);   /* 瀏覽器設定檔、測試的暫存都在這裡，跟著一起清掉 */
  fs.symlinkSync(path.join(ROOT,'backend/node_modules'),path.join(S,'backend/node_modules'));
  const CFG_T=path.join(S,'_config.js');fs.writeFileSync(CFG_T,fs.readFileSync(path.join(S,'dept/config.js'),'utf8').replace(/firebase: \{[^}]*\}/,'firebase: { apiKey: "demo-key", authDomain: "", projectId: "demo-run", appId: "1:1:web:1", emulator: { host: "'+EH+'", port: '+EP+', auth: "http://'+EA+'" } }'));   /* 測試網站絕不指到正式專案 */
  const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.pdf':'application/pdf'};
  const srv=http.createServer((q,r)=>{let p=path.join(S,decodeURIComponent(q.url.split('?')[0]));if(p===path.join(S,'data.json'))p=path.join(S,'tools/tests/data_test.json');else if(p===path.join(S,'dept/config.js'))p=CFG_T;   /* 網站的 data.json 換成測試資料；設定檔換成指到模擬器的。檔案本身不換：模擬器測試自己開伺服器、自己換 */
    if(p.startsWith(S)&&fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');
    if(!p.startsWith(S)||!fs.existsSync(p)){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'});q.method==='HEAD'?r.end():fs.createReadStream(p).pipe(r)});
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));const PORT=srv.address().port;
  for(const f of fs.readdirSync(path.join(S,'tools/tests')).filter(f=>f.endsWith('.js'))){const q=path.join(S,'tools/tests',f),n=f.slice(0,-3);
    fs.writeFileSync(q,fs.readFileSync(q,'utf8').replaceAll('8300',PORT).replace(/\bPORT=83\d\d\b/,'PORT='+(21000+names.indexOf(n))).replaceAll('demo-stustsa-board',proj(n)).replaceAll('/mnt/project-files/',OUT+'/').replaceAll('/home/claude/ind.png',OUT+'/ind.png'))}
  for(const f of ['airpark/waiver-fs.js','airpark/admin/admin.js']){const q=path.join(S,f);   /* 氣墊樂園的頁面把模擬器寫死在程式裡 */
    fs.writeFileSync(q,fs.readFileSync(q,'utf8').replaceAll('demo-stustsa-board',proj('airpark1')).replace('"127.0.0.1", 8080',`"${EH}", ${EP}`).replace('127.0.0.1:9099',EA))}
  const pre=path.join(S,'_pre.js');fs.writeFileSync(pre,`if(!process.env.RUN_NOPRE){let pw;try{pw=require('playwright')}catch(_){}
if(pw){const fs=require('fs'),path=require('path'),NM=${JSON.stringify(path.join(ROOT,'backend/node_modules/firebase'))},l=pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch=async o=>{const b=await l(o),n=b.newContext.bind(b);b.newContext=async a=>{const c=await n(a);await c.route('https://www.gstatic.com/firebasejs/**',r=>{const f=path.join(NM,r.request().url().split('?')[0].split('/').pop());fs.existsSync(f)?r.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')}):r.fulfill({status:404,body:''})});c.setDefaultTimeout(10000);return c};return b}}}`);
  /* fakenet 的測試不能開 route（Playwright 會把 /favicon.ico 擋掉） */
  const GIT=execFileSync('git',['-C',ROOT,'rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim();   /* 模擬器測試會用 git rev-parse HEAD；暫存網站沒有 .git */
  const envOf=n=>({GIT_DIR:GIT,GIT_WORK_TREE:S,EMU_PROJECT:proj(n),...(/fakenet/.test(src[n])?{RUN_NOPRE:'1'}:{})});
  const res=[],kids=new Set(),stop=()=>{kids.forEach(k=>{try{process.kill(-k,'SIGKILL')}catch(_){}});if(!KEEP)fs.rmSync(S,{recursive:true,force:true})};
  process.on('exit',stop);for(const g of ['SIGINT','SIGTERM','SIGHUP'])process.on(g,()=>process.exit(130));   /* 中途停掉也把暫存網站清掉 */
  const run=n=>new Promise(done=>{const t0=Date.now(),o=path.join(OUT,n);fs.mkdirSync(o,{recursive:true});let out='',to=false;
    const c=spawn(process.execPath,[n+'.js'],{cwd:path.join(S,'tools/tests'),detached:true,env:{...process.env,LC_ALL:'C.UTF-8',TMPDIR:TMP,SHOTS:o,OUT:o,NODE_OPTIONS:'--require '+pre,...envOf(n)}});kids.add(c.pid);
    c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>out+=d);const tm=setTimeout(()=>{to=true;try{process.kill(-c.pid,'SIGKILL')}catch(_){}} ,TO);
    c.on('close',(code,sig)=>{clearTimeout(tm);kids.delete(c.pid);const fl=(out.match(/^\s*(?:FAIL|✗|✘|失敗(?=[\s：:])).*$/gm)||[]);
      const ok=!to&&code===0&&!fl.length,pr=ok&&printOnly(n),r={n,ok,pr,s:((Date.now()-t0)/1000).toFixed(0),why:to?'逾時':fl[0]||(sig?`被 ${sig} 結束`:code?(out.match(/^.*(?:Error|Timeout|exceeded).*$/m)||['結束碼 '+code])[0]:''),out,fl};res.push(r);
      console.log(`${pr?'印  ':ok?'過  ':known[n]?'舊壞':'壞  '} ${n.padEnd(12)} ${r.s.padStart(3)} 秒${ok?'':'  '+r.why.trim().slice(0,110)}`);done()})});
  const q=pick.slice(),slow=new Set();await Promise.all(Array.from({length:Math.min(JOBS,q.length)},async()=>{while(q.length)await run(q.shift())}));
  /* 新的失敗單獨再跑一次：同時跑好幾支時，量時間、量動畫的測試會因為電腦忙而誤報 */
  const twice=[];for(const r of res.filter(r=>!r.ok&&!known[r.n])){console.log('再跑一次（單獨）：');res.splice(res.indexOf(r),1);await run(r.n);if(res.find(x=>x.n===r.n).ok)twice.push(r)}
  const f=res.filter(r=>!r.ok),nw=f.filter(r=>!known[r.n]),fixed=res.filter(r=>r.ok&&known[r.n]);
  const prs=res.filter(r=>r.pr);if(a.length)prs.forEach(r=>console.log(`\n== ${r.n}（只印數值，要自己看）\n${r.out.trim()}`));
  console.log(`\n過 ${res.length-f.length-prs.length}、只印數值 ${prs.length}、已知舊有失敗 ${f.length-nw.length}、新的失敗 ${nw.length}${skip.length?`、沒跑（要模擬器）${skip.length}`:''}`);
  nw.forEach(r=>console.log(`\n== ${r.n}\n${(r.fl.length?r.fl.slice(0,8).join('\n'):r.out.trim().split('\n').slice(-12).join('\n'))}`));
  if(twice.length)console.log('\n第一次沒過、單獨重跑才過：\n'+twice.map(r=>`${r.n}  ${r.why.trim().slice(0,140)}`).join('\n'));
  if(fixed.length)console.log('\n已知失敗這次過了（可從 known.json 拿掉）：'+fixed.map(r=>r.n).join('、'));
  if(res.length!==pick.length)console.log(`\n只跑了 ${res.length}／${pick.length} 支`);
  process.exit(nw.length||res.length!==pick.length?1:0)}
