/* 會議資料編輯頁捲動（2026-12-15，DievE：捲動時只有文件會下滑，其他東西不需要移動）：電腦（1229×556 即 125% 縮放、1366×768、1920×870）外層不捲、
   在白紙上滾輪只有白紙動，標題列、左欄、編輯框位置不變；左欄、編輯框、白紙都在視窗裡；手機（412）照舊整頁一起捲。SHOTS＝截圖資料夾。壞了以非 0 結束 */
const c=require('./common');c.q='?d=secretariat';const OUT=process.env.SHOTS||'.';(async()=>{const {b,mk,login,st}=await c.setup();
let bad=0;const A=(x,m)=>{if(!x){bad++;console.log('FAIL',m)}else console.log('ok',m)};const API=c.API;
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,T=ymd(new Date());
const WT='行銷部\n    （一）完成事項\n'+Array.from({length:30},(_,i)=>`        ${i+1}. 第 ${i+1} 項`).join('\n');
st.puts[API+'data-marketing.json']={schemaVersion:11,id:'board-marketing',members:[],issues:[],events:[],weeks:[{id:'w1',date:T,text:WT}]};
st.puts[API+'data-secretariat.json']={schemaVersion:14,id:'board-secretariat',members:[],issues:[],events:[],weeks:[],savedAt:'2026-11-14 10:00',agendas:[],labels:[]};
for(const [w,h,touch] of [[1229,556,false],[1366,768,false],[1920,870,false],[412,860,true]]){const tag=w+'x'+h;
const p=await mk(w,h,'light',touch);
await p.context().route(/127\.0\.0\.1:8300\/data-.*\.json/,r=>r.fulfill({status:404,body:''}));
await p.evaluate(([o,r])=>{localStorage.setItem('workboard:ghtoken','T');localStorage.setItem('workboard:board-secretariat',JSON.stringify({id:'board-secretariat',issues:[],events:[],members:[],weeks:[],savedAt:'2000-01-01 00:00',labels:[{id:'l1',kind:'地',name:'學生活動中心 S203'},{id:'l2',kind:'地',name:'圖書館會議室'}],sync:{owner:o,repo:r,branch:'main',path:'data-secretariat.json'}}))},API.split('/repos/')[1].split('/').slice(0,2).map(decodeURIComponent));await p.reload();await p.waitForTimeout(3500);await login(p);await p.waitForTimeout(800);
await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(1500);
await p.click('#agPeek');await p.waitForTimeout(1500);
const pos=()=>p.evaluate(()=>{const r=s=>{const e=document.querySelector(s).getBoundingClientRect();return [Math.round(e.top),Math.round(e.bottom)]},sc=document.querySelector('#agOv .ag-scroll'),pc=document.querySelector('#agOv .ag-center');
  return {top:r('#agOv>.anim-top'),left:r('#agLeft'),right:r('#agRight'),paper:r('#agOv .ag-center'),outer:sc.scrollTop,outerMax:sc.scrollHeight-sc.clientHeight,inner:pc.scrollTop,vh:innerHeight}});
const a=await pos();
if(!touch){
  A(a.outerMax<=1,tag+'：外層沒有可以捲的距離 '+a.outerMax);
  A(a.left[1]<=a.vh&&a.right[1]<=a.vh&&a.paper[1]<=a.vh,tag+'：左欄、編輯框、白紙都在視窗裡 '+JSON.stringify(a));
  const pr=await p.$('#agOv .ag-center');const bx=await pr.boundingBox();await p.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);
  for(let i=0;i<40;i++){await p.mouse.wheel(0,400);await p.waitForTimeout(20)}await p.waitForTimeout(600);
  const z=await pos();
  A(z.inner>200&&z.outer===0&&JSON.stringify([z.top,z.left,z.right,z.paper])===JSON.stringify([a.top,a.left,a.right,a.paper]),tag+'：在白紙上滾到底，只有白紙動、其他位置不變 '+JSON.stringify({inner:z.inner,outer:z.outer}));
  const lb=await (await p.$('#agLeft')).boundingBox();await p.mouse.move(lb.x+lb.width/2,lb.y+lb.height/2);for(let i=0;i<5;i++){await p.mouse.wheel(0,400);await p.waitForTimeout(20)}await p.waitForTimeout(400);
  A((await pos()).outer===0,tag+'：在左欄滾動，整頁不會跟著捲');
  if(w===1229)await p.screenshot({path:`${OUT}/agsc1_${tag}.png`});
}else{
  A(a.outerMax>100,tag+'：手機照舊整頁一起捲 '+a.outerMax);
}
{const e=p.errs.filter(x=>!x.startsWith('console:Failed to load resource'));A(!e.length,tag+'：沒有程式錯誤 '+JSON.stringify(e))}
await p.context().close();
}
await b.close();process.exit(bad?1:0)})();
