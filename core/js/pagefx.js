/* 核心｜換頁動畫（2026-11-05 使用者指定；2026-11-06 第四版改成 Windows 10 Mobile 的做法，見 run 上面的說明）：
   每一種整頁切換都用這一套：總覽 ↔ 各部門看板（跨頁）、看板 ↔ 每週概述、打開／關閉設定、編輯紀錄、工作報告、設定子頁。
   - 前進：舊頁很快淡掉；新頁的區塊由下往上滑入、浮現（由上往下錯開）。返回：目前這頁往下滑、淡掉；上一頁的區塊在原位淡入。沒有模糊、沒有 3D。
   - 圖層前後照舊：疊層（設定、編輯紀錄、工作報告、設定子頁；z-index 比較高的）打開時底下那頁不動，疊層很快變成不透明、裡面的區塊依序滑上來；
     關閉（返回）時疊層往下滑、淡掉，底下那頁的區塊淡入歸位（2026-11-05 使用者：打開設定不要閃現主頁）。同一層級之間（每週概述、跨頁）才是前後兩頁一起動：
     新頁等舊頁播到七成才出發。上一次換頁還沒播完的其他層，新的換頁一開始就停掉並藏起來。
   - 減少動態（prefers-reduced-motion）時直接換，不播動畫。
   - 跨頁（總覽 ↔ 看板）：離開時整頁淡掉再換頁；到達時等整頁載入完、畫面穩定再讓區塊滑上來。
   這個檔不依賴看板的其他程式（home.html 也載入它）。 */
const PageFx=(()=>{
  const RM=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* 2026-11-06 第四版：Windows 10 Mobile 的換頁（使用者：旋轉門是 WP7/8 的做法，比較喜歡 WP10 的新動畫）。只動位移與透明度：
     前進：舊頁整頁很快淡掉（0.22 秒）；新頁的區塊（pieces）由下往上滑入（最多 120px）並浮現，依上下位置錯開 0.2 秒，越來越慢（0.68 秒）。
     返回：目前這頁整頁往下滑 80px 並淡掉（0.3 秒，越來越快）；上一頁的區塊在原位淡入、從上方 24px 略微往下歸位（0.56 秒，錯開 0.11 秒）。
     元素本身（整頁或疊層）：前進離開＝整頁淡掉；返回離開＝整頁往下滑並淡掉；進來＝一開始淡入（fadeIn＝0：本來就看得到，不動） */
  /* 2026-11-06 使用者：整頁動畫慢一點，效果比較明顯——時間全部拉長約 1.5 倍（位移距離、曲線不變） */
  const OUT=220,BOUT=300,IN=680,BIN=560,SPREAD_IN=200,SPREAD_BIN=110,OVER=.7,BACK_OVER=.55,FADE_IN=.12,COVER_IN=.06;
  const EASE_OUT="cubic-bezier(.4,0,1,1)",EASE_IN="cubic-bezier(.1,.9,.2,1)",MAXP=14;
  /* 跨頁到達（主頁 ↔ 看板、專案頁；run 的 all）的時間倍率：2026-11-24 DievE 選「縮短、保留同樣的動畫」——進部門要先播主頁那一半、再載入、再進場，
     三段加起來太久，所以到達這一段的時間與錯開都乘 XP（位移、曲線、順序不變）。頁面內的換頁（設定、通知、每週概述等）不乘 */
  const XP=.56;
  let tok=0;const owner=new WeakMap();const live=new Set();   /* live：目前還在換頁動畫裡的元素；owner：每個元素目前歸哪一次換頁管：被新的換頁接手，舊的那段就停下 */
  const keep=new WeakMap(),anims=new WeakMap();
  function save(el){if(!keep.has(el))keep.set(el,{o:el.style.opacity,p:el.style.pointerEvents})}
  function reset(el){(anims.get(el)||[]).forEach(a=>a.cancel());anims.delete(el);const k=keep.get(el);if(!k)return;keep.delete(el);el.style.opacity=k.o;el.style.pointerEvents=k.p}
  /* 先藏起來（新頁還沒輪到它浮上來時）：只動透明度 */
  function hold(el){save(el);el.style.opacity="0"}
  /* 找出要翻的區塊：從元素往下找，比畫面高四成多的容器繼續往裡面拆，其他的（卡片、膠囊、標題列、工具列…）當成一塊；只算畫面上看得到的，最多 MAXP 塊。
     只挑版面上的區塊（DESIGN-next 第五節）：圖示、標誌（svg、.ico）與按鈕不往裡面拆，不會挑到圖形的零件。
     標題列（data-fx-keep）是換畫面時沿用的節點：一直留在畫面上，不參加進場動畫；只有跨頁到達（all）時整頁一起浮上來。
     本來就看不見的（opacity 0，例如還沒出現的提示膠囊 #toast）不挑：淡入的終點是元件自己的透明度（DESIGN-next 第五節），0 就沒有東西可浮上來
     （ui-09 O：以前一律淡到 1，空的提示膠囊在部門頁底部正中閃出一顆深色小膠囊，動畫被別的換頁接手時還會一直留著） */
  function pieces(el,all){
    const H=innerHeight,W=innerWidth,out=[];
    const walk=(n,depth)=>{for(const c of n.children){
      if(out.length>=MAXP)return;
      if(c.matches("script,style,template,link,[hidden],[data-fx-own]")||(!all&&c.matches("[data-fx-keep]")))continue;   /* data-fx-own：自己播進場的（主頁下排回來時，home.js 的 dockMove） */
      const cs=getComputedStyle(c),op=+cs.opacity;if(cs.display==="none"||cs.visibility==="hidden"||!(op>0))continue;
      if(cs.display==="contents"){walk(c,depth);continue}
      const r=c.getBoundingClientRect();if(!(r.bottom>0&&r.top<H&&r.right>0&&r.left<W&&r.width>1&&r.height>1))continue;
      if(r.height>H*.42&&c.children.length&&depth<7&&!(c instanceof SVGElement)&&!c.matches("button,a,.ico"))walk(c,depth+1);else out.push({el:c,r,op,base:cs.transform&&cs.transform!=="none"?cs.transform:""});
    }};
    walk(el,0);return out;
  }
  /* 一段動畫：dir＝"out"（離開）或 "in"（進來）；back＝返回；fadeIn＝新頁在前幾成變成不透明；lag＝整段晚多久開始（期間區塊停在起始狀態） */
  function run(el,dir,my,fadeIn=FADE_IN,back=false,lag=0,all=false,rnd=false,tap=false){
    if(!el)return Promise.resolve();
    save(el);if(!tap)el.style.pointerEvents="none";   /* tap＝蓋上來的疊層：浮上來的過程就要接得住點擊，不然點擊穿過去點到底下的卡片 */(anims.get(el)||[]).forEach(a=>a.cancel());
    const o=dir==="out",H=innerHeight||1,list=[];
    if(o){
      /* 離開：整個元素一起動（前進＝淡掉；返回＝往下滑並淡掉），不用拆塊 */
      const base=getComputedStyle(el).transform,B=base&&base!=="none"?" "+base:"";
      list.push(el.animate(back?[{transform:"translateY(0)"+B,opacity:1},{transform:"translateY(80px)"+B,opacity:0}]:[{opacity:1},{opacity:0}],
        {duration:(back?BOUT:OUT)+lag,easing:EASE_OUT,fill:"both",delay:0}));
    }else{
      const k=all?XP:1,ps=pieces(el,all),dur=(back?BIN:IN)*k,spread=(back?SPREAD_BIN:SPREAD_IN)*k,dy=back?-24:Math.min(120,Math.round(H*.14)),total=dur+spread+lag;
      ps.forEach(({el:p,r,op,base})=>{
        const B=base?" "+base:"";   /* 區塊原本的變形（例如工具列置中的 translateX）接在後面保留 */
        /* rnd＝不規則浮現（手機從主頁翻進部門之後，DESIGN-next 第五節）：每一塊各自的延遲（0–320ms）、方向、距離與大小，不照順序 */
        if(rnd){const dl=lag+Math.random()*320*k,tx=(Math.random()*2-1)*40,ty=14+Math.random()*56,sc=.86+Math.random()*.1;
          list.push(p.animate([{opacity:0},{opacity:op}],{duration:220*k,delay:dl,easing:"ease-out",fill:"both"}));
          list.push(p.animate([{transform:`translate(${tx.toFixed(0)}px,${ty.toFixed(0)}px) scale(${sc.toFixed(3)})${B}`},{transform:`translate(0,0)${B}`}],{duration:(560+Math.random()*160)*k,delay:dl,easing:"cubic-bezier(.3,1.45,.45,1)",fill:"both"}));return}
        const delay=lag+Math.round(Math.max(0,Math.min(1,r.top/H))*spread);
        list.push(p.animate([{transform:`translateY(${dy}px)${B}`,opacity:0},{opacity:op,offset:.4},{transform:`translateY(0)${B}`,opacity:op}],{duration:dur,delay,easing:EASE_IN,fill:"both"}));
      });
      /* 區塊的進場播完就拿掉（終點就是元件本來的樣子，拿掉看不出來）：不等整頁還原（reset 要看這次換頁還是不是它的主人，被別的換頁接手時不會做） */
      list.forEach(a=>a.finished.then(()=>a.cancel(),()=>{}));
      if(fadeIn>0)list.push(el.animate([{opacity:0},{opacity:1,offset:Math.max(.02,fadeIn*dur/total)},{opacity:1}],{duration:total,easing:"linear",fill:"both"}));
    }
    anims.set(el,list);
    return Promise.all(list.map(a=>a.finished.catch(()=>{}))).then(()=>{});
  }
  /* 疊層的高低（z-index；一般頁面＝0）：用來判斷是「疊層蓋上來」還是「疊層退開」 */
  const zOf=el=>{const z=parseInt(getComputedStyle(el).zIndex,10);return isNaN(z)?0:z};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  /* 擋板：全螢幕、透明，蓋在疊層（z-index 38、39）之上、工具列（45）之下，工具列照常可按。
     head＝從標題列下緣開始擋：退開之後底下還是一層疊層（設定子頁→設定）時，左上的返回馬上可以再按；退回看板時照舊整片擋（連點兩下才不會跑回主頁） */
  const shield=head=>{const d=document.createElement("div"),h=head&&document.querySelector(".dhead");d.setAttribute("aria-hidden","true");
    d.style.cssText=`position:fixed;inset:${h&&h.getClientRects().length?Math.max(0,Math.round(h.getBoundingClientRect().bottom)):0}px 0 0;z-index:44;background:transparent;touch-action:none`;document.body.append(d);return d};
  /* 換頁：from 往後退；退到 OVER 時呼叫 mid()（把新頁顯示出來、換捲動位置等），to 從後面浮上來；全部播完呼叫 done()（藏起舊頁等），再把兩頁的樣式還原。
     from 和 to 是同一個元素（例如每週概述：整個看板退後、換到每週概述、再浮上來）就等它退完才換、再浮上來 */
  async function swap(from,to,{mid,done}={}){
    const my=++tok;let m=false;const M=()=>{if(!m){m=true;mid&&mid()}};
    if(RM()||!from||!to){M();done&&done();return}
    /* 上一次換頁還沒播完、這次又不用的層（例如快速開關設定）：直接藏起來，畫面上只留這次的前後兩層 */
    const stale=[...live].filter(el=>el!==from&&el!==to);stale.forEach(el=>{owner.set(el,my);reset(el);hold(el)});   /* 先停掉它還在跑的翻頁動畫，再藏起來 */
    owner.set(from,my);owner.set(to,my);live.add(from);live.add(to);
    const zf=from===to?0:zOf(from),zt=from===to?0:zOf(to);
    if(from===to){await run(from,"out",my);M();reset(from);save(from);from.style.opacity="0";await run(to,"in",my)}
    else if(zt>zf){
      /* 疊層蓋上來（打開設定、編輯紀錄、工作報告、設定子頁）：底下那頁不動，疊層從後面浮上來、一開始就變不透明蓋住它（2026-11-05 使用者：不要閃現主頁） */
      owner.delete(from);live.delete(from);hold(to);M();await run(to,"in",my,COVER_IN,false,0,false,false,true);
    }else if(zf>zt){
      /* 疊層退開（關閉，返回）：疊層的區塊朝你翻走、疊層淡掉；播到 BACK_OVER 時底下那頁的區塊從被翻開的位置轉回來（底下那頁本身一直是不透明的） */
      /* 退開的這段時間疊層是 pointer-events:none（run），手指點下去會穿到底下的卡片（即時回報膠囊）：放一層看不見的擋板接住點擊，退完再多留 0.15 秒（手機補送的點擊） */
      const sh=shield(zt>0);reset(to);M();await Promise.all([run(from,"out",my,FADE_IN,true),run(to,"in",my,0,true,Math.round(BOUT*BACK_OVER))]);setTimeout(()=>sh.remove(),150);
    }else{hold(to);const pOut=run(from,"out",my);await wait(OUT*OVER);M();await Promise.all([pOut,run(to,"in",my)])}
    /* 中途被打斷也一樣把該做的做完（顯示新頁、藏起舊頁），只是還在別次換頁手上的元素不還原樣式 */
    M();done&&done();
    for(const el of new Set([from,to,...stale]))if(owner.get(el)===my){owner.delete(el);live.delete(el);reset(el)}
  }
  /* 立刻停掉這些元素的換頁動畫並還原樣式（例如關閉動畫還沒播完又打開） */
  function settle(...els){els.forEach(el=>{if(!el)return;if(el===document.body)going=false;owner.delete(el);live.delete(el);reset(el)})}

  /* ---------- 跨頁（總覽 ↔ 看板） ----------
     離開：攔下站內的連結（同網站的 .html 或資料夾），整頁往後退完再換頁。
     到達：從站內換頁過來的（head 裡的小程式先加上 html.pfx-arrive，CSS 讓 body 先透明，不會閃一下），整頁從後面浮上來；
     從上一頁快取回來（bfcache）也一樣。重新整理、從外面進來不放（看板有開場動畫）。
     瀏覽器的返回鍵沒辦法在離開前先播動畫，只有新頁浮上來那一半。 */
  /* href 是字串＝換到那個網址；是函式＝播完離開動畫後呼叫它（例如 history.back()）。back＝播「返回」的離開（整頁往下滑並淡掉），看板回主頁用 */
  let asking=false,going=false;   /* going：離開的動畫開始了（留下來時 settle、從上一頁快取回來時還原） */
  function leave(href,back=false,waited=false){
    const go=()=>{if(typeof href==="function")href();else location.href=href};
    if(asking){if(typeof busyBack==="function")busyBack();return}   /* 上一次按的還在等存好 */
    const wait=!waited&&typeof leaveWait==="function"&&leaveWait();   /* 部門頁還有沒存好的（編輯到一半、會議資料的草稿、背景儲存）：先存好或先問（events.js），留下來就不走 */
    if(wait){asking=true;wait.catch(()=>true).then(ok=>{asking=false;if(ok)leave(href,back,true)});return}
    if(RM()){go();return}
    going=true;const my=++tok;owner.set(document.body,my);run(document.body,"out",my,FADE_IN,back).then(()=>{if(owner.get(document.body)===my)go()});
  }
  /* 到達：等整頁載入完、再等兩格（看板第一次畫完、字型就位）才開始浮上來，動畫期間主執行緒比較閒，不會一頓一頓；
     區塊由下往上滑入（2026-11-06 第四版） */
  /* 從主頁點部門進來（index.html 開頭的小程式設了 html[data-pfx]）：開頁第一格就蓋著主頁過場的終點——
     桌面（tile）＝色塊鋪滿的底板（--blk）加部門標誌；手機（flip）＝翻過來的部門底板（--bg）加部門標誌。蓋在 <html> 下（body 還是透明的時候也看得到） */
  /* 部門標誌放進頁面（不用 <img>）：秘書處的白色零件（.dg-w）才吃得到 board.css「部門標誌」段的填色，交接前後同色、深色時沒有白塊。
     讀 SVG 檔、解析成這一頁的 <svg>（不是 svg 就給 null）；主頁色塊（home.js）也用這一個 */
  /* 標誌的文字記在 sessionStorage（pfx-svg:網址）：從部門回主頁時卡片上的標誌第一格就畫得出來，不用等一輪網路（以前慢半拍才冒出來）。
     svgNow＝只讀記下來的、同步（沒有就回 null）；svg＝先看記下來的，沒有才去讀檔。SessionStorage 不能用時就照舊讀檔 */
  const SVK="pfx-svg:";
  const svgParse=t=>{try{const s=new DOMParser().parseFromString(t,"image/svg+xml").documentElement;
    if(!s||s.nodeName!=="svg")return null;const n=document.importNode(s,true);n.setAttribute("aria-hidden","true");n.setAttribute("focusable","false");return n}catch(_){return null}};
  const svgNow=u=>{let t=null;try{t=sessionStorage.getItem(SVK+u)}catch(_){}return t?svgParse(t):null};
  const svg=u=>{const hit=svgNow(u);if(hit)return Promise.resolve(hit);
    return fetch(u).then(r=>r.ok?r.text():"").then(t=>{const n=svgParse(t);if(n){try{sessionStorage.setItem(SVK+u,t)}catch(_){}}return n}).catch(()=>null)};
  let cover=null;const arriveFns=[];
  /* 到達時要等的事（boot.js 登記：第一次資料讀回來並畫完第一屏、字型就位）。底板蓋著、一直等到全部好了（最多 GATE_MAX）才開始收，
     不再只看畫面格數：資料慢的時候格數很穩、底板卻收掉，就會看到還沒有資料的空畫面。超過上限也照樣平順收起，不卡住 */
  const gates=[],GATE_MAX=6000;
  const gate=p=>{gates.push(Promise.resolve(p).catch(()=>{}))};
  const ready=()=>Promise.race([Promise.all(gates),wait(GATE_MAX)]);
  {const h=document.documentElement,k=h.dataset.pfx,d=h.dataset.pfxD;
    if(k&&d&&h.classList.contains("pfx-arrive")&&!RM()){const c=cover=document.createElement("div");c.className="pfx-cover";c.dataset.k=k;c.setAttribute("aria-hidden","true");h.append(c);
      svg(`dept/icons/dept-${d}.svg`).then(s=>{if(s)c.append(s)})}   /* 主頁剛讀過同一個檔，從快取拿，通常趕得上第一格 */
    delete h.dataset.pfx;delete h.dataset.pfxD}
  function arrive(){
    const h=document.documentElement;if(!h.classList.contains("pfx-arrive")){arriveFns.splice(0).forEach(f=>f());return}
    if(RM()){h.classList.remove("pfx-arrive");if(cover){cover.remove();cover=null}arriveFns.splice(0).forEach(f=>f());return}
    /* 2026-11-06 使用者：進部門後整個介面卡一下。看板剛載入時要畫第一次畫面、讀雲端、套秘書處的學年（又重畫一次），
       翻進來的動畫跟這些搶主執行緒就會頓。所以等「畫面穩定」：連續 3 格都在 22ms 內畫完才開始，最多等 0.8 秒
       （2026-11-24 縮短：原本 5 格、最多 1.6 秒，慢的手機常常等滿；資料與字型另外由 gate 把關，這裡只擋剛畫完那一下）；
       等的這段時間整頁還是透明（底色），看不到半成品 */
    /* quick（html[data-pfx-quick]，主頁 home.html 設）：回主頁沒有資料要等，連 load（字型、圖）都不等，連續 3 格穩就收、最多 0.45 秒，免得蓋著底板乾等 */
    const quick=h.hasAttribute("data-pfx-quick"),NEED=3,MAXW=quick?450:800;
    const calm=f=>{let n=0,last=performance.now();const t0=last,tick=now=>{n=now-last<22?n+1:0;last=now;if(n>=NEED||now-t0>MAXW)f();else requestAnimationFrame(tick)};requestAnimationFrame(tick)};
    const start=()=>ready().then(()=>calm(()=>{
      const my=++tok,c=cover,flip=c&&c.dataset.k==="flip";cover=null;owner.set(document.body,my);hold(document.body);h.classList.remove("pfx-arrive");
      /* 主頁過場的底板：桌面＝淡出並略放大，區塊照常浮上來；手機＝標誌淡出，區塊不規則浮現 */
      if(c){const a=flip?c.animate([{opacity:1},{opacity:0}],{duration:200,easing:EASE_OUT,fill:"forwards"}):c.animate([{opacity:1,transform:"none"},{opacity:0,transform:"scale(1.04)"}],{duration:220,easing:EASE_OUT,fill:"forwards"});
        a.finished.catch(()=>{}).then(()=>c.remove())}
      arriveFns.splice(0).forEach(f=>f());
      run(document.body,"in",my,FADE_IN,false,0,true,flip).then(()=>{if(owner.get(document.body)===my){owner.delete(document.body);reset(document.body)}});
    }));
    let go=false;const once=()=>{if(!go){go=true;start()}};
    if(document.readyState==="complete"||quick)once();else{addEventListener("load",once,{once:true});setTimeout(once,900)}   /* 載入本身最多等 0.9 秒；資料的等待由 gate（上面）負責 */
  }
  const inSite=a=>{try{const u=new URL(a.href,location.href);return u.origin===location.origin&&(/\.html?$/.test(u.pathname)||u.pathname.endsWith("/"))&&!a.target&&!a.hasAttribute("download")}catch(_){return false}};
  document.addEventListener("click",e=>{
    if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest&&e.target.closest("a[href]");if(!a||!inSite(a))return;
    const u=new URL(a.href,location.href);if(u.pathname===location.pathname&&u.search===location.search)return;
    e.preventDefault();leave(u.href,/\/home\.html$/.test(u.pathname));   /* 往主頁＝返回的離開（整頁往下滑並淡掉） */
  });
  addEventListener("pageshow",e=>{if(e.persisted){going=false;reset(document.body);document.documentElement.classList.add("pfx-arrive");arrive()}});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",arrive);else arrive();
  /* 跨頁到達開始浮上來的那一刻呼叫 f（沒有要浮上來就馬上呼叫）：主頁從部門回來時，收回色塊的動畫跟著這一刻開始 */
  function onArrive(f){if(document.documentElement.classList.contains("pfx-arrive"))arriveFns.push(f);else f()}
  const leaving=()=>asking||going;   /* 正在離開這一頁：不要再開始背景儲存，不然瀏覽器會問要不要離開（weekly.js） */
  return {swap,settle,leave,leaving,hold,reset,onArrive,svg,svgNow,gate};
})();
