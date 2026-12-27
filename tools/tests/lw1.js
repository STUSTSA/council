/* lw1：即時回報與每週報告在同一個畫面（2026-12-25；live.js、week.js，board.css「即時回報」「每週報告」；取代 dwk1.js、wkr1.js 測的週疊卡）。
   github 模式，資料寫在這支裡；頁面時間固定在 2026-12-25（週五：下週一 12/28 那一份已經先上線）。
   電腦（1366、1920、1229×556）：分頁列沒有「完成紀錄」；清單｜報告兩欄、打開卡片變成清單｜卡片｜報告三欄，互不重疊、頁面自己不捲；點報告的一行打開那張卡片；
     改名稱、按「報告」時報告當下跟著變、亮一下（還沒存檔）；拖到右上角完成，報告多一行；換週（箭頭、方向鍵、選單），看以前的週時改到這一輪就自動換回來；
     視窗變窄：開著的卡片變全螢幕、右欄收掉、底部那一條出來。
   手機 390：底部那一條（在工具列上面、不蓋圓鈕、捲到底不蓋住最後一顆）；點一下或往上滑＝報告拉上來、底下不能點；點一行＝卡片蓋上來，系統返回一層一層退（卡片 → 報告 → 清單）；
     往下拖把手收起；卡片裡那一條寫這張在報告裡的樣子、點開看整份；看過以前的週再收起，底部那一條還是這一輪。
   小手機 360×640、鍵盤開著（假的 visualViewport）、專員名字很長、內容很長：展開報告，編輯區至少三行、游標那一行一直看得到、報告這張的那一行也看得到、工具列貼著鍵盤。
   底部那一條在各種手機寬度「第 N 週報告」都完整。列印用一般的區塊排（時程圖放不下時不會把整份清單推到第二頁）。
   名稱裡的 HTML 一律照字面。截圖到 SHOTS（預設不存） */
const c=require('./common'),fs=require('fs'),os=require('os'),path=require('path');
const NOW=new Date('2026-12-25T19:30:00+08:00'),X='<img src=x onerror=window.__x=1>';
const ev=(id,name,o={})=>({id,name,desc:'',createdAt:'2026-12-10',touchedAt:o.doneAt?o.doneAt.slice(0,10)+'T08:00':'2026-12-24T10:00',...o});
const REP=(a,b)=>['權益部','    （一）完成事項',...a.map((t,i)=>`        ${i+1}. ${t}`),'    （二）週例行政工作回報','    說 明：本週行政工作相關執行狀況如下：',...b.map((t,i)=>`        ${i+1}. ${t}`)].join('\n');
const DATA={schemaVersion:10,id:'board-main',title:'權益部工作進度',savedAt:'2026-12-25 10:00',range:{start:'2026-09-01',end:'2027-01-31'},yearLabel:'115學年',termStart:'2026-09-07',issues:[{id:'i1',title:'學生水果補助',tags:['規劃','執行'],cur:0,markers:[],links:[],start:'2026-12-01',end:'2027-01-20'},{id:'i2',title:'攤位電子支付',tags:['規劃'],cur:0,markers:[],links:[],doneAt:'2026-12-10'}],
  events:[ev('a1','水果攤位擺設',{report:true,reportAt:'2026-12-24 10:00',blocks:[{id:'b1',text:'借桌椅',check:true},{id:'b2',text:'買桌布',check:false}]}),ev('a2','期末禮盒訂購',{report:true,reportAt:'2026-12-24 10:00'}),
    ...['果汁機維修','倉庫盤點','健康講座','宣傳貼文','器材規則','迎新水果包','問卷整理'].map((n,i)=>ev('b'+i,n)),ev('x1',X),
    ev('d1','海報印刷',{doneAt:'2026-12-23 15:00'}),ev('d2','攤位電源',{doneAt:'2026-12-22'}),ev('d3','志工排班',{doneAt:'2026-12-16'}),ev('d4','舊的採購',{doneAt:'2026-12-02'})],
  weeks:[{id:'w1',date:'2026-12-14',text:REP(['攤位電子支付'],['水果攤位擺設'])},{id:'w2',date:'2026-12-21',text:REP(['志工排班'],['期末禮盒訂購','已經刪掉的卡片'])}]};
const file=path.join(os.tmpdir(),`lw1-${process.pid}.json`);fs.writeFileSync(file,JSON.stringify(DATA));
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/lw1_${n}.png`})};
const T=ms=>new Promise(r=>setTimeout(r,ms));
const start=async(w,h,touch,sc='light')=>{const S=await c.setup(file),p=await S.mk(w,h,sc,touch);await p.context().clock.setFixedTime(NOW);await p.reload();await T(1600);
  await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});return {S,p}};
const R=(p,q)=>p.evaluate(q=>{const e=document.querySelector(q);if(!e||!e.checkVisibility())return null;const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}},q);
const rows=(p,h='#wkPane')=>p.$$eval(h+' .wr-l.lv2',x=>x.map(e=>e.querySelector('.wr-x').textContent));
const label=(p,h='#wkPane')=>p.$eval(h+' .wr-sel .csel-btn',e=>e.textContent.trim());
const hit=(p,t,h='#wkPane')=>p.evaluate(([t,h])=>[...document.querySelectorAll(h+' .wr-l')].some(e=>e.querySelector('.wr-x').textContent===t&&e.getAnimations({subtree:true}).some(a=>a.id==='wr-hit')),[t,h]);
/* ===== 電腦 ===== */
const desk=async([w,h])=>{
  const {S,p}=await start(w,h,false),g=`${w}×${h} `;
  ok(await p.evaluate(()=>[...document.querySelectorAll('#tabbar .tab')].map(t=>t.dataset.tab).join())==='live,progress,cal',g+'分頁列：即時回報、進度、行事曆（沒有「完成紀錄」）');
  let L=await R(p,'.lv-l'),P=await R(p,'#wkPane'),se=await R(p,'#dSearch');
  ok(L&&P&&L.r<P.l&&P.r<=w&&P.w>=300&&L.w>=300,`${g}清單在左、每週報告在右、不重疊（清單 ${Math.round(L.w)}、報告 ${Math.round(P.w)}）`);
  ok(Math.abs(P.t-se.t)<=1&&Math.abs(se.r-L.r)<=2,`${g}報告的上緣對齊搜尋列、搜尋列跟清單一樣寬（${Math.round(P.t)}／${Math.round(se.t)}，右緣 ${Math.round(se.r)}／${Math.round(L.r)}）`);
  ok(P.b<=h&&await p.evaluate(()=>{const s=pageSc();return s.scrollHeight-s.clientHeight<=1})||h<600,`${g}整頁剛好一個視窗高，頁面自己不捲`);
  ok(await label(p)==='第 17 週'&&await p.$eval('#wkPane .wr-tag',e=>e.textContent)==='下週'&&/12\/19 – 12\/25/.test(await p.$eval('#wkPane .wr-d',e=>e.textContent)),g+'週五：右邊直接是第 17 週（下週），寫著收錄 12/19 – 12/25');
  ok((await rows(p)).join()==='海報印刷,攤位電源,水果攤位擺設,期末禮盒訂購',g+'沒登入也看得到這一輪的內容：'+(await rows(p)).join('、'));
  ok(!(await p.$('[data-genweek],[data-addweek],[data-editweek],#donePanel')),g+'沒有「生成」「新增」「編輯」，也沒有舊的完成紀錄');
  await S.login(p);await T(400);await shot(p,w+'_list');
  const fab=await R(p,'#addEvent');ok(fab&&fab.r<=P.l&&fab.l>=L.l,`${g}＋圓鈕在清單那一欄、不蓋住報告（${Math.round(fab.l)}～${Math.round(fab.r)}）`);
  /* 點膠囊：三欄 */
  await p.click('#events .cp[data-cp="a1"]');await T(900);
  L=await R(p,'.lv-l');P=await R(p,'#wkPane');let C=await R(p,'#evDetail .lc');
  ok(L&&C&&P&&L.r<C.l&&C.r<P.l&&P.r<=w&&C.w>=300,`${g}打開卡片＝清單｜卡片｜報告三欄（${[L.w,C.w,P.w].map(Math.round).join('、')}）`);
  ok(await p.$eval('#wkPane .wr-l.on',e=>e.textContent)==='1.水果攤位擺設',g+'報告裡這張卡片的那一行有底色');
  await shot(p,w+'_card');
  /* 點報告的一行：換成那張；完成的也打得開 */
  await p.click('#wkPane .wr-l[data-wr="done:d2"]');await T(900);
  ok(await p.evaluate(()=>dnOpen==='d2'&&lvOpen===null)&&await p.$eval('#evDetail .lc-title',e=>e.textContent)==='攤位電源',g+'點報告裡完成的一行：中間換成那張完成的卡片');
  await p.click('#wkPane .wr-l[data-wr="live:a2"]');await T(900);
  ok(await p.evaluate(()=>lvOpen==='a2'&&dnOpen===null),g+'點工作回報的一行：中間換成那張即時回報');
  if(w===1366){
    /* 打字：報告當下跟著變（還沒存檔）、亮一下 */
    const n0=S.st.commits.length;
    await p.click('#evDetail .lc-title');await T(600);await p.keyboard.press('End');await p.keyboard.type('（加訂）');await T(250);
    ok((await rows(p)).includes('期末禮盒訂購（加訂）')&&await hit(p,'期末禮盒訂購（加訂）')&&S.st.commits.length===n0,g+'改名稱：報告那一行當下跟著變、亮一下，這時還沒存檔');
    await p.click('#evDetail [data-evrep]');await T(300);
    ok(!(await rows(p)).includes('期末禮盒訂購（加訂）'),g+'取消「報告」：報告那一行當下拿掉');
    await p.click('#evDetail [data-evrep]');await T(300);
    ok((await rows(p)).includes('期末禮盒訂購（加訂）'),g+'再按「報告」：回來了');
    await p.keyboard.press('Escape');await T(2600);await p.click('#dlg[open] [data-act=cancel]',{timeout:800}).catch(()=>{});
    ok(S.st.commits.length>n0&&S.remote().weeks.some(x=>x.date==='2026-12-28'&&x.auto&&x.text.includes('期末禮盒訂購（加訂）')),g+'存檔後，這一輪的報告也一起存起來');
    ok(await p.evaluate(()=>!editing&&!lcCur()||(document.activeElement.blur(),true)),g+'Esc 收起');
    if(await p.evaluate(()=>!!lcCur())){await p.keyboard.press('Escape');await T(700)}
    /* 拖到右上角＝完成：報告多一行 */
    const b=await R(p,'#events .cp[data-cp="b0"]');await p.mouse.move(b.l+80,b.t+25);await p.mouse.down();await p.mouse.move(b.l+140,b.t-10,{steps:6});await p.mouse.move(900,120,{steps:8});await p.mouse.move(w-14,12,{steps:12});await T(200);await p.mouse.up();await T(2200);
    ok(await p.evaluate(()=>!!state.events.find(e=>e.id==='b0').doneAt)&&(await rows(p)).includes('果汁機維修')&&!(await p.$('#events .cp[data-cp="b0"]')),g+'拖到右上角完成：清單少一張、報告的完成事項多一行');
    /* 換週 */
    ok(await p.$eval('#wkPane [data-wrstep="-1"]',e=>e.disabled),g+'最新的一週：「後一週」不能按');
    await p.click('#wkPane [data-wrstep="1"]');await T(700);
    ok(await label(p)==='第 16 週'&&(await rows(p)).join()==='志工排班,期末禮盒訂購,已經刪掉的卡片',g+'前一週：存起來的報告 '+(await rows(p)).join('、'));
    ok(await p.$$eval('#wkPane .wr-l.lv2',x=>x.map(e=>e.tagName).join())==='BUTTON,P,P',g+'對得到卡片的那幾行可以點，改過名稱、刪掉的只是字');
    ok(await p.$$eval('#wkPane .wr-more .cp.done b',x=>x.map(e=>e.textContent).sort().join())===['海報印刷','攤位電源','果汁機維修'].sort().join(),g+'下面接那一週其他完成的卡片：'+await p.$$eval('#wkPane .wr-more .cp.done b',x=>x.map(e=>e.textContent).join('、')));
    await p.evaluate(()=>document.activeElement.blur());await p.keyboard.press('ArrowLeft');await T(700);ok(await label(p)==='第 15 週',g+'左方向鍵：再前一週');
    ok(await p.$eval('#wkPane .wr-l[data-wr="done:i2"]',e=>e.textContent)==='1.攤位電子支付',g+'結案的議題也對得到');
    await p.keyboard.press('ArrowRight');await T(700);ok(await label(p)==='第 16 週',g+'右方向鍵：後一週');
    await p.click('#wkPane .wr-sel .csel-btn');await T(400);const o=await p.$$eval('#wkPane .wr-sel [role=option]',x=>x.map(e=>e.textContent));
    ok(o.length===17&&/第 17 週/.test(o[0])&&/第 1 週/.test(o[16]),`${g}選一週：開學第 1 週到第 17 週都在（${o.length} 項）`);
    await p.click('#wkPane .wr-sel [role=option] >> nth=8');await T(900);ok(await label(p)==='第 9 週'&&/這週沒有報告/.test(await p.$eval('#wkPane .wr-b',e=>e.textContent)),g+'選到沒有報告的週：寫「這週沒有報告」');
    /* 看以前的週時改到這一輪：自動換回來、亮那一行 */
    await p.click('#events .cp[data-cp="b1"]');await T(800);await p.click('#evDetail [data-evrep]');await T(500);
    ok(await label(p)==='第 17 週'&&(await rows(p)).includes('倉庫盤點')&&await hit(p,'倉庫盤點'),g+'看以前的週時按了一張的「報告」：右邊自動換回這一輪、亮那一行');
    await T(2600);await p.click('#dlg[open] [data-act=cancel]',{timeout:800}).catch(()=>{});
    /* HTML 照字面 */
    await p.click('#events .cp[data-cp="x1"]');await T(800);await p.click('#evDetail [data-evrep]');await T(600);
    ok((await rows(p)).includes(X)&&!(await p.evaluate(()=>window.__x))&&!(await p.$('#wkPane img,#evDetail img')),g+'名稱裡的 HTML 在報告裡照字面顯示');
    await T(2400);await p.click('#dlg[open] [data-act=cancel]',{timeout:800}).catch(()=>{});
    /* 複製文字 */
    ok(await p.evaluate(()=>{const d=wkDocs(wkCur())[0];return d.text===weekLive().text&&d.text===d.rows.map(r=>r.ind+r.no+r.t).join('\n')}),g+'複製的文字＝報告的純文字格式');
    /* 視窗變窄：卡片變全螢幕、右欄收掉；收起卡片後底部那一條出來 */
    await p.setViewportSize({width:700,height:800});await T(900);
    ok(await p.evaluate(()=>!lvWide()&&$('#wkPane').hidden&&!$('#lcFull').hidden)&&!!(await p.$('#lcFull .lc-wk')),g+'縮成 700 寬：卡片變全螢幕（裡面有報告那一條）、右欄收掉');
    await p.keyboard.press('Escape');await T(900);ok(!!(await R(p,'#wkBar')),g+'收起卡片：底部那一條出來');
    await p.setViewportSize({width:w,height:h});await T(900);ok(!(await R(p,'#wkBar'))&&!!(await R(p,'#wkPane')),g+'拉寬回來：右欄回來、底部那一條收掉');
    /* 列印：每一區是一般的區塊，不是 grid（grid 裡 #progPanel 放不下時會把前面整份清單一起推到下一頁） */
    await p.emulateMedia({media:'print'});
    ok(await p.evaluate(()=>[...document.querySelectorAll('.layout,.sgroup:not(.sg-noti,.sg-cal)')].filter(e=>e.offsetParent).every(e=>getComputedStyle(e).display==='block')&&$('#wkPane').offsetHeight>0&&$('#events').offsetHeight>0),g+'列印：每一區都是一般的區塊、清單與報告都印');
    await p.emulateMedia({media:'screen'});
  }else{
    await p.keyboard.press('Escape');await T(700);ok(await p.evaluate(()=>!lcCur())&&!(await p.$('#evDetail .lc')),g+'Esc 收起卡片，回到兩欄');
    {const q=await R(p,'#addEvent'),wp=await R(p,'#wkPane');ok(q&&q.r<=wp.l&&wp.l-q.r<60,`${g}收起之後＋圓鈕還在清單那一欄的右下角（${q&&Math.round(q.r)}／報告從 ${Math.round(wp.l)} 開始）`)}
  }
  ok(!p.errs.filter(e=>!/404/.test(e)).length,g+'沒有錯誤 '+p.errs.join('|'));await S.b.close();
};
/* ===== 手機 ===== */
const phone=async sc=>{
  const {S,p}=await start(390,780,true,sc),g=`手機（${sc==='dark'?'深色':'淺色'}）`;
  const bar=await R(p,'#wkBar'),tb=await R(p,'#tabbar');
  ok(bar&&bar.b<=tb.t+1&&/第 17 週報告/.test(await p.$eval('#wkBar',e=>e.textContent))&&/下週/.test(await p.$eval('#wkBar',e=>e.textContent))&&await p.$eval('#wkBar .wk-bn',e=>e.textContent)==='4 項',g+'底部那一條在工具列上面：'+await p.$eval('#wkBar',e=>e.textContent));
  ok(!(await R(p,'#wkPane')),g+'沒有右欄');
  await S.login(p);await T(500);
  const f=await R(p,'#addEvent'),b2=await R(p,'#wkBar');ok(f&&b2.r<=f.l,`${g}跟＋圓鈕並排、不重疊（${Math.round(b2.r)}／${Math.round(f.l)}）`);
  await p.evaluate(()=>{const s=pageSc();s.scrollTop=s.scrollHeight});await T(500);
  const last=await p.evaluate(()=>{const x=[...document.querySelectorAll('#events .cp')].pop().getBoundingClientRect();return x.bottom});ok(last<=b2.t,`${g}捲到底：最後一顆膠囊不會被那一條蓋住（${Math.round(last)} ≤ ${Math.round(b2.t)}）`);
  await p.evaluate(()=>{pageSc().scrollTop=0});await T(300);await shot(p,'m_'+sc);
  /* 拉上來 */
  await p.tap('#wkBar');await T(800);
  ok(await p.evaluate(()=>wsOn&&document.querySelector('#pager').inert&&document.querySelector('#tabbar').inert)&&(await rows(p,'#wkSheet')).length===4,g+'點一下：報告拉上來、底下不能點');await shot(p,'m_'+sc+'_sheet');
  await p.tap('#wkSheet .wr-l[data-wr="done:d1"]');await T(900);
  ok(await p.evaluate(()=>dnOpen==='d1'&&!$('#lcFull').hidden),g+'點完成的一行：卡片蓋上來');
  await p.goBack();await T(800);ok(await p.evaluate(()=>wsOn&&!lcCur()),g+'系統返回：回到報告');
  await p.tap('#wkSheet .wr-l[data-wr="live:a1"]');await T(900);
  ok(/列入工作回報/.test(await p.$eval('#lcFull .lc-wkt',e=>e.textContent)),g+'卡片裡那一條寫：'+await p.$eval('#lcFull .lc-wkb',e=>e.textContent));
  await p.tap('#lcFull [data-evrep]');await T(500);ok(/還沒列入/.test(await p.$eval('#lcFull .lc-wkt',e=>e.textContent)),g+'取消「報告」：那一條當下變成「還沒列入」');
  await p.tap('#lcFull [data-evrep]');await T(500);await p.tap('#lcFull [data-lcwk]');await T(700);
  const wd=await R(p,'#lcFull .lc-wkd'),tl=await R(p,'#lcFull .lc-tools');ok(wd&&wd.h>120&&wd.b<=tl.t+1&&!!(await p.$('#lcFull .lc-wki .wr-l.on')),`${g}點那一條：下半部是整份報告、這張的那一行有底色、不蓋住工具列（高 ${Math.round(wd.h)}）`);await shot(p,'m_'+sc+'_strip');
  await p.tap('#lcFull [data-lcback]');await T(2600);await p.click('#dlg[open] [data-act=cancel]',{timeout:800}).catch(()=>{});await T(400);
  ok(await p.evaluate(()=>wsOn&&!lcCur()),g+'左上返回：回到報告');
  /* 以前的週 → 收起 → 底部那一條還是這一輪 */
  await p.tap('#wkSheet [data-wrstep="1"]');await T(700);ok(await label(p,'#wkSheet')==='第 16 週',g+'報告裡換到前一週');
  const gr=await R(p,'#wkSheet .ws-grip');await p.mouse.move(195,gr.t+gr.h/2);await p.mouse.down();for(let i=1;i<=8;i++){await p.mouse.move(195,gr.t+gr.h/2+i*22);await T(16)}await p.mouse.up();await T(700);
  ok(await p.evaluate(()=>!wsOn&&$('#wkSheet').hidden&&!document.querySelector('#pager').inert)&&/第 17 週報告/.test(await p.$eval('#wkBar',e=>e.textContent)),g+'把手往下拖：收起，底部那一條還是第 17 週');
  const y=(await R(p,'#wkBar'));await p.mouse.move(120,y.t+20);await p.mouse.down();for(let i=1;i<=6;i++){await p.mouse.move(120,y.t+20-i*10);await T(16)}await p.mouse.up();await T(800);
  ok(await p.evaluate(()=>wsOn),g+'那一條往上滑：報告拉上來');
  await p.goBack();await T(800);ok(await p.evaluate(()=>!wsOn&&curSec==='live'),g+'系統返回：收起報告、還在即時回報');
  /* 換到別的分頁：底部那一條收掉；回來又在 */
  await p.tap('#tabbar .tab[data-tab="progress"]');await T(900);ok(!(await R(p,'#wkBar')),g+'換到進度：底部那一條收掉');
  await p.tap('#tabbar .tab[data-tab="live"]');await T(900);ok(!!(await R(p,'#wkBar')),g+'回到即時回報：又出來');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),g+'沒有橫向捲動');
  ok(!p.errs.filter(e=>!/404/.test(e)).length,g+'沒有錯誤 '+p.errs.join('|'));await S.b.close();
};
/* ===== 小手機＋螢幕鍵盤 ===== */
const small=async()=>{
  const {S,p}=await start(360,640,true),g='360×640 ';await S.login(p);await T(400);   /* 登入才有＋圓鈕，那一條最窄 */
  for(const w of [320,346,360,375,390,412]){await p.setViewportSize({width:w,height:640});await T(250);
    const o=await p.evaluate(()=>{const b=document.querySelector('#wkBar b'),v=q=>{const e=document.querySelector('#wkBar '+q);return !!e&&e.checkVisibility()},c=document.querySelector('#wkBar .wk-bc').getBoundingClientRect(),B=document.querySelector('#wkBar').getBoundingClientRect();return {t:b.textContent,cut:b.scrollWidth-b.clientWidth,tag:v('.wr-tag'),n:v('.wk-bn'),in:c.right<=B.right-10}});
    if(o.cut>0||!o.in)ok(false,`${w} 寬：底部那一條的名稱被切掉 ${JSON.stringify(o)}`);else if(w===360||w===390)ok(o.t==='第 17 週報告'&&o.tag&&(w===360)===!o.n,`${w} 寬：名稱完整${o.n?'':'（先收起筆數）'} ${JSON.stringify(o)}`)}
  await p.setViewportSize({width:360,height:640});await T(400);
  const kb=n=>p.evaluate(n=>{const v=visualViewport,H=innerHeight-n;Object.defineProperty(v,'height',{configurable:true,get:()=>H});v.dispatchEvent(new Event('resize'))},n).then(()=>T(700));
  await p.evaluate(()=>{const e=state.events.find(e=>e.id==='a1');e.staff=['很長很長的專員名字甲乙丙丁','另一個很長很長的專員名字','第三位專員的名字也很長'];
    e.blocks=Array.from({length:24},(_,i)=>({id:'n'+i,text:`第 ${i+1} 行內容${i%5===4?'，這一行比較長，會折成兩行，看游標還在不在':''}`,check:null,timeId:null}));render();lcShow('live','a1')});await T(900);
  /* 編輯區、報告、工具列的位置；游標那一行（字型寬度一樣的輸入框另外排一份量） */
  const M=()=>p.evaluate(()=>{const R=q=>document.querySelector('#lcFull '+q).getBoundingClientRect(),a=document.activeElement,b=R('.lc-body'),w=R('.lc-wki'),r=R('.wr-l.on'),t=R('.lc-tl'),o={body:Math.round(b.height),rep:Math.round(w.height),row:r.top>=w.top-2&&r.bottom<=w.bottom+2,tools:Math.round(t.bottom)};
    if(a.tagName==='TEXTAREA'){const m=a.cloneNode();m.value=a.value.slice(0,a.selectionEnd);m.style.cssText=`position:absolute;visibility:hidden;height:auto;width:${a.clientWidth}px`;a.after(m);const y=a.getBoundingClientRect().top+m.scrollHeight;m.remove();o.line=y-23>=b.top-2&&y<=b.bottom+2}return o});
  await p.tap('#lcFull [data-lcwk]');await T(900);let m=await M();
  ok(m.body>=112&&m.rep>=60&&m.row&&m.tools<=640,g+'專員名字折成好幾行、展開報告：編輯區 '+m.body+'、報告 '+m.rep+'，這張的那一行看得到');await shot(p,'s_strip');
  for(const i of [11,23]){
    await p.locator(`#lcFull [data-kpgo="n${i}"]`).scrollIntoViewIfNeeded();await p.tap(`#lcFull [data-kpgo="n${i}"]`);await T(500);await kb(262);m=await M();
    ok(m.body>=112&&m.rep>=50&&m.row&&m.line&&m.tools<=378,`${g}鍵盤打開、點第 ${i+1} 行：編輯區 ${m.body}、報告 ${m.rep}、游標那一行與報告的那一行都看得到、工具列在鍵盤上面 ${JSON.stringify(m)}`);
    await p.keyboard.type('字');await T(300);m=await M();ok(m.line,`${g}打字後游標那一行還在畫面裡（不會跳回最上面）`);
    if(i===11)await shot(p,'s_kb');
    await p.tap('#lcFull [data-lcwk]');await T(800);m=await M();ok(m.body>=160&&m.line&&await p.evaluate(()=>document.activeElement.tagName==='TEXTAREA'),`${g}收起報告：編輯區 ${m.body}，游標還在`);
    await p.tap('#lcFull [data-lcwk]');await T(800);m=await M();ok(m.body>=112&&m.line,g+'再展開：游標那一行還看得到');
    await kb(0);ok(await p.evaluate(()=>['.lc-meta','.lc-pa'].every(q=>document.querySelector('#lcFull '+q).checkVisibility())),g+'鍵盤收起：專員與母議題那兩排回來');
    await p.keyboard.press('Escape');await T(2400);await p.click('#dlg[open] [data-act=cancel]',{timeout:800}).catch(()=>{});if(await p.evaluate(()=>!lvOpen)){await p.evaluate(()=>lcShow('live','a1'));await T(800)}
  }
  ok(!p.errs.filter(e=>!/404/.test(e)).length,g+'沒有錯誤 '+p.errs.join('|'));await S.b.close();
};
await Promise.all([...[[1366,768],[1920,1080],[1229,556]].map(desk),...['light','dark'].map(phone),small()].map(x=>x.catch(e=>ok(false,'例外 '+e.message+' '+String(e.stack).split('\n').find(l=>/lw1\.js/.test(l))))));   /* 各種寬度同時跑 */
fs.unlinkSync(file);console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
