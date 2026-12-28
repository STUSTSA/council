/* 核心｜跟著做一次的新手引導（2026-12-06 重寫，DievE：教學重點兩個——①開新卡片（標題幫他填好）、收回、自動儲存、標記報告、拖到右上角完成、刪除；②看每一週自己做了什麼。2026-12-25 完成紀錄併進即時回報：②改成看每週報告自己寫好了）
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
const TOUR_NAME="測試使用教學";   /* 引導幫他填好的標題 */
const tourEv=id=>id&&state.events.find(e=>e.id===id);
const tourPill=id=>id&&document.querySelector(`#events [data-cp="${CSS.escape(id)}"]`);
const tourRow=()=>[...document.querySelectorAll(`${tourPhone()?"#wkSheet":"#wkPane"} [data-wr="done:${CSS.escape(TR.mine)}"]`)].find(x=>x.offsetParent);   /* 剛剛那張在每週報告裡的那一行（week.js） */
/* 每一步：txt＝氣泡文字、at＝指著哪裡（找不到就放在畫面下方中間）、done＝做完了沒（沒有＝只要看，按「下一步」）、in＝進到這一步時做的事 */
const TOUR_STEPS=[
  /* 0 開新卡片：一偵測到新卡片就把標題寫成「測試使用教學」（直接寫進那張卡片的資料，名稱欄畫出來時跟著換；2026-12-07 DievE 實測「建立好就消失」：
     原本等名稱欄畫出來才經 input 事件填，手機慢時沒填到，卡片還是預設名稱，收回時被當成空白卡片不留） */
  {txt:()=>fabOn?"選「文字」，開一張新卡片":"按右下角的 ＋，開一張新卡片",
   at:()=>fabOn?$('[data-fabadd="text"]'):$("#addEvent"),
   done:()=>{if(!kp||TR.snap.ids.has(kp.id))return false;TR.mine=kp.id;const ev=tourEv(kp.id);if(ev&&ev.name===LV_NEW)ev.name=TOUR_NAME;return true}},
  /* 1 標題已填好：名稱欄跟著資料換；不把游標放進去（手機不跳鍵盤，下一步「返回」才不會先被鍵盤吃掉） */
  {txt:()=>`標題幫你填好了：「${TOUR_NAME}」。按「下一步」`,
   at:()=>document.querySelector(".lc-ed [data-kptitle]"),
   in:()=>{const sync=k=>{if(TR.i!==1)return;const f=document.querySelector(".lc-ed [data-kptitle]"),ev=tourEv(TR.mine);
     if(!f){if(k<20)setTimeout(()=>sync(k+1),150);return}   /* 卡片還在打開：等名稱欄畫出來 */
     if(ev&&f.value!==ev.name)f.value=ev.name;if(document.activeElement===f)f.blur()};sync(0)},
   next:"下一步"},
  /* 2 收回：要真的離開編輯才往下。框起來的是卡片左上的返回鈕（電腦按 Esc、點卡片以外的地方也算） */
  {txt:()=>"現在還在編輯這張卡片。按框起來的「返回」，卡片收回清單，才算寫完",
   at:()=>$(".lc:not(.lc-ghost) [data-lcback]"),
   in:()=>{const a=document.activeElement;if(a&&a.closest&&a.closest(".lc-ed"))a.blur()},
   done:()=>!kp&&!editing&&!!tourEv(TR.mine)&&(!tourPhone()||!lvOpen)},
  {txt:()=>"這樣就存好了。每次編輯完、離開卡片，系統會自己儲存，不用按儲存（練習中不會真的存）",
   at:()=>tourPill(TR.mine),next:"下一步"},
  /* 4 報告：這週開會要講的事標「報告」（每週報告當下就多一行，每週三自動失效） */
  {txt:()=>lvOpen===TR.mine?`這週開會要報告的事：按框起來的「報告」，${tourPhone()?"卡片下面那一條":"右邊的每週報告"}會馬上跟著變`:`這週開會要報告的事，要標記「報告」：先點開「${TOUR_NAME}」`,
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
  /* 8～9 每週報告：手機先點底部那一條拉上來；電腦一直在右邊，直接看。專案頁沒有每週報告（只有完成的那一筆） */
  {txt:()=>lvOpen?"先按左上角的返回":"每週報告在下面這一條：點一下拉上來",
   skip:()=>!tourPhone()||!wkHas(),
   at:()=>lvOpen?$(".lc [data-lcback]"):$("#wkBar"),
   done:()=>wsOn},
  {txt:()=>projCur()?"做完的事都留在這裡，點一下就能打開來看":"剛剛做完的那張，已經自動寫進每週報告，不用按生成。點報告的任何一行就會打開那張卡片",
   skip:()=>!wkHas(),
   in:()=>{wkSel=null;renderWeek();const r=tourRow();if(r)wkReveal(r)},
   at:()=>tourRow()||$(tourPhone()?"#wkSheet .ws-box":"#wkPane"),next:"結束練習"},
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
  if(TR.i>=0||!canEdit())return;
  if(lvMust()||fsMode()&&fsBusy()){lvEndEdit().then(async ok=>{if(ok)await (fsBusy()||0);if(ok&&!lvMust()&&!fsBusy())tourStart()});return}   /* 卡片編輯到一半、每週報告裡打到一半的：先真的存好、寫完，不要混進練習裡 */
  tourAsk(false);
  if(setOpen)closeSettings();
  if(curSec!=="live")setSection("live");
  wsClose(true);wkSel=null;whoSel="";lvOpen=dnOpen=fvOpen=null;lcGone();render();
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
  if(snap){kp=null;editing=false;dirty=false;cardEdit="";wsClose(true);lvOpen=dnOpen=null;lcGone();state=normalize(JSON.parse(snap.json));wrWipe();render()}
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
  TR.on=on;clearTimeout(TR.at);ntSync();
  if(TR.i>=0||NT.i>=0)return;
  if(!on||tourDone()||ntHold()){tourAsk(false);return}   /* 看一遍的導覽（下面的 NT）還沒看、或這次開頁剛跑過：先不問 */
  TR.at=setTimeout(()=>{if(TR.on&&!tourDone()&&!ntHold()&&TR.i<0&&NT.i<0)tourAsk(true)},700);
}
/* 設定「重看新手引導」、使用說明頁「跟著做一次」：直接開始（看一遍的導覽正在跑就先收掉） */
function tourReplay(){tourMark(false);if(NT.i>=0)ntEnd(false);const was=setOpen;if(was)closeSettings();setTimeout(tourStart,was?450:0)}
document.addEventListener("click",e=>{
  const t=e.target;if(!t.closest)return;
  if(t.closest("[data-navtour-replay]")){ntReplay();return}
  if(t.closest("[data-tour-replay]")){tourReplay();return}
  if(t.closest("[data-tourskip]")){if(NT.i>=0)ntEnd(false);else if(TR.i>=0)tourEnd(false);else{tourMark(true);tourAsk(false)}return}
  if(t.closest("[data-tournext]")){if(NT.i>=0)ntGo(NT.i+1);else if(TR.i<0)tourStart();else tourGo(TR.i+1);return}
});
addEventListener("resize",()=>{if(NT.i>=0)ntDraw();else if(TR.i>=0)tourDraw();else if(TR.ask)tourPlace($("#addEvent"))});

/* ---------- 看一遍的導覽（2026-12-13，DievE：「你最好給每個第一次用這邊的帳號都來個叫學」） ----------
   只要看：同一個氣泡（#tour）與外框（.tour-hl）依序指著底部工具列每一格、上方鈴鐺、有長按選單的那一格、左上首頁鈕，各一句白話；
   只有「下一步」（最後一步是「完成」）與「略過」，隨時 Esc 也是略過，不用真的去按那些東西。
   步驟依部門自動增減：工具列有哪幾格照 nav.js 的 TABS（專案頁沒有進度）、鈴鐺看得到才講（唯讀的單位沒有鈴鐺）、
   長按選單只講有的（秘書處 CFG.meeting：即時回報＝會議資料、點名，也可以點即時回報頁上面的切換鈕；會長室 CFG.follow：前兩格＝自己、收藏）。
   - 什麼時候自動跑：這個帳號（acct.user.uid；沒登入＝"guest"）在這台裝置第一次進任何部門看板時跑一次。等登入狀態讀到（account.js 的 acctKnown，最多 5 秒）、
     開場畫面收掉，而且沒有全螢幕的東西開著（設定、通知、打開的卡片、對話框、會議資料、工作報告、編輯紀錄、主頁新用戶引導的那一層）、沒在搜尋或編輯時才跑；
     被擋住就過一下再看（每 1.5 秒）。導覽中打開了這些東西，氣泡先藏起來，關掉再出現。
   - 看完或略過都記在這台裝置（localStorage「workboard:tour-nav1:帳號」），不上傳、不碰 Firestore。同一次開頁已經跑過（例如沒登入時看完、接著登入）
     就直接記到新帳號，不連跑兩次。
   - 跟「跟著做一次」（上面的 TR）不同時出現：導覽還沒看過時先不問；這次開頁跑過導覽就不再問。能編輯的人最後一步多一句「想練習新增卡片，設定裡按『重看新手引導』」，
     看完（不是略過）就當作問過了；略過的人下次開頁照舊問。
   - 重看：部門設定的「重看導覽」（nav.js 的 tourSec）、使用說明頁最上面「重看導覽」（guide.js），都是 data-navtour-replay。
   - 自動化測試（navigator.webdriver）不自動跑，導覽的測試 vs1.js 把旗標蓋掉。減少動態時氣泡不滑、不淡入（board.css 與 reduceMotion）。文字一律經過 esc */
const NT_PRE="workboard:tour-nav1:";
const ntKey=()=>NT_PRE+((acct&&acct.user&&acct.user.uid)||"guest");
const ntSeen=k=>{try{return localStorage.getItem(k)==="1"}catch(_){return true}};
const ntMark=k=>{try{localStorage.setItem(k,"1")}catch(_){}};
const NT={i:-1,steps:[],tm:0,wait:0,ready:false,ran:false,key:"",practice:false};
const ntDue=()=>!navigator.webdriver&&!ntSeen(ntKey());
const ntHold=()=>NT.ran||ntDue();   /* 「跟著做一次」先不問 */
/* 擋住導覽的東西：開場畫面、全螢幕的層、搜尋、編輯、另一個引導、長按選單或＋鈕選單開著 */
const ntBlocked=()=>document.hidden||!$("#tabbar")||!!$("#splash")||document.body.classList.contains("intro")||setOpen||notiOpen||editing||TR.i>=0||tbm.on||fabOn
  ||!!lcCur()||wsOn||!!HS.mode||!!HS.q||!!($("#dlg")&&$("#dlg").open)||[...document.querySelectorAll("#agOv,#rptOv,#logOv,#obLayer")].some(x=>!x.hidden);
const NT_TAB={
  live:()=>`「即時回報」：正在做的事一件一張卡，進度隨時改。${secOn("weekly")&&!projCur()?`每週報告就在${lvWide()?"右邊":"下面那一條"}，會自己跟著寫好`:"大家都看得到"}`,
  progress:()=>ISS==="專案"?"「專案」：每個活動專案的階段、日期都在這裡":"「進度」：每個議題從開始到結束的時程，一張圖看完",
  cal:()=>"「行事曆」：約時間、看撞期都在這裡；能編輯的人點一天，按「+ 新增行程」就能加行程",
};
function ntSteps(){
  const tab=k=>()=>$(`#tabbar .tab[data-tab="${k}"]`),name=k=>(TABS().find(x=>x[0]===k)||[])[1]||"",S=[];
  TABS().forEach(([k])=>{if(NT_TAB[k])S.push({txt:NT_TAB[k](),at:tab(k)})});
  S.push({txt:"上方的鈴鐺只放待清點的事，要你確認的才會出現在這裡",at:()=>$("#notiBtn"),skip:()=>{const b=$("#notiBtn");return !b||b.hidden||!b.getClientRects().length}});
  const hosts=TABS().map(t=>t[0]).filter(k=>tbMenuItems(k).length);
  const ext=EXT_SECS.length&&hosts.includes(EXT_HOST);
  if(CFG.follow&&hosts.length)S.push({txt:`${hosts.map(k=>"「"+name(k)+"」").join("、")}右下角有小弧＝可以長按：長按切換看「自己」或「收藏」`+(ext?`；「${name(EXT_HOST)}」長按還能選${EXT_SECS.map(x=>"「"+x[1]+"」").join("或")}`:""),at:tab(hosts[0])});
  else if(ext)S.push({txt:`「${name(EXT_HOST)}」右下角有小弧＝可以長按：長按它選${EXT_SECS.map(x=>"「"+x[1]+"」").join("或")}，也可以點${name(EXT_HOST)}頁最上面的切換鈕`,at:tab(EXT_HOST)});
  S.push({txt:"左上角的首頁鈕回到主頁；帳號、使用說明、外觀這些共用設定都在主頁",at:()=>$(".dhead .dh-home")});
  NT.practice=canEdit()&&secTab("live");
  if(NT.practice)S[S.length-1]={...S[S.length-1],txt:S[S.length-1].txt+"。想練習新增卡片，設定裡按「重看新手引導」跟著做一次"};
  return S;
}
function ntDraw(){
  const b=tourBox(),s=NT.steps[NT.i];if(!s)return;
  if(ntBlocked()){if(!b.hidden){b.hidden=true;document.querySelectorAll(".tour-hl").forEach(x=>x.classList.remove("tour-hl"))}return}
  const was=b.hidden,last=NT.i===NT.steps.length-1;
  if(b.dataset.nt!==String(NT.i)){   /* 換步才換字（role=status：同樣的字不重念） */
    b.dataset.nt=NT.i;
    b.querySelector(".tour-t").innerHTML=esc(s.txt);
    b.querySelector(".tour-n").innerHTML=esc(`導覽 ${NT.i+1}／${NT.steps.length}`);
    const sk=b.querySelector("[data-tourskip]"),go=b.querySelector("[data-tournext]");
    sk.innerHTML=esc("略過");sk.hidden=last;go.hidden=false;go.innerHTML=esc(last?"完成":"下一步");
  }
  b.hidden=false;b.classList.add("tour-run");tourPlace(s.at());
  if(was&&!reduceMotion())b.animate([{opacity:0,transform:"translateY(8px)"},{opacity:1,transform:"none"}],{duration:MO.base,easing:MO.out});
}
function ntGo(i){
  while(i<NT.steps.length&&NT.steps[i].skip&&NT.steps[i].skip())i++;
  if(i>=NT.steps.length){ntEnd(true);return}
  if(NT.i>=0&&i>0)Sfx.play&&Sfx.play("move");
  NT.i=i;ntDraw();
}
function ntStart(){
  if(NT.i>=0||TR.i>=0)return;
  NT.steps=ntSteps();if(!NT.steps.length)return;
  tourAsk(false);NT.key=ntKey();const b=tourBox();delete b.dataset.nt;b.hidden=true;
  NT.i=-1;ntGo(0);if(NT.i<0)return;
  clearInterval(NT.tm);NT.tm=setInterval(ntDraw,300);   /* 每 300ms 對一次位置（鏡片、字型、版面變了）與「有沒有被擋住」 */
}
/* 結束：看完（all）或略過都記下這個帳號（開始時是誰、現在是誰都記） */
function ntEnd(all){
  if(NT.i<0)return;
  clearInterval(NT.tm);NT.tm=0;NT.i=-1;NT.ran=true;ntMark(NT.key);ntMark(ntKey());
  if(all&&NT.practice)tourMark(true);   /* 最後一步已經說了在哪裡練習：不再另外問 */
  const b=$("#tour");if(b){b.hidden=true;b.classList.remove("tour-run");delete b.dataset.nt;b.querySelector("[data-tourskip]").hidden=false}
  document.querySelectorAll(".tour-hl").forEach(x=>x.classList.remove("tour-hl"));
}
/* 每次工具列重畫（tourSync）與登入狀態讀到時看一次：該跑、沒被擋住就跑（等 0.9 秒，讓第一屏先定下來） */
function ntSync(){
  if(!NT.ready||NT.i>=0)return;
  if(NT.ran){const k=ntKey();if(!ntSeen(k))ntMark(k);return}
  if(!ntDue())return;
  clearTimeout(NT.wait);
  NT.wait=setTimeout(()=>{if(NT.i>=0||NT.ran||!ntDue())return;if(ntBlocked()){ntSync();return}ntStart()},ntBlocked()?1500:900);
}
/* 設定、使用說明的「重看導覽」：關掉設定再從頭看（不管看過沒） */
function ntReplay(){if(NT.i>=0||TR.i>=0)return;const was=setOpen;if(was)closeSettings();setTimeout(()=>{NT.ready=true;ntStart()},was?450:0)}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&NT.i>=0&&!ntBlocked()){e.preventDefault();e.stopPropagation();ntEnd(false)}},true);
Promise.race([acctKnown,new Promise(r=>setTimeout(r,5000))]).then(()=>{NT.ready=true;ntSync()});
