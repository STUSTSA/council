/* 會議資料「會長室要報告」開關（2026-12-01）：預設關＝會長室不在文件、目錄、部門膠囊、複製文字裡，也不算沒交報告；打開就出現；存進議程的 pres；
   沒有 pres 的舊議程，會長室那段寫過東西就當作開；新的會議自動帶入的週報不算寫過。GitHub API 用 common.js 模擬，固定 8300 埠。壞了以非 0 結束 */
const c=require('./common');c.q='?d=secretariat';(async()=>{const {b,mk,login,st,remote}=await c.setup();const SEC=()=>remote();   /* 2026-11-21：common.js 把 data-部門.json 的寫入也記在 remote */
let bad=0;const A=(x,m)=>{if(!x){bad++;console.log('FAIL',m)}else console.log('ok',m)};
const API=c.API,d0=new Date(),T=`${d0.getFullYear()}-${String(d0.getMonth()+1).padStart(2,'0')}-${String(d0.getDate()).padStart(2,'0')}`;
const wk=(id,date,text)=>({id,date,text});
st.puts[API+'data-marketing.json']={schemaVersion:11,id:'board-marketing',members:[],issues:[],events:[{id:'e1',name:'社群排程<b id=zz>粗</b>',desc:'每週三貼文',report:true,times:[],links:[],staff:[],labels:[],touched:[T],createdAt:T}],weeks:[wk('w1',T,'二、公關部\n    （一）週例行政工作回報\n        1. 社群排程 <img src=x onerror="window.__xss=1">')]};
const ev=(id,name)=>({id,name,desc:'',report:true,times:[],links:[],staff:[],labels:[],touched:[T],createdAt:T});
st.puts[API+'data-marketing.json']={schemaVersion:11,id:'board-marketing',members:[],issues:[],events:[ev('e1','社群排程')],weeks:[]};
st.puts[API+'data-president.json']={schemaVersion:11,id:'board-president',members:[],issues:[],events:[ev('p1','會長行程<b id=zz>粗</b>')],weeks:[]};
st.puts[API+'data-secretariat.json']={schemaVersion:14,id:'board-secretariat',members:[],issues:[],events:[],weeks:[],savedAt:'2026-11-14 10:00',agendas:[
  {id:'agold',date:'2026-11-13',by:'小芸',at:'2026-11-13 10:00',items:[{dept:'president',deptName:'會長室',weekDate:'',text:'會長舊報告'},{dept:'marketing',deptName:'公關部',weekDate:'',text:'x'}]},
  {id:'agold2',date:'2026-11-06',by:'小芸',at:'2026-11-06 10:00',items:[{dept:'marketing',deptName:'公關部',weekDate:'',text:'y'}]}]};
const p=await mk(412,860,'dark',true);
await p.context().route(/127\.0\.0\.1:8300\/data-.*\.json/,r=>r.fulfill({status:404,body:''}));
await p.evaluate(([o,r])=>{localStorage.setItem('workboard:ghtoken','T');localStorage.setItem('workboard:board-secretariat',JSON.stringify({id:'board-secretariat',issues:[],events:[],members:[],weeks:[],savedAt:'2000-01-01 00:00',sync:{owner:o,repo:r,branch:'main',path:'data-secretariat.json'}}))},API.split('/repos/')[1].split('/').slice(0,2).map(decodeURIComponent));await p.reload();await p.waitForTimeout(3500);await login(p);await p.waitForTimeout(800);
await p.evaluate(()=>setSection('agenda'));await p.waitForTimeout(1500);await p.click('#agPeek');await p.waitForTimeout(900);
const T2=T;
const has=()=>p.evaluate(()=>({doc:!!document.querySelector('#agDoc [data-md=president]'),chip:!!document.querySelector('#agLeft [data-md-sel=president]'),toc:/會長室/.test(document.querySelector('#agDoc .ag-toc').textContent),txt:/會長行程/.test(agDocText(AG.doc)),sw:document.querySelector('[data-ag-pres]').getAttribute('aria-checked'),n:document.querySelectorAll('#agLeft [data-md-sel]').length}));
await p.click('#agLeft .ag-tg');await p.waitForTimeout(500);
let h=await has();
A(!h.doc&&!h.chip&&!h.toc&&!h.txt&&h.sw==='false'&&h.n>=1,'預設關：會長室不在文件、目錄、膠囊、複製文字裡 '+JSON.stringify(h));
A(await p.evaluate(()=>!/會長室/.test(document.querySelector('#agNoteBody').textContent)),'「還沒有議程的部門」不列會長室');
await p.locator('#agOv').screenshot({path:'ag3_off_mob.png'});
/* 沒碰開關就存：記成關（不記的話，會議過了那天，自動帶入的週報會讓它又算成開） */
await p.click('#agGo');await p.waitForTimeout(3500);
A(remote().agendas.find(a=>a.date===T).pres===false,'沒碰開關就儲存：pres 存成 false');
await p.click('[data-ag-pres]');await p.waitForTimeout(900);
h=await has();
A(h.doc&&h.chip&&h.toc&&h.txt&&h.sw==='true'&&!await p.evaluate(()=>!!document.querySelector('#zz')),'打開：會長室出現（卡片名稱的 HTML 不變標籤） '+JSON.stringify(h));
await p.locator('#agOv').screenshot({path:'ag3_on_mob.png'});
await p.waitForTimeout(3500);
A(remote().agendas.find(a=>a.date===T).pres===true,'自動存：pres 存進這一天的議程');
await p.click('[data-ag-pres]');await p.waitForTimeout(4000);
h=await has();
A(!h.doc&&!h.chip&&remote().agendas.find(a=>a.date===T).pres===false,'再關掉：會長室消失，自動存 pres=false');
await p.click('#agLeft .ag-mb');await p.click('#agPast [data-md-pick="2026-11-13"]');await p.waitForTimeout(600);
h=await has();A(h.doc&&h.sw==='true','舊議程（沒有 pres）會長室寫過東西：照樣顯示');
await p.evaluate(()=>agSelect('president',true));await p.waitForTimeout(500);await p.fill('#agTx','');await p.waitForTimeout(4000);
h=await has();A(h.doc&&h.sw==='true'&&remote().agendas.find(a=>a.date==='2026-11-13').pres===true,'……把字清掉：那一段還在，不會整段不見 '+JSON.stringify(h));
await p.click('#agLeft .ag-mb');await p.click('#agPast [data-md-pick="2026-11-06"]');await p.waitForTimeout(600);
h=await has();A(!h.doc&&h.sw==='false','舊議程（沒有 pres）會長室沒寫東西：不顯示');
/* 還沒存過的草稿換成過去的日期再存：自動帶入的會長室週報不算寫過，仍然是關的 */
await p.evaluate(()=>{AG.doc=agDraftOf(today());renderAgenda();return agDateTo('2026-10-02')});await p.waitForTimeout(400);
await p.evaluate(()=>{const it=agItemOf('president')||(AG.doc.items.push({dept:'president',deptName:'會長室',weekDate:'',text:''}),agItemOf('president'));it.text='自動帶入的';it.auto=true;agItemOf('marketing').text='有寫';agItemOf('marketing').auto=false;return agSaveDoc(false)});await p.waitForTimeout(1500);
h=await has();A(!h.doc&&h.sw==='false'&&remote().agendas.find(a=>a.date==='2026-10-02').pres===false,'草稿換成過去的日期再存：會長室仍然是關的');
await p.click('#agLeft .ag-mb');await p.click('#agPast [data-md-pick=""]');await p.waitForTimeout(600);
await p.setViewportSize({width:1366,height:768});await p.waitForTimeout(700);await p.screenshot({path:'ag3_off_1366.png'});
await p.click('[data-ag-pres]');await p.waitForTimeout(1200);await p.screenshot({path:'ag3_on_1366.png'});
{const e=p.errs.filter(x=>!x.startsWith('console:Failed to load resource'));A(!e.length,'沒有程式錯誤 '+JSON.stringify(e))}
await b.close();process.exit(bad?1:0)})();
