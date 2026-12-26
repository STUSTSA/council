/* wt1：週報文字與跨過午夜（weekly.js 的 weeklyText／repWeek／weekTick、week.js 的 wkParse）。固定 8300 埠，github 模式、自己的資料、頁面時間固定。
   1. 固定資料排出來的文字一字不差（貼到議程的格式是定案，改了這支就會失敗）：完成事項在前、勾選項目一項寫同一行、兩項以上分行、七天的邊界、分段的只列一次
   2. 畫面上的每一行接起來＝那份文字；存起來的報告拆行（wkParse）再接回去也一樣，對得到卡片的行指到同一張（名稱裡有冒號、同名、已刪除的都算）
   3. 名稱裡的標籤字元照原樣寫出來，不會變成標籤
   4. 網頁開著從週四跨到週五：下一週那一份自己冒出來、標「下週」；正在編輯卡片時先不換，收好才換；星期一照舊是當週
   5. 一筆一筆比：每一筆完成紀錄（同一週完成一段、後來整張也完成的兩筆都算）在完成那一週都點得到；兩份內容一樣的自動報告只列一份 */
const c=require('./common');
const B=(id,text,check)=>({id,text,check,timeId:null});
const E=(id,name,o={})=>({id,name,desc:(o.blocks||[]).map(b=>(b.check?'☑ ':'☐ ')+b.text).join('\n'),createdAt:'2026-12-01',doneAt:null,staff:[],links:[],times:[],round:1,touched:[],report:false,...o});
const DATA={schemaVersion:10,id:'rights',savedAt:'2026-12-25 09:00',title:'權益部',yearLabel:'115學年',termStart:'2026-09-07',semester:'',members:[],labels:[],docs:[],
  issues:[{id:'I1',title:'停車費：減免',desc:'',tags:['提案','執行'],cur:1,stageDates:[],markers:[],createdAt:'2026-11-01',doneAt:'2026-12-21'}],
  weeks:[...['wautoA','wautoB'].map(id=>({id,date:'2026-11-23',auto:true,text:'三、學權部\n    （一）完成事項\n        1. 招募說明會\n    （二）週例行政工作回報\n    說 明：本週行政工作相關執行狀況如下：\n        本週沒有標記報告的項目'})),
    {id:'w1',date:'2026-12-07',text:'三、學權部\n    （一）完成事項\n        1. 早就刪掉的卡片\n        2. 停車費：減免\n    （二）週例行政工作回報\n    說 明：本週行政工作相關執行狀況如下：\n        1. 冬至活動：場地'}],
  events:[
    E('a','冬至活動：場地',{report:true,reportAt:'2026-12-24 10:00',blocks:[B('a1','借桌椅',true),B('a2','印海報',true),B('a3','還沒做',false)]}),
    E('b','問卷 <b>第一版</b>',{report:true,reportAt:'2026-12-23 10:00',blocks:[B('b1','題目定稿',true)]}),
    E('c','今天完成的',{doneAt:'2026-12-25 08:00',touchedAt:'2026-12-25T08:00'}),
    E('d','七天前完成的',{doneAt:'2026-12-18',touchedAt:'2026-12-18T08:00'}),
    E('e','六天前完成的',{doneAt:'2026-12-19',touchedAt:'2026-12-19T08:00'}),
    E('f','分段的卡片',{round:2,roundAt:'2026-12-22',touchedAt:'2026-12-22T08:00'}),
    E('g','分段的卡片',{fromEv:'f',round:1,doneAt:'2026-12-22',touchedAt:'2026-12-22T08:00'}),
    E('h','標記過期的',{report:true,reportAt:'2026-12-15 10:00'}),
    E('k','招募說明會',{round:3,doneAt:'2026-11-20',touchedAt:'2026-11-20T08:00'}),   /* 分三段：第 2 段與結案在同一週 */
    E('k2','招募說明會',{fromEv:'k',round:2,doneAt:'2026-11-16',touchedAt:'2026-11-16T08:00'}),
    E('k1','招募說明會',{fromEv:'k',round:1,doneAt:'2026-11-10',touchedAt:'2026-11-10T08:00'})]};
const WANT=`三、學權部
    （一）完成事項
        1. 今天完成的
        2. 冬至活動：場地：
            (1) 借桌椅
            (2) 印海報
        3. 問卷 <b>第一版</b>：題目定稿
        4. 分段的卡片
        5. 停車費：減免
        6. 六天前完成的
    （二）週例行政工作回報
    說 明：本週行政工作相關執行狀況如下：
        1. 冬至活動：場地
        2. 問卷 <b>第一版</b>`;
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const f=require('path').join(require('os').tmpdir(),`wt1_${process.pid}.json`);require('fs').writeFileSync(f,JSON.stringify(DATA));
const {b,mk,login}=await c.setup(f),T=(p,ms)=>p.waitForTimeout(ms);
const at=async(w,h,t)=>{const p=await mk(w,h,'light',w<700);await p.context().clock.setFixedTime(new Date(t));await p.reload();await T(p,1900);return p};
await Promise.all([(async()=>{
  /* 1～3 */
  const p=await at(1366,800,'2026-12-25T10:00:00');
  const base={a:{at:new Date('2026-12-24T09:00:00').getTime(),checked:[]},b:{at:new Date('2026-12-23T09:00:00').getTime(),checked:[]}};
  const r=await p.evaluate(base=>{const o=weeklyText(state,'三、學權部',base,liveOrder().filter(reportOn));return {text:o.text,n:o.n,join:o.rows.map(x=>x.ind+x.no+x.t).join('\n'),src:o.rows.map(x=>x.src?x.src.id:''),keys:new Set(o.rows.map(x=>x.key)).size===o.rows.length}},base);
  ok(r.text===WANT,'固定資料排出來的文字一字不差'+(r.text===WANT?'':'\n'+r.text));
  ok(r.n===8&&r.keys,`項數 ${r.n}、每一行的代號不重複`);ok(r.join===r.text,'一行一行接起來＝那份文字');
  const q=await p.evaluate(t=>{const o=wkParse(t,'2026-12-28');return {join:o.map(x=>x.ind+x.no+x.t).join('\n'),src:o.map(x=>x.src?x.src.id:''),lv:o.map(x=>x.lv).join('')}},WANT);
  ok(q.join===WANT,'存起來的報告拆行再接回去，一字不差');ok(q.src.map(x=>x==='g'?'f':x).join()===r.src.map(x=>x==='g'?'f':x).join(),'拆行後每一行指到同一張卡片：'+q.src.join('/'));
  ok(q.lv==='01223322221122','層級 '+q.lv);
  await p.evaluate(()=>wkGo('2026-12-07'));await T(p,700);
  const o=await p.$$eval('#wkPane .wr-l',x=>x.map(e=>[e.tagName,e.dataset.wr||'',e.innerText.replace(/\s+/g,' ').trim()]));
  ok(o.some(x=>x[2]==='1. 早就刪掉的卡片'&&x[0]==='P')&&o.some(x=>x[1]==='done:I1')&&o.some(x=>x[1]==='live:a'),'過去的週：刪掉的卡片只是文字，其他的點得開 '+JSON.stringify(o.filter(x=>x[2].startsWith('1.')||x[2].startsWith('2.'))));
  /* 5 */
  const all=await p.evaluate(()=>doneItems().map(x=>{const d=document.createElement('div');d.innerHTML=wrHTML(wkStart(x.d));return [x.id,!!d.querySelector(`button[data-wr="done:${x.id}"]`)]}));
  ok(all.length===8&&all.every(x=>x[1]),`每一筆完成紀錄在完成那一週都點得到（${all.length} 筆${all.some(x=>!x[1])?'，點不到：'+all.filter(x=>!x[1]).map(x=>x[0]).join('、'):''}）`);
  await p.evaluate(()=>wkGo('2026-11-16'));await T(p,700);
  const seg=await p.$$eval('#wkPane [data-wr]',x=>x.map(e=>e.dataset.wr+' '+(e.querySelector('b,.wr-x').textContent)));
  await p.click('#wkPane [data-wr="done:k2"]');await T(p,900);
  ok(await p.evaluate(()=>dnOpen==='k2'&&/第 2 段/.test(document.querySelector('#evDetail .lc-title').textContent)),'同一週完成的一段與結案各是一筆，那一段點得開：'+seg.join('、'));
  await p.keyboard.press('Escape');await T(p,600);await p.evaluate(()=>wkGo('2026-11-23'));await T(p,700);
  ok(await p.$$eval('#wkPane .wr-doc',x=>x.length)===1&&await p.evaluate(()=>state.weeks.filter(x=>x.date==='2026-11-23').length)===2,'兩份內容一樣的自動報告只列一份（資料不動）');
  await p.evaluate(()=>wkGo(repWeek()));await T(p,600);
  ok(await p.evaluate(()=>!document.querySelector('#wkPane .wr-b b:not(.cp b)')&&/<b>第一版<\/b>/.test(document.querySelector('#wkPane .wr-b').textContent)),'名稱裡的標籤字元照原樣寫出來');
  ok(!p.errs.length,'沒有錯誤 '+p.errs.join('|'));
})(),...[[1366,800],[390,844]].map(async([w,h])=>{
  /* 4 */
  const g=w<700?'手機 ':'電腦 ',p=await at(w,h,'2026-12-24T23:58:00');
  const S=()=>p.evaluate(()=>{const e=lvWide()?document.querySelector('#wkPane .wr-w'):document.querySelector('#wkBar');return {w:wkCur(),t:e.innerText.replace(/\s+/g,' '),hid:!!e.hidden}}),go=async t=>{await p.context().clock.setFixedTime(new Date(t));await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await T(p,900)};
  let s=await S();ok(s.w==='2026-12-21'&&/本週/.test(s.t),g+'週四 23:58：還是這一週 '+JSON.stringify(s));
  await go('2026-12-25T00:01:00');s=await S();ok(s.w==='2026-12-28'&&/下週/.test(s.t),g+'過了午夜、網頁沒有重開：下一週那一份自己冒出來 '+JSON.stringify(s));
  await go('2026-12-28T00:01:00');s=await S();ok(s.w==='2026-12-28'&&/本週/.test(s.t),g+'到了星期一：同一份，改標「本週」 '+JSON.stringify(s));
  await p.context().clock.setFixedTime(new Date('2026-12-31T23:58:00'));await login(p);await T(p,500);await p.evaluate(()=>{if(curSec!=='live')setSection('live',{instant:true});wkDay=today();render()});
  await p.click('#events .cp >> nth=0');await T(p,1000);await p.click('.lc:not(.lc-ghost) .lc-title');await T(p,700);await p.keyboard.press('End');await p.keyboard.type('改');
  const ed0=await p.evaluate(()=>editing);await go('2027-01-01T00:01:00');await p.keyboard.type('字');
  ok(ed0&&await p.evaluate(()=>editing&&wkDay==='2026-12-31'&&/改字$/.test(document.activeElement.value||document.activeElement.textContent)),g+'正在編輯卡片：先不換，打字不會被打斷');
  await p.keyboard.press('Escape');await T(p,1200);if(await p.evaluate(()=>!!lvOpen)){await p.keyboard.press('Escape');await T(p,900)}
  await go('2027-01-01T00:02:00');s=await S();ok(s.w==='2027-01-04'&&/下週/.test(s.t),g+'收好卡片：換成下一週 '+JSON.stringify(s));
  ok(!p.errs.length,g+'沒有錯誤 '+p.errs.join('|'));
})]);
await b.close();require('fs').unlinkSync(f);console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
