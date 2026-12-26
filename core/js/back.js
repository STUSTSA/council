/* 核心｜返回：系統返回鍵／返回手勢
   - 打開一層（每週概述、設定、通知那一頁、編輯紀錄、工作報告）時推一筆瀏覽紀錄：按返回／系統返回手勢先關掉最上面那層，不會直接離開網站。
   - 關的時候播的是各層自己的關閉動畫（換頁動畫 core/js/pagefx.js：這一層往後退、底下那層從後面浮上來）。
   - 瀏覽器自己做了返回動畫（iOS Safari 邊緣滑動等，popstate 的 hasUAVisualTransition）就直接關，不再播一次。
   - 2026-11-05 使用者決定拿掉「預測返回」（手指往右拖、這一層縮小右移）與它的收尾動畫，程式已刪除。 */
const Back=(()=>{
  const stack=[],wait=[];let skip=0;   /* skip＝自己退的還有幾筆沒到；wait＝等它們到了才推的（層的名字） */
  const push=name=>history.pushState({bl:name},"");
  if(history.state&&history.state.bl)history.replaceState(null,"");   /* 重新整理後殘留的紀錄 */
  /* 剛關掉一層（closed 退的那一筆還沒到）又打開一層：等那一退到了才推，不然晚到的那一退會把新的這一筆撤掉，之後按返回就直接離開這一頁 */
  function opened(name,close){
    if(stack.some(x=>x.name===name))return;
    stack.push({name,close});if(skip)wait.push(name);else push(name);sync();
  }
  function closed(name){
    const i=stack.findIndex(x=>x.name===name);if(i<0)return;
    stack.splice(i,1);sync();
    const w=wait.indexOf(name);if(w>=0){wait.splice(w,1);return}   /* 還沒推出去：不用退 */
    if(history.state&&history.state.bl){skip++;history.back()}   /* 最上面是我們推的紀錄就退一筆 */
  }
  /* 把某一層的紀錄直接換成另一層（同一個動作裡關一層、開一層時用，少退一次再推一次）：每週概述 → 返回設定時用 */
  function replace(name,next,close){
    const i=stack.findIndex(x=>x.name===name);if(i<0)return;
    stack[i]={name:next,close};sync();
    const w=wait.indexOf(name);if(w>=0)wait[w]=next;else if(history.state&&history.state.bl===name)history.replaceState({bl:next},"");
  }
  addEventListener("popstate",e=>{
    if(skip){if(!--skip)wait.splice(0).forEach(push);return}
    const top=stack.pop();if(!top)return;
    Sfx.play("back");
    sync();top.close(!!e.hasUAVisualTransition);   /* true＝不要動畫（瀏覽器已經播過） */
  });
  /* 標題列左上的首頁鍵／上一頁鍵（views.js 的 homeSync）：疊的層數一變就更新 */
  function sync(){if(typeof homeSync==="function")homeSync()}
  /* 標題列的「上一頁」：關掉最上面那一層（跟系統返回鍵同一套關法，各層自己的關閉動畫；沒有層了回傳 false） */
  function up(){const t=stack[stack.length-1];if(!t)return false;t.close(false);return true}
  const depth=()=>stack.length,has=n=>stack.some(x=>x.name===n),top=()=>stack.length?stack[stack.length-1].name:"";
  /* 看板 → 各部門總覽：從總覽點進來的就用瀏覽器返回（保留總覽的捲動位置），否則直接開總覽（都有換頁動畫） */
  const cameFromHome=()=>{try{return !!document.referrer&&new URL(document.referrer).pathname.endsWith("/home.html")}catch(_){return false}};   /* 也給 nav.js 的 setShared 用 */
  function home(){
    if(cameFromHome()&&history.length>1&&!stack.length)PageFx.leave(()=>history.back(),true);else PageFx.leave("home.html",true);   /* 兩種都先播「往下滑、淡掉」的返回離開，再換頁（以前 history.back() 直接切掉，主頁還沒好中間是空白） */
  }
  return {opened,closed,replace,home,up,depth,top,has,cameFromHome};
})();
/* 換頁動畫（pagefx.js）的「底下那一頁」：最上面還開著的全畫面層（skip 以外），沒有就是看板本身（#pager，含每週概述） */
function pageUnder(skip){for(const s of ["#rptOv","#logOv:not(.in-pane)","#setOv","#agOv"]){const el=document.querySelector(s);if(el&&el!==skip&&!el.hidden)return el}return $("#pager")}
/* 各層打開時登記：close(instant) 關掉那一層 */
Back.layers={
  settings:()=>Back.opened("settings",i=>closeSettings(i)),
  noti:()=>Back.opened("noti",i=>closeNoti(i)),
  log:()=>Back.opened("log",i=>closeLog(i===true)),
  report:()=>Back.opened("report",i=>closeReport(i)),
  agenda:()=>Back.opened("agenda",i=>closeAgenda(i)),
};
