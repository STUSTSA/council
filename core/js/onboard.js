/* 核心｜第一次打開的引導（主頁 home.html；DESIGN.md「總覽首頁」的「第一次打開的引導」；DievE 2026-12-13）
   流程：介紹（四張畫面，可跳過）→ 登入還是註冊 → 選部門或專案、送出申請 → 等待審核 → 核准後直接進去編輯。
   - 登入、註冊都是 Google 登入（規則只接受 Google）。差別：「登入」＝已經有權限的人，登入完就回主頁（沒權限、有待審的申請時照樣接到下一步）；
     「註冊」＝登入後一定接著選要加入的部門或專案。
   - 申請沿用帳號頁同一套資料與規則（fb-account.js 的 requestCreate／projectRequestCreate），沒有新的集合、規則沒改：
     部門＝roleRequests/{UID}_{部門}（位階：部員、次長、部長），由那個部門的部長（部長申請由總管理員）審核；
     專案＝projectRequests/{UID}，由活動部部長或總管理員審核。專案權限本來就是整個活動部的專案一起給（規則 projectGrants），
     所以選的專案寫在申請的備註（「想參與的專案：名稱」），核准後的按鈕直接進那個專案頁。
   - 等待頁不輪詢：自己的角色（onRoles）、專案授權（onProjectGrant）、這一份申請（requestWatch／projectWatch）都是即時監聽，
     核准的那一刻畫面自動換成「可以開始編輯了」；被拒絕、撤回也跟著變。關掉等待頁之後，只要這台裝置還記著「等待中」，
     主頁每次打開都在背景監聽，核准時自動跳出來（同一個分頁只主動打開一次等待頁）。
   - 什麼時候自動出現：這台裝置沒看過引導（localStorage「workboard:onboard」）、也沒登入過看板（fb-account.js 補建帳號時記的「board-ensured:UID」），
     而且是從網站外面打開（站內換頁回主頁不出現）。看過、跳過、登入過的不再出現。自動化瀏覽器（navigator.webdriver）不自動出現，舊測試不受影響。
     重看：主頁網址加 #intro（設定 → 使用說明最上面「重看歡迎介紹」就是連到這裡）。
   - 這台裝置記的東西（localStorage「workboard:onboard」，不是機密）：{st:"seen"}；等待中＝{st:"wait",uid,k:"dept",d:部門,role,rq:申請 ID}
     或 {st:"wait",uid,k:"proj",pid:專案 ID,pn:專案名稱}。轉去 Google 登入頁（彈出視窗被擋）時，sessionStorage「ob-flow」記著是登入還是註冊，回來接著做。
   - 畫面元件：區塊標題 .sec-h、大膠囊按鈕（同對話視窗）、分段切換 LiquidSeg；介紹畫面借用使用說明（guide.js）的縮小畫面樣式（.gd-bar、.gd-cp）。
     動畫一律 Web Animations，只動 transform／opacity，減少動態時直接換。所有來自資料的字一律經過 esc。
   只依賴主頁已載入的 config、util、anim、icons、store、pagefx、splash、sfx；不依賴看板的 state、account.js。 */
const Onboard=(()=>{
  const KEY="workboard:onboard",FLOW="ob-flow",SHOWN="ob-wait-shown";
  const FB=!!(CFG.firebase&&CFG.firebase.projectId);
  const rd=()=>{try{const o=JSON.parse(localStorage.getItem(KEY)||"null");return o&&typeof o==="object"?o:{}}catch(_){return {}}};
  const wr=o=>{try{localStorage.setItem(KEY,JSON.stringify(o))}catch(_){}};
  const ss=(k,v)=>{try{if(v==null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v)}catch(_){}};
  const sg=k=>{try{return sessionStorage.getItem(k)||""}catch(_){return ""}};
  /* 這台裝置登入過看板（fb-account.js 的 ensureUser 第一次補建帳號後記下 board-ensured:UID） */
  const everIn=()=>{try{for(let i=0;i<localStorage.length;i++)if(/^board-ensured:/.test(localStorage.key(i)||""))return true}catch(_){}return false};
  /* LINE、臉書、IG 這類內建瀏覽器：Google 不讓登入（同 account.js 的 inAppBrowser；安卓 App 自己會轉去 Chrome，不算） */
  const inApp=()=>!window.CouncilApp&&/\bLine\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|; wv\)|\bGSA\//i.test(navigator.userAgent);
  const autoOk=()=>FB&&!rd().st&&!everIn()&&!document.documentElement.classList.contains("pfx-arrive");
  const DEPTS=()=>(window.BOARD_DEPTS||[]);
  const deptOf=id=>DEPTS().find(d=>d.id===id)||null;
  const dName=id=>(deptOf(id)||{}).name||id;
  const boss=id=>dName(id)+((deptOf(id)||{}).adminTitle||"部長");
  const RANK=id=>[["member","部員"],["deputy","次長"],["minister",(deptOf(id)||{}).adminTitle||"部長"]];
  const rankT=(r,id)=>(RANK(id).find(x=>x[0]===r)||["",""])[1];
  const NOTE="想參與的專案：";
  const SIGN_ERR={"auth/unauthorized-domain":"這個網址還沒開放登入","auth/network-request-failed":"沒有連上網路，稍後再試","auth/operation-not-allowed":"還沒開放 Google 登入","auth/user-disabled":"這個帳號已停用"};
  const REQ_ERR={"permission-denied":"沒有權限","unavailable":"沒有連上網路，稍後再試"};

  /* ---------- 帳號（fb-account.js，第一次用到才載入；跟看板共用同一個 Firebase app） ---------- */
  let A=null,Ap=null;
  const load=()=>Ap||(Ap=storeModLoad("fb-account.js","board-account-ready","BoardAccount").then(m=>(A=m.init(CFG.firebase))));
  /* U.user：undefined＝還不知道，null＝沒登入；roles／proj 是即時監聽的結果（known＝第一次的結果到了） */
  const U={user:undefined,roles:null,proj:false,rk:false,pk:false,offs:[],started:false};
  const subs=new Set();const ping=()=>subs.forEach(f=>{try{f()}catch(_){}});
  const canEdit=()=>!!(U.roles&&(U.roles.super||Object.keys(U.roles.depts||{}).length))||U.proj===true;
  function watchUser(){
    if(U.started)return load();U.started=true;
    return load().then(A=>{A.onUser(u=>{
      const was=U.user&&U.user.uid,now=u&&u.uid;U.user=u;
      if(was!==now){U.offs.forEach(f=>f());U.offs=[];U.roles=null;U.proj=false;U.rk=U.pk=false;
        if(u)A.ensured().then(()=>{if(!U.user||U.user.uid!==now)return;
          U.offs.push(A.onRoles(r=>{U.roles=r;U.rk=true;ping()}),A.onProjectGrant(g=>{U.proj=g;U.pk=true;ping()}))}).catch(()=>{})}
      ping();
    })}).catch(()=>{U.started=false;throw new Error("load")});
  }
  /* 等第一次的角色與專案授權都讀到（最多 8 秒；讀不到就當成沒有） */
  const known=()=>new Promise(ok=>{if(U.rk&&U.pk)return ok();const f=()=>{if(U.rk&&U.pk){subs.delete(f);ok()}};subs.add(f);setTimeout(()=>{subs.delete(f);ok()},8000)});
  const isOk=w=>w&&(w.k==="proj"?U.proj===true||!!(U.roles&&U.roles.super):!!(U.roles&&(U.roles.super||(U.roles.depts||{})[w.d])));
  const goHref=w=>w.k==="proj"?(w.pid?`index.html?d=events&proj=${encodeURIComponent(w.pid)}`:"index.html?d=events&tab=progress"):`index.html?d=${encodeURIComponent(w.d)}`;

  /* ---------- 疊層 ---------- */
  let el=null,inn=null,step="",slide=0,seg=null,offStep=[],pick={k:"dept",d:"",r:"member",pid:"",pn:""},PJ={st:"",list:[]},err="",intent="",busyNow=false,popOwn=false;
  const cleanStep=()=>{offStep.forEach(f=>{try{f()}catch(_){}});offStep=[];if(seg){seg.destroy();seg=null}};
  function mount(){
    if(el)return;
    el=document.createElement("div");el.className="ob";el.id="obLayer";el.hidden=true;   /* 先藏著：open() 才分得出「第一次打開」（主頁 inert、返回鍵、淡入） */
    el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-label","歡迎使用 WORKING");
    el.innerHTML=`<div class="ob-frame"><div class="ob-top">${suLogoH("ob-su")}<span class="ob-sp"></span><button type="button" class="ob-skip" data-ob="skip">略過</button></div><div class="ob-in" id="obIn"></div></div>`;
    document.body.append(el);inn=el.querySelector("#obIn");
    el.addEventListener("click",onClick);
    el.addEventListener("keydown",onKey);
    swipeBind();
  }
  const isOpen=()=>!!(el&&el.isConnected&&!el.hidden);
  function open(s){
    mount();const first=!isOpen();
    if(first){el.hidden=false;const hm=document.getElementById("hm");if(hm)hm.inert=true;
      try{if(!(history.state&&history.state.ob))history.pushState({ob:1},"")}catch(_){}
      Sfx.play("open");
      if(!reduceMotion())el.animate([{opacity:0},{opacity:1}],{duration:MO.base,easing:MO.out})}
    go(s,first);
  }
  /* 關掉：later＝先逛逛（等待中的照樣記著，下次打開主頁再告訴你；其他記成看過） */
  function close(fromPop){
    if(!isOpen())return;cleanStep();
    const o=rd();if(o.st!=="wait")wr({st:"seen"});
    ss(FLOW,null);
    const hm=document.getElementById("hm");if(hm)hm.inert=!!document.querySelector(".hm-ly:not([hidden])");   /* 從日曆上面打開的：收掉後還在日曆，主頁仍然不能點 */
    if(!fromPop&&history.state&&history.state.ob){popOwn=true;history.back()}
    const done=()=>{el.hidden=true;inn.textContent="";step=""};
    if(reduceMotion()){done();return}
    el.animate([{opacity:1},{opacity:0}],{duration:MO.fast,easing:MO.in,fill:"forwards"}).finished.catch(()=>{}).then(()=>{done();el.getAnimations().forEach(a=>a.cancel())});
    el.querySelector(".ob-frame").animate([{transform:"none"},{transform:"translateY(16px)"}],{duration:MO.fast,easing:MO.in});
  }
  addEventListener("popstate",()=>{if(popOwn){popOwn=false;return}if(isOpen())close(true)});
  /* 按「進入」換頁後再按返回回到快取的這一頁（bfcache）：核准畫面已經用過了，直接收掉 */
  addEventListener("pageshow",e=>{if(e.persisted&&isOpen()&&step==="ok"){cleanStep();el.hidden=true;step="";const hm=document.getElementById("hm");if(hm)hm.inert=false}});

  /* 換一步：舊內容往左淡出（fast、in），新內容每一塊由下往上錯開浮上來（slow、out） */
  function go(s,first){
    const prev=step;cleanStep();step=s;
    el.querySelector(".ob-skip").hidden=s!=="intro";
    el.dataset.step=s;
    const paint=()=>{inn.innerHTML=html(s);err="";after(s);if(!reduceMotion())inn.querySelectorAll(":scope>*").forEach((c,i)=>c.animate([{transform:"translateY(18px)",opacity:0},{transform:"none",opacity:1}],{duration:MO.slow,delay:i*40,easing:MO.out,fill:"backwards"}));
      const f=inn.querySelector("[data-ob-focus]")||inn.querySelector(".ob-acts .primary:not([disabled])")||inn.querySelector("button:not([disabled])");if(f)f.focus({preventScroll:true})};
    if(first||!prev||reduceMotion()||!inn.firstElementChild){paint();return}
    const g=inn.cloneNode(true);g.removeAttribute("id");g.classList.add("ob-ghost");g.inert=true;g.setAttribute("aria-hidden","true");
    inn.parentNode.insertBefore(g,inn);
    g.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateX(-28px)"}],{duration:MO.fast,easing:MO.in,fill:"forwards"}).finished.catch(()=>{}).then(()=>g.remove());
    paint();
  }
  const btn=(k,t,cls="")=>`<button type="button" class="ob-btn${cls?" "+cls:""}" data-ob="${k}">${esc(t)}</button>`;
  const acts=(...b)=>`<div class="ob-acts">${b.join("")}</div>`;
  const errHTML=()=>`<p class="ob-err" role="alert"${err?"":" hidden"}>${esc(err)}</p>`;
  const H2=(en,t)=>`<h2 class="sec-h ob-h" data-en="${en}">${esc(t)}</h2>`;
  const embSVG=cls=>{const [x,y,w,h,[[,dy],[,db]]]=SU_LOGO.emb;return `<svg class="${cls}" viewBox="${x} ${y} ${w} ${h}" aria-hidden="true"><path class="su-y" d="${dy}"/><path class="su-b" d="${db}"/></svg>`};

  /* ---------- 介紹：四張畫面 ---------- */
  const SLIDES=[
    {en:"WELCOME",t:"學生會的工作看板",p:"南臺科大學生會各部門在這裡回報手上的工作、排時間、準備開會。",vis:()=>`<div class="ob-fan">${[["rights","STUDENT RIGHTS"],["events","EVENTS"],["secretariat","SECRETARIAT"]].map(([id,en],i)=>`<span class="ob-fc" style="--i:${i}"><small>${en}</small><b>${esc(dName(id))}</b><i></i><i></i></span>`).join("")}</div>`},
    {en:"REPORT",t:"每件事一張卡片",p:"有進度就更新，期限前更新過亮綠燈，卡住太久會變紅，大家一眼就知道。",vis:()=>`<div class="ob-phone"><div class="gd-bar"><b>即時回報</b></div><div class="gd-cps">${[["社團博覽會場地","ok"],["校車時刻調整","stall"],["期中問卷","ok"]].map(([t,st],i)=>`<span class="gd-cp ob-cp" data-st="${st}" style="--i:${i}"><i class="gd-dot"></i><b>${t}</b></span>`).join("")}</div></div>`},
    {en:"SCHEDULE",t:"排時間、約人",p:"主頁右上角的日曆放大家的時間，選好要約的人，點一格都有空的時間就送出邀約。",vis:()=>{const B=[[0,0,2],[1,1,1],[3,0,1],[4,2,2],[0,3,1],[2,3,1],[3,2,1],[1,3,1],[4,0,1]];
      return `<div class="ob-cal">${["一","二","三","四","五"].map((d,i)=>`<b style="grid-column:${i+1}">${d}</b>`).join("")}${B.map(([c,r,h],i)=>`<i class="ob-bz" style="grid-column:${c+1};grid-row:${r+2}/span ${h};--i:${i}"></i>`).join("")}<span class="ob-free" style="grid-column:3;grid-row:2/span 2">大家都有空</span></div>`}},
    {en:"MEETING",t:"開會資料自動整理",p:"每週報告自動排好，秘書處一鍵生成行政會議資料，不用再一個一個收。",vis:()=>`<div class="ob-paper"><b>行政會議資料</b>${["會長室","秘書處","權益部","活動部"].map((n,i)=>`<span class="ob-pl" style="--i:${i}"><i class="ob-ck">${ico("check","solo")}</i><em>${n}</em><s></s></span>`).join("")}</div>`}];
  const introHTML=()=>{const S=SLIDES[slide],last=slide===SLIDES.length-1;
    return `<div class="ob-vis" aria-hidden="true">${S.vis()}</div>
      <div class="ob-txt">${H2(S.en,S.t)}<p class="ob-p">${esc(S.p)}</p></div>
      <div class="ob-dots" role="tablist" aria-label="介紹">${SLIDES.map((x,i)=>`<button type="button" role="tab" class="ob-dot${i===slide?" on":""}" data-ob="dot" data-i="${i}" aria-selected="${i===slide}" aria-label="第 ${i+1} 張"></button>`).join("")}</div>
      ${acts(btn("next",last?"開始":"下一步","primary"))}`};
  /* 畫面裡的小動作（每張進來時播一次） */
  function visPlay(){
    if(reduceMotion())return;const v=inn.querySelector(".ob-vis");if(!v)return;
    v.querySelectorAll(".ob-fc").forEach((c,i)=>c.animate([{transform:`translateY(70px) rotate(${(i-1)*14}deg)`,opacity:0},{opacity:1,offset:.4},{transform:"none",opacity:1}],{duration:MO.layout+120,delay:90+i*110,easing:MO.spring,fill:"backwards"}));
    v.querySelectorAll(".ob-cp").forEach((c,i)=>c.animate([{transform:"translateY(14px)",opacity:0},{transform:"none",opacity:1}],{duration:MO.slow,delay:120+i*90,easing:MO.out,fill:"backwards"}));
    const st=v.querySelector('.ob-cp[data-st="stall"]');if(st){const t=setTimeout(()=>{if(!st.isConnected)return;st.dataset.st="ok";const d=st.querySelector(".gd-dot");d&&d.animate([{transform:"scale(1)"},{transform:"scale(2.2)"},{transform:"scale(1)"}],{duration:MO.slow,easing:MO.spring})},1400);offStep.push(()=>clearTimeout(t))}
    v.querySelectorAll(".ob-bz").forEach((c,i)=>c.animate([{transform:"scaleY(.2)",opacity:0},{transform:"none",opacity:1}],{duration:MO.base,delay:100+i*60,easing:MO.out,fill:"backwards"}));
    const fr=v.querySelector(".ob-free");if(fr)fr.animate([{transform:"scale(.6)",opacity:0},{transform:"none",opacity:1}],{duration:MO.slow,delay:900,easing:MO.spring,fill:"backwards"});
    v.querySelectorAll(".ob-pl").forEach((c,i)=>{c.animate([{transform:"translateX(-12px)",opacity:0},{transform:"none",opacity:1}],{duration:MO.base,delay:160+i*180,easing:MO.out,fill:"backwards"});
      const k=c.querySelector(".ob-ck");k&&k.animate([{transform:"scale(0)"},{transform:"none"}],{duration:MO.slow,delay:420+i*180,easing:MO.spring,fill:"backwards"})});
  }
  function slideTo(i,how){
    i=Math.max(0,Math.min(SLIDES.length-1,i));if(i===slide||step!=="intro")return;
    const dir=i>slide?1:-1;slide=i;if(how)Sfx.play("move");
    const vis=inn.querySelector(".ob-vis"),txt=inn.querySelector(".ob-txt");
    const swap=()=>{const t=document.createElement("div");t.innerHTML=introHTML();
      vis.replaceWith(t.querySelector(".ob-vis"));inn.querySelector(".ob-txt").replaceWith(t.querySelector(".ob-txt"));
      inn.querySelector(".ob-dots").replaceWith(t.querySelector(".ob-dots"));inn.querySelector(".ob-acts").replaceWith(t.querySelector(".ob-acts"));
      if(how==="key"){const d=inn.querySelector(".ob-dot.on");d&&d.focus({preventScroll:true})}
      else if(!el.contains(document.activeElement)){const n=inn.querySelector('[data-ob="next"]');n&&n.focus({preventScroll:true})}   /* 按的那一顆被換掉了：焦點留在疊層裡 */
      if(reduceMotion())return;
      [inn.querySelector(".ob-vis"),inn.querySelector(".ob-txt")].forEach((n,j)=>n.animate([{transform:`translateX(${dir*44}px)`,opacity:0},{transform:"none",opacity:1}],{duration:MO.slow,delay:j*40,easing:MO.out,fill:"backwards"}));
      visPlay()};
    if(reduceMotion()){swap();return}
    Promise.all([vis,txt].map(n=>n.animate([{transform:"none",opacity:1},{transform:`translateX(${-dir*44}px)`,opacity:0}],{duration:MO.fast,easing:MO.in,fill:"forwards"}).finished.catch(()=>{}))).then(swap);
  }
  /* 手指左右滑換張（只在介紹）；直向的捲動不攔 */
  function swipeBind(){
    let x0=null,y0=0,id=null;
    el.addEventListener("pointerdown",e=>{if(step!=="intro"||e.button||e.target.closest("button"))return;x0=e.clientX;y0=e.clientY;id=e.pointerId});
    el.addEventListener("pointerup",e=>{if(x0==null||e.pointerId!==id)return;const dx=e.clientX-x0,dy=e.clientY-y0;x0=null;
      if(Math.abs(dx)>44&&Math.abs(dx)>Math.abs(dy)*1.3)slideTo(slide+(dx<0?1:-1),"swipe")});
    el.addEventListener("pointercancel",()=>{x0=null});
  }

  /* ---------- 登入還是註冊 ---------- */
  const authHTML=()=>inApp()
    ?`${H2("SIGN IN","用瀏覽器開啟")}<p class="ob-p">這個 App 裡的瀏覽器不能用 Google 登入。複製網址，貼到 Chrome 或 Safari 打開。</p>${errHTML()}${acts(btn("later","先逛逛"),btn("copy","複製網址","primary"))}`
    :`${H2("SIGN IN","要登入還是註冊？")}
      <div class="ob-two"><button type="button" class="ob-card" data-ob="login" data-ob-focus><b>登入</b><small>已經可以編輯部門或專案</small></button>
      <button type="button" class="ob-card" data-ob="register"><b>註冊</b><small>第一次用，申請加入部門或專案</small></button></div>
      <p class="ob-note">兩種都用 Google 帳號。註冊完選要加入的部門或專案，審核通過就能編輯。</p>${errHTML()}${acts(btn("later","先逛逛"))}`;
  const signingHTML=()=>`<div class="ob-vis ob-holdv" aria-hidden="true">${embSVG("ob-hold")}</div>${H2("SIGN IN","登入中")}<p class="ob-p">在 Google 的畫面選擇帳號，完成後會自動回到這裡。</p>${errHTML()}${acts(btn("auth","返回"))}`;
  async function signIn(k){
    if(busyNow)return;intent=k;err="";
    if(!A){try{await busyRun(()=>watchUser())}catch(_){err="沒有連上網路，稍後再試";go("auth");return}}
    else watchUser();
    ss(FLOW,k);busyNow=true;let c="";
    go("signing");
    try{c=await A.signIn()}catch(e){c=(e&&e.code)||"error"}finally{busyNow=false}
    if(c==="redirect")return;   /* 轉去 Google 登入頁（網頁）或安卓 App 開 Chrome：回來時 onUser 接著做 */
    if(c){ss(FLOW,null);if(!/popup-closed-by-user|cancelled-popup-request/.test(c))err=SIGN_ERR[c]||`登入失敗（${c}）`;go("auth");return}
    afterSign();
  }
  /* 登入完成：照意圖與帳號現況決定下一步 */
  let deciding=false;
  async function afterSign(){
    if(deciding||!U.user||!intent)return;deciding=true;ss(FLOW,null);const k=intent;intent="";
    try{go(await nextStep(k))}finally{deciding=false}
  }
  /* 有待審的申請＝等那一份；已經有權限的登入＝歡迎回來；其他＝選部門或專案 */
  async function nextStep(k){
    await known();
    let mine=[],pm=null;
    try{[mine,pm]=await Promise.all([A.requestsMine().catch(()=>[]),A.projectMine().catch(()=>null)])}catch(_){}
    const q=mine.find(x=>x.status==="pending"),p=pm&&pm.status==="pending"?pm:null;
    if(k==="login"&&canEdit())return "back";
    const o=rd();
    if(q)return waitFor({k:"dept",d:q.deptId,role:q.role,rank:q.rank,rq:q.id});
    if(p)return waitFor({k:"proj",pid:o.k==="proj"&&o.uid===U.user.uid?o.pid||"":"",pn:o.k==="proj"&&o.pn?o.pn:String(p.note||"").replace(NOTE,"")});
    return "pick";
  }
  /* 已經登入、還沒加入部門的人從日曆按「選部門」（cal.js）：先查好再打開，直接停在該做的那一步 */
  const apply=()=>busyRun(()=>watchUser().then(()=>new Promise(ok=>{const f=()=>{if(U.user===undefined)return;subs.delete(f);ok()};subs.add(f);f()})).then(()=>U.user?nextStep("register"):"auth")).then(open,()=>toast("沒有連上網路，稍後再試"));
  subs.add(()=>{if(step==="signing"&&U.user&&intent)afterSign()});

  /* ---------- 選部門或專案 ---------- */
  const mine=()=>U.roles&&U.roles.depts||{};
  const pickList=()=>{
    if(pick.k==="dept")return DEPTS().map(d=>{const had=!!mine()[d.id];
      return `<button type="button" class="ob-opt${pick.d===d.id?" on":""}" data-ob="d" data-k="${esc(d.id)}" aria-pressed="${pick.d===d.id}"${had?' disabled':""}><span class="ob-lg" data-lg="${esc(d.id)}" aria-hidden="true"></span><span class="ob-ot"><small>${esc(DEPT_EN[d.id]||"")}</small><b>${esc(d.name)}</b></span>${had?`<em>已加入</em>`:""}</button>`}).join("");
    if(PJ.st!=="ok")return `<p class="ob-none">${PJ.st==="err"?"讀不到專案，稍後再試":"讀取中…"}</p>`;
    if(!PJ.list.length)return `<p class="ob-none">目前沒有進行中的專案</p>`;
    return PJ.list.map(i=>`<button type="button" class="ob-opt${pick.pid===i.id?" on":""}" data-ob="p" data-k="${esc(i.id)}" aria-pressed="${pick.pid===i.id}"><span class="ob-lg" aria-hidden="true">${ico(ICO_PICK.includes(i.icon)?i.icon:"flag","solo")}</span><span class="ob-ot"><small class="num">${esc(i.when||"活動部")}</small><b>${esc(i.name)}</b></span></button>`).join("");
  };
  const ranksHTML=()=>pick.k==="dept"&&pick.d?`<div class="ob-ranks" role="radiogroup" aria-label="位階">${RANK(pick.d).map(([k,t])=>`<button type="button" class="ob-rank${pick.r===k?" on":""}" role="radio" aria-checked="${pick.r===k}" data-ob="r" data-k="${k}">${esc(t)}</button>`).join("")}</div>`:"";
  const pickHTML=()=>{const pj=DEPTS().some(d=>d.id==="events");
    return `${H2("JOIN","要加入哪裡？")}
      ${pj?`<div class="ob-seg lseg" role="tablist" aria-label="部門或專案"><span class="lseg-lens" aria-hidden="true"></span><button type="button" role="tab" data-k="dept" aria-selected="${pick.k==="dept"}">部門</button><button type="button" role="tab" data-k="proj" aria-selected="${pick.k==="proj"}">專案</button></div>`:""}
      <div class="ob-list" id="obList">${pickList()}</div><div class="ob-rk" id="obRk">${ranksHTML()}</div>${errHTML()}
      ${acts(btn("later","先逛逛"),`<button type="button" class="ob-btn primary" data-ob="send"${canSend()?"":" disabled"}>送出申請</button>`)}`};
  const canSend=()=>pick.k==="dept"?!!pick.d:!!pick.pid;
  const pjDay=s=>/^\d{4}-\d\d-\d\d/.test(s||"")?`${+s.slice(5,7)}/${+s.slice(8,10)}`:"";
  function pjLoad(){
    if(PJ.st==="loading"||PJ.st==="ok")return;PJ.st="loading";
    const ev=deptOf("events");
    const p=ev&&ev.source==="firestore"?storeDeptIssues("events"):fetch(ev?ev.path:"data-events.json",{cache:"no-cache"}).then(r=>r.ok?r.json():Promise.reject(new Error("http"))).then(j=>j.issues);
    Promise.resolve(p).then(is=>{PJ.list=(Array.isArray(is)?is:[]).filter(i=>i&&!i.doneAt).sort((x,y)=>String(x.start||"9").localeCompare(String(y.start||"9")))
        .map(i=>{const a=pjDay(i.start),b=pjDay(i.end);return {id:String(i.id).replace(/^events__/,""),name:String(i.title||"（未命名）"),icon:i.icon||"",when:a?(b&&b!==a?`${a}～${b}`:a):""}});PJ.st="ok"},
      ()=>{PJ.st="err"}).then(()=>{if(step==="pick"&&pick.k==="proj")listPaint()});
  }
  /* 清單原位換（不重畫整頁，分段切換的鏡片才不會跳） */
  function listPaint(anim){
    const l=inn.querySelector("#obList"),r=inn.querySelector("#obRk"),s=inn.querySelector('[data-ob="send"]');if(!l)return;
    l.innerHTML=pickList();logos();if(r)r.innerHTML=ranksHTML();if(s)s.disabled=!canSend();
    if(anim&&!reduceMotion())l.animate([{transform:`translateX(${anim*30}px)`,opacity:0},{transform:"none",opacity:1}],{duration:MO.base,easing:MO.out});
  }
  function logos(){inn.querySelectorAll(".ob-lg[data-lg]").forEach(h=>{if(h.firstChild||typeof PageFx==="undefined")return;
    const now=PageFx.svgNow&&PageFx.svgNow(deptLogo(h.dataset.lg));if(now){h.append(now);return}
    PageFx.svg(deptLogo(h.dataset.lg)).then(s=>{if(s&&!h.firstChild)h.append(s.cloneNode(true))}).catch(()=>{})})}
  async function send(){
    if(!canSend()||!A||!U.user)return;err="";
    try{
      if(pick.k==="dept"){
        const role=pick.r==="minister"?"admin":"editor";
        if(mine()[pick.d]===role)throw Object.assign(new Error("same"),{code:"same"});
        let id="";
        try{id=await busyRun(()=>A.requestCreate({deptId:pick.d,rank:pick.r,note:""}))}
        catch(e){if(e&&e.code==="pending"){id=`${U.user.uid}_${pick.d}`}else throw e}   /* 這個部門已經有一筆待審的：直接等那一筆 */
        toWait({k:"dept",d:pick.d,role,rank:pick.r,rq:id});
      }else{
        const pn=pick.pn;
        try{await busyRun(()=>A.projectRequestCreate([...(NOTE+pn)].slice(0,200).join("")))}catch(e){if(!(e&&e.code==="pending"))throw e}
        toWait({k:"proj",pid:pick.pid,pn});
      }
      Sfx.play("ok");
    }catch(e){err=e&&e.code==="same"?"已經是這個角色":REQ_ERR[e&&e.code]||`送出失敗（${(e&&e.code)||"error"}）`;Sfx.play("no");
      const p=inn.querySelector(".ob-err");if(p){p.textContent=err;p.hidden=false;if(!reduceMotion())p.animate([{transform:"none"},{transform:"translateX(-6px)"},{transform:"translateX(5px)"},{transform:"none"}],{duration:MO.slow})}}
  }

  /* ---------- 等待審核、核准、沒通過、歡迎回來 ---------- */
  let W=null,Wst="";   /* 正在等的那一份；Wst＝這一份申請的狀態（pending／rejected／cancelled…，即時監聽） */
  function waitFor(w){W={...w,uid:U.user.uid};Wst="pending";wr({st:"wait",...W});ss(SHOWN,"1");return isOk(W)?"ok":"wait"}
  const toWait=w=>go(waitFor(w));
  const whoHTML=w=>w.k==="proj"?`活動部部長`:w.role==="admin"?"總管理員":boss(w.d);
  const whatHTML=w=>w.k==="proj"?`參與<b>${esc(w.pn||"活動部的專案")}</b>`:`加入<b>${esc(dName(w.d))}</b>（${esc(rankT(w.rank||(w.role==="admin"?"minister":"member"),w.d))}）`;
  const waitHTML=()=>`<div class="ob-vis ob-holdv" aria-hidden="true">${embSVG("ob-hold")}<span class="ob-dots3"><i></i><i></i><i></i></span></div>
    ${H2("PENDING","等待審核")}<p class="ob-p">已經送出${whatHTML(W)}的申請，等<b>${esc(whoHTML(W))}</b>審核。</p>
    <p class="ob-note">核准後這個畫面會自動換成可以進去編輯。先關掉也可以，下次打開主頁會告訴你結果。</p>${errHTML()}
    ${acts(btn("withdraw","撤回申請","alt"),btn("later","先逛逛","primary"))}`;
  const okHTML=()=>`<div class="ob-vis ob-okv" aria-hidden="true"><span class="ob-okc">${ico("check","solo")}</span></div>
    ${H2("APPROVED","可以開始編輯了")}<p class="ob-p">${W.k==="proj"?`活動部已經核准，<b>${esc(W.pn||"活動部的專案")}</b>可以編輯了。`:`<b>${esc(dName(W.d))}</b>已經核准你的申請。`}</p>
    ${acts(btn("later","留在主頁"),btn("enter",W.k==="proj"?"進入專案":`進入${dName(W.d)}`,"primary"))}`;
  const noHTML=()=>`${H2("NOT APPROVED",Wst==="cancelled"?"申請已撤回":"申請沒有通過")}<p class="ob-p">${whatHTML(W)}的申請${Wst==="cancelled"?"已經撤回":"沒有通過"}。可以重新選擇，或先看看各部門的看板。</p>
    ${acts(btn("later","先逛逛"),btn("again","重新選擇","primary"))}`;
  const backHTML=()=>{const r=U.roles||{},ds=Object.keys(r.depts||{}).filter(deptOf),nm=(U.user&&U.user.name)||"";
    const ls=[...ds.map(d=>[`index.html?d=${encodeURIComponent(d)}`,dName(d)]),...(U.proj&&!ds.includes("events")?[["index.html?d=events&tab=progress","活動部的專案"]]:[])].slice(0,4);
    return `${H2("WELCOME BACK",nm?`歡迎回來，${nm}`:"歡迎回來")}<p class="ob-p">${r.super?"你是總管理員。":"可以編輯："+ls.map(x=>esc(x[1])).join("、")}</p>
      ${ls.length?`<div class="ob-gos">${ls.map(([u,t])=>`<a class="ob-opt ob-go" href="${esc(u)}"><span class="ob-ot"><b>${esc(t)}</b></span>${ico("next","solo")}</a>`).join("")}</div>`:""}
      ${acts(btn("more","申請加入其他","alt"),btn("later","回主頁","primary"))}`};
  function html(s){return s==="intro"?introHTML():s==="auth"?authHTML():s==="signing"?signingHTML():s==="pick"?pickHTML():s==="wait"?waitHTML():s==="ok"?okHTML():s==="no"?noHTML():s==="back"?backHTML():""}
  /* 畫完之後：分段切換、清單的部門標誌、介紹的小動作、等待頁的即時監聽 */
  function after(s){
    if(s==="intro")visPlay();
    if(s==="pick"){const b=inn.querySelector(".ob-seg");if(b)seg=new LiquidSeg(b,{onPick:k=>{if(k===pick.k)return;const d=k==="proj"?1:-1;pick.k=k;err="";if(k==="proj")pjLoad();listPaint(d)}});logos();if(pick.k==="proj")pjLoad()}
    if(s==="wait")waitWatch();
    if(s==="ok"){wr({st:"seen"});Sfx.play("fete");const c=inn.querySelector(".ob-okc");if(c&&!reduceMotion())c.animate([{transform:"scale(.3)",opacity:0},{transform:"none",opacity:1}],{duration:MO.layout,delay:120,easing:MO.spring,fill:"backwards"})}
  }
  function waitWatch(){
    if(!A||!W)return;
    const check=()=>{if(step!=="wait")return;if(isOk(W)){go("ok");return}if(Wst==="rejected"||Wst==="cancelled"){wr({st:"seen"});go("no")}};
    subs.add(check);offStep.push(()=>subs.delete(check));
    const cb=q=>{if(!q)return;Wst=q.status;if(q.status==="approved"&&W.k==="dept")return;check()};   /* 部門核准看角色（同一批寫進 roles），以角色為準 */
    offStep.push(W.k==="proj"?A.projectWatch(cb):A.requestWatch(W.rq,cb));
    check();
  }
  async function withdraw(){
    if(!W||!A)return;
    cleanStep();   /* 先停掉這一份的監聽：撤回寫入的當下監聽就會收到 cancelled，不要先閃一下「申請已撤回」 */
    try{
      if(W.k==="proj"){const p=await A.projectMine();if(p&&p.status==="pending")await busyRun(()=>A.projectDecide(p.id,"cancelled",p.rev))}
      else{const q=(await A.requestsMine()).find(x=>x.id===W.rq&&x.status==="pending");if(q)await busyRun(()=>A.requestDecide(q.id,"cancelled",q.rev))}
      wr({st:"seen"});W=null;go("pick");
    }catch(e){err=REQ_ERR[e&&e.code]||`撤回失敗（${(e&&e.code)||"error"}）`;const p=inn.querySelector(".ob-err");if(p){p.textContent=err;p.hidden=false}waitWatch()}
  }

  /* ---------- 點擊、按鍵 ---------- */
  function onClick(e){
    const b=e.target.closest("[data-ob]");if(!b||!el.contains(b)||b.disabled)return;
    const k=b.dataset.ob;
    if(k==="skip"){Sfx.play("back");go("auth")}
    else if(k==="next"){if(slide<SLIDES.length-1)slideTo(slide+1,"btn");else{Sfx.play("enter");go("auth")}}
    else if(k==="dot")slideTo(+b.dataset.i,"btn");
    else if(k==="later")close();
    else if(k==="auth"){intent="";ss(FLOW,null);go("auth")}
    else if(k==="login"||k==="register")signIn(k);
    else if(k==="copy"){const u=location.origin+location.pathname;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(()=>{err="已複製網址";go("auth")},()=>{err="複製失敗";go("auth")})}
    else if(k==="d"){pick.d=b.dataset.k;if(!RANK(pick.d).some(x=>x[0]===pick.r))pick.r="member";listPaint()}
    else if(k==="p"){pick.pid=b.dataset.k;pick.pn=(PJ.list.find(i=>i.id===pick.pid)||{}).name||"";listPaint()}
    else if(k==="r"){pick.r=b.dataset.k;const r=inn.querySelector("#obRk");if(r)r.innerHTML=ranksHTML()}
    else if(k==="send")send();
    else if(k==="withdraw")withdraw();
    else if(k==="again"||k==="more"){W=null;go("pick")}
    else if(k==="enter"&&W){const u=goHref(W);wr({st:"seen"});Sfx.play("enter");location.href=u}
  }
  /* 按鍵：疊層裡的（冒泡到疊層）與焦點掉到疊層外面的（例如按鈕剛被換掉，document 捕獲階段）都在這裡處理，而且不往主頁傳（主頁的方向鍵會換部門、Esc 會關它自己的東西） */
  function onKey(e){
    e.stopPropagation();
    if(e.key==="Escape"&&!e.isComposing){e.preventDefault();if(step==="intro")go("auth");else close();return}
    if(step==="intro"&&!(e.target.closest&&e.target.closest(".lseg"))){const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(d){e.preventDefault();slideTo(slide+d,"key")}}
  }
  document.addEventListener("keydown",e=>{if(isOpen()&&!el.contains(e.target))onKey(e)},true);

  /* ---------- 開頁時：自動出現、接著登入、等待中的結果 ---------- */
  function whenSplashGone(fn){
    const sp=()=>document.getElementById("splash");
    if(!sp()){setTimeout(fn,300);return}
    const mo=new MutationObserver(()=>{if(!sp()){mo.disconnect();setTimeout(fn,450)}});mo.observe(document.body,{childList:true});
  }
  function boot(){
    if(!FB)return;
    const hash=location.hash==="#intro";if(hash)try{history.replaceState(history.state,"",location.pathname+location.search)}catch(_){}
    const flow=sg(FLOW);
    /* 轉去 Google 登入頁回來：接著登入之後的步驟 */
    if(flow==="login"||flow==="register"){intent=flow;watchUser().catch(()=>{});whenSplashGone(()=>{open("signing");
      const f=()=>{if(step!=="signing"){subs.delete(f);return}if(U.user){subs.delete(f);afterSign()}else if(U.user===null){subs.delete(f);intent="";ss(FLOW,null);err="沒有完成登入";go("auth")}};subs.add(f);f()});return}
    if(hash||(autoOk()&&!navigator.webdriver)){slide=0;watchUser().catch(()=>{});whenSplashGone(()=>open("intro"));return}
    /* 等待中：背景監聽（同一個帳號才算）；核准了就跳出來，還在等就每個分頁打開一次等待頁 */
    const o=rd();
    if(o.st==="wait"&&o.uid){
      watchUser().then(()=>{
        const f=()=>{if(U.user===undefined)return;
          if(!U.user||U.user.uid!==o.uid){subs.delete(f);return}
          if(!(U.rk&&U.pk)||isOpen())return;
          W={...o};Wst="pending";
          if(isOk(W)){subs.delete(f);whenSplashGone(()=>open("ok"));return}
          if(!sg(SHOWN)){ss(SHOWN,"1");whenSplashGone(()=>{if(!isOpen())open("wait")})}
          else{   /* 這個分頁已經看過等待頁：不再擋畫面，只在背景等核准 */
            subs.delete(f);const g=()=>{if(isOk(W)&&!isOpen()){subs.delete(g);open("ok")}};subs.add(g);
            const off=A.requestWatch&&W.k!=="proj"?A.requestWatch(W.rq,q=>{if(q&&(q.status==="rejected"||q.status==="cancelled")){Wst=q.status;wr({st:"seen"});subs.delete(g);off&&off()}}):null}
        };subs.add(f);f()}).catch(()=>{});
    }
  }
  boot();
  return {open:s=>{slide=0;watchUser().catch(()=>{});open(s||"intro")},close:()=>close(),autoOk,isOpen,step:()=>step,inApp,apply};
})();
