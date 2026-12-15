/* 會議資料手機版（2026-12-07，DievE：手機上存成 PDF 下載不下來、介面多處被切）：
   頁首四顆按鈕一整列不超出（412、360 寬）；沒交的部門列有紅點「未交」；有週報文字的部門不再另列要報告的卡片（不重複）；
   長的提示訊息寬度可到畫面寬減 32px（不是半個畫面）；紙面黑體、封面欄位原地編輯沒有框；存成 PDF 的檔名照正式檔命名；安卓 App 裡改叫 CouncilApp.print、舊版 App 提示更新。
   GitHub API 用 common.js 模擬，固定 8300 埠。SHOTS＝截圖資料夾。壞了以非 0 結束 */
const c=require('./common');c.q='?d=secretariat';const OUT=process.env.SHOTS||'.';(async()=>{const {b,mk,login,st}=await c.setup();
let bad=0;const A=(x,m)=>{if(!x){bad++;console.log('FAIL',m)}else console.log('ok',m)};const API=c.API;
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,T=ymd(new Date());
const ev=(id,name)=>({id,name,desc:'',report:true,times:[],links:[],staff:[],labels:[],touched:[T],createdAt:T});
const WT='行銷部\n    （一）週例行政工作回報\n    說 明：本週行政工作相關執行狀況如下：\n        1. 數位校務改革\n        2. 路況調查\n    （二）完成事項\n        1. 衛生棉補給站點';
st.puts[API+'data-marketing.json']={schemaVersion:11,id:'board-marketing',members:[],issues:[],events:[ev('m1','數位校務改革'),ev('m2','路況調查')],weeks:[{id:'w1',date:T,text:WT}]};
st.puts[API+'data-finance.json']={schemaVersion:11,id:'board-finance',members:[],issues:[],events:[ev('f1','請款進度')],weeks:[]};
st.puts[API+'data-secretariat.json']={schemaVersion:14,id:'board-secretariat',members:[],issues:[],events:[],weeks:[],savedAt:'2026-11-14 10:00',agendas:[]};
for(const w of [412,360]){
const p=await mk(w,860,'light',true);
await p.context().route(/127\.0\.0\.1:8300\/data-.*\.json/,r=>r.fulfill({status:404,body:''}));
await p.evaluate(([o,r])=>{localStorage.setItem('workboard:ghtoken','T');localStorage.setItem('workboard:board-secretariat',JSON.stringify({id:'board-secretariat',issues:[],events:[],members:[],weeks:[],savedAt:'2000-01-01 00:00',sync:{owner:o,repo:r,branch:'main',path:'data-secretariat.json'}}))},API.split('/repos/')[1].split('/').slice(0,2).map(decodeURIComponent));await p.reload();await p.waitForTimeout(3500);await login(p);await p.waitForTimeout(800);
await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(1500);
await p.click('#agPeek');await p.waitForTimeout(1500);
const bt=await p.evaluate(()=>{const b=[...document.querySelectorAll('#agOv .anim-ctl button')].filter(x=>x.getClientRects().length).map(x=>x.getBoundingClientRect());return {n:b.length,rows:new Set(b.map(r=>Math.round(r.top))).size,l:Math.min(...b.map(r=>r.left)),r:Math.max(...b.map(r=>r.right)),clip:[...document.querySelectorAll('#agOv .anim-ctl button')].some(x=>x.getClientRects().length&&x.scrollWidth>x.clientWidth+1)}});
A(bt.n===4&&bt.rows===1&&bt.l>=0&&bt.r<=w&&!bt.clip,w+'：頁首四顆按鈕一整列、不超出畫面、字沒被切 '+JSON.stringify(bt));
await p.click('[data-ag-tg]');await p.waitForTimeout(900);
const ring=await p.evaluate(()=>{const x=document.querySelector('.ag-chips .ag-dp.is-alert'),r=x.getBoundingClientRect(),l=document.querySelector('#agLeft').getBoundingClientRect();return {miss:!!x.querySelector('.ag-miss'),in:r.left>=l.left&&r.right<=l.right}});
A(ring.miss&&ring.in,w+'：沒交的部門列有「未交」紅點、整列在收合區裡不被切 '+JSON.stringify(ring));
const d=await p.evaluate(()=>{const s=x=>document.querySelector(`#agDoc [data-md=${x}]`);return {mkItems:s('marketing').querySelectorAll('.md-item').length,mkWk:!!s('marketing').querySelector('.md-wk'),mkTx:s('marketing').textContent,finItems:s('finance').querySelectorAll('.md-item').length,finTx:s('finance').textContent,copy:agDocText(AG.doc)}});
A(d.mkWk&&d.mkItems===0,w+'：有週報文字的部門不再另列要報告的卡片');
A(/（一）完成事項[\s\S]*衛生棉補給站點[\s\S]*（二）週例行政工作回報[\s\S]*數位校務改革/.test(d.mkTx),w+'：舊格式的週報放進來時完成事項換到前面、重新編（一）（二）');
A(d.finItems===0&&/（一）完成事項[\s\S]*（二）週例行政工作回報/.test(d.finTx)&&/請款進度/.test(d.finTx)&&!/進行中|按時更新|持續進行/.test(d.finTx),w+'：沒交週報但有報告卡片的部門也排成同一個週報格式、沒有狀態小字');
A((d.copy.match(/數位校務改革/g)||[]).length===1,w+'：複製文字也不重複');
await p.evaluate(()=>toast('沒有新的週報要放；還沒交：秘書處、行銷部、財務部、活動部、社務部、公關部、工務部'));await p.waitForTimeout(400);
const tw=await p.evaluate(()=>{const r=document.querySelector('#toast').getBoundingClientRect();return {w:r.width,l:r.left,r:r.right,h:r.height}});
A(tw.w>w*0.7&&tw.l>=15&&tw.r<=w-15&&tw.h<70,w+'：長提示寬度用到畫面寬（不擠成半個畫面的大團） '+JSON.stringify(tw));
if(w===412)await p.screenshot({path:`${OUT}/agm1_${w}.png`});
/* 紙面字型（2026-12-15 改回標楷體）：紙與封面欄位都用標楷體；封面欄位在紙上原地編輯（同字型同大小、沒有框） */
const ft=await p.evaluate(()=>getComputedStyle(document.querySelector('.ag-paper')).fontFamily);
A(/^"?TW-Kai Web"?,\s*"?TW-Kai Web 2"?,\s*"?DFKai-SB"?/.test(ft)&&!/Noto|JhengHei/.test(ft),w+'：紙面是標楷體（網站自帶的全字庫正楷體優先，每台裝置一樣、有真的粗體） '+ft);
await p.evaluate(()=>document.querySelector('[data-ed=term]').scrollIntoView({block:'center'}));await p.waitForTimeout(300);
await p.click('[data-ed=term]');await p.waitForTimeout(400);
const ie=await p.evaluate(()=>{const i=document.querySelector('.ag-paper .md-in'),c=getComputedStyle(i),pc=getComputedStyle(i.parentElement.parentElement);return {fam:c.fontFamily===pc.fontFamily,size:c.fontSize===pc.fontSize,bd:c.borderTopWidth,bg:c.backgroundColor,ol:c.outlineStyle}});
A(ie.fam&&ie.size&&ie.bd==='0px'&&ie.bg==='rgba(0, 0, 0, 0)'&&ie.ol==='none',w+'：封面欄位原地編輯：同字型同大小、沒有外框底色 '+JSON.stringify(ie));
await p.keyboard.press('Escape');await p.waitForTimeout(400);
await p.waitForTimeout(2500);
/* 存成 PDF：App 走 CouncilApp.print，檔名照正式檔命名 */
/* 會議名稱自動寫第幾次（2026-12-15）：沒改過＝開學第幾週（開學 9/7，10/27＝第八次、12/15＝第十五次）；手動改過照寫，改成跟自動一樣＝留預設 */
A(await p.evaluate(()=>{const o=termCfg().termStart;const r=[agTitle({date:'2026-10-27',title:'行政會議'}),agTitle({date:'2026-12-15'}),agTitle({date:'2026-12-15',title:'臨時會議'}),agFileName({date:'2026-10-27',title:'行政會議'})];
  const d0=AG.doc.date;AG.doc.date='2026-10-27';AGF.title.set('第八次行政會議');const keep=AG.doc.title;AGF.title.set('期末行政會議');const own=AG.doc.title;AG.doc.date=d0;AG.doc.title='行政會議';
  return (termCfg().termStart||CFG.term.start)==='2026-09-07'&&r[0]==='第八次行政會議'&&r[1]==='第十五次行政會議'&&r[2]==='臨時會議'&&r[3]==='【第八次行政會議｜會議資料】 南臺科大學生會 STUSTSA'&&keep==='行政會議'&&own==='期末行政會議'}),w+'：會議名稱沒改過自動寫第幾次（照開學第幾週），檔名跟著；手動改過照寫');
const pn=await p.evaluate(async()=>{AG.doc.title='第八次行政會議';const t0=document.title;window.CouncilApp={print:n=>{window.__pn=n;window.__tt=document.title}};document.querySelector('#agPdf').click();await new Promise(r=>setTimeout(r,50));dispatchEvent(new Event('afterprint'));return {n:window.__pn,tt:window.__tt,back:document.title===t0}});
A(pn.n==='【第八次行政會議｜會議資料】 南臺科大學生會 STUSTSA'&&pn.tt===pn.n&&pn.back,w+'：App 裡存成 PDF 叫 CouncilApp.print、檔名照正式檔 '+JSON.stringify(pn));
const old=await p.evaluate(async()=>{window.CouncilApp={login(){}};let pr=0;const wp=window.print;window.print=()=>{pr++};document.querySelector('#agPdf').click();await new Promise(r=>setTimeout(r,300));window.print=wp;return {pr,t:document.querySelector('#toast').textContent}});
A(old.pr===0&&/重新下載安裝 App/.test(old.t),w+'：舊版 App（沒有 print）提示更新、不呼叫 window.print '+JSON.stringify(old));
const br=await p.evaluate(async()=>{delete window.CouncilApp;let n=null;const wp=window.print;window.print=()=>{n=document.title};document.querySelector('#agPdf').click();await new Promise(r=>setTimeout(r,50));window.print=wp;dispatchEvent(new Event('afterprint'));return n});
A(br==='【第八次行政會議｜會議資料】 南臺科大學生會 STUSTSA',w+'：瀏覽器照舊 window.print，標題＝檔名');
{const e=p.errs.filter(x=>!x.startsWith('console:Failed to load resource'));A(!e.length,w+'：沒有程式錯誤 '+JSON.stringify(e))}
await p.context().close();
}
await b.close();process.exit(bad?1:0)})();
