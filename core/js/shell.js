/* 畫面骨架：核心程式的 HTML 結構。部門資訊（logo、名稱）由 dept/ 提供，這裡不寫死任何部門。 */
const SHELL_IDS=["pager","importFile","dlg","toast","splash"];
const SHELL_HTML=`<div class="pager" id="pager">
  <!-- main page -->
  <div class="page page-main" id="pageMain">
    <div class="wrap">
      <!-- 部門標題列（DESIGN-next 第六節「部門內」）：首頁鍵、部門標誌、英文小標與部門名、（沒有權限）唯讀標籤、（可編輯的單位）唯讀檢視的眼睛鈕、通知鈕。
           換分頁、進出設定與通知都是同一個節點（data-fx-keep，不參加進場動畫）；顯示哪些鈕由 views.js 的 renderHero 決定 -->
      <div class="dtop" id="dTop">   <!-- 固定在畫面最上面：標題列（.dtop）與搜尋列（.dsrow）；往下捲內容從下面滑過（board.css「部門標題列」段） -->
      <header class="dhead" data-fx-keep>
        <a class="dh-btn dh-home" href="home.html" aria-label="首頁"></a>   <!-- 在部門主頁是首頁鍵；進到更深的頁面（設定、通知、卡片詳情…）自動變成上一頁（views.js 的 homeSync） -->
        <span class="dh-logo" aria-hidden="true"></span>
        <div class="dh-name"><span class="dh-en" id="dhEn"></span><b id="dhName"></b></div>
        <span class="dh-ro" id="dhRo" hidden>唯讀</span>
        <span class="dh-st"><span class="sr-only" id="saveInfo" role="status"></span></span>
        <span class="dh-sp"></span>
        <button type="button" class="dh-btn dh-eye" id="peekBtn" aria-pressed="false" aria-label="用唯讀檢視看這個單位" hidden></button>
        <button type="button" class="dh-btn noti-btn" id="notiBtn" aria-label="通知" aria-pressed="false" hidden><span class="noti-n num" hidden></span></button>
      </header>
      </div>
      <div class="dsrow" id="dsRow">
      <!-- 搜尋列（每個分頁；search.js）：有輸入時內容換成分區的結果清單（#boardRes），點結果跳到那一項並打開 -->
      <label class="dsearch" id="dSearch"><svg class="ds-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="boardQ" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="搜尋" aria-controls="boardRes"><button type="button" class="ds-x" aria-label="清除搜尋" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button></label>
      <!-- 通知與行事曆頁的搜尋列（notify.js；「搜尋事件」）：跟上面那條同一個元件、同一個位置，只在通知頁顯示（search.js 的 hsBar 切換） -->
      <label class="dsearch" id="dSearchCal" hidden><svg class="ds-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="calBarQ" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="搜尋事件" aria-label="搜尋事件" aria-controls="calHRes"><button type="button" class="ds-x" id="calBarX" aria-label="清除搜尋" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button></label>
      </div>
      <!-- 手機只有這一層捲動（board.css「手機固定頂部」）：標題列與搜尋列在它上面不動，只有下面的資訊自己捲、拖、回彈；電腦版這兩層是 display:contents，等於沒有 -->
      <div class="wrap-sc" id="wrapSc"><div class="wrap-in" id="wrapIn">
      <div class="dres" id="boardRes" role="region" aria-label="搜尋結果" data-flip="sres" hidden></div>

      <!-- 會長室：會長預約（06，booking.js）：同學看「可預約時段」與「我的預約」，會長室管理員與總管理員看待審申請、已核准的預約、開放時段；所有人都看得到這張卡（沒登入、還沒啟用也寫明原因） -->
      <section class="panel bk-panel" id="bkPanel" aria-labelledby="bkH" hidden>
        <div class="panel-head"><h2 class="sec-h" id="bkH" data-en="BOOKING">跟會長預約</h2></div>
        <div id="bkBody"></div>
      </section>
      <!-- 會長室：文件連結（follow.js 的 renderDocs）。會長自己新增的超連結按鈕，點了用新分頁打開 -->
      <section class="panel docs-panel" id="docsPanel" data-edbox="s:docs" aria-labelledby="dcH" hidden>
        <div class="panel-head"><h2 class="sec-h" id="dcH" data-en="DOCS">文件</h2><button type="button" class="icon card-edit-btn" data-edit="s:docs">編輯</button></div>
        <div class="docs" id="docsList" data-flip></div>
        <button class="ghost edit-only add-row" id="addDoc">+ 新增文件</button>
      </section>
      <!-- 會長室：秘書處會議編輯的開關（2026-11-06 使用者：不用這麼大，小小一個開關） -->
      <section class="panel grant-panel" id="grantPanel" hidden>
        <div class="grant-row"><span class="grant-l" id="grH">秘書處會議編輯</span><button type="button" class="sw" id="grantSw" role="switch" aria-checked="false" aria-labelledby="grH"><i aria-hidden="true"></i></button><p class="sub grant-st" id="grantSt"></p></div>
      </section>
      <!-- 秘書處、會長室：點名（07，attendance.js）：點人；其餘在「管理」（標題列唯一一顆按鈕）；只有這兩個看板的編輯者以上與總管理員看得到（會長室不能改名冊） -->
      <section class="panel at-panel" id="attPanel" aria-labelledby="atH" hidden>
        <div class="panel-head"><h2 class="sec-h" id="atH" data-en="ATTENDANCE">點名</h2><button type="button" class="icon" data-at="nav" disabled>管理</button></div>
        <div id="attBody"></div>
      </section>
      <!-- 秘書處：會議資料入口（「會議」分頁只有「會議資料」「點名」兩個區塊；點進會議資料才打開自己一個頁面 #agOv，meeting.js 的 renderAgenda。
           2026-12-06（DievE：會議記錄也先拿掉）：「會議記錄」入口（#mnEntry）從畫面拿掉；議程裡已寫的記錄、結論資料不動） -->
      <section class="panel follow-panel meet-panel ag-entry" id="agEntry" aria-labelledby="agH" hidden>
        <div class="panel-head"><h2 class="sec-h" id="agH" data-en="AGENDA">會議資料</h2></div>
        <div class="ag-peek" id="agPeek" role="button" tabindex="0" aria-label="開啟行政會議資料"></div>
      </section>
      <div class="ag-ov" id="agOv" role="dialog" aria-modal="true" aria-label="行政會議資料" hidden>
        <div class="anim-top" data-fx-keep><div class="anim-title"><b class="sec-h" id="agTitle" data-en="AGENDA">行政會議資料</b></div><div class="anim-ctl"><button type="button" class="icon" id="agPdf">存成 PDF</button><button type="button" class="icon" id="agCopy">複製文字</button><button type="button" class="icon" id="agDrive" hidden>存到雲端</button><button type="button" class="primary icon" id="agGo">儲存</button><button type="button" class="icon" id="agClose" aria-label="關閉行政會議資料">關閉</button></div></div>
        <div class="ag-scroll">
          <div class="ag-wrap"><!-- 電腦：左欄部門順序｜中間編輯｜右邊文件預覽（2026-12-08 DievE：文件在最右邊預覽、編輯移到中間）；手機單欄照 board.css 的 order：部門列、文件、編輯 -->
            <aside class="ag-tools ag-left" id="agLeft" aria-label="會議與部門報告"></aside>
            <aside class="ag-right" id="agRight" data-focus="card" aria-label="文字備註與卡片編輯">
              <section class="ag-rb ag-note" data-rb="note"><h3 class="ag-rh"><span id="agNoteT">文字備註</span><span class="ag-rd" id="agNoteD"></span><button type="button" class="icon ag-pull" id="agPull">刷新</button></h3><div class="ag-rbi" id="agNoteBody"></div></section>
              <section class="ag-rb ag-cardbox" data-rb="card"><h3 class="ag-rh"><span>卡片編輯</span><span class="ag-rd" id="agCardD"></span></h3><div class="ag-rbi" id="agCardBody"></div></section>
            </aside>
            <div class="ag-center"><article class="md-doc ag-paper" id="agDoc" spellcheck="false"></article></div>
          </div>
          <div class="ag-foot"><p class="sub ag-st" id="agSt"></p><p class="sub ag-st ag-ds" id="agDs" hidden></p></div>
        </div>
      </div>
      <!-- 2026-12-06（DievE：這裡全刪除，後續慢慢打磨）：「會議報告事項」（#meetEdPanel）與「各部門週報」（#wkPanel）兩塊從畫面拿掉，由會議資料頁的一鍵生成取代；
           meeting.js 的 renderMeet／renderWeekRead 找不到這兩塊就不畫（讀各部門資料照舊，會議資料要用），資料與規則都沒動 -->
      <div class="layout">
        <div class="sgroup" data-sec="live">
          <!-- 會議結論（proposals.js）：秘書處送來、還沒處理的提案；沒有提案或不是該部門編輯者就整張不顯示 -->
          <section class="panel mp-panel" id="mpPanel" aria-labelledby="mpH" hidden>
            <div class="panel-head"><h2 class="sec-h" id="mpH" data-en="MEETING">會議結論</h2><span class="sub" id="mpCnt"></span></div>
            <div id="mpList"></div>
          </section>
          <section class="panel" id="livePanel" aria-labelledby="evH">
            <div class="panel-head"><h2 class="sec-h" id="evH" data-en="LIVE">即時回報</h2></div>
            <div class="md" id="liveMD"><div class="ev-list" id="events" data-flip></div><div class="lc-pane" id="evDetail" hidden></div></div>
          </section>
        </div>

        <div class="sgroup" data-sec="progress">
          <!-- 進度：甘特圖與個別議題合成一張卡片。預設看甘特圖；點議題列換成該議題的詳情，按返回回到甘特圖（views.js 的 progShow） -->
          <section class="panel" id="progPanel" aria-labelledby="ganttH">
            <!-- 標題列（DESIGN-next 第八節、模擬頁 TIMELINE；ui-09）：英文小標＋「進度」，右邊全部／上學期／下學期、實心「+ 議題」、甘特圖時間軸的「編輯」；
                 分段切換與「+ 議題」只在甘特圖那一頁（議題詳情時藏起來，board.css「進度頁標題列」） -->
            <div class="panel-head pg-head"><h2 class="sec-h" id="ganttH" data-en="${ISS==="專案"?"PROJECTS":"TIMELINE"}">${ISS==="專案"?"專案":"進度"}</h2>
              <div class="g-term lseg" id="gTerm" role="tablist" aria-label="甘特圖範圍"><span class="lseg-lens" aria-hidden="true"></span><button type="button" role="tab" data-k="all" aria-selected="true">全部</button><button type="button" role="tab" data-k="up" aria-selected="false">上學期</button><button type="button" role="tab" data-k="down" aria-selected="false">下學期</button></div>
              <button type="button" class="pg-add auth-only" id="addIssue"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>${ISS}</button>
              <button type="button" class="icon card-edit-btn" id="ganttEdBtn" data-edit="s:gantt" aria-label="編輯甘特圖時間軸">編輯</button></div>
            <div class="pv-page" id="pvGantt" data-edbox="s:gantt">
            <div class="legend" aria-label="圖例"><span><i class="lg-now" aria-hidden="true"></i>今天</span><span><i class="lg-sl lg-a" aria-hidden="true"></i>已過時程</span><span><i class="lg-sl lg-b" aria-hidden="true"></i>剩餘時程</span></div>
            <div class="range">時間軸 <input type="month" id="rStart" aria-label="起始月份"> 到 <input type="month" id="rEnd" aria-label="結束月份"> <button class="icon" id="autoRange">依議題自動調整</button></div>
            <div class="gantt" id="gantt" data-flip></div>
            </div>
            <div class="pv-page" id="pvDetail" hidden>
              <div id="cardDetail"></div>
            </div>
          </section>
        </div>

        <div class="sgroup" data-sec="done">
          <aside class="panel" id="donePanel" aria-labelledby="doneH">
            <div class="panel-head"><h2 class="sec-h" id="doneH" data-en="DONE">完成紀錄<span class="count" id="doneCount">0</span></h2></div>
            <div class="wks-cols">
              <div class="wks-rail" id="doneRail" hidden></div>
              <div class="wks-rep" id="doneRep" hidden></div>
              <div class="md" id="doneMD"><div class="ev-list" id="doneList" data-flip></div><div class="lc-pane" id="doneDetail" hidden></div></div>
            </div>
            <div class="fav-done" id="doneFav" hidden></div>
          </aside>
        </div>
        <!-- 行事曆分頁（工具列的「行事曆」，各部門都有）：今日／明日、行事曆、撞期分析與約時間；內容由 notify.js 的 renderCal 畫 -->
        <div class="sgroup sg-cal" data-sec="cal" id="calPage" role="region" aria-label="行事曆"><div class="calp-l"><div class="noti-days" id="calDays"></div></div><div class="calp-r" id="calR"></div></div>
        <!-- 通知（DESIGN-next 第九節）：標題列的通知鈕進到這一頁（不是工具列的分頁，鏡片留在原分頁），只有清點；內容由 notify.js 的 renderNoti 畫 -->
        <div class="sgroup sg-noti" data-sec="noti" id="notiPage" role="region" aria-label="通知"></div>
      </div>
      </div></div>
    </div>
  </div>

</div>


<input type="file" id="importFile" accept=".html,.htm,.json" hidden>
<dialog id="dlg"><form method="dialog" id="dlgForm"></form></dialog>
<div class="toast" id="toast" role="status"></div>
`;
/* 文件（工作報告）上的學生會 logo：一律原檔彩色、不跟深淺色（2026-11-06 使用者：logo 在文件上都用彩色）。
   不需要切割線（兩塊顏色本來就不同）。 */
function suLogoColor(label){
  const [VX,VY,VW,VH]=SU_LOGO.box,[,,,,[[cy,dy],[cb,db]]]=SU_LOGO.emb;
  return `<svg class="su-logo-c" xmlns="http://www.w3.org/2000/svg" viewBox="${VX} ${VY} ${VW} ${VH}" role="img" aria-label="${label}"><path fill="${cy}" d="${dy}"/><path fill="${cb}" d="${db}"/>${SU_LOGO.g.map(g=>`<path fill="${g[4]}" d="${g[5]}"/>`).join("")}</svg>`;
}
(function mountShell(){
  if(!document.getElementById("pager"))document.body.insertAdjacentHTML("afterbegin",SHELL_HTML);
  mountSplash();   /* 開頁的學生會進場畫面（core/js/splash.js，總覽頁也用同一份） */
  /* 標題列的部門名與英文小標（設定檔與 DEPT_EN 的文字，用 textContent 放） */
  const nm=document.getElementById("dhName"),en=document.getElementById("dhEn");
  if(nm)nm.textContent=CFG.dept.name||"";
  if(en){en.textContent=DEPT_EN[CFG.deptId]||"";en.hidden=!en.textContent}
  /* 部門標誌放進頁面（不用 <img>）：深色時標誌裡的藍改成白、秘書處的白色零件跟著標題列的底色，都要 CSS 吃得到（board.css「部門標誌」段）。專案頁不放活動部的標誌，換成專案自己的圖示（views.js 的 projLogo） */
  const lg=document.querySelector(".dhead .dh-logo");if(lg&&!PROJ_ID)PageFx.svg(deptLogo(CFG.deptId)).then(s=>{if(s&&!lg.firstChild)lg.append(s)});
  /* 固定區的高度（黏在下面的卡片、捲動定位、卡片高度用）：--dhd-h＝標題列，--dtop-h＝標題列＋搜尋列；高度＝區塊高＋黏住時的 top（負值，往上多出的內距捲到畫面外） */
  const dt=document.getElementById("dTop"),dr=document.getElementById("dsRow");
  if(dt&&dr){const sync=()=>{const h=Math.max(0,Math.round(dt.offsetHeight+(parseFloat(getComputedStyle(dt).top)||0))),s=document.documentElement.style;
      s.setProperty("--dhd-h",h+"px");s.setProperty("--dtop-h",h+dr.offsetHeight+"px")};
    sync();if(window.ResizeObserver){const ro=new ResizeObserver(sync);ro.observe(dt);ro.observe(dr)}addEventListener("resize",sync)}
  const q=document.getElementById("boardQ");if(q)q.setAttribute("aria-label","搜尋"+(CFG.dept.name||""));
  /* 部門主色 → CSS 變數（只覆寫設定檔有給的值）。完成綠（ok）、螢光綠（neon、okDot）2026-11-17 起跟著主題（core/theme.css 的 --ok），
     設定檔的值不再套用，不然會蓋掉主題（:root 的同權重規則寫在後面）；紅色只剩白紙報告用的 --accent-light（accentDark 沒有樣式用到，不再寫入） */
  const c=CFG.colors||{},map={accentLight:"--accent-light"};
  const vars=Object.keys(map).filter(k=>c[k]).map(k=>`${map[k]}:${c[k]}`).join(";");
  if(vars&&!document.getElementById("dept-theme")){const st=document.createElement("style");st.id="dept-theme";st.textContent=`:root{${vars}}`;document.head.append(st)}
  /* 完成紀錄併進即時回報（CFG.mergeDone，見 dept/config.js） */
  const lay=document.querySelector(".layout");
  if(lay&&CFG.mergeDone){const g=lay.querySelector('.sgroup[data-sec="done"]'),l=lay.querySelector('.sgroup[data-sec="live"]');if(g&&l){while(g.firstChild)l.append(g.firstChild);g.remove()}}
  /* 部門自己的頁（config.js 的 EXT_SECS；秘書處長按「完成紀錄」浮出的會議資料、點名，會長室的點名）：每一頁自己一個區塊（.sgroup.sgroup-x[data-sec=代號]），面板搬進去。
     會長室的面板（2026-12-13 起沒有自己的頁）：預約審核（#bkPanel）搬進行事曆分頁左欄今日／明日下面；文件（#docsPanel）、秘書處會議開關（#grantPanel）搬到即時回報那一區（「自己」才看得到，board.css「會長室的自己／收藏」）。
     別的部門用不到的面板拿掉（各面板的 render 找不到自己就不畫：follow.js renderDocs、meeting.js renderGrant／renderAgenda、booking.js、attendance.js） */
  const PAGES={attend:["#attPanel"],agenda:["#agEntry"]},PRES=["#bkPanel","#docsPanel","#grantPanel"];
  const keep=new Set([...EXT_SECS.flatMap(([k])=>PAGES[k]||[]),...(CFG.follow?PRES:[])]);
  [...Object.values(PAGES).flat(),...PRES].forEach(q=>{const p=document.querySelector(q);if(p&&!keep.has(q))p.remove()});
  if(lay)EXT_SECS.forEach(([k])=>{if(lay.querySelector(`.sgroup[data-sec="${k}"]`))return;
    /* 這一頁的面板全部藏著（沒登入、沒有這個單位的權限）時，只顯示一行次要色小字（board.css「部門自己的頁」） */
    lay.insertAdjacentHTML("beforeend",`<div class="sgroup sgroup-x" data-sec="${k}"><p class="empty sx-empty"></p></div>`);const x=lay.lastElementChild;
    x.firstChild.textContent=`要有${CFG.dept.name||"這個單位"}的權限才看得到這一頁`;
    (PAGES[k]||[]).forEach(q=>{const p=document.querySelector(q);if(p)x.append(p)})});
  if(lay&&CFG.follow){const l=lay.querySelector('.sgroup[data-sec="live"]'),c=lay.querySelector("#calPage .calp-l"),bk=document.getElementById("bkPanel");
    if(c&&bk)c.append(bk);if(l)["#docsPanel","#grantPanel"].forEach(q=>{const p=document.querySelector(q);if(p)l.append(p)})}
  const ov=document.getElementById("agOv");   /* 會議資料自己一頁：蓋在整個畫面上（不在分頁裡） */
  if(ov&&EXT_SECS.length)document.body.append(ov);
  /* 關閉的區塊 */
  Object.entries(CFG.sections).forEach(([k,on])=>document.body.classList.toggle("no-"+k,!on));
})();
