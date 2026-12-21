/* 核心｜安裝成 App（2026-11-06 使用者：安裝後打開預設是總覽頁）
   全會共用一個 App：每一頁（各部門看板、總覽 home.html）都連到根目錄的 manifest.webmanifest（名稱「WORKING」、start_url＝home.html），
   在哪一頁按「安裝」／「加入主畫面」，裝起來都是同一個，打開是總覽，從總覽選部門進看板。
   以前每個部門各一個 App、打開時回到上次停的部門與區塊（localStorage「board-app:last:…」）：這一套拿掉了，不然在總覽選了部門會被跳回上次的部門。
   dept/app/*.webmanifest 留著給已經裝過的舊 App 讀（start_url 也改成總覽），新安裝不會再用到。
   這個檔在 dept/config.js 前面載入。 */
let appStartSec="";   /* render.js 的 curSec 初始值會讀它；預設從第一個區塊開始，網址帶 ?tab=分頁代號 時從那個分頁開始（首頁下排的「預約會長」連到 ?tab=cal&cal=pres；
   舊網址 ?tab=ext＝擴充套組第一頁、?noti=pres＝行事曆分頁；不認得的值 render.js 會忽略） */
try{const q=new URLSearchParams(location.search),t=q.get("tab");if(/^[a-z]{2,12}$/.test(t||""))appStartSec=t;else if(q.get("noti")==="pres")appStartSec="cal"}catch(_){}
/* ?set=acct／guide／device／push：從主頁的設定層點「帳號」「使用說明」「安裝成 App」「通知提醒」進來（home.js）；開好看板後直接打開那一頁（boot.js 呼叫 nav.js 的 setShared），看完回主頁。
   讀到就從網址拿掉（重新整理不會再打開一次） */
let appStartSet="";
try{const u=new URL(location.href),k=u.searchParams.get("set");if(k){if(/^(acct|guide|device|push)$/.test(k))appStartSet=k;u.searchParams.delete("set");history.replaceState(history.state,"",u.pathname+u.search+u.hash)}}catch(_){}
try{localStorage.removeItem("board-app:last:");Object.keys(localStorage).filter(k=>k.startsWith("board-app:last:")).forEach(k=>localStorage.removeItem(k));sessionStorage.removeItem("board-app:id")}catch(_){}   /* 清掉舊版記的位置 */
