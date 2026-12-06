/* dlg1：跳出的對話視窗（dialog.js 的 ask／#dlg，board.css「對話框與下拉選單」段；2026-12-06 改寫）。不用登入，直接在頁面裡呼叫 ask。
   手機 412：貼在畫面底部（左右下各 10px）、標題是區塊標題（沒有欄位的確認有英文小標 CONFIRM）、按鈕平分寬度且高 48；
   內容比畫面高時視窗不超出畫面、按鈕列留在視窗最下面；取消／刪除／確定各回傳 null／"delete"／欄位值；validate 回錯誤時不關；關閉後分身會拿掉。
   桌面 1366：置中、寬 440（wide＝760）；設定頁開著時有欄位的表單畫在面板裡（.in-pane），不套跳出視窗的外觀。預設 8300 埠（common.js） */
const C=require('./common.js');
let pass=0,fail=0;const ok=(c,m)=>{if(c)pass++;else{fail++;process.exitCode=1}console.log((c?'通過 ':'失敗 ')+m)};
const near=(a,b,t=1.5)=>Math.abs(a-b)<=t;
(async()=>{const {b,mk}=await C.setup();
try{
  /* ---- 手機 ---- */
  let p=await mk(412,915,'light',true);
  const open=(p,src)=>p.evaluate(s=>{window._r=undefined;eval(s).then(v=>window._r=v===null?'null':v)},src).then(()=>p.waitForTimeout(700));
  const geo=p=>p.evaluate(()=>{const d=$('#dlg'),r=d.getBoundingClientRect(),a=d.querySelector('.dlg-actions').getBoundingClientRect(),bs=[...d.querySelectorAll('.dlg-actions>button')].map(x=>x.getBoundingClientRect()),h=d.querySelector('#dlgForm>b');
    return {open:d.open,l:r.left,r:innerWidth-r.right,b:innerHeight-r.bottom,t:r.top,w:r.width,h:r.height,ab:r.bottom-a.bottom,bh:bs.map(x=>x.height),bw:bs.map(x=>x.width),en:h.dataset.en||'',cls:h.className,title:h.textContent,sh:d.scrollHeight,ch:d.clientHeight,pane:d.classList.contains('in-pane')}});
  await open(p,`ask("刪除「測試」？",[],{danger:"刪除"})`);let g=await geo(p);
  ok(g.open&&near(g.l,10)&&near(g.r,10)&&near(g.b,10),`手機：貼底、左右下各 10px（${g.l}/${g.r}/${g.b}）`);
  ok(g.cls==='sec-h'&&g.en==='CONFIRM'&&g.title==='刪除「測試」？','手機：標題是區塊標題，確認有英文小標 CONFIRM');
  ok(g.bh.length===2&&g.bh.every(x=>x>=48)&&near(g.bw[0],g.bw[1]),`手機：兩顆按鈕高 48、寬度相同（${g.bh}／${g.bw.map(Math.round)}）`);
  await p.click('#dlg [data-act=delete]');await p.waitForTimeout(200);
  ok(await p.evaluate(()=>window._r)==='delete','按刪除回傳 "delete"');
  ok(await p.evaluate(()=>!!document.querySelector('.dlg-ghost')),'關閉時有分身在播退場');
  await p.waitForTimeout(700);ok(await p.evaluate(()=>!document.querySelector('.dlg-ghost')&&!document.querySelector('.dlg-ghost-bd')),'退場後分身與遮罩都拿掉');
  await open(p,`ask("只有訊息",[])`);g=await geo(p);ok(g.en==='NOTICE','沒有欄位也沒有刪除：英文小標 NOTICE');
  await p.click('#dlg [data-act=cancel]');await p.waitForTimeout(800);ok(await p.evaluate(()=>window._r)==='null','按取消回傳 null');
  await open(p,`ask("輸入",[{name:"a",label:"名稱",value:"x"},{name:"c",label:"勾",type:"check",value:true}],{danger:"刪除它",validate:v=>v.a==="x"?"不行":""})`);g=await geo(p);
  ok(g.en===''&&g.bh.length===3&&near(g.bw[0],g.bw[1])&&g.bw[2]<g.bw[0],'有欄位：沒有英文小標；確定、取消等寬，刪除照字寬');
  const f=await p.evaluate(()=>{const i=$('#dlgForm input[name=a]').getBoundingClientRect(),c=$('#dlgForm .fld-check input').getBoundingClientRect();return {ih:i.height,cw:c.width,chh:c.height}});
  ok(f.ih>=46&&f.cw===20&&f.chh===20,`欄位高 46、勾選框維持 20（${f.ih}／${f.cw}×${f.chh}）`);
  await p.click('#dlg [data-act=ok]');await p.waitForTimeout(500);
  ok(await p.evaluate(()=>$('#dlg').open&&!$('#dlgForm .dlg-err').hidden&&window._r===undefined),'validate 回錯誤：視窗不關、顯示紅字');
  await p.fill('#dlgForm input[name=a]','y');await p.click('#dlg [data-act=ok]');await p.waitForTimeout(900);
  ok(await p.evaluate(()=>window._r&&window._r.a==='y'&&!$('#dlg').open),'改對後按確定：回傳欄位值並關閉');
  /* 內容比畫面高 */
  await p.setViewportSize({width:412,height:520});
  await open(p,`ask("生成每週報告",[{name:"date",label:"日期",type:"date",value:"2026-12-06"},{name:"text",label:"內容",type:"textarea",value:"a"}],{wide:true})`);g=await geo(p);
  ok(g.en==='WEEKLY REPORT'&&g.t>=0&&g.h<=520-20&&g.sh>g.ch,`矮畫面：視窗不超出畫面、裡面可以捲（高 ${Math.round(g.h)}，頂 ${Math.round(g.t)}）`);
  ok(near(g.ab,0),'矮畫面：按鈕列釘在視窗最下面');
  await p.evaluate(()=>$('#dlg').close('cancel'));await p.waitForTimeout(700);
  ok(!p.errs.length,'手機沒有錯誤 '+p.errs.join('｜'));await p.context().close();
  /* ---- 桌面 ---- */
  p=await mk(1366,768,'light',false);
  await open(p,`ask("刪除「測試」？",[],{danger:"刪除"})`);g=await geo(p);
  ok(near(g.w,440)&&near(g.l,g.r,2)&&g.b>10,`桌面：寬 440、左右置中（${g.w}）`);
  await p.evaluate(()=>$('#dlg').close('cancel'));await p.waitForTimeout(600);
  await open(p,`ask("生成每週報告",[{name:"text",label:"內容",type:"textarea",value:"a"}],{wide:true})`);g=await geo(p);
  ok(near(g.w,760)&&g.bw.every(x=>near(x,150)),`桌面寬版：寬 760、按鈕每顆 150（${g.w}／${g.bw}）`);
  await p.evaluate(()=>$('#dlg').close('cancel'));await p.waitForTimeout(600);
  /* 設定頁面板裡的表單不套跳出視窗的外觀 */
  await p.click('#setBtn');await p.waitForTimeout(900);await p.click('#setOv [data-set=look]');await p.waitForTimeout(900);   /* 選一個有右側面板的項目（外觀），面板開著時表單畫在面板裡 */
  await open(p,`ask("學年",[{name:"n",label:"學年",type:"stepper",value:115}])`);
  const pn=await p.evaluate(()=>{const d=$('#dlg'),cs=getComputedStyle(d),a=getComputedStyle(d.querySelector('.dlg-actions'));return {pane:d.classList.contains('in-pane'),pos:cs.position,pad:cs.paddingTop,bg:cs.backgroundColor,sticky:a.position,cls:d.querySelector('#dlgForm>b').className}});
  ok(pn.pane&&pn.pos==='static'&&pn.pad==='0px'&&pn.sticky!=='sticky'&&pn.cls==='sec-h','設定頁面板裡的表單：照面板內容（不浮起、沒有內距、按鈕列不釘住） '+JSON.stringify(pn));
  ok(!p.errs.length,'桌面沒有錯誤 '+p.errs.join('｜'));
}catch(e){ok(false,'例外： '+e.message)}
await b.close();console.log(`\n通過 ${pass}，失敗 ${fail}`)})();
