/* 核心｜外觀：主題、深淺色、音效開關（docs/DESIGN-next.md 第二節；看板 index.html 與總覽 home.html 都在 <head> 同步載入，開頁前就套好，不會閃一下）
   - 存在這台裝置的 localStorage，只有一個 key「stustsa-ui」：{pal:主題代號, mode:"light"|"dark"（沒選過＝沒有這一項）, sound:true|false}。
     不存進帳號、不上傳；別的裝置、別的瀏覽器看不到。讀不到、壞掉、值不對就用預設：配合裝置（device）、音效開。
   - 主題放在 <html data-pal>、深淺色放在 <html data-theme>（顏色在 core/theme.css）。
   - 第一次進入（這台裝置沒存過設定）＝配合裝置（DievE 2026-12-28；之前是米黃淺色）：深淺色跟著瀏覽器或手機，顏色也跟著裝置（拿得到的地方，見下面 seeds），拿不到就是米黃。
     選過主題的照選的。沒有 mode＝深淺色跟著裝置，裝置一換就跟著換。
   - meta theme-color 跟著目前的 --bg。
   - 換主題、換深淺色（UI.set）：整頁 140ms 等速淡過去（View Transitions，時間在 theme.css）；那一下各元件自己的顏色過渡直接跳到結果
     （分段鈕的鏡片是 anim.js 的彈簧、不是 CSS 過渡，照常滑）。淡的途中再點別的地方：淡出立刻結束，那一下照樣算數；按住拖走不算（見下面的 pointerdown）。
     不支援 View Transitions 或關掉動態時，整頁直接換。 */
const UI_KEY="stustsa-ui";
const UI_PALS=[["device","配合裝置"],["fin","米黃"],["b3","白藍"],["ink","黑白黃"],["sage","灰綠"],["mist","霧藍"],["fire","爐火"],["pastel","粉彩"],["neu","柔光"],["sun","暖陽"],["sakura","櫻花"],["forest","森林"],["ocean","海洋"],["wisteria","紫藤"]];
const UI=(()=>{
  const root=document.documentElement,sys=matchMedia("(prefers-color-scheme: dark)");
  const clean=o=>{o=o&&typeof o==="object"&&!Array.isArray(o)?o:{};
    return {pal:UI_PALS.some(p=>p[0]===o.pal)?o.pal:"device",mode:o.mode==="light"||o.mode==="dark"?o.mode:"",sound:o.sound!==false}};
  const read=()=>{try{return clean(JSON.parse(localStorage.getItem(UI_KEY)||"null"))}catch(_){return clean(null)}};
  const write=v=>{try{const o={pal:v.pal,sound:v.sound};if(v.mode)o.mode=v.mode;localStorage.setItem(UI_KEY,JSON.stringify(o))}catch(_){}};
  let cur=read();
  const mode=()=>cur.mode||(sys.matches?"dark":"light");
  function meta(){
    let m=document.querySelector('meta[name="theme-color"]');
    if(!m){m=document.createElement("meta");m.name="theme-color";document.head.append(m)}
    const bg=getComputedStyle(root).getPropertyValue("--bg").trim();if(bg)m.content=bg;
  }
  /* ---------- 配合裝置的顏色 ----------
     seeds()：這台裝置的四個基準色 [主色,第三色,中性,中性偏色]，每個是 OKLCH 的 [濃度,色相]；拿不到＝null（theme.css 用米黃）。只有兩種地方拿得到：
     - 我們的安卓 App（Android 12 起）：App 讀手機的 Material You 配色交過來（MainActivity.java 的 systemColors）。
     - 電腦的 Chrome／Edge 安裝成 App 開的視窗：CSS 的 AccentColor＝系統的強調色（Chrome 150 起）。一般分頁、訪客與第二個以後的使用者只給固定的 #0075ff；
       Safari 永遠是固定值；安卓的 Chrome 不給。Chrome 自己的主題顏色任何網頁都讀不到。
     只有一個強調色時，照 Material Design 的做法推出其他三個：第三色轉 60 度、中性幾乎沒有顏色 */
  function lch(hex){
    const [r,g,b]=[1,3,5].map(i=>{const v=parseInt(hex.slice(i,i+2),16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});
    const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
    const x=1.9779984951*l-2.428592205*m+.4505937099*s,y=.0259040371*l+.7827717662*m-.808675766*s;return [Math.hypot(x,y),Math.atan2(y,x)];
  }
  function seeds(){
    try{
      if(window.CouncilApp){const v=CouncilApp.systemColors?String(CouncilApp.systemColors()):"";return /^#[0-9a-f]{6}(,#[0-9a-f]{6}){3}$/i.test(v)?v.split(",").map(lch):null}
      if(!navigator.userAgentData||/Android/i.test(navigator.userAgent)||matchMedia("(display-mode: browser)").matches||!CSS.supports("color","AccentColor"))return null;
      const i=document.createElement("i");i.style.accentColor="auto";i.style.color="AccentColor";root.append(i);   /* accent-color 要還原成 auto：board.css 在 :root 設了自己的，AccentColor 會跟著變成那個值 */
      const m=getComputedStyle(i).color.match(/^rgb\((\d+), (\d+), (\d+)\)$/);i.remove();
      const hex=m?"#"+m.slice(1).map(v=>(+v).toString(16).padStart(2,"0")).join(""):"#0075ff";if(hex==="#0075ff")return null;
      const [c,h]=lch(hex);return [[Math.min(c,.14),h],[Math.min(c*.5,.07),h+Math.PI/3],[Math.min(c*.1,.011),h],[Math.min(c*.15,.016),h]];
    }catch(_){return null}
  }
  /* 同一個色相、指定明度（0～100，跟 Material Design 的 tone 同一個算法：只看亮度）的顏色；螢幕顯示不出來的就降低濃度 */
  function tone([c,h],t){
    const want=t>8?((t+16)/116)**3:t/903.3;
    for(;;c=Math.max(0,c-.004)){
      const x=c*Math.cos(h),y=c*Math.sin(h);let lo=0,hi=1,v;
      for(let i=0;i<18;i++){const k=(lo+hi)/2,l=(k+.3963377774*x+.2158037573*y)**3,m=(k-.1055613458*x-.0638541728*y)**3,s=(k-.0894841775*x-1.291485548*y)**3;
        v=[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];
        if(.2126*v[0]+.7152*v[1]+.0722*v[2]<want)lo=k;else hi=k}
      if(!c||v.every(n=>n>-.001&&n<1.001))return "#"+v.map(n=>{n=Math.min(1,Math.max(0,n));return Math.round(255*(n<=.0031308?12.92*n:1.055*n**(1/2.4)-.055)).toString(16).padStart(2,"0")}).join("");
    }
  }
  const DV={p:[20,40,80],t:[20,40,60,80],n:[6,10,12,20,90,94,99],v:[25,40,65,86,89]};   /* theme.css「配合裝置」用到的色階 */
  let dvKey="";
  /* 讀一次裝置的顏色、寫成 <html> 上的 --dv-*；跟上次一樣就不動，回傳有沒有變 */
  function device(){
    const s=seeds(),key=s?s.join():"";if(key===dvKey)return false;dvKey=key;
    if(s)Object.entries(DV).forEach(([k,ts],i)=>ts.forEach(t=>root.style.setProperty(`--dv-${k}${t}`,tone(s[i],t))));
    root.toggleAttribute("data-dv",!!s);return true;
  }
  function apply(){root.dataset.pal=cur.pal;root.dataset.theme=mode();meta()}
  /* 顏色換好之後，正在跑的顏色過渡直接跳到結果（不然淡過去之後元件還在慢慢變色） */
  const COLOR_T=/color|background|border|box-shadow|fill|stroke|outline|all/;
  function settle(){void getComputedStyle(document.body||root).color;
    document.getAnimations().forEach(a=>{if(typeof CSSTransition!=="undefined"&&a instanceof CSSTransition&&COLOR_T.test(a.transitionProperty))a.finish()})}
  let vt=null;
  function change(){
    if(vt)vt.skipTransition();
    const go=()=>{apply();settle()};
    if(!document.startViewTransition||matchMedia("(prefers-reduced-motion: reduce)").matches||matchMedia("print").matches||document.visibilityState!=="visible"){go();return}   /* 列印時瀏覽器把深淺色切成淺色：要當下就換好，等淡出就來不及印 */
    const t=vt=document.startViewTransition(go);
    t.ready.catch(()=>{});t.updateCallbackDone.catch(()=>{});   /* 途中被 skipTransition 時這兩個會 reject，不當成錯誤 */
    t.finished.catch(()=>{}).then(()=>{if(vt===t)vt=null});
  }
  /* 淡的途中點按：淡出立刻結束，那一下照樣算數。淡的途中瀏覽器把點按都送到 <html>（淡出層蓋在整頁上面），
     所以記下位置，等淡出收掉之後把這次點擊轉給那個位置底下的元素。
     按住拖走（位移超過 6px）不算點擊；放開後沒有接著來點擊（觸控常這樣）、取消、或點擊落在別的元素上，都把記下的位置丟掉 */
  let held=null;
  addEventListener("pointerdown",e=>{if(!vt)return;const t=vt;t.skipTransition();held=e.target===root?{x:e.clientX,y:e.clientY,t,id:e.pointerId}:null},true);
  addEventListener("pointerup",e=>{const h=held;if(!h||e.pointerId!==h.id)return;
    if(Math.hypot(e.clientX-h.x,e.clientY-h.y)>6){held=null;return}
    setTimeout(()=>{if(held===h)held=null},400)},true);
  addEventListener("pointercancel",e=>{if(held&&e.pointerId===held.id)held=null},true);
  addEventListener("click",e=>{if(!held)return;if(e.target!==root){held=null;return}const h=held;held=null;e.stopImmediatePropagation();e.preventDefault();
    h.t.finished.catch(()=>{}).then(()=>{const el=document.elementFromPoint(h.x,h.y);   /* 可能是 SVG 圖示（沒有 .click()）：送一個會冒泡的點擊，跟真的點一樣 */
      if(el&&el!==root&&el!==document.body)el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,clientX:h.x,clientY:h.y,view:window}))})},true);
  sys.addEventListener("change",()=>{if(!cur.mode)change();document.dispatchEvent(new CustomEvent("uichange"))});
  /* 別的分頁改了設定：跟著換 */
  addEventListener("storage",e=>{if(e.key!==UI_KEY&&e.key!==null)return;const n=read();if(n.pal===cur.pal&&n.mode===cur.mode&&n.sound===cur.sound)return;cur=n;change();document.dispatchEvent(new CustomEvent("uichange"))});
  /* 開著的時候去系統設定換了顏色：回到這個畫面時重讀 */
  const again=()=>{if(document.visibilityState==="visible"&&device())apply()};
  document.addEventListener("visibilitychange",again);addEventListener("focus",again);
  device();apply();
  return {
    get:()=>({pal:cur.pal,mode:mode(),sound:cur.sound}),
    /* v：{pal}、{mode:"light"|"dark"|""（跟著裝置）}、{sound:true|false} 任意組合 */
    set(v){const n=clean({...cur,...v});if(n.pal===cur.pal&&n.mode===cur.mode&&n.sound===cur.sound)return;
      const was=root.dataset.pal+"|"+root.dataset.theme;cur=n;write(cur);
      if(was!==cur.pal+"|"+mode())change();else apply();   /* 看得到的顏色有變才淡過去（例如選了跟系統一樣的深淺色、只換音效就不用） */
      document.dispatchEvent(new CustomEvent("uichange"))},
    meta,
  };
})();
/* ---------- 設定頁：外觀（主題、深淺色、音效；設定存取在上面的 UI）。ui-07 從 nav.js 搬來：主頁 home.html 的設定鈕也打開同一份 ----------
   淺色／深色的分段切換（anim.js 的 LiquidSeg；平面色塊 .glass 直接寫在 HTML 裡，不靠 LiquidSeg 執行時加：合併頁重畫走原位更新，執行時加的 class 會被拿掉）、一格一格的主題按鈕（第一顆「配合裝置」：點了深淺色也回到跟著裝置；三顆圓＝色塊、主要動作、選中，加名稱；選到的加粗框）、最下面「音效」開關（先只存設定）。
   每顆主題按鈕帶自己的 data-pal，按鈕裡的顏色變數就是那一組主題的顏色（深淺跟著目前的 data-theme，見 core/theme.css）。
   畫在主頁設定鈕打開的設定層（home.js；2026-12-13 起看板的設定不再有「外觀」）。
   這幾個函式在開頁前就定義好，用到 LiquidSeg（anim.js）的 lookMount 等畫面出來才呼叫 */
function lookHTML(head){
  const u=UI.get();
  return `<section class="look">${head?'<b class="look-t">外觀</b>':""}
    <div class="lseg look-mode glass" role="tablist" aria-label="深淺色"><span class="lseg-lens" aria-hidden="true"></span>${[["light","淺色"],["dark","深色"]].map(([k,t])=>`<button type="button" role="tab" data-k="${k}" aria-selected="${u.mode===k}">${t}</button>`).join("")}</div>
    <div class="look-pals" role="radiogroup" aria-label="主題">${UI_PALS.map(([k,t])=>`<button type="button" class="look-pal" role="radio" data-look-pal="${k}" data-pal="${k}" aria-checked="${u.pal===k}"><span class="look-sw" aria-hidden="true"><i></i><i></i><i></i></span>${t}</button>`).join("")}</div>
    <div class="look-row"><span id="lookSndL">音效</span><button type="button" class="sw${u.sound?" on":""}" data-look-snd role="switch" aria-checked="${u.sound}" aria-labelledby="lookSndL"><i aria-hidden="true"></i></button></div></section>`;
}
/* 點到現在就是那一邊的「淺色／深色」：分段切換不當成換邊，但「配合裝置」時那一下是要固定下來，所以下面的點擊也處理（按住鏡片時點擊落在整排上，用座標找是哪一格） */
function lookMount(box){const sg=box.querySelector(".look-mode");if(sg&&!sg._seg)sg._seg=new LiquidSeg(sg,{onPick:k=>UI.set({mode:k})})}
/* 設定一變（這裡點的、系統深淺色換了、別的分頁改的）：畫面上的外觀區原地更新，不重畫（分段切換的鏡片才滑得過去） */
function lookSync(){const u=UI.get();document.querySelectorAll(".look").forEach(el=>{
  const sg=el.querySelector(".look-mode");if(sg&&sg._seg)sg._seg.set(u.mode);
  el.querySelectorAll("[data-look-pal]").forEach(b=>b.setAttribute("aria-checked",b.dataset.lookPal===u.pal));
  const sw=el.querySelector("[data-look-snd]");if(sw){sw.classList.toggle("on",u.sound);sw.setAttribute("aria-checked",u.sound)}})}
document.addEventListener("uichange",lookSync);
document.addEventListener("click",e=>{
  if(!e.target.closest)return;
  if(e.target.closest(".look-mode")){const m=e.target.closest("[data-k]")||document.elementFromPoint(e.clientX,e.clientY)?.closest(".look-mode [data-k]");if(m)UI.set({mode:m.dataset.k});return}
  const p=e.target.closest("[data-look-pal]");if(p){const k=p.dataset.lookPal;UI.set(k==="device"?{pal:k,mode:""}:{pal:k});return}
  if(e.target.closest("[data-look-snd]"))UI.set({sound:!UI.get().sound});
});

/* 禁止縮放：iOS Safari 無視 viewport 的 user-scalable=no，雙指縮放要在 gesture 事件擋掉（樣式部分在 board.css 的 html 那條） */
for(const t of ["gesturestart","gesturechange","gestureend"])document.addEventListener(t,e=>e.preventDefault(),{passive:false});
