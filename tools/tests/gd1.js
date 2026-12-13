/* 使用說明（設定 →「使用說明」，core/js/guide.js）：不用登入就看得到；十三項教學（即時回報卡片、進度與專案、看過期的事、看今天要處理的事、完成紀錄、每週報告、產生工作報告、清單與會議報告、行事曆、登入申請、秘書處會議資料、秘書處點名、活動專案）；
   示範會自己播（畫面會變、手指出現）；練習照題目做完顯示「練習完成」；練習的內容不進 state、不打 GitHub API；名稱輸入 HTML 不會變成節點。
   手機 412 與桌面 1366；截圖寫到 OUT（預設 /tmp/gd1）。準備：照 CLAUDE.md 開 8300，在 tools/tests/ 執行 node gd1.js */
const c=require('./common.js'),fs=require('fs');const OUT=process.env.OUT||'/tmp/gd1';fs.mkdirSync(OUT,{recursive:true});
let bad=0;const ok=(v,t)=>{console.log((v?'ok   ':'FAIL ')+t);if(!v)bad++};
const tip=p=>p.evaluate(()=>(document.querySelector('.gd-tip')||{}).textContent||'');
const mid=async(p,sel)=>{const b=await p.locator(sel).first().boundingBox();return [b.x+b.width/2,b.y+b.height/2]};
const drag=async(p,sel,dx,dy)=>{const [x,y]=await mid(p,sel);await p.mouse.move(x,y);await p.mouse.down();for(let i=1;i<=12;i++){await p.mouse.move(x+dx*i/12,y+dy*i/12);await p.waitForTimeout(16)}await p.mouse.up();await p.waitForTimeout(700)};
const toCorner=async(p,sel,right)=>{const s=await p.locator('.gd-stage').boundingBox(),[x,y]=await mid(p,sel);await drag(p,sel,(right?s.x+s.width-50:s.x+50)-x,s.y+50-y)};
(async()=>{const {b,mk,st}=await c.setup();
for(const [name,w,h,touch] of [['m',412,880,true],['d',1366,768,false]]){
  const p=await mk(w,h,'light',touch);const host=touch?'#setSub':'#setOv .set-pane';
  const before=await p.evaluate(()=>JSON.stringify(state));
  await p.click('#setBtn');await p.waitForTimeout(900);
  ok(await p.locator('#setOv [data-set=guide]').count()===0&&await p.locator('#setOv [data-set-home]').count()===1,name+' 部門設定沒有「使用說明」，最後一列指回主頁（2026-12-13 起使用說明在主頁設定層）');
  await p.evaluate(()=>{setShared('guide')});await p.waitForTimeout(900);   /* 主頁點「使用說明」進看板後做的事 */
  ok(await p.locator(host+' [data-gdl]').count()===13,name+' 教學清單十三項');
  await p.screenshot({path:`${OUT}/${name}_list.png`});

  /* 1 即時回報卡片 */
  await p.click(host+' [data-gdl=live]');await p.waitForTimeout(600);
  ok((await tip(p)).startsWith('示範'),name+' 進教學先播示範：'+await tip(p));
  await p.waitForTimeout(5200);
  ok(await p.locator('.gd-finger:not([hidden])').count()===1&&await p.locator('.gd-in .gd-cp').count()+await p.locator('.gd-in .gd-card').count()>0,name+' 示範有手指、畫面在動');
  await p.screenshot({path:`${OUT}/${name}_live_demo.png`});
  await p.click('[data-gdmode=practice]');await p.waitForTimeout(500);
  ok((await tip(p)).includes('練習 1／4'),name+' 練習第一題：'+await tip(p));
  await p.click('.gd-in [data-gd=fab]');await p.waitForTimeout(400);await p.screenshot({path:`${OUT}/${name}_live_fab.png`});
  ok((await p.locator('.gd-in .gd-fo').allTextContents()).join('')==='時間清單文字',name+' ＋ 選單由上到下：時間、清單、文字（跟真的一樣）');
  await p.click('.gd-in [data-k=text]');await p.waitForTimeout(400);
  await p.fill('.gd-in [data-gdin=name]','<img src=x onerror=window.__x=1>');await p.screenshot({path:`${OUT}/${name}_live_card.png`});
  await p.click('.gd-in [data-gd=close]');await p.waitForTimeout(500);
  ok(await p.locator('.gd-in .gd-cp').count()===4&&await p.locator('.gd-in img').count()===0&&!(await p.evaluate(()=>window.__x)),name+' 新增一張，名稱裡的 HTML 只當文字');
  ok((await tip(p)).includes('練習 2／4'),name+' 進第二題');
  await p.click('.gd-in .gd-cp >> nth=2');await p.waitForTimeout(400);await p.fill('.gd-in [data-gdin=note]','改過了');await p.click('.gd-in [data-gd=close]');await p.waitForTimeout(500);
  ok((await tip(p)).includes('練習 3／4'),name+' 編輯後進第三題');
  await drag(p,'.gd-in .gd-cp >> nth=3',-20,60);
  ok(await p.locator('.gd-in .gd-cp').count()===4,name+' 沒拖到角落會彈回、不動資料');
  await toCorner(p,'.gd-in .gd-cp >> nth=1',true);
  ok(await p.locator('.gd-in .gd-cp').count()===3&&(await tip(p)).includes('練習 4／4'),name+' 拖到右上角＝完成');
  await toCorner(p,'.gd-in .gd-cp >> nth=1',false);
  ok(await p.locator('.gd-in .gd-ask').count()===1&&await p.locator('.gd-in .gd-cp').count()===3,name+' 拖到左上角先確認');
  await p.screenshot({path:`${OUT}/${name}_live_ask.png`});
  await p.click('.gd-in [data-gd=ask-yes]');await p.waitForTimeout(500);
  ok(await p.locator('.gd-in .gd-cp').count()===2&&(await tip(p)).includes('練習完成'),name+' 確認後刪除，四題做完：'+await tip(p));
  await p.screenshot({path:`${OUT}/${name}_live_done.png`});
  await p.click('[data-gdreset]');await p.waitForTimeout(400);
  await p.click('.gd-in .gd-cp >> nth=0');await p.waitForTimeout(400);
  ok(await p.locator('.gd-in [data-gd=c-ok]').count()===0,name+' 卡片上沒有「完成」鈕（完成只有拖到右上角）');
  await p.click('.gd-in [data-gd=c-del]');await p.waitForTimeout(500);
  ok(await p.locator('.gd-in .gd-ask').count()===1,name+' 卡片上的「刪除」鈕先確認');
  await p.click('.gd-in [data-gd=ask-no]');await p.waitForTimeout(300);await p.click('[data-gdreset]');await p.waitForTimeout(400);
  ok(await p.locator('.gd-in .gd-cp').count()===3&&(await tip(p)).includes('練習 1／4'),name+' 重來回到原本三張');
  await p.goBack();await p.waitForTimeout(700);
  ok(await p.locator(host+' [data-gdl]').count()===13,name+' 上一頁回到教學清單');

  /* 3 看過期的事 */
  await p.click(host+' [data-gdl=overdue]');await p.waitForTimeout(400);await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await p.click('.gd-in [data-gd=bell]');await p.waitForTimeout(500);await p.screenshot({path:`${OUT}/${name}_overdue_pile.png`});   /* 2026-12-13：鈴鐺的頁只剩清點，按了直接是卡片堆 */
  ok(await p.locator('.gd-in .gd-pc').count()===3&&await p.locator('.gd-in [data-gd=check],.gd-in [data-gd=today]').count()===0,name+' 鈴鐺直接到清點的卡片堆（沒有今日／清點卡）');
  await drag(p,'.gd-in .gd-pc.top',40,0);
  ok(await p.locator('.gd-in .gd-pc').count()===3,name+' 滑不夠遠會彈回');
  await drag(p,'.gd-in .gd-pc.top',190,0);
  ok(await p.locator('.gd-in .gd-pc').count()===2&&(await tip(p)).includes('練習 3／3'),name+' 往右滑＝完成');
  await drag(p,'.gd-in .gd-pc.top',-190,0);
  ok(await p.locator('.gd-in .gd-pc').count()===1&&(await tip(p)).includes('練習完成'),name+' 往左滑＝改期，做完');
  await p.click('.gd-in [data-gd=p-ok]');await p.waitForTimeout(400);
  ok(await p.locator('.gd-in .gd-none').count()===1,name+' 按鈕也能完成，清完顯示處理完了');
  await p.goBack();await p.waitForTimeout(700);

  /* 4 看今天要處理的事 */
  await p.click(host+' [data-gdl=today]');await p.waitForTimeout(400);
  await p.waitForTimeout(4200);await p.screenshot({path:`${OUT}/${name}_today_demo.png`});
  await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  ok(await p.locator('.gd-in [data-gd=tab-cal]').count()===1,name+' 今日：從工具列的「行事曆」進去');
  await p.click('.gd-in [data-gd=tab-cal]');await p.waitForTimeout(400);await p.click('.gd-in [data-gd=today]');await p.waitForTimeout(900);
  ok(await p.locator('.gd-in .gd-today li').count()===3,name+' 今日層列出三件事');await p.screenshot({path:`${OUT}/${name}_today.png`});
  await p.click('.gd-in [data-gd=shut]');await p.waitForTimeout(400);
  ok((await tip(p)).includes('練習完成')&&await p.locator('.gd-in [data-gd=today]').count()===1,name+' 今日教學做完、回到行事曆分頁');
  await p.goBack();await p.waitForTimeout(600);

  /* 2 進度與專案 */
  const tap=async sel=>{await p.click('.gd-in '+sel);await p.waitForTimeout(450)};
  await p.click(host+' [data-gdl=prog]');await p.waitForTimeout(400);await p.waitForTimeout(3600);await p.screenshot({path:`${OUT}/${name}_prog_demo.png`});
  await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await tap('[data-gd=new]');await p.fill('.gd-in [data-gdin=title]','<b onclick=1>新議題</b>');await tap('[data-gd=close]');
  ok(await p.locator('.gd-in .gd-row').count()===3&&await p.locator('.gd-in .gd-row b b').count()===0&&(await tip(p)).includes('練習 2／3'),name+' 進度：新增一個議題，名稱只當文字');
  await p.screenshot({path:`${OUT}/${name}_prog.png`});
  await tap('.gd-row >> nth=0');await p.locator('.gd-in .gd-st >> nth=3').click({force:true});await p.waitForTimeout(300);
  ok(await p.locator('.gd-in .gd-st.on').evaluate(e=>e.textContent)==='處理中',name+' 進度：沒按編輯不能改階段');
  await tap('[data-gd=edit]');await tap('.gd-st >> nth=3');await p.screenshot({path:`${OUT}/${name}_prog_edit.png`});await tap('[data-gd=edit]');
  ok((await tip(p)).includes('練習完成'),name+' 進度教學做完');
  await p.goBack();await p.waitForTimeout(600);

  /* 5 完成紀錄 */
  await p.click(host+' [data-gdl=done]');await p.waitForTimeout(400);await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await tap('[data-gd=tab-done]');await p.screenshot({path:`${OUT}/${name}_done_weeks.png`});
  ok((await p.locator('.gd-in .gd-wks .gd-nc b').first().textContent())==='第 14 週',name+' 完成紀錄：週卡寫第幾週');await tap('[data-gd=week]');await tap('.gd-dn >> nth=1');
  ok(await p.locator('.gd-in .gd-dnote').count()===1&&(await tip(p)).includes('練習完成'),name+' 完成紀錄：進週、點一項看到內容');
  await p.screenshot({path:`${OUT}/${name}_done.png`});
  await p.goBack();await p.waitForTimeout(600);

  /* 6 每週報告（2026-12-13 改版）：沒有「生成」；即時回報最上面一張「這週的每週報告」；勾一項報告就跟著變；兩個清單、每項一個開關；自己改一份、換回系統版本 */
  await p.click(host+' [data-gdl=weekly]');await p.waitForTimeout(400);await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  ok(await p.locator('.gd-in [data-gd=gen]').count()===0&&await p.locator('.gd-in [data-gd=wr]').count()===1,name+' 每週報告：畫面上沒有「生成」，即時回報最上面有「這週的每週報告」');
  await tap('[data-gd=open]');await tap('.gd-ck >> nth=1');await tap('[data-gd=close]');
  ok((await tip(p)).includes('練習 2／5'),name+' 每週報告：勾一項、回上一頁');
  await tap('[data-gd=wr]');
  ok(await p.locator('.gd-in .wr-st').count()===1&&(await p.locator('.gd-in .gd-wh').allTextContents()).join()==='這週做完的事,要在會議上說的事'&&(await p.locator('.gd-in [data-key=li-q]').textContent()).includes('發給各班代表')&&(await tip(p)).includes('練習 3／5'),name+' 每週報告：狀態、兩個清單，剛勾的已經在「這週做完的事」');
  await p.screenshot({path:`${OUT}/${name}_weekly.png`});
  await tap('[data-key=li-bus] .sw');
  ok(await p.locator('.gd-in [data-key=li-bus].off').count()===1&&(await tip(p)).includes('練習 4／5'),name+' 每週報告：關掉一項的開關，那一項變淡');
  await tap('[data-gd=edit]');
  ok(!(await p.inputValue('.gd-in [data-gdin=wtext]')).includes('校車時刻調整'),name+' 每週報告：自己改一份的底稿不含關掉的那一項');
  await p.fill('.gd-in [data-gdin=wtext]','<img src=x onerror=window.__y=1>自己寫的');await tap('[data-gd=e-ok]');
  ok(await p.locator('.gd-in [data-key=own]').count()===1&&await p.locator('.gd-in [data-gd=auto]').count()===1&&await p.locator('.gd-in [data-gd=edit]').count()===0&&await p.locator('.gd-in img').count()===0&&!(await p.evaluate(()=>window.__y)),name+' 每週報告：存了出現「你改過的版本」與「換回系統版本」，HTML 只當文字');
  await p.screenshot({path:`${OUT}/${name}_weekly_man.png`});
  await tap('[data-gd=auto]');
  ok(await p.locator('.gd-in [data-key=own]').count()===0&&(await tip(p)).includes('練習完成'),name+' 每週報告：換回系統版本，教學做完');
  await p.goBack();await p.waitForTimeout(600);

  /* 7 工作報告 */
  await p.click(host+' [data-gdl=report]');await p.waitForTimeout(400);await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await tap('[data-gd=rpt]');await tap('[data-gd=go]');await tap('[data-gd=chap]');
  ok(await p.locator('.gd-in .gd-paper>span').count()===5,name+' 工作報告：預覽、加一章');
  await tap('[data-gd=pdf]');await p.screenshot({path:`${OUT}/${name}_report.png`});
  ok((await tip(p)).includes('練習完成'),name+' 工作報告教學做完');
  await p.goBack();await p.waitForTimeout(600);

  /* 8 清單與會議報告 */
  await p.click(host+' [data-gdl=check]');await p.waitForTimeout(400);await p.waitForTimeout(3200);await p.screenshot({path:`${OUT}/${name}_check_demo.png`});
  await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await tap('.gd-cp >> nth=1');await tap('.gd-ck >> nth=0');
  ok(await p.locator('.gd-in .gd-ck.on').count()===1&&(await tip(p)).includes('練習 3／4'),name+' 清單：勾一項');
  await tap('[data-gd=rep]');await p.screenshot({path:`${OUT}/${name}_check_card.png`});
  ok(await p.locator('.gd-in .gd-rp[aria-pressed=true]').count()===1,name+' 清單：「報告」按下去');
  await tap('[data-gd=close]');
  ok(await p.locator('.gd-in .gd-cp').first().evaluate(e=>e.textContent)==='校車時刻調整報告'&&(await tip(p)).includes('練習完成'),name+' 清單：標了報告的卡片排到最上面、有紅字「報告」');
  await p.screenshot({path:`${OUT}/${name}_check.png`});
  await p.goBack();await p.waitForTimeout(600);

  /* 9 行事曆與撞期分析（2026-12-13：從工具列的「行事曆」進去；可以勾好幾個部門與專員） */
  await p.click(host+' [data-gdl=cal]');await p.waitForTimeout(400);await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await tap('[data-gd=tab-cal]');
  ok(await p.locator('.gd-in .gd-day').count()===14&&await p.locator('.gd-in .gd-day i').count()===3,name+' 行事曆：兩週、三天有小點');
  await tap('[data-n="0"]');ok((await tip(p)).includes('練習 2／5'),name+' 行事曆：點沒有事的日子不算');
  await tap('[data-n="3"]');ok(await p.locator('.gd-in .gd-box span.num').count()===2,name+' 行事曆：點有小點的日子，列出當天兩件事');
  await p.screenshot({path:`${OUT}/${name}_cal.png`});
  await tap('[data-gd=find]');ok(await p.locator('.gd-in .gd-day i').count()===0&&await p.locator('.gd-in .gd-chip').count()===4,name+' 撞期分析：還沒勾別的對象時月曆上沒有記號（本部門＋三個可勾的對象）');
  await tap('[data-k=sec]');ok(await p.locator('.gd-in .gd-day i.bar').count()===1,name+' 撞期分析：勾了秘書處，一天有短條');
  await tap('[data-k=m1]');ok(await p.locator('.gd-in .gd-day i.bar').count()===2&&await p.locator('.gd-in [data-k=m1][aria-pressed=true]').count()===1,name+' 撞期分析：再勾專員，兩個都算（兩天有短條）');
  await tap('[data-n="8"]');ok(/沒有撞期/.test(await p.locator('.gd-in [data-key=hit]').textContent())&&(await tip(p)).includes('練習 5／5'),name+' 撞期分析：沒有短條的那一天寫沒有撞期');
  await tap('[data-n="1"]');await p.screenshot({path:`${OUT}/${name}_cal_find.png`});
  ok(/行政會議/.test(await p.locator('.gd-in [data-key=hit]').textContent())&&/大家都有空/.test(await p.locator('.gd-in [data-key=hit]').textContent())&&(await tip(p)).includes('練習完成'),name+' 撞期分析：點有短條的那一天看到撞到的事與大家都有空的時段');
  await p.goBack();await p.waitForTimeout(600);

  /* 10 登入與申請編輯權限 */
  await p.click(host+' [data-gdl=join]');await p.waitForTimeout(400);await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await p.screenshot({path:`${OUT}/${name}_join_gate.png`});
  await tap('[data-gd=login]');await tap('[data-gd=apply]');await tap('[data-gd=send]');
  ok(await p.locator('.gd-in .gd-msg').count()===1&&(await tip(p)).includes('練習 3／4'),name+' 申請：沒選部門與位階不能送出');
  await tap('[data-gd=dept] >> nth=1');await tap('[data-gd=rank] >> nth=2');await p.screenshot({path:`${OUT}/${name}_join_form.png`});await tap('[data-gd=send]');
  ok((await p.locator('.gd-in [data-key=wait]').textContent()).includes('等待活動部總管理員審核')&&await p.locator('.gd-in [data-gd=apply]').count()===0&&(await tip(p)).includes('練習完成'),name+' 申請：送出後寫等誰審核（部長由總管理員審）');
  await p.screenshot({path:`${OUT}/${name}_join.png`});
  ok(await p.evaluate(()=>!(window.acct&&acct.user)),name+' 練習的登入不會真的登入');
  await p.goBack();await p.waitForTimeout(600);

  /* 11 秘書處會議資料 */
  await p.click(host+' [data-gdl=agenda]');await p.waitForTimeout(400);await p.waitForTimeout(3000);await p.screenshot({path:`${OUT}/${name}_agenda_demo.png`});
  await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await tap('[data-gd=doc]');
  ok(await p.locator('.gd-in .gd-agp .gd-late').count()===2,name+' 會議資料：打開就有各部門報告，沒交的兩個部門寫紅字');
  await p.screenshot({path:`${OUT}/${name}_agenda.png`});
  await tap('[data-gd=pull]');
  ok(await p.locator('.gd-in .gd-agp .gd-late').count()===1&&(await p.locator('.gd-in .gd-msg').textContent()).includes('還沒交：公關部'),name+' 會議資料：刷新帶進後來交的部門，提示還沒交的');
  await tap('[data-gd=pdf]');await tap('[data-gd=save]');
  ok((await tip(p)).includes('練習完成'),name+' 會議資料教學做完');
  await p.goBack();await p.waitForTimeout(600);

  /* 12 秘書處點名 */
  await p.click(host+' [data-gdl=attend]');await p.waitForTimeout(400);await p.waitForTimeout(6500);await p.screenshot({path:`${OUT}/${name}_attend_demo.png`});
  await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await tap('.gd-at >> nth=0');
  ok(await p.locator('.gd-in .gd-at[data-v=present]').count()===1&&(await tip(p)).includes('練習 2／4'),name+' 點名：點一下＝出席');
  await tap('.gd-at >> nth=0');ok(await p.locator('.gd-in .gd-at[data-v=present]').count()===0,name+' 點名：再點一下＝取消');
  await tap('.gd-at >> nth=0');
  await drag(p,'.gd-in .gd-at >> nth=2',10,10);
  ok(await p.locator('.gd-in .gd-at[data-v=leave]').count()===0,name+' 點名：沒往上滑到三格就不改');
  {const [x,y]=await mid(p,'.gd-in .gd-at >> nth=2');await p.mouse.move(x,y);await p.mouse.down();for(let i=1;i<=10;i++){await p.mouse.move(x,y-48*i/10);await p.waitForTimeout(16)}await p.waitForTimeout(200);
   ok(await p.locator('.gd-in .gd-at.gd-drag .gd-atm').isVisible()&&await p.locator('.gd-in .gd-at[data-pick=leave]').count()===1,name+' 點名：長按跳出三格，手指下的「請假」亮起');
   await p.screenshot({path:`${OUT}/${name}_attend_hold.png`});await p.mouse.up();await p.waitForTimeout(700)}
  ok(await p.locator('.gd-in .gd-at[data-v=leave]').count()===1&&(await tip(p)).includes('練習 3／4'),name+' 點名：滑到請假放開＝請假');
  await drag(p,'.gd-in .gd-at >> nth=3',64,-48);
  ok(await p.locator('.gd-in .gd-at[data-v=absent]').count()===1&&(await p.locator('.gd-in .gd-atn').textContent()).includes('請假 1　缺席 1'),name+' 點名：滑到缺席＝缺席，上面人數跟著變');
  await p.screenshot({path:`${OUT}/${name}_attend.png`});
  await tap('[data-gd=pdf]');await tap('[data-gd=save]');
  ok(await p.locator('.gd-in .gd-msg').textContent()==='先在紙上打標題',name+' 點名：沒打標題先提醒');
  await p.fill('.gd-in [data-gdin=title]','第 14 週行政會議');await tap('[data-gd=save]');await p.screenshot({path:`${OUT}/${name}_attend_pdf.png`});
  await tap('[data-gd=back]');await tap('[data-gd=menu]');await tap('[data-gd=roster]');await tap('[data-gd=up]');
  ok((await tip(p)).includes('練習完成'),name+' 點名教學做完');
  await p.goBack();await p.waitForTimeout(600);

  /* 13 活動專案 */
  await p.click(host+' [data-gdl=proj]');await p.waitForTimeout(400);await p.click('[data-gdmode=practice]');await p.waitForTimeout(400);
  await tap('[data-k=proj]');
  ok(await p.locator('.gd-in .gd-pj').count()===4&&await p.locator('.gd-in .gd-pj.end').count()===1,name+' 專案：切到專案，進行中兩個、已結案一個、最後是管理專案');
  await p.screenshot({path:`${OUT}/${name}_proj_home.png`});
  await tap('[data-key=x]');await tap('[data-gd=fab]');await tap('.gd-fo >> nth=2');await p.fill('.gd-in [data-gdin=name]','點燈彩排');await tap('[data-gd=close]');
  ok(await p.locator('.gd-in .gd-cp').count()===3&&(await tip(p)).includes('練習 4／5'),name+' 專案：專案頁新增一張卡片');
  await p.screenshot({path:`${OUT}/${name}_proj_page.png`});
  await tap('[data-gd=home]');await tap('[data-gd=admin]');await tap('[data-gd=new]');await p.fill('.gd-in [data-gdin=pname]','耶誕交換禮物');await tap('[data-k=calendar]');
  await p.screenshot({path:`${OUT}/${name}_proj_new.png`});await tap('[data-gd=n-close]');
  ok(await p.locator('.gd-in .gd-row').count()===3&&(await tip(p)).includes('練習完成'),name+' 專案：管理專案新增一個，教學做完');
  await tap('[data-gd=back]');ok(await p.locator('.gd-in .gd-pj').count()===5,name+' 專案：主頁多一張新專案');
  await p.goBack();await p.waitForTimeout(600);await p.goBack();await p.waitForTimeout(900);
  ok(await p.locator('.gd-stage').count()===0,name+' 離開後教學畫面收掉');
  ok(await p.evaluate(()=>JSON.stringify(state))===before,name+' 看板資料沒有被練習改到');
  const errs=p.errs.filter(e=>!/404/.test(e));ok(!errs.length,name+' 沒有錯誤：'+errs.join(' | '));
  await p.context().close();
}
ok(!st.commits.length&&!st.api.some(a=>/^PUT/.test(a)),'整個過程沒有寫入（沒有打 GitHub 的 PUT）');
await b.close();console.log(bad?`\n${bad} 項失敗`:'\n全部通過');process.exit(bad?1:0)})();
