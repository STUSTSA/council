/* 核心｜讀取部門設定檔（window.BOARD_CONFIG），沒給的欄位用通用預設值。核心程式只透過 CFG 取得部門資訊。 */
const CFG=(()=>{
  const D={
    boardId:"board-main",
    title:"工作進度",
    brand:"",
    dept:{name:"",org:""},
    stageTags:["進行中","完成"],
    colors:{},
    sections:{live:true,timeline:true,cards:true,done:true,weekly:true,simple:true},
    term:{label:"",start:"",end:""},
    data:{owner:"",repo:"",branch:"main",path:"data.json",page:"index.html"},
    notify:{url:""},
    week:{cutoff:2},
    deptId:"",logo:true,follow:false,meeting:false,grant:false,source:"github",firebase:null,
  };
  const u=window.BOARD_CONFIG||{},o={...D,...u};
  ["dept","colors","sections","term","data","notify","week"].forEach(k=>o[k]={...D[k],...(u[k]||{})});
  if(!Array.isArray(o.stageTags))o.stageTags=D.stageTags;
  return Object.freeze(o);
})();
/* 部門自己的頁（2026-12-06 起是工具列的第二組；2026-12-13 DievE：「放棄智慧堆疊的呈現」，改成長按工具列那一格往上浮出選項，nav.js 的 tbMenu）。
   秘書處：長按「即時回報」＝「會議資料」「點名」，各自一頁（shell.js 把面板搬進 .sgroup-x[data-sec=代號]），不是工具列的分頁（secTab 為假），
   鏡片停在「即時回報」那一格（secOf）。會長室：預約審核併進行事曆分頁、收藏拆到前兩格的「收藏」（follow.js 的 favOn）；
   2026-12-15（DievE：會長室要能看點名、在會長室直接用）長按「即時回報」多一項「點名」（同一個點名元件 attendance.js；名冊仍由秘書處維護）。
   2026-12-25 起完成紀錄併進即時回報（每週報告那一欄，week.js），原本掛在「完成紀錄」的改掛「即時回報」。
   [代號, 名稱, 圖示]；舊網址 ?tab=ext、?tab=book、?tab=fav 見 render.js 的 curSec */
const EXT_SECS=CFG.meeting?[["agenda","會議資料","doc"],["attend","點名","people"]]:CFG.follow?[["attend","點名","people"]]:[];
const EXT_HOST="live";   /* 這幾頁掛在哪一格（長按那一格浮出、鏡片停在那一格） */
const isExt=k=>EXT_SECS.some(t=>t[0]===k);
const secOn=k=>k==="progress"?(CFG.sections.timeline||CFG.sections.cards):isExt(k)||CFG.sections[k]!==false;
/* 進度頁裡「議題」的叫法：活動部的議題就是活動專案（名稱、起訖、專員、階段、說明），畫面叫「專案」；資料欄位、規則、其他部門都不變（2026-11-21）。
   只改畫面上的字：資料仍存在 issues，之後要換成獨立專案資料集時，改這一個地方與讀取處 */
const ISS=CFG.deptId==="events"?"專案":"議題";
/* 專案頁（2026-11-24）：主頁「專案」的卡片連到 index.html?d=events&proj=專案的 ID。這一頁跟部門頁同一個樣子（即時回報與它的完成卡片、專案進度），
   但只看這一個專案、而且簡化（活動期間用的臨時區塊）：只有即時回報、行事曆兩個分頁；標題列是專案名稱＋日期與倒數，只列「母專案」是它的卡片（完成的在右邊那一欄），
   在這裡新增的卡片自動掛在它底下；專案結案後整頁唯讀（store.js 的 boardLocked）。資料仍然存在活動部（卡片的 issueId），權限、規則都不變。
   找不到這個專案（刪了、網址打錯）＝當成一般的活動部看板。判斷與篩選在 render.js 的 projCur／inProj */
const PROJ_ID=(()=>{if(CFG.deptId!=="events")return "";try{return (new URLSearchParams(location.search).get("proj")||"").replace(/^events__/,"")}catch(_){return ""}})();
/* 底部工具列的分頁（區塊）：完成紀錄沒有自己的一頁（在即時回報的每週報告那一欄，week.js）、部門自己的頁（EXT_SECS）不是分頁；secOf＝某一區實際在哪個分頁裡（鏡片停的那一格） */
const secTab=k=>k!=="done"&&secOn(k)&&!isExt(k)&&!(k==="progress"&&PROJ_ID);   /* 專案頁只有即時回報、行事曆兩個分頁（專案的階段、日期、結案在活動部看板的「專案」分頁管） */
const secOf=k=>isExt(k)?secOf(EXT_HOST):k==="done"?"live":k;
/* 部門英文名（DESIGN-next 第四節）：標題列名稱上面、主頁色塊上的英文小標（ui-07 從 shell.js 搬來，主頁也用）。用部門代號（dept/config.js 的 id）對照，不改設定檔；
   表上沒有的部門（例如測試用的水果部）不放英文小標 */
const DEPT_EN={president:"PRESIDENT",secretariat:"SECRETARIAT",rights:"STUDENT RIGHTS",marketing:"MARKETING",finance:"FINANCE",events:"EVENTS",affairs:"CLUB AFFAIRS",pr:"PUBLIC RELATIONS",works:"FACILITIES"};
/* 部門標誌（DESIGN-next 第五節「部門標誌」）：九個部門各一個 SVG（dept/icons/dept-代號.svg；藍 #0a5baa、黃 #f0bc23 寫在檔案裡，不跟主題變）。
   部門標題列（shell.js）用 <img>；主頁的色塊把同一個檔案放進頁面裡（core/js/home.js），零件才能各自動。表上沒有的部門（測試用的水果部）用學生會的 favicon */
const deptLogo=id=>DEPT_EN[id]?`dept/icons/dept-${id}.svg`:"dept/icons/favicon.svg";
