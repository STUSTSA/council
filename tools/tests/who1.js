/* who1：即時回報的專員（負責人）標籤（2026-12-25；live.js 的 whoRow／whoPick／lcWhoHTML，board.css「即時回報」段的 .who-r）。
   github 模式，資料寫在這支裡（成員四位、七張進行中的卡片），頁面時間固定在 2026-12-25。
   清單上面一排名字：全部＋每個人與件數、自己排第一；點一個＝只列他負責的、報告裡別人的那幾行變淡；再點一次＝全部；選著人時新增的卡片直接標他；
   膠囊寫第一個人（多的 +N）；卡片第三排的名字也能點；還沒標的卡片有一顆「專員」，點了直接去標，勾完上面的件數當下跟著變；
   選著的人做完了（或改成別人）自動回到全部；沒有人標專員時整排不出現；50 個字的名字不撐出畫面；名字裡的 HTML 照字面；沒登入（唯讀）也能點人看。
   桌面 1366、手機 390。截圖到 SHOTS（預設不存） */
const c=require('./common'),fs=require('fs'),os=require('os'),path=require('path');
const NOW=new Date('2026-12-25T19:30:00+08:00'),LONG='很長的名字'.repeat(10),X='<i onclick=1>壞</i>';
const ev=(id,name,staff,o={})=>({id,name,desc:'',createdAt:'2026-12-10',touchedAt:'2026-12-24T10:00',staff,...o});
const DATA={schemaVersion:10,id:'board-main',title:'權益部工作進度',savedAt:'2026-12-25 10:00',range:{start:'2026-09-01',end:'2027-01-31'},yearLabel:'115學年',termStart:'2026-09-07',issues:[],weeks:[],
  events:[ev('a1','攤位擺設',['m1'],{report:true,reportAt:'2026-12-24 10:00'}),ev('a2','禮盒訂購',['m2','m1'],{report:true,reportAt:'2026-12-24 10:00'}),ev('a3','果汁機',['m1']),ev('a4','倉庫盤點',['m3']),ev('a5','健康講座',[]),ev('a6','宣傳貼文',['m2']),
    ev('d1','海報印刷',['m2'],{doneAt:'2026-12-23',touchedAt:'2026-12-23T08:00'})]};
const file=path.join(os.tmpdir(),`who1-${process.pid}.json`);fs.writeFileSync(file,JSON.stringify(DATA));
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const T=ms=>new Promise(r=>setTimeout(r,ms)),shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/who1_${n}.png`})};
const row=p=>p.$$eval('#whoRow .who-b',x=>x.map(e=>e.textContent).join()),list=p=>p.$$eval('#events .cp b',x=>x.map(e=>e.textContent).join());
const run=async(w,h,touch)=>{const g=`${w} 寬：`,S=await c.setup(file),p=await S.mk(w,h,'light',touch);await p.context().clock.setFixedTime(NOW);await p.reload();await T(1600);
  await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});
  const tap=q=>touch?p.tap(q):p.click(q),wk=touch?'#wkSheet':'#wkPane',back=()=>touch?p.tap('#lcFull [data-lcback]'):p.keyboard.press('Escape');
  ok(!(await p.evaluate(()=>$('#whoRow').checkVisibility()))&&!/m1/.test(await p.$eval('#events',e=>e.textContent)),g+'讀不到名字的（沒有成員名單）：整排不出現，也不寫代號');
  /* 名單放進去（github 模式的成員在資料檔裡；這裡直接放，登入流程不是這支要測的） */
  const ppl=[['m1','小梨'],['m2','阿芒'],['m3','小柚']];
  await p.evaluate(m=>{state.members=m.map(([id,name])=>({id,name}));render()},ppl);await T(500);
  ok(await row(p)==='全部6,小柚1,小梨3,阿芒2',g+'一排名字與件數：'+await row(p));
  ok(await p.$$eval('#events .cp',x=>x.map(e=>e.querySelector('.cp-who')?.textContent||'-').join())==='小梨,阿芒+1,小梨,小柚,-,阿芒',g+'膠囊寫第一個人、多的寫 +N');
  /* 唯讀也能點人看 */
  await tap('#whoRow [data-who="阿芒"]');await T(600);
  ok(await list(p)==='禮盒訂購,宣傳貼文'&&await p.$eval('#whoRow [data-who="阿芒"]',e=>e.getAttribute('aria-pressed'))==='true',g+'沒登入：點阿芒，只列他負責的兩件');
  ok(!(await p.$('#events .cp-who')),g+'正在看一個人時，膠囊上不重複寫名字');
  if(touch){await tap('#wkBar');await T(700)}
  ok(await p.$$eval(wk+' .wr-l.lv2',x=>x.map(e=>e.querySelector('.wr-x').textContent+(e.classList.contains('dim')?'（淡）':'')).join())==='海報印刷,攤位擺設（淡）,禮盒訂購',g+'報告的內容不變，別人的那一行變淡');
  await shot(p,w+'_pick');if(touch){await p.goBack();await T(700)}
  await tap('#whoRow [data-who="阿芒"]');await T(500);ok(await p.$$eval('#events .cp',x=>x.length)===6&&(touch||!(await p.$(wk+' .wr-l.dim'))),g+'再點一次：回到全部');
  await p.evaluate(()=>{state.members=[];render()});await S.login(p);await p.evaluate(m=>{state.members.push(...m.map(([id,name])=>({id,name})));render()},ppl);await T(500);   /* 登入會重讀資料：名單再放一次（多了自己「王」） */
  const me=await p.evaluate(()=>{const m=meMember();state.events.find(e=>e.id==='a5').staff=[m.id];render();return m.name});await T(300);
  ok(await row(p)===`全部6,${me}1,小柚1,小梨3,阿芒2`,g+'自己排在最前面：'+await row(p));
  await p.evaluate(()=>{state.events.find(e=>e.id==='a5').staff=[];render()});await T(300);
  /* 還沒標的卡片 → 專員 → 勾 */
  await tap('#events .cp[data-cp="a5"]');await T(800);await tap('.lc:not(.lc-ghost) .lc-tag.who.add');await T(800);
  ok(await p.$eval('.pg-ppl h4',e=>e.textContent)==='專員',g+'還沒標的卡片：點「專員」直接到勾人的那一頁');
  await tap('.pg-ppl .chip:has-text("小柚")');await T(500);
  ok(await p.$$eval('.lc:not(.lc-ghost) .lc-meta .who',x=>x.map(e=>e.textContent).join())==='小柚',g+'勾了小柚：卡片第三排馬上有名字');
  if(!touch)ok(/小柚2/.test(await row(p)),g+'上面那一排的件數當下跟著變');
  await shot(p,w+'_staff');
  if(touch)await back();else{await p.mouse.click(600,30)}
  await T(2800);await p.click('#dlg[open] [data-act=cancel]').catch(()=>{});await T(300);
  ok(S.remote().events.find(e=>e.id==='a5').staff.join()==='m3',g+'存進資料（staff 欄位，沒有新增欄位）');
  if(await p.evaluate(()=>!!lcCur())){await back();await T(800)}
  /* 卡片上的名字 */
  await tap('#events .cp[data-cp="a5"]');await T(900);await tap('.lc:not(.lc-ghost) .lc-tag.who[data-who="小柚"]');await T(900);
  ok(await list(p)==='倉庫盤點,健康講座'&&(touch?await p.evaluate(()=>!lcCur()):await p.evaluate(()=>lvOpen==='a5')),g+'卡片上點名字：清單只剩他負責的'+(touch?'（手機回到清單）':'（他的卡片留著）'));
  if(!touch){await tap('#whoRow [data-who="阿芒"]');await T(700);ok(await p.evaluate(()=>!lcCur()&&whoSel==='阿芒'),g+'換成別人：開著的卡片不是他的就收起來');await tap('#whoRow [data-who="小柚"]');await T(600)}
  /* 選著人時新增：直接標他 */
  await tap('#addEvent');await T(600);await tap('[data-fabadd="text"]');await T(1000);
  ok(await p.evaluate(()=>(state.events.find(e=>e.id===lvOpen)||{staff:[]}).staff.join())==='m3',g+'選著小柚時按＋：新卡片直接標小柚');
  await back();await T(900);ok(await p.evaluate(()=>!state.events.some(e=>e.name==='新的即時回報')),g+'什麼都沒寫就收起：不留空白卡片');
  if(await p.evaluate(()=>!!lcCur())){await back();await T(700)}
  /* 他負責的都做完：回到全部 */
  await p.evaluate(()=>{state.events.filter(e=>whoNames(e).includes('小柚')).forEach(e=>e.doneAt=today());render()});await T(500);
  ok(await p.evaluate(()=>whoSel===''&&!document.querySelector('#whoRow [data-who="小柚"]'))&&await p.$$eval('#events .cp',x=>x.length)===4,g+'他負責的都完成了：自動回到全部');
  /* 長名字、HTML */
  await p.evaluate(([L,X])=>{state.members.push({id:'mL',name:L},{id:'mX',name:X});state.events.find(e=>e.id==='a3').staff=['mL'];state.events.find(e=>e.id==='a6').staff=['mX'];render()},[LONG,X]);await T(500);
  const m=await p.evaluate(()=>{const r=q=>[...document.querySelectorAll(q)].map(e=>e.getBoundingClientRect()),cp=r('#events .cp'),wb=r('#whoRow .who-b'),t=[...document.querySelectorAll('#events .cp')].map(e=>{const n=e.querySelector('b').getBoundingClientRect(),q=e.getBoundingClientRect();return n.width>30&&[...e.children].every(c=>c.getBoundingClientRect().right<=q.right+.5)});
    return {sw:document.documentElement.scrollWidth<=innerWidth,cp:cp.every(x=>x.right<=innerWidth),wide:Math.round(Math.max(...wb.map(x=>x.width))),in:t.every(Boolean)}});
  ok(m.sw&&m.cp&&m.in&&m.wide<=w*.7,g+'50 個字的名字：膠囊名稱仍看得到、不撐出畫面、名字那一顆截短 '+JSON.stringify(m));
  ok((await row(p)).includes(X)&&!(await p.$('#whoRow i,#events .cp-who i i')),g+'名字裡的 HTML 照字面顯示');await shot(p,w+'_long');
  ok(!p.errs.filter(e=>!/404/.test(e)).length,g+'沒有錯誤 '+p.errs.join('|'));await S.b.close()};
await Promise.all([[1366,768,false],[390,780,true]].map(a=>run(...a).catch(e=>ok(false,`${a[0]} 例外 ${e.message} `+String(e.stack).split('\n').find(l=>/who1\.js/.test(l))))));
fs.unlinkSync(file);console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
