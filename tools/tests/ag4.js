/* 會議資料一鍵生成與存成 PDF（2026-12-06）：還沒存的草稿一打開就帶好；按「一鍵生成」把每個部門這一輪（會議日往前最近的週五起七天）的週報放進文件；上一輪的舊週報不算、那個部門標「還沒交」；
   秘書手動打的文字不被蓋掉；文字跟最新週報不一樣會先問；紙上印出週報文字（HTML 不變標籤）；「會議記錄」沒有這兩顆鈕；列印只印白紙。
   GitHub API 用 common.js 模擬，固定 8300 埠。SHOTS＝截圖與 PDF 的資料夾（預設目前資料夾）。壞了以非 0 結束 */
const c=require('./common');c.q='?d=secretariat';const OUT=process.env.SHOTS||'.';(async()=>{const {b,mk,login,st,remote}=await c.setup();
let bad=0;const A=(x,m)=>{if(!x){bad++;console.log('FAIL',m)}else console.log('ok',m)};
const API=c.API,ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,d0=new Date(),T=ymd(d0);
const fri=new Date(d0);fri.setDate(d0.getDate()-((d0.getDay()-5+7)%7));const OLD=ymd(new Date(fri.getTime()-3*864e5));   /* 上一輪的日期 */
const wk=(id,date,text)=>({id,date,text});const ev=(id,name)=>({id,name,desc:'',report:true,times:[],links:[],staff:[],labels:[],touched:[T],createdAt:T});
const WT='二、公關部\n    （一）週例行政工作回報\n    說 明：本週行政工作相關執行狀況如下：\n        1. 美髮店合作<b id=zz>粗</b>\n    （二）完成事項\n        1. 交流活動回覆';
st.puts[API+'data-marketing.json']={schemaVersion:11,id:'board-marketing',members:[],issues:[],events:[],weeks:[wk('w1',T,WT),wk('w0',OLD,'舊的公關週報')]};
st.puts[API+'data-finance.json']={schemaVersion:11,id:'board-finance',members:[],issues:[],events:[ev('f1','請款進度')],weeks:[wk('w9',OLD,'上一輪的財務週報')]};
st.puts[API+'data-works.json']={schemaVersion:11,id:'board-works',members:[],issues:[],events:[],weeks:[wk('w5',T,'工務部\n    （一）週例行政工作回報\n        1. 器材盤點')]};
st.puts[API+'data-events.json']={schemaVersion:11,id:'board-events',members:[],events:[],weeks:[],issues:[{id:'p2',title:'會內迎新',start:'2026-12-20'},{id:'p1',title:'招募面試',start:'2026-12-01'},{id:'p0',title:'已結案的專案',doneAt:'2026-12-01'}]};   /* 活動專案（參、專案追蹤） */
st.puts[API+'data-secretariat.json']={schemaVersion:14,id:'board-secretariat',members:[],issues:[],events:[],weeks:[],savedAt:'2026-11-14 10:00',agendas:[]};
for(const [w,h,sc,touch,tag] of [[1366,820,'light',false,'1366'],[412,860,'light',true,'mob']]){
const p=await mk(w,h,sc,touch);
st.puts[API+'data-marketing.json'].weeks[0].text=WT;st.puts[API+'data-works.json'].weeks[0].text='工務部\n    （一）週例行政工作回報\n        1. 器材盤點';
await p.context().route(/127\.0\.0\.1:8300\/data-.*\.json/,r=>r.fulfill({status:404,body:''}));
await p.evaluate(([o,r])=>{localStorage.setItem('workboard:ghtoken','T');localStorage.setItem('workboard:board-secretariat',JSON.stringify({id:'board-secretariat',issues:[],events:[],members:[],weeks:[],savedAt:'2000-01-01 00:00',sync:{owner:o,repo:r,branch:'main',path:'data-secretariat.json'}}))},API.split('/repos/')[1].split('/').slice(0,2).map(decodeURIComponent));await p.reload();await p.waitForTimeout(3500);await login(p);await p.waitForTimeout(800);
await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(1500);
A(await p.evaluate(()=>{const g=k=>document.querySelector('.sgroup-x[data-sec='+k+']');return !!g('agenda')&&!!g('attend')&&g('agenda').querySelector('.panel').id==='agEntry'&&!document.querySelector('#docsPanel,#grantPanel,#bkPanel,#mnEntry')&&!!g('attend').querySelector('#attPanel')}),tag+'：會議資料、點名各自一頁（擴充套組；沒有文件、會議編輯開關、會議記錄）');
await p.click('#agPeek');await p.waitForTimeout(900);
A(await p.evaluate(()=>['#agPull','#agPdf'].every(s=>getComputedStyle(document.querySelector(s)).display!=='none')),tag+'：會議資料頁首有「一鍵生成」「存成 PDF」');
A(await p.evaluate(()=>{const r=document.querySelector('#agOv .anim-ctl').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1}),tag+'：頁首按鈕沒有超出畫面');
A(await p.evaluate(()=>agItemOf('works').text.includes('器材盤點')&&agItemOf('finance').text.includes('請款進度')&&!agItemOf('finance').text.includes('上一輪')),tag+'：還沒存的草稿一打開就帶好這一輪的週報（沒交週報但有報告卡片的部門＝用它的資料排一份同格式的）');
await p.evaluate(()=>{const e=agItemOf('events');e.text='活動部手動打的文字';delete e.auto;agItemOf('marketing').text='';agItemOf('marketing').weekDate=''});   /* 秘書手動打的（打字會拿掉 auto）；行銷部清空（空的會自動補回這一輪的週報） */
await p.click('#agPull');await p.waitForTimeout(2500);
const r=await p.evaluate(()=>({mk:agItemOf('marketing').text,fin:agItemOf('finance').text,wo:agItemOf('works').weekDate,ev:agItemOf('events').text,toast:(document.querySelector('.toast')||{}).textContent||''}));
A(r.mk.includes('美髮店合作')&&!r.mk.includes('舊的公關'),tag+'：這一輪的週報放進文件（不是舊的那份）');
A(r.fin.includes('（二）週例行政工作回報')&&r.fin.indexOf('（一）完成事項')<r.fin.indexOf('（二）週例')&&r.fin.includes('請款進度')&&!r.fin.includes('上一輪的財務週報')&&r.wo===T,tag+'：只有上一輪舊週報的部門不放舊的，改用它的資料排同格式的週報');
A(r.ev==='活動部手動打的文字',tag+'：手動打的文字沒有被蓋掉');
A(/還沒交：/.test(r.toast)&&!/行銷|工務|活動/.test(r.toast.split('還沒交')[1]),tag+'：提示放了幾個、誰還沒交 '+r.toast);
const d=await p.evaluate(()=>{const s=x=>document.querySelector(`#agDoc [data-md=${x}]`);return {wk:s('marketing').querySelector('.md-wk').textContent,dup:[...s('marketing').querySelectorAll('.md-wl')].some(x=>x.textContent.includes('二、公關部')),zz:!!document.querySelector('#zz'),late:!!s('finance').querySelector('.md-wk')&&/週例行政工作回報/.test(s('finance').textContent)&&!s('finance').querySelector('.md-ist'),alert:s('affairs')?s('affairs').classList.contains('is-alert'):true,ind:getComputedStyle(s('marketing').querySelector('.md-wl.is-li')).paddingLeft}});
A(d.wk.includes('美髮店合作<b id=zz>粗</b>')&&!d.zz,tag+'：紙上印出週報文字，HTML 不變標籤');
A(!d.dup,tag+'：週報第一行的部門標題不重複印');
A(d.late&&d.alert,tag+'：有卡片沒週報的部門也是週報格式、沒有狀態小字；什麼都沒有的整段紅');
A(parseFloat(d.ind)>20,tag+'：行首空白變成縮排 '+d.ind);
await p.evaluate(()=>{document.querySelector('#agDoc [data-md=marketing]').scrollIntoView()});await p.waitForTimeout(500);
await p.screenshot({path:`${OUT}/ag4_${tag}.png`});
/* 部門重新生成週報：自動帶入的直接跟著換（2026-12-15）；秘書改過的先問要不要換 */
st.puts[API+'data-marketing.json'].weeks[0].text=WT+'\n        2. 新增的一項';
await p.evaluate(()=>{window.__q=null;ask=async(t,f,o)=>{window.__q={t,note:o&&o.note};return null}});
await p.click('#agPull');await p.waitForTimeout(2500);
A(await p.evaluate(()=>!window.__q&&agItemOf('marketing').text.includes('新增的一項')),tag+'：自動帶入的週報跟著部門重新生成的換，不用問');
await p.evaluate(()=>{const m=agItemOf('marketing');m.text='秘書改過的行銷部';delete m.auto});
st.puts[API+'data-marketing.json'].weeks[0].text=WT+'\n        2. 新增的一項\n        3. 再一項';
await p.click('#agPull');await p.waitForTimeout(2500);
A(await p.evaluate(()=>window.__q&&/行銷部/.test(window.__q.note)&&agItemOf('marketing').text==='秘書改過的行銷部'),tag+'：秘書改過的跟最新週報不一樣：先問，按取消保留原本的');
await p.evaluate(()=>{ask=async()=>({})});await p.click('#agPull');await p.waitForTimeout(2500);
A(await p.evaluate(()=>agItemOf('marketing').text.includes('再一項')&&agItemOf('events').text==='活動部手動打的文字'),tag+'：按確定換成最新的');
/* 存過之後部門才交（或重新生成）的週報：不用按刷新也會出現（2026-12-15，秘書處存過就不再更新、跟其他帳號看到的不一樣） */
await p.evaluate(async()=>{await agSaveDoc(true)});await p.waitForTimeout(800);
A(await p.evaluate(()=>agSaved()),tag+'：議程存好了');
st.puts[API+'data-works.json'].weeks[0].text='工務部\n    （一）週例行政工作回報\n        1. 存檔後才交的';
await p.evaluate(async()=>{MT.at=0;await mtLoadAll(true);renderAgenda()});await p.waitForTimeout(800);
A(await p.evaluate(()=>agItemOf('works').text.includes('存檔後才交的')&&agItemOf('marketing').text.includes('再一項')&&agItemOf('events').text==='活動部手動打的文字'),tag+'：存過的議程也自動帶入部門新交的週報，秘書打的字不動');
/* 參、專案追蹤（2026-12-15）：自動列活動部進行中的專案（照開始日期、已結案的不列）；秘書處在編輯框改了照他寫的，清空改回自動 */
const pj=await p.evaluate(()=>{const s=document.querySelector('#agDoc [data-md=_trk]');return {txt:s?s.textContent:'',h:[...document.querySelectorAll('#agDoc .ag-h2')].map(x=>x.textContent.replace(/\s/g,'')),toc:document.querySelector('#agDoc .ag-toc').textContent}});
A(/1\.招募面試/.test(pj.txt.replace(/\s/g,''))&&/2\.會內迎新/.test(pj.txt.replace(/\s/g,''))&&!pj.txt.includes('已結案')&&pj.h.join('|').includes('參、專案追蹤|肆、臨時動議|伍、散會')&&pj.toc.includes('（三）專案追蹤'),tag+'：參、專案追蹤自動列活動部進行中的專案 '+pj.h.join('|'));
if(tag==='1366')await p.click('#agLeft [data-ag-trk]');else await p.evaluate(()=>document.querySelector('#agDoc [data-md=_trk]').click());await p.waitForTimeout(500);   /* 手機左欄收起來：點紙上那一段 */
await p.fill('#agTrk','        1. 社團評鑑\n        2. 師生座談會');await p.waitForTimeout(1800);
A(await p.evaluate(()=>{const s=document.querySelector('#agDoc [data-md=_trk]').textContent;return AG.doc.track.includes('社團評鑑')&&s.includes('師生座談會')&&!s.includes('招募面試')&&$('#agNoteD').textContent==='專案追蹤'&&document.querySelector('#agLeft [data-ag-trk]').getAttribute('aria-pressed')==='true'}),tag+'：秘書處在編輯框改專案追蹤，紙上照他寫的');
await p.waitForTimeout(1200);A(await p.evaluate(()=>((state.agendas||[]).find(a=>a.date===AG.doc.date)||{}).track===AG.doc.track),tag+'：改的專案追蹤有自動存進議程');
await p.fill('#agTrk','');await p.waitForTimeout(800);
A(await p.evaluate(()=>AG.doc.track==null&&document.querySelector('#agDoc [data-md=_trk]').textContent.includes('招募面試')),tag+'：清空改回自動');
if(tag==='1366'){await p.evaluate(()=>{AG.doc.track='        1. 社團評鑑\n        2. 師生座談會';renderAgenda();document.querySelector('#agDoc [data-md=_trk]').scrollIntoView({block:'center'})});await p.waitForTimeout(500);await p.screenshot({path:`${OUT}/ag4_trk.png`})}
/* 列印：只印白紙 */
await p.emulateMedia({media:'print'});
const pr=await p.evaluate(()=>{const v=s=>{const e=document.querySelector(s);return !!e&&getComputedStyle(e).display!=='none'&&e.getClientRects().length>0};return {top:v('#agOv>.anim-top'),left:v('#agLeft'),right:v('#agRight'),more:v('#agMore'),paper:v('#agDoc'),other:[...document.body.children].filter(e=>e.id!=='agOv'&&getComputedStyle(e).display!=='none'&&e.getClientRects().length).map(e=>e.id||e.className)}});
A(pr.paper&&!pr.top&&!pr.left&&!pr.right&&!pr.more&&!pr.other.length,tag+'：列印只印白紙 '+JSON.stringify(pr));
if(tag==='1366'){await p.pdf({path:`${OUT}/ag4.pdf`,preferCSSPageSize:true,printBackground:true});}
await p.emulateMedia({media:'screen'});
/* 會議記錄沒有這兩顆鈕 */
await p.click('#agClose');await p.waitForTimeout(900);await p.evaluate(()=>openAgenda('minutes'));await p.waitForTimeout(900);   /* 2026-12-06 起會議記錄沒有畫面入口，直接開 */
A(await p.evaluate(()=>['#agPull','#agPdf'].every(s=>getComputedStyle(document.querySelector(s)).display==='none')&&!document.querySelector('#agDoc .md-wk')),tag+'：會議記錄沒有這兩顆鈕、紙上照舊只有標題');
{const e=p.errs.filter(x=>!x.startsWith('console:Failed to load resource'));A(!e.length,tag+'：沒有程式錯誤 '+JSON.stringify(e))}
await p.context().close();
}
await b.close();process.exit(bad?1:0)})();
