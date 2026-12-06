/* 核心｜點名，秘書處端（07，docs/architecture/data-model.md 第 5 節；設定檔 meeting:true 的秘書處看板、firestore 模式）
   「會議」分頁的一張卡片 #attPanel：
   - 名冊：「匯入名冊」貼上一行一人（部門 職稱 姓名）。名冊由秘書處自己維護，不從帳號帶（帳號的角色不是會議出席名單）；已有的（同部門同姓名）略過，不會重複。
   - 整理名冊（2026-11-21）：「名冊」進入整理模式（再按一次或「完成」離開）；模式裡「+ 成員」一筆一筆新增（部門、職稱、姓名）、「匯入名冊」批次貼上，點任何一個人開編輯視窗（改部門、職稱、姓名；取消「在名冊中」＝停用，不再出現在點名，過去的紀錄還在，勾回來＝恢復）。不刪文件。
   - 部門：名冊上方一排部門膠囊，只看某個部門的人（點名與整理都適用）；數字與複製結果仍是全部。
   - 複製結果：「複製結果」把這一場的出席數與出席、請假、缺席、還沒點的名單複製成文字。
   - 場次：「+ 場次」新增一次點名（名稱＋日期）；上面一排場次膠囊（最近 40 場，新的在前），一次點一場；「改場次」改選到那一場的名稱、日期。
   - 點名：每個人一顆按鈕，點一下依序換 出席→請假→缺席→還沒點→出席（實心＝出席、外框＝請假、斜紋＝缺席、平面＝還沒點，DESIGN-next 第三節）。
     畫面先換、背景寫入；寫入失敗就換回來並提示。退回「還沒點」＝紀錄的 status 寫成 none（規則不讓秘書處刪除文件）。
   - 其餘都出席（2026-12-06）：「其餘 N 人都出席」把畫面上（選了部門就只有那個部門）還沒點的人一次記成出席，先確認。
   - 統計（2026-12-06）：「統計」進統計模式：最近幾場有點名的會議裡，每個人出席、請假、缺席各幾次與出席率（出席 ÷ 已點名的次數），可下載 CSV（每人每場一格）。
   - 給會議資料用的介面：atSummary(日期) → 那一天的場次的點名結果（人數、名單、一行摘要），沒有就是 null。
   - 只有秘書處編輯者以上與總管理員看得到整張卡（個人出缺席資料不公開；規則同樣擋，這裡只管顯示）。
   資料讀寫在 attendance-fs.js（ES module，用到才載入）。畫面插入的文字一律 esc。 */
const AT={key:"",members:undefined,sessions:[],sel:"",recs:{},loading:false,err:"",html:null,busy:false,edit:false,dept:"",stats:false,all:null};   /* edit：整理名冊中；dept：只看某個部門（空＝全部）；stats：統計模式；all：統計用的各場結果 {場次ID:{成員ID:狀態}}（沒讀過＝null） */
const AT_ST=["present","leave","absent"],AT_LB={present:"出席",leave:"請假",absent:"缺席"},AT_CL={present:"on",leave:"lv",absent:"ab"};
const AT_ERR={"permission-denied":"沒有權限，沒有變更",unavailable:"沒有連上網路，沒有變更"};
const atMod=()=>storeModLoad("attendance-fs.js","board-attendance-ready","BoardAttendance");
const atMe=()=>acct.user&&acct.user.uid||"";
const atSee=()=>CFG.meeting&&fsMode()&&!!atMe()&&((typeof acctSuper==="function"&&acctSuper())||fsWriter());
const atRank=r=>/^(會長|部長|處長|秘書長|主任)$/.test(r)?0:/^副/.test(r)?1:/長$/.test(r)?2:3;
const atSess=()=>AT.sessions.find(s=>s.id===AT.sel)||null;
/* 名單排序：部門照看板的部門順序，同部門部長、副部長、其他 */
function atSorted(all){
  const order=(window.BOARD_DEPTS||[]).map(d=>d.name),di=n=>{const i=order.indexOf(n);return i<0?99:i};
  return AT.members.filter(m=>all||m.active).sort((a,b)=>di(a.dept)-di(b.dept)||atRank(a.role)-atRank(b.role)||a.name.localeCompare(b.name,"zh-Hant"));
}
async function atLoad(){
  if(AT.loading)return;AT.loading=true;AT.err="";
  try{
    const B=await atMod();[AT.members,AT.sessions]=await Promise.all([B.members(CFG.firebase),B.sessions(CFG.firebase)]);
    if(!AT.sessions.some(s=>s.id===AT.sel))AT.sel=AT.sessions[0]?AT.sessions[0].id:"";
    AT.recs=AT.sel?await B.records(CFG.firebase,AT.sel):{};AT.all=null;
    if(AT.stats)AT.all=await B.recordsFor(CFG.firebase,AT.sessions.map(s=>s.id));
  }catch(e){console.error("點名讀取失敗",e);AT.err=e&&e.code==="permission-denied"?"沒有權限讀取點名資料":"讀取失敗，請稍後再試"}
  AT.loading=false;renderAttendance(true);
}
const atCount=ms=>{const c={present:0,leave:0,absent:0};ms.forEach(m=>{const s=AT.recs[m.id];if(c[s]!==undefined)c[s]++});c.none=ms.length-c.present-c.leave-c.absent;return c};
const atGroups=ms=>{const gs=[];ms.forEach(m=>{const g=gs[gs.length-1];if(g&&g.dept===m.dept)g.ms.push(m);else gs.push({dept:m.dept,ms:[m]})});return gs};
const atAddBtns=`<button type="button" class="icon" data-at="add">+ 成員</button><button type="button" class="icon" data-at="import">匯入名冊</button>`;
function atHTML(){
  if(AT.err)return `<p class="sub at-st">${esc(AT.err)}</p>`;
  if(AT.members===undefined)return `<p class="sub at-st">讀取中…</p>`;
  const all=atSorted(AT.edit),act=atSorted();
  if(!AT.members.length)return `<p class="sub at-st">還沒有名冊。一筆一筆新增，或貼上名單一次匯入（一行一人：部門、職稱、姓名）。</p><div class="at-bar">${atAddBtns}</div>`;
  const depts=[...new Set(all.map(m=>m.dept))];if(AT.dept&&!depts.includes(AT.dept))AT.dept="";
  const dp=depts.length>1?`<div class="wk-depts at-dept" role="tablist" aria-label="部門">${["",...depts].map(d=>`<button type="button" role="tab" class="wk-d" data-at="dept" data-d="${esc(d)}" aria-selected="${d===AT.dept}">${d?esc(d):"全部"}</button>`).join("")}</div>`:"";
  const shown=AT.dept?all.filter(m=>m.dept===AT.dept):all,dh=g=>`<h3 class="at-h">${esc(g.dept||"（沒有部門）")}<span class="num">${AT.edit?g.ms.length:g.ms.filter(m=>AT.recs[m.id]==="present").length+"/"+g.ms.length}</span></h3>`;
  if(AT.edit)return `<div class="at-bar">${atAddBtns}</div>${dp}`+atGroups(shown).map(g=>dh(g)+`<div class="at-grid">${g.ms.map(m=>`<button type="button" class="at-m${m.active?"":" off"}" data-at="edit1" data-id="${esc(m.id)}" aria-label="編輯 ${esc(m.role)} ${esc(m.name)}"><span class="nm">${esc(m.name)}<small>${esc(m.role)}</small></span><i>${m.active?"編輯":"停用中"}</i></button>`).join("")}</div>`).join("");
  if(AT.stats)return atStatsHTML(dp,shown);
  const s=atSess(),pick=AT.sessions.length?`<div class="wk-depts at-pick" role="tablist" aria-label="場次">${AT.sessions.map(x=>`<button type="button" role="tab" class="wk-d" data-at="pick" data-id="${esc(x.id)}" aria-selected="${x.id===AT.sel}">${esc(x.title)}<span class="num">${esc(x.date.slice(5).replace("-","/"))}</span></button>`).join("")}</div>`:"";
  if(!s)return pick+`<p class="sub at-st">還沒有點名場次。按「+ 場次」開始第一次點名。</p>`;
  const c=atCount(act),n0=atRest().length;
  return pick+dp+`<div class="at-sum"><div><b class="num">${c.present}</b><small>出席</small></div><div><b class="num">${c.leave}</b><small>請假</small></div><div><b class="num">${c.absent}</b><small>缺席</small></div><div><b class="num">${c.none}</b><small>還沒點</small></div></div>`
    +`<div class="at-bar">${n0?`<button type="button" class="icon" data-at="rest">其餘 ${n0} 人都出席</button>`:""}<button type="button" class="icon" data-at="editsess">改場次</button></div>`
    +atGroups(shown).map(g=>dh(g)+`<div class="at-grid">${g.ms.map(m=>{const st=AT.recs[m.id];
      return `<button type="button" class="at-m${st?" "+AT_CL[st]:""}" data-at="mark" data-id="${esc(m.id)}" aria-label="${esc(m.role)} ${esc(m.name)}：${st?AT_LB[st]:"還沒點"}"><span class="nm">${esc(m.name)}<small>${esc(m.role)}</small></span><i>${st?AT_LB[st]:"還沒點"}</i></button>`}).join("")}</div>`).join("");
}
/* 畫面上（照部門膠囊）還沒點的人：「其餘都出席」的對象 */
const atRest=()=>atSorted().filter(m=>(!AT.dept||m.dept===AT.dept)&&!AT.recs[m.id]);
/* 統計：只算有人被點過的場次；每個人 出席、請假、缺席 次數，出席率＝出席 ÷ 三者合計（還沒點的不算） */
function atStats(){
  const ss=AT.sessions.filter(s=>AT.all&&Object.keys(AT.all[s.id]||{}).length),by={};
  atSorted().forEach(m=>{const c={present:0,leave:0,absent:0};ss.forEach(s=>{const st=AT.all[s.id][m.id];if(st)c[st]++});const n=c.present+c.leave+c.absent;by[m.id]={...c,rate:n?Math.round(c.present/n*100)+"%":"—"}});
  return {ss,by};
}
function atStatsHTML(dp,shown){
  if(!AT.all)return `<p class="sub at-st">讀取中…</p>`;
  const {ss,by}=atStats();
  if(!ss.length)return `<p class="sub at-st">還沒有點名紀錄。點過名之後，這裡會列出每個人的出席次數。</p>`;
  return `<p class="sub at-st">最近 ${ss.length} 場有點名的會議。出席率＝出席 ÷ 已點名的次數（還沒點的不算）。</p><div class="at-bar"><button type="button" class="icon" data-at="csv">下載 CSV</button></div>${dp}`
    +atGroups(shown.filter(m=>m.active)).map(g=>`<h3 class="at-h">${esc(g.dept||"（沒有部門）")}<span class="num">${g.ms.length}</span></h3><div class="at-rows">${g.ms.map(m=>{const c=by[m.id];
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
  if(!CFG.meeting||!fsMode()||!atMe()){p.hidden=true;return}
  if(AT.key!==atKey()&&!AT.loading){AT.key=atKey();if(atSee()){AT.members=undefined;atLoad()}else{p.hidden=true}return}
  p.hidden=!atSee();if(p.hidden)return;
  const h=atHTML();if(h!==AT.html||force){AT.html=h;$("#attBody").innerHTML=h}
  p.querySelector("[data-at=addsess]").disabled=!AT.members||!AT.members.some(m=>m.active);
  const rb=p.querySelector("[data-at=roster]");rb.disabled=!AT.members;rb.textContent=AT.edit?"完成":"名冊";
  const sb=p.querySelector("[data-at=stats]");sb.disabled=!AT.members||!AT.sessions.length;sb.textContent=AT.stats?"完成":"統計";
  p.querySelector("[data-at=copy]").disabled=!atSess()||!AT.members||!AT.members.some(m=>m.active);
}
/* 匯入名冊：一行一人，部門、職稱、姓名用逗號、Tab 或空白隔開，順序不拘；認得出部門的才收，職稱沒寫當成部員 */
function atParse(txt){
  const dn=(window.BOARD_DEPTS||[]).map(d=>d.name),rows=[];let skip=0;
  txt.split(/\r?\n/).forEach(line=>{
    const ps=line.split(/[,，\t;；、 　]+/).map(x=>x.trim()).filter(Boolean);if(!ps.length)return;
    const di=ps.findIndex(x=>dn.includes(x)||dn.some(d=>d.slice(0,2)===x.slice(0,2)&&/[部處室]$/.test(x)));
    if(di<0||ps.length<2){if(!/部門|單位|姓名/.test(line))skip++;return}
    const dept=dn.find(x=>x===ps[di]||x.slice(0,2)===ps[di].slice(0,2)),rest=ps.filter((_,k)=>k!==di),
      ri=rest.findIndex(x=>/(會長|部長|處長|秘書長|主任|組長|部員|幹部|特助|專員|組員|委員)$/.test(x)),role=ri>=0?rest[ri]:"部員",name=rest.filter((_,k)=>k!==ri)[0];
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
  const v=await ask("匯入名冊",[{name:"txt",type:"textarea",rows:10,ph:"權益部 部長 王小明\n權益部 部員 李小華"}],{wide:true,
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
    {name:"dept",label:"部門",type:"select",value:m?m.dept:(AT.dept||names[0]),options:names.map(n=>[n,n])},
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
  return `${s.title}（${s.date.replaceAll("-","/")}）點名\n出席 ${r.present.length}　請假 ${r.leave.length}　缺席 ${r.absent.length}　還沒點 ${r.none.length}\n出席：${by("present")}\n請假：${by("leave")}\n缺席：${by("absent")}\n還沒點：${by("none")}`;
}
/* 給會議資料用：某一天（YYYY-MM-DD）的場次的點名結果 → {title,date,total,present,leave,absent,none（各是 [{name,dept,role}]）,line}；
   看不到點名的人、那天沒有場次＝null。同一天有兩場取比較新建的那一場。名單是個資，只給看得到點名的人。 */
async function atSummary(date){
  if(!atSee())return null;
  const B=await atMod();if(AT.members===undefined)[AT.members,AT.sessions]=await Promise.all([B.members(CFG.firebase),B.sessions(CFG.firebase)]);
  const s=AT.sessions.find(x=>x.date===date);if(!s)return null;
  const r=atResult(s.id===AT.sel?AT.recs:await B.records(CFG.firebase,s.id)),pick=a=>a.map(m=>({name:m.name,dept:m.dept,role:m.role}));
  return {title:s.title,date:s.date,total:r.total,present:pick(r.present),leave:pick(r.leave),absent:pick(r.absent),none:pick(r.none),line:r.line};
}
async function atAddSession(){
  const v=await ask("新增點名場次",[{name:"title",label:"名稱",value:"行政會議"},{name:"date",label:"日期",type:"date",value:today()}],{
    validate:o=>!o.title?"請填名稱":!o.date?"請選日期":o.title.length>30?"名稱最多 30 字":""});
  if(!v)return;
  await atRun(async()=>{const id=await (await atMod()).addSession(CFG.firebase,v.title,v.date);AT.sel=id},"已新增場次");
}
async function atEditSession(){
  const s=atSess();if(!s)return;
  const v=await ask("改場次",[{name:"title",label:"名稱",value:s.title},{name:"date",label:"日期",type:"date",value:s.date}],{
    note:"只改這一場的名稱與日期，已經點的結果不會動。",validate:o=>!o.title?"請填名稱":!o.date?"請選日期":o.title.length>30?"名稱最多 30 字":""});
  if(!v||(v.title===s.title&&v.date===s.date))return;
  await atRun(async()=>(await atMod()).updateSession(CFG.firebase,s.id,v.title,v.date),"已更新場次");
}
async function atMarkRest(){
  const s=atSess(),ids=atRest().map(m=>m.id);if(!s||!ids.length)return;
  if(!await ask(`${AT.dept||"其餘"} ${ids.length} 人都記成出席？`,[],{note:`「${s.title}」${AT.dept?AT.dept:""}還沒點的 ${ids.length} 人會一次記成出席。請假、缺席的人請先點好；記錯的之後可以再一個一個改。`}))return;
  await atRun(async()=>(await atMod()).markMany(CFG.firebase,s,ids,"present"),`已把 ${ids.length} 人記成出席`);
}
async function atStatsToggle(){
  AT.stats=!AT.stats;AT.edit=false;renderAttendance(true);
  if(!AT.stats||AT.all)return;
  try{const a=await (await atMod()).recordsFor(CFG.firebase,AT.sessions.map(s=>s.id));AT.all=a;renderAttendance(true)}
  catch(e){console.error(e);AT.stats=false;renderAttendance(true);toast("讀取統計失敗，請稍後再試")}
}
async function atMark(id){
  const s=atSess();if(!s)return;
  const prev=AT.recs[id],next=AT_ST[AT_ST.indexOf(prev)+1]||"none";   /* 沒點過（-1）→ 出席；缺席 → 退回還沒點（none） */
  if(next==="none")delete AT.recs[id];else AT.recs[id]=next;AT.all=null;renderAttendance(true);
  try{await (await atMod()).mark(CFG.firebase,s,id,next)}
  catch(e){console.error(e);if(AT.sel===s.id){if(prev)AT.recs[id]=prev;else delete AT.recs[id];renderAttendance(true)}toast(AT_ERR[e&&e.code]||"沒有存到，請稍後再試")}
}
document.addEventListener("click",async ev=>{
  const t=ev.target.closest("#attPanel [data-at]");if(!t||t.disabled)return;
  const k=t.dataset.at;
  if(k==="import")return atImport();
  if(k==="addsess")return atAddSession();
  if(k==="roster"){AT.edit=!AT.edit;AT.stats=false;return renderAttendance(true)}
  if(k==="stats")return atStatsToggle();
  if(k==="csv")return saveJsonFile(`點名統計_${today()}.csv`,atCSV(),"點名統計",{mime:"text/csv",ext:".csv",desc:"CSV"});
  if(k==="rest")return atMarkRest();
  if(k==="editsess")return atEditSession();
  if(k==="add")return atMember(null);
  if(k==="edit1")return atMember(AT.members.find(x=>x.id===t.dataset.id));
  if(k==="dept"){AT.dept=t.dataset.d;return renderAttendance(true)}
  if(k==="copy")return navigator.clipboard.writeText(atText()).then(()=>toast("已複製點名結果"),()=>toast("複製失敗"));
  if(k==="mark")return atMark(t.dataset.id);
  if(k==="pick"&&t.dataset.id!==AT.sel){AT.sel=t.dataset.id;AT.recs={};renderAttendance(true);
    try{const id=AT.sel,r=await (await atMod()).records(CFG.firebase,id);if(AT.sel===id){AT.recs=r;renderAttendance(true)}}catch(e){console.error(e);toast("讀取點名結果失敗，請稍後再試")}}
});
