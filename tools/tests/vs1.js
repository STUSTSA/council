/* vs1：秘書處即時回報頁上方的切換鈕、工具列長按格子的小弧、第一次進看板的導覽（2026-12-13，DievE：「秘書處的會議資料那邊介面怎麼沒了」「你最好給每個第一次用這邊的帳號都來個教學」）。
   nav.js 的 extSegSync（.sx-seg 裡的 .lseg＋LiquidSeg）、board.css 的 .tab[aria-haspopup] .tab-ind::after、tour.js 的 NT（看一遍的導覽）。固定 8300 埠，github 模式（沒登入＝guest）。
   2026-12-25：完成紀錄併進即時回報，會議資料、點名改掛在「即時回報」那一格；工具列剩三格
   1. 秘書處手機：即時回報、會議資料、點名三頁最上面都有同一排「即時回報｜會議資料｜點名」（role=tablist／tab），選到的是那一頁；點一下換頁；長按選單照舊
   2. 有長按選單的那一格（即時回報）圖示右下有小弧，別格沒有；會長室前兩格有、未來一週沒有
   3. 導覽：第一次進看板自動出現（自動化旗標蓋掉）、依序指著工具列各格、鈴鐺（看得到才講）、長按的那一格（秘書處講切換鈕、會長室講自己／收藏與點名、權益部不講）、首頁鈕；
      看完記在 localStorage「workboard:tour-nav1:guest」，重新整理不再出現；略過、Esc 也記下；自動化瀏覽器（webdriver）不自動跑；設定裡的使用說明「重看導覽」從頭再看
   4. 同一次開頁看完導覽後登入：不連跑、這次不問「跟著做一次」，重新整理後照舊問
   5. 減少動態：氣泡沒有動畫；沒有 console 錯誤
   node vs1.js [截圖資料夾] */
const c=require('./common');c.serveDept=true;const out=process.argv[2];
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const {b,mk,login}=await c.setup(__dirname+'/data_test.json');
/* real＝把自動化旗標蓋掉（導覽才會自動跑）；seen＝先當作看過導覽 */
const open=async(d,w,h,touch,{real=true,seen=false,rm=false}={})=>{c.q='?d='+d;const p=await mk(w,h,'light',touch);
  await p.context().addInitScript(([real,seen])=>{if(real)Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false});if(seen)localStorage.setItem('workboard:tour-nav1:guest','1')},[real,seen]);
  if(rm)await p.emulateMedia({reducedMotion:'reduce'});
  await p.reload();await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});await p.waitForTimeout(600);return p};
const tour=p=>p.evaluate(()=>{const t=document.getElementById('tour');if(!t||t.hidden)return null;const sk=t.querySelector('[data-tourskip]'),go=t.querySelector('[data-tournext]');
  return {txt:t.querySelector('.tour-t').textContent,n:t.querySelector('.tour-n').textContent,skip:sk.hidden?'':sk.textContent,go:go.hidden?'':go.textContent,
    hl:[...document.querySelectorAll('.tour-hl')].map(x=>x.dataset.tab||x.id||String(x.className)),in:(r=>r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1)(t.getBoundingClientRect())}});
const until=async(p,f,ms=7000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await p.waitForTimeout(150)}return false};
const mark=p=>p.evaluate(()=>localStorage.getItem('workboard:tour-nav1:guest'));
/* 一路按「下一步」到最後，收集每一步 */
const walk=async p=>{const all=[];for(let i=0;i<12;i++){const s=await tour(p);if(!s)break;all.push(s);if(s.go!=='下一步')break;await p.click('#tour [data-tournext]');await p.waitForTimeout(350)}return all};
const seg=(p,k)=>p.evaluate(k=>{const g=document.querySelector(`.layout>.sgroup[data-sec="${k}"]`),l=g&&g.querySelector(':scope>.sx-seg [role=tablist]');if(!l)return null;
  return {first:g.firstElementChild.classList.contains('sx-seg'),items:[...l.querySelectorAll('[role=tab]')].map(b=>b.textContent),sel:[...l.querySelectorAll('[aria-selected=true]')].map(b=>b.textContent).join(),shown:!!l.offsetParent,label:l.getAttribute('aria-label')}},k);
const hint=(p,k)=>p.evaluate(k=>{const i=document.querySelector(`#tabbar .tab[data-tab="${k}"] .tab-ind`);const a=getComputedStyle(i,'::after');return a.content!=='none'&&a.content!==''&&a.display!=='none'},k);

/* 1、2、3 秘書處手機：導覽 → 切換鈕 */
{const p=await open('secretariat',390,844,true);
 ok(await until(p,async()=>!!(await tour(p))),'秘書處：第一次進看板自動出現導覽');
 let s=await tour(p);ok(s&&/^導覽 1／\d+$/.test(s.n)&&/即時回報/.test(s.txt)&&s.hl.join()==='live'&&s.skip==='略過'&&s.go==='下一步'&&s.in,'第一步指著「即時回報」、有略過與下一步、氣泡在畫面內 '+JSON.stringify(s));
 if(out)await p.screenshot({path:out+'/導覽_秘書處_手機_1.png'});
 ok(await p.evaluate(()=>!document.querySelector('#tour')||!/跟著做一次/.test(document.querySelector('#tour .tour-t').textContent)),'導覽中不問「跟著做一次」');
 const all=[s,...(await walk(p)).slice(1)];const txt=all.map(x=>x.txt);
 ok(['live','progress','cal'].every((k,i)=>all[i]&&all[i].hl.join()===k),'依序指著工具列三格 '+all.map(x=>x.hl.join()).join('>'));
 ok(/每週報告就在下面那一條/.test(txt[0]),'即時回報那一步：每週報告在哪裡 '+txt[0]);
 ok(/七天/.test(txt[2])&&/日曆/.test(txt[2])&&/約人/.test(txt[2]),'未來一週那一步：七天內要做的事、排時間與約人按右上角的「日曆」');
 const long=all.find(x=>/長按/.test(x.txt));ok(long&&long.hl.join()==='live'&&/會議資料/.test(long.txt)&&/點名/.test(long.txt)&&/切換鈕/.test(long.txt),'長按那一步指著即時回報：長按或點切換鈕到會議資料、點名 '+(long&&long.txt));
 const bell=all.find(x=>/鈴鐺/.test(x.txt)),bellShown=await p.evaluate(()=>{const b=document.getElementById('notiBtn');return !!b&&!b.hidden&&!!b.getClientRects().length});
 ok(bellShown?!!bell&&bell.hl.join()==='notiBtn':!bell,'鈴鐺：看得到才講（'+(bellShown?'看得到':'唯讀看不到')+'）');
 const last=all[all.length-1];ok(/首頁/.test(last.txt)&&/主頁/.test(last.txt)&&last.go==='完成'&&last.skip===''&&/dh-home/.test(last.hl.join()),'最後一步指著首頁鈕、只有「完成」 '+JSON.stringify(last));
 ok(!/新手引導/.test(last.txt),'沒登入（不能編輯）：不提練習新增卡片');
 ok(all.every(x=>!/—|──/.test(x.txt)),'文字沒有破折號');
 await p.click('#tour [data-tournext]');await p.waitForTimeout(400);
 ok(!(await tour(p))&&await mark(p)==='1'&&await p.evaluate(()=>!document.querySelector('.tour-hl')),'按「完成」：收掉、外框拿掉、記在 workboard:tour-nav1:guest');
 /* 長按提示的小弧 */
 ok(await hint(p,'live')&&!(await hint(p,'progress'))&&!(await hint(p,'cal')),'只有即時回報（有長按選單）圖示右下有小弧');
 /* 切換鈕 */
 ok(!(await seg(p,'progress')),'進度頁沒有切換鈕');
 let g=await seg(p,'live');ok(g&&g.first&&g.shown&&g.items.join()==='即時回報,會議資料,點名'&&g.sel==='即時回報'&&/即時回報/.test(g.label),'即時回報頁最上面：即時回報｜會議資料｜點名，選到即時回報 '+JSON.stringify(g));
 ok(await p.evaluate(()=>!!document.querySelector('#wkBar')&&!document.querySelector('#wkBar').hidden),'每週報告那一條在下面');
 if(out)await p.screenshot({path:out+'/切換鈕_秘書處_手機_即時回報.png'});
 await p.click('.sgroup[data-sec=live] .sx-seg [data-k=attend]');await p.waitForTimeout(900);
 g=await seg(p,'attend');ok(await p.evaluate(()=>curSec)==='attend'&&g&&g.shown&&g.sel==='點名'&&await p.evaluate(()=>document.querySelector('#tabbar .tab.on')?.dataset.tab)==='live','點「點名」：到點名頁、那一頁上面的切換鈕選到點名、工具列鏡片停在即時回報');
 ok(await p.evaluate(()=>document.querySelector('#wkBar').hidden||getComputedStyle(document.querySelector('#wkBar')).opacity==='0'),'點名頁沒有每週報告那一條');
 await p.click('.sgroup[data-sec=attend] .sx-seg [data-k=agenda]');await p.waitForTimeout(900);
 g=await seg(p,'agenda');ok(await p.evaluate(()=>curSec)==='agenda'&&g&&g.shown&&g.sel==='會議資料','點「會議資料」：到會議資料頁、選到會議資料');
 if(out)await p.screenshot({path:out+'/切換鈕_秘書處_手機_會議資料.png'});
 /* 會議資料的全螢幕文件：關掉回到有切換鈕的這一頁 */
 if(await p.evaluate(()=>{const e=document.getElementById('agPeek');return !!e&&!!e.offsetParent})){
   await p.click('#agPeek');await p.waitForTimeout(1200);const opened=await p.evaluate(()=>!document.getElementById('agOv').hidden);
   await p.click('#agClose').catch(()=>{});await p.waitForTimeout(1200);
   ok(opened&&await p.evaluate(()=>document.getElementById('agOv').hidden&&curSec==='agenda')&&(await seg(p,'agenda')).shown,'會議資料文件打開後按「關閉」：回到會議資料頁，切換鈕在最上面');
 }else console.log('SKIP 會議資料入口沒顯示（沒權限）：不測全螢幕文件');
 await p.click('.sgroup[data-sec=agenda] .sx-seg [data-k=live]');await p.waitForTimeout(900);
 ok(await p.evaluate(()=>curSec)==='live'&&(await seg(p,'live')).sel==='即時回報','點「即時回報」回即時回報頁，選取跟著那一頁');
 /* 長按選單照舊 */
 const r=await p.evaluate(()=>{const b=document.querySelector('#tabbar .tab[data-tab=live]').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}});
 await p.mouse.move(r.x,r.y);await p.mouse.down();await p.waitForTimeout(650);await p.mouse.up();await p.waitForTimeout(500);
 ok(await p.evaluate(()=>{const m=document.getElementById('tbMenu');return !!m&&!m.hidden&&[...m.querySelectorAll('.tbm-opt')].map(o=>o.textContent.trim()).join()==='會議資料,點名'}),'長按即時回報的選單照舊');
 await p.keyboard.press('Escape');await p.waitForTimeout(400);
 /* 重新整理：不再出現 */
 await p.reload();await p.waitForTimeout(3500);ok(!(await tour(p)),'看過了：重新整理不再出現');
 ok(p.errs.length===0,'秘書處手機沒有錯誤 '+p.errs.join('|'));await p.close()}

/* 秘書處桌面：直立工具列也有切換鈕與小弧 */
{const p=await open('secretariat',1366,800,false,{seen:true});
 const g=await seg(p,'live');ok(g&&g.shown&&g.sel==='即時回報','桌面：即時回報頁最上面有切換鈕');
 ok(await p.evaluate(()=>{const s=document.querySelector('.sgroup[data-sec=live] .sx-seg [role=tablist]').getBoundingClientRect(),w=document.querySelector('#wkPane').getBoundingClientRect();return s.bottom<=w.top||s.right<=w.left}),'桌面：切換鈕跟右邊的每週報告不重疊');
 ok(await hint(p,'live')&&!(await hint(p,'progress')),'桌面：即時回報的圖示右下有小弧');
 await p.click('.sgroup[data-sec=live] .sx-seg [data-k=agenda]');await p.waitForTimeout(1100);
 ok(await p.evaluate(()=>curSec)==='agenda'&&(await seg(p,'agenda')).sel==='會議資料','桌面：點會議資料換頁');
 ok(await p.evaluate(()=>{const l=document.querySelector('.sgroup[data-sec=agenda] .lseg-lens'),b=document.querySelector('.sgroup[data-sec=agenda] [data-k=agenda]');const a=l.getBoundingClientRect(),c=b.getBoundingClientRect();return Math.abs((a.left+a.width/2)-(c.left+c.width/2))<4}),'鏡片停在會議資料那一格');
 if(out)await p.screenshot({path:out+'/切換鈕_秘書處_桌面_會議資料.png'});
 ok(!(await tour(p)),'看過導覽：不出現');
 ok(p.errs.length===0,'秘書處桌面沒有錯誤 '+p.errs.join('|'));await p.close()}

/* 權益部桌面：沒有切換鈕、沒有小弧、導覽不講長按；Esc＝略過 */
{const p=await open('rights',1366,800,false);
 ok(await until(p,async()=>!!(await tour(p))),'權益部桌面：導覽自動出現');
 ok(await p.evaluate(()=>!document.querySelector('.sx-seg'))&&!(await hint(p,'live')),'權益部：沒有切換鈕、沒有小弧');
 if(out)await p.screenshot({path:out+'/導覽_權益部_桌面_1.png'});
 const all=await walk(p);ok(all.length>=4&&!all.some(x=>/長按/.test(x.txt))&&/每週報告就在右邊/.test(all[0].txt),'權益部：說每週報告在右邊、沒有長按那一步（'+all.length+' 步）');
 ok(all.every(x=>x.in),'每一步氣泡都在畫面內');
 await p.evaluate(()=>{localStorage.removeItem('workboard:tour-nav1:guest')});await p.reload();await p.waitForTimeout(600);
 ok(await until(p,async()=>!!(await tour(p))),'清掉記號：再出現');
 await p.keyboard.press('Escape');await p.waitForTimeout(400);ok(!(await tour(p))&&await mark(p)==='1','Esc＝略過，也記下');
 /* 重看：使用說明最上面 */
 await p.evaluate(()=>{setShared('guide',true)});await p.waitForTimeout(1200);   /* 不等它：關掉設定才會結束 */
 ok(await p.locator('.gd-go [data-navtour-replay]').count()===1,'使用說明最上面有「重看導覽」');
 await p.click('.gd-go [data-navtour-replay]');await p.waitForTimeout(1500);
 let s=await tour(p);ok(s&&/^導覽 1／/.test(s.n)&&await p.evaluate(()=>!setOpen),'按「重看導覽」：設定收起、從第一步再看');
 await p.click('#tour [data-tourskip]');await p.waitForTimeout(400);ok(!(await tour(p)),'略過收掉');
 ok(p.errs.length===0,'權益部桌面沒有錯誤 '+p.errs.join('|'));await p.close()}

/* 會長室手機：長按那一步講自己／收藏，前兩格有小弧 */
{const p=await open('president',390,844,true);
 ok(await until(p,async()=>!!(await tour(p))),'會長室：導覽自動出現');
 const all=await walk(p),long=all.find(x=>/長按/.test(x.txt));
 ok(long&&/自己/.test(long.txt)&&/收藏/.test(long.txt)&&long.hl.join()==='live'&&!/切換鈕/.test(long.txt),'會長室：長按那一步講自己／收藏、指著即時回報 '+(long&&long.txt));
 ok((await hint(p,'live'))&&(await hint(p,'progress'))&&!(await hint(p,'cal')),'會長室：前兩格有小弧、未來一週沒有');
 ok(await p.evaluate(()=>[...document.querySelectorAll('.sx-seg')].every(x=>[...x.querySelectorAll('[role=tab]')].map(b=>b.textContent).join()==='即時回報,點名')&&!!document.querySelector('.sgroup[data-sec=live] .sx-seg')),'會長室：即時回報頁上方切換鈕＝即時回報｜點名（2026-12-15）');
 await p.click('#tour [data-tournext]');await p.waitForTimeout(300);
 ok(p.errs.length===0,'會長室沒有錯誤 '+p.errs.join('|'));await p.close()}

/* 自動化瀏覽器不自動跑 */
{const p=await open('rights',390,844,true,{real:false});await p.waitForTimeout(2500);
 ok(!(await tour(p)),'navigator.webdriver：導覽不自動出現');await p.close()}

/* 減少動態：氣泡沒有動畫 */
{const p=await open('rights',390,844,true,{rm:true});
 ok(await until(p,async()=>!!(await tour(p))),'減少動態：導覽照樣出現');
 ok(await p.evaluate(()=>document.getElementById('tour').getAnimations().length===0&&getComputedStyle(document.getElementById('tour')).transitionDuration.split(',').every(x=>parseFloat(x)===0)),'減少動態：氣泡沒有動畫與滑動');
 await p.close()}

/* 看完導覽接著登入（同一次開頁）：不連跑、這次不問「跟著做一次」；重新整理後照舊問 */
{const p=await open('rights',412,880,true);
 ok(await until(p,async()=>!!(await tour(p))),'登入前：導覽出現');
 await walk(p);await p.click('#tour [data-tournext]');await p.waitForTimeout(400);
 await login(p);await p.waitForTimeout(2200);
 ok(!(await tour(p)),'登入後同一次開頁：導覽不再跑、也不問跟著做一次');
 ok(await p.evaluate(()=>localStorage.getItem('workboard:tour-live3'))===null,'沒登入時看完：「跟著做一次」沒被當成問過');
 await p.reload();await p.waitForTimeout(3500);
 const s=await tour(p);ok(s&&/跟著做一次/.test(s.txt)&&s.go==='開始','重新整理：照舊在＋鈕上面問「跟著做一次」 '+JSON.stringify(s));
 /* 設定裡的「重看導覽」（能編輯的人跟「重看新手引導」放在一起） */
 await p.click('#tour [data-tourskip]');await p.waitForTimeout(300);
 await p.click('#setBtn');await p.waitForTimeout(900);
 ok(await p.locator('#setOv [data-navtour-replay]').count()===1&&await p.locator('#setOv [data-tour-replay]').count()===1,'設定有「重看導覽」與「重看新手引導」');
 await p.evaluate(()=>localStorage.removeItem('workboard:tour-live3'));
 await p.click('#setOv [data-navtour-replay]');await p.waitForTimeout(1500);
 const all=await walk(p),last=all[all.length-1];
 ok(all.length>=4&&/重看新手引導/.test(last.txt),'能編輯的人：最後一步多一句去設定練習 '+(last&&last.txt));
 await p.click('#tour [data-tournext]');await p.waitForTimeout(400);
 ok(await p.evaluate(()=>localStorage.getItem('workboard:tour-live3'))==='1','看完（說了在哪裡練習）：當作問過「跟著做一次」');
 ok(p.errs.length===0,'登入流程沒有錯誤 '+p.errs.join('|'));await p.close()}

await b.close();console.log(bad?`\n${bad} 項失敗`:'\n全部通過');process.exit(bad?1:0)})();
