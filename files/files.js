/* 文件庫｜畫面（一般 script）。資料一律經 window.LibStore（files-fs.js：Firestore＋Google 登入；預覽版換成記憶體裡的假資料）。
   LibStore 介面：
     start(cb)               登入或角色改變時呼叫 cb({user:{uid,name}|null, roles:{super,depts}|null})
     signIn()                Google 登入（失敗回傳錯誤代碼字串，成功回傳 ""）
     list(roles)             讀得到的全部文件（陣列）；查詢照規則能證明的範圍分開查再合併
     names()                 {uid: 名稱}（顯示「誰加的版本」）
     create(o) / update(id, patch, rev) / remove(id)
   授權一律由 Security Rules 判斷；這裡只依角色決定顯示哪些按鈕。畫面插入的文字一律 esc，網址只開 https。 */
(()=>{
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const https=u=>typeof u==="string"&&/^https:\/\/[!-~]+$/.test(u)&&u.length<=1000;
const pad=n=>String(n).padStart(2,"0");
const today=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const isDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(new Date(s+"T00:00:00"));
/* 學年：8 月起算新學年（民國年） */
const yearOf=s=>{const y=+s.slice(0,4),m=+s.slice(5,7);return String(m>=8?y-1911:y-1912)};
const CATS=[["meeting","會議"],["rules","法規"],["plan","企劃與結案"],["contract","契約與合作"],["letter","公文與函"],["finance","財務"],["handover","交接"],["design","設計素材"],["other","其他"]];
const VIS=[["all","全會"],["dept","部門內"],["lead","會長室"]];
const catName=k=>(CATS.find(c=>c[0]===k)||["","其他"])[1];
const visName=k=>(VIS.find(c=>c[0]===k)||["",""])[1];
const DEPTS=[["org","全會"],...(window.BOARD_DEPTS||[]).map(d=>[d.id,d.name])];
const deptName=k=>(DEPTS.find(d=>d[0]===k)||["",k])[1];
const I=(n,m="")=>typeof ico==="function"?ico(n,m):"";

const S={user:null,roles:null,ready:false,list:[],loading:false,err:"",q:"",cat:"",dept:"",year:"",sel:"",names:{},busy:false};
const R=()=>S.roles||{super:false,depts:{}};
const isEd=d=>["admin","editor"].includes((R().depts||{})[d]);
const isAd=d=>(R().depts||{})[d]==="admin";
const lead=()=>!!R().super||isEd("president");
const canWrite=d=>!!R().super||(d==="org"?isEd("president")||isEd("secretariat"):isEd(d));
const canDel=d=>!!R().super||(d==="org"?isAd("president")||isAd("secretariat"):isAd(d));
const writable=()=>DEPTS.filter(d=>canWrite(d[0]));
const store=()=>window.LibStore;

/* ---------- 提示 ---------- */
let toastT=0;
function toast(t){const e=$("toast");e.textContent=t;e.classList.add("show");clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove("show"),2400)}
const errText=e=>{const c=e&&(e.code||e.message)||"";return c==="permission-denied"?"沒有權限，沒有變更":c==="conflict"?"別人剛改過這份文件，已重新讀取，請再試一次":c==="unavailable"?"連不上，請檢查網路":"沒有成功，請稍後再試"};

/* ---------- 篩選 ---------- */
const norm=s=>String(s||"").toLowerCase();
function shown(){
  const q=norm(S.q).trim().split(/\s+/).filter(Boolean);
  return S.list.filter(f=>(!S.cat||f.cat===S.cat)&&(!S.dept||f.deptId===S.dept)&&(!S.year||f.year===S.year)
    &&q.every(w=>norm(`${f.title} ${f.note} ${deptName(f.deptId)} ${catName(f.cat)} ${f.versions.map(v=>v.label+" "+v.note).join(" ")}`).includes(w)))
    .sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title,"zh-Hant"));
}
function cselHTML(id,label,opts,val){
  const cur=opts.find(o=>o[0]===val)||opts[0];
  return `<div class="csel" data-csel="${id}"><button type="button" class="csel-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="${esc(label)}"><span>${esc(cur[1])}</span><svg class="csel-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`
    +`<div class="csel-list" role="listbox" hidden>${opts.map(o=>`<button type="button" class="csel-opt" role="option" data-v="${esc(o[0])}" aria-selected="${o[0]===cur[0]}">${esc(o[1])}</button>`).join("")}</div></div>`;
}
function filtHTML(){
  const years=[...new Set(S.list.map(f=>f.year))].sort((a,b)=>b-a);
  const depts=DEPTS.filter(d=>S.list.some(f=>f.deptId===d[0]));
  return `<div class="lib-cats" role="radiogroup" aria-label="分類">${[["","全部"],...CATS].map(c=>`<button type="button" class="lib-cat${S.cat===c[0]?" on":""}" role="radio" aria-checked="${S.cat===c[0]}" data-cat="${c[0]}">${esc(c[1])}</button>`).join("")}</div>`
    +`<div class="lib-sel">${cselHTML("dept","部門",[["","所有部門"],...depts],S.dept)}${cselHTML("year","學年",[["","所有學年"],...years.map(y=>[y,`${y} 學年`])],S.year)}</div>`;
}

/* ---------- 清單與內容 ---------- */
function rowHTML(f){
  const n=f.versions.length;
  return `<button type="button" class="lib-row" data-id="${esc(f.id)}" aria-current="${S.sel===f.id}">`
    +`<b>${esc(f.title)}</b><span class="lib-meta">${esc(deptName(f.deptId))}・${esc(catName(f.cat))}・${esc(f.date)}${n>1?`・${n} 版`:""}</span>`
    +(f.finalV?`<span class="tag">定稿</span>`:"")+`</button>`;
}
function verHTML(f){
  return [...f.versions].map((v,i)=>({...v,n:i+1})).reverse().map(v=>`<li class="lib-ver">`
    +`<div class="lib-vt"><b>${esc(v.label||`第 ${v.n} 版`)}</b>${f.finalV===v.n?`<span class="tag">定稿</span>`:""}</div>`
    +`<span class="lib-meta">${esc(S.names[v.by]||"")}${S.names[v.by]?"・":""}${esc(dayOf(v.at))}${v.note?`・${esc(v.note)}`:""}</span>`
    +`<div class="lib-va">${https(v.url)?`<a class="lib-btn icon" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">打開</a>`:""}`
    +(canWrite(f.deptId)&&f.finalV!==v.n?`<button type="button" class="icon" data-final="${v.n}">設成定稿</button>`:"")+`</div></li>`).join("");
}
const dayOf=ms=>{if(!ms)return "";const d=new Date(ms);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
function detailHTML(f){
  const cur=f.versions[(f.finalV||f.versions.length)-1],w=canWrite(f.deptId);
  return `<div class="lib-dh"><h2>${esc(f.title)}</h2><button type="button" class="rbtn lib-x" data-close aria-label="關閉">${I("close")}</button></div>`
    +`<dl class="lib-facts"><div><dt>部門</dt><dd>${esc(deptName(f.deptId))}</dd></div><div><dt>分類</dt><dd>${esc(catName(f.cat))}</dd></div>`
    +`<div><dt>日期</dt><dd>${esc(f.date)}</dd></div><div><dt>學年</dt><dd>${esc(f.year)}</dd></div><div><dt>誰看得到</dt><dd>${esc(visName(f.vis))}</dd></div></dl>`
    +(f.note?`<p class="lib-note">${esc(f.note)}</p>`:"")
    +`<div class="lib-act">${cur&&https(cur.url)?`<a class="lib-btn primary" href="${esc(cur.url)}" target="_blank" rel="noopener noreferrer">${f.finalV?"打開定稿":"打開最新版"}</a>`:""}`
    +(w?`<button type="button" data-addv>新增版本</button><button type="button" data-edit>編輯</button>`:"")
    +(canDel(f.deptId)?`<button type="button" class="danger" data-del>刪除</button>`:"")+`</div>`
    +`<h3 class="lib-h3">版本</h3><ol class="lib-vers">${verHTML(f)}</ol>`;
}
const wide=()=>matchMedia("(min-width:1000px)").matches;
function paint(){
  const L=$("libList"),signed=!!S.user;
  $("libSearch").hidden=$("libFilt").hidden=!signed||!S.list.length;
  $("libNew").hidden=!signed||!writable().length;
  if(!S.ready){L.innerHTML="";return}
  if(!signed){L.innerHTML=`<div class="lib-gate blk"><p>登入後才看得到學生會的文件。</p><button type="button" class="primary" id="libIn">用 Google 登入</button></div>`;$("libPane").hidden=true;return}
  if(S.loading&&!S.list.length){L.innerHTML=`<p class="empty">讀取中</p>`;return}
  if(S.err){L.innerHTML=`<p class="empty">${esc(S.err)}</p>`;return}
  if(!$("libFilt").hidden&&!$("libFilt").contains(document.activeElement))$("libFilt").innerHTML=filtHTML();
  const rows=shown();
  L.innerHTML=rows.length?rows.map(rowHTML).join(""):`<p class="empty">${S.list.length?"找不到符合的文件":"還沒有文件"}</p>`;
  paintPane();
}
function paintPane(){
  const f=S.list.find(x=>x.id===S.sel),P=$("libPane"),D=$("libSheet");
  if(wide()){P.hidden=!f;P.innerHTML=f?detailHTML(f):"";if(D.open)D.close()}
  else{P.hidden=true;if(f){D.innerHTML=detailHTML(f);if(!D.open)D.showModal()}else if(D.open)D.close()}
}
async function load(){
  if(!S.user||!store())return;
  S.loading=true;S.err="";paint();
  try{const [list,names]=await Promise.all([store().list(R()),store().names().catch(()=>({}))]);S.list=list;S.names=names||{}}
  catch(e){S.err=e&&e.code==="unavailable"?"連不上，請檢查網路":"讀不到文件，請重新整理"}
  S.loading=false;if(S.sel&&!S.list.some(f=>f.id===S.sel))S.sel="";paint();
}

/* ---------- 表單 ---------- */
function chipsHTML(name,opts,val){return `<div class="chips" role="radiogroup">${opts.map(o=>`<label class="chip"><input type="radio" name="${name}" value="${esc(o[0])}"${o[0]===val?" checked":""}><span>${esc(o[1])}</span></label>`).join("")}</div>`}
function dlg(html,onSubmit,firstSel){
  const d=$("libDlg");d.innerHTML=`<form method="dialog" novalidate>${html}</form>`;d.classList.toggle("wide",html.length>1400);
  const form=d.querySelector("form");
  form.addEventListener("click",e=>{if(e.target.closest("[data-cancel]")){e.preventDefault();d.close()}});
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(S.busy)return;
    const err=form.querySelector(".dlg-err");if(err)err.remove();
    const btn=form.querySelector("[type=submit]");S.busy=true;btn.disabled=true;
    try{const r=await onSubmit(form);if(r){showErr(form,r)}else d.close()}
    catch(x){showErr(form,errText(x));if(x&&x.code==="conflict")load()}
    S.busy=false;btn.disabled=false;
  });
  d.showModal();const f=form.querySelector(firstSel||"input,textarea");if(f)f.focus();
}
function showErr(form,t){const p=document.createElement("p");p.className="dlg-err";p.textContent=t;form.querySelector("b").after(p);const i=form.querySelector("input:not([type=radio]):not([type=checkbox])");if(i)i.focus()}
const val=(f,n)=>{const e=f.elements[n];return e?(e.value||"").trim():""};
const fld=(label,inner)=>`<label class="fld">${esc(label)}${inner}</label>`;
const actions=(ok,del="")=>`<div class="dlg-actions"><button type="submit" class="primary">${esc(ok)}</button><button type="button" data-cancel>取消</button>${del}</div>`;
function metaHTML(f){
  const ws=writable(),dept=f?f.deptId:(ws.find(d=>d[0]!=="org")||ws[0])[0];
  const vis=VIS.filter(v=>v[0]!=="lead"||lead());
  return fld("標題",`<input name="title" maxlength="120" value="${esc(f?f.title:"")}" required>`)
    +`<div class="fld">分類${chipsHTML("cat",CATS,f?f.cat:"meeting")}</div>`
    +`<div class="fld">部門${chipsHTML("dept",f&&!canWrite(f.deptId)?[[f.deptId,deptName(f.deptId)]]:ws,dept)}</div>`
    +fld("日期",`<input name="date" inputmode="numeric" maxlength="10" value="${esc(f?f.date:today())}">`)
    +`<div class="fld">誰看得到${chipsHTML("vis",vis,f?f.vis:"all")}</div>`
    +fld("備註",`<textarea name="note" rows="2" maxlength="1000">${esc(f?f.note:"")}</textarea>`);
}
function metaRead(form){
  const o={title:val(form,"title"),cat:val(form,"cat"),deptId:val(form,"dept"),date:val(form,"date"),vis:val(form,"vis"),note:val(form,"note")};
  if(!o.title)return [null,"標題不能空白"];
  if(!isDay(o.date))return [null,"日期要寫成 2026-12-22 這樣"];
  if(!canWrite(o.deptId))return [null,"你不能在這個部門新增文件"];
  o.year=yearOf(o.date);return [o];
}
function openNew(){
  dlg(`<b>新增文件</b>${fld("連結",`<input name="url" type="url" inputmode="url" maxlength="1000" required>`)}${metaHTML(null)}${actions("新增")}`,async form=>{
    const url=val(form,"url");if(!https(url))return "連結要是 https:// 開頭的完整網址";
    const [o,bad]=metaRead(form);if(bad)return bad;
    const id=await store().create({...o,versions:[{url,label:"第一版",note:""}]});
    toast("已新增");S.sel=id;await load();
  });
}
function openEdit(f){
  dlg(`<b>編輯文件</b>${metaHTML(f)}${actions("儲存")}`,async form=>{
    const [o,bad]=metaRead(form);if(bad)return bad;
    if(o.deptId!==f.deptId&&!canWrite(f.deptId))return "你不能把文件從這個部門移走";
    await store().update(f.id,o,f.rev);toast("已儲存");await load();
  });
}
function openAddV(f){
  const n=f.versions.length+1;
  if(n>30){toast("一份文件最多 30 個版本");return}
  dlg(`<b>新增版本</b>${fld("連結",`<input name="url" type="url" inputmode="url" maxlength="1000" required>`)}`
    +fld("版本名稱",`<input name="label" maxlength="40" value="第${n}版">`)+fld("說明",`<input name="vnote" maxlength="300">`)
    +`<label class="fld-check"><input type="checkbox" name="fin">這版是定稿</label>${actions("加上去")}`,async form=>{
    const url=val(form,"url");if(!https(url))return "連結要是 https:// 開頭的完整網址";
    await store().update(f.id,{versions:[...f.versions,{url,label:val(form,"label")||`第${n}版`,note:val(form,"vnote")}],finalV:form.elements.fin.checked?n:f.finalV},f.rev);
    toast("已加上新版本");await load();
  });
}
function openDel(f){
  dlg(`<b>刪除「${esc(f.title)}」？</b><p class="lib-warn">只會刪掉這裡的目錄和版本紀錄，雲端上的檔案不會被刪；刪掉後不能復原。</p><div class="dlg-actions"><button type="submit" class="danger-solid">刪除</button><button type="button" data-cancel>取消</button></div>`,async()=>{
    await store().remove(f.id);S.sel="";toast("已刪除");await load();
  },"[data-cancel]");
}
async function setFinal(f,n){
  if(S.busy)return;S.busy=true;
  try{await store().update(f.id,{finalV:n},f.rev);toast("已設成定稿");await load()}catch(e){toast(errText(e));if(e&&e.code==="conflict")load()}
  S.busy=false;
}

/* ---------- 事件 ---------- */
function onPaneClick(e){
  const f=S.list.find(x=>x.id===S.sel);if(!f)return;
  if(e.target.closest("[data-close]")){S.sel="";paint();return}
  if(e.target.closest("[data-addv]"))openAddV(f);
  else if(e.target.closest("[data-edit]"))openEdit(f);
  else if(e.target.closest("[data-del]"))openDel(f);
  else{const b=e.target.closest("[data-final]");if(b)setFinal(f,+b.dataset.final)}
}
function bind(){
  $("libHome").innerHTML=I("home");
  $("libList").addEventListener("click",e=>{
    if(e.target.closest("#libIn")){store().signIn().then(c=>{if(c&&c!=="redirect"&&!/popup-closed|cancelled/.test(c))toast("沒有登入成功，請再試一次")});return}
    const r=e.target.closest(".lib-row");if(!r)return;S.sel=S.sel===r.dataset.id&&wide()?"":r.dataset.id;paint();
  });
  $("libPane").addEventListener("click",onPaneClick);
  const D=$("libSheet");D.addEventListener("click",e=>{if(e.target===D){S.sel="";paint();return}onPaneClick(e)});
  D.addEventListener("cancel",()=>{S.sel="";setTimeout(paint)});
  $("libNew").addEventListener("click",openNew);
  $("libQ").addEventListener("input",e=>{S.q=e.target.value;paint()});
  $("libFilt").addEventListener("click",e=>{
    const c=e.target.closest("[data-cat]");if(c){S.cat=c.dataset.cat;$("libFilt").innerHTML=filtHTML();paint();return}
    const cs=e.target.closest(".csel");if(!cs)return;
    const o=e.target.closest(".csel-opt");
    if(o){S[cs.dataset.csel]=o.dataset.v;$("libFilt").innerHTML=filtHTML();paint();return}
    const list=cs.querySelector(".csel-list"),open=list.hidden;
    document.querySelectorAll(".csel").forEach(x=>{x.classList.remove("open");x.querySelector(".csel-list").hidden=true;x.querySelector(".csel-btn").setAttribute("aria-expanded","false")});
    if(open){cs.classList.add("open");list.hidden=false;cs.querySelector(".csel-btn").setAttribute("aria-expanded","true")}
  });
  document.addEventListener("click",e=>{if(!e.target.closest(".csel"))document.querySelectorAll(".csel.open").forEach(x=>{x.classList.remove("open");x.querySelector(".csel-list").hidden=true})});
  matchMedia("(min-width:1000px)").addEventListener("change",paintPane);
  /* 電腦右欄黏在固定頂部下面：量頂部的高度 */
  const fix=$("dfix"),setH=()=>document.documentElement.style.setProperty("--dfix-h",fix.offsetHeight+"px");
  if(window.ResizeObserver)new ResizeObserver(setH).observe(fix);setH();
  /* 手機：捲過才出現固定區下緣的淡出 */
  $("wsc").addEventListener("scroll",e=>$("wrap").classList.toggle("sc-run",e.target.scrollTop>2),{passive:true});
}
function boot(){
  bind();paint();
  store().start(({user,roles})=>{
    const was=S.user&&S.user.uid,rk=JSON.stringify(roles||{});
    S.user=user;S.ready=true;
    if(!user){S.roles=null;S.list=[];S.sel="";paint();return}
    if(was===user.uid&&S.rolesKey===rk){paint();return}
    S.roles=roles;S.rolesKey=rk;load();
  });
}
if(window.LibStore)boot();else addEventListener("lib-store-ready",boot,{once:true});
})();
