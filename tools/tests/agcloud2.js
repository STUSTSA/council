/* 會議資料「存到雲端」用的 PDF（2026-12-25，core/js/pdf.js、meeting.js 的 agPdfBlob）：網頁自己排的 PDF 要跟「存成 PDF」（瀏覽器列印）一樣。
   同一份假資料各做一份，比每一頁：頁數、文字、每一行的位置（差 1pt 以內）、頁首頁尾、標誌與印章；字型是嵌入的 TrueType（不能有 Type 3，iPhone 會閃）、字可以選取搜尋。
   再換手機寬度、深色主題做一次（要跟電腦淺色那份一模一樣）；表情符號、罕用字、超長標題、沒交報告的紅字、十幾頁的長文件；做完不留下看不見的框。
   要有 poppler（pdftotext、pdffonts、pdftoppm）。壞了以非 0 結束 */
const c=require('./common');c.q='?d=secretariat';const fs=require('fs');const os=require('os');const path=require('path');const {execFileSync}=require('child_process');
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'agpdf-')),sh=(cmd,...a)=>execFileSync(cmd,a,{maxBuffer:1<<28}).toString();
let bad=0;const A=(x,m)=>{if(!x)bad++;console.log(x?'ok':'FAIL',m)};
const T=(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`})();
const LINES=['數位校務改革第二階段需求彙整與跨部門測試時程確認','路況調查問卷回收後之統計與校方窗口回覆追蹤，並彙整同學最常反映之三處路口','志工招募說明會（12/28 18:30 於學生活動中心 S203）','Instagram 貼文排程與 Reels 剪輯（含 QR Code 導流）','第 2 次預算追加申請單 NT$12,500 送審','與總務處協調 A 棟電梯維修期間的動線公告'];
const wk=(n,k)=>{let s=`${n}\n    （一）週例行政工作回報\n    說 明：本週行政工作相關執行狀況如下：\n`;for(let i=0;i<k;i++)s+=`        ${i+1}. ${LINES[i%LINES.length]}\n`+(i%4===1?`            (1) 已完成初稿，待部長確認後送出。\n`:'');s+=`    （二）完成事項\n`;for(let i=0;i<Math.ceil(k/2);i++)s+=`        ${i+1}. ${LINES[(i+3)%LINES.length]}\n`;return s.trimEnd()};
/* 一頁的每一行：文字（去空白）與左上角 */
const pagesOf=f=>sh('pdftotext','-bbox-layout',f,'-').split('<page ').slice(1).map(p=>[...p.matchAll(/<line xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([\s\S]*?)<\/line>/g)].map(m=>({x:+m[1],y:+m[2],X:+m[3],Y:+m[4],s:[...m[5].matchAll(/>([^<]*)<\/word>/g)].map(w=>w[1]).join('').replace(/\s/g,'')})));
const textOf=f=>sh('pdftotext','-raw',f,'-').split('\f').slice(0,-1).map(s=>s.replace(/\s/g,''));
const chars=s=>[...s].sort().join('');   /* 同一頁的字先後順序不比（瀏覽器先寫頁首、字距裡的數字另外寫），只比有哪些字，位置另外比 */
/* 畫成 72dpi 的圖（1pt＝1 點）：每一頁左上角紅色（印章）、藍黃色（標誌）的範圍，還有每一頁平均多黑 */
const looks=f=>{const dir=fs.mkdtempSync(path.join(TMP,'p-'));sh('pdftoppm','-r','72',f,path.join(dir,'p'));return fs.readdirSync(dir).sort().map(n=>{const u=fs.readFileSync(path.join(dir,n)),h=/^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(u.subarray(0,40).toString('latin1')),W=+h[1],d=u.subarray(h[0].length),box={red:null,logo:null};let ink=0;
  for(let i=0,k=0;i<d.length;i+=3,k++){const r=d[i],g=d[i+1],b=d[i+2];ink+=255-g;const x=k%W,y=(k-x)/W,c=r>150&&g<110&&b<110?(x<90&&y<45?'red':''):Math.max(r,g,b)-Math.min(r,g,b)>70&&!(r>g+60&&r>b+60)?'logo':'';if(!c)continue;const q=box[c]||(box[c]=[x,y,x,y]);q[0]=Math.min(q[0],x);q[1]=Math.min(q[1],y);q[2]=Math.max(q[2],x);q[3]=Math.max(q[3],y)}return {...box,ink:ink/d.length*3}})};
const off=(a,b)=>!a!==!b?99:a?Math.max(...a.map((v,i)=>Math.abs(v-b[i]))):0;
(async()=>{const {b,mk,login,st}=await c.setup();const API=c.API,N={rights:'權益部',marketing:'行銷部',finance:'財務部',events:'活動部',affairs:'社務部',pr:'公關部',works:'工務部'},K={rights:9,marketing:6,finance:5,events:12,affairs:4,pr:7};
for(const [d,n] of Object.entries(N))st.puts[API+(d==='rights'?'data.json':`data-${d}.json`)]={schemaVersion:14,id:'board-'+d,members:[],issues:d==='events'?[{id:'i1',title:'歲末感恩週',start:'2026-12-01',subs:[],hist:[]}]:[],events:[],weeks:K[d]?[{id:'w1',date:T,text:wk(n,K[d])}]:[],labels:[],agendas:[]};
st.puts[API+'data-president.json']={schemaVersion:14,id:'board-president',members:[],issues:[],events:[],weeks:[],labels:[],agendas:[]};
st.puts[API+'data-secretariat.json']={schemaVersion:14,id:'board-secretariat',members:[],issues:[],events:[],weeks:[{id:'w1',date:T,text:wk('秘書處',4)}],savedAt:'2026-11-14 10:00',agendas:[],labels:[]};
const open=async(w,h,sc,touch)=>{const p=await mk(w,h,sc,touch);
  await p.context().route(/127\.0\.0\.1:8300\/data-.*\.json/,r=>r.fulfill({status:404,body:''}));
  await p.evaluate(([o,r])=>{localStorage.setItem('workboard:ghtoken','T');localStorage.setItem('workboard:board-secretariat',JSON.stringify({id:'board-secretariat',issues:[],events:[],members:[],weeks:[],savedAt:'2000-01-01 00:00',labels:[],sync:{owner:o,repo:r,branch:'main',path:'data-secretariat.json'}}))},API.split('/repos/')[1].split('/').slice(0,2).map(decodeURIComponent));
  p.errs.length=0;await p.reload();await p.waitForTimeout(2500);await login(p);await p.waitForTimeout(500);await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(1000);await p.click('#agPeek');await p.waitForFunction(()=>!$('#agOv').hidden&&!MT.loading&&MT.depts.size>7&&AG.doc.items.length>7,null,{timeout:15000});await p.waitForTimeout(900);
  await p.evaluate(()=>{Object.assign(AG.doc,{term:'115 學年度第 1 學期',time:'18:30–20:00',place:'學生活動中心 S203 會議室',chair:'會長 王小明',attend:'各部門部長、次長、秘書處全體'});
    const o=['secretariat','rights','marketing','finance','events','affairs','pr','works'];AG.doc.items.sort((a,b)=>o.indexOf(a.dept)-o.indexOf(b.dept));renderAgenda()});return p};   /* 還沒存過的草稿照資料讀到的先後排，三台固定成一樣才能比 */
const own=async(p,n)=>{const f=path.join(TMP,n+'.pdf'),r=await p.evaluate(async()=>{const t=performance.now(),b=await agPdfBlob(),u=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return {s:btoa(s),ms:Math.round(performance.now()-t),left:document.querySelectorAll('iframe').length}});fs.writeFileSync(f,Buffer.from(r.s,'base64'));return {f,ms:r.ms,left:r.left,kb:Math.round(r.s.length*.75/1024)}};
const print=async(p,n)=>{const f=path.join(TMP,n+'.pdf');await p.evaluate(()=>{agPageCss(agHdt(AG.doc),agRoc(AG.doc.date,true));document.body.classList.add('ag-open')});await p.emulateMedia({media:'print'});await p.evaluate(()=>document.fonts.ready);await p.pdf({path:f,preferCSSPageSize:true,printBackground:true});await p.emulateMedia({media:'screen'});return f};
const same=(tag,mine,ref,max=1)=>{const a=textOf(mine),b=textOf(ref);A(a.length===b.length&&a.length>1,`${tag}：頁數一樣（${a.length}／${b.length}）`);
  const k=a.findIndex((s,i)=>chars(s)!==chars(b[i]||''));A(k<0,`${tag}：每一頁的字一模一樣`+(k<0?`（共 ${a.join('').length} 字）`:`　第 ${k+1} 頁不同`));
  let far=0,n=0;const P=pagesOf(mine),Q=pagesOf(ref);P.forEach((l,i)=>l.forEach(x=>{const y=(Q[i]||[]).filter(z=>z.s===x.s).sort((u,v)=>Math.abs(u.y-x.y)+Math.abs(u.x-x.x)-Math.abs(v.y-x.y)-Math.abs(v.x-x.x))[0];if(!y)return;n++;far=Math.max(far,Math.abs(y.x-x.x),Math.abs((y.y+y.Y)/2-(x.y+x.Y)/2),Math.abs(y.X-x.X))}));
  A(n>10&&far<=max,`${tag}：${n} 行的位置差 ${far.toFixed(2)}pt（上限 ${max}）`)};
const d1=await open(1366,768,'light',false);
/* 一般的一份（工務部沒交） */
const a=await own(d1,'desk'),r=await print(d1,'desk_print');same('電腦',a.f,r);
const la=looks(a.f);{const lr=looks(r),st=la.map((p,i)=>off(p.red,lr[i].red)),lo=la.map((p,i)=>off(p.logo,lr[i].logo)),k=la.map((p,i)=>Math.round(Math.abs(p.ink-lr[i].ink)*100)/100);
  A(!la[0].red&&la.slice(1).every(p=>p.red)&&st.every(v=>v<=1),'「機密文件」章：第 2 頁起每頁都有，位置大小一樣（差 '+st+' pt）');A(la.every(p=>p.logo)&&lo.every(v=>v<=4),'標誌：每頁都有，位置大小一樣（差 '+lo+' pt）');A(k.every(v=>v<1.5),'每一頁的墨色深淺一樣（字的粗細、色塊） '+k)}
{const fl=sh('pdffonts',a.f).split('\n').slice(2).filter(Boolean);A(fl.length===2&&fl.every(x=>/CID TrueType/.test(x)&&/yes yes yes/.test(x)),'字型：兩個嵌入的 TrueType、有對照表（可以選取、搜尋），沒有 Type 3')}
A(/Title: +【.+｜會議資料】 南臺科大學生會 STUSTSA/.test(sh('pdfinfo',a.f)),'檔案標題照秘書處的檔名規定');
{const s=textOf(a.f);A(!/機密文件/.test(s[0])&&s.slice(1).every((x,i)=>x.includes('南臺科技大學學生會115學年度第1學期|')&&x.includes(`-${i+2}-`)),'封面沒有頁首頁碼；第 2 頁起每頁都有右上角兩行與頁碼');A(!/加上|點這一段/.test(s.join('')),'畫面上的提示字沒有進 PDF')}
A(a.left===0&&a.kb<600,`檔案 ${a.kb} KB、做了 ${a.ms} ms；看不見的排版框收掉了`);
/* 手機、深色：跟電腦淺色同一份 */
const stream=f=>{const s=pagesOf(f).map(l=>l.map(x=>`${x.s}@${x.x.toFixed(1)},${x.y.toFixed(1)}`).join('|')).join('\n');return s};
const [m1,k1]=await Promise.all([open(360,740,'light',true),open(1366,768,'dark',false)]);
const m=await own(m1,'phone'),k=await own(k1,'dark');
A(stream(m.f)===stream(a.f),'手機 360 寬做出來的每一行位置跟電腦完全一樣');A(stream(k.f)===stream(a.f),'深色主題做出來的每一行位置跟淺色完全一樣');
{const L=x=>JSON.stringify(looks(x).map(p=>[p.red,p.logo,Math.round(p.ink*20)])),w=JSON.stringify(la.map(p=>[p.red,p.logo,Math.round(p.ink*20)]));A(L(m.f)===w&&L(k.f)===w,'手機、深色主題畫出來的顏色跟電腦淺色一樣（白紙黑字）')}
/* 特別的內容：超長標題與欄位、表情符號、罕用字、英數長字串、會長室報告、很多頁 */
await d1.evaluate(wk=>{Object.assign(AG.doc,{title:'第十六次行政會議暨期末檢討與下學期交接籌備聯席會議',place:'學生活動中心三樓 S203 會議室（視訊連結另寄）與總圖書館地下一樓討論室',attend:'會長、副會長、秘書處全體、權益部部長與次長、行銷部部長、財務部部長、活動部部長與次長、社務部部長、公關部部長、工務部部長及列席指導老師'});
  AG.doc.items.find(i=>i.dept==='works').text='工務部\n    （一）完成事項\n        1. 表情 😀🎉👍🏻👨‍👩‍👧 與符號 ★☆●○※→←①②③ 都要印得出來\n        2. 罕用字：堃瑀翊筌珅喆犇頤濬槇藴\n        3. https://example.com/a-very-long-link-without-any-space-0123456789-abcdefghijklmnopqrstuvwxyz-0123456789-ABCDEFGHIJKLMNOPQRSTUVWXYZ\n        4. <b>不是標籤</b> & "引號" \'單引號\' (括號) \\ 反斜線';
  const r=AG.doc.items.find(i=>i.dept==='rights');r.text=wk;delete r.auto;renderAgenda()},wk('權益部',90));
const x=await own(d1,'odd'),y=await print(d1,'odd_print');same('特別的內容',x.f,y,1.5);
{const t=textOf(x.f).join('');A(['😀','🎉','👍🏻','👨‍👩‍👧','堃瑀翊筌珅喆犇頤濬槇藴','★☆●○※→←①②③','<b>不是標籤</b>&"引號"\'單引號\'(括號)\\反斜線'].every(s=>t.includes(s)),'表情符號、罕用字、符號都還是可以複製的文字');
  A(sh('pdfimages','-list',x.f).split('\n').slice(2).filter(l=>/ image /.test(l)).length>=4&&!/Type 3/.test(sh('pdffonts',x.f)),'表情符號是彩色小圖，其他字仍是 TrueType');A(textOf(x.f).length>=10,`長文件 ${textOf(x.f).length} 頁、${x.kb} KB、做了 ${x.ms} ms`)}
for(const p of [d1,m1,k1]){const e=p.errs.filter(x=>!/404/.test(x));A(!e.length,'沒有頁面錯誤 '+e.join(' | '))}
if(process.env.SHOTS)for(const f of fs.readdirSync(TMP).filter(f=>f.endsWith('.pdf')))fs.copyFileSync(path.join(TMP,f),path.join(process.env.SHOTS,'agcloud2_'+f));
await b.close();fs.rmSync(TMP,{recursive:true,force:true});console.log(bad?`失敗 ${bad} 項`:'全過');process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
