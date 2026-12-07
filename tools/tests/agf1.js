/* 會議資料入口與編輯頁（2026-12-07 第二版，DievE：入口放一張有微陰影的文件、點開翻轉到全螢幕；右邊只要刷新鈕跟編輯區；左欄重新設計；
   封面時間、地點、主席用系統的標籤——時間可滾動；入口不畫線；左欄沒有裁切痕跡、會長室不包框）。電腦 1366 與手機 412 各跑一次。
   GitHub API 用 common.js 模擬，固定 8300 埠。SHOTS＝截圖資料夾。壞了以非 0 結束 */
const c=require('./common');c.q='?d=secretariat';const OUT=process.env.SHOTS||'.';(async()=>{const {b,mk,login,st}=await c.setup();
let bad=0;const A=(x,m)=>{if(!x){bad++;console.log('FAIL',m)}else console.log('ok',m)};const API=c.API;
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,T=ymd(new Date());
const ev=(id,name)=>({id,name,desc:'',report:true,times:[],links:[],staff:[],labels:[],touched:[T],createdAt:T});
const WT='行銷部\n    （一）完成事項\n        1. 衛生棉補給站點\n    （二）週例行政工作回報\n    說 明：本週行政工作相關執行狀況如下：\n        1. 數位校務改革';
st.puts[API+'data-marketing.json']={schemaVersion:11,id:'board-marketing',members:[],issues:[],events:[ev('m1','數位校務改革')],weeks:[{id:'w1',date:T,text:WT}]};
st.puts[API+'data-secretariat.json']={schemaVersion:14,id:'board-secretariat',members:[],issues:[],events:[],weeks:[],savedAt:'2026-11-14 10:00',agendas:[],labels:[{id:'l1',kind:'地',name:'學生活動中心 S203'},{id:'l2',kind:'地',name:'圖書館會議室'}]};
for(const [w,h,touch] of [[1366,860,false],[412,860,true]]){const tag=w+'';
const p=await mk(w,h,'light',touch);
await p.context().route(/127\.0\.0\.1:8300\/data-.*\.json/,r=>r.fulfill({status:404,body:''}));
await p.evaluate(([o,r])=>{localStorage.setItem('workboard:ghtoken','T');localStorage.setItem('workboard:board-secretariat',JSON.stringify({id:'board-secretariat',issues:[],events:[],members:[],weeks:[],savedAt:'2000-01-01 00:00',labels:[{id:'l1',kind:'地',name:'學生活動中心 S203'},{id:'l2',kind:'地',name:'圖書館會議室'}],sync:{owner:o,repo:r,branch:'main',path:'data-secretariat.json'}}))},API.split('/repos/')[1].split('/').slice(0,2).map(decodeURIComponent));await p.reload();await p.waitForTimeout(3500);await login(p);await p.waitForTimeout(800);
await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(1500);
/* 入口（2026-12-07 第四版：沒有框線的頁面底色色塊裡一張帶傾角的封面＋這次會議資訊）：封面是 A4 比例、有傾角、被框切掉一部分（電腦下緣、手機右緣）；
   框、膠囊都不畫線，沒有進度條，封面上沒填的欄位不畫；有部門膠囊、「打開會議資料」 */
const pk=await p.evaluate(()=>{const s=document.querySelector('#agPeek .ag-pk-cv'),box=document.querySelector('#agPeek'),r=s.getBoundingClientRect(),br=box.getBoundingClientRect(),m=new DOMMatrix(getComputedStyle(s).transform);
  return {ratio:s.offsetHeight/s.offsetWidth,ang:Math.round(Math.atan2(m.b,m.a)*180/Math.PI),cut:getComputedStyle(box).overflow==='hidden'&&(r.bottom>br.bottom||r.right>br.right),fill:getComputedStyle(box).backgroundColor===getComputedStyle(document.body).backgroundColor,sheets:box.querySelectorAll('.ag-pk-p').length,
    lines:[box,...box.querySelectorAll('.ag-pk-c')].filter(x=>{const cs=getComputedStyle(x);return parseFloat(cs.borderTopWidth)>0||cs.boxShadow!=='none'}).length+box.querySelectorAll('.ag-pk-bar,.ag-pk-f i').length,
    fields:[...s.querySelectorAll('.ag-pk-f')].map(x=>x.textContent).join('|'),
    old:!!document.querySelector('.ag-open-t'),logo:!!s.querySelector('.ag-pk-logo svg'),chips:box.querySelectorAll('.ag-pk-c').length,miss:box.querySelectorAll('.ag-pk-c.miss').length,go:/打開會議資料/.test(box.textContent)}});
A(Math.abs(pk.ratio-297/210)<.02&&pk.ang<0&&pk.cut&&pk.fill&&pk.sheets===1&&!pk.old&&pk.logo,tag+'：入口是頁面底色色塊裡一張帶傾角的封面、A4 比例、被框切掉一部分 '+JSON.stringify({r:pk.ratio.toFixed(3),ang:pk.ang}));
A(pk.lines===0&&/^會議日期／時間/.test(pk.fields)&&!/會議地點|會議主席/.test(pk.fields),tag+'：框、膠囊沒有框線，沒有進度條；封面只畫填了的欄位 '+JSON.stringify({l:pk.lines,f:pk.fields}));
A(pk.chips===8&&pk.miss===7&&pk.go,tag+'：右邊有部門膠囊（沒交的另外標）與「打開會議資料」 '+JSON.stringify({c:pk.chips,m:pk.miss}));
await p.evaluate(()=>document.querySelector('#agPeek').scrollIntoView({block:'center'}));await p.waitForTimeout(300);
await p.screenshot({path:`${OUT}/agf1_${w}_entry.png`});
/* 點開：翻轉層出現、中途有 3D 旋轉，結束後是會議資料頁、翻轉層移除 */
await p.click('#agPeek');await p.waitForTimeout(260);
const mid=await p.evaluate(()=>{const f=document.querySelector('.ag-flip .ag-flip-c');return f?getComputedStyle(f).transform:''});
A(/matrix3d/.test(mid),tag+'：點開時文件翻轉放大（中途是 3D 變形）');
await p.screenshot({path:`${OUT}/agf1_${w}_flip.png`});
await p.waitForTimeout(1500);
A(await p.evaluate(()=>!document.querySelector('#agOv').hidden&&!document.querySelector('.ag-flip')),tag+'：翻完進到會議資料頁、翻轉層拿掉');
/* 右邊：只有「刷新」與編輯框 */
if(touch){await p.click('[data-ag-tg]');await p.waitForTimeout(600)}
await p.click('#agLeft [data-md-sel=marketing]');await p.waitForTimeout(700);
const rt=await p.evaluate(()=>{const n=document.querySelector('#agNoteBody');return {btn:[...document.querySelectorAll('#agRight button')].filter(x=>x.getClientRects().length).map(x=>x.textContent.trim()),ta:n.querySelectorAll('textarea').length,other:n.querySelectorAll('button,input,label,p').length,v:(n.querySelector('#agTx')||{}).value||''}});
A(rt.btn.join()==='刷新'&&rt.ta===1&&rt.other===0&&/衛生棉/.test(rt.v),tag+'：右邊只有「刷新」和這個部門的編輯框 '+JSON.stringify(rt.btn));
/* 左欄：每列有序號，沒交的有「未交」 */
const lf=await p.evaluate(()=>[...document.querySelectorAll('#agLeft .ag-dp')].map(x=>x.querySelector('.ag-no').textContent+x.querySelector('.ag-dn').textContent+(x.querySelector('.ag-miss')?'*':'')));
A(lf[0].startsWith('1')&&lf.some(x=>x.endsWith('*'))&&lf.some(x=>/行銷部$/.test(x)),tag+'：左欄每列有序號、沒交的有紅點 '+lf.join(' '));
/* 左欄沒有裁切痕跡（2026-12-07 DievE）：列上沒有原生提示泡泡、「報告順序｜拖曳調整」左右分開、選到的那列反白、會長室那列不包框；電腦版整欄放得下不用捲 */
const lc=await p.evaluate(()=>{const l=document.querySelector('#agLeft'),ol=l.querySelector('.ag-ol'),pr=l.querySelector('.ag-pres'),cs=getComputedStyle(pr),sel=l.querySelector('.ag-dp[aria-pressed="true"]');
  return {tip:l.querySelectorAll('[title]').length,ol:getComputedStyle(ol).display,hint:ol.lastElementChild.getBoundingClientRect().right>ol.getBoundingClientRect().right-2,sel:sel?sel.dataset.mdSel:'',cur:AG.sel,
    box:cs.boxShadow!=='none'||parseFloat(cs.borderTopWidth)>0||cs.backgroundColor!=='rgba(0, 0, 0, 0)',fit:l.scrollHeight<=l.clientHeight+1}});
A(lc.tip===0&&lc.ol==='flex'&&lc.hint&&lc.sel===lc.cur&&!lc.box&&(touch||lc.fit),tag+'：左欄沒有提示泡泡、標題與提示分兩邊、選到的反白、會長室不包框、放得下 '+JSON.stringify(lc));
if(!touch){
  /* 滑鼠按住直接拖（不用長按）：第一列拖到第三列 */
  const first=await p.evaluate(()=>document.querySelector('#agLeft .ag-dp').dataset.mdSel);
  const bx=await p.locator('#agLeft .ag-dp').nth(0).boundingBox(),b3=await p.locator('#agLeft .ag-dp').nth(2).boundingBox();
  await p.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);await p.mouse.down();await p.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2+8,{steps:3});
  await p.mouse.move(b3.x+b3.width/2,b3.y+b3.height/2+4,{steps:8});
  const dg=await p.evaluate(()=>{const x=document.querySelector('#agLeft .ag-dp.is-drag');return x?getComputedStyle(x).boxShadow:'(沒有浮起)'});
  A(dg==='none',tag+'：拖曳中的那一列不畫外陰影（不會被欄的邊緣切出直線） '+dg);
  await p.mouse.up();await p.waitForTimeout(700);
  const after=await p.evaluate(()=>[...document.querySelectorAll('#agLeft .ag-dp')].map(x=>x.dataset.mdSel));
  A(after.indexOf(first)===2&&(await p.evaluate(()=>AG.doc.items.map(i=>i.dept))).indexOf(first)>=2,tag+'：滑鼠按住直接拖可以換報告順序');
}
/* 封面：時間是可滾動的膠囊、地點與主席是標籤 */
await p.evaluate(()=>document.querySelector('.ag-cover').scrollIntoView({block:'start'}));await p.waitForTimeout(300);
await p.click('[data-agtset=s]');await p.waitForTimeout(500);
A(await p.evaluate(()=>AG.doc.time==='12:00'&&!!document.querySelector('#agDoc [data-agsg=h]')),tag+'：「加上時間」變成 12:00 的時間膠囊');
if(!touch){const hb=await p.locator('#agDoc [data-agsg=h]').boundingBox();await p.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);
  for(let i=0;i<3;i++){await p.mouse.wheel(0,-100);await p.waitForTimeout(120)}
  await p.waitForTimeout(200);A(await p.evaluate(()=>AG.doc.time==='15:00'),tag+'：滾輪往上三格＝15:00 '+(await p.evaluate(()=>AG.doc.time)));}
else{await p.focus('#agDoc [data-agsg=m]');await p.keyboard.press('ArrowUp');await p.keyboard.press('ArrowUp');await p.waitForTimeout(200);A(await p.evaluate(()=>AG.doc.time==='12:10'),tag+'：方向鍵調分鐘（每格 5 分）');}
await p.waitForTimeout(900);
await p.click('[data-agtset=e]');await p.waitForTimeout(500);
A(await p.evaluate(()=>/^\d\d:\d\d–\d\d:\d\d$/.test(AG.doc.time)),tag+'：加上結束時刻 '+(await p.evaluate(()=>AG.doc.time)));
await p.click('[data-agtag=place]');await p.waitForTimeout(500);
const pp=await p.evaluate(()=>{const x=document.querySelector('.ag-tpop');if(!x)return null;const r=x.getBoundingClientRect();return {o:[...x.querySelectorAll('[data-agtv]')].map(y=>y.dataset.agtv),in:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}});
A(pp&&pp.o.includes('學生活動中心 S203')&&pp.in,tag+'：地點標籤跳出小框、「地」標籤當快速選項、不超出畫面 '+JSON.stringify(pp));
await p.screenshot({path:`${OUT}/agf1_${w}_place.png`});
await p.click('.ag-tpop [data-agtv="學生活動中心 S203"]');await p.waitForTimeout(500);
A(await p.evaluate(()=>AG.doc.place==='學生活動中心 S203'&&!document.querySelector('.ag-tpop')&&document.querySelector('[data-agtag=place]').textContent.includes('S203')),tag+'：選了地點就寫到封面上');
await p.click('[data-agtag=chair]');await p.waitForTimeout(400);await p.fill('.ag-tpop input','王會長');await p.keyboard.press('Enter');await p.waitForTimeout(500);
A(await p.evaluate(()=>AG.doc.chair==='王會長'),tag+'：主席可以直接輸入');
/* 列印時封面只印文字（膠囊外框、圖示、「加上…」都不印） */
await p.emulateMedia({media:'print'});await p.waitForTimeout(400);
const pr=await p.evaluate(()=>{const t=document.querySelector('[data-agtag=place]'),c=getComputedStyle(t),i=t.querySelector('.ico');return {bg:c.backgroundColor,ico:i?getComputedStyle(i).display:'none'}});
A(pr.bg==='rgba(0, 0, 0, 0)'&&pr.ico==='none',tag+'：列印時標籤只剩文字 '+JSON.stringify(pr));
await p.emulateMedia({media:'screen'});
await p.evaluate(()=>document.querySelector('.ag-cover').scrollIntoView({block:'start'}));await p.waitForTimeout(400);
await p.screenshot({path:`${OUT}/agf1_${w}_edit.png`});
{const er=p.errs.filter(x=>!/status of 404/.test(x));A(!er.length,tag+'：沒有錯誤 '+er.join(' | '))}   /* 404＝測試故意讓 data-*.json 讀不到（走 GitHub API 模擬） */
await p.close();}
await b.close();console.log(bad?`${bad} 項失敗`:'全部通過');process.exit(bad?1:0)})();
