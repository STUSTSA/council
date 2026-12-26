/* 會議資料「存成 PDF」「複製文字」等各部門讀完（2026-12-25）：各部門的資料還在讀就按＝等讀完才印、才複製，八個部門都在；
   有部門讀不到＝說是哪個部門，問要不要照樣做（取消就不做；下次按會重新讀，讀到了就不再問）；都讀好了＝點按的當下就複製（iPhone 的規定）；
   等的時候按了「先關掉」又再按一次＝只印一次；關掉會議資料頁＝不印。電腦 1366、手機 412 各跑一次。GitHub API 用 common.js 模擬，固定 8300 埠。SHOTS＝截圖資料夾（沒設就不截）。壞了以非 0 結束 */
const c=require('./common');c.q='?d=secretariat';const OUT=process.env.SHOTS;
let bad=0;const A=(x,m)=>{if(!x)bad++;console.log(x?'ok':'FAIL',m)};
const T=(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`})();
const N={secretariat:'秘書處',rights:'權益部',marketing:'行銷部',finance:'財務部',events:'活動部',affairs:'社務部',pr:'公關部',works:'工務部'},ALL=Object.values(N);
(async()=>{const {b,mk,login,st}=await c.setup();const API=c.API;
for(const [d,n] of [...Object.entries(N),['president','']])st.puts[API+(d==='rights'?'data.json':`data-${d}.json`)]={schemaVersion:14,id:'board-'+d,members:[],issues:[],events:[],labels:[],agendas:[],savedAt:'2026-11-14 10:00',weeks:!n?[]:[{id:'w1',date:T,text:`${n}\n    （一）完成事項\n        1. ${n}完成的事\n    （二）週例行政工作回報\n    說 明：本週行政工作相關執行狀況如下：\n        1. ${n}進行中的事`}]};
for(const [w,h] of [[1366,768],[412,860]]){
  const G={wait:[],bad:[]},p=await mk(w,h,'light',w<500);let free=()=>{};
  await p.context().route(/127\.0\.0\.1:8300\/data-.*\.json/,r=>r.fulfill({status:404,body:''}));
  await p.context().route(/api\.github\.com\/.*\/data-[a-z]+\.json/,async r=>{const d=/data-([a-z]+)\.json/.exec(r.request().url())[1];if(G.bad.includes(d))return r.abort();if(G.wait.includes(d))await G.hold;return r.fallback()});
  await p.evaluate(([o,r])=>{localStorage.setItem('workboard:ghtoken','T');localStorage.setItem('workboard:board-secretariat',JSON.stringify({id:'board-secretariat',issues:[],events:[],members:[],weeks:[],savedAt:'2000-01-01 00:00',labels:[],sync:{owner:o,repo:r,branch:'main',path:'data-secretariat.json'}}))},API.split('/repos/')[1].split('/').slice(0,2).map(decodeURIComponent));
  await p.reload();await p.waitForTimeout(2500);await login(p);await p.waitForTimeout(500);await p.evaluate(()=>setSection('agenda',{instant:true}));await p.waitForTimeout(800);
  /* 列印與剪貼簿換成假的：記下那一刻紙上有哪些部門、處理中的畫面收了沒、標題（＝檔名） */
  await p.evaluate(()=>{window.__pr=[];window.__cp=[];window.print=()=>{window.__pr.push({t:document.title,n:[...document.querySelectorAll('#agDoc .md-sec[data-md]:not([data-md="_trk"])')].map(x=>x.textContent).join('|'),busy:!!document.querySelector('#busy.on')});dispatchEvent(new Event('afterprint'))};
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:x=>{if(window.__no)return Promise.reject(new Error('NotAllowed'));window.__cp.push(x);return Promise.resolve()}}})});
  const open=async()=>{await p.click('#agPeek');await p.waitForFunction(()=>!$('#agOv').hidden&&!$('.ag-zoom'),null,{timeout:8000});await p.waitForTimeout(500)};
  await open();await p.waitForFunction(()=>!MT.loading&&MT.depts.size>7,null,{timeout:15000});
  /* 重新讀一次：wait＝先不回、bad＝讀不到；回傳前先讓紙重畫（還沒讀到的部門不在紙上） */
  const load=async(o)=>{G.wait=o.wait||[];G.bad=o.bad||[];G.hold=new Promise(r=>free=r);await p.evaluate(()=>{window.__pr=[];window.__cp=[];MT.depts.clear();MT.at=0;mtLoadAll(true);renderAgenda()});if(!G.wait.length)await p.waitForFunction(()=>!MT.loading);await p.waitForTimeout(300)};
  const go=()=>{free();G.wait=[]},idle=()=>p.waitForFunction(()=>!Busy.n&&!MT.loading,null,{timeout:8000}),dlg=()=>p.evaluate(()=>$('#dlg').open&&!$('#dlg')._fade?$('#dlgForm').innerText.replace(/\s+/g,' '):''),act=async a=>{await p.click(`#dlgForm [data-act="${a}"]`);await p.waitForTimeout(500)};
  const lack=x=>ALL.filter(n=>!x.includes(n+'進行中的事')),got=()=>p.evaluate(()=>({pr:window.__pr,cp:window.__cp,busy:Busy.n,toast:$('#toast').textContent}));
  let g;const tag=w+'：';

  /* 都讀好了：點按的當下就寫進剪貼簿，中間不等 */
  A(await p.evaluate(()=>{const n=window.__cp.length;$('#agCopy').click();return window.__cp.length===n+1&&Busy.n===0}),tag+'都讀好了：按「複製文字」當下就複製');
  g=await got();A(!lack(g.cp[0]).length,tag+'複製的文字八個部門都在 '+lack(g.cp[0]));

  /* 還在讀就按 */
  await load({wait:['affairs','pr','works']});const n0=await p.evaluate(()=>document.querySelectorAll('#agDoc .md-sec[data-md]:not([data-md="_trk"])').length);
  await p.click('#agPdf');await p.waitForTimeout(900);g=await got();if(OUT)await p.screenshot({path:`${OUT}/agwait1_${w}_busy.png`});A(n0<8&&!g.pr.length&&g.busy===1,tag+`還有三個部門沒讀完就按「存成 PDF」：先等（紙上 ${n0} 個部門）`);
  go();await idle();await p.waitForTimeout(400);g=await got();A(g.pr.length===1&&!lack(g.pr[0].n).length&&!g.pr[0].busy&&/會議資料】 南臺科大學生會 STUSTSA$/.test(g.pr[0].t),tag+'讀完才印：八個部門都在、處理中的畫面已經收起、檔名照舊 '+JSON.stringify([g.pr.length,g.pr[0]&&lack(g.pr[0].n),g.pr[0]&&g.pr[0].t]));
  await load({wait:['affairs','pr','works']});await p.click('#agCopy');await p.waitForTimeout(500);g=await got();const early=g.cp.length;go();await idle();await p.waitForTimeout(300);g=await got();
  A(!early&&g.cp.length===1&&!lack(g.cp[0]).length&&g.toast==='已複製議程與會議紀錄',tag+'還沒讀完就按「複製文字」：讀完才複製，八個部門都在 '+JSON.stringify([early,g.cp.length,g.cp[0]&&lack(g.cp[0]),g.toast]));
  /* 等完才複製，瀏覽器不准（iPhone）：請使用者再按一次，那一次馬上複製 */
  await load({wait:['works']});await p.evaluate(()=>{window.__no=true});await p.click('#agCopy');await p.waitForTimeout(300);go();await idle();await p.waitForTimeout(300);g=await got();await p.evaluate(()=>{window.__no=false});
  const again=await p.evaluate(()=>{$('#agCopy').click();return window.__cp.length});A(!g.cp.length&&g.toast==='都讀好了，再按一次「複製文字」'&&again===1,tag+'等完複製不進去：請使用者再按一次，再按就複製 '+g.toast);

  /* 有部門讀不到 */
  await load({bad:['works']});await p.click('#agPdf');await idle();await p.waitForTimeout(500);let x=await dlg();if(OUT)await p.screenshot({path:`${OUT}/agwait1_${w}_pdf.png`});
  A(/照樣存成 PDF？ 讀不到工務部的資料，現在存的話 PDF 會少掉這個部門。先按取消、等一下再按一次，會重新讀取。/.test(x),tag+'讀不到工務部：說是哪個部門，問要不要照樣存 '+x);
  await act('cancel');g=await got();A(!g.pr.length,tag+'按取消：不印');
  await p.click('#agPdf');await idle();await p.waitForTimeout(500);await act('ok');await p.waitForTimeout(300);g=await got();A(g.pr.length===1&&lack(g.pr[0].n).join()==='工務部',tag+'按確定：照樣印，只少工務部');
  await p.evaluate(()=>{window.__no=true});await p.click('#agCopy');await idle();await p.waitForTimeout(500);x=await dlg();await p.click('#dlgForm [data-act=ok]');await p.waitForTimeout(400);const y=await dlg();await p.evaluate(()=>{window.__no=false});
  A(/照樣複製？ 讀不到工務部的資料，現在複製的話可能少掉這個部門。/.test(x)&&/複製失敗/.test(y),tag+'讀不到就按「複製文字」：同樣先問；複製不進去寫在視窗裡、視窗不關 '+x);
  A(await p.evaluate(()=>{$('#dlgForm [data-act=ok]').click();return window.__cp.length})===1,tag+'按「確定」的當下就複製（iPhone 的規定）');await p.waitForTimeout(600);g=await got();A(!(await dlg())&&lack(g.cp[0]).every(n=>n==='工務部')&&g.toast==='已複製議程與會議紀錄',tag+'複製好就關掉視窗，其他七個部門都在 '+g.toast);
  await load({bad:['pr','works']});await p.click('#agPdf');await idle();await p.waitForTimeout(500);x=await dlg();A(/讀不到公關部、工務部的資料.*少掉這些部門/.test(x),tag+'兩個部門讀不到：都寫出來');await act('cancel');
  G.bad=[];await p.click('#agPdf');await idle();await p.waitForTimeout(400);g=await got();A(g.pr.length===1&&!lack(g.pr[0].n).length&&!(await dlg()),tag+'再按一次：重新讀到了就直接印，八個部門都在');
  /* 會長室不用報告：讀不到也不問 */
  await load({bad:['president']});await p.click('#agPdf');await idle();await p.waitForTimeout(400);g=await got();A(g.pr.length===1&&!(await dlg()),tag+'會長室不用報告：讀不到也不問');

  /* 很慢、按了「先關掉」又再按一次：只印一次 */
  await load({wait:['works']});for(let k=0;k<2;k++){await p.click('#agPdf');await p.waitForTimeout(250);if(!k)await p.evaluate(()=>$('#busy .busy-x').click())}go();await idle();await p.waitForTimeout(500);g=await got();A(g.pr.length===1&&!lack(g.pr[0].n).length,tag+'等的時候按了「先關掉」又再按一次：只印一次 '+g.pr.length);

  /* 等的時候關掉會議資料頁：不印 */
  await load({wait:['works']});await p.click('#agPdf');await p.waitForTimeout(300);await p.evaluate(()=>closeAgenda(true));go();await idle();await p.waitForTimeout(500);g=await got();A(!g.pr.length&&!(await dlg()),tag+'等的時候關掉會議資料頁：不印');
  {const e=p.errs.filter(x=>!/^console:(Failed to load resource|Access to fetch)/.test(x));A(!e.length,tag+'沒有程式錯誤 '+JSON.stringify(e))}
  await p.context().close();
}
await b.close();console.log(bad?`失敗 ${bad} 項`:'全部通過');process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
