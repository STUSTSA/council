/* 核心｜跟著做一次的新手引導（2026-12-06 重寫，DievE：教學重點兩個——①開新卡片（標題幫他填好）、收回、自動儲存、標記報告、拖到右上角完成、刪除；②到完成紀錄看每一週自己做了什麼）
   在真的畫面上一步一步帶著做：每一步一個氣泡指著要按的地方，使用者真的做了才進下一步（「下一步」只出現在只要看的那幾步），隨時可以「結束」。
   練習模式（tourSand）：引導一開始把整份資料記下來；引導進行中 persist／fsPersist／prepareSave 不寫任何東西（save.js、store.js 的入口各自先問 tourSand），
   所以練習建的卡片、刪除、完成都只在這個畫面上；結束（做完、按「結束」）就換回開始時那一份，練習的卡片全部消失。重新整理或離開頁面也一樣什麼都沒存。
   - 誰看得到：能編輯即時回報的人（跟 nav.js 的 fabSync 同一個條件）。第一次用（這台裝置沒看過）時＋鈕旁邊先問一句「要不要跟著做一次」；
     設定「重看新手引導」與使用說明頁最上面「跟著做一次」直接開始。看過的記號只存在這台裝置（localStorage），不上傳。
   - 氣泡 #tour 是 fixed 的一個節點，每 300ms 對一次位置與「這一步做完了沒」（只在引導中）；不碰卡片的樣式，指著的那個元素加 .tour-hl。
   - 自動化測試（navigator.webdriver）不自動問；引導自己的測試 tr1.js 把旗標蓋掉。 */
const TOUR_KEY="workboard:tour-live3";   /* 2026-12-06 換成 -live3：改成跟著做的引導，看過舊三步提示的人再問一次 */
const tourDone=()=>{try{return navigator.webdriver||localStorage.getItem(TOUR_KEY)==="1"}catch(_){return true}};
const tourMark=on=>{try{on?localStorage.setItem(TOUR_KEY,"1"):localStorage.removeItem(TOUR_KEY)}catch(_){}};
const TR={i:-1,snap:null,mine:"",del:"",tm:0,ask:false,on:false,at:null};   /* i＝第幾步（-1＝沒在跑）；snap＝開始時的整份資料；mine＝使用者開的那張（標題幫他填「測試使用教學」）；del＝練習刪除用的那張 */
const tourSand=()=>TR.i>=0&&!!TR.snap;   /* 練習模式：所有儲存入口不寫入 */
const tourCoarse=()=>matchMedia("(pointer:coarse)").matches;
const tourPhone=()=>!lvWide();
const TOUR_NEW="新的即時回報",TOUR_NAME="測試使用教學";   /* 新卡片的預設名稱（events.js 的 [data-fabadd]）；引導幫他填好的標題 */
const tourEv=id=>id&&state.events.find(e=>e.id===id);
const tourPill=id=>id&&document.querySelector(`#events [data-cp="${CSS.escape(id)}"]`);
const tourWeek=()=>wkStart(today());
/* 每一步：txt＝氣泡文字、at＝指著哪裡（找不到就放在畫面下方中間）、done＝做完了沒（沒有＝只要看，按「下一步」）、in＝進到這一步時做的事 */
const TOUR_STEPS=[
  /* 0 開新卡片：一偵測到新卡片就把標題寫成「測試使用教學」（直接寫進那張卡片的資料，名稱欄畫出來時跟著換；2026-12-07 DievE 實測「建立好就消失」：
     原本等名稱欄畫出來才經 input 事件填，手機慢時沒填到，卡片還是預設名稱，收回時被當成空白卡片不留） */
  {txt:()=>fabOn?"選「文字」，開一張新卡片":"按右下角的 ＋，開一張新卡片",
   at:()=>fabOn?$('[data-fabadd="text"]'):$("#addEvent"),
   done:()=>{if(!kp||TR.snap.ids.has(kp.id))return false;TR.mine=kp.id;const ev=tourEv(kp.id);if(ev&&ev.name.trim()===TOUR_NEW)ev.name=TOUR_NAME;return true}},
  /* 1 標題已填好：名稱欄跟著資料換；不把游標放進去（手機不跳鍵盤，下一步「返回」才不會先被鍵盤吃掉） */
  {txt:()=>`標題幫你填好了：「${TOUR_NAME}」。按「下一步」`,
   at:()=>document.querySelector(".lc-ed [data-kptitle]"),
   in:()=>{const sync=k=>{if(TR.i!==1)return;const f=document.querySelector(".lc-ed [data-kptitle]"),ev=tourEv(TR.mine);
     if(!f){if(k<20)setTimeout(()=>sync(k+1),150);return}   /* 卡片還在打開：等名稱欄畫出來 */
     if(ev&&f.value!==ev.name)f.value=ev.name;if(document.activeElement===f)f.blur()};sync(0)},
   next:"下一步"},
  /* 2 收回：要真的離開編輯才往下。手機＝左上返回鈕（框起來）；電腦＝Esc 或點卡片以外的地方（框起來的是左邊清單那一欄） */
  {txt:()=>tourPhone()?"現在還在編輯這張卡片。按框起來的「返回」，卡片收回清單，才算寫完":"現在還在編輯這張卡片。按鍵盤 Esc，或點框起來的左邊清單區（卡片以外的地方），編輯才會結束",
   at:()=>tourPhone()?$(".lc [data-lcback]"):$("#events"),
   in:()=>{const a=document.activeElement;if(a&&a.closest&&a.closest(".lc-ed"))a.blur()},
   done:()=>!kp&&!editing&&!!tourEv(TR.mine)&&(!tourPhone()||!lvOpen)},
  {txt:()=>"這樣就存好了。每次編輯完、離開卡片，系統會自己儲存，不用按儲存（練習中不會真的存）",
   at:()=>tourPill(TR.mine),next:"下一步"},
  /* 4 報告：這週開會要講的事標「報告」（每週報告會列進去，每週三自動失效） */
  {txt:()=>lvOpen===TR.mine?"這週開會要報告的事，要標記「報告」：按框起來的「報告」":`這週開會要報告的事，要標記「報告」：先點開「${TOUR_NAME}」`,
   at:()=>lvOpen===TR.mine?$(".lc [data-evrep]")||tourPill(TR.mine):tourPill(TR.mine),
   done:()=>{const ev=tourEv(TR.mine);return !!ev&&reportOn(ev)}},
  {txt:()=>lvOpen&&tourPhone()?"標好了，右邊會出現紅字「報告」。先按左上角的返回，回到清單":`事情做完了：${tourCoarse()?"長按":"按住"}「${TOUR_NAME}」，拖到右上角＝完成`,
   at:()=>lvOpen&&tourPhone()?$(".lc [data-lcback]"):tourPill(TR.mine),
   done:()=>{const ev=tourEv(TR.mine);return !!ev&&!!ev.doneAt}},
  {txt:()=>`這張「練習刪除」不要了：點開它按「刪除」，或${tourCoarse()?"長按":"按住"}拖到左上角`,
   in:()=>{if(TR.del)return;const ev={id:uid("e"),name:"練習刪除",desc:"",blocks:[],createdAt:today(),staff:[],links:[],times:[],round:1,touched:[],...(projCur()?{issueId:PROJ_ID}:{})};
     evTouch(ev);state.events.push(ev);TR.del=ev.id;render()},
   at:()=>lvOpen===TR.del?$("[data-lcdel]")||tourPill(TR.del):tourPill(TR.del),
   done:()=>!!TR.del&&!tourEv(TR.del)},
  {txt:()=>lvOpen&&tourPhone()?"先按左上角的返回":"做完的事都在「完成紀錄」：按這個分頁",
   at:()=>lvOpen&&tourPhone()?$(".lc [data-lcback]"):$('.tab[data-tab="done"]'),
   done:()=>curSec==="done"},
  {txt:()=>"一週一張卡：點這一週",
   skip:()=>!WKPHONE.matches,
   at:()=>document.querySelector(`#doneList .hm-wc[data-week="${tourWeek()}"]`),
   done:()=>doneWeek===tourWeek()},
  {txt:()=>"這一週完成的事都在這裡，剛剛那張也在。"+(repWeek()===tourWeek()?"這一週的每週報告也自動把它寫進去了，不用按生成":"它也自動寫進最上面那一週的每週報告（下週開會用），不用按生成"),
   in:()=>{if(!WKPHONE.matches&&doneWeek!==tourWeek())doneWeekShow(tourWeek())},   /* 電腦：右邊換到這一週（週五起最上面是下一週） */
   at:()=>document.querySelector(`#doneList [data-done="${CSS.escape(TR.mine)}"]`)||document.querySelector("#doneList .wk-rep"),next:"結束練習"},
];
const tourBox=()=>{let t=$("#tour");if(!t){document.body.insertAdjacentHTML("beforeend",`<div class="tour" id="tour" role="status" hidden><p class="tour-t"></p><div class="tour-bar"><span class="tour-n num"></span><button type="button" class="tour-skip" data-tourskip></button><button type="button" class="tour-go" data-tournext></button></div></div>`);t=$("#tour")}return t};
/* 氣泡位置：指著的東西下面（放不下就上面）；沒有指著的東西就在畫面下方中間。被指著的加 .tour-hl */
function tourPlace(el){
  const b=tourBox();document.querySelectorAll(".tour-hl").forEach(x=>{if(x!==el)x.classList.remove("tour-hl")});
  if(!el||!el.getClientRects().length){b.dataset.at="n";b.style.left=Math.max(16,(innerWidth-b.offsetWidth)/2)+"px";b.style.top=Math.max(16,innerHeight-b.offsetHeight-140)+"px";return}
  el.classList.add("tour-hl");
  const r=el.getBoundingClientRect(),h=b.offsetHeight,w=b.offsetWidth;
  const below=innerHeight-r.bottom>h+24||r.top<h+24;
  b.style.left=Math.max(16,Math.min(r.left+r.width/2-w/2,innerWidth-w-16))+"px";
  b.style.top=Math.max(8,Math.min(below?r.bottom+14:r.top-h-14,innerHeight-h-8))+"px";b.dataset.at=below?"b":"t";
  b.style.setProperty("--ax",Math.max(18,Math.min(r.left+r.width/2-parseFloat(b.style.left)-7,w-32))+"px");
}
function tourDraw(){
  const b=tourBox(),s=TOUR_STEPS[TR.i],was=b.hidden;
  b.querySelector(".tour-t").textContent=s.txt();
  b.querySelector(".tour-n").textContent=`練習 ${TR.i+1}／${TOUR_STEPS.length}`;
  b.querySelector("[data-tourskip]").textContent="結束";
  const go=b.querySelector("[data-tournext]");go.hidden=!s.next;go.textContent=s.next||"";
  b.hidden=false;b.classList.add("tour-run");tourPlace(s.at());
  if(was&&!reduceMotion())b.animate([{opacity:0,transform:"translateY(8px)"},{opacity:1,transform:"none"}],{duration:MO.base,easing:MO.out});
}
function tourGo(i){
  while(i<TOUR_STEPS.length&&TOUR_STEPS[i].skip&&TOUR_STEPS[i].skip())i++;
  if(i>=TOUR_STEPS.length){tourEnd(true);return}
  TR.i=i;const s=TOUR_STEPS[i];if(s.in)s.in();tourDraw();
}
/* 每 300ms：這一步做完了就進下一步；練習的卡片不見了（沒取名就收回＝不留）回到開卡片那一步；順便對位置 */
function tourTick(){
  if(TR.i<0)return;const s=TOUR_STEPS[TR.i];
  if(TR.i>=1&&TR.i<=5&&!tourEv(TR.mine)&&!(kp&&kp.id===TR.mine)){TR.mine="";tourGo(0);return}   /* 練習的卡片不見了（不應該發生：標題一開始就填好）：從開卡片重來 */
  if(s.done&&s.done()){Sfx.play&&Sfx.play("move");tourGo(TR.i+1);return}
  tourDraw();
}
/* 開始：記下整份資料（結束時換回來）、收掉設定與疊層、回到即時回報 */
function tourStart(){
  if(TR.i>=0||!canEdit()||editing)return;
  tourAsk(false);
  if(setOpen)closeSettings();
  if(curSec!=="live")setSection("live");
  if(lvOpen){lcSet("live",null);lcGone();render()}
  TR.snap={json:JSON.stringify(state),ids:new Set(state.events.map(e=>e.id))};TR.mine="";TR.del="";
  tourGo(0);clearInterval(TR.tm);TR.tm=setInterval(tourTick,300);
}
/* 結束：換回開始時那一份資料（練習的卡片、刪除、完成全部不算），收掉打開的卡片；all＝做完全部 */
function tourEnd(all){
  if(TR.i<0)return;
  clearInterval(TR.tm);TR.tm=0;TR.i=-1;tourMark(true);
  const b=$("#tour");if(b){b.hidden=true;b.classList.remove("tour-run")}document.querySelectorAll(".tour-hl").forEach(x=>x.classList.remove("tour-hl"));
  if(fabOn)fabClose(true);
  const snap=TR.snap;TR.snap=null;
  if(snap){kp=null;editing=false;dirty=false;cardEdit="";lcSet("live",null);lcSet("done",null);lcGone();state=normalize(JSON.parse(snap.json));render()}
  toast(all?"練習完成，剛剛練習的卡片都清掉了":"已結束練習，剛剛練習的卡片都清掉了");
}
/* 第一次用：＋鈕旁邊問一句。fabSync（nav.js）每次重畫後交進來「現在圓鈕能不能出現」 */
function tourAsk(on){
  TR.ask=on;const b=tourBox();if(TR.i>=0)return;
  if(!on){if(!b.classList.contains("tour-run"))b.hidden=true;document.querySelectorAll(".tour-hl").forEach(x=>x.classList.remove("tour-hl"));return}
  b.querySelector(".tour-t").textContent="第一次用嗎？花一分鐘跟著做一次。練習的卡片最後會清掉，不會存。";
  b.querySelector(".tour-n").textContent="";b.querySelector("[data-tourskip]").textContent="略過";
  const go=b.querySelector("[data-tournext]");go.hidden=false;go.textContent="開始";
  b.hidden=false;tourPlace($("#addEvent"));
}
function tourSync(on){
  TR.on=on;clearTimeout(TR.at);
  if(TR.i>=0)return;
  if(!on||tourDone()){tourAsk(false);return}
  TR.at=setTimeout(()=>{if(TR.on&&!tourDone()&&TR.i<0)tourAsk(true)},700);
}
/* 設定「重看新手引導」、使用說明頁「跟著做一次」：直接開始 */
function tourReplay(){tourMark(false);const was=setOpen;if(was)closeSettings();setTimeout(tourStart,was?450:0)}
document.addEventListener("click",e=>{
  const t=e.target;if(!t.closest)return;
  if(t.closest("[data-tour-replay]")){tourReplay();return}
  if(t.closest("[data-tourskip]")){if(TR.i>=0)tourEnd(false);else{tourMark(true);tourAsk(false)}return}
  if(t.closest("[data-tournext]")){if(TR.i<0)tourStart();else tourGo(TR.i+1);return}
});
addEventListener("resize",()=>{if(TR.i>=0)tourDraw();else if(TR.ask)tourPlace($("#addEvent"))});
