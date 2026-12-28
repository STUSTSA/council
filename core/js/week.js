/* 核心｜每週報告的畫面（2026-12-25 DievE：「讓即時回報跟週報區域合併成一個合理的交互模式…要可以編輯那些即時回報又同時能看到週報變化」）
   原本的「完成紀錄」分頁併進即時回報：做的事（清單、卡片）與報告在同一個畫面，改卡片時報告裡的那一行當下跟著變、亮一下。同一份內容（wrHTML）放在三個地方：
   - 寬螢幕（live.js 的 lvWide）：右邊一直在的一欄 #wkPane。左邊清單、中間打開的卡片、右邊報告；點報告的一行＝在中間打開那張卡片。
   - 其他寬度：底部一條 #wkBar（＋鈕左邊），點一下或往上滑＝報告從底部拉上來（#wkSheet）；點報告的一行＝卡片蓋在上面，關掉卡片就回到報告。
   - 全螢幕的卡片（可以編輯的）：逐行內容與工具列之間一條 .lc-wk，寫這張卡片在報告裡的樣子；點一下展開＝下半部是整份報告、上半部照樣編輯。
   內容是 weekly.js 的 weekLive／weeklyText（當下重排）；存起來的報告（state.weeks）照文字拆行（wkParse），標題對得到卡片的一樣可以點。
   這一輪的報告可以直接打字（2026-12-28）：空白的那一行打字＝建立一張卡片，寬螢幕點一行改字＝改那張卡片（下面「在報告裡打字」段）。存的一直是卡片，沒有另外寫的報告。
   報告下面接那一週其他完成的卡片與勾選項目（wkMore）。專案頁沒有每週報告，這一欄放專案完成的卡片。
   換週：‹ ›、點「第 N 週」選一週、沒有打開卡片時的左右方向鍵。樣式在 board.css「每週報告」段。載入順序：live.js 之後（index.html）。 */
let wkSel=null;   /* 選到的那一週（週一）；null＝跟著最新的一週（weekly.js 的 repWeek：週五起就是下一週） */
const wkCur=()=>wkSel||repWeek();
const wkTag=w=>{const c=wkStart(today());return w===c?"本週":w===addDays(c,7)?"下週":""};   /* 週次旁邊的小標：以今天算（週五起，這一輪的報告是「下週」的） */
/* 這一頁有沒有這一欄：會長室的「收藏」沒有；專案頁有完成的卡片才有；沒有連上、什麼都沒讀到時沒有（不寫成「本週沒有完成項目」） */
const wkHas=()=>storeLag!=="none"&&!favOn("live")&&(PROJ_ID&&projCur()?doneItems().length>0:secOn("weekly")||secOn("done"));
const wkPaneOn=()=>lvWide()&&wkHas();

/* ===== 內容 ===== */
/* 存起來的報告文字拆成一行一行（格式同 weekly.js 的 rows）：縮排＝層級、編號拆開；標題跟卡片（或議題）一字不差的接回那一張。
   同名的先挑那一週前後完成的，再挑還在進行中的 */
function wkParse(text,w){
  const by=new Map(),put=(t,o)=>{const k=String(t||"").trim();if(k)by.has(k)?by.get(k).push(o):by.set(k,[o])};
  state.events.forEach(e=>put(e.name,e));state.issues.forEach(i=>put(i.title,i));
  const lo=addDays(w,-10),hi=addDays(w,6),near=x=>x.doneAt&&x.doneAt.slice(0,10)>=lo&&x.doneAt.slice(0,10)<=hi;
  const pick=t=>{const a=by.get(t);return a?a.find(near)||a.find(x=>!x.doneAt)||a[a.length-1]:null};
  const find=t=>{let s=pick(t.replace(/：$/,""));for(let i=t.lastIndexOf("：");!s&&i>0;i=t.lastIndexOf("：",i-1))s=pick(t.slice(0,i));return s};   /* 「標題：項目」取標題（標題自己有冒號時從後面往前試） */
  let last=null;
  return String(text||"").split("\n").map((l,i)=>{
    const m=/^(\s*)(\d+\.\s+|\(\d+\)\s+)?(.*)$/.exec(l),no=m[2]||"",t=m[3].trim(),lv=no[0]==="("?3:no?2:!i&&!m[1]?0:m[1].length>=8?2:1;
    const src=lv===3?last:lv===2&&no?last=find(t):null;
    return {ind:m[1],no,t,lv,key:"l"+i,src,ex:/^說\s*明/.test(t),none:lv===2&&!no};
  });
}
/* 那一週的報告（一週通常一份；以前手動存過的可能有好幾份）：{id,date,auto,man,text,rows,from,to}；from～to＝收錄哪幾天的進度（當下重排的才知道）。
   兩個人同時存下這一週的第一筆會多出一份自動的（weekAutoSync 之後會把每一份都排成一樣）：自動而且內容一樣的只列一份。
   這一輪（repWeek）：部門編輯者看當下重排的；其他人看存起來的那一份（有勾選項目），還沒有人存過（週五剛進入新的一輪）就用看得到的卡片當場排，不會是空的 */
function wkDocs(w){
  const rs=state.weeks.filter(x=>x.date&&wkStart(x.date)===w).sort((a,b)=>b.date.localeCompare(a.date)).filter((x,i,a)=>!wkLive(x)||a.findIndex(y=>wkLive(y)&&y.text===x.text)===i),saved=x=>({id:x.id,date:x.date,text:x.text,rows:wkParse(x.text,w)});
  if(w!==repWeek())return rs.map(saved);
  const live=rs.filter(wkLive),man=rs.filter(x=>!live.includes(x));
  if(man.length)return man.map(x=>({...saved(x),man:String(x.id).startsWith("wauto")}));
  const ed=wrCan()||deptCan()&&!roView&&!!(fsBusy()||fsLeft());   /* 斷線、還沒寫進去的（store.js）：報告照畫面上的卡片排，剛打的那一行不會不見 */
  if(!ed&&live.length)return [{...saved(live[0]),auto:true}];
  const r=ed?weekLive():buildWeekly();
  return [{id:live[0]?live[0].id:"",date:w,auto:true,text:r.text,rows:r.rows,from:addDays(r.start,1),to:r.end}];
}
/* 一行指到哪一張：live 即時回報／done 完成的（即時回報或結案的議題）／issue 還沒結案的議題（在進度頁） */
const wkRef=x=>x?(x.doneAt?"done":state.issues.includes(x)?"issue":"live")+":"+x.id:"";
const wkKey=x=>x?x.fromEv||x.id:"";   /* 同一張卡（分段完成的紀錄 fromEv 跟原本那張算同一張） */
const wkOnKey=()=>{const c=lcCur();return c&&c[0]!=="fav"?wkKey(state.events.find(e=>e.id===c[1])||state.issues.find(i=>i.id===c[1])):""};   /* 打開的那一張 */
/* ty＝可以打字（wrTy）：1＝多兩行空白、2＝連報告上的行也能改（改得到的那幾行不是按鈕：按鈕裡不能打字） */
const wkRowsHTML=(rows,pre="",ty=0)=>{const on=wkOnKey();return rows.map(r=>{
  const ref=wkRef(r.src),ed=ty===2&&ref&&r.ed,tag=ed?"div":ref?"button":"p";
  return `<${tag} class="wr-l lv${r.lv}${r.ex?" ex":""}${r.none?" none":""}${on&&wkKey(r.src)===on?" on":""}${whoSel&&r.src&&!whoHas(r.src)?" dim":""}"${ref?`${ed?"":' type="button"'} data-wr="${esc(ref)}"`:""} data-fk="${esc(pre+r.key)}">${r.no?`<span class="wr-n num">${esc(r.no.trim())}</span>`:""}<span class="wr-x">${ed?esc(ed[0])+wrEdHTML(r.src.id,ed[3],ed[1])+esc(ed[2]):r.t?esc(r.t):"&nbsp;"}</span></${tag}>${ty&&r.key==="h1"?wrNewHTML("+done","輸入完成事項"):""}`}).join("")+(ty?wrNewHTML("+rep","輸入工作回報"):"")};
const wkCpHTML=x=>{const on=dnOpen===x.id;return `<button type="button" class="cp done${on?" sel":""}${whoSel&&!whoHas(x.o)?" dim":""}" data-wr="done:${esc(x.id)}" data-done="${esc(x.id)}" data-st="done"${on?' aria-current="true"':""}><span class="live-dot" aria-hidden="true"></span><b>${esc(x.title)}</b><span class="cp-d num">${esc(fmt(x.d).slice(5))}</span></button>`};
/* 報告下面：那一週完成、但上面沒有一行指到它的，以及那一週勾起來的項目（只有過去的週；這一輪的已經在報告裡）。
   一筆一筆比，不看是不是同一張卡：同一週完成一段、後來整張也完成，報告只寫一行、只指到其中一筆，另一筆列在這裡——每一筆完成紀錄都要點得到 */
function wkMore(w,docs){
  const rows=docs.flatMap(d=>d.rows),inDoc=new Set(rows.map(r=>r.src)),txt=new Set(rows.map(r=>r.t));
  const done=doneItems().filter(x=>wkStart(x.d)===w&&!inDoc.has(x.o));
  const cks=(w===repWeek()?[]:wkChecks(w)||[]).filter(x=>!txt.has(x.text)&&!txt.has(x.ev.name+"："+x.text));
  const ck=x=>`<button type="button" class="cp done ck${whoSel&&!whoHas(x.ev)?" dim":""}" data-st="done" data-wr="${esc(wkRef(x.ev))}" aria-label="${esc(x.text)}（${esc(x.time?x.time+"，":"")}來自 ${esc(evName(x.ev))}）"><span class="cp-ic" aria-hidden="true">${ico(x.time?"calendar":"check","sm")}</span><b>${esc(x.text)}</b><span class="cp-d">${esc(evName(x.ev))}</span></button>`;
  return done.length||cks.length?`<div class="wr-more"><div class="cps">${done.length?`<div class="cps-h" data-key="h-done">${docs.length?"這週另外完成":"這週完成"} <span class="num">${done.length}</span></div>${done.map(wkCpHTML).join("")}`:""}${cks.length?`<div class="cps-h" data-key="h-ck">勾選項目</div>${cks.map(ck).join("")}`:""}</div></div>`:"";
}
/* 整份：標題與複製、第幾週（可選）、收錄的日期、報告、那一週其他完成的 */
function wrHTML(w){
  if(projCur())return wrProjHTML();
  const all=doneWeeks(doneItems()).map(x=>x[0]),i=all.indexOf(w),docs=wkDocs(w),d=docs[0],cur=w===repWeek(),md=x=>esc(fmt(x).slice(5));
  const step=(n,ic,l)=>`<button type="button" class="wr-ar" data-wrstep="${n}" aria-label="${l}"${all[i+n]?"":" disabled"}>${ico(ic,"solo")}</button>`;
  const doc=(x,n)=>`<div class="wr-doc" data-key="d:${esc(x.auto?"auto":x.id)}">${docs.length>1?`<div class="wr-dh"><span class="num">${md(x.date)}</span><button type="button" class="icon" data-wrcopy="${n}">複製文字</button></div>`:""}${wkRowsHTML(x.rows,n+":",wrTy(w,docs))}
      ${!x.auto&&(x.man&&cur||fsDelOk())?`<div class="wr-tools" data-week="${esc(x.id)}">${x.man&&cur?`<button type="button" class="ghost icon auth-only" data-autoweek>改回自動更新</button>`:""}${fsDelOk()?`<button type="button" class="icon danger auth-only" data-delweek aria-label="刪除 ${md(x.date)} 的每週報告">刪除</button>`:""}</div>`:""}</div>`;
  return `<section class="wr" aria-label="每週報告">
    <div class="wr-h"><h2 class="sec-h" data-en="REPORT">每週報告</h2>${docs.length===1?`<button type="button" class="icon" data-wrcopy="0">複製文字</button>`:""}</div>
    <div class="wr-w">${step(1,"prev","前一週")}${cselHTML({name:"wkWeek",value:w,cls:"wr-sel",aria:"選一週",options:all.map(x=>[x,wkLabel(x),wkRange(x)])})}${step(-1,"next","後一週")}${wkTag(w)?`<span class="wr-tag">${wkTag(w)}</span>`:""}</div>
    <p class="wr-d"><span class="num">${esc(wkRange(w))}</span>${d&&d.from?`<span>收錄 <span class="num">${md(d.from)} – ${md(d.to)}</span></span>`:""}${d&&d.auto?`<span class="wr-auto">自動更新</span>`:""}</p>
    <div class="wr-b" data-flip="wr">${docs.map(doc).join("")||`<p class="wr-none">這週沒有報告</p>`}${wkMore(w,docs)}${!all[i+1]&&typeof termLinkHTML==="function"?termLinkHTML():""}</div></section>`;   /* termLinkHTML：學期歸檔（termdata.js）的入口，接在最舊那一週下面 */
}
/* 專案頁：這個專案完成的卡片，照週分組 */
function wrProjHTML(){
  const xs=doneItems(),wk=doneWeeks(xs).filter(([,a])=>a.length);
  return `<section class="wr" aria-label="已完成"><div class="wr-h"><h2 class="sec-h" data-en="DONE">已完成<span class="count">${xs.length}</span></h2></div>
    <div class="wr-b" data-flip="wr"><div class="cps">${wk.map(([w,a])=>`<div class="cps-h" data-key="w${esc(w)}">${esc(wkLabel(w))}</div>${a.map(wkCpHTML).join("")}`).join("")}</div></div></section>`;
}

/* ===== 畫進畫面 ===== */
/* 畫進 host：跟上一次同一份（sig 一樣）時，文字變了或新出現的行亮一下、捲到看得見；換週、第一次畫、資料剛讀到時不亮。
   整頁重畫（render）時位置的滑動由 render 的 Anim 處理；只重畫這裡（打字、勾選）就自己比一次 */
const wkSeen=new WeakMap();
function wkPaint(host,html,sig){
  {const o=wkSeen.get(host);if(o&&o.html===html&&o.sig===sig&&o.on===wkOnKey()&&!wkHit)return}
  const flip=rendering?null:Anim.capture(host),old=wkSeen.get(host),on=wkOnKey(),rows=new Map(),hit=[],at=wrAt(host);
  morphTo(host,html);if(at)wrStay(host,at);
  const me=host.querySelector(".wr-l:has(.wr-e:focus)");   /* 游標所在的那一行：打到一半不亮，重排之後也一定看得到它 */
  host.querySelectorAll(".wr-l[data-fk]:not(.none,.new)").forEach(el=>{const k=el.dataset.fk,t=el.lastElementChild.textContent;rows.set(k,t);if(old&&old.sig===sig&&old.rows.get(k)!==t&&el!==me)hit.push(el)});
  if(flip)Anim.play(flip);
  if(wkHit)host.querySelectorAll(".wr-l[data-wr]").forEach(el=>{if(!hit.includes(el)&&el.dataset.wr.endsWith(":"+wkHit))hit.push(el)});
  hit.forEach(wkFlash);
  const first=me&&me.isConnected?me:hit.find(el=>el.classList.contains("on"))||hit[0]||(!old||old.on!==on||old.sig!==sig?host.querySelector(".wr-l.on,.cp.sel"):null);
  if(first)wkReveal(first,!!old);
  wkSeen.set(host,{sig,rows,on,html});
}
/* 報告的一行：整行亮在 ::before 上（board.css 的 .wr-l::before；元素本身的位移留給 Anim）。卡片裡的一行（.ln）直接亮底色 */
function wkFlash(el){
  if(reduceMotion())return;
  const row=el.matches(".wr-l"),a=el.getAnimations({subtree:true}).find(x=>x.id==="wr-hit");if(a){a.currentTime=0;return}   /* 一直打字：同一個動畫重頭算，不疊 */
  el.animate(row?[{opacity:1},{opacity:.9,offset:.35},{opacity:0}]:[{backgroundColor:"color-mix(in srgb,var(--acc2) 24%,transparent)"},{backgroundColor:"color-mix(in srgb,var(--acc2) 0%,transparent)"}],{id:"wr-hit",duration:1900,easing:"ease-out",...(row?{pseudoElement:"::before"}:{})});
}
/* 只捲報告自己的捲動區，頁面不動。離上下緣留 28（捲動區很矮時放中間） */
function wkReveal(el,smooth){
  const b=el.closest(".wr-b,.lc-wki");if(!b||!b.clientHeight)return;
  const r=el.getBoundingClientRect(),q=b.getBoundingClientRect(),g=Math.max(0,Math.min(28,(q.height-r.height)/2)),e=Math.min(8,g),d=r.top<q.top+e?r.top-q.top-g:r.bottom>q.bottom-e?r.bottom-q.bottom+g:0;
  if(d)b.scrollBy({top:d,behavior:smooth&&!reduceMotion()?"smooth":"auto"});
}
/* 正在看以前的週、又改到這一輪的報告（完成、勾選、標報告、改字）＝換回這一輪，亮那張卡片的行（id）；不然改了看不到。
   wkNowTx＝看以前的週時，這一輪報告上一次的內容：打字中（kp）用它比有沒有真的改到 */
let wkHit="",wkNowTx=null;
function wkNow(id){if(wkSel){wkSel=null;wkHit=id}}
const wkSig=w=>[w,canEdit(),!fsMode()||!!storeFsBase,!!WKB.base].join("|");   /* 這幾樣變了＝換了一份，不是「改到」 */
function renderWeek(){
  const pane=$("#wkPane");if(!pane)return;
  if(wkSel&&(wkSel===repWeek()||!doneWeeks(doneItems()).some(([w])=>w===wkSel)))wkSel=null;
  if(wkSel&&!projCur()){const d=wkDocs(repWeek())[0],tx=d?d.text:"";if(kp&&wkNowTx!==null&&tx!==wkNowTx)wkNow(kp.id);wkNowTx=wkSel?tx:null}else wkNowTx=null;
  const w=wkCur(),on=wkPaneOn();
  pane.hidden=!on;
  if(on)wkPaint(pane,wrHTML(w),wkSig(w));else if(pane.firstChild){pane.textContent="";wkSeen.delete(pane)}
  if(wsOn){if(lvWide()||!wkHas())wsClose(true);else if(!lcCur())wkPaint($("#wkSheet .ws-in"),wrHTML(w),wkSig(w))}   /* 卡片蓋在上面時先不畫：關掉卡片回來才看得到哪幾行變了 */
  const st=document.querySelector("#lcFull .lc-wk"),ev=st&&state.events.find(e=>e.id===lvOpen);
  if(ev)wkPaint(st,lcWkIn(ev),wkSig(repWeek())+ev.id);
  if(!wsOn||!lcCur())wkHit="";
  if([...wrD.values()].some(d=>!wrEl(d)))setTimeout(()=>lvEndEdit(true));   /* 打到一半的那一行不見了（視窗變窄、那張卡片被別人改走）：先存起來，字不會不見 */
  wkBarSync();
}
/* 打字、勾選（live.js 的 kpSync）直接寫進 state、不整頁重畫：下一格畫面只重算報告 */
let wkRaf=0;
function wkTouch(){if(!wkRaf)wkRaf=requestAnimationFrame(()=>{wkRaf=0;renderWeek()})}

/* ===== 換週、打開一張 ===== */
/* 從別的地方（搜尋）打開一張完成的卡片時看哪一週：正在看的報告就寫著它＝不換；不然是它完成後那一週的報告（週一開會講上週做的）；都沒寫＝它完成的那一週 */
function wkOf(it){
  const w=wkStart(it.d),has=x=>wkDocs(x).some(d=>d.rows.some(r=>wkKey(r.src)===wkKey(it.o)));
  return [wkCur(),addDays(w,7)].find(has)||w;
}
function wkGo(w){
  const all=doneWeeks(doneItems()).map(x=>x[0]);if(!all.includes(w)||w===wkCur())return false;
  const dir=w>wkCur()?1:-1;wkSel=w===repWeek()?null:w;
  Sfx.play("tab");renderWeek();
  const b=(wsOn?$("#wkSheet"):$("#wkPane")).querySelector(".wr-b");
  if(b){b.scrollTop=0;if(!reduceMotion())[...b.children].forEach(x=>x.animate([{opacity:0,transform:`translateX(${dir*28}px)`},{opacity:1,transform:"none"}],{duration:MO.slow,easing:MO.out}))}
  return true;
}
const wkStep=n=>{const all=doneWeeks(doneItems()).map(x=>x[0]);return wkGo(all[all.indexOf(wkCur())+n])};   /* n＝1 較舊、-1 較新 */
/* 點報告裡的一行（el＝那一行：手機的卡片從它長出去）：編輯中先存好再換；已經開著的那一張不收 */
async function wkOpen(ref,el){
  const i=ref.indexOf(":"),k=ref.slice(0,i),id=ref.slice(i+1),line=el&&el.classList.contains("lv3")?el.lastElementChild.textContent:"";
  const c=lcCur();
  if(!(c&&c[0]===k&&c[1]===id)){
    if(!(await lvEndEdit(true)))return;
    if(k==="issue"){if(wsOn)wsClose(true);hsGo({k,id});return}
    lcShow(k,id,el);
  }
  if(line){const h=lcCard(),ln=h&&[...h.querySelectorAll(".ln")].find(x=>{const t=x.querySelector(".tx");return t&&(t.value!==undefined?t.value:t.textContent).trim()===line});   /* 勾選項目那一行：卡片裡的同一行也亮一下 */
    if(ln){ln.scrollIntoView({block:"nearest",behavior:reduceMotion()?"auto":"smooth"});wkFlash(ln)}}
}
document.addEventListener("click",e=>{
  const t=e.target;if(!t.closest)return;
  const row=t.closest("[data-wr],.wr-l.new"),fd=row&&row.querySelector(".wr-e");
  if(fd&&fd!==document.activeElement)wrFocus(fd);   /* 點在編號或那一行的空白處：游標也放進去 */
  if(row){if(row.dataset.wr){e.preventDefault();wkOpen(row.dataset.wr,row)}return}
  const st=t.closest("[data-wrstep]");if(st){wkStep(+st.dataset.wrstep);return}
  const cp=t.closest("[data-wrcopy]");
  if(cp){const d=wkDocs(wkCur())[+cp.dataset.wrcopy];if(!d)return;copyText(d.text);cp.classList.add("copied");cp.innerHTML="已複製"+ico("check","sm");clearTimeout(cp._t);cp._t=setTimeout(()=>{cp.classList.remove("copied");cp.textContent="複製文字"},1500);return}
  if(t.closest("[data-lcwk]")){wkStrip=!wkStrip;Sfx.play(wkStrip?"open":"back");const box=t.closest(".lc-wk");box.classList.toggle("on",wkStrip);renderWeek();setTimeout(lcWkFit,MO.slow);return}
  if(t.closest("#wkBar")){wsOpen();return}
  if(t.closest("[data-wsx]"))wsClose();
});
document.addEventListener("change",e=>{if(e.target.name!=="wkWeek"||!e.target.closest(".wr-sel"))return;const w=e.target.value;setTimeout(()=>wkGo(w),reduceMotion()?0:150)});   /* 等清單收完再換 */
/* 鍵盤：Esc＝收起底部的報告；沒有打開卡片時 ←＝前一週、→＝後一週（打字中、對話框、設定、通知開著時不處理；卡片開著時左右鍵是上一張／下一張，live.js） */
document.addEventListener("keydown",e=>{
  if(e.defaultPrevented||e.isComposing||lcCur()||setOpen||notiOpen||$("#dlg").open||HS.mode)return;
  if(e.key==="Escape"&&wsOn){e.preventDefault();wsClose();return}
  if((e.key!=="ArrowLeft"&&e.key!=="ArrowRight")||e.altKey||e.ctrlKey||e.metaKey||document.querySelector(".csel.open")||!(wsOn||curSec==="live"&&wkPaneOn())||projCur())return;
  const a=document.activeElement;if(a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)||a.closest("[role=tablist]")))return;
  if(wkStep(e.key==="ArrowLeft"?1:-1))e.preventDefault();
});

/* ===== 在報告裡打字（2026-12-28 DievE：「讓每周回報改回可以編輯 但是是以卡片的格式 他打完後左方同步出現建立好的卡片…完成事項的話也是」） =====
   報告一樣是照卡片排出來的，這裡打的字存成卡片，不會另外存一份報告：
   - 空白的一行（wrNewHTML；放在新的一行會出現的地方：完成事項最新的排最前面所以在最上面，工作回報在最後面）：打完＝建立一張卡片。（一）是已完成的卡片，（二）是標了「報告」的即時回報，都標上正在看的那位專員。
     寬螢幕接著在中間打開那張卡片，游標留在空白行可以再打下一行；手機留在報告裡連續打，點那一行才打開。
   - 報告上的一行（寬螢幕；row.ed，weekly.js 的 weeklyText）：點了打開那張卡片，游標就在字裡，改的是卡片的名稱，或「標題：項目」後面的那一項；清空＝不改。手機點一行照舊是打開卡片，在卡片上改。結案的議題、過去的週、以前手動改過的報告不能打。
   - 打完＝Enter、Esc、點別的地方、Tab 離開；注音選字中的 Enter 不算。打到一半的字放在 wrD，還沒寫進資料；所有會離開的地方都先經過 lvEndEdit（live.js），它最後叫 wrSave 存好。
   - 同一張卡片不會兩邊同時編輯：游標一進到它的那一行，中間的編輯就先存好、結束；要回卡片上改，點卡片時先存好這一行。別人同時改了這張：打完存的時候併起來，併不起來照舊問（store.js 的 fsLock）。 */
const wrD=new Map(),wrKeyOf=(k,b)=>k+"\n"+b;   /* 打到一半的：k＝卡片 ID，或 "+done"／"+rep"（空白的一行）；b＝行 ID，""＝卡片名稱；t＝目前的字 */
const wrCan=()=>canEdit()||loggedIn()&&(wrD.size>0||!!wrNow()&&deptCan()&&!roView);   /* 打到一半斷線（整頁暫時變成唯讀）：游標還在的那一行留著，按 Enter 照樣可以打下一行 */
const wrHov=matchMedia("(hover:hover)");
const wrTy=(w,docs)=>w===repWeek()&&docs.length===1&&docs[0].auto&&wrCan()?lvWide()&&wrHov.matches?2:1:0;   /* 2＝每一行都能打（寬螢幕、有滑鼠）；1＝只有空白的那一行（手機、平板：點一行是打開卡片，不要一點就跳出鍵盤）；0＝不能打 */
const wrEdHTML=(k,b,t,ph)=>{const d=wrD.get(wrKeyOf(k,b));return `<span class="wr-e" contenteditable="plaintext-only" spellcheck="false" role="textbox" aria-label="${ph||(b?"項目":"名稱")}" data-wre="${esc(k)}" data-wrb="${esc(b)}"${ph?` data-ph="${ph}"`:""}>${esc(d?d.t:t)}</span>`};
const wrNewHTML=(k,ph)=>`<div class="wr-l new" data-fk="${k}"><span class="wr-n" aria-hidden="true"></span><span class="wr-x">${wrEdHTML(k,"","",ph)}</span></div>`;
const wrEls=d=>[...document.querySelectorAll(`.wr-e[data-wre="${CSS.escape(d.k)}"][data-wrb="${CSS.escape(d.b)}"]`)],wrEl=d=>wrEls(d)[0];
const wrKey=a=>wrKeyOf(a.dataset.wre,a.dataset.wrb),wrOn=k=>[...wrD.values()].some(d=>k==="events/"+d.k);
const wrNow=()=>{const a=document.activeElement;return a&&a.matches(".wr-e")?a:null};
const wrTx=t=>String(t||"").replace(/[\r\n\t]+/g," ").replace(/\u00a0/g," ").trim();
const wrMax=b=>b?StoreMap.TXT_MAX:500;   /* 跟卡片上的名稱、一行內容同一個上限 */
/* 現在存著的字；卡片或那一行已經不在了＝null */
const wrWas=d=>{if(d.k[0]==="+")return "";const e=state.events.find(x=>x.id===d.k),b=e&&d.b&&(e.blocks||[]).find(x=>x.id===d.b);return !e||d.b&&!b?null:wrTx(d.b?b.text:e.name)};
const wrDue=soft=>{const a=soft&&wrNow(),k=a&&wrKey(a);return [...wrD.values()].filter(d=>wrKeyOf(d.k,d.b)!==k)};   /* 現在要存的；soft（只是換一行打）＝游標還在的那一行不算 */
const wrReal=(a=[...wrD.values()])=>a.filter(d=>{const t=wrTx(d.t),w=wrWas(d);return t&&w!==null&&t!==w});
const wrPend=()=>wrReal().length>0;
/* 游標放到那一行的第幾個字（不給＝最後） */
function wrPut(el,n=el.textContent.length){const s=getSelection(),t=el.firstChild;if(t&&t.nodeType===3)s.collapse(t,Math.min(n,t.length));else s.collapse(el,0)}
function wrFocus(el,n){el.focus({preventScroll:true});wrPut(el,n)}
/* 報告重排時游標留在原本那一行（wkPaint）：at＝哪一行、第幾個字。那一行換了位置（一項變成兩項）就放到新的那一格；沒有在打、字被別人改了的換成新的 */
function wrAt(host){const a=wrNow();if(!a||!host.contains(a))return null;const s=getSelection(),r=document.createRange();r.selectNodeContents(a);if(a.contains(s.focusNode))r.setEnd(s.focusNode,s.focusOffset);return {k:wrKey(a),n:String(r).length}}
function wrStay(host,at){
  let a=wrNow();
  if(!a||wrKey(a)!==at.k){if(document.activeElement!==document.body||!(a=[...host.querySelectorAll(".wr-e")].find(x=>wrKey(x)===at.k)))return;wrFocus(a,at.n)}
  const t=wrD.has(at.k)?null:wrWas({k:a.dataset.wre,b:a.dataset.wrb});if(t!==null&&wrTx(a.textContent)!==t){a.textContent=t;wrPut(a)}
}
/* 畫面上同一筆的其他地方跟著打的字變：清單的膠囊、中間那張卡片、報告裡的另一行 */
function wrMirror(d,t){
  if(d.k[0]==="+")return;const k=CSS.escape(d.k),b=CSS.escape(d.b),e=state.events.find(x=>x.id===d.k),me=wrNow();
  document.querySelectorAll(`.wr-e[data-wre="${k}"][data-wrb="${b}"],`+(d.b?`#evDetail .lc[data-ev="${k}"] .ln[data-blk="${b}"] span.tx`:`#events [data-cp="${k}"]>b`)).forEach(x=>{if(x!==me)x.textContent=t});
  const h=!d.b&&e&&document.querySelector(`#evDetail .lc[data-ev="${k}"] b.lc-title`);if(h)h.textContent=evName({...e,name:t});
}
/* 收掉打到一半的（a；不給＝全部）：每一格換成現在存著的字（空白的一行＝清空） */
function wrWipe(a=[...wrD.values()]){a.forEach(d=>{wrD.delete(wrKeyOf(d.k,d.b));const t=wrWas(d)||"";wrEls(d).forEach(el=>{if(el.textContent!==t)el.textContent=t});wrMirror(d,t)})}
/* 打好的存成卡片（live.js 的 lvEndEdit 最後一步）：畫面馬上換好、背景寫入，沒寫成的（沒有網路）連上後自己再存，其他原因問一次（store.js）。回傳 false＝沒有存（例如取消了），字留在原地。soft 見 wrDue */
let wrMade=null;   /* 剛建立的那一張 {k,id} */
function wrSave(soft){
  const a=wrDue(soft);if(a.some(d=>wrWas(d)===null&&wrTx(d.t)))toast("這張卡片已經不在了，剛剛打的沒有存");
  if(!wrReal(a).length){wrWipe(a);return true}
  return new Promise(end=>settingSave(()=>{
    const a=wrDue(soft);
    for(const d of wrReal(a)){const t=wrTx(d.t).slice(0,wrMax(d.b)),done=d.k==="+done";
      if(d.k[0]==="+"){
        const ev=evNew({name:t,staff:[whoId()].filter(Boolean),...(done?{doneAt:nowStr()}:{report:true,reportAt:nowTaipei()})});
        evTouch(ev);state.events.push(ev);wrMade={k:done?"done":"live",id:ev.id};wkHit=ev.id;continue}
      const ev=state.events.find(x=>x.id===d.k),b=d.b&&ev.blocks.find(x=>x.id===d.b),tm=b&&b.timeId&&ev.times.find(x=>x.id===b.timeId);
      if(b)b.text=t;else ev.name=t;if(tm)tm.label=t;
      if(!ev.doneAt)evTouch(ev);kpSync(ev)}
    wrWipe(a);end(true)},"",{hush:true}).then(ok=>end(!!ok),()=>end(false)));
}
/* 打完了：存好；open＝寬螢幕接著在中間打開剛建立的那一張；soft＝游標已經在另一行 */
async function wrGo(open,soft){
  wrMade=null;const ok=await lvEndEdit(soft),m=wrMade;wrMade=null;
  if(ok&&m&&open&&lvWide()&&!editing)lcShow(m.k,m.id);
  return ok;
}
document.addEventListener("input",e=>{
  const a=e.target;if(!a.matches||!a.matches(".wr-e"))return;
  if(!a.textContent&&a.firstChild)a.textContent="";   /* 清空後瀏覽器會留一個換行，提示字就不出現 */
  const d={k:a.dataset.wre,b:a.dataset.wrb,t:a.textContent};wrD.set(wrKeyOf(d.k,d.b),d);wrMirror(d,wrTx(d.t)||wrWas(d)||"");
});
/* 一行就是一行：Enter＝打完（有的手機鍵盤只送 beforeinput）；貼上多行接成一行；超過上限不再加字 */
function wrEnter(a){
  const row=a.closest(".wr-l");
  if(a.dataset.wre[0]==="+"){if(wrTx(a.textContent))wrGo(true).then(()=>{if(document.activeElement===document.body&&a.isConnected)wrFocus(a)});return}   /* 先等別張卡片存好的時候整頁鎖住，游標會掉：放回來接著打 */
  a.blur();wrGo().then(ok=>ok&&row.isConnected&&wkOpen(row.dataset.wr,row));
}
document.addEventListener("beforeinput",e=>{
  const a=e.target;if(!a.matches||!a.matches(".wr-e"))return;
  if(/^insert(Paragraph|LineBreak)$/.test(e.inputType)){e.preventDefault();wrEnter(a)}
  else if(e.inputType.startsWith("insert")&&!e.isComposing&&!String(getSelection())&&a.textContent.length+(e.data||"").length>wrMax(a.dataset.wrb))e.preventDefault();
});
document.addEventListener("paste",e=>{
  const a=e.target.closest&&e.target.closest(".wr-e");if(!a||!e.clipboardData)return;
  e.preventDefault();const t=e.clipboardData.getData("text/plain").replace(/\s*[\r\n]+\s*/g," ").slice(0,Math.max(0,wrMax(a.dataset.wrb)-a.textContent.length+String(getSelection()).length));
  if(t)document.execCommand("insertText",false,t);
});
document.addEventListener("keydown",e=>{
  const a=e.target;if(!a.matches||!a.matches(".wr-e")||e.isComposing||e.keyCode===229)return;   /* 注音選字中的 Enter、Esc 給輸入法 */
  if(e.key==="Enter"){e.preventDefault();wrEnter(a)}
  else if(e.key==="Escape"){a.blur();if(wrD.size){e.preventDefault();wrGo(true)}}
},true);
/* 按在同一行的編號、字旁邊的空隙：還在打這一行，游標放到最近的字，不離開 */
let wrDown=null;   /* 這一下是從哪一行的字上按下去的 */
document.addEventListener("mousedown",e=>{
  const a=wrNow(),t=e.target;wrDown=t.closest&&t.closest(".wr-e");
  if(!a||e.button||wrDown||!a.closest(".wr-l").contains(t))return;
  e.preventDefault();const r=a.getBoundingClientRect(),x=e.clientX<r.left,p=document.caretRangeFromPoint&&document.caretRangeFromPoint(clamp(e.clientX,r.left+1,r.right-1),clamp(e.clientY,r.top+1,r.bottom-1));
  if(p&&a.contains(p.startContainer))getSelection().collapse(p.startContainer,p.startOffset);else wrPut(a,x?0:undefined);
},true);
/* 打到一半點別的地方：先存好，點的那一下照常（別的膠囊、按鈕、報告的另一行）；點在空白處＝接著打開剛建立的那一張，這一下不把卡片收起來（live.js 的 lvJust）。
   從字裡面拖著選取、在外面放開的不算點別的地方 */
document.addEventListener("click",e=>{
  const t=e.target,me=wrNow();if(!t.closest)return;
  if(e.detail&&me&&me===wrDown&&!me.contains(t)){lvJust=e;return}
  if(!wrD.size||t.closest("#dlg,.csel-list,#toast,#logOv,#tour"))return;
  const mine=!!me&&me.closest(".wr-l").contains(t);if(mine&&wrD.size===1&&wrD.has(wrKey(me)))return;
  const free=!mine&&!t.closest("a,button,input,textarea,label,[role=button],[data-wr],.wr-l,.lc");if(free)lvJust=e;
  wrGo(free,mine);
},true);
/* 沒有點擊就離開那一行的（Tab、手機鍵盤的「完成」）：一樣存好。剛按下滑鼠、手指的交給上面的點擊；跳出對話框的不算離開 */
document.addEventListener("focusout",e=>{
  const a=e.target;if(!wrD.size||!a.matches||!a.matches(".wr-e"))return;const k=wrKey(a);
  setTimeout(()=>{const n=wrNow();if(wrD.has(k)&&!(n&&wrKey(n)===k)&&!fsDlgOpen())wrGo(false,true)},performance.now()-inmDown<600?700:0);
});
/* 游標進到正在中間編輯的那張卡片的一行：先把卡片存好、結束編輯，之後打的字都算這一行的 */
document.addEventListener("focusin",e=>{const a=e.target;if(a.matches&&a.matches(".wr-e")&&editing&&cardEdit==="e:"+a.dataset.wre)lvEndEdit(true)});

/* ===== 全螢幕卡片裡的那一條（手機邊改邊看） =====
   收著：第幾週的報告＋這張卡片在裡面寫了什麼；展開：整份報告（這張的那幾行有底色），上半部照樣編輯。專案頁、唯讀卡片沒有 */
let wkStrip=false;
function lcWkIn(ev){
  const w=repWeek(),d=wkDocs(w)[0],mine=d?d.rows.filter(r=>wkKey(r.src)===ev.id):[],sub=mine.filter(r=>r.lv===3).map(r=>r.t),one=mine.find(r=>r.lv===2&&r.key.startsWith("d:"));
  const did=sub.length?sub.join("、"):one?one.t.slice(ev.name.length+1):"",rep=mine.some(r=>r.key.startsWith("r:"));
  const tx=[did?`完成 ${did}`:"",rep?"已列入工作回報":""].filter(Boolean).join("・")||(mine.length?mine[0].t:"");
  return `<button type="button" class="lc-wkb" data-lcwk aria-expanded="${wkStrip}">${ico("doc","solo")}<b>${esc(wkLabel(w))}報告</b><span class="lc-wkt${tx?"":" none"}">${esc(tx||"還沒列入")}</span><svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1.5 6.5 6 2l4.5 4.5"/></svg></button>
    <div class="lc-wkd"${wkStrip?"":" inert"}><div class="lc-wki" data-flip="lcwk">${d?wkRowsHTML(d.rows,"s:"):""}</div></div>`;
}
/* 這一條展開、收起、螢幕鍵盤開關、手機轉向之後（高度變了）：這張卡片在報告裡的那一行、正在打的那一行都還要看得到（鍵盤那邊由 util.js 的 kbTrack 捲） */
function lcWkFit(){const r=document.querySelector("#lcFull .lc-wk.on .wr-l.on");if(r)wkReveal(r,true);caretShow()}
if(window.visualViewport){let t=0;visualViewport.addEventListener("resize",()=>{clearTimeout(t);t=setTimeout(lcWkFit,160)})}
const lcWkHTML=ev=>projCur()?"":`<div class="lc-wk${wkStrip?" on":""}">${lcWkIn(ev)}</div>`;

/* ===== 底部那一條與拉上來的報告（窄的畫面） ===== */
let wsOn=false,wkBarTxt="";
function wkBarSync(){
  let b=$("#wkBar");
  if(!b){document.body.insertAdjacentHTML("beforeend",`<button type="button" class="wk-bar" id="wkBar" aria-haspopup="dialog" hidden></button>`);b=$("#wkBar");wkBarDrag(b)}
  const can=!lvWide()&&wkHas()&&curSec==="live",on=can&&!notiOpen&&!HS.mode&&!lcCur()&&!editing;let pulse=false;
  document.body.classList.toggle("wk-room",can);   /* 內容底部的留白（board.css 的 --fab-in）：看這一頁有沒有這一條，不看這一刻有沒有出現 */
  if(can){
    const w=wkCur(),pj=projCur(),d=pj?null:wkDocs(w)[0],n=pj?doneItems().length:d?d.rows.filter(r=>r.lv===2&&!r.none).length:0,tag=pj?"":wkTag(w),name=pj?"已完成":wkLabel(w)+"報告";
    b.setAttribute("aria-label",`${name}${tag?`（${tag}）`:""}，${n} 項`);
    morphTo(b,`${ico(pj?"done":"doc","solo")}<b>${esc(name)}</b>${tag?`<span class="wr-tag">${tag}</span>`:""}<span class="wk-bn"><span class="num">${n}</span> 項</span><svg class="wk-bc" viewBox="0 0 12 8" aria-hidden="true"><path d="M1.5 6.5 6 2l4.5 4.5"/></svg>`);
    const tx=wkSig(w)+"|"+(d?d.text:n);if(on&&!wsOn){pulse=!!wkBarTxt&&wkBarTxt!==tx&&wkBarTxt.startsWith(wkSig(w)+"|");wkBarTxt=tx}   /* 內容變了（完成一張、編輯完回來）：這一條彈一下 */
  }
  const late=!b._tgl;Anim.toggle(b,on);
  if(pulse&&!reduceMotion())b.animate([{transform:"none"},{transform:"scale(1.05)",offset:.35},{transform:"none"}],{duration:560,easing:MO.out,delay:late?MO.slow:0});
}
/* 報告拉上來時底下的頁面、工具列、圓鈕不能點也拿不到焦點（圓鈕與底部那一條自己也用 inert：anim.js 的 toggle，收起時照它們的狀態還原） */
const wsInert=on=>["#pager","#tabbar","#addEvent","#wkBar"].forEach(q=>{const el=$(q);if(el)el.inert=on||el._tgl===false});
/* 報告從底部拉上來；登記 Back（系統返回鍵先收起它） */
function wsOpen(){
  if(wsOn||lvWide()||!wkHas())return;wsOn=true;wkBarTxt="";
  let s=$("#wkSheet");
  if(!s){document.body.insertAdjacentHTML("beforeend",`<div class="ws" id="wkSheet" hidden><div class="ws-scrim" data-wsx></div><div class="ws-box" role="dialog" aria-modal="true" aria-label="每週報告" tabindex="-1"><button type="button" class="ws-grip" data-wsx aria-label="收起報告"></button><div class="ws-in"></div></div></div>`);s=$("#wkSheet");wsDrag(s);
    s.addEventListener("transitionend",e=>{const a=wrNow();if(a&&e.propertyName==="height"&&e.target.matches(".ws-box"))wkReveal(a.closest(".wr-l"),true)})}   /* 螢幕鍵盤打開、收起，高度滑到定位後：正在打的那一行要看得到 */
  s.getAnimations({subtree:true}).forEach(a=>a.cancel());s.hidden=false;wsInert(true);
  const h=s.querySelector(".ws-in");wkSeen.delete(h);wkPaint(h,wrHTML(wkCur()),wkSig(wkCur()));h.querySelector(".wr-b").scrollTop=0;
  Sfx.play("enter");Back.opened("wksheet",()=>wsClose(false,true));
  const box=s.querySelector(".ws-box");box.style.transform="";box.focus({preventScroll:true});
  if(reduceMotion())return;
  s.querySelector(".ws-scrim").animate([{opacity:0},{opacity:1}],{duration:MO.base,easing:MO.out});
  box.animate([{transform:"translateY(100%)"},{transform:"none"}],{duration:MO.layout,easing:MO.soft});
}
/* now＝馬上收（變寬、換頁）；fromBack＝系統返回已經退了瀏覽紀錄 */
function wsClose(now,fromBack){
  if(!wsOn)return;if(wrD.size)wrGo();   /* 空白行打到一半：存好（系統返回鍵不會先讓那一行失去游標） */
  wsOn=false;wkSel=null;   /* 底部那一條寫的永遠是這一輪的報告 */
  const s=$("#wkSheet"),box=s.querySelector(".ws-box"),done=()=>{if(wsOn)return;s.hidden=true;s.getAnimations({subtree:true}).forEach(a=>a.cancel());box.style.transform=""};
  if(!fromBack)Back.closed("wksheet");wsInert(false);
  if(now||reduceMotion()){done();return}
  Sfx.play("back");wkBarSync();const b=$("#wkBar");if(b&&!b.hidden)b.focus({preventScroll:true});
  s.querySelector(".ws-scrim").animate([{opacity:1},{opacity:0}],{duration:MO.base,easing:MO.in,fill:"forwards"});
  box.animate([{transform:box.style.transform||"none"},{transform:"translateY(100%)"}],{duration:MO.base,easing:MO.in,fill:"forwards"}).finished.catch(()=>{}).then(done);
}
/* 按住把手或標題往下拖＝收起（放開時超過 90px 或往下甩）；沒拖夠就彈回去。拖完放開的那一下不當成點擊 */
function wsDrag(s){
  const box=s.querySelector(".ws-box");let d=null,mute=false;
  box.addEventListener("click",e=>{if(mute){e.stopPropagation();e.preventDefault()}},true);
  box.addEventListener("pointerdown",e=>{if(e.button>0||!e.target.closest(".ws-grip,.wr-h,.wr-d"))return;d={id:e.pointerId,y:e.clientY,t:e.timeStamp,dy:0,on:false}});
  addEventListener("pointermove",e=>{if(!d||e.pointerId!==d.id)return;const y=e.clientY-d.y;if(!d.on){if(y<6)return;d.on=true;box.getAnimations().forEach(a=>a.cancel())}
    d.dy=Math.max(0,y);box.style.transform=`translateY(${d.dy}px)`});
  const up=e=>{if(!d||e.pointerId!==d.id)return;const q=d;d=null;if(!q.on)return;
    const v=q.dy/Math.max(1,e.timeStamp-q.t);mute=true;setTimeout(()=>mute=false,0);
    if(e.type==="pointerup"&&(q.dy>90||q.dy>24&&v>.55))wsClose();
    else{const f=box.style.transform;box.style.transform="";box.animate([{transform:f},{transform:"none"}],{duration:MO.slow,easing:MO.soft})}};
  addEventListener("pointerup",up);addEventListener("pointercancel",up);
}
/* 底部那一條往上滑＝打開 */
function wkBarDrag(b){
  let y=null;
  b.addEventListener("pointerdown",e=>{y=e.button>0?null:e.clientY});
  addEventListener("pointermove",e=>{if(y!==null&&y-e.clientY>14){y=null;wsOpen()}});
  addEventListener("pointerup",()=>{y=null});addEventListener("pointercancel",()=>{y=null});
}
