/* dt1：打日期就是時間標記（2026-12-30，DievE：打上日期直接變成時間戳記；live.js「打日期就是時間標記」）。
   github 模式，資料寫在這支裡；頁面時間固定在 2026-12-30 14:00。
   認得的寫法、不該轉的（只有月份、分數、好幾個日期、已經過去、星期對不上…）、沒寫年份是哪一年；
   手機 390：打一行按 Enter 就轉、游標在下一行；注音組字中不轉；「復原」變回字、這次編輯不再轉；離開時轉還沒按 Enter 的那一行；存好後「復原」；
   DievE 截圖那份清單：打開不會自己變、按時鐘一次轉（過去的、只有月份的留著）；貼上好幾行；核取行按 Enter；50 行上限；電腦版同一套。
   截圖到 SHOTS（預設不存） */
const c=require('./common'),fs=require('fs'),os=require('os'),path=require('path');
const NOW=new Date('2026-12-30T14:00:00+08:00');
const LIST=['10/10 國慶／心理健康日','11/06 野草莓學運','11/17 國際學生日','12/03 身心障礙者日','12/10 世界人權日','01/24 國際教育日','2月 開學','02/20 社會正義日','02/28 和平紀念日','03/08 國際婦女節','03/16 野百合學運','03/18 太陽花學運','4月 選舉','04/07 臺灣言論自由日／鄭南榕紀念日'];
const ev=(id,name,lines)=>({id,name,desc:lines.join('\n').replace(/\[x\]/g,'☑').replace(/\[ \]/g,'☐'),createdAt:'2026-12-20',touchedAt:'2026-12-28T10:00',blocks:lines.map((t,i)=>({id:id+'-'+i,text:t.replace(/^\[.\] /,''),check:/^\[x\] /.test(t)?true:/^\[ \] /.test(t)?false:null,timeId:null})),times:[]});
const DATA={schemaVersion:10,id:'board-main',title:'權益部工作進度',savedAt:'2026-12-28 10:00',range:{start:'2026-09-01',end:'2027-01-31'},yearLabel:'115學年',termStart:'2026-09-07',issues:[],
  events:[ev('a1','day',LIST),ev('a2','空的',['']),ev('a3','清單',['[ ] 借桌椅','[x] 已訂便當']),ev('a4','四十八行',Array.from({length:48},(_,i)=>'第'+(i+1)+'行'))],weeks:[]};
const file=path.join(os.tmpdir(),`dt1-${process.pid}.json`);fs.writeFileSync(file,JSON.stringify(DATA));
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const T=ms=>new Promise(r=>setTimeout(r,ms));
const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/dt1_${n}.png`})};
const start=async(w,h,touch)=>{const S=await c.setup(file),p=await S.mk(w,h,'dark',touch);await p.context().clock.setFixedTime(NOW);await p.reload();await T(1600);
  await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});await S.login(p);await p.evaluate(()=>setSection('live',{instant:true}));await T(500);return {S,p}};
/* 卡片裡每一行：時間行＝「日期|文字」，核取行＝「[ ]文字」，文字行＝文字 */
const lines=(p,id)=>p.evaluate(id=>{const e=state.events.find(x=>x.id===id);return e.blocks.map(b=>{const t=b.timeId&&e.times.find(t=>t.id===b.timeId);return t?`${t.start}${t.end?'~'+t.end:''}|${t.label}${t.label===b.text?'':'≠'+b.text}`:(b.check===null?'':b.check?'[x]':'[ ]')+b.text})},id);
const caret=p=>p.evaluate(()=>{const a=document.activeElement;return a&&a.tagName==='TEXTAREA'?{ids:a.dataset.kpids||a.dataset.kptx,i:a.value.slice(0,a.selectionStart).split('\n').length-1,n:a.value.split('\n').length,v:a.value,at:a.selectionStart}:null});
const st=p=>p.$eval('.lc:not(.lc-ghost) .kp-st',e=>e.textContent.trim()).catch(()=>'');
const open=async(p,id)=>{await p.click(`#events .cp[data-cp="${id}"]`);await T(900)};
const edit=async(p,n=0)=>{const q=p.locator('.lc:not(.lc-ghost) .lns [data-kpgo]');await q.nth(n).click();await T(600)};
const undo='.lc:not(.lc-ghost) [data-kpundo]';

/* ===== 認得的寫法 ===== */
const {S,p}=await start(390,844,true);
const P=(a)=>p.evaluate(a=>a.map(x=>{const r=dateLead(x);return r?`${r.start}${r.end?'~'+r.end:''}|${r.text}`:null}),a);
const YES=[['01/24 國際教育日','2027-01-24|國際教育日'],['1/24國際教育日','2027-01-24|國際教育日'],['12/30 今天的事','2026-12-30|今天的事'],['12/31：跨年','2026-12-31|跨年'],['　1/5　交報告','2027-01-05|交報告'],
  ['１／２４（日）國際教育日','2027-01-24|國際教育日'],['1/24(週日) 國際教育日','2027-01-24|國際教育日'],['1月24日 國際教育日','2027-01-24|國際教育日'],['1月24號開會','2027-01-24|開會'],['2027/1/24 開會','2027-01-24|開會'],['2027-01-24 開會','2027-01-24|開會'],['2027.1.24 開會','2027-01-24|開會'],['116/1/24 開會','2027-01-24|開會'],['116年1月24日 開會','2027-01-24|開會'],
  ['1/24 14:00 開會','2027-01-24T14:00|開會'],['1/24 14:00-16:00 開會','2027-01-24T14:00~2027-01-24T16:00|開會'],['1/24（日）14:00～16:00 開會','2027-01-24T14:00~2027-01-24T16:00|開會'],['1/24-1/26 營隊','2027-01-24~2027-01-26|營隊'],['1/24-26 營隊','2027-01-24~2027-01-26|營隊'],['1/24~1/26 營隊','2027-01-24~2027-01-26|營隊'],['1/24(日)-1/26(二) 營隊','2027-01-24~2027-01-26|營隊'],['12/31-1/2 跨年','2026-12-31~2027-01-02|跨年'],['12/28-1/3 展覽','2026-12-28~2027-01-03|展覽'],['1/24 14:00-1/25 12:00 營隊','2027-01-24T14:00~2027-01-25T12:00|營隊'],
  ['1/24前往衛保組確認','2027-01-24|前往衛保組確認'],['1/24 前交','2027-01-24|前交'],['2/29 閏日','2028-02-29|閏日'],['1月24日14:00開會','2027-01-24T14:00|開會'],['1/24號 14:00 開會','2027-01-24T14:00|開會'],['1/24號14:00開會','2027-01-24T14:00|開會'],['1/24日 開會','2027-01-24|開會'],['1/24日文檢定','2027-01-24|日文檢定'],['1/24 週日 14:00 開會','2027-01-24T14:00|開會'],['1/23 週六日營隊','2027-01-23|週六日營隊'],
  ['1/24 9:00-1/24 17:00 幹部訓練','2027-01-24T09:00~2027-01-24T17:00|幹部訓練'],['1/24-1/24 場勘','2027-01-24|場勘'],['2027/1/24 09:00-1/24 17:00 開會','2027-01-24T09:00~2027-01-24T17:00|開會'],['1/24——1/26 營隊','2027-01-24~2027-01-26|營隊'],['1/24〜1/26 營隊','2027-01-24~2027-01-26|營隊'],['9/1-6/30 學年計畫','2026-09-01~2027-06-30|學年計畫'],
  ['1/5 - 10點開會','2027-01-05|10點開會'],['1/2 - 3樓場勘','2027-01-02|3樓場勘'],['1/24-26 場勘','2027-01-24~2027-01-26|場勘'],['1/24-26 人權營隊','2027-01-24~2027-01-26|人權營隊'],['1/24-26號營隊','2027-01-24~2027-01-26|營隊'],['1/24-26：國際教育週','2027-01-24~2027-01-26|國際教育週'],['1/24-1/26: 國際教育週','2027-01-24~2027-01-26|國際教育週'],['1/24 → 開會','2027-01-24|開會'],['1/8 班代大會','2027-01-08|班代大會'],['1/5 節能宣導','2027-01-05|節能宣導'],['2/3 出席校務會議','2027-02-03|出席校務會議'],['3/4 月會','2027-03-04|月會'],['7/1 交接','2027-07-01|交接'],['1/2 14:00 個人練習','2027-01-02T14:00|個人練習'],['1/8 人權講座','2027-01-08|人權講座'],['1/8 個案會議','2027-01-08|個案會議']];
let r=await P(YES.map(x=>x[0]));const no=YES.map((x,i)=>x[1]===r[i]?'':`${x[0]} → ${r[i]}（要 ${x[1]}）`).filter(Boolean);
ok(!no.length,`認得 ${YES.length} 種寫法${no.length?'；不對的：'+no.join('；'):''}`);
const NO=['2月 開學','4月 選舉','2月開學 2/22','12/28 已送公文','12/29 開會','10/10 國慶','2026/10/10 國慶','115/10/10 國慶','1/24','1/24 ','1/24（六）國際教育日','1/2 的人沒交','1/3 以上出席','2/3多數','1/2 人','1/24、1/25 開會','1/24 1/25 開會','1/24及25日 開會','1/24&1/25 開會','13/1 開會','2/30 開會','0/5 開會','1/24/3 奇怪','1/24a','1/24.5 元','1/24% 折','24 小時服務','115 學年度會議','100/12 張','1-24 開會','1.24 開會','第 1/24 頁','開會 1/24','1/24 14:00-13:00 開會','1/24 123','http://a.b/1/24','','   ','1/24 ***','1/24號','1/25 週日 14:00 開會','1/24-1/20 寒訓','3/1-2/20 寒訓','1/24 7:00 PM 聚餐','1/24 7:00-9:00 PM 聚餐','1/24 7:00pm 聚餐','1/24 18:00-24:00 場布','1/24 14:00-16點 開會','1/24 14:00-1/26 營隊',
  '3/4月 選舉籌備','2/3 出席、1/2 同意','5/8人已回覆','3/12 人已交','3/4樓 借教室','2/3年級 說明會','5/6節 借教室','1/24，25 營隊','1/24(日),25(一) 營隊','1/24&25 營隊','12/31；1/1 休館','1/24改1/31 開會','1/24→1/31 開會','1/24延到1/31 開會'];
r=await P(NO);const yes=NO.filter((x,i)=>r[i]);ok(!yes.length,`不該轉的 ${NO.length} 種都不轉${yes.length?'；轉了：'+yes.map(x=>x+' → '+r[NO.indexOf(x)]).join('；'):''}`);
/* 沒寫年份：不同時候打同一個日期 */
{const Y=[['2026-12-30',12,31,'2026-12-31'],['2026-12-30',1,1,'2027-01-01'],['2026-12-30',9,15,'2026-09-15'],['2026-12-30',3,8,'2027-03-08'],['2027-05-10',9,15,'2027-09-15'],['2027-05-10',12,10,'2026-12-10'],['2027-06-20',7,31,'2027-07-31'],['2027-08-05',7,20,'2027-07-20'],['2027-08-05',3,8,'2028-03-08'],['2027-01-02',12,31,'2026-12-31'],['2027-02-01',2,29,'2028-02-29']],no=[];
for(const [d,m,x,want] of Y){await p.context().clock.setFixedTime(new Date(d+'T14:00:00+08:00'));const g=await p.evaluate(([m,d])=>StoreMap.leadYear({m,d},today()),[m,x]);if(g!==want)no.push(`${d} 打 ${m}/${x} → ${g}（要 ${want}）`)}
await p.context().clock.setFixedTime(NOW);ok(!no.length,`沒寫年份：${Y.length} 種都是對的那一年${no.length?'；不對：'+no.join('；'):''}`)}
/* 上次存到一半留下的那一筆（一行帶日期的字、時間另外一列）：一樣的接著用、那一列多寫的留著；改成不一樣的不動它，另外加一筆 */
{const g=await p.evaluate(()=>{const was=kp;kp={};const out=[{},{label:'教育日活動',start:'2027-01-24T09:30',place:'圖書館'},{label:'改名了'},{start:'2027-01-25'}].map(o=>{const ev={id:'e',blocks:[{id:'L0',text:'2027/01/24 教育日',check:null,timeId:null}],times:[{id:'te_L0',label:'教育日',start:'2027-01-24',end:'',place:'',toIssue:false,...o}]};dtTurn(ev,()=>true);const b=ev.blocks[0];return `${b.text}${b.timeId==='te_L0'?'':'（另一筆）'} `+ev.times.map(t=>`${t.start.slice(5)} ${t.label}${t.place}`).join('、')});kp=was;return out});
  ok(g.join('｜')==='教育日 01-24 教育日｜教育日活動 01-24T09:30 教育日活動圖書館｜教育日（另一筆） 01-24 改名了、01-24 教育日｜教育日（另一筆） 01-25 教育日、01-24 教育日','接著上次存到一半的：'+g.join('｜'))}

/* ===== 手機：打一行按 Enter ===== */
await open(p,'a2');await edit(p);
await p.keyboard.type('01/24 國際教育日');await T(100);
ok((await lines(p,'a2')).join()==='01/24 國際教育日','還在打的那一行不變');
await p.keyboard.press('Enter');await T(500);
let L=await lines(p,'a2'),k=await caret(p);
ok(L.join()==='2027-01-24|國際教育日,'&&k&&k.v==='','按 Enter：變成時間行，游標在下面的空行 '+JSON.stringify([L,k]));
ok(await st(p)==='已變成時間標記'&&await p.isVisible(undo),'卡片下面寫「已變成時間標記」、有「復原」');
ok(await p.$eval('.lc-ed .ln.tm .tx',e=>e.value)==='國際教育日'&&/01\/24/.test(await p.$eval('.lc-ed .ln.tm .tmc',e=>e.textContent)),'時間行的字是「國際教育日」、時間膠囊 01/24');
await shot(p,'mob_typed');
await p.keyboard.type('2月 開學');await p.keyboard.press('Enter');await p.keyboard.type('02/20 社會正義日');await p.keyboard.press('Enter');await p.keyboard.type('買布條');await T(400);
L=await lines(p,'a2');ok(L.join()==='2027-01-24|國際教育日,2月 開學,2027-02-20|社會正義日,買布條','接著打：只有月份的留著，下一個日期照樣轉 '+L.join());
await p.click(undo);await T(500);L=await lines(p,'a2');
ok(L.join()==='2027-01-24|國際教育日,2月 開學,02/20 社會正義日,買布條'&&!(await p.$(undo)),'復原：只有剛剛那一行變回打的字 '+L.join());
k=await caret(p);ok(k&&k.v.split('\n')[k.i]==='買布條','復原後游標還在原來那一行 '+JSON.stringify(k));
await p.keyboard.press('Enter');await p.keyboard.type('1/5 交報告');await T(200);
ok((await lines(p,'a2'))[2]==='02/20 社會正義日','復原過的那一行再按 Enter 也不轉');
/* 離開：最後一行還沒按 Enter 也轉；復原過的不轉 */
await p.goBack();await T(1800);
L=await lines(p,'a2');ok(L.join()==='2027-01-24|國際教育日,2月 開學,02/20 社會正義日,買布條,2027-01-05|交報告','離開時轉還沒按 Enter 的那一行 '+L.join());
ok(!(await p.evaluate(()=>editing))&&/已變成時間標記/.test(await p.evaluate(()=>document.querySelector('#toast')?.textContent||'')),'手機離開後跳一句「已變成時間標記」');
{const R=S.remote().events.find(e=>e.id==='a2');ok(R.times.length===2&&R.blocks.filter(b=>b.timeId).length===2&&R.times.every(t=>R.blocks.some(b=>b.timeId===t.id&&b.text===t.label)),'存上去的資料：2 筆時間、都連著自己的行')}

/* 再打開那張卡片：還有「復原」，按了只有離開時轉的那一行變回字 */
await open(p,'a2');ok(await st(p)==='已儲存，已變成時間標記'&&await p.isVisible(undo),'手機再打開：還看得到「復原」');
await p.click(undo);await T(1500);L=await lines(p,'a2');ok(L.join()==='2027-01-24|國際教育日,2月 開學,02/20 社會正義日,買布條,1/5 交報告'&&!(await p.evaluate(()=>editing)),'手機復原：那一行變回字 '+L.join());
await p.goBack();await T(900);await open(p,'a2');ok(await st(p)!=='已儲存，已變成時間標記','復原過就沒有那一句了');await p.goBack();await T(900);

/* ===== 注音組字中不轉 ===== */
const cdp=await p.context().newCDPSession(p);
await open(p,'a2');await edit(p,3);await p.keyboard.press('End');await p.keyboard.press('Enter');await p.keyboard.type('3/8 ');
await cdp.send('Input.imeSetComposition',{selectionStart:2,selectionEnd:2,text:'ㄈㄨˋ'});await T(150);
ok((await lines(p,'a2')).some(x=>/^3\/8/.test(x)),'組字中沒有變');
await cdp.send('Input.insertText',{text:'婦女節'});await T(150);ok((await lines(p,'a2')).includes('3/8 婦女節'),'選好字也還沒變（還沒按 Enter）');
await p.keyboard.press('Enter');await T(400);ok((await lines(p,'a2')).includes('2027-03-08|婦女節'),'按 Enter 才變');
await p.goBack();await T(1600);

/* ===== 截圖那份清單 ===== */
await open(p,'a1');await shot(p,'mob_list_before');await edit(p,6);
await p.keyboard.press('End');await p.keyboard.type('典禮');await T(300);
ok((await lines(p,'a1')).filter(x=>/\|/.test(x)).length===0,'改別的字：以前打好的行不會自己變');
await p.click('.lc-ed [data-lctool="time"]');await T(900);
L=await lines(p,'a1');
ok(L.join()===['10/10 國慶／心理健康日','11/06 野草莓學運','11/17 國際學生日','12/03 身心障礙者日','12/10 世界人權日','2027-01-24|國際教育日','2月 開學典禮','2027-02-20|社會正義日','2027-02-28|和平紀念日','2027-03-08|國際婦女節','2027-03-16|野百合學運','2027-03-18|太陽花學運','4月 選舉','2027-04-07|臺灣言論自由日／鄭南榕紀念日'].join(),'按時鐘：7 行一次轉，過去的、只有月份的留著 '+L.join('、'));
ok(await st(p)==='7 行變成時間標記，過去的日期不變','寫「'+await st(p)+'」');await shot(p,'mob_list_after');
await p.click(undo);await T(500);ok((await lines(p,'a1')).join()===LIST.join().replace('2月 開學','2月 開學典禮'),'復原：整份變回來');
await p.click('.lc-ed [data-lctool="time"]');await T(700);ok(!(await lines(p,'a1')).some(x=>x.startsWith('2027-01'))&&await p.isVisible('.lc-ed .te, .lc-ed .te-list, .lc-ed [data-teiss]').catch(()=>false)||await p.evaluate(()=>lvPane)==='time','復原後再按時鐘：沒有可轉的，照舊打開時間頁');
await shot(p,'mob_timepage');
ok(!p.errs.filter(x=>!/404|Failed to load/.test(x)).length,'手機沒有程式錯誤 '+p.errs.filter(x=>!/404|Failed to load/.test(x)).join('；'));
await S.b.close();

/* ===== 電腦 ===== */
const D=await start(1366,850,false),q=D.p;
await open(q,'a3');await q.locator('#evDetail .lns [data-kpgo], #evDetail .lns .tx').first().click();await T(500);
await q.keyboard.press('End');await q.keyboard.press('Enter');await q.keyboard.type('1/8 交企劃');await q.keyboard.press('Enter');await T(500);
L=await lines(q,'a3');k=await caret(q);
ok(L.join()==='[ ]借桌椅,2027-01-08|交企劃,[ ],[x]已訂便當'&&k&&k.v==='','核取行按 Enter：變成時間行、下面新的核取行、游標在上面 '+JSON.stringify([L,k]));
await q.keyboard.press('Backspace');await T(300);
await q.mouse.click(300,20);await T(1500);
ok(!(await q.evaluate(()=>editing))&&(await lines(q,'a3')).join()==='[ ]借桌椅,2027-01-08|交企劃,[x]已訂便當','點外面存好 '+(await lines(q,'a3')).join());
/* 游標：按時鐘、復原之後都留在原來那一行的同一個字；剛轉完按 Ctrl+Z＝復原；勾過的留著；剛轉的那一行刪掉就不再寫「復原」 */
const paste=t=>q.evaluate(t=>{const a=document.activeElement;a.setRangeText(t,0,a.value.length,'end');a.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertFromPaste'}))},t);   /* 全選貼上 */
const cr=()=>q.evaluate(()=>{const c=kpCaret();return c?state.events.find(e=>e.id===kp.id).blocks.find(b=>b.id===c.id).text.slice(0,c.x)+'^':document.activeElement.tagName});
await open(q,'a2');await edit(q);await q.keyboard.press('Control+a');await q.evaluate(()=>document.execCommand('insertText',false,'說明\n1/24 國際教育日\n買布條'));await T(300);
if(await q.$(undo)){await q.click(undo);await T(300)}
await q.evaluate(()=>{kp.keep=null;kpFocus(state.events.find(e=>e.id==='a2').blocks[2].id,2)});await q.click('.lc-ed [data-lctool="time"]');await T(400);
ok((await lines(q,'a2')).join()==='說明,2027-01-24|國際教育日,買布條'&&await cr()==='買布^','按時鐘：游標還在「買布^條」 '+await cr());
await q.evaluate(()=>kpFocus(state.events.find(e=>e.id==='a2').blocks[1].id,2));await q.click(undo);await T(400);ok(await cr()==='1/24 國際^','復原：游標還在同一個字 '+await cr());
await q.evaluate(()=>{kp.keep=null});await q.click('.lc-ed [data-lctool="time"]');await T(400);ok(await cr()==='國際^'&&(await lines(q,'a2'))[1]==='2027-01-24|國際教育日','游標那一行自己轉：扣掉日期那幾個字 '+await cr());
await q.keyboard.press('Control+z');await T(400);ok((await lines(q,'a2'))[1]==='1/24 國際教育日'&&await cr()==='1/24 國際^','剛轉完按 Ctrl+Z：變回字');
/* 復原過的那一行：上面插一行、自己改幾個字都還認得；整行換成別的日期就照樣轉 */
await q.keyboard.press('Home');await q.keyboard.type('準備');await q.keyboard.press('Enter');await T(300);ok((await lines(q,'a2')).join()==='說明,準備,1/24 國際教育日,買布條'&&!(await q.$(undo)),'上面插一行：復原過的還是字 '+(await lines(q,'a2')).join());
await paste('2/20 社會正義日\n2/28 和平紀念日\n3/8 國際婦女節\n尾巴');await T(400);
ok((await lines(q,'a2')).join()==='2027-02-20|社會正義日,2027-02-28|和平紀念日,2027-03-08|國際婦女節,尾巴','全選貼上一樣多行：三行都轉 '+(await lines(q,'a2')).join());
{const id=await q.evaluate(()=>state.events.find(e=>e.id==='a2').blocks[0].id);await q.click(`.lc-ed [data-kpck="${id}"]`);await T(300);await q.click(undo);await T(400);L=await lines(q,'a2');ok(L[0]==='2/20 社會正義日','復原三行 '+L.join())}
await q.evaluate(()=>kpFocus(state.events.find(e=>e.id==='a2').blocks[0].id));await paste('說明\n4/8 交件\n尾巴');await T(400);{const id=await q.evaluate(()=>state.events.find(e=>e.id==='a2').blocks[1].id);await q.click(`.lc-ed .ln[data-blk="${id}"] .tx`);await T(200);
 await q.click(`.lc-ed .ln[data-blk="${id}"] [data-kpdel]`);await T(400);ok(!(await q.$(undo))&&await st(q)==='','剛轉的那一行刪掉：不再寫「復原」 '+(await lines(q,'a2')).join())}
await q.mouse.click(300,20);await T(1500);await q.click('#events .cp[data-cp="a2"]');await T(700);
/* 貼上好幾行 */
await open(q,'a2');await edit(q);await q.keyboard.press('Control+a');
await q.evaluate(()=>{const a=document.activeElement;document.execCommand('insertText',false,'說明\n12/28 已送公文\n1/6 開會\n1/2 的人沒交\n1/7 交件')});await T(600);
L=await lines(q,'a2');k=await caret(q);ok(L.join()==='說明,12/28 已送公文,2027-01-06|開會,1/2 的人沒交,1/7 交件'&&k&&k.v.endsWith('1/7 交件')&&k.at===k.v.length,'貼上五行：游標那一行先不動，其他的轉 '+JSON.stringify([L,k]));
await q.mouse.click(300,20);await T(1600);
ok((await lines(q,'a2'))[4]==='2027-01-07|交件'&&/^已儲存，已變成時間標記$/.test(await st(q))&&await q.isVisible(undo),'點外面：最後一行也轉，寫「'+await st(q)+'」');await shot(q,'desk_saved');
await q.click(undo);await T(1600);
L=await lines(q,'a2');ok(L.join()==='說明,12/28 已送公文,2027-01-06|開會,1/2 的人沒交,1/7 交件'&&!(await q.evaluate(()=>editing)),'存好後復原：只有離開時轉的那一行變回字，打的內容都在 '+L.join());
/* 第一次沒存成、第二次才存好：照樣說、照樣可以復原；復原那一次沒存成，再離開也不會又轉回去 */
await open(q,'a3');await q.locator('#evDetail .lns .tx').first().click();await T(500);await q.keyboard.press('End');await q.keyboard.press('Enter');await q.keyboard.type('1/11 交件');
await q.evaluate(()=>{window.__ps=prepareSave;prepareSave=async()=>false});await q.mouse.click(300,20);await T(900);
const f1=[await q.evaluate(()=>editing),await st(q),!!(await q.$(undo))];await q.evaluate(()=>{prepareSave=window.__ps});await q.mouse.click(300,20);await T(1600);
ok(f1[0]&&/^儲存失敗/.test(f1[1])&&!f1[2]&&await st(q)==='已儲存，已變成時間標記'&&await q.isVisible(undo),'沒存成再存一次：照樣寫「'+await st(q)+'」、有復原');
await q.evaluate(()=>{prepareSave=async()=>false});await q.click(undo);await T(900);await q.evaluate(()=>{prepareSave=window.__ps});await q.mouse.click(300,20);await T(1600);
L=await lines(q,'a3');ok(!(await q.evaluate(()=>editing))&&L.includes('[ ]1/11 交件'),'復原時沒存成、再離開：還是變回來的字 '+L.join());
/* 打到一半直接點別張：那句話改用提示說 */
await q.locator('#evDetail .lns .tx').first().click();await T(500);await q.keyboard.press('End');await q.keyboard.press('Enter');await q.keyboard.type('1/12 送件');await q.click('#events .cp[data-cp="a4"]');await T(1500);
ok(await q.evaluate(()=>lvOpen)==='a4'&&(await lines(q,'a3')).includes('2027-01-12|送件')&&/已變成時間標記/.test(await q.evaluate(()=>document.querySelector('#toast')?.textContent||'')),'直接點別張：轉好、存好，跳一句提示');
/* 50 行上限 */
await edit(q,0);await q.keyboard.press('Control+End');await q.keyboard.press('Enter');await q.keyboard.type('1/9 第49');await q.keyboard.press('Enter');await T(300);await q.keyboard.type('1/10 第50');await q.keyboard.press('Enter');await T(300);
L=await lines(q,'a4');console.log('     50 行',L.length,L.slice(-3).join('、'),await st(q));
ok(L.length<=50&&L[48]==='2027-01-09|第49','50 行上限照舊，多的不會長出來');
/* 名稱超過 500 字：時間標記存不進去，維持文字 */
await q.click('#events .cp[data-cp="a2"]');await T(1500);await edit(q,0);await q.keyboard.press('Control+End');{const long='1/24 '+'長'.repeat(520);await q.evaluate(t=>document.execCommand('insertText',false,'\n'+t+'\n完'),long);await T(500);L=await lines(q,'a2');ok(L.includes(long),'名稱超過 500 字：維持文字')}
ok(!q.errs.filter(x=>!/404|Failed to load/.test(x)).length,'電腦沒有程式錯誤 '+q.errs.filter(x=>!/404|Failed to load/.test(x)).join('；'));
await D.S.b.close();fs.unlinkSync(file);
console.log(bad?`\n${bad} 項不對`:'\n全部通過');process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
