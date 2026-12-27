/* 核心｜點名（07，docs/architecture/data-model.md 第 5 節；設定檔 meeting:true 的秘書處看板與 follow:true 的會長室看板、firestore 模式）
   會長室（2026-12-15，DievE：會長室要能看點名、在會長室直接用）：同一張卡、同一套點法、匯出、統計、之前的點名；名冊只能看（atRosterOk 為假：
   沒有上傳、貼上、+ 成員，點人不開編輯），規則也只讓秘書處改名冊。
   「會議」分頁的一張卡片 #attPanel。2026-12-06 重排（DievE：太亂、功能太多；不要先設定是第幾次會議，打開就能點，匯出 PDF 時才打標題）：
   - 點名頁（AT.page 空）：一行人數（出席／應到、請假、缺席）→ 一個部門一段、每人一顆按鈕 →「其餘 N 人都出席」（先確認）→「匯出 PDF」。
     畫面上沒有「場次」：打開就是今天的點名；第一次點人時才在背後建一筆今天的紀錄（attendanceSessions，名稱固定「點名」、日期＝今天）。
     點法：點一下＝出席（再點一下＝還沒點）；長按＝跳出「出席｜請假｜缺席」膠囊，底塊跟著手指滑，放開吸到最近的一格（長按後沒移動就放開＝留著讓你點；選到原本的狀態＝退回還沒點）。
     點完只換那一個人的按鈕（原地換樣式，有過渡）與上面的人數、進度條（atPatch），不重畫整張卡。
     實心＝出席、外框＝請假、淡紅底紅字＝缺席（DESIGN-next 第六節：缺席是紅色）、平面＝還沒點。畫面先換、背景寫入；寫入失敗就換回來並提示。
     退回「還沒點」＝紀錄的 status 寫成 none（規則不讓秘書處刪除文件）。
   - 匯出 PDF：用工作報告的預覽頁（report.js 的 openReport）開一張點名表，標題在紙上直接改，再按「存成 PDF」。
   - 管理頁（AT.page＝menu，標題列唯一一顆按鈕進出）：名冊、出席統計、之前的點名、複製結果。
   - 名冊頁（roster）：上傳試算表（.xlsx／.csv，三欄 部門、職稱、姓名；檔案＝正本：匯入前先預覽新增、更新職稱、停用檔案裡沒有的人、對不上的列）、貼上名單（一行一人）、+ 成員；
     點一個人開編輯視窗（部門、職稱、姓名；取消「在名冊中」＝停用，不再出現在點名，過去的紀錄還在）。不刪文件。名冊由秘書處自己維護，不從帳號帶。
   - 統計頁（stats）：最近幾次有點名的紀錄裡，每個人出席、請假、缺席各幾次與出席率（出席 ÷ 已點名的次數），可下載 CSV（每人每次一格）。
   - 之前的點名（past）：最近 40 次，點一筆回去看或改；「再開一次新的點名」＝同一天要點第二次時用。
   - 給會議資料用的介面：atSummary(日期) → 那一天的點名結果（人數、名單、一行摘要），沒有就是 null；atChief() → 現任會長的姓名，沒有就是空字串。
   - 只有這個看板（秘書處、會長室）的編輯者以上與總管理員看得到整張卡（個人出缺席資料不公開；規則同樣擋，這裡只管顯示）。
   資料讀寫在 attendance-fs.js（ES module，用到才載入）。畫面插入的文字一律 esc。 */
const AT={key:"",members:undefined,sessions:[],sel:"",recs:{},wait:true,loading:false,again:false,err:"",html:null,busy:false,page:"",all:null,mk:null};   /* sel：正在點的那一筆（空＝今天還沒開始點）；page：""＝點名｜menu｜roster｜stats｜past；wait：AT.recs 還不是 sel 那一筆的（還沒讀到，畫「讀取中…」，不能畫成「全部還沒點」）；again：讀的時候又要讀一次；all：統計用的各次結果 {場次ID:{成員ID:狀態}}（沒讀過＝null）；mk：正在背後建今天那一筆 */
const AT_ST=["present","leave","absent"],AT_LB={present:"出席",leave:"請假",absent:"缺席"},AT_CL={present:"on",leave:"lv",absent:"ab"};
const AT_ERR={"permission-denied":"沒有權限，沒有變更",unavailable:"沒有連上網路，沒有變更"};
const atMod=()=>storeModLoad("attendance-fs.js","board-attendance-ready","BoardAttendance");
const atMe=()=>acct.user&&acct.user.uid||"";
const atOn=()=>(CFG.meeting||CFG.follow)&&fsMode();   /* 有點名的看板：秘書處、會長室 */
const atRosterOk=()=>!!CFG.meeting;                  /* 名冊由秘書處維護；會長室只看 */
const atSee=()=>atOn()&&!!atMe()&&((typeof acctSuper==="function"&&acctSuper())||fsWriter());
/* 職位高低（2026-12-13 DievE：點名沒照職位跟部門分清楚，會長那些也要算）：會長 → 副會長 → 秘書長、處長、部長 → 副處長、副部長 → 次長 → 組長 → 特助、顧問 → 其他（部員、專員…）。
   前面的「學生會」不算（「學生會會長」＝會長）。會議資料選主席也用這個順序（meeting.js） */
const AT_RANKS=[/^會長$/,/^副會長$/,/^(秘書長|處長|部長|主任|總召)$/,/^副(秘書長|處長|部長|主任|總召)$/,/(次長|執行長)$/,/組長$/,/(特助|顧問)$/];
const atRank=r=>{r=String(r||"").replace(/^學生會/,"");const i=AT_RANKS.findIndex(x=>x.test(r));return i<0?AT_RANKS.length:i};
const atLead=m=>atRank(m.role)<AT_RANKS.length;   /* 幹部（有職位的）；其餘＝部員 */
const atSess=()=>AT.sessions.find(s=>s.id===AT.sel)||null;
/* 名單排序：會長室、秘書處在最前面，其他部門照看板的部門順序；同部門照職位高低（atRank）、再照姓名 */
const AT_FIRST=["會長室","秘書處"];
function atSorted(all){
  const ds=(window.BOARD_DEPTS||[]).map(d=>d.name),order=[...AT_FIRST.filter(n=>ds.includes(n)),...ds.filter(n=>!AT_FIRST.includes(n))],di=n=>{const i=order.indexOf(n);return i<0?99:i};
  return AT.members.filter(m=>all||m.active).sort((a,b)=>di(a.dept)-di(b.dept)||atRank(a.role)-atRank(b.role)||a.name.localeCompare(b.name,"zh-Hant"));
}
async function atLoad(){
  if(AT.loading){AT.again=true;return}
  AT.loading=true;let bad=!!AT.err;   /* bad＝上次沒有讀到 */
  do{
    AT.again=false;AT.err="";
    try{
      const B=await atMod();if(bad&&B.wake)await B.wake(CFG.firebase);bad=false;[AT.members,AT.sessions]=await Promise.all([B.members(CFG.firebase),B.sessions(CFG.firebase)]);
      if(!AT.sessions.some(s=>s.id===AT.sel))AT.sel=(AT.sessions.find(s=>s.date===today())||{id:""}).id;   /* 預設＝今天的那一筆（同一天有幾筆取最新的）；今天還沒點過＝空 */
      const id=AT.sel,r=id?await B.records(CFG.firebase,id):{};
      if(AT.sel===id){AT.recs=r;AT.wait=false}else AT.again=true;   /* 讀的時候換看另一次：這份不能用，再讀 */
      AT.all=null;
      if(AT.page==="stats"&&!AT.again)AT.all=await B.recordsFor(CFG.firebase,AT.sessions.map(s=>s.id));
    }catch(e){console.error("點名讀取失敗",e);AT.err=e&&e.code==="permission-denied"?"沒有權限讀取點名資料":"讀取失敗，請稍後再試"}
  }while(AT.again);
  AT.loading=false;renderAttendance(true);
}
/* 換到點名這一頁：上次沒讀到（斷線）就再讀一次 */
function atEnter(){if(AT.err&&!AT.loading&&atOn()&&atMe()&&atSee())atLoad();renderAttendance()}
addEventListener("online",()=>{if(atOn()&&secShown()==="attend")atEnter()});
/* 換看另一次（id 空＝今天）：先畫「讀取中…」再讀 */
function atOpen(id){AT.sel=id;AT.recs={};AT.wait=true;renderAttendance(true);return atLoad()}
const atCount=ms=>{const c={present:0,leave:0,absent:0};ms.forEach(m=>{const s=AT.recs[m.id];if(c[s]!==undefined)c[s]++});c.none=ms.length-c.present-c.leave-c.absent;return c};
const atGroups=ms=>{const gs=[];ms.forEach(m=>{const g=gs[gs.length-1];if(g&&g.dept===m.dept)g.ms.push(m);else gs.push({dept:m.dept,ms:[m]})});return gs};
const atAddBtns=`<button type="button" class="icon" data-at="upload">上傳試算表</button><button type="button" class="icon" data-at="import">貼上名單</button><button type="button" class="icon" data-at="add">+ 成員</button>`;
const atHead=(g,n)=>`<h3 class="at-h">${esc(g.dept||"（沒有部門）")}<span class="num">${n}</span></h3>`;
function atHTML(){
  if(AT.err)return `<p class="sub at-st">${esc(AT.err)}</p><div class="at-bar"><button type="button" class="icon" data-at="retry">再試一次</button></div>`;
  if(AT.members===undefined)return `<p class="sub at-st">讀取中…</p>`;
  if(AT.page==="menu")return atMenuHTML();
  if(AT.page==="roster")return atRosterHTML();
  if(AT.page==="stats")return atStatsHTML();
  if(AT.page==="past")return atPastHTML();
  if(AT.wait)return `<p class="sub at-st">讀取中…</p>`;
  const act=atSorted();
  if(!act.length)return atRosterOk()?`<p class="sub at-st">還沒有名冊。上傳試算表（三欄：部門、職稱、姓名），或貼上名單、一筆一筆新增。</p><div class="at-bar">${atAddBtns}</div>`
    :`<p class="sub at-st">還沒有名冊。名冊由秘書處上傳，上傳後這裡就能點名。</p>`;
  const s=atSess(),md=d=>esc(d.slice(5).replace("-","/"));
  return (s&&s.date!==today()?`<button type="button" class="at-row at-back" data-at="today">正在看 ${md(s.date)} 的點名<small>回今天 ›</small></button>`:"")
    +atTopHTML(act)+atGroups(act).map(g=>`<section class="at-g" data-d="${esc(g.dept)}">${atGroupHead(g)}${atTiers(g.ms,atTileHTML)}</section>`).join("")+atFootHTML(act);
}
/* 點名頁的幾塊（點一個人之後只換這幾塊，人的按鈕原地換樣式，換色才有過渡；atPatch） */
function atTopHTML(act){
  const c=atCount(act),n=act.length,seg=(k,v)=>`<i class="${k}" style="flex-grow:${v}"></i>`;
  return `<div class="at-top"><p class="at-big"><b class="num">${c.present}</b><span>／${n} 出席</span></p><p class="at-meta">請假 <i class="num">${c.leave}</i>　缺席 <i class="num">${c.absent}</i></p>`
    +`<div class="at-prog" aria-hidden="true">${seg("on",c.present)}${seg("lv",c.leave)}${seg("ab",c.absent)}${seg("no",c.none)}</div>`
    +(c.none===n?`<p class="at-hint">點一下＝出席　長按＝選請假、缺席</p>`:"")+`</div>`;
}
/* 一個部門裡分兩排：幹部（有職位的）在上、部員在下；兩種都有才標小字（只有幹部或只有部員就不標） */
const atTiers=(ms,tile)=>{const a=ms.filter(atLead),b=ms.filter(m=>!atLead(m)),grid=xs=>`<div class="at-grid">${xs.map(tile).join("")}</div>`;
  return a.length&&b.length?`<p class="at-sub">幹部</p>${grid(a)}<p class="at-sub">部員</p>${grid(b)}`:grid(ms)};
const atGroupHead=g=>atHead(g,g.ms.filter(m=>AT.recs[m.id]==="present").length+"/"+g.ms.length);
const atTileCls=m=>{const st=AT.recs[m.id];return "at-m"+(st?" "+AT_CL[st]:"")};
const atTileLabel=m=>{const st=AT.recs[m.id];return `${m.role} ${m.name}：${st?AT_LB[st]:"還沒點"}`};
const atTileHTML=m=>{const st=AT.recs[m.id];return `<button type="button" class="${atTileCls(m)}" data-at="mark" data-id="${esc(m.id)}" aria-label="${esc(atTileLabel(m))}"><span class="nm">${esc(m.name)}<small>${esc(m.role)}</small></span><i class="at-tag">${st?AT_LB[st]:""}</i></button>`};
function atFootHTML(act){
  const n0=atRest().length,any=act.length-n0;
  return `<div class="at-foot">${n0?`<button type="button" class="primary at-go" data-at="rest">其餘 ${n0} 人都出席</button>`:""}${any?`<button type="button" class="${n0?"":"primary "}at-go" data-at="pdf">匯出 PDF</button>`:""}</div>`;
}
/* 只換一個人：按鈕原地換 class 與字（不重畫整張卡），上面的人數、部門的到場數、下面的按鈕跟著換 */
function atPatch(id){
  const p=$("#attPanel"),b=p&&p.querySelector(`[data-at=mark][data-id="${CSS.escape(id)}"]`),m=AT.members&&AT.members.find(x=>x.id===id);
  if(!b||!m||AT.page!==""){renderAttendance(true);return}
  const act=atSorted(),g=atGroups(act).find(x=>x.dept===m.dept),st=AT.recs[id];
  b.className=atTileCls(m);b.setAttribute("aria-label",atTileLabel(m));b.querySelector(".at-tag").textContent=st?AT_LB[st]:"";
  const sw=(sel,html)=>{const el=p.querySelector(sel);if(el)el.outerHTML=html};
  {const t=p.querySelector(".at-top"),h=new DOMParser().parseFromString(atTopHTML(act),"text/html").body.firstChild;
    if(t){t.querySelector(".at-big").replaceWith(h.querySelector(".at-big"));t.querySelector(".at-meta").replaceWith(h.querySelector(".at-meta"));
      t.querySelectorAll(".at-prog i").forEach((x,i)=>{x.style.flexGrow=h.querySelectorAll(".at-prog i")[i].style.flexGrow});
      const hint=t.querySelector(".at-hint");if(hint&&!h.querySelector(".at-hint"))hint.remove()}}
  if(g){const sec=[...p.querySelectorAll(".at-g")].find(x=>x.dataset.d===g.dept);if(sec)sec.querySelector(".at-h").outerHTML=atGroupHead(g)}
  sw(".at-foot",atFootHTML(act));
  AT.html=atHTML();   /* 畫面已經跟資料一樣：下一次 render 不用重畫 */
}
/* 管理頁：一列一件事 */
function atMenuHTML(){
  const n=AT.members.filter(m=>m.active).length,row=(k,t,sub)=>`<button type="button" class="at-row" data-at="${k}">${t}<small>${sub}</small></button>`;
  return `<div class="at-menu">`+row("roster","名冊",`${n} 人 ›`)+(AT.sessions.length?row("stats","出席統計","可下載 ›")+row("past","之前的點名",`${AT.sessions.length} 次 ›`):"")
    +(atSess()?row("copy","複製結果","貼到 LINE 或會議記錄"):"")+`</div>`;
}
/* 之前的點名：最近 40 次（新的在前），點一筆回去看或改 */
function atPastHTML(){
  return `<div class="at-menu"><button type="button" class="at-row" data-at="newsess">再開一次新的點名<small>＋</small></button>${AT.sessions.map(x=>`<button type="button" class="at-row" data-at="pick" data-id="${esc(x.id)}" aria-selected="${x.id===AT.sel}">${esc(x.date.replaceAll("-","/"))}<small>${esc(x.title)}</small></button>`).join("")}</div>`;
}
/* 名冊頁：全部的人（含停用），點人編輯 */
function atRosterHTML(){
  /* 會長室：只看（不放新增按鈕；一個人是不能按的方塊），名冊由秘書處維護 */
  const ok=atRosterOk(),tile=m=>ok?`<button type="button" class="at-m${m.active?"":" off"}" data-at="edit1" data-id="${esc(m.id)}" aria-label="編輯 ${esc(m.role)} ${esc(m.name)}"><span class="nm">${esc(m.name)}<small>${esc(m.role)}</small></span>${m.active?"":"<i>停用中</i>"}</button>`
    :`<div class="at-m ro${m.active?"":" off"}"><span class="nm">${esc(m.name)}<small>${esc(m.role)}</small></span>${m.active?"":"<i>停用中</i>"}</div>`;
  return (ok?`<div class="at-bar">${atAddBtns}</div>`:`<p class="sub at-st">名冊由秘書處維護</p>`)+atGroups(atSorted(true)).map(g=>atHead(g,g.ms.length)+atTiers(g.ms,tile)).join("");
}
/* 還沒點的人：「其餘都出席」的對象 */
const atRest=()=>atSorted().filter(m=>!AT.recs[m.id]);
/* 統計：只算有人被點過的場次；每個人 出席、請假、缺席 次數，出席率＝出席 ÷ 三者合計（還沒點的不算） */
function atStats(){
  const ss=AT.sessions.filter(s=>AT.all&&Object.keys(AT.all[s.id]||{}).length),by={};
  atSorted().forEach(m=>{const c={present:0,leave:0,absent:0};ss.forEach(s=>{const st=AT.all[s.id][m.id];if(st)c[st]++});const n=c.present+c.leave+c.absent;by[m.id]={...c,rate:n?Math.round(c.present/n*100)+"%":"—"}});
  return {ss,by};
}
function atStatsHTML(){
  if(!AT.all)return `<p class="sub at-st">讀取中…</p>`;
  const {ss,by}=atStats();
  if(!ss.length)return `<p class="sub at-st">還沒有點名紀錄。點過名之後，這裡會列出每個人的出席次數。</p>`;
  return `<p class="sub at-st">最近 ${ss.length} 次點名。出席率＝出席 ÷ 已點名的次數（還沒點的不算）。</p><div class="at-bar"><button type="button" class="icon" data-at="csv">下載 CSV</button></div>`
    +atGroups(atSorted()).map(g=>atHead(g,g.ms.length)+`<div class="at-rows">${g.ms.map(m=>{const c=by[m.id];
      return `<div class="at-r"><span class="nm">${esc(m.name)}<small>${esc(m.role)}</small></span><span class="at-rc">出席 <b class="num">${c.present}</b>　請假 <b class="num">${c.leave}</b>　缺席 <b class="num">${c.absent}</b></span><b class="at-rt num">${c.rate}</b></div>`}).join("")}</div>`).join("");
}
/* CSV：每人一列、每場一欄（舊的在左），最後是次數與出席率。欄位一律加引號；開頭是 = + - @ 的前面加單引號（試算表不當公式） */
function atCSV(){
  const {ss,by}=atStats(),col=[...ss].reverse(),q=v=>{v=String(v);if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  const rows=[["部門","職稱","姓名",...col.map(s=>`${s.title} ${s.date}`),"出席","請假","缺席","出席率"],
    ...atSorted().map(m=>{const c=by[m.id];return [m.dept,m.role,m.name,...col.map(s=>AT_LB[AT.all[s.id][m.id]]||""),c.present,c.leave,c.absent,c.rate]})];
  return "\ufeff"+rows.map(r=>r.map(q).join(",")).join("\r\n");
}
/* 畫面：沒變就不重畫（render() 很常被呼叫）。登入者或身分變了就重新讀（角色比登入晚到） */
const atKey=()=>`${atMe()}|${atSee()}`;
function renderAttendance(force){
  const p=$("#attPanel");if(!p)return;
  if(!atOn()||!atMe()){p.hidden=true;return}
  if(AT.key!==atKey()&&!AT.loading){if(secShown()!=="attend")return;AT.key=atKey();if(atSee()){AT.members=undefined;AT.wait=true;atLoad()}}   /* 往下先畫「讀取中…」 */
  p.hidden=!atSee();if(p.hidden)return;
  const h=atHTML();if(h!==AT.html||force){AT.html=h;$("#attBody").innerHTML=h}
  const nb=p.querySelector("[data-at=nav]");nb.disabled=!AT.members;nb.textContent=AT.page===""?"管理":AT.page==="menu"?"‹ 回點名":"‹ 管理";
}
/* 認部門：系統裡的部門名稱；前兩個字一樣且是「部、處、室」結尾也算；學生會習慣的別名（學權部＝權益部） */
/* 會長、副會長：人資名單的「隸屬部門」常直接寫「會長」「副會長」或「學生會」，都算會長室（2026-12-13 DievE：會長那些也要算） */
const AT_ALIAS={"學權部":"權益部","學生權益部":"權益部","會長":"會長室","副會長":"會長室","正副會長":"會長室","學生會":"會長室","學生會會長":"會長室","學生會副會長":"會長室","會本部":"會長室"};
function atDeptOf(x){
  const dn=(window.BOARD_DEPTS||[]).map(d=>d.name);x=AT_ALIAS[x]||x;
  return dn.find(d=>d===x)||(/[部處室]$/.test(x)&&dn.find(d=>d.slice(0,2)===x.slice(0,2)))||"";
}
/* 貼上名單：一行一人，部門、職稱、姓名用逗號、Tab 或空白隔開，順序不拘；認得出部門的才收，職稱沒寫當成部員 */
function atParse(txt){
  const rows=[];let skip=0;
  txt.split(/\r?\n/).forEach(line=>{
    const ps=line.split(/[,，\t;；、 　]+/).map(x=>x.trim()).filter(Boolean);if(!ps.length)return;
    const di=ps.findIndex(x=>atDeptOf(x));
    if(di<0||ps.length<2){if(!/部門|單位|姓名/.test(line))skip++;return}
    const dept=atDeptOf(ps[di]),rest=ps.filter((_,k)=>k!==di),
      ri=rest.findIndex(x=>/(會長|部長|處長|次長|秘書長|主任|組長|部員|幹部|特助|專員|組員|委員|顧問)$/.test(x)),
      role=ri>=0?rest[ri]:/^(學生會)?(副?會長)$/.test(ps[di])?ps[di].replace(/^學生會/,""):"部員",name=rest.filter((_,k)=>k!==ri)[0];   /* 「會長 張思筠」：部門欄就是職位 */
    if(!name){skip++;return}rows.push({dept,role,name:name.slice(0,30)});
  });
  return {rows,skip};
}
async function atRun(fn,okMsg){
  if(AT.busy)return;AT.busy=true;renderAttendance(true);
  try{await busyRun(fn);if(okMsg)toast(okMsg)}catch(e){console.error(e);toast(AT_ERR[e&&e.code]||"沒有成功，請稍後再試")}
  AT.busy=false;await atLoad();
}
async function atImport(){
  const v=await ask("貼上名單",[{name:"txt",type:"textarea",rows:10,ph:"權益部 部長 王小明\n權益部 部員 李小華"}],{wide:true,
    note:"一行一人：部門、職稱、姓名（用空白、逗號或 Tab 隔開）。已經在名冊裡的（同部門同姓名）會略過。名冊只有秘書處與總管理員看得到。",
    validate:o=>atParse(o.txt||"").rows.length?"":"認不出任何一行（要有部門名稱和姓名）"});
  if(!v)return;
  const {rows,skip}=atParse(v.txt),have=new Set(AT.members.map(m=>m.dept+"|"+m.name)),fresh=rows.filter(r=>{const k=r.dept+"|"+r.name;if(have.has(k))return false;have.add(k);return true});
  if(!fresh.length){toast("名單裡的人都已經在名冊裡");return}
  await atRun(async()=>(await atMod()).addMembers(CFG.firebase,fresh),`已加入 ${fresh.length} 人${skip?`，略過 ${skip} 行`:""}`);
}
/* 新增一個人、或編輯一個人（m 有值）：部門、職稱、姓名；編輯時多一個「在名冊中」（取消＝停用） */
async function atMember(m){
  const names=(window.BOARD_DEPTS||[]).map(d=>d.name);if(m&&m.dept&&!names.includes(m.dept))names.push(m.dept);
  const v=await ask(m?"編輯名冊":"新增成員",[
    {name:"dept",label:"部門",type:"select",value:m?m.dept:names[0],options:names.map(n=>[n,n])},
    {name:"role",label:"職稱",value:m?m.role:"",ph:"沒填就是部員"},
    {name:"name",label:"姓名",value:m?m.name:""},
    ...(m?[{name:"active",label:"在名冊中（取消勾選＝停用，不再出現在點名）",type:"check",value:m.active}]:[])],
    {validate:o=>!o.name?"請填姓名":o.name.length>30?"姓名最多 30 字":(o.role||"").length>20?"職稱最多 20 字":AT.members.some(x=>x.id!==(m&&m.id)&&x.dept===o.dept&&x.name===o.name)?"這個部門已經有同名的人":""});
  if(!v)return;
  const row={dept:v.dept,role:v.role||"部員",name:v.name};
  if(!m)await atRun(async()=>(await atMod()).addMembers(CFG.firebase,[row]),"已加入名冊");
  else await atRun(async()=>(await atMod()).updateMember(CFG.firebase,m.id,{...row,active:!!v.active}),"已更新");
}
/* 一場的結果：人數、四種名單（成員物件）、一行摘要。複製結果與 atSummary 共用 */
function atResult(recs){
  const ms=atSorted(),r={total:ms.length,present:[],leave:[],absent:[],none:[]};
  ms.forEach(m=>r[recs[m.id]||"none"].push(m));
  r.line=`應到 ${r.total} 人，出席 ${r.present.length}、請假 ${r.leave.length}、缺席 ${r.absent.length}`+(r.none.length?`、還沒點 ${r.none.length}`:"");
  return r;
}
function atText(){
  const s=atSess();if(!s)return "";
  const r=atResult(AT.recs),by=k=>r[k].map(m=>`${m.dept}${m.name}`).join("、")||"無";
  return `${s.title==="點名"?"":s.title+" "}點名（${s.date.replaceAll("-","/")}）\n出席 ${r.present.length}　請假 ${r.leave.length}　缺席 ${r.absent.length}　還沒點 ${r.none.length}\n出席：${by("present")}\n請假：${by("leave")}\n缺席：${by("absent")}\n還沒點：${by("none")}`;
}
/* 給會議資料用：某一天（YYYY-MM-DD）的場次的點名結果 → {title,date,total,present,leave,absent,none（各是 [{name,dept,role}]）,line}；
   看不到點名的人、那天沒有場次＝null。同一天有兩場取比較新建的那一場。名單是個資，只給看得到點名的人。 */
async function atSummary(date){
  if(!atSee())return null;
  const B=await atMod();if(AT.members===undefined)[AT.members,AT.sessions]=await Promise.all([B.members(CFG.firebase),B.sessions(CFG.firebase)]);
  const s=AT.sessions.find(x=>x.date===date);if(!s)return null;
  const r=atResult(s.id===AT.sel&&!AT.wait?AT.recs:await B.records(CFG.firebase,s.id)),pick=a=>a.map(m=>({name:m.name,dept:m.dept,role:m.role}));
  return {title:s.title,date:s.date,total:r.total,present:pick(r.present),leave:pick(r.leave),absent:pick(r.absent),none:pick(r.none),line:r.line};
}
/* 給會議資料用（主席預設帶會長，2026-12-28）：名冊裡職稱是會長、沒有停用的那一位的姓名。
   看不到點名的人、名冊沒有會長、或不只一位（換屆時舊的還沒停用，不知道是哪一位）＝空字串，不猜 */
async function atChief(){
  if(!atSee())return "";
  const ns=[...new Set((await (await atMod()).chiefs(CFG.firebase)).filter(m=>m.active).map(m=>m.name.trim()).filter(Boolean))];
  return ns.length===1?ns[0]:"";
}
/* 今天那一筆：有就用，沒有就在背後建（名稱固定「點名」）。同時點很多下只建一筆 */
function atEnsure(){
  const s=atSess();if(s)return Promise.resolve(s);
  if(!AT.mk)AT.mk=(async()=>{
    const B=await atMod(),d=today(),had=(await B.sessions(CFG.firebase)).find(x=>x.date===d);   /* 別人剛開始點今天的：接著點同一筆，不要各建一筆 */
    if(had){const r=await B.records(CFG.firebase,had.id);AT.recs={...r,...AT.recs}}
    const x=had||{id:await B.addSession(CFG.firebase,"點名",d),title:"點名",date:d};
    AT.sessions.unshift(x);AT.sel=x.id;AT.all=null;if(had)renderAttendance(true);return x})().finally(()=>{AT.mk=null});
  return AT.mk;
}
/* 同一天要點第二次：再開一筆新的（先確認） */
async function atNewSession(){
  if(!await ask("再開一次新的點名？",[],{note:"今天已經點過的那一次會留在「之前的點名」，新的一次從全部還沒點開始。"}))return;
  AT.page="";await atRun(async()=>{AT.sel=await (await atMod()).addSession(CFG.firebase,"點名",today())},"已開新的點名");
}
/* 匯出 PDF：開工作報告的預覽頁，一張點名表；標題在紙上直接改（預設「點名」），再按「存成 PDF」 */
function atPaperHTML(s){
  const r=atResult(AT.recs),by=k=>atGroups(r[k]).map(g=>`<p><b>${esc(g.dept)}</b>　${g.ms.map(m=>esc(m.name)+(/部員$/.test(m.role)?"":`（${esc(m.role)}）`)).join("、")}</p>`).join("")||"<p>無</p>";
  const sec=(k,t)=>`<h3 class="rpt-h1">${t}（${r[k].length}）</h3>${by(k)}`;
  return rptCh("att",s.title,rptAuto(`<div class="rpt-body" contenteditable="true"><p>${esc(s.date.replaceAll("-","/"))}　${esc(r.line)}</p>${sec("present","出席")}${sec("leave","請假")}${sec("absent","缺席")}${r.none.length?sec("none","還沒點"):""}</div>`));
}
function atPdf(){
  const s=atSess();if(!s)return;
  openReport(s.date,s.date,{label:"點名表",k:"ATTENDANCE",file:`點名_${s.date.replaceAll("-","")}`,html:atPaperHTML(s)});
}
async function atMarkRest(){
  const ids=atRest().map(m=>m.id);if(!ids.length)return;
  if(!await ask(`其餘 ${ids.length} 人都記成出席？`,[],{note:`還沒點的 ${ids.length} 人會一次記成出席。請假、缺席的人請先點好；記錯的之後可以再一個一個改。`}))return;
  /* 寫之前再讀一次：別人剛點了請假、缺席的不蓋掉 */
  await atRun(async()=>{const s=await atEnsure(),B=await atMod(),now=await B.records(CFG.firebase,s.id);await B.markMany(CFG.firebase,s,ids.filter(id=>!now[id]),"present")},"其餘的人已記成出席");
}
async function atGo(page){
  AT.page=page;renderAttendance(true);
  if(page!=="stats"||AT.all)return;
  try{const a=await (await atMod()).recordsFor(CFG.firebase,AT.sessions.map(s=>s.id));AT.all=a;renderAttendance(true)}
  catch(e){console.error(e);if(AT.page==="stats")AT.page="menu";renderAttendance(true);toast("讀取統計失敗，請稍後再試")}
}
/* 把一個人記成某個狀態（none＝退回還沒點）：畫面先換，背後寫入（今天還沒有紀錄就先建） */
async function atSet(id,next){
  const prev=AT.recs[id],sel=AT.sel;if((prev||"none")===next)return;
  if(next==="none")delete AT.recs[id];else AT.recs[id]=next;AT.all=null;atPatch(id);
  try{const s=await atEnsure();await (await atMod()).mark(CFG.firebase,s,id,next)}
  catch(e){console.error(e);if(AT.sel===sel||!sel){if(prev)AT.recs[id]=prev;else delete AT.recs[id];atPatch(id)}toast(AT_ERR[e&&e.code]||"沒有存到，請稍後再試")}
}
/* 點一下：還沒點 → 出席、出席 → 還沒點；已經是請假、缺席的＝打開三格讓你選 */
function atTap(id,el){const st=AT.recs[id];if(st==="leave"||st==="absent")return atPick(id,el,false);return atSet(id,st?"none":"present")}
/* 三格選單（出席｜請假｜缺席），2026-12-06 第二版（DievE：選擇不夠好滑）：
   長按 0.32 秒（按著時那顆按鈕慢慢縮一點，看得出正在長按），在手指正上方浮出一條膠囊，裡面一塊實心底塊；
   手指左右移動時底塊「直接跟著手指」走（不跳格），經過哪一格那一格的字就反白、手機輕震一下；放開時底塊吸到最近的那一格、選定、膠囊淡出。
   手指往上或往下離開膠囊太遠（110px）＝底塊淡掉，放開＝取消。長按後沒移動就放開＝膠囊留著讓你點（底塊停在現在的狀態）。
   選到原本的狀態＝退回還沒點。Esc、點別處、捲動＝收起。 */
const AT_PK={el:null,id:"",slide:false,press:null,done:0,idx:-1,seg:0,pad:0};   /* done：剛處理完一次按壓的時間（緊接著的 click 不再算一次）；idx：底塊停在第幾格（-1＝沒有）；seg：一格寬 */
function atPickClose(fade){
  const el=AT_PK.el;AT_PK.el=null;AT_PK.slide=false;AT_PK.idx=-1;if(!el)return;
  if(!fade||reduceMotion())return el.remove();el.classList.add("out");setTimeout(()=>el.remove(),180);
}
function atPick(id,el,slide,fx){
  atPickClose();const r=el.getBoundingClientRect(),st=AT.recs[id];
  document.body.insertAdjacentHTML("beforeend",`<div class="at-pk" role="menu" aria-label="選狀態"><span class="at-pk-th" aria-hidden="true"></span>${AT_ST.map(k=>`<button type="button" role="menuitemradio" data-st="${k}" aria-checked="${st===k}">${AT_LB[k]}</button>`).join("")}</div>`);
  const pk=AT_PK.el=document.body.lastElementChild,w=pk.offsetWidth,h=pk.offsetHeight,b0=pk.querySelector("button");
  AT_PK.pad=b0.offsetLeft;AT_PK.seg=b0.offsetWidth;
  const cx=fx==null?r.left+r.width/2:fx,left=Math.max(8,Math.min(innerWidth-w-8,cx-w/2));
  pk.style.left=left+"px";pk.style.top=(r.top-h-12<8?r.bottom+12:r.top-h-12)+"px";pk.style.transformOrigin=`${cx-left}px ${r.top-h-12<8?"0%":"100%"}`;
  AT_PK.id=id;AT_PK.slide=slide;atPickIdx(AT_ST.indexOf(st),true);
  if(slide&&navigator.vibrate)try{navigator.vibrate(10)}catch(_){}
}
/* 底塊：snap＝吸到第 i 格（有過渡）；沒有 snap＝放在 x（跟著手指、沒有過渡）。i＝-1：底塊淡掉 */
function atPickIdx(i,snap,x){
  const pk=AT_PK.el;if(!pk)return;const th=pk.querySelector(".at-pk-th");
  if(i!==AT_PK.idx&&i>=0&&AT_PK.idx>=0&&!snap&&navigator.vibrate)try{navigator.vibrate(6)}catch(_){}
  AT_PK.idx=i;pk.querySelectorAll("button").forEach((b,k)=>b.classList.toggle("hi",k===i));
  th.classList.toggle("snap",!!snap);th.style.opacity=i<0?"0":"1";
  if(i>=0)th.style.transform=`translateX(${x!=null?x:AT_PK.pad+i*AT_PK.seg}px)`;
}
/* 手指 → 底塊位置與第幾格 */
function atPickMove(cx,cy){
  const pk=AT_PK.el;if(!pk)return;const r=pk.getBoundingClientRect();
  if(cy<r.top-110||cy>r.bottom+110)return atPickIdx(-1,true);
  const x=Math.max(AT_PK.pad,Math.min(AT_PK.pad+2*AT_PK.seg,cx-r.left-AT_PK.seg/2));
  atPickIdx(Math.max(0,Math.min(2,Math.round((x-AT_PK.pad)/AT_PK.seg))),false,x);
}
/* 選定第 i 格：底塊吸過去，稍停一下讓眼睛看到，再寫入並淡出 */
function atPickDone(i){
  const id=AT_PK.id,st=AT_ST[i];if(!st||!AT_PK.el)return;atPickIdx(i,true);AT_PK.slide=false;
  const go=()=>{atPickClose(true);atSet(id,AT.recs[id]===st?"none":st)};reduceMotion()?go():setTimeout(go,150);
}
document.addEventListener("pointerdown",ev=>{
  if(ev.target.closest(".at-pk"))return;
  if(AT_PK.el)atPickClose(true);
  const t=ev.target.closest("#attPanel [data-at=mark]");if(!t||ev.button>0)return;
  t.classList.add("hold");
  const p=AT_PK.press={id:t.dataset.id,el:t,x:ev.clientX,y:ev.clientY,pid:ev.pointerId,open:false,moved:false,
    timer:setTimeout(()=>{t.classList.remove("hold");if(AT_PK.press!==p||!t.isConnected)return;p.open=true;p.ox=p.lx??p.x;p.oy=p.ly??p.y;atPick(p.id,t,true,p.ox)},320)};
});
document.addEventListener("pointermove",ev=>{
  const p=AT_PK.press;if(!p||ev.pointerId!==p.pid)return;p.lx=ev.clientX;p.ly=ev.clientY;
  if(p.open){if(!p.moved&&Math.hypot(ev.clientX-p.ox,ev.clientY-p.oy)>8)p.moved=true;if(p.moved)atPickMove(ev.clientX,ev.clientY);return}
  if(Math.hypot(ev.clientX-p.x,ev.clientY-p.y)>10){clearTimeout(p.timer);p.el.classList.remove("hold");AT_PK.press=null}   /* 還沒長按就移動＝在捲動，不算 */
});
const atPressEnd=(ev,cancel)=>{
  const p=AT_PK.press;if(!p||ev.pointerId!==p.pid)return;clearTimeout(p.timer);p.el.classList.remove("hold");AT_PK.press=null;
  if(cancel){if(p.open)atPickClose(true);return}
  AT_PK.done=performance.now();
  if(p.open){if(!p.moved){AT_PK.slide=false;return}if(AT_PK.idx<0)return atPickClose(true);return atPickDone(AT_PK.idx)}
  atTap(p.id,p.el.isConnected?p.el:document.querySelector(`#attPanel [data-at=mark][data-id="${CSS.escape(p.id)}"]`));
};
document.addEventListener("pointerup",ev=>atPressEnd(ev,false));
document.addEventListener("pointercancel",ev=>atPressEnd(ev,true));
/* 長按中、三格開著且手指還按著：不讓頁面跟著捲（放開後照常） */
document.addEventListener("touchmove",ev=>{if((AT_PK.slide||AT_PK.press&&AT_PK.press.open)&&ev.cancelable)ev.preventDefault()},{passive:false});
document.addEventListener("contextmenu",ev=>{if(AT_PK.press||AT_PK.slide)ev.preventDefault()});
document.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&AT_PK.el)atPickClose(true)});
addEventListener("scroll",()=>{if(AT_PK.el&&!AT_PK.slide)atPickClose(true)},true);
document.addEventListener("click",ev=>{const b=ev.target.closest(".at-pk button");if(b&&AT_PK.el)atPickDone(AT_ST.indexOf(b.dataset.st))});
document.addEventListener("click",async ev=>{
  const t=ev.target.closest("#attPanel [data-at]");if(!t||t.disabled)return;
  const k=t.dataset.at;
  if(k==="nav")return atGo(AT.page===""?"menu":AT.page==="menu"?"":"menu");
  if(k==="roster"||k==="stats")return atGo(k);
  if(k==="past")return atGo(k);
  if(k==="today")return atOpen("");
  if(k==="newsess")return atNewSession();
  if(k==="pdf")return atPdf();
  if((k==="import"||k==="upload"||k==="add"||k==="edit1")&&!atRosterOk())return;   /* 會長室不改名冊（畫面上也沒有這幾顆） */
  if(k==="import")return atImport();
  if(k==="upload")return atUpload();
  if(k==="csv")return saveJsonFile(`點名統計_${today()}.csv`,atCSV(),"點名統計",{mime:"text/csv",ext:".csv",desc:"CSV"});
  if(k==="rest")return atMarkRest();
  if(k==="add")return atMember(null);
  if(k==="edit1")return atMember(AT.members.find(x=>x.id===t.dataset.id));
  if(k==="copy")return navigator.clipboard.writeText(atText()).then(()=>toast("已複製點名結果"),()=>toast("複製失敗"));
  if(k==="mark"){if(performance.now()-AT_PK.done<500)return;return atTap(t.dataset.id,t)}   /* 滑鼠、手指的點按在 pointerup 處理過了；這裡只接鍵盤（Enter、空白鍵） */
  if(k==="pick"){AT.page="";return t.dataset.id===AT.sel?renderAttendance(true):atOpen(t.dataset.id)}
  if(k==="retry")return atLoad();
});

/* ===== 上傳試算表（2026-12-06）：.xlsx 或 .csv，在瀏覽器裡讀，不經過伺服器 =====
   欄位照第一列的標題找（部門、職稱、姓名；沒有標題列就當成前三欄照這個順序）。.xlsx 讀名叫「名冊」的工作表，沒有就讀第一張。 */
function atUpload(){
  const i=document.createElement("input");i.type="file";i.accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  i.onchange=()=>{if(i.files[0])atUploadFile(i.files[0])};i.click();
}
async function atUploadFile(f){
  if(f.size>2e6)return toast("檔案太大（最多 2 MB）");
  let grid;try{grid=await atSheet(f)}catch(e){console.error(e);return toast("讀不了這個檔案，請存成 .xlsx 或 .csv 再試")}
  const p=atSheetRows(grid),cnt={};p.fresh.forEach(r=>{cnt[r.dept]=(cnt[r.dept]||0)+1});
  const some=(a,fn)=>a.slice(0,10).map(fn).join("\n")+(a.length>10?`\n…還有 ${a.length-10} 筆`:"");
  const note=[p.fresh.length?`新增 ${p.fresh.length} 人：${Object.entries(cnt).map(([d,n])=>`${d} ${n}`).join("、")}`:"",
    p.upd.length?`更新 ${p.upd.length} 人：\n${some(p.upd,u=>`${u.m.dept} ${u.m.name}（${u.m.active?"":"恢復、"}${u.m.role===u.role?u.role:u.m.role+" → "+u.role}）`)}`:"",
    p.same?`已經在名冊、沒有變動：${p.same} 人`:"",
    p.gone.length?`名冊裡有、檔案裡沒有，會停用（不刪除，之前的點名紀錄還在）：${p.gone.length} 人\n${some(p.gone,m=>`${m.dept} ${m.name}`)}`:"",
    p.bad.length?`對不上、不會匯入（${p.bad.length} 列）：\n${some(p.bad,b=>b)}`:""].filter(Boolean).join("\n\n")||"檔案裡沒有讀到任何一列。";
  const n=p.fresh.length+p.upd.length+p.gone.length;
  if(!await ask(n?"照這個檔案更新名冊？":"名冊跟檔案一樣",[],{note,wide:true})||!n)return;
  await atRun(async()=>{const B=await atMod();if(p.fresh.length)await B.addMembers(CFG.firebase,p.fresh);
    for(const u of p.upd)await B.updateMember(CFG.firebase,u.m.id,{name:u.m.name,dept:u.m.dept,role:u.role,active:true});
    for(const m of p.gone)await B.updateMember(CFG.firebase,m.id,{name:m.name,dept:m.dept,role:m.role,active:false})},"名冊已照檔案更新");
}
/* 表格 → {fresh 新增的 [{dept,role,name}]、upd 要更新職稱或恢復的 [{m,role}]、same 沒變的人數、gone 名冊裡有但檔案裡沒有的（會停用）、bad 對不上的說明}。
   同部門同姓名算同一個人。檔案＝名冊的正本（2026-12-06 DievE：以他的清單為準）：檔案裡沒有的人停用；檔案一列都對不上時不停用任何人。 */
function atSheetRows(grid){
  const hi=grid.slice(0,5).findIndex(r=>r&&r.some(c=>/部門|單位/.test(c))&&r.some(c=>/姓名|名字/.test(c))),h=hi<0?[]:grid[hi],col=re=>h.findIndex(c=>re.test(c||""));
  const di=hi<0?0:col(/部門|單位/),ri=hi<0?1:col(/職稱|職位|職務/),ni=hi<0?2:col(/姓名|名字/);
  const have=new Map((AT.members||[]).map(m=>[m.dept+"|"+m.name,m])),seen=new Set(),out={fresh:[],upd:[],same:0,gone:[],bad:[]};
  grid.forEach((r,i)=>{if(i<=hi||!r)return;
    const d=(r[di]||"").trim(),role=(ri<0?"":r[ri]||"").trim(),name=(r[ni]||"").trim(),at=`第 ${i+1} 列`;if(!d&&!role&&!name)return;
    const dept=atDeptOf(d),k=dept+"|"+name;
    if(!dept)return out.bad.push(`${at}：部門「${d}」不在系統裡`);
    if(!name)return out.bad.push(`${at}：沒有姓名`);
    if(!role)return out.bad.push(`${at}：${name} 沒有職稱`);
    if(name.length>30||role.length>20)return out.bad.push(`${at}：${name.slice(0,12)} 的姓名或職稱太長`);
    if(seen.has(k))return out.bad.push(`${at}：${dept} ${name} 重複`);seen.add(k);
    const m=have.get(k);if(!m)out.fresh.push({dept,role,name});else if(m.role!==role||!m.active)out.upd.push({m,role});else out.same++});
  out.gone=seen.size?(AT.members||[]).filter(m=>m.active&&!seen.has(m.dept+"|"+m.name)):[];
  return out;
}
/* 讀檔 → 二維陣列（列 → 格子的文字）。開頭是 PK＝.xlsx（zip），其餘當 CSV（UTF-8，讀不通就當 Big5：Excel 中文版存的 CSV） */
async function atSheet(f){
  const buf=new Uint8Array(await f.arrayBuffer());
  if(buf[0]===0x50&&buf[1]===0x4b)return atXlsx(buf);
  let t;try{t=new TextDecoder("utf-8",{fatal:true}).decode(buf)}catch(_){t=new TextDecoder("big5").decode(buf)}
  return atCsv(t.replace(/^﻿/,""));
}
function atCsv(t){
  const sep=t.split("\n")[0].includes("\t")?"\t":",",rows=[[""]];let q=false;
  for(let i=0;i<t.length;i++){const c=t[i],row=rows[rows.length-1];
    if(q){if(c==='"'){if(t[i+1]==='"'){row[row.length-1]+='"';i++}else q=false}else row[row.length-1]+=c}
    else if(c==='"')q=true;else if(c===sep)row.push("");else if(c==="\n")rows.push([""]);else if(c!=="\r")row[row.length-1]+=c}
  return rows;
}
/* .xlsx：zip 裡的 XML。只讀需要的三個檔（workbook、共用字串、那一張工作表）；解壓後超過 20 MB 就不讀 */
async function atXlsx(buf){
  const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength),td=new TextDecoder(),files={};
  let e=buf.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error("not-zip");
  for(let i=0,o=dv.getUint32(e+16,true),n=dv.getUint16(e+10,true);i<n;i++){
    if(dv.getUint32(o,true)!==0x02014b50)throw new Error("bad-zip");
    const nl=dv.getUint16(o+28,true);files[td.decode(buf.subarray(o+46,o+46+nl))]={m:dv.getUint16(o+10,true),cs:dv.getUint32(o+20,true),lo:dv.getUint32(o+42,true)};
    o+=46+nl+dv.getUint16(o+30,true)+dv.getUint16(o+32,true)}
  const read=async name=>{const f=files[name];if(!f)return "";
    const st=f.lo+30+dv.getUint16(f.lo+26,true)+dv.getUint16(f.lo+28,true),raw=buf.subarray(st,st+f.cs);
    if(f.m===0)return td.decode(raw);if(f.m!==8)throw new Error("bad-method");
    const rd=new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(),parts=[];let size=0;
    for(;;){const {done,value}=await rd.read();if(done)break;size+=value.length;if(size>2e7)throw new Error("too-big");parts.push(value)}
    return new Blob(parts).text()};
  const xml=async name=>new DOMParser().parseFromString(await read(name)||"<x/>","application/xml"),all=(d,n)=>[...d.getElementsByTagNameNS("*",n)];
  const sheets=all(await xml("xl/workbook.xml"),"sheet"),sh=sheets.find(x=>x.getAttribute("name")==="名冊")||sheets[0];if(!sh)throw new Error("no-sheet");
  const rid=sh.getAttribute("r:id"),rel=all(await xml("xl/_rels/workbook.xml.rels"),"Relationship").find(r=>r.getAttribute("Id")===rid);
  const path=(rel?rel.getAttribute("Target"):"worksheets/sheet1.xml").replace(/^\/?(xl\/)?/,"xl/");
  const text=el=>all(el,"t").filter(t=>t.parentNode.localName!=="rPh").map(t=>t.textContent).join(""),ss=all(await xml("xl/sharedStrings.xml"),"si").map(text),grid=[];
  all(await xml(path),"row").slice(0,3000).forEach((row,ri)=>{const r=(+row.getAttribute("r")||ri+1)-1,cells=grid[r]=[];
    all(row,"c").forEach((c,ci)=>{const ref=(c.getAttribute("r")||"").replace(/\d+/g,""),col=ref?[...ref].reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1:ci,
      t=c.getAttribute("t"),v=all(c,"v")[0];cells[col]=(t==="s"?ss[+(v?v.textContent:-1)]||"":t==="inlineStr"?text(c):v?v.textContent:"").trim()})});
  for(let i=0;i<grid.length;i++)grid[i]=Array.from(grid[i]||[],c=>c||"");
  return grid;
}

