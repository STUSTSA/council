/* 會議資料封面四個欄位（日期／時間、地點、主席、出席人員）右邊的值第一個字左緣要對齊（2026-12-15，DievE：「對其」，改標楷體後日期與出席人員比地點、主席往右縮）。
   列印量每欄值裡第一個字（Range 的字框）左緣；螢幕上地點、主席是膠囊（前面有圖示），量膠囊外框左緣。四欄差不能超過 0.5px。壞了以非 0 結束 */
const c=require('./common');c.q='?d=secretariat';const OUT=process.env.SHOTS||'.';(async()=>{const {b,mk,login,st}=await c.setup();
let bad=0;const A=(x,m)=>{if(!x){bad++;console.log('FAIL',m)}else console.log('ok',m)};const API=c.API;
st.puts[API+'data-secretariat.json']={schemaVersion:14,id:'board-secretariat',members:[],issues:[],events:[],weeks:[],savedAt:'2026-11-14 10:00',agendas:[],labels:[]};
for(const [w,h] of [[1366,768],[390,844]]){
const p=await mk(w,h,'light',w<600);
await p.context().route(/127\.0\.0\.1:8300\/data-.*\.json/,r=>r.fulfill({status:404,body:''}));
await p.evaluate(([o,r])=>{localStorage.setItem('workboard:ghtoken','T');localStorage.setItem('workboard:board-secretariat',JSON.stringify({id:'board-secretariat',issues:[],events:[],members:[],weeks:[],savedAt:'2000-01-01 00:00',labels:[{id:'l1',kind:'地',name:'G212'}],sync:{owner:o,repo:r,branch:'main',path:'data-secretariat.json'}}))},API.split('/repos/')[1].split('/').slice(0,2).map(decodeURIComponent));await p.reload();await p.waitForTimeout(3500);await login(p);await p.waitForTimeout(800);
await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(1500);
await p.click('#agPeek');await p.waitForTimeout(1500);
await p.evaluate(()=>{AG.doc.place='G212';AG.doc.chair='張同學';AG.doc.attend='會內幹部及成員';AG.doc.time='18:30';renderAgenda()});await p.waitForTimeout(600);
const meas=()=>p.evaluate(()=>[...document.querySelectorAll('#agDoc .ag-cv-f')].map(f=>{const v=f.children[1];const tg=v.querySelector('.ag-tag');if(tg&&getComputedStyle(tg).paddingLeft!=='0px')return {k:f.children[0].textContent,x:+tg.getBoundingClientRect().left.toFixed(2)};const tw=document.createTreeWalker(v,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.textContent.trim()&&n.parentElement.getClientRects().length&&getComputedStyle(n.parentElement).display!=='none'?1:3});const n=tw.nextNode();if(!n)return null;const r=document.createRange();const i=n.textContent.search(/\S/);r.setStart(n,i);r.setEnd(n,i+1);return {k:f.children[0].textContent,x:+r.getBoundingClientRect().left.toFixed(2)}}));
for(const md of ['screen','print']){if(md==='print'){await p.evaluate(()=>document.body.classList.add('ag-open'));await p.emulateMedia({media:'print'})}
await p.waitForTimeout(300);const m=await meas();const xs=m.filter(Boolean).map(o=>o.x);
A(m.length===4&&xs.length===4&&Math.max(...xs)-Math.min(...xs)<=0.5,`${w} ${md}：四欄值左緣對齊 `+JSON.stringify(m));
await p.screenshot({path:`${OUT}/agcv1_${w}_${md}.png`,clip:await p.evaluate(()=>{const r=document.querySelector('#agDoc .ag-cv-mid').getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height}})});}
await p.emulateMedia({media:'screen'});
/* 週報空白行用 &nbsp; 撐高：正楷體字檔的 U+00A0 原本畫成方框（2026-12-15，DievE：空白行出現□），一般、粗體都要畫不出任何墨跡 */
if(w>600){const ink=await p.evaluate(async()=>{const r=[];for(const wt of [400,700]){const f=`${wt} 40px "TW-Kai Web"`;await document.fonts.load(f,'\u00a0永');const cv=document.createElement('canvas');cv.width=cv.height=60;const x=cv.getContext('2d');x.font=f;x.textBaseline='top';x.fillText('\u00a0',5,5);const d=x.getImageData(0,0,60,60).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;r.push(n)}return r});
A(ink.every(n=>n===0),'不換行空白（&nbsp;）在正楷體一般、粗體都不畫出方框 '+JSON.stringify(ink));}
await p.context().close();}
await b.close();process.exit(bad?1:0)})();
