/* 核心｜各區塊畫面：頁首、週報、甘特圖、議題卡片、即時回報、完成紀錄 */
/* 專案頁的標題列（DESIGN-next 第八節「專案看板最上面有抬頭：日期、總召、倒數」）：名稱＝專案名稱；上面的小標＝PROJECT、日期、倒數（D−N 還有 N 天、D+N 過了 N 天，
   以結束日為準、沒有就開始日）、專員的名字（讀得到才放）。都用 textContent 放。不是專案頁時不動（部門名、英文小標由 shell.js 放好） */
function projHead(){
  const p=projCur();if(!p)return;const nm=$("#dhName"),en=$("#dhEn"),d=p.end||p.start||"";
  const n=d?Math.round((pd(d.slice(0,10))-pd(today()))/864e5):null,who=(p.staff||[]).map(staffName).filter(x=>x&&x!==STAFF_GONE)[0]||"";
  document.title=p.title||CFG.dept.name;if(nm&&nm.textContent!==p.title)nm.textContent=p.title||"";
  const t=["PROJECT",...(d?[`${+d.slice(5,7)}/${+d.slice(8,10)}`,p.doneAt?"已結案":n===0?"D-DAY":n>0?`D−${n}`:`D+${-n}`]:[]),...(who?[who]:[])].join("　");
  if(en&&en.textContent!==t){en.textContent=t;en.hidden=false}
}
/* 專案頁標題列的圖示：專案自己挑的圖示（議題的 icon），沒挑就是旗子；不放活動部的標誌（專案是自己的一頁）。
   網址帶了 proj 但資料讀進來後找不到這個專案＝一般的活動部看板，這時才補上活動部標誌 */
function projLogo(){
  const lg=$(".dhead .dh-logo");if(!lg||!PROJ_ID)return;const p=projCur();
  if(!p&&!(state.savedAt||state.issues.length||state.events.length))return;
  const k=p?(ICO_PICK.includes(p.icon)?p.icon:"flag"):"";if(lg.dataset.k===k)return;lg.dataset.k=k;lg.classList.toggle("dh-pji",!!p);
  if(p)lg.innerHTML=ico(k,"solo");else{lg.textContent="";PageFx.svg(deptLogo(CFG.deptId)).then(s=>{if(s&&!lg.firstChild&&!projCur())lg.append(s)})}
}
function renderHeader(){
  document.title=CFG.dept.name;renderHero();projHead();projLogo();
  $("#saveInfo").textContent=readOnly()?`更新於 ${fmt(state.savedAt)||"—"}`
    :fsMode()?"":(state.savedAt?`上次儲存 ${state.savedAt}${state.savedBy?`（${state.savedBy}）`:""}`:"尚未儲存")+(cloudOn()?` · ${({ok:"雲端已同步",empty:"雲端尚無資料，儲存後建立",offline:"離線中",limited:"GitHub 讀取次數暫時用完",error:"雲端讀取失敗"})[cloud.status]||"連線雲端中…"}${cloudOn()&&!ghToken()&&loggedIn()?" · 這台裝置沒有連上雲端，儲存只會留在這台裝置":""}`:"")+(localOK?"":" · 這個瀏覽器無法本機保存，請用「匯出備份」");
  offlinePill();notiBadge();if(notiOpen)renderNoti();
  /* 2026-11-06：頁首的「編輯／取消／儲存」拿掉，改成每張卡片自己的「編輯」與「取消｜儲存」（render.js 的單卡編輯） */
}

/* 標題列（shell.js 的 .dhead）：只改有變的地方，節點一直留著。
   唯讀標籤＝沒有編輯權限的單位或唯讀檢視中；眼睛鈕＝可編輯的單位才有（render.js 的 deptCan、roView）；通知鈕＝沒有權限、唯讀檢視時不出現（DESIGN-next 第十四節） */
/* 標題列左上角：部門主頁是「首頁」（去各部門總覽），比部門主頁更深的頁面（Back 疊著任何一層：設定與它底下的各子頁、通知與行事曆、卡片詳情、工作報告、編輯紀錄；或進度的議題詳情）
   自動換成「上一頁」，按了關掉最上面一層；一路退回部門主頁才變回首頁。切換底部分頁不算更深（切換時設定、通知會先收起來）。圖示與無障礙名稱一起換。 */
function homeUp(){
  if(typeof setOpen!=="undefined"&&setOpen&&Back.top()==="settings"){if(paneKey)paneClose();else closeSettings();return}   /* 桌面設定的右側面板：先收面板，再關設定（跟 Esc 一樣） */
  if(Back.up())return;
  if(progOpen&&curSec==="progress")progShow(null);
}
/* 圓鈕展開的選項（nav.js 的 fabOpen）雖然佔一筆返回紀錄，但不算「更深一頁」：左上鍵不換成上一頁（換了會在淡暗背景後面閃一下） */
const homeDeep=()=>Back.depth()-(Back.has("fab")?1:0)>0||(!!progOpen&&curSec==="progress");
function homeSync(){
  const home=$(".dhead .dh-home");if(!home)return;
  const deep=homeDeep();if(home.classList.contains("up")===deep&&home.firstElementChild)return;
  home.classList.toggle("up",deep);home.setAttribute("aria-label",deep?"上一頁":"首頁");
  home.innerHTML=ico(deep?"back":"home","solo");
  if(!reduceMotion()&&home.isConnected)home.firstElementChild.animate([{opacity:0,transform:deep?"translateX(8px)":"scale(.8)"},{opacity:1,transform:"none"}],{duration:260,easing:"cubic-bezier(.2,.9,.25,1)"});
}
/* 左上鍵（首頁／上一頁）：更深的頁面＝退一層；主頁＝離開看板。設定面板裡改到一半的內容（標籤、人員…）退出時才存（nav.js 的 paneJob），
   存檔還沒完成就離開頁面會丟掉，所以離開前先等 paneJob 結束；連按也一樣（第二下變成首頁鍵時，存檔還在跑）。 */
let homeLeaving=false;
document.addEventListener("click",async e=>{
  const a=e.target.closest&&e.target.closest(".dhead .dh-home");if(!a||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  if(homeDeep()){e.preventDefault();e.stopPropagation();homeUp();return}
  if(!paneJob)return;   /* 沒有未完成的存檔：照一般連結（pagefx.js 的站內換頁）離開 */
  e.preventDefault();e.stopPropagation();if(homeLeaving)return;
  homeLeaving=true;try{await paneJob}catch(_){}homeLeaving=false;
  if(!homeDeep())PageFx.leave(a.href,/\/home\.html$/.test(new URL(a.href).pathname));   /* 等的時候又打開了別層：不離開 */
},true);
function renderHero(){
  const home=$(".dhead .dh-home"),eye=$("#peekBtn"),nb=$("#notiBtn");if(!home)return;
  homeSync();   /* 骨架（shell.js）載入時還沒有 icon 可用，第一次畫時補上；之後依層級換首頁／上一頁 */
  if(!eye.firstElementChild)eye.innerHTML=ico("eye","solo");
  if(!nb.querySelector(".ico"))nb.insertAdjacentHTML("afterbegin",ico("bell","solo"));
  if(roView&&!deptCan())roView=false;   /* 登出、權限被撤掉：唯讀檢視跟著結束 */
  Anim.toggle($("#dhRo"),deptRO(),{collapse:true});
  Anim.toggle(eye,deptCan()&&!isOffline());eye.setAttribute("aria-pressed",String(roView));eye.classList.toggle("on",roView);
  /* 離線時整頁本來就唯讀，眼睛鈕（唯讀檢視）沒有作用，收起來讓「離線中」不把部門名稱擠成一個字 */
  Anim.toggle(nb,!deptRO(),{collapse:true});   /* 鈴鐺從寬度收到 0，眼睛鈕跟著排版滑過去（Anim.toggle 的 collapse） */
  if(notiOpen&&deptRO())closeNoti(true);   /* 通知與行事曆那一頁開著時變成唯讀（唯讀檢視、權限被撤）：直接回原分頁（notify.js） */
  if(setOpen&&roView)closeSettings(true);   /* 設定開著時按眼睛鈕（ui-09 起設定是部門內的一頁，標題列按得到）：唯讀檢視沒有設定鍵，設定直接收起（面板裡改到一半的照離開處理） */
  hsBar();   /* 搜尋列（search.js）：每個分頁都有 */
  weekDotSync();
}

/* ---------- 每週報告（原「每週概述」，2026-11-21 搬進完成紀錄）：完成紀錄每一週的最上方。
   2026-12-14 重做（DievE：0 學習成本；大家不知道每週收哪天到哪天；卡片跟報告連動不夠深，都跑去手打；介面醜又不直覺）：
   - 一週的頁面放的是「這一週做的事、下週一開會用」那一份：頁面週一 w → 那一輪 k＝w＋7（util.js 的 rpKey：上週一 10:00 到這個週一 10:00）。
   - 一張卡（.wr-card）：最上面「每週報告」＋秘書處批閱狀態；大字「12/21（一）的會議用」；收錄範圍「從 12/14（一）10:00 到 12/21（一）10:00」中間一條時間條（這一輪走到哪了）；
     一句還剩多久截止。下面兩個清單「這週完成的事」「這週還在推動的事」，全部從卡片自動帶（weekly.js 的 weeklyParts、wkProg），點一項就打開那張卡（data-wrcard，search.js 的 hsGo），
     要改字就改卡片；能編輯的人每項右邊一個開關（放不放進報告）。這一輪沒更新的卡片收在最下面「沒有更新的卡片」，打開開關就放進去。
   - 不能手打（拿掉「自己改一份」「編輯」「+ 新增」）。以前手打存的版本照樣顯示（這一輪有的話，交給秘書處的還是那份，可以「換回自動整理」）。
   - 過去的週：存起來的那一份畫成同樣兩個清單（wkParse 認得的格式），認不得的照原文；只能看、複製。
   - 公文格式只在「複製文字」（與秘書處的會議資料）。按鈕事件在 events.js */
function repHTML(w,flat){
  if(projCur())return "";   /* 專案頁（活動期間的臨時區塊）只有這個專案的完成紀錄；每週報告是活動部的，在活動部自己的頁面看（2026-12-21） */
  const k=addDays(w,7),W=rpWin(k),cur=k===repWeek(),ed=cur&&canEdit();
  const rs=wkRound(k).sort((a,b)=>b.date.localeCompare(a.date)),sent=wkSent(rs),own=sent&&!wkLive(sent)?sent:null;
  const md=d=>fmt(d).slice(5);
  /* 一項：標題（點了打開那張卡）＋小字（勾起來的行、完成／更新日期）＋能編輯時右邊的開關 */
  const row=(o)=>{const sw=o.sw,t=`<b>${esc(o.t)}</b>${o.sub&&o.sub.length?`<small class="wr-sub">${o.sub.map(esc).join("、")}</small>`:""}${o.meta?`<small class="wr-meta">${esc(o.meta)}</small>`:""}`;
    return `<li class="wr-li${sw&&!sw.on?" off":""}">${o.go?`<button type="button" class="wr-t" data-wrcard="${esc(o.go)}" aria-label="打開「${esc(o.t)}」">${t}</button>`:`<span class="wr-t">${t}</span>`}${sw?`<button type="button" class="sw${sw.on?" on":""}" role="switch" aria-checked="${sw.on}" aria-label="${esc(o.t)}：${sw.on?"在報告裡":"不在報告裡"}" ${sw.a}><i></i></button>`:""}</li>`};
  const sec=(h,rows,n,none,extra="")=>`<section class="wr-sec"><h4 class="wr-h">${h}<span class="num">${n}</span></h4>${rows.length?`<ul class="wr-ul">${rows.join("")}</ul>`:`<p class="wr-none">${none}</p>`}${extra}</section>`;
  /* 上半部：會議日、收錄範圍、時間條 */
  const now=nowTaipei(),ms=x=>new Date(x.replace(" ","T")+":00+08:00").getTime(),p=cur?clamp((Date.now()-ms(W.from))/(ms(W.to)-ms(W.from))*100):100;
  let left="";if(cur){const m=Math.max(0,Math.round((ms(W.to)-Date.now())/6e4)),dd=Math.floor(m/1440),hh=Math.floor(m%1440/60);left=`還有 ${dd?dd+" 天 ":""}${dd||hh?hh+" 小時":Math.max(1,m%60)+" 分"}截止，之後的進度算下一份。`}
  const head=`<header class="wr-hd"><div class="wr-top"><b class="wk-rt">每週報告</b>${wkStatusHTML(wkStatus(k))}</div>
    <p class="wr-for">${esc(rpTxt(k).replace(/\s.*$/,""))}的會議用</p>
    <div class="wr-span"><span class="wr-end"><small>從</small>${esc(rpTxt(W.from))}</span><span class="wr-bar${cur?"":" done"}" role="img" aria-label="${cur?`這一輪過了 ${Math.round(p)}%`:"已截止"}"><i style="width:${cssNum(p).toFixed(1)}%"></i></span><span class="wr-end"><small>到</small>${esc(rpTxt(W.to))}</span></div>
    <p class="wr-left">${cur?esc(left):"已截止"}</p></header>`;
  const copyB=`<button type="button" class="icon" data-copyweek>複製文字</button>`;
  let body="";
  if(cur&&!own){
    const r=weekLive(),sk=new Set((wkSys(k)||{}).skip||[]);
    const doneRow=x=>row({t:x.t,sub:x.sub,meta:x.kind==="issue"?"議題結案 "+md(x.d):x.kind==="live"?"還在進行，這幾項做完了":"完成 "+md(x.d),go:x.kind+":"+x.id,sw:ed?{on:!sk.has(x.k),a:`data-wkskip="${esc(x.k)}"`}:null});
    const P=wkProg(state,k,{order:liveOrder()}),inP=P.filter(x=>x.auto||x.pin),rest=P.filter(x=>!x.auto&&!x.pin);
    const progRow=x=>row({t:x.e.name,meta:x.auto?"更新 "+md(String(x.e.touchedAt||x.e.createdAt||"").replace("T"," ")):x.pin?"這週沒更新，手動放進來":"這週沒更新",go:"live:"+x.e.id,sw:ed?{on:x.on,a:`data-wkprog="${esc(x.e.id)}"`}:null});
    const doneRows=(ed?r.all:r.done).map(doneRow),progRows=(ed?inP:inP.filter(x=>x.on)).map(progRow);
    const fold=ed&&rest.length?`<details class="wr-more"><summary>沒有更新的卡片<span class="num">${rest.length}</span></summary><p class="wr-none">這一輪沒動過的卡片。要在會議上提，打開開關就放進報告。</p><ul class="wr-ul">${rest.map(progRow).join("")}</ul></details>`:"";
    const cnt=(on,all)=>on===all?on:`${on}／${all}`;   /* 有關掉的項目：寫「放進報告的／列出的」，跟清單對得上（2026-12-16 每日檢查發現數字只算開著的） */
    body=`<div class="wr-lists">${sec("這週完成的事",doneRows,cnt(r.done.length,doneRows.length),"這一輪還沒有完成的事")}${sec("這週還在推動的事",progRows,cnt(r.rep.length,progRows.length),"這一輪還沒有更新的卡片",fold)}</div>`;
  }else{
    const x=own||sent;
    if(x){const P=wkParse(x.text);
      body=P?`<div class="wr-lists">${sec("這週完成的事",P.done.map(y=>row({t:y.t,sub:y.sub})),P.done.length,"沒有完成的事")}${sec("這週還在推動的事",P.rep.map(y=>row({t:y.t})),P.rep.length,"沒有還在推動的事")}</div>`:`<div class="week-text">${String(x.text||"").split("\n").map(l=>`<span class="wl">${l.trim()?esc(l):"&nbsp;"}</span>`).join("")}</div>`;
      if(own&&cur)body=`<div class="wr-own"><p>秘書處現在拿到的是你們之前手打的這一份，不會跟著卡片更新。</p>${canEdit()?`<button type="button" class="icon" data-wksys>換回自動整理</button>`:""}</div>`+body;
    }else body=`<p class="wr-none wr-empty">${cur?"這一輪還沒有內容，卡片一有進度就會自動出現。":"這一輪沒有報告。"}</p>`;
  }
  const hint=cur?`<p class="wr-hint">${own?"":"全部從即時回報的卡片自動帶進來。要改字，點那一項去改卡片。"}</p>`:`<p class="wr-hint"></p>`;
  /* 同一輪其他存起來的版本（以前手動新增的）：收起來，只能看、刪 */
  const others=rs.filter(x=>x!==(own||sent)&&!(cur&&wkLive(x))&&String(x.text||"").trim());
  const old=others.map(x=>`<details class="week wr-old" data-week="${esc(x.id)}"><summary><b class="wk-rt">其他版本</b><span class="num">${esc(md(x.date))}</span>${fsDelOk()&&!String(x.id).startsWith("wauto")?`<button type="button" class="icon danger auth-only week-del" data-delweek aria-label="刪除 ${esc(fmt(x.date))} 的每週報告">刪除</button>`:""}</summary><div class="week-text">${String(x.text).split("\n").map(l=>`<span class="wl">${l.trim()?esc(l):"&nbsp;"}</span>`).join("")}</div></details>`).join("");
  return `<div class="wk-rep${flat?" flat":""}" aria-label="每週報告"><section class="wr-card" data-week="${cur&&!own?"sys":esc((own||sent||{}).id||"none")}">${head}${body}<footer class="wr-ft">${hint}${cur||sent?copyB:""}</footer></section>${old}</div>`;
}

/* 細刻度（會長室追蹤、工作報告的期間甘特圖用；看板的甘特圖從 ui-12 起改用滑桿式時程條 sliderHTML）：n 根細直線排滿整條；s～e＝議題期間（%），t＝今天（%；在範圍外就給 -1 或 101）。
   期間外＝淡色短刻度、期間內已過＝深色長刻度、期間內還沒到＝灰色中刻度、今天那一根＝綠色最高 */
function ticksHTML(n,s,e,t){
  const half=50/n;let h="";
  for(let i=0;i<n;i++){const p=(i+.5)/n*100,inR=p>=s-half&&p<=e+half,now=inR&&Math.abs(p-t)<=half;h+=`<i class="${now?"now":!inR?"":p<t?"on":"in"}"></i>`}
  return `<div class="tk" aria-hidden="true">${h}</div>`;
}
let ganttSeg=null;
let ganttSel=null;   /* 甘特圖上「選中的議題」＝最後打開過詳情的那一個（progShow 記下；只在這次開頁有效、不存）：時程條的已過段用選中色 */
function renderGantt(){
  $("#rStart").value=state.range.start;$("#rEnd").value=state.range.end;
  /* 全部／上學期／下學期：液態分段切換（anim.js 的 LiquidSeg）；在骨架裡、不跟著重畫，換的時候舊圖淡出、新圖淡入 */
  if(!ganttSeg&&$("#gTerm"))ganttSeg=new LiquidSeg($("#gTerm"),{onPick:k=>{Anim.swap($("#gantt"),()=>{ganttTerm=k;renderGantt();layoutAll()},"fade")}});
  if(ganttSeg&&!ganttTerm&&ganttSeg.cur!==["all","up","down"].indexOf(gTermNow()))ganttSeg.set(gTermNow(),true);   /* 還沒臨時切過：跟著設定的學期 */
  const ms=months(),tp=pos(today()),[s0,e0]=rangeMs(),inRange=Date.now()>s0&&Date.now()<e0;
  /* 上學期／下學期只列期間碰到那段的議題；「全部」與還沒填期間的照舊全列 */
  /* 會長室的「收藏」（長按工具列的進度，follow.js 的 favPick）：只列收藏的別的部門議題；「自己」只列自己的。標題跟著換，+ 議題、編輯、時間軸範圍藏起來（board.css「會長室的自己／收藏」） */
  const fvw=favOn("progress");
  if(CFG.follow){$("#progPanel").classList.toggle("fav-v",fvw);$("#ganttH").textContent=fvw?`收藏的${ISS}`:ISS==="專案"?"專案":"進度"}
  const act=fvw?[]:activeIssues(),inView=i=>gTermNow()==="all"||!hasDates(i)||(([a,b])=>pd(a).getTime()<e0&&pd(b).getTime()>=s0)(issueSpan(i));
  const all=act.filter(inView),list=all.filter(hasDates),undated=all.filter(i=>!hasDates(i));
  const narrow=innerWidth<640,nameW=narrow?104:170;
  /* 手機看單一學期（6 個月）時，時間軸剛好塞進畫面寬，不用左右滑（2026-11-06）；看「全部」照舊依月份數加寬、可以左右滑 */
  const fit=narrow&&gTermNow()!=="all",avail=Math.max(220,($("#gantt").clientWidth||360)-nameW-14);   /* 14：列的左右內距，不然會多出一點點要滑 */
  const width=fit?avail:Math.max(narrow?360:640,ms.length*(narrow?84:130));
  /* 每一列＝滑桿式時程條（ui-12，DESIGN.md 第八節；跟議題詳情同一個元件 sliderHTML）：條只畫在議題期間，把手＝今天在期間的位置。
     今天＝每列一條細綠線（在條的後面，從把手上下露出來），時間軸上方綠色小膠囊寫日期 */
  const grid=inRange?`<span class="today" style="left:${tp}%"></span>`:"";
  let h=`<div style="min-width:${width+nameW}px"><div class="g-row"><div class="g-name g-nh sub">${ISS}</div><div class="g-axis">${inRange?`<span class="today-tag" style="left:${tp}%">今天 ${fmt(today()).slice(5)}</span>`:""}${ms.map((m,k)=>`<span style="left:${pos(ymd(m))}%">${!fit&&(k===0||m.getMonth()===0)?m.getFullYear()+"/":""}${m.getMonth()+1}月</span>`).join("")}</div></div>`;
  /* 會長收藏的別的部門的進度（follow.js 的 favItems）：跟自己的列同一種，只是名稱列寫部門、名稱是連到原看板進度的連結，不能拖、不能改 */
  const favA=fvw?favItems().issue:[],favI=favA.filter(x=>inView(x.i)&&hasDates(x.i)),favU=favA.filter(x=>!hasDates(x.i));
  const favLink=(it,fd)=>`<a class="g-fav-t" href="index.html?d=${encodeURIComponent(fd)}&amp;tab=progress">${esc(it.title)}</a>`;
  const rowOf=(it,fd)=>{
    let s=it.start,e=it.end;if(e<s)[s,e]=[e,s];
    /* p：把手的位置（%）＝今天在條上的位置，不四捨五入（才跟今天線對齊）；還沒開始＝0（把手在最左）、已經結束＝100（最右）。
       期間超出時間軸範圍時條被切在範圍邊緣，把手照樣對齊今天線 */
    const l=pos(s),r=pos(e),w=Math.max(.8,r-l),p=r>l?clamp((tp-l)/(r-l)*100):tp>=l?100:0;
    /* 註記（DESIGN.md 第八節：不用小圓點）：最新一筆＝深色膠囊標籤＋細線連到條；其他＝條上方的短線（位置照日期，滑過才顯示標籤）；還沒勾的處理紀錄 .pend 半透明 */
    const gL=latestMarkerId(it.markers.filter(m=>m.date));const mk=it.markers.filter(m=>m.date).map(m=>{const x=pos(m.date);return `<span class="g-mk ${x<6?"edgeL":x>94?"edgeR":""} ${m.id!==gL?"quiet":""}${mkPending(m)?" pend":""}" style="left:${x}%"><span class="stem"></span><span class="lbl">${esc(m.text)}</span></span>`}).join("");
    const dates=`${esc(fmt(s).slice(5))} – ${esc(fmt(e).slice(5))}`;
    return fd?`<div class="g-row g-issue g-fav" data-fk="gf${esc(fd)}${esc(it.id)}"><div class="g-name">${favLink(it,fd)}<span class="sub" style="font-size:11.5px">${esc(deptName(fd))} · ${dates}</span></div>
      <div class="g-track">${grid}${sliderHTML(it,{l,w,p,sel:false})}${mk}</div></div>`
    :`<div class="g-row g-issue" data-jump="${esc(it.id)}" data-fk="g${esc(it.id)}"><div class="g-name"><a href="#" data-jump="${esc(it.id)}">${esc(it.title)}</a><span class="sub" style="font-size:11.5px">${dates}</span></div>
      <div class="g-track">${grid}${sliderHTML(it,{l,w,p,sel:it.id===ganttSel})}${mk}</div></div>`;
  };
  h+=list.map(it=>rowOf(it)).join("")+favI.map(x=>rowOf(x.i,x.dept)).join("");
  /* 還沒填期間的議題也列出來（沒有條），才點得到詳情去補日期 */
  h+=undated.map(it=>`<div class="g-row g-issue g-undated" data-jump="${esc(it.id)}" data-fk="g${esc(it.id)}"><div class="g-name"><a href="#" data-jump="${esc(it.id)}">${esc(it.title)}</a><span class="sub" style="font-size:11.5px">未排程</span></div><div class="g-track">${grid}</div></div>`).join("");
  h+="</div>";
  /* 空狀態：唯讀＝「目前沒有進行中的議題」；已登入＝只寫狀態（DESIGN.md「介面不放教學說明文字」；ui-11）；github 模式還沒登入的照舊 */
  h=h.replace(/<\/div>$/,favU.map(x=>`<div class="g-row g-issue g-fav g-undated" data-fk="gf${esc(x.dept)}${esc(x.i.id)}"><div class="g-name">${favLink(x.i,x.dept)}<span class="sub" style="font-size:11.5px">${esc(deptName(x.dept))} · 未排程</span></div><div class="g-track">${grid}</div></div>`).join("")+"</div>");
  if(fvw){if(!favA.length)h+=`<p class="empty">目前沒有收藏的${ISS}。</p>`;else if(!favI.length&&!favU.length)h+=`<p class="empty">這段期間沒有收藏的${ISS}。</p>`}
  else if(!act.length)h+=`<p class="empty">${boardLocked()?`目前沒有進行中的${ISS}。`:loggedIn()?`還沒有${ISS}。`:`還沒有${ISS}，登入後按「+ ${ISS}」開始。`}</p>`;
  else if(!all.length)h+=`<p class="empty">這段期間沒有${ISS}。</p>`;
  morphTo($("#gantt"),h);   /* 原位更新（morph.js）：沒變的列、時程條、註記都是同一個節點 */
}

/* 階段標籤與連結按鈕（只顯示；編輯中改用逐欄編輯的「階段」「超連結」欄） */
function tagsHTML(it){return it.tags.map((g,k)=>`<span class="tag ${k===it.cur?"cur":k<it.cur?"past":""}">${esc(g)}</span>`).join("")}
function linkHTML(l){return `<a class="link" style="--c:${cssColor(l.color)}" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">${esc(l.name)}</a>`}
function latestMarkerId(list){
  const dated=list.filter(m=>m.date).sort((a,b)=>a.date.localeCompare(b.date)||a.at-b.at);
  const pick=dated.length?dated[dated.length-1]:[...list].sort((a,b)=>a.at-b.at).pop();
  return pick&&pick.id;
}
function markerHTML(m,latest,it){
  const at=cssNum(mkAt(it,m),50),edge=at<18?"edgeL":at>82?"edgeR":"";
  return `<div class="marker ${m.pos==="down"?"down":"up"} ${edge} ${latest&&m.id!==latest?"quiet":""}" style="left:${at}%;--mc:${cssColor(m.color,MARK_COLORS[0])}" data-marker="${esc(m.id)}"><span class="stem"></span><span class="dot"></span><span class="lbl">${m.date?`<span class="num">${esc(fmt(m.date).slice(5))}</span> `:""}${esc(m.text)}</span></div>`;
}

const sortedMarkers=it=>[...it.markers].sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999")||a.at-b.at);
function logHTML(it){
  const ms=sortedMarkers(it);if(!ms.length)return "";
  return `<details class="log" open><summary>處理紀錄<span class="count">${ms.length}</span></summary><ol>${ms.map(m=>`<li${mkPending(m)?' class="pend"':""}><span class="log-dot" style="background:${cssColor(m.color,MARK_COLORS[0])}"></span><span class="num log-d">${m.date?esc(fmt(m.date)):"—"}</span>${m.stage?`<span class="tag cur sm">${esc(m.stage)}</span>`:""}<span>${esc(m.text)}</span>${m.evId?`<span class="sub">（即時回報）</span>`:""}</li>`).join("")}</ol></details>`;
}

/* ---------- 滑桿式時程條（DESIGN.md／DESIGN-next 第八節：比照 Android Material 的音量滑桿；議題詳情與甘特圖每一列共用） ----------
   已過的一段、直立把手、還沒到的一段，三者之間留縫（外觀在 board.css「滑桿式時程條」）。
   議題詳情：整條＝開始日到結束日，把手中心＝時程百分比（schedPct，跟「時程 N%」同一個數）；未排程沒有把手、整條是還沒到的那段。
   條上放名稱與百分比、負責人（每人一格，名字第一個字）；位置由 slFit 依實際寬度決定，動畫在 slAnim。
   g（甘特圖的一列，renderGantt）＝{l,w,p,sel}：條只畫在議題期間（left l%、寬 w%）、把手在 p%、sel＝選中的議題（已過段用選中色）；緊湊尺寸（.g），不放名稱、百分比、負責人（名稱在左邊那欄）。
   把手在 0（還沒開始）／100（已經結束）時加 at0／at100：沒有長度的那一段不畫 */
const SL_HW=5,SL_GAP=5,SL_PAD=14,SL_END=22,SL_CW=24,SL_CG=4;   /* 跟 board.css 同一組（議題詳情的尺寸）：把手寬、縫、文字內距、右端小點、負責人一格的寬與間距（「+N」的寬照實際量，slFit）；把手高出條多少照 CSS 的 --sl-ov 讀（layoutTrack） */
function sliderHTML(it,g){
  const p=g?Math.round(g.p*1000)/1000:schedPct(it),names=g?[]:staffNames(it.staff);
  const cls=(g?"g-bar g":"c-bar")+" sl"+(p==null?" none":p<=0?" at0":p>=100?" at100":"")+(g&&g.sel?" sel":"");
  return `<div class="${cls}" style="${g?`left:${cssNum(g.l)}%;width:${cssNum(g.w)}%;`:""}--p:${cssNum(p,0)}%" data-p="${p==null?"":cssNum(p,0)}" aria-hidden="true">
        <span class="sl-a"></span><span class="sl-h"></span><span class="sl-b"></span>
        ${g?"":`<span class="sl-lb"><b>${esc(it.title)}</b><i class="num">${p==null?"未排程":cssNum(p,0)+"%"}</i></span>`}
        ${names.length?`<span class="sl-avs">${names.map(n=>`<span class="sl-av">${esc(Array.from(n)[0]||"")}</span>`).join("")}<span class="sl-av sl-more num" hidden></span></span>`:""}
      </div>`;
}
/* 名稱與百分比不能被把手蓋住：先放比較長的那一段裡（已過＝lb-a、還沒到＝lb-b，另一段放得下就換過去），兩段都放不下移到條的上方（lb-up）。
   負責人靠還沒到那段的右端；放不下時前面幾格照放、其餘收成「+N」，連「+N」都放不下就不放（手機一律不放，看下面議題區塊的專員列）。
   回傳名稱移到上方時要多留的高度（layoutTrack 用） */
function slFit(bar){
  const W=bar.clientWidth,none=bar.dataset.p==="",x=none?0:cssNum(bar.dataset.p)/100*W;
  const a=none?0:x-SL_HW/2-SL_GAP,b=none?W:W-x-SL_HW/2-SL_GAP;
  const lb=bar.querySelector(".sl-lb"),lw=lb.offsetWidth,box=bar.querySelector(".sl-avs");
  const chips=box&&getComputedStyle(box).display!=="none"?[...box.querySelectorAll(".sl-av:not(.sl-more)")]:[],more=box&&box.querySelector(".sl-more");
  let mw=0;if(chips.length){more.textContent="+"+chips.length;more.hidden=false;mw=more.offsetWidth}   /* 「+N」的寬照實際量（N 最多是全部人數，兩位數也放得下） */
  const avMin=chips.length?mw+8:0;   /* 名稱跟負責人擠在還沒到那段時，至少留一格「+N」 */
  let at="up";
  for(const k of !none&&x>=W/2?["a","b"]:["b","a"])if(lw<=(k==="a"?a-2*SL_PAD:b-SL_PAD-SL_END-avMin)){at=k;break}
  ["a","b","up"].forEach(k=>bar.classList.toggle("lb-"+k,k===at));
  if(chips.length){
    const room=b-SL_END-SL_PAD-(at==="b"?lw+8:0),n=chips.length;
    let k=n*(SL_CW+SL_CG)-SL_CG<=room?n:Math.floor((room-mw)/(SL_CW+SL_CG));
    const fit=k>=0;k=Math.max(0,k);
    chips.forEach((c,i)=>{c.hidden=!fit||i>=k});
    more.hidden=!fit||k>=n;more.textContent=fit&&k<n?`+${n-k}`:"";
  }
  return at==="up"?lb.offsetHeight+6:0;
}
/* 把手從 from（百分比）滑到現在的位置，兩段跟著伸縮（只動 transform；from＝0 是剛打開詳情的進場）。關掉動態時直接到結果 */
function slAnim(bar,from){
  if(!bar||reduceMotion()||bar.dataset.p==="")return;
  const W=bar.clientWidth,to=cssNum(bar.dataset.p);if(!W||from===to)return;
  const seg=p=>[Math.max(0,p/100*W-SL_HW/2-SL_GAP),Math.max(0,W-p/100*W-SL_HW/2-SL_GAP)],[a0,b0]=seg(from),[a1,b1]=seg(to);
  const o={duration:MO.slow,easing:"cubic-bezier(.25,1.12,.4,1)"},q=s=>bar.querySelector(s);
  q(".sl-h").animate([{transform:`translateX(${(from-to)/100*W}px)`},{transform:"none"}],o);
  if(a1>0)q(".sl-a").animate([{transform:`scaleX(${a0/a1})`},{transform:"none"}],o);
  if(b1>0)q(".sl-b").animate([{transform:`scaleX(${b0/b1})`},{transform:"none"}],o);
  q(".sl-lb").animate([{opacity:0},{opacity:1}],{duration:MO.base,delay:MO.fast,easing:MO.out,fill:"backwards"});
}

/* stack marker labels into lanes so many markers never overlap */
const LH=22;
/* 一條時程的排版分三段：量（這個函式本身）→ 寫位置（回傳的函式）→ 甘特圖再量一次列高、寫名稱對齊（再回傳的兩層函式）。
   分段是為了很多條一起排時（layoutTracks）先全部量完再全部寫：一條一條「量了又寫」，每一條都逼瀏覽器重新排版一次，甘特圖列數一多換分頁就卡 */
function trackPlan(tr){
  const isG=tr.classList.contains("g-track"),W=tr.clientWidth;if(!W||!tr.querySelector(".g-bar,.c-bar"))return;   /* 未排程的甘特列沒有條 */
  /* 滑桿式時程條：把手比條上下各高出 ov（CSS 的 --sl-ov，議題詳情與甘特圖的緊湊尺寸不同）；議題詳情的名稱與百分比移到條上方時再多 lift，註記都往上讓 */
  const sl=tr.querySelector(".sl"),lift=sl&&!isG?slFit(sl):0,ov=sl?cssNum(parseFloat(getComputedStyle(sl).getPropertyValue("--sl-ov")),0):0;
  const barH=sl?sl.offsetHeight:16,dotH=isG?0:16,gap=isG?3:4;   /* 註記都放在條的「上方」、不疊在條上：甘特圖沒有小點（標籤或短線）；議題詳情是 16px 細長條（2026-11-06 使用者：長條疊在刻度上又半透明很粗糙） */
  const lanes={up:[],down:[]},info=[];
  [...tr.querySelectorAll(isG?".g-mk":".marker")].sort((a,b)=>parseFloat(a.style.left)-parseFloat(b.style.left)).forEach(m=>{
    const side=!isG&&m.classList.contains("down")?"down":"up";
    const lbl=m.querySelector(".lbl"),w=lbl.offsetWidth,x=parseFloat(m.style.left)/100*W;
    const s=m.classList.contains("edgeL")?x-(isG?8:10):m.classList.contains("edgeR")?x-w+(isG?8:10):x-w/2;
    if(m.classList.contains("quiet")){info.push({m,lbl,side,k:0,quiet:true});return}
    const L=lanes[side];let k=L.findIndex(end=>end+6<=s);if(k<0){k=L.length;L.push(0)}L[k]=s+w;
    info.push({m,lbl,side,k});
  });
  const nUp=lanes.up.length,nDown=lanes.down.length;
  const barTop=(isG?6:8)+nUp*LH+(nUp?6:(isG?2:18))+(isG?0:dotH+gap-10)+ov+lift;   /* 議題詳情多留長條的高度；甘特圖沒有註記的列只留把手高出的部分 */
  const below=barTop+barH+ov+(isG?6:20),top0=barTop-ov-lift;   /* top0：條（含把手、上方的名稱）的頂端 */
  return ()=>{
  tr.querySelector(isG?".g-bar":".c-bar").style.top=barTop+"px";
  tr.querySelectorAll(".tick").forEach(t=>t.style.top=(barTop+barH+ov+3)+"px");
  info.forEach(({m,lbl,side,k,quiet})=>{
    const dot=m.querySelector(".dot"),stem=m.querySelector(".stem");
    if(dot)dot.style.top=(top0-dotH-gap)+"px";   /* 甘特圖的註記沒有小點 */
    if(side==="up"){const base=isG?barTop-ov:top0-dotH-gap,top=base-6-(k+1)*LH+2;lbl.style.top=top+"px";stem.style.top=(top+18)+"px";stem.style.height=Math.max(0,(isG?barTop:base)-top-18)+"px"}   /* 甘特圖：標籤讓開把手，細線一路連到條 */
    else{const top=below+k*LH;lbl.style.top=top+"px";stem.style.top=(barTop+barH)+"px";stem.style.height=Math.max(0,top-barTop-barH)+"px"}
    if(isG&&quiet){stem.style.top=(barTop-9)+"px";stem.style.height="7px"}   /* 甘特圖不是最新一筆的註記：條上方 7px 的短線 */
  });
  tr.style.height=(nDown?below+nDown*LH+4:below+(isG?0:4))+"px";
  if(isG)return ()=>{const row=tr.parentElement,H=tr.offsetHeight,pt=Math.max(0,2*(barTop+barH/2)-H-8);return ()=>{row.style.setProperty("--g-pt",pt+"px");row.style.setProperty("--g-pb","0px")}};   /* 甘特圖：名稱對齊條的中線（board.css .g-name） */
  };
}
function layoutTracks(trs){let fs=trs.map(trackPlan).filter(Boolean);while(fs.length)fs=fs.map(f=>f()).filter(Boolean)}
const layoutTrack=tr=>layoutTracks([tr]);
/* 甘特圖的「今天」膠囊：甘特圖可以左右滑，膠囊貼著可見範圍的邊時往內收（--tt），不被切掉；左邊讓開固定的名稱欄 */
function fitTodayTag(){const g=$("#gantt"),t=g&&g.querySelector(".today-tag");if(!t)return;
  t.style.setProperty("--tt","0px");const gr=g.getBoundingClientRect(),r=t.getBoundingClientRect(),nm=g.querySelector(".g-name")?.getBoundingClientRect().width||0;
  const dx=r.right>gr.right-6?gr.right-6-r.right:r.left<gr.left+nm+4?gr.left+nm+4-r.left:0;t.style.setProperty("--tt",dx+"px")}
/* 甘特圖可以左右滑時（手機看「全部」），第一次看到這張圖就把今天捲進畫面（今天約在時間軸可見寬度的 35%）；
   同一個學期切換、同一個寬度只捲一次，之後使用者自己滑的位置不動。今天不在時間軸範圍、圖沒有超出寬度、還沒顯示（寬度 0）都不捲 */
let ganttAimK="";
function ganttAim(){const g=$("#gantt"),t=g&&g.querySelector(".today-tag");if(!t||!g.clientWidth)return;
  const k=(ganttTerm||gTermNow())+"|"+g.scrollWidth+"|"+g.clientWidth;if(k===ganttAimK)return;ganttAimK=k;
  if(g.scrollWidth<=g.clientWidth+2)return;
  const nm=g.querySelector(".g-name")?.offsetWidth||0,ax=g.querySelector(".g-axis");if(!ax)return;
  const x=ax.offsetWidth*parseFloat(t.style.left)/100;g.scrollLeft=Math.max(0,x-(g.clientWidth-nm)*.35)}
const layoutAll=()=>{layoutTracks([...document.querySelectorAll(".c-track,.g-track")]);ganttAim();fitTodayTag()};
document.addEventListener("DOMContentLoaded",()=>$("#gantt")?.addEventListener("scroll",fitTodayTag,{passive:true}),{once:true});
let _rz;window.addEventListener("resize",()=>{clearTimeout(_rz);_rz=setTimeout(layoutAll,120)});
document.fonts?.ready.then(layoutAll);

/* 議題詳情（#cardDetail）的那一張議題卡片；只畫在詳情裡，一律展開 */
function cardHTML(it){
  const nm=!!inm&&inm.id===it.id&&cardEd("i",it.id),ed=cardEd("i",it.id)&&!nm;   /* nm：只在改名稱（原位編輯，events.js 的 inmCommit）；ed：整張卡片編輯中 */
  return `<article class="card open ${it.doneAt?"closed":""} ${ed?"sec-edit":""}" data-issue="${esc(it.id)}" data-edbox="i:${esc(it.id)}">
    <div class="card-top">
      <div class="card-head">${nm?`<input class="card-title" data-iname value="${esc(it.title)}" placeholder="請輸入文字" maxlength="500" aria-label="${ISS}名稱" autocomplete="off" enterkeyhint="done">`:`<b class="card-title"${canEdit()&&!editing?` data-iname-go tabindex="0" role="button"`:""}>${esc(it.title)}</b>`}${it.tags[it.cur]?`<span class="tag cur sm">${esc(it.tags[it.cur])}</span>`:""}${it.doneAt?'<span class="tag sm closed-tag">已結案</span>':""}<span class="hpct num${schedPct(it)==null?" none":""}" data-hpct>${schedPct(it)==null?"未排程":`<small>時程</small>${schedPct(it)}%`}</span></div>
      ${favBtnHTML(it.doneAt?"done":"issue",it.id)}${editBtnHTML("i:"+it.id)}<div class="card-tools"><button type="button" class="icon" data-addmarker>+ 註記</button><button type="button" class="icon" data-closeissue>${it.doneAt?"取消結案":"結案"}</button><button type="button" class="icon" data-move="-1" aria-label="往前移">↑</button><button type="button" class="icon" data-move="1" aria-label="往後移">↓</button>${fsDelOk()?`<button type="button" class="icon danger" data-delissue aria-label="刪除議題「${esc(it.title)}」">刪除</button>`:""}</div>
    </div>
    ${ed?issueFieldsHTML(it):`<div class="meta"><span class="sub">${hasDates(it)?`${esc(fmt(it.start))} – ${esc(fmt(it.end))}`:"未排入甘特圖"}</span>${CFG.deptId==="events"&&!PROJ_ID?`<button type="button" class="icon" data-projgo="${esc(it.id)}">進入專案頁</button>`:""}</div>
    <div class="tags">${tagsHTML(it)}</div>
    ${staffHTML(it.staff)}${labelChipsHTML(it.labels)}
    ${it.note?`<p class="note"><span class="note-h">目前進度</span>${esc(it.note)}</p>`:""}`}
    <div class="c-track" data-track>
      ${sliderHTML(it)}
      ${hasDates(it)?issueSpan(it).map((d,k)=>`<span class="tick ${k?"tick-e":"tick-s"}" style="left:${k*100}%">${esc(fmt(d).slice(5))}</span>`).join(""):""}
      ${(()=>{const L=latestMarkerId(it.markers);return it.markers.map(m=>markerHTML(m,L,it)).join("")})()}
    </div>
    ${(()=>{const kids=state.events.filter(e=>!e.doneAt&&e.issueId===it.id);return kids.length?`<div class="kid-evs"><div class="att-h">進行中的即時回報</div><div class="kid-list">${kids.map(e=>`<span class="kid-ev" data-st="${evStatus(e)}"><span class="live-dot" aria-hidden="true"></span>${esc(e.name)}</span>`).join("")}</div></div>`:""})()}
    ${logHTML(it)}
    ${ed||!it.links.length?"":`<div class="att"><div class="att-h">相關連結</div><div class="links">${it.links.map(linkHTML).join("")}</div></div>`}
    ${ed?editBarHTML():""}
  </article>`;
}
/* ---------- 進度、完成紀錄的逐欄編輯（跟即時回報同一套外觀與操作：點哪一欄改哪一欄、一次一欄、Enter 完成、Esc 取消） ----------
   按了卡片的「編輯」之後才能改（render.js 的單卡編輯）。
   ifFld＝{t,id,k}：t＝"i"（議題，含已結案的）或 "e"（完成紀錄裡的即時回報）；
   k＝title／stage／note／dates／staff／labels／l:連結 id（l:+＝新增）／done（完成日期）／name／desc／issue（母議題）。
   存回在 events.js 的「進度、完成紀錄的逐欄編輯」段 */
let ifFld=null;
/* 議題名稱的原位編輯（events.js 的 inmStart／inmCommit）：inm＝{id,isNew,orig（開始改名時的原名，判斷有沒有改用）}，只開名稱這一欄（用同一套單卡編輯開始，沒有「取消｜儲存」） */
let inm=null;
const ifOpen=(t,id,k)=>!!ifFld&&ifFld.t===t&&ifFld.id===id&&ifFld.k===k;
function ifFieldHTML(t,id,k,label,view,editor){return fldRowHTML({open:ifOpen(t,id,k),k,label,view,editor,del:/^l:(?!\+)/.test(k),key:"iffk",pen:"ifpen",fx:"iffx",attr:`data-ift="${esc(t)}" data-ifid="${esc(id)}"`})}
/* 欄位沒有內容時的灰字：不用全形括號（2026-11-06 使用者：文字要視覺上對齊——全形「（」左邊自帶半格空白，整欄看起來往右縮） */
const noneTxt=t=>`<span class="sub">${t}</span>`;
/* 階段：每一列一個階段（可改名、刪除），「目前」選這個議題現在在哪個階段；「+ 階段」在最後加一列 */
const stageRowHTML=(g,cur)=>`<span class="stg-row"><button type="button" class="stg-cur" data-iffx="stgcur" aria-pressed="${cur}">目前</button><input data-stg value="${esc(g)}" placeholder="階段名稱"><button type="button" class="icon stg-del" data-iffx="stgdel" aria-label="刪除這個階段">${ico("close","solo")}</button></span>`;
function stageEditorHTML(it){return `<div class="stg-list">${it.tags.map((g,k)=>stageRowHTML(g,k===it.cur)).join("")}</div><button type="button" class="ghost evd-add" data-iffx="stgadd">+ 階段</button><span class="sub evf-hint">按「目前」選這個議題現在在哪個階段；空白的階段會拿掉</span>`}
/* 活動專案的圖示（2026-11-24）：一排圓鈕（「不用」＋ icons.js 的 ICO_PICK），點了只換選取，按完成才寫回（events.js 的 ifFldAct／fldApply）。
   存在議題的 icon（圖示名稱），主頁的專案卡片會顯示，所有人看到同一個 */
const icoPickHTML=cur=>`<span class="ico-pick" role="radiogroup" aria-label="圖示"><button type="button" class="hm-ipb hm-ipa${cur?"":" sel"}" data-iffx="icopick" data-i="" role="radio" aria-checked="${!cur}">不用</button>${ICO_PICK.map(n=>`<button type="button" class="hm-ipb${n===cur?" sel":""}" data-iffx="icopick" data-i="${n}" role="radio" aria-checked="${n===cur}" aria-label="${n}">${ico(n,"solo")}</button>`).join("")}</span><span class="sub evf-hint">主頁的專案卡片會顯示這個圖示，所有人看到的都一樣</span>`;
/* 議題詳情（編輯中）的欄位 */
function issueFieldsHTML(it){
  const F=(k,l,v,e)=>ifFieldHTML("i",it.id,k,l,v,e);
  return `<div class="evfs">
      ${F("title","名稱",`<b>${esc(it.title)}</b>`,()=>`<input class="evf-tt" data-e="title" value="${esc(it.title)}" placeholder="請輸入文字">`)}
      ${F("stage","階段",it.tags.length?`<span class="tags">${tagsHTML(it)}</span>`:noneTxt("沒有階段"),()=>stageEditorHTML(it))}
      ${F("note","目前進度",it.note?`<span class="evf-desc">${esc(it.note)}</span>`:noneTxt("沒有說明，點一下填寫"),()=>`<textarea data-e="note" rows="3">${esc(it.note||"")}</textarea>`)}
      ${F("dates","期間",hasDates(it)?`<span class="num">${esc(fmt(it.start))} – ${esc(fmt(it.end))}</span>`:noneTxt("未排程，點一下填開始與結束日"),()=>`<span class="evf-when">${tsHTML({kind:"date",attr:'data-e="start"',value:it.start,label:"開始日",clear:true})}<span class="sub">～</span>${tsHTML({kind:"date",attr:'data-e="end"',value:it.end,label:"結束日",clear:true})}</span><span class="sub evf-hint">兩個日期都填才會顯示在甘特圖；清空就從甘特圖移除</span>`)}
      ${state.members.length?F("staff","專員",staffNames(it.staff).map(n=>`<span class="staff-chip">${esc(n)}</span>`).join("")||noneTxt("沒有標專員"),()=>fieldHTML({name:"staff",label:"從本部門的身分挑選，可複選",type:"multi",value:it.staff||[],options:staffOpts()})):""}
      ${F("labels","標籤",labelChipsHTML(it.labels)||noneTxt("沒有標籤"),()=>labelPickerHTML("labels",it.labels))}
      ${CFG.deptId==="events"?F("icon","圖示",it.icon?`<span class="ico-view">${ico(it.icon,"solo")}</span>`:noneTxt("沒有圖示，點一下挑一個"),()=>icoPickHTML(it.icon)):""}
      <div class="evf-group"><span class="evf-l">超連結</span>
        ${it.links.map(l=>F("l:"+l.id,"",`<span class="link" style="--c:${cssColor(l.color)}">${esc(l.name)}</span><span class="sub evf-url">${esc(l.url)}</span>`,()=>linkEditorHTML(l,it.links.length,"iffx"))).join("")}
        ${ifOpen("i",it.id,"l:+")?F("l:+","","",()=>linkEditorHTML(null,it.links.length,"iffx")):`<button type="button" class="ghost evd-add" data-ifpen="l:+" data-ift="i" data-ifid="${esc(it.id)}">+ 超連結</button>`}</div>
    </div>`;
}
/* 完成紀錄（編輯中）的欄位：議題＝名稱、完成日期、說明；即時回報＝名稱、完成日期、說明、母議題 */
function doneFieldsHTML(o,isEv){
  const t=isEv?"e":"i",nk=isEv?"name":"title",dk=isEv?"desc":"note",F=(k,l,v,e)=>ifFieldHTML(t,o.id,k,l,v,e),par=isEv&&parentOf(o);
  const opts=[["","（不連結）"],...state.issues.map(i=>[i.id,i.title+(i.doneAt?"（已結案）":"")])];
  return `<div class="evfs">
      ${F(nk,"名稱",`<b>${esc(o[nk])}</b>`,()=>`<input class="evf-tt" data-e="${nk}" value="${esc(o[nk])}" placeholder="請輸入文字">`)}
      ${isEv&&fsMode()?"":F("done","完成日期",`<span class="num">${esc(fmt(o.doneAt))||"—"}</span>`,()=>`<span class="evf-when">${tsHTML({kind:"date",attr:'data-e="done"',value:String(o.doneAt||"").slice(0,10),label:"完成日期"})}</span>`)}
      ${F(dk,"說明",o[dk]?`<span class="evf-desc">${esc(o[dk])}</span>`:noneTxt("沒有說明，點一下填寫"),()=>`<textarea data-e="${dk}" rows="3">${esc(o[dk]||"")}</textarea>`)}
      ${isEv?F("issue","母議題",par?esc(par.title):noneTxt("不連結"),()=>fieldHTML({name:"evIssue",label:"完成紀錄會寫進這個議題的處理紀錄",type:"select",value:o.issueId||"",options:opts})):""}
    </div>`;
}
/* 進度卡片的詳情頁：progOpen＝正在看的議題 id（null＝看甘特圖）。議題不見了（刪除、結案後儲存）就自動回甘特圖 */
function renderCards(){
  if(!editing){ifFld=null;inm=null}
  const it=progOpen&&activeIssues().find(i=>i.id===progOpen);
  if(progOpen&&!it)progOpen=null;
  $("#ganttEdBtn").hidden=!!it||!fsSecOk("s:gantt");   /* 甘特圖時間軸的「編輯」只在看甘特圖時出現；firestore 模式要部門管理員以上（render.js 的 fsSecOk） */
  const b0=$("#cardDetail .sl"),was=b0&&b0.closest("[data-issue]").dataset.issue===(it&&it.id)?b0.dataset.p:"";
  morphTo($("#cardDetail"),it?cardHTML(it):"");   /* 原位更新（morph.js）：議題詳情編輯中的欄位不失焦 */
  if(was!=="")slAnim($("#cardDetail .sl"),cssNum(was));   /* 同一個議題的時程變了（改了期間）：把手滑到新位置 */
  $("#pvGantt").hidden=!!it;$("#pvDetail").hidden=!it;$("#progPanel").classList.toggle("pv-on",!!it);   /* pv-on：議題詳情那一頁（標題列的分段切換與「+ 議題」藏起來，board.css「進度頁標題列」） */
}
/* 甘特圖 ⇄ 詳情切換：原本的畫面往下淡出，新的畫面往上淡入（id＝要看的議題，null＝回甘特圖） */
let pvTok=0;
const pvIn=el=>{if(!reduceMotion())el.animate([{opacity:0,transform:"translateY(16px)"},{opacity:1,transform:"none"}],{duration:340,easing:"cubic-bezier(.2,.9,.25,1)"})};   /* 換上來的那一頁往上淡入 */
function progShow(id,then){   /* then：換好畫面後要做的事（例如新增議題後把游標放進名稱欄） */
  if(id===progOpen&&!then&&!$(id?"#pvDetail":"#pvGantt").hidden)return;   /* 已經在那一頁（例如新增的議題沒有命名、點返回時已經回到甘特圖） */
  const tok=++pvTok,out=$(progOpen?"#pvDetail":"#pvGantt");
  [$("#pvGantt"),$("#pvDetail")].forEach(p=>p.getAnimations().forEach(a=>a.cancel()));
  const swap=()=>{if(tok!==pvTok)return;progOpen=id;homeSync();if(id)ganttSel=id;renderCards();if(!id)renderGantt();layoutAll();   /* 回到甘特圖：剛看過的議題是選中的那一列 */
    const sc=pageSc(),d=$("#progPanel").getBoundingClientRect().top-sc.getBoundingClientRect().top-dtopH()-12;if(d<0)sc.scrollTop+=d;   /* 卡片頂端捲出畫面時捲回來 */
    pvIn($(id?"#pvDetail":"#pvGantt"));
    if(id)slAnim($("#cardDetail .sl"),0);   /* 時程條的把手從開始日滑到今天 */
    if(then)then()};
  if(reduceMotion()||out.hidden){swap();return}
  const a=out.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(12px)"}],{duration:160,easing:"cubic-bezier(.4,0,1,1)",fill:"forwards"});
  a.onfinish=()=>{swap();a.cancel()};
}

/* ===== 即時回報、完成紀錄、秘書處會議卡共用的小片段 =====
   即時回報專屬的畫面（膠囊、卡片、逐行內容、時間頁、整區 renderEvents）在 live.js。 */
/* 時間標記清單（即時回報區、完成紀錄、秘書處會議卡共用）；free＝只列沒有連到任何一行的（即時回報：連到行的畫在那一行上） */
function evTimesHTML(ev,free){
  const par=parentOf(ev),ts=free?evFreeTimes(ev):evTimesSorted(ev);if(!ts.length)return "";
  return `<ol class="ev-times">${ts.map(t=>`<li>${evTimeView(t,par)}</li>`).join("")}</ol>`;
}
/* 連結按鈕列 */
function evLinksHTML(ev){
  if(!ev.links.length)return "";
  return `<div class="links ev-links">${ev.links.map(l=>`<a class="link" style="--c:${cssColor(l.color)}" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">${esc(l.name)}</a>`).join("")}</div>`;
}
/* ---------- 逐欄編輯（秘書處會議卡；議題、完成紀錄用同一套 fldRowHTML，見 issueFieldsHTML／doneFieldsHTML） ----------
   按了卡片的「編輯」之後，每一欄本身就是可以點的（滑過去底色微亮），點哪一欄只有那一欄變成輸入框，其他照常顯示。
   「完成」（或 Enter、或直接點別欄）存回，「取消」（或 Esc）放棄。即時回報卡不用這一套（原位編輯器，在 live.js）。
   一次只開一欄：evFld＝{ev:即時回報 id,k:欄位}；k＝name／desc／issue／staff／labels／t:時間標記 id／l:連結 id（t:+、l:+ 是新增）。
   存回在 events.js 的「逐欄編輯」段 */
let evFld=null;
const evFldOpen=(ev,k)=>!!evFld&&evFld.ev===ev.id&&evFld.k===k;
/* 一欄（即時回報、進度、完成紀錄共用）：標題＋內容（整個內容是一顆按鈕，點了就編這一欄）；打開時換成輸入框＋取消／完成。
   o＝{open,k,label,view,editor（函式，打開時才產生）,del（多一顆刪除）,key／pen／fx（data 屬性名：欄位、點內容、按鈕）,attr（外框多帶的屬性）} */
function fldRowHTML(o){
  const lb=o.label?`<span class="evf-l">${o.label}</span>`:"",at=o.attr?" "+o.attr:"";
  if(o.open)return `<div class="evf open" data-${o.key}="${esc(o.k)}"${at}>${lb}<div class="evf-ed">${o.editor()}</div>
        <div class="evf-btns">${o.del?`<button type="button" class="icon danger" data-${o.fx}="del">刪除</button><span class="evd-gap"></span>`:""}<button type="button" class="ghost" data-${o.fx}="cancel">取消</button><button type="button" class="primary" data-${o.fx}="ok">完成</button></div></div>`;
  return `<div class="evf" data-${o.key}="${esc(o.k)}"${at}>${lb}<button type="button" class="evf-v" data-${o.pen}="${esc(o.k)}">${o.view}</button></div>`;
}
function evFieldHTML(ev,k,label,view,editor,noDel){return fldRowHTML({open:evFldOpen(ev,k),k,label,view,editor,del:!noDel&&/^[tl]:(?!\+)/.test(k),key:"evfk",pen:"evpen",fx:"evfx"})}
/* 時間的文字：「日期 時刻 名稱 期間 · 地點」（顯示與編輯中共用） */
function evTimeView(t,par){const x=evTimeText(t);
  return `<span class="num ev-t-when">${esc(x.when)}</span><span class="ev-t-label">${esc(t.label)}</span>${x.span?`<span class="sub num">${esc(x.span)}</span>`:""}${t.place?`<span class="ev-t-place">· ${esc(t.place)}</span>`:""}${t.toIssue&&par?`<span class="sub">（母議題）</span>`:""}`}
/* 時間標記的輸入框（名稱、日期、時刻、結束、地點、寫進母議題） */
function evTimeEditor(ev,tm){
  const par=parentOf(ev),sp=x=>[(x||"").slice(0,10),(x||"").slice(11,16)],[sd,st]=tm?sp(tm.start):[today(),""],[ed,et]=tm?sp(tm.end):["",""];
  const inp=(k,v,ph)=>`<input data-e="${k}" value="${esc(v||"")}" ${ph?`placeholder="${esc(ph)}"`:""}>`;
  return `${inp("label",tm&&tm.label,"名稱")}
          <span class="evf-when">${tsHTML({kind:"date",attr:'data-e="sd"',value:sd,label:"日期"})}${tsHTML({kind:"time",attr:'data-e="st"',value:st,label:"時刻",clear:true})}<span class="sub">～</span>${tsHTML({kind:"date",attr:'data-e="ed"',value:ed,label:"結束日期",clear:true})}${tsHTML({kind:"time",attr:'data-e="et"',value:et,label:"結束時刻",clear:true})}</span>
          <span class="sub evf-hint">只填日期＝一個日子；加時刻＝具體時間；填結束＝一段期間</span>
          <span class="evf-place">${inp("place",tm&&tm.place,"地點")}${placeQuickHTML()}</span>
          ${par?`<label class="fld-check"><input type="checkbox" data-e="toIssue" ${tm&&tm.toIssue?"checked":""}><span>也寫進母議題的處理紀錄</span></label>`:""}`;
}
/* 連結的輸入框（顏色、名稱、網址；即時回報、議題共用）：n＝目前幾個連結（新增時輪流選顏色），fx＝按鈕的 data 屬性名 */
function linkEditorHTML(l,n,fx){
  const c=cssColor(l?l.color:COLORS[n%COLORS.length]);
  return `<span class="evf-row"><button type="button" class="evf-sw" style="background:${c}" data-${fx}="color" data-c="${c}" aria-label="換顏色"></button><input data-e="name" value="${esc(l?l.name:"")}" placeholder="按鈕名稱"><input data-e="url" value="${esc(l?l.url:"")}" placeholder="https://" inputmode="url"></span>`;
}
/* 秘書處會議卡（編輯中）的欄位：名稱、說明、母議題、專員、標籤、時間標記、超連結，每一欄各自可以點 */
/* lim（2026-11-20，秘書處在 firestore 模式的會議編輯）：只能改名稱、說明、已有時間標記的內容（不能新增、刪掉時間標記）；
   母議題、專員、標籤、超連結照原樣顯示、不能改（規則 cards 的 meetingEdit、events 的 meetingEditOfReportedCard 只開放這些） */
function evFieldsHTML(ev,lim){
  const par=parentOf(ev),ts=evTimesSorted(ev);
  if(lim)return `<div class="evfs">
      ${evFieldHTML(ev,"name","名稱",`<b>${esc(ev.name)}</b>`,()=>`<input class="evf-tt" data-e="name" value="${esc(ev.name)}" placeholder="請輸入文字">`)}
      ${evFieldHTML(ev,"desc","說明",ev.desc?`<span class="evf-desc">${esc(ev.desc)}</span>`:noneTxt("沒有說明，點一下填寫"),()=>`<textarea data-e="desc" rows="4">${esc(ev.desc||"")}</textarea>`)}
      ${ts.length?`<div class="evf-group"><span class="evf-l">時間標記</span>${ts.map(t=>evFieldHTML(ev,"t:"+t.id,"",evTimeView(t,par),()=>evTimeEditor(ev,t),true)).join("")}</div>`:""}
    </div>${par?`<p class="ev-parent-full">母議題：${esc(par.title)}</p>`:""}${staffHTML(ev.staff)}${labelChipsHTML(ev.labels)}${evLinksHTML(ev)}`;
  const so=staffOptsFor(ev);
  const opts=[["","（不連結）"],...state.issues.map(i=>[i.id,i.title+(i.doneAt?"（已結案）":"")])];
  const staffChips=staffNames(ev.staff).map(n=>`<span class="staff-chip">${esc(n)}</span>`).join("");
  const lblChips=labelChipsHTML(ev.labels);
  return `<div class="evfs">
      ${evFieldHTML(ev,"name","名稱",`<b>${esc(ev.name)}</b>`,()=>`<input class="evf-tt" data-e="name" value="${esc(ev.name)}" placeholder="請輸入文字">`)}
      ${evFieldHTML(ev,"desc","說明",ev.desc?`<span class="evf-desc">${esc(ev.desc)}</span>`:noneTxt("沒有說明，點一下填寫"),()=>`<textarea data-e="desc" rows="4">${esc(ev.desc||"")}</textarea>`)}
      ${evFieldHTML(ev,"issue","母議題",par?esc(par.title):noneTxt("不連結"),()=>fieldHTML({name:"evIssue",label:"結案或完成一段時，會自動寫進這個議題的處理紀錄",type:"select",value:ev.issueId||"",options:opts}))}
      ${so.length||(ev.staff||[]).length?evFieldHTML(ev,"staff","專員",staffChips||noneTxt("沒有標專員"),()=>fieldHTML({name:"staff",label:fsMode()?"可複選":"從本部門的身分挑選，可複選",type:"multi",value:ev.staff||[],options:so.map(o=>[o[0],o[1]])})):""}
      ${evFieldHTML(ev,"labels","標籤",lblChips||noneTxt("沒有標籤"),()=>labelPickerHTML("labels",ev.labels))}
      <div class="evf-group"><span class="evf-l">時間標記</span>
        ${ts.map(t=>evFieldHTML(ev,"t:"+t.id,"",evTimeView(t,par),()=>evTimeEditor(ev,t))).join("")}
        ${evFldOpen(ev,"t:+")?evFieldHTML(ev,"t:+","",'',()=>evTimeEditor(ev,null)):`<button type="button" class="ghost evd-add" data-evpen="t:+">${ico("calendar")}+ 時間</button>`}</div>
      <div class="evf-group"><span class="evf-l">超連結</span>
        ${ev.links.map(l=>evFieldHTML(ev,"l:"+l.id,"",`<span class="link" style="--c:${cssColor(l.color)}">${esc(l.name)}</span><span class="sub evf-url">${esc(l.url)}</span>`,()=>linkEditorHTML(l,ev.links.length,"evfx"))).join("")}
        ${evFldOpen(ev,"l:+")?evFieldHTML(ev,"l:+","",'',()=>linkEditorHTML(null,ev.links.length,"evfx")):ev.links.length<StoreMap.LNK_MAX?`<button type="button" class="ghost evd-add" data-evpen="l:+">+ 超連結</button>`:""}</div>
    </div>`;
}
/* 完成紀錄（DESIGN-next 第七節「完成紀錄」）：一筆一顆膠囊（半透明、右邊完成日），點了打開卡片——跟即時回報同一套卡片外框（live.js 的 lcFrame），
   寬螢幕在右邊、其他全螢幕。完成的即時回報：狀態「完成」、負責人、完成日、逐行內容唯讀、編輯次數；結案的議題：完成日、期間、階段、處理紀錄、連結。
   有權限的人卡片最下面「編輯」＝原本的逐欄編輯（doneFieldsHTML；議題的「取消結案」、即時回報的「移回即時回報」照舊在編輯中，位置不變）。 */
function doneItems(){
  const ev=state.events.filter(e=>e.doneAt&&inProj(e)).map(e=>({id:e.id,k:"e",o:e,d:e.doneAt||"",title:evName(e)}));
  return doneIssues().map(i=>({id:i.id,k:"i",o:i,d:i.doneAt||"",title:i.title})).concat(ev).sort((a,b)=>b.d.localeCompare(a.d));
}
const doneLink=l=>`<a class="lnk" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">${esc(l.name)}</a>`;
/* 一筆完成紀錄的卡片（full＝全螢幕）；上一張／下一張只在同一週裡走 */
function doneCardHTML(id,full){
  const items=doneItems(),x=items.find(y=>y.id===id);if(!x)return "";
  const ids=items.filter(y=>wkStart(y.d)===wkStart(x.d)).map(y=>y.id),key=x.k+":"+x.id,ed=cardEd(x.k,x.id),o=x.o;
  const tail=ed?`<div class="lc-ops">${x.k==="e"?`<button type="button" class="icon danger" data-evdel>刪除</button>${o.fromEv?"":`<button type="button" class="icon" data-evundo>移回即時回報</button>`}`
      :`${fsDelOk()?`<button type="button" class="icon danger" data-deldone>刪除</button>`:""}<button type="button" class="icon" data-restore>取消結案</button>`}</div>${editBarHTML()}`
    :`<div class="ev-edrow">${editBtnHTML(key)}</div>`;
  if(x.k==="e")return lcLiveHTML(o,{k:"done",ids,full,edit:ed,tail,body:ed?doneFieldsHTML(o,true)+evTimesHTML(o):null});
  const body=ed?doneFieldsHTML(o,false):`${hasDates(o)?`<p class="sub">期間 <span class="num">${esc(fmt(o.start))} – ${esc(fmt(o.end))}</span></p>`:""}${o.note?`<p class="dn-note">${esc(o.note)}</p>`:""}
      ${o.tags.length?`<div class="tags">${o.tags.map((g,k)=>`<span class="tag ${k===o.cur?"cur":k<o.cur?"past":""}">${esc(g)}</span>`).join("")}</div>`:""}
      ${o.markers.length?`<ul class="dn-mk">${sortedMarkers(o).map(m=>`<li>${m.date?`<span class="num">${esc(fmt(m.date))}</span> `:""}${m.stage?`【${esc(m.stage)}】`:""}${esc(m.text)}</li>`).join("")}</ul>`:""}
      ${o.links.length?`<div class="lnks">${o.links.map(doneLink).join("")}</div>`:""}`;
  return lcFrame({k:"done",id:o.id,key,st:"done",ids,full,ro:true,sec:ed,attr:`data-issue="${esc(o.id)}"`,title:`<b class="lc-title">${esc(o.title)}</b>`,
    meta:`<span class="ev-st">完成</span>${lcWhen(o.doneAt)}<span>${ISS}</span>`,body,tail,save:""});
}
/* ---------- 完成紀錄：一週一張疊卡（跟主頁部門卡片同一套外觀） ----------
   完成紀錄列「一週一張」整寬疊起來的卡片（週一到週日，最新的在最上面；從開學第 1 週到這一週每週都有一張，沒有完成紀錄的也在，進去可補每週報告）：每張露出「WEEK N」、第 N 週、日期範圍與張數，點一張就地展開、裡面是那一週的膠囊清單（再點一次收起、點別週換那張展開），卡片的開法沿用即時回報（live.js）。
   分週只看完成日（doneAt，日期字串）：同一張卡分段完成、結案在不同週，各自出現在完成那一週。資料不變，只在前端分組。
   doneWeek＝展開的那一週（週一的日期）；null＝全部收起。展開的那一週比部門主頁更深：登記在 Back（左上角鍵變「上一頁」、系統返回鍵關掉這一頁），頁面裡不另放返回鈕。 */
const wkStart=d=>addDays(d,-((pd(d).getDay()+6)%7));
/* 週的名字：從開學日那一週算起「第 N 週」（開學日用秘書處統一設定的 termCfg().termStart，沒設就用 dept/config.js 的 term.start；新資料庫照那一週所在的學期算，term.js 的 week）；開學前或沒有開學日就寫那週週一的日期；日期範圍（wkRange）只當小字副標 */
const wkRange=s=>`${fmt(s).slice(5)} – ${fmt(addDays(s,6)).slice(5)}`;
function wkNo(s){if(fsMode())return Term.week(s);const t=termCfg().termStart||CFG.term.start;if(!t)return 0;const n=Math.round((pd(s)-pd(wkStart(t)))/6048e5)+1;return n>=1&&n<=40?n:0}
const wkLabel=s=>wkNo(s)?`第 ${wkNo(s)} 週`:`${fmt(s).slice(5)} 當週`,wkEn=s=>wkNo(s)?`WEEK ${wkNo(s)}`:"WEEK";
/* 列出的週：從開學那一週（第 1 週，開學日沒設或還沒到就不補）一路到這一週，每週一張（沒有完成紀錄也在，進去可以補每週報告）；加上有完成紀錄、有每週報告的週（開學前的也留著）；再加正在收的那一份每週報告所在的週（repWeek 往前 7 天；2026-12-14 起報告放在「做事的那一週」，下週一開會用）。全在前端用既有資料算，不多讀 */
function doneWeeks(items){const m=new Map();items.forEach(x=>{const w=wkStart(x.d);if(!m.has(w))m.set(w,[]);m.get(w).push(x)});const t=termCfg().termStart||CFG.term.start,cur=wkStart(today());for(let w=t&&t<=today()?wkStart(t):cur,n=0;w<=cur&&n<60;w=addDays(w,7),n++)if(!m.has(w))m.set(w,[]);[...state.weeks.filter(x=>x.date).map(x=>addDays(wkKey(x),-7)),today(),addDays(repWeek(),-7)].forEach(d=>{const w=wkStart(d);if(!m.has(w))m.set(w,[])});return [...m].sort((a,b)=>b[0].localeCompare(a[0]))}
/* 進去／離開那一週（只改狀態與 Back 登記，不畫） */
/* 手機（640px 以下，跟主頁同一條線）＝整寬疊卡，點焦點卡進那一週的獨立檢視（登記 Back）。
   電腦＝左右兩欄（2026-12-06，DievE：不要比照電腦版主頁的一排方塊，一起用卡片）：左邊 #doneRail 是同一套週疊卡（同一個引擎），右邊 #doneMD 是焦點那一週的每週報告與膠囊；
   電腦只是換焦點，不登記 Back（doneWeek＝焦點週，null 時焦點在最新的一週） */
const WKPHONE=matchMedia("(max-width:640px)");
WKPHONE.addEventListener("change",()=>renderDone());
/* 整疊週卡＝主頁手機部門卡片的同一個動作引擎（core/js/wallet.js）：拖、甩、點露出的一條叫到焦點；手機點焦點卡＝進那一週的獨立檢視，電腦焦點換到哪一週右邊就畫哪一週 */
let wkWal=null,wkWeeks=[],wkFocW=null,wkSig="",wkFocT=0;
/* 電腦：疊卡的焦點換了，右邊跟著換。等疊卡停在那一張（120ms 沒再換）才畫，甩過中間幾週時不逐週重畫；開著的卡片屬於原本那一週，先收起來 */
function wkFocLater(){clearTimeout(wkFocT);wkFocT=setTimeout(()=>{
  if(WKPHONE.matches||!wkFocW||wkFocW===(doneWeek||(wkWeeks[0]||[])[0]))return;
  if(dnOpen){if(!lvWide())Back.closed("card");lcSet("done",null)}
  wkSet(wkFocW);renderDone()},120)}
/* 把整疊週卡畫進 host（手機＝#doneList、電腦＝#doneRail）；週與張數沒變、疊卡還在原處就不重畫（動作引擎正在寫 transform），回傳有沒有重畫 */
function wkStack(host,wks,at){
  const sig=wks.map(([w,a])=>w+":"+a.length).join("|");
  if(wkSig===sig&&wkWal&&wkWal.nav&&host.contains(wkWal.nav))return false;
  if(!wkWal)wkWal=Wallet.make({onShow:rf=>{const x=wkWeeks[rf];if(!x)return;wkFocW=x[0];if(!WKPHONE.matches)wkFocLater()},onEnter:i=>{const x=wkWeeks[i];if(x&&WKPHONE.matches)doneWeekShow(x[0])}});
  cancelAnimationFrame(wkWal.raf);wkWal.raf=0;
  host.innerHTML=`<nav class="hm-wal wks-wal" id="wksWal" data-own-gesture aria-label="完成紀錄的週">${wks.map(([w,a],i)=>`<button type="button" class="hm-wc" data-i="${i}" data-week="${esc(w)}" tabindex="-1" aria-label="${esc(wkLabel(w))}（${esc(wkRange(w))}），完成 ${a.length} 張"><span class="hm-tt"><i class="hm-en">${esc(wkEn(w))}</i><b class="hm-nm num">${esc(wkLabel(w))}</b><span class="wks-r num">${esc(wkRange(w))}</span></span><b class="hm-n num">${a.length}<small>張完成</small></b></button>`).join("")}</nav>`;
  wkWal.bind(host.firstChild,at);wkSig=sig;return true;
}
function wkWalOff(){if(wkWal){cancelAnimationFrame(wkWal.raf);wkWal.raf=0;wkWal.d=null}wkSig=""}
function wkSet(w){
  if(w===doneWeek)return;const was=doneWeek;doneWeek=w;
  if(!WKPHONE.matches)return;
  if(w&&!was)Back.opened("doneweek",()=>doneWeekShow(null));else if(!w&&was)Back.closed("doneweek");
}
/* 點某一週：手機＝展開／收起；電腦＝焦點移到那一週 */
let wkEnterAt=0;   /* 手指放開那一刻進了獨立檢視，緊接著的那個點擊會落在新畫面的標題上（同一個位置）：進去後 450ms 內的標題點擊不算，不然一進去就被收回 */
function wkPick(w){if(WKPHONE.matches){if(w===doneWeek&&performance.now()-wkEnterAt<450)return;doneWeekShow(w===doneWeek?null:w)}else doneWeekShow(w)}
function doneWeekShow(w,{instant}={}){
  if(w===doneWeek)return;
  if(!w&&dnOpen){if(!lvWide())Back.closed("card");lcSet("done",null)}   /* 離開這一週時卡片一起收起來 */
  const list=$("#doneList"),sc=pageSc(),phone=WKPHONE.matches;
  if(w)wkEnterAt=performance.now();
  wkSet(w);renderDone();
  if(phone&&sc)sc.scrollTop=0;   /* 獨立檢視從頂端看；整疊卡片本身不捲動（跟主頁一樣固定一屏，焦點在上次那一週） */
  if(!instant&&phone)pvIn(list);   /* 手機：整疊卡片 ↔ 獨立檢視用往上淡入（同進度的甘特圖與詳情切換） */
}
/* 完成紀錄的週內頁：Esc＝回週格子總覽（開著卡片時 Esc 先由 live.js 收卡片）；輸入中、對話框、設定、通知開著時不處理 */
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape"||e.isComposing||!doneWeek||dnOpen||setOpen||notiOpen||$("#dlg").open||document.querySelector(".csel.open"))return;
  const a=document.activeElement;if(a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))return;
  if(!$("#donePanel")||$("#donePanel").offsetParent===null)return;
  e.preventDefault();doneWeekShow(null);
});
/* 電腦版：換焦點週（d＝+1 較舊、-1 較新） */
function wkStep(d){const i=wkWeeks.findIndex(([w])=>w===(doneWeek||(wkWeeks[0]||[])[0])),n=wkWeeks[i+d];if(i<0||!n)return false;wkPick(n[0]);return true}
/* 電腦版：左右方向鍵移動焦點週；輸入中、對話框、設定、通知開著、卡片開著時不處理 */
document.addEventListener("keydown",e=>{
  if(WKPHONE.matches||(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||dnOpen||setOpen||notiOpen||$("#dlg").open||document.querySelector(".csel.open"))return;
  const a=document.activeElement;if(a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))return;
  const r=$("#doneRail");if(!r||r.offsetParent===null)return;
  if(wkStep(e.key==="ArrowRight"?1:-1))e.preventDefault();
});
/* 電腦版：滑鼠停在左邊週疊卡上時，滾輪也換週（往下滾＝較舊的週；每 170ms 最多換一週）；不在疊卡上時照常捲頁面 */
let wkWheelAt=0;
document.addEventListener("wheel",e=>{
  if(WKPHONE.matches||e.ctrlKey||dnOpen||!e.target.closest||!e.target.closest("#doneRail"))return;
  const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(!d)return;e.preventDefault();
  const now=performance.now();if(now-wkWheelAt<170)return;wkWheelAt=now;
  wkStep(d>0?1:-1);
},{passive:false});
/* 電腦版右欄的勾選項目：打開它來自的那張卡（結案了＝完成紀錄那一筆、還沒結案＝即時回報；走搜尋結果的同一條路 search.js 的 hsGo） */
document.addEventListener("click",e=>{
  const b=e.target.closest&&e.target.closest("[data-ckev]");if(!b)return;
  const ev=state.events.find(x=>x.id===b.dataset.ckev);if(!ev)return;
  hsGo({k:ev.doneAt?"done":"live",id:ev.id});
});
/* 要開某一筆（搜尋、其他地方跳過來）：先進到它那一週 */
function doneWeekFor(id){const x=doneItems().find(y=>y.id===id);if(x){wkSet(wkStart(x.d));renderDone()}}
function renderDone(){
  if(renderDoneFav())return;   /* 會長室的「收藏」：換成收藏的完成項目（follow.js） */
  const items=doneItems(),ids=new Set(items.map(x=>x.id));
  const dnew=id=>prevDone&&!prevDone.has(id)?" new":"";
  if(dnOpen&&!ids.has(dnOpen)){dnOpen=null;lcGone()}
  const open=dnOpen&&items.find(x=>x.id===dnOpen);
  if(open)wkSet(wkStart(open.d));   /* 卡片開著＝一定在它那一週 */
  else if(doneWeek&&!doneWeeks(items).some(([w])=>w===doneWeek))wkSet(null);   /* 那一週什麼都沒有了（紀錄移回、刪除，也沒有每週報告） */
  const wide=lvWide(),split=wide&&!!dnOpen,pane=$("#doneDetail");
  $("#doneMD").classList.toggle("split",split);
  $("#doneCount").textContent=items.length;
  const cp=x=>`<button type="button" class="cp done${dnew(x.id)}${split&&x.id===dnOpen?" sel":""}${!wide&&x.id===dnOpen?" away":""}" data-cp="${esc(x.id)}" data-done="${esc(x.id)}" ${x.k==="e"?`data-ev="${esc(x.id)}"`:`data-issue="${esc(x.id)}"`} data-st="done"${split&&x.id===dnOpen?' aria-current="true"':""}><span class="live-dot" aria-hidden="true"></span><b>${esc(x.title)}</b><span class="cp-d num">${esc(fmt(x.d).slice(5))}</span></button>`;
  /* 一週一張：標題（data-wk 只放在標題鈕上，點膠囊不會被當成點週）＋那一週的內容（每週報告在最上面）；內容的 HTML 手機與電腦共用（wkBody） */
  /* 勾選項目（電腦版，weekly.js 的 wkChecks）：那一週勾起來的核取行、時間行，接在完成的膠囊後面（小標「勾選項目」），右邊寫來自哪張卡；點了打開那張卡（還沒結案的到即時回報） */
  const ck=x=>`<button type="button" class="cp done ck" data-st="done" data-ckev="${esc(x.ev.id)}" aria-label="${esc(x.text)}（${esc(x.time?x.time+"，":"")}來自 ${esc(evName(x.ev))}）"><span class="cp-ic" aria-hidden="true">${ico(x.time?"calendar":"check","sm")}</span><b>${esc(x.text)}</b><span class="cp-d">${esc(evName(x.ev))}</span></button>`;
  const list=(w,a,cks)=>a.length||cks.length?`<div class="cps">${a.map(cp).join("")}${cks.length?`<div class="cps-h">勾選項目</div>${cks.map(ck).join("")}`:""}</div>`:"";
  const wkBody=(w,a,cks=[])=>`${repHTML(w)}${list(w,a,cks)}`;
  const wks=doneWeeks(items),phone=WKPHONE.matches,rail=$("#doneRail"),foc=doneWeek||wks[0][0];
  /* 電腦版夠寬（lvWide，同即時回報分欄的門檻）＝三欄（2026-12-06，DievE）：週疊卡｜那一週的每週報告（攤開）｜完成的卡片＋勾選項目；打開一張卡片時中間那欄讓出來，變成週疊卡｜膠囊｜詳情卡。
     不夠寬＝兩欄，報告照舊在膠囊上面 */
  const tri=!phone&&wide&&!projCur(),cols=rail.parentNode,repEl=$("#doneRep");   /* 專案頁沒有每週報告：兩欄 */
  cols.classList.toggle("tri",tri);cols.classList.toggle("open",tri&&split);repEl.hidden=!tri||split;
  rail.hidden=phone;wkWeeks=wks;
  if(phone){
    rail.textContent="";
    const week=([w,a])=>{const on=w===doneWeek;return `<section class="wks-c${on?" on":""}"><button type="button" class="wks-h" data-wk="${esc(w)}" aria-expanded="${on}" aria-label="${esc(wkLabel(w))}（${esc(wkRange(w))}），完成 ${a.length} 張"><span class="hm-tt"><i class="hm-en">${esc(wkEn(w))}</i><b class="hm-nm num">${esc(wkLabel(w))}</b><span class="wks-r num">${esc(wkRange(w))}</span></span><b class="wks-n num">${a.length}</b></button>${on?`<div class="wks-bi">${wkBody(w,a)||`<p class="wk-none">這週沒有完成的項目</p>`}</div>`:""}</section>`};
    if(doneWeek){wkWalOff();morphTo($("#doneList"),`<div class="wks">${wks.filter(([w])=>w===doneWeek).map(week).join("")}</div>`)}   /* 獨立檢視：只畫那一週（原位更新） */
    else wkStack($("#doneList"),wks,Math.max(0,wks.findIndex(([w])=>w===wkFocW)));
  }else{
    /* 左邊週疊卡停在焦點週：焦點是從別處換的（搜尋跳過來、方向鍵、滾輪）才把疊卡帶過去；疊卡自己換的（點、拖）已經在那一張 */
    const at=Math.max(0,wks.findIndex(([w])=>w===foc));
    if(!wkStack(rail,wks,at)&&wkFocW!==foc){wkWal.f=at;wkWal.run()}
    wkFocW=foc;
    const a=(wks.find(([w])=>w===foc)||[0,[]])[1],cks=wkChecks(foc)||[];
    if(tri){if(!split)morphTo(repEl,repHTML(foc,true));morphTo($("#doneList"),list(foc,a,cks)||`<p class="wk-none">這週沒有完成的項目</p>`)}
    else{repEl.textContent="";morphTo($("#doneList"),wkBody(foc,a,cks)||`<p class="wk-none">這週沒有完成的項目</p>`)}   /* 專案頁沒有每週報告：那一週沒完成的卡片時寫一句 */
  }
  if(split){morphTo(pane,doneCardHTML(dnOpen,false));pane.hidden=false}else{pane.textContent="";pane.hidden=true}
  prevDone=ids;lcFullSync();Anim.syncPings();fabSync();   /* 打開的那一筆不見了（移回、刪除）時圓鈕要回來：renderEvents 先跑，這裡再對一次 */
}

