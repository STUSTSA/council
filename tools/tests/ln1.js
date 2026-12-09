/* ln1：卡片逐行內容的時間行依日期時間先後排（2026-12-09，DievE：日期順序很跳）。文字行留在原位、只在畫面排、存檔順序不變；編輯中 Enter 新的一行接在按的那一行下面。
   用 data_v5.json，固定 8300 埠；截圖 ln_sorted_desk.png、ln_sorted_mob.png */
const c=require('./common');
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const {b,mk,login}=await c.setup(__dirname+'/data_v5.json');
const seed=()=>{const ev=state.events.find(e=>!e.doneAt);
  ev.name='近期會議';
  const T=[['t1','2026-12-03T14:00','','115 年節約能源推動小組會議',true],['t2','2026-12-02T13:30','2026-12-02T15:30','115-1 教務會議開會',true],['t3','2026-12-23T15:00','','115 學年度第 1 學期第 2 次校務會議',false],['t4','2026-12-02T15:00','2026-12-02T16:00','圖書資訊諮詢委員會',false]];
  ev.times=T.map(([id,start,end,label])=>({id,start,end,label,place:'',toIssue:false}));
  ev.blocks=[{id:'bx',text:'開頭的說明',check:null,timeId:null},...T.map(([id,,, label,ck])=>({id:'b'+id,text:label,check:ck,timeId:id}))];
  ev.desc=StoreMap.descOf(ev.blocks);lvOpen=ev.id;render();return ev.id};
const order=sel=>`[...document.querySelectorAll('${sel} .lns>.ln')].map(x=>x.dataset.blk)`;
const want=['bx','bt2','bt4','bt1','bt3'];
const p=await mk(1366,900,'dark',false);await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});
await p.evaluate(()=>setSection('live',{instant:true}));await p.waitForTimeout(400);
const id=await p.evaluate(seed);await p.waitForTimeout(700);
let r=await p.evaluate(order('#evDetail'));
ok(JSON.stringify(r)===JSON.stringify(want),'檢視：文字行留第一行、時間行照日期時間排 '+JSON.stringify(r));
ok(await p.evaluate(()=>state.events.find(e=>e.id===lvOpen).blocks.map(b=>b.id).join())==='bx,bt1,bt2,bt3,bt4','存的順序不變');
await p.screenshot({path:'ln_sorted_desk.png'});
/* 編輯中也照時間排；在 12/02 15:00 那一行按 Enter，新的一行出現在它下面 */
await login(p);await p.evaluate(i=>{setSection('live',{instant:true});lvOpen=i;render()},id);await p.waitForTimeout(500);
await p.click('#evDetail .lc-title[data-kpgo]');await p.waitForTimeout(700);
r=await p.evaluate(order('#evDetail'));
ok(JSON.stringify(r)===JSON.stringify(want),'編輯中：同樣的順序 '+JSON.stringify(r));
await p.click('#evDetail [data-kptx="bt4"]');await p.keyboard.press('End');await p.keyboard.press('Enter');await p.waitForTimeout(400);
r=await p.evaluate(order('#evDetail'));
ok(r[3]&&!want.includes(r[3])&&r[2]==='bt4'&&r[4]==='bt1','Enter：新的一行在按的那一行下面 '+JSON.stringify(r));
const p2=await mk(390,844,'light',true);await p2.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});
await p2.evaluate(()=>setSection('live',{instant:true}));await p2.waitForTimeout(400);
await p2.evaluate(seed);await p2.waitForTimeout(800);
r=await p2.evaluate(order('#lcFull'));
ok(JSON.stringify(r)===JSON.stringify(want),'手機全螢幕卡片：同樣的順序 '+JSON.stringify(r));
await p2.screenshot({path:'ln_sorted_mob.png'});
await b.close();process.exit(bad?1:0)})();
