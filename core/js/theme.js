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
     seeds()：這台裝置的顏色，每個是 OKLCH 的 [濃度,色相]，第一個是主色；拿不到＝null（theme.css 用米黃）。只有兩種地方拿得到：
     - 我們的安卓 App（Android 12 起）：App 讀手機的 Material You 配色交過來（MainActivity.java 的 systemColors）。
     - 電腦的 Chrome／Edge 安裝成 App 開的視窗：CSS 的 AccentColor＝系統的強調色（Chrome 150 起）。一般分頁、訪客與第二個以後的使用者只給固定的 #0075ff；
       Safari 永遠是固定值；安卓的 Chrome 不給。Chrome 自己的主題顏色任何網頁都讀不到。 */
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
      return [lch(hex)];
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
  /* 裝置只決定「哪個色相」，鮮不鮮豔、亮不亮照內建主題的水準（DievE 2026-12-28：直接用系統的色階又灰又髒，「抓色方式有點醜」）。
     這張表是把十三組主題的顏色照色相排開，中間的色相取兩邊的比例：
     [裝置的色相, 重點色的色相, 淺色重點的明度、濃度, 深色重點的明度、濃度, 淺色底的濃度, 深色底的濃度、色相, 淺色字的濃度]
     依序照櫻花、海洋的橘、米黃與暖陽、（橄欖色，115 以前拉回黃、117 起當成黃綠，中間那一段會變土色）、灰綠、（草綠，灰綠到森林的中間，直接取比例會悶）、森林、海洋、白藍、紫藤，最後一列＝櫻花再繞一圈 */
  const HUES=[[4,4,66,.125,74,.115,.012,.021,-3,.052],[64,64,73,.14,75,.135,.012,.005,68,.012],[87,87,79,.16,80,.16,.016,.003,75,.008],[115,95,79,.16,82,.16,.015,.004,100,.008],[117,120,79,.18,88,.18,.014,.008,145,.01],[122,122,79,.18,88,.18,.014,.008,150,.01],[140,142,64,.18,82,.16,.016,.014,152,.03],
    [154,154,46,.106,73,.12,.018,.021,153,.044],[228,228,46,.108,74,.121,.017,.032,238,.056],[254,254,39,.145,66,.139,.012,.031,257,.06],[291,291,43,.188,68,.159,.018,.042,292,.07],[364,364,66,.125,74,.115,.012,.021,357,.052]];
  /* 一整組顏色（淺色或深色一份），名稱＝theme.css 的變數名稱 */
  function colors(s,dark){
    const D=Math.PI/180,own=s.find(c=>c[0]>=.012);   /* 主色沒有顏色就看下一個；全部沒有顏色（手機選了黑白配色）＝黑白灰 */
    const h=own?((own[1]/D-4)%360+360)%360+4:4,i=HUES.findIndex((r,n)=>n&&h<=r[0]),a=HUES[i-1],b=HUES[i];
    const [,ah,lt,lc,dt,dc,lb,db,dh,li]=a.map((v,n)=>v+(b[n]-v)*(h-a[0])/(b[0]-a[0])),on=own?1:0;
    const g=(c,t,hue=dark?dh:ah)=>tone([c*on,hue*D],t),soft=dark&&own?1-Math.min(1,own[0]/.07):0;   /* soft：手機的配色本來就淡，深色時重點色柔和一點（濃度最多降兩成五、不低於 0.1，再亮一點）；淺色不降，淺底上一降就變土 */
    const base=dark?{bg:g(db*.75,4),blk:g(db,8.5),blk2:g(db*1.4,16),hair:g(db*1.45,19),muted:g(Math.max(.012,db*1.2),65),ink:g(db*.45,95),"ok-ink":g(db*.75,4)}
      :{bg:g(lb,94.5),blk:g(lb*.4,99),blk2:g(lb*1.9,88.5),hair:g(lb*1.8,87),muted:g(Math.max(.016,li*.8),41),ink:g(li,15),"ok-ink":g(li,10)};
    /* 重點色上的字：深色一律用底色；淺色時重點色要夠深（40 以下）用白字，或夠亮（70 以上）用深字：上面還有更淡的小字（今日卡片的星期、說明），中間那一段會看不清楚，往近的一邊移。
       深色最亮到 88，再亮就跟文字分不開 */
    const deep=!dark&&lt<57,t=dark?Math.min(dt+5*soft,88):deep?Math.min(lt,40):Math.max(lt,70),acc=own?g(Math.max(.1,(dark?dc:lc)*(1-.25*soft)),t,ah):base.ink,ai=!own?base.blk:dark?base.bg:deep?"#ffffff":base.ink;
    /* mk-mix：行銷部標誌的第三色混什麼，空的＝照其他主題混逾期紅；黑白配色時混灰 */
    const strong=dark||deep||!own;   /* 重點色在底色上看得清楚，可以當焦點與標誌的字；不行就用文字色 */
    return {...base,acc,"acc-ink":ai,acc2:strong?acc:base.ink,"acc2-ink":strong?ai:base.blk,"mk-b":own?base.ink:g(0,55),"mk-mix":own?"":g(0,55),"mk-t":dark||!strong?base.ink:acc};
  }
  let dvKey="";
  /* 讀一次裝置的顏色、寫成 <html> 上的 --dl-*（淺色）與 --dd-*（深色）；跟上次一樣就不動，回傳有沒有變 */
  function device(){
    const s=seeds(),key=s?s.join():"";if(key===dvKey)return false;dvKey=key;
    if(s)for(const m of ["l","d"])Object.entries(colors(s,m==="d")).forEach(([k,v])=>root.style.setProperty(`--d${m}-${k}`,v));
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
/* 點到現在就是那一邊的「淺色／深色」：分段切換不當成換邊，但「配合裝置」時那一下是要固定下來，所以下面的點擊也處理（按住鏡片時點擊落在整排上，用座標找是哪一格）。
   剛剛才換過邊（拖鏡片放開）時不處理：很慢地拖過半、指標還在原來那一半，緊接著的這一下點擊會把它改回去。放開與點擊是同一批事件，排在後面的計時器一定比點擊晚 */
let lookPicked=false;
function lookMount(box){const sg=box.querySelector(".look-mode");if(sg&&!sg._seg)sg._seg=new LiquidSeg(sg,{onPick:k=>{lookPicked=true;setTimeout(()=>{lookPicked=false});UI.set({mode:k})}})}
/* 設定一變（這裡點的、系統深淺色換了、別的分頁改的）：畫面上的外觀區原地更新，不重畫（分段切換的鏡片才滑得過去） */
function lookSync(){const u=UI.get();document.querySelectorAll(".look").forEach(el=>{
  const sg=el.querySelector(".look-mode");if(sg&&sg._seg)sg._seg.set(u.mode);
  el.querySelectorAll("[data-look-pal]").forEach(b=>b.setAttribute("aria-checked",b.dataset.lookPal===u.pal));
  const sw=el.querySelector("[data-look-snd]");if(sw){sw.classList.toggle("on",u.sound);sw.setAttribute("aria-checked",u.sound)}})}
document.addEventListener("uichange",lookSync);
document.addEventListener("click",e=>{
  if(!e.target.closest)return;
  if(e.target.closest(".look-mode")){if(lookPicked)return;const m=e.target.closest("[data-k]")||document.elementFromPoint(e.clientX,e.clientY)?.closest(".look-mode [data-k]");if(m)UI.set({mode:m.dataset.k});return}
  const p=e.target.closest("[data-look-pal]");if(p){const k=p.dataset.lookPal;UI.set(k==="device"?{pal:k,mode:""}:{pal:k});return}
  if(e.target.closest("[data-look-snd]"))UI.set({sound:!UI.get().sound});
});

/* 禁止縮放：iOS Safari 無視 viewport 的 user-scalable=no，雙指縮放要在 gesture 事件擋掉（樣式部分在 board.css 的 html 那條） */
for(const t of ["gesturestart","gesturechange","gestureend"])document.addEventListener(t,e=>e.preventDefault(),{passive:false});
