/* wr1：在每週報告裡打字＝建立、改卡片（2026-12-28；week.js「在報告裡打字」段、weekly.js 的 row.ed、board.css「每週報告」段的 .wr-e）。
   模擬器版（emu.js：真的登入、真的寫入、動畫開著）。
   桌面 1366：空白的一行打完按 Enter＝左邊多一張卡片、中間打開、游標留在空白行；完成事項的空白行建立的是已完成的卡片；改一行＝卡片名稱跟著變（清單、中間同步）；清空＝不改；
     注音選字中的 Enter 不送出；打到一半點別的膠囊、點空白處、換分頁、換週、回首頁都不會丟；卡片編輯中再到報告打字，兩邊都存；貼上多行接成一行、HTML 照字面；
     「標題：項目」只有項目能改；完成的卡片「沒有說明」點一下就能寫，存好後卡片不收起來；斷線時打到一半的字留著，連上後存得進去；別人同時改別張不互相蓋掉。
   手機 412：報告拉上來也能連續打，鍵盤開著時正在打的那一行看得到；系統返回不丟字；點一行＝打開卡片。
   沒登入、過去的週：沒有可以打字的地方。複製出去的文字格式不變。截圖到 SHOTS（預設不存） */
const {start,score,sleep,until}=require('./emu.js');const {ok,done}=score();
const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/wr1_${n}.png`})};
const E=(k,h='#wkPane')=>`${h} .wr-e[data-wre="${k}"]`;
const has=(p,n)=>p.evaluate(n=>{const e=state.events.find(x=>x.name===n);return e?{id:e.id,done:!!e.doneAt,rep:!!e.report,desc:e.desc,n:e.blocks.length}:null},n);
const cur=p=>p.evaluate(()=>{const c=lcCur(),e=c&&state.events.find(x=>x.id===c[1]);return e?e.name:''});
const typing=p=>p.evaluate(()=>{const a=document.activeElement;return a.matches('.wr-e')?a.dataset.wre+'|'+a.textContent:''});
const idle=p=>p.waitForFunction(()=>!wrD.size&&!editing);
(async()=>{const s=await start({seed:true});
const srv=async t=>{let r=[];await s.admin(async d=>{r=(await d.collection('cards').where('title','==',t).get()).docs.map(x=>x.data())});return r[0]||null};
const saved=(t,f=()=>true)=>until(async()=>{const c=await srv(t);return c&&f(c)?c:null});
const desk=async()=>{const p=await s.open({dept:'rights',role:'editor',w:1366,h:850});await p.waitForSelector(E('+rep'));
  const first=await p.evaluate(()=>state.events.filter(e=>!e.doneAt&&reportOn(e)).map(e=>e.name));
  /* 建立 */
  await p.click(E('+rep'));await p.keyboard.type('借用體育館');await shot(p,'typing');await p.keyboard.press('Enter');await p.waitForFunction(()=>lcCur());await sleep(500);
  let c=await has(p,'借用體育館');
  ok(c&&!c.done&&c.rep&&await p.$$eval('#events .cp b',x=>x.some(e=>e.textContent==='借用體育館')),'工作回報打一行按 Enter：左邊多一張有「報告」的卡片');
  ok(await cur(p)==='借用體育館'&&await typing(p)==='+rep|','中間打開剛建立的那一張，游標留在空白的一行可以接著打');await shot(p,'made');
  await p.keyboard.type('第二件');await p.keyboard.press('Enter');await p.waitForFunction(()=>state.events.some(e=>e.name==='第二件'));
  await p.click(E('+done'));await p.keyboard.type('辦完迎新');await p.keyboard.press('Enter');await p.waitForFunction(()=>dnOpen);await sleep(500);
  c=await has(p,'辦完迎新');ok(c&&c.done&&await cur(p)==='辦完迎新','完成事項打一行：建立的是已完成的卡片，中間打開它');
  const tx=await p.evaluate(()=>weekLive().text);
  ok(tx.split('\n').slice(1).join('\n')===`    （一）完成事項\n        1. 辦完迎新\n    （二）週例行政工作回報\n    說 明：本週行政工作相關執行狀況如下：\n`+[...first,'借用體育館','第二件'].map((x,i)=>`        ${i+1}. ${x}`).join('\n'),'複製出去的文字格式不變，新的在該在的位置');
  /* 完成的卡片：一點就寫說明 */
  await p.click('#evDetail .ln-empty');await p.waitForSelector('#evDetail textarea[data-e="desc"]');await p.keyboard.type('來了兩百人');await p.click('#evDetail [data-edsave]');await idle(p);await sleep(700);
  ok((await has(p,'辦完迎新')).desc==='來了兩百人'&&await cur(p)==='辦完迎新','完成的卡片點「沒有說明」直接寫，存好後卡片還開著');
  ok(!!(await saved('辦完迎新',c=>c.state==='done'&&c.blocks.text[0]==='來了兩百人'))&&!!(await saved('借用體育館',c=>c.report&&c.state==='open')),'都寫進資料庫了');
  /* 完成的卡片寫到一半，直接到報告打下一件 */
  await p.click('#evDetail [data-edit]');await p.waitForFunction(()=>editing);await p.click('#evDetail [data-ifpen="desc"]');await p.keyboard.press('End');await p.keyboard.type('以上');
  await p.click(E('+done'));await p.keyboard.type('歸還場地');await p.keyboard.press('Enter');await p.waitForFunction(()=>state.events.some(e=>e.name==='歸還場地'));await sleep(700);
  ok((await has(p,'辦完迎新')).desc==='來了兩百人以上'&&await cur(p)==='歸還場地'&&await typing(p)==='+done|','完成的卡片寫到一半、直接到報告打下一件：兩邊都存，游標還在空白的一行');
  /* 改一行 */
  await p.locator('#wkPane .wr-e',{hasText:'借用體育館'}).click();await p.waitForFunction(()=>lvOpen);await sleep(500);await p.keyboard.press('End');await p.keyboard.type('（週五）');
  ok(await cur(p)==='借用體育館'&&await p.$eval('#evDetail .lc:not(.lc-ghost) .lc-title',e=>e.textContent)==='借用體育館（週五）'&&await p.$$eval('#events .cp b',x=>x.some(e=>e.textContent==='借用體育館（週五）')),'改報告的一行：打開那張卡片，清單與中間的名稱跟著打的字變');
  await shot(p,'edit');await p.keyboard.press('Enter');await idle(p);ok(!!(await saved('借用體育館（週五）'))&&!(await srv('借用體育館')),'改的是同一張卡片，不是多一張');
  await p.locator('#wkPane .wr-e',{hasText:'第二件'}).click();await sleep(400);await p.keyboard.press('Control+A');await p.keyboard.press('Delete');await p.keyboard.press('Enter');await sleep(600);
  ok(!!(await has(p,'第二件'))&&await p.$$eval('#wkPane .wr-e',x=>x.some(e=>e.textContent==='第二件')),'清空一行＝不改，原本的字回來');
  /* 注音 */
  const cdp=await p.ctx.newCDPSession(p);await p.click(E('+rep'));
  await cdp.send('Input.imeSetComposition',{text:'ㄅㄢ',selectionStart:2,selectionEnd:2});await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:229});await sleep(300);
  ok(await typing(p)==='+rep|ㄅㄢ'&&!(await has(p,'ㄅㄢ')),'注音選字中按 Enter 不送出');
  await cdp.send('Input.insertText',{text:'辦活動'});await p.keyboard.press('Enter');await p.waitForFunction(()=>state.events.some(e=>e.name==='辦活動'));await sleep(700);
  /* 卡片編輯中再到報告打字 */
  await p.click('#evDetail .ln-empty');await p.waitForFunction(()=>kp);await sleep(300);await p.keyboard.type('卡片裡的內容');await p.click(E('+rep'));await p.keyboard.type('編輯中又打');await p.keyboard.press('Enter');await p.waitForFunction(()=>state.events.some(e=>e.name==='編輯中又打'));await sleep(700);
  ok((await has(p,'辦活動')).desc==='卡片裡的內容'&&await cur(p)==='編輯中又打','卡片編輯中到報告打字：卡片的內容與新的一行都存');
  /* 打到一半去別的地方 */
  await p.click(E('+rep'));await p.keyboard.type('點膠囊前');await p.locator('#events .cp',{hasText:first[0]}).first().click();await sleep(800);
  ok(!!(await has(p,'點膠囊前'))&&await cur(p)===first[0],'打到一半點別的膠囊：存好，那一下照樣打開別張');
  await p.click(E('+done'));await p.keyboard.type('點空白前');await p.mouse.click(660,838);await sleep(900);ok((await has(p,'點空白前'))?.done&&await cur(p)==='點空白前','打到一半點空白處：存好並打開新的那一張');
  await p.click(E('+rep'));await p.keyboard.type('換週前');await p.click('#wkPane [data-wrstep="1"]');await sleep(800);ok(!!(await has(p,'換週前'))&&!(await p.$('#wkPane .wr-e')),'打到一半換週：存好；過去的週不能打字');
  await p.click('#wkPane [data-wrstep="-1"]');await p.waitForSelector(E('+rep'));await sleep(500);
  await p.click(E('+rep'));await p.keyboard.type('換頁前');await p.click('#tabbar [data-tab="progress"]');await sleep(900);ok(!!(await has(p,'換頁前'))&&await p.evaluate(()=>curSec)==='progress','打到一半換分頁：存好才換');
  await p.click('#tabbar [data-tab="live"]');await sleep(900);
  /* 貼上、HTML、Tab */
  await p.click(E('+rep'));await p.evaluate(()=>{const d=new DataTransfer();d.setData('text/plain','第一行\n第二行 <i onclick=1>壞</i>');document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))});await p.keyboard.press('Tab');await sleep(900);
  ok(!!(await has(p,'第一行 第二行 <i onclick=1>壞</i>'))&&!(await p.$('#wkPane .wr-e i,#events .cp b i')),'貼上多行接成一行；HTML 照字面；按 Tab 離開也會存');
  /* 標題：項目 */
  const it=await p.evaluate(()=>{const e=state.events.find(x=>x.name==='辦活動');const r={src:e,ed:[e.name+'：','卡片裡的內容','',e.blocks[0].id],t:e.name+'：卡片裡的內容',no:'1. ',lv:2,key:'x'};
    const d=document.createElement('div');d.innerHTML=wkRowsHTML([r],'',2);return [d.querySelector('.wr-l .wr-x').textContent,d.querySelector('.wr-l:not(.new) .wr-e').textContent]});
  ok(it[0]==='辦活動：卡片裡的內容'&&it[1]==='卡片裡的內容','「標題：項目」的一行：只有項目能改');
  /* 斷線 */
  await p.click(E('+rep'));await p.keyboard.type('斷線前打的');await p.ctx.setOffline(true);await sleep(1500);
  ok(await typing(p)==='+rep|斷線前打的','打到一半斷線：字還在');await p.ctx.setOffline(false);await p.waitForFunction(()=>canEdit());await p.keyboard.type('、連上後');await p.keyboard.press('Enter');
  ok(!!(await saved('斷線前打的、連上後')),'連上後存得進去');
  /* 別人同時改別張；回首頁 */
  await p.click(E('+done'));await p.keyboard.type('回首頁前');
  await s.admin(async d=>{const x=(await d.collection('cards').where('title','==',first[1]).get()).docs[0];await x.ref.update({title:first[1]+'（別人改）',version:x.data().version+1,updatedAt:s.TS.now()})});await sleep(900);
  ok(await typing(p)==='+done|回首頁前','別人同時改了別張：正在打的字不動');
  await p.locator('.dhead a,.dhead button').first().click();await p.waitForURL(/home\.html/);
  ok(!!(await saved('回首頁前',c=>c.state==='done'))&&!!(await srv(first[1]+'（別人改）')),'打到一半回首頁：存好才走，別人改的也在');
  ok(!p.errs.length,'桌面沒有例外 '+p.errs.join())};
const phone=async()=>{const p=await s.open({dept:'works',role:'editor',w:412,h:915,touch:true}),W='#wkSheet';await p.waitForSelector('#wkBar:not([hidden])');await sleep(600);
  const kb=n=>p.evaluate(n=>{const v=visualViewport,H=innerHeight-n;Object.defineProperty(v,'height',{configurable:true,get:()=>H});v.dispatchEvent(new Event('resize'))},n).then(()=>sleep(900));
  await p.tap('#wkBar');await sleep(800);await p.tap(E('+rep',W));await kb(330);
  for(let i=1;i<=9;i++){await p.keyboard.type('手機第'+i+'件');await p.keyboard.press('Enter');await p.waitForFunction(n=>state.events.some(e=>e.name===n),'手機第'+i+'件')}
  await sleep(700);await shot(p,'phone_kb');
  const see=await p.evaluate(()=>{const r=document.activeElement.getBoundingClientRect(),b=document.querySelector('#wkSheet .ws-box').getBoundingClientRect();return {r:[r.top,r.bottom],b:[b.top,b.bottom],h:visualViewport.height}});
  ok(await typing(p)==='+rep|'&&!(await p.evaluate(()=>lcCur()))&&see.r[1]<see.b[1]-8&&see.r[0]>see.b[0]&&see.b[1]<=see.h+1,'手機連打九行：留在報告裡，正在打的那一行在鍵盤上面看得到 '+JSON.stringify(see));
  await p.keyboard.type('返回前');await p.goBack();await sleep(900);await kb(0);ok(!!(await has(p,'返回前'))&&!(await p.evaluate(()=>wsOn)),'打到一半按系統返回：報告收起，字存好了');
  await p.tap('#wkBar');await sleep(800);await p.locator(W+' .wr-l',{hasText:'返回前'}).tap();await sleep(900);ok(await cur(p)==='返回前'&&!!(await p.$('#lcFull')),'手機點報告的一行：打開那張卡片');
  ok(!!(await saved('手機第9件'))&&!!(await saved('返回前')),'手機打的都寫進資料庫');ok(!p.errs.length,'手機沒有例外 '+p.errs.join())};
const guest=async()=>{const p=await s.open({dept:'rights',w:1366,h:850});await sleep(1500);ok(!!(await p.$('#wkPane .wr-l'))&&!(await p.$('#wkPane .wr-e'))&&!(await p.$('.wr-l.new')),'沒登入：看得到報告，沒有可以打字的地方')};
await Promise.all([desk,phone,guest].map(f=>f().catch(e=>ok(false,f.name+' 中斷：'+e.message.split('\n').slice(0,4).join(' ')))));
await s.close();done()})().catch(e=>{console.error(e);process.exit(1)});
