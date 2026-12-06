/* dlg1：跳出的對話視窗（dialog.js 的 ask／#dlg，board.css「對話框與下拉選單」段；2026-12-06 改成「底部疊卡」）。不用登入，直接在頁面裡呼叫 ask。
   手機 412：#dlg 是鋪滿畫面的透明層，內容（表單）貼著畫面底部（左右 12、下 14）；標題是區塊標題（沒有欄位的確認有英文小標 CONFIRM／NOTICE）；
   每個欄位各自一張卡（有底色、圓角 26），裡面的輸入框沒有底色；按鈕高 60，主要動作比取消寬；欄位的 hint（生成週報日期旁的「第 N 週」）跟著值變；
   內容比畫面高時多行文字那張卡縮短、字在卡片裡捲，標題與按鈕留在畫面裡（很矮才整層捲）；取消／刪除／確定各回傳 null／"delete"／欄位值；validate 回錯誤時不關；關閉後分身會拿掉。
   桌面 1366：內容置中、寬 460（wide＝760）；設定頁開著時有欄位的表單畫在面板裡（.in-pane），不套跳出視窗的外觀。預設 8300 埠（common.js） */
const C=require('./common.js');
let pass=0,fail=0;const ok=(c,m)=>{if(c)pass++;else{fail++;process.exitCode=1}console.log((c?'通過 ':'失敗 ')+m)};
const near=(a,b,t=1.5)=>Math.abs(a-b)<=t;
(async()=>{const {b,mk}=await C.setup();
try{
  /* ---- 手機 ---- */
  let p=await mk(412,915,'light',true);
  const open=(p,src)=>p.evaluate(s=>{window._r=undefined;eval(s).then(v=>window._r=v===null?'null':v)},src).then(()=>p.waitForTimeout(700));
  const geo=p=>p.evaluate(()=>{const d=$('#dlg'),f=$('#dlgForm'),r=f.getBoundingClientRect(),bs=[...d.querySelectorAll('.dlg-actions>button')].map(x=>x.getBoundingClientRect()),h=d.querySelector('#dlgForm>b'),cs=getComputedStyle(d);
    return {open:d.open,l:r.left,r:innerWidth-r.right,b:innerHeight-r.bottom,t:r.top,w:r.width,h:r.height,bh:bs.map(x=>x.height),bw:bs.map(x=>x.width),en:h.dataset.en||'',cls:h.className,title:h.textContent,sh:d.scrollHeight,ch:d.clientHeight,bg:cs.backgroundColor,dw:d.getBoundingClientRect().width}});
  await open(p,`ask("刪除「測試」？",[],{danger:"刪除"})`);let g=await geo(p);
  ok(g.open&&near(g.l,12)&&near(g.r,12)&&near(g.b,14)&&g.dw===412&&g.bg==='rgba(0, 0, 0, 0)',`手機：透明層鋪滿、內容貼底（左右 12、下 14；${g.l}/${g.r}/${g.b}）`);
  ok(g.cls==='sec-h'&&g.en==='CONFIRM'&&g.title==='刪除「測試」？','手機：標題是區塊標題，確認有英文小標 CONFIRM');
  ok(g.bh.length===2&&g.bh.every(x=>x>=60)&&g.bw[0]>g.bw[1]*1.5,`手機：兩顆按鈕高 60、刪除比取消寬（${g.bh}／${g.bw.map(Math.round)}）`);
  await p.click('#dlg [data-act=delete]');await p.waitForTimeout(200);
  ok(await p.evaluate(()=>window._r)==='delete','按刪除回傳 "delete"');
  ok(await p.evaluate(()=>!!document.querySelector('.dlg-ghost')),'關閉時有分身在播退場');
  await p.waitForTimeout(700);ok(await p.evaluate(()=>!document.querySelector('.dlg-ghost')&&!document.querySelector('.dlg-ghost-bd')),'退場後分身與遮罩都拿掉');
  await open(p,`ask("只有訊息",[])`);g=await geo(p);ok(g.en==='NOTICE','沒有欄位也沒有刪除：英文小標 NOTICE');
  await p.click('#dlg [data-act=cancel]');await p.waitForTimeout(800);ok(await p.evaluate(()=>window._r)==='null','按取消回傳 null');
  await open(p,`ask("輸入",[{name:"a",label:"名稱",value:"x"},{name:"c",label:"勾",type:"check",value:true}],{danger:"刪除它",validate:v=>v.a==="x"?"不行":""})`);g=await geo(p);
  ok(g.en===''&&g.bh.length===3&&g.bw[0]>g.bw[1]&&g.bw[2]<g.bw[0],'有欄位：沒有英文小標；確定比取消寬，刪除照字寬');
  const f=await p.evaluate(()=>{const i=$('#dlgForm input[name=a]'),c=$('#dlgForm .fld-check input').getBoundingClientRect(),k=getComputedStyle(i.parentNode);return {ibg:getComputedStyle(i).backgroundColor,kbg:k.backgroundColor,kr:k.borderTopLeftRadius,cw:c.width,chh:c.height}});
  ok(f.ibg==='rgba(0, 0, 0, 0)'&&f.kbg!=='rgba(0, 0, 0, 0)'&&f.kr==='26px'&&f.cw===20&&f.chh===20,`欄位各自一張卡（圓角 26）、輸入框沒有底色、勾選框維持 20（${f.kr}／${f.cw}×${f.chh}）`);
  await p.click('#dlg [data-act=ok]');await p.waitForTimeout(500);
  ok(await p.evaluate(()=>$('#dlg').open&&!$('#dlgForm .dlg-err').hidden&&window._r===undefined),'validate 回錯誤：視窗不關、顯示紅字');
  await p.fill('#dlgForm input[name=a]','y');await p.click('#dlg [data-act=ok]');await p.waitForTimeout(900);
  ok(await p.evaluate(()=>window._r&&window._r.a==='y'&&!$('#dlg').open),'改對後按確定：回傳欄位值並關閉');
  /* 內容比畫面高 */
  await p.setViewportSize({width:412,height:520});
  await open(p,`ask("生成每週報告",[{name:"date",label:"日期",type:"date",value:"2026-12-06",hint:d=>"H"+d.slice(8)},{name:"text",label:"內容",type:"textarea",value:"a"}],{wide:true})`);g=await geo(p);
  const fit=()=>p.evaluate(()=>{const a=$('#dlg .dlg-actions').getBoundingClientRect(),h=$('#dlgForm>b').getBoundingClientRect(),t=$('#dlgForm textarea');return {ab:a.bottom,ht:h.top,th:t.getBoundingClientRect().height,tscroll:t.scrollHeight>t.clientHeight,vh:innerHeight}});
  let ft=await fit();
  ok(g.en==='WEEKLY REPORT'&&ft.ab<=ft.vh&&ft.ht>=0&&g.sh<=g.ch+1,`矮畫面 520：整組裝在畫面裡，標題與按鈕都看得到（按鈕底 ${Math.round(ft.ab)}／${ft.vh}）`);
  ok(ft.th<300,`矮畫面 520：多行文字那張卡縮短（文字區高 ${Math.round(ft.th)}）`);
  await p.setViewportSize({width:412,height:330});await p.waitForTimeout(300);g=await geo(p);
  ok(g.sh>g.ch,`很矮的畫面 330：裝不下才整層可以捲（${g.sh}>${g.ch}）`);
  await p.setViewportSize({width:412,height:520});await p.waitForTimeout(200);
  ok(await p.evaluate(()=>$('#dlgForm [data-hint=date]').textContent)==='H06','欄位的 hint 顯示在標題右邊');
  await p.evaluate(()=>{const i=$('#dlgForm input[name=date]');i.value='2026-12-15';i.dispatchEvent(new Event('input',{bubbles:true}))});
  ok(await p.evaluate(()=>$('#dlgForm [data-hint=date]').textContent)==='H15','改了值 hint 跟著變');
  await p.evaluate(()=>$('#dlg').close('cancel'));await p.waitForTimeout(700);
  ok(!p.errs.length,'手機沒有錯誤 '+p.errs.join('｜'));await p.context().close();
  /* ---- 桌面 ---- */
  p=await mk(1366,768,'light',false);
  await open(p,`ask("刪除「測試」？",[],{danger:"刪除"})`);g=await geo(p);
  ok(near(g.w,460)&&near(g.l,g.r,2)&&near(g.t,g.b,2),`桌面：內容寬 460、上下左右置中（${g.w}）`);
  await p.evaluate(()=>$('#dlg').close('cancel'));await p.waitForTimeout(600);
  await open(p,`ask("生成每週報告",[{name:"text",label:"內容",type:"textarea",value:"a"}],{wide:true})`);g=await geo(p);
  ok(near(g.w,760)&&g.bw[0]>g.bw[1],`桌面寬版：內容寬 760（${g.w}）`);
  await p.evaluate(()=>{$('#dlgForm textarea').value=Array(40).fill('一行').join('\n')});
  {const r=await p.evaluate(()=>{const a=$('#dlg .dlg-actions').getBoundingClientRect(),h=$('#dlgForm>b').getBoundingClientRect(),t=$('#dlgForm textarea');return {ab:a.bottom,ht:h.top,ts:t.scrollHeight>t.clientHeight,vh:innerHeight}});
   ok(r.ab<=r.vh&&r.ht>=0&&r.ts,`桌面 1366×768 寬版、內容很長：按鈕與標題都在畫面裡，文字在卡片裡自己捲（按鈕底 ${Math.round(r.ab)}／${r.vh}）`)}
  await p.evaluate(()=>$('#dlg').close('cancel'));await p.waitForTimeout(600);
  /* 設定頁面板裡的表單不套跳出視窗的外觀 */
  await p.click('#setBtn');await p.waitForTimeout(900);await p.click('#setOv [data-set=look]');await p.waitForTimeout(900);   /* 選一個有右側面板的項目（外觀），面板開著時表單畫在面板裡 */
  await open(p,`ask("學年",[{name:"n",label:"學年",type:"stepper",value:115}])`);
  const pn=await p.evaluate(()=>{const d=$('#dlg'),cs=getComputedStyle(d),a=getComputedStyle(d.querySelector('.dlg-actions'));return {pane:d.classList.contains('in-pane'),pos:cs.position,pad:cs.paddingTop,bg:cs.backgroundColor,sticky:a.position,cls:d.querySelector('#dlgForm>b').className}});
  ok(pn.pane&&pn.pos==='static'&&pn.pad==='0px'&&pn.sticky!=='sticky'&&pn.cls==='sec-h','設定頁面板裡的表單：照面板內容（不浮起、沒有內距、按鈕列不釘住） '+JSON.stringify(pn));
  ok(!p.errs.length,'桌面沒有錯誤 '+p.errs.join('｜'));
}catch(e){ok(false,'例外： '+e.message)}
await b.close();console.log(`\n通過 ${pass}，失敗 ${fail}`)})();
