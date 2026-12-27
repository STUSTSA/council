/* 核心｜學期資料（2026-12-25，DievE：「到下學期開學前的資料會自動歸納成上學期的檢視區域，歸納成檢視區域前可選取需保留的部份」）
   學期怎麼分、現行畫面從哪一天讀起在 term.js（window.Term）；這裡是畫面，只有新資料庫（firestore）的部門有：
   - 設定 →「學期資料」（termPanel）：過去的學期一週一塊（每週報告、完成的卡片、結案的議題），點一項在原地打開看內容，只能檢視。
     開學前：部長與總管理員在同一頁先勾要保留的。收起來之後：打開一項可以「放回原本的畫面」，也可以再收回來。
   - 系統管理 →「開學日」（termDays，總管理員）：改這學期、下學期的開學日；往後改＝已經收起來的全部回到現行畫面。
   - 其他入口都開同一頁（termOpen）：看板搜尋結果的最後一列（termFindHTML）、開學前後各一次的提示（termNotice）、
     termLinkHTML()（一顆膠囊，每週報告翻到最舊那一週時放在最下面，week.js 的 wrHTML）。
   資料沒有搬、沒有刪，也不在卡片上做記號：保留的項目記在部門自己的 deptSettings.follows（store-write.js 的 setKeep），其他的只是現行畫面不讀（store-firestore.js 的 loadDept）。
   誰看得到：跟卡片、每週報告一樣對外公開（時間要登入才有）；能勾保留的只有那個部門的部長與總管理員（規則把關）。 */
const TD={p:null,term:"",q:"",ask:{},data:new Map(),keep:new Set(),open:new Set(),seen:new Set(),html:new Map(),shown:"",queue:new Map(),run:null,timer:0};
const tdKey=(k,id)=>k+"|"+id;
const tdOn=()=>fsMode()&&!!storeFsBase&&!PROJ_ID;
const tdPast=()=>tdOn()?Term.past():[];
const tdPick=()=>tdOn()&&fsAdmin()&&Term.next()?Term.now():null;   /* 這學期可以先挑要保留的：下一個開學日已經知道，而且是能勾的人 */
const tdName=t=>`${t.y} ${t.s==="up"?"上":"下"}學期`;
const termSec=()=>tdPick()||tdPast().length?setSec(setRow("terms","cap","學期資料")):"";   /* 設定清單那一列（account.js 的 acctSettingsInner） */
const termLinkHTML=()=>{const t=tdPast()[0];return t?`<button type="button" class="ghost" data-term-open>${ico("cap")}看 ${esc(tdName(t))}</button>`:""};
const termFindHTML=q=>{const t=tdPast()[0];return t?`<section class="dr-sec" data-key="terms"><div class="dr-list"><button type="button" class="dr-item" data-term-open="${esc(q)}">${ico("cap","solo")}<b>在 ${esc(tdName(t))}找「${esc(q)}」</b>${SR_CHEV}</button></div></section>`:""};

/* ---------- 資料 ---------- */
/* 一份部門資料裡完成的東西：k＝done 卡片／issue 結案的議題／week 每週報告，d＝完成日（報告日期），t＝名稱，o＝那一筆。
   term＝只要那個學期的（學期資料讀回來的卡片都是完成的，沒有完成時間的舊卡片算在最早的學期）；不給＝現行畫面上完成的全部 */
function tdItems(s,term){
  const xs=[...s.weeks.map(o=>({k:"week",o,d:o.date||"",t:"每週報告"})),...s.issues.filter(o=>o.doneAt).map(o=>({k:"issue",o,d:o.doneAt,t:o.title})),
    ...s.events.filter(o=>term||o.doneAt).map(o=>({k:"done",o,d:o.doneAt||"",t:evName(o)}))].map(x=>({...x,key:tdKey(x.k,x.o.id)}));
  return (term?xs.filter(x=>Term.has(term,x.d)):xs).sort((a,b)=>b.d.localeCompare(a.d));
}
/* 搜尋符合的地方（名稱、內容、負責人）：null＝不符合，空字串＝名稱符合，其他＝符合的那一行 */
function tdHit(x,ql){
  if(!ql||hsHit(x.t,ql))return "";
  if(x.k==="done"){const h=hsEvHit(x.o,ql);return h&&h.sub}
  return (x.k==="week"?String(x.o.text||"").split("\n"):[x.o.note,...x.o.markers.map(m=>m.text)]).find(l=>hsHit(l,ql))??null;
}
async function tdLoad(t){
  if(TD.data.has(t.id))return;
  TD.data.set(t.id,{});let v;const base=storeFsBase;
  try{const src=await (await storeFsGet()).loadTerm(CFG.firebase,CFG.deptId,t.lo,t.hi);v={src,s:normalize(StoreMap.toState(CFG.deptId,src)),base}}
  catch(e){fsReadErr("學期資料",e);v={err:acctErr(e)}}
  TD.data.set(t.id,v);tdDraw();
}
/* 學期資料讀回來時沒有時間標記（省讀取量）：打開一張才讀那一張的（登入才讀得到） */
async function tdTimes(c,x){
  const r=c.src.cards.find(d=>d.id===StoreMap.nid(CFG.deptId,x.o.id));
  if(!acct.user||!r||r.tm||!(r.timeIds||[]).length)return;
  r.tm=true;
  try{c.src.events.push(...await (await storeFsGet()).loadTimes(CFG.firebase,r.timeIds));c.s=normalize(StoreMap.toState(CFG.deptId,c.src));tdDraw()}
  catch(e){r.tm=false;fsReadErr("學期資料的時間",e)}
}
const tdKept=()=>new Set((state.follows||[]).filter(f=>f.dept===CFG.deptId).map(f=>tdKey(f.kind,f.ref)));

/* ---------- 保留 ----------
   畫面先變，連續勾的 0.5 秒後一起寫一次；寫的時候又勾的接著寫。失敗的退回原樣。還沒寫完時離開這一頁會等它（termBusy，store.js 的 fsIdle） */
function tdMark(x,on){
  on?TD.keep.add(x.key):TD.keep.delete(x.key);TD.queue.set(x.key,{kind:x.k,ref:x.o.id,on,d:x.d});tdDraw();
  clearTimeout(TD.timer);TD.timer=setTimeout(tdFlush,500);
}
const termBusy=()=>TD.run||(TD.queue.size?tdFlush():null);
function tdFlush(){
  clearTimeout(TD.timer);
  return TD.run||(TD.run=(async()=>{while(TD.queue.size)await tdSave([...TD.queue]);})().finally(()=>{TD.run=null}));
}
async function tdSave(batch){
  TD.queue.clear();const list=batch.map(([,f])=>f);
  try{
    const r=await (await storeWriteGet()).setKeep(CFG.firebase,CFG.deptId,list.map(({kind,ref,on})=>({kind,ref,on}))),b=storeFsBase;
    (await storeFsGet()).dropDept(CFG.firebase,CFG.deptId);
    if(b&&b.src.settings&&r.rev>(b.src.settings.rev||0)){   /* 部門設定的比對基準跟上（之後改頁面名稱、文件時版本才對得上） */
      Object.assign(b.src.settings,{follows:r.follows,rev:r.rev});Object.assign(b.orig.settings[CFG.deptId]||{},{follows:r.follows,rev:r.rev});
      const f=r.follows.map(x=>({...x,ref:StoreMap.oid(x.dept,x.ref)}));state.follows=f;b.state.follows=JSON.parse(JSON.stringify(f));
    }
    /* 已經收起來的學期：放回、收回都要重新讀這個部門，現行畫面才會跟著變 */
    if(b&&b.src.from&&list.some(f=>f.d<b.src.from)){
      if(editing||dirty||fsNext||fsRun)toast("已儲存，重新整理後看得到");
      else{const n=await storeFsLoad(true);if(editing||dirty){toast("已儲存，重新整理後看得到");tdDraw();return}
        storeFsTake(n);render();toast(list.every(f=>f.on)?"已放回原本的畫面":list.some(f=>f.on)?"已更新":"已收回學期資料")}
    }
  }catch(e){
    batch.forEach(([key,f])=>{if(!TD.queue.has(key))f.on?TD.keep.delete(key):TD.keep.add(key)});
    toast(e&&e.code==="full"?"最多保留 100 項":acctErr(e));
  }
  tdDraw();
}

/* ---------- 學期資料這一頁 ---------- */
function termPanel(){
  return acctPanel("學期資料",p=>{
    TD.p=p;TD.q=TD.ask.q||"";TD.term=TD.ask.t||"";TD.ask={};TD.open.clear();TD.seen.clear();TD.keep=tdKept();TD.queue.forEach((f,key)=>f.on?TD.keep.add(key):TD.keep.delete(key));
    TD.data.forEach((v,k)=>{if(v.base!==storeFsBase)TD.data.delete(k)});   /* 上次打開之後存過檔：放回原本的畫面的那幾項可能改過，重新拿 */
    p.box.classList.add("trm");p.onEnd(()=>{if(TD.p===p)TD.p=null;if(TD.queue.size)tdFlush()});
    const find=key=>tdNow().xs.find(x=>x.key===key);
    p.box.addEventListener("click",e=>{
      const b=e.target.closest("button");if(!b)return;const D=b.dataset;
      if(D.tdt){TD.term=D.tdt;TD.open.clear();TD.seen.clear();tdDraw()}
      else if(D.tdo){const on=!TD.open.has(D.tdo);TD.open[on?"add":"delete"](D.tdo);TD.seen.add(D.tdo);tdDraw();if(on&&D.tdo.startsWith("done|")){const n=tdNow();if(n.c&&n.c.src)tdTimes(n.c,find(D.tdo))}}
      else if(D.tdback){const x=find(D.tdback);if(x)tdMark(x,!TD.keep.has(x.key))}
      else if(D.tdcopy){const x=find(D.tdcopy);if(x)navigator.clipboard.writeText(x.o.text||"").then(()=>toast("已複製"),()=>toast("複製失敗，請手動選取文字"))}
      else if(D.tdretry){TD.data.delete(D.tdretry);tdDraw()}
      else if(b.matches(".ds-x")){TD.q="";tdDraw();p.box.querySelector("[data-tdq]").focus()}
    });
    p.box.addEventListener("change",e=>{const k=e.target.dataset.tdk,x=k&&find(k);if(x)tdMark(x,e.target.checked)});
    p.box.addEventListener("input",e=>{if(e.target.matches("[data-tdq]")){TD.q=e.target.value;tdDraw()}});
    p.box.addEventListener("keydown",e=>{if(e.key==="Escape"&&e.target.matches("[data-tdq]")&&TD.q){e.preventDefault();e.stopPropagation();TD.q="";e.target.value="";tdDraw()}});
    tdDraw();
  });
}
/* 現在看的是哪個學期：t、pick（這學期、還可以勾）、c（讀回來的那一份；pick 用現行畫面的資料）、xs */
function tdNow(){
  const pk=tdPick(),terms=[...(pk?[pk]:[]),...tdPast()],t=terms.find(x=>x.id===TD.term)||tdPast()[0]||pk;if(!t)return {terms,xs:[]};
  const pick=!!pk&&t.id===pk.id,c=pick?{s:state}:TD.data.get(t.id);
  return {terms,t,pick,c,xs:c&&c.s?tdItems(c.s,pick?null:t):[]};
}
function tdDraw(){
  const p=TD.p;if(!p||!p.alive)return;
  const {terms,t,pick,c,xs}=tdNow();if(!t){p.end();return}   /* 沒有東西可看了（開學日往後改、權限被撤） */
  if(!pick&&!c)tdLoad(t);
  const q=TD.q.trim(),ql=q.toLowerCase(),end=Term.list()[t.i+1],kept=xs.filter(x=>TD.keep.has(x.key)).length;
  const [top,secs]=withState((c&&c.s)||state,()=>{
    const hits=xs.map(x=>({x,sub:tdHit(x,ql)})).filter(h=>h.sub!==null),wks=new Map();
    hits.forEach(h=>{const w=h.x.d&&Term.mon(h.x.d.slice(0,10));if(!wks.has(w))wks.set(w,[]);wks.get(w)[h.x.k==="week"?"unshift":"push"](h)});
    const row=({x,sub},t)=>{const key=esc(x.key),on=TD.open.has(x.key),k=TD.keep.has(x.key);
      return `<div class="trm-i${on?" on":""}" data-key="${key}">${pick?`<label class="fld-check trm-ck"><input type="checkbox" data-tdk="${key}"${k?" checked":""} aria-label="保留「${esc(t)}」"></label>`:""}<button type="button" class="trm-b" data-tdo="${key}" aria-expanded="${on}"><span class="trm-t"><b>${hsHL(t,q)}</b>${sub?`<small>${hsHL(sub,q)}</small>`:""}</span>${x.k==="issue"?`<span class="acct-chip">${ISS}</span>`:""}${!pick&&k?`<span class="acct-chip on">保留中</span>`:""}${SR_CHEV}</button><div class="trm-d"${on?"":" inert"}><div>${TD.seen.has(x.key)?`<div class="trm-in">${tdBody(x,pick,k)}</div>`:""}</div></div></div>`};
    const wk=([w,hs])=>{const two=hs.filter(h=>h.x.k==="week").length>1,name=x=>x.k==="week"&&two?`${x.t} ${fmt(x.d).slice(5)}`:x.t;   /* 同一週有兩份報告：名稱後面接日期才分得出來 */
      const n=w&&Term.week(w),o=w&&pick&&Term.list().find(y=>Term.has(y,w)),pre=o&&o.id!==t.id?tdName(o)+"・":"";
      return `<h3><b>${esc(pre)}${!w?"沒有日期":n?`第 ${n} 週`:`${esc(fmt(w).slice(5))} 當週`}</b>${w?`<span class="num">${esc(wkRange(w))}</span>`:""}</h3><div class="trm-l">${hs.map(h=>row(h,name(h.x))).join("")}</div>`};
    return [`${terms.length>1?`<div class="chips" role="group" aria-label="學期">${terms.map(x=>`<button type="button" class="te-chip" data-tdt="${esc(x.id)}" data-key="t${esc(x.id)}" aria-pressed="${x.id===t.id}">${esc(tdName(x))}</button>`).join("")}</div>`:""}
      <div class="acct-me"><div class="acct-person"><b>${esc(t.name)}</b><small>${pick?`${esc(fmt(end.from))} 開學後收進這裡，只能檢視。勾起來的保留在原本的畫面，還沒完成的不會收。`:`${esc(fmt(t.from))} – ${esc(fmt(Term.add(end.from,-1)))}・只能檢視`}</small></div>
        ${xs.length?`<span class="acct-chips"><span class="acct-chip">共 ${xs.length} 項</span>${pick||kept?`<span class="acct-chip${kept?" on":""}">保留 ${kept} 項</span>`:""}</span>`:""}</div>
      ${xs.length?`<div class="trm-q"><label class="dsearch"><svg class="ds-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="搜尋" aria-label="搜尋學期資料" data-tdq value="${esc(TD.q)}"><button type="button" class="ds-x" aria-label="清除搜尋"${TD.q?"":" hidden"}>${ico("close","solo")}</button></label></div>`:""}
      ${!c||!c.s&&!c.err?`<p class="set-p acct-empty" role="status">讀取中…</p>`:c.err?`<p class="acct-err" role="alert">${esc(c.err)}</p><button type="button" class="ghost" data-tdretry="${esc(t.id)}">再讀一次</button>`
        :hits.length?"":`<p class="dr-none">${q?"沒有符合的":"沒有完成的資料"}</p>`}`,[...wks].map(x=>["w"+x[0],wk(x)])];
  });
  tdPaint(p.box,p.head(top),secs,q);
}
/* 上面一塊（標題、概況、搜尋）跟一週一塊分開更新，內容跟上次一樣的那一週不動：一學期三四百項時整頁比對，慢的手機要 0.3 秒以上，勾一格、打一個字都會頓。
   secs＝[[代號, 內容]…]，順序就是畫面上的順序。搜尋字變了（標示的字整片都換）就直接重放，比逐個比對快好幾倍；其他（勾選、展開）原位更新，才有過渡 */
function tdPaint(box,top,secs,q){
  let [head,ws]=box.children;
  if(!ws||ws.className!=="trm-ws"){box.innerHTML=`<div class="trm-top"></div><div class="trm-ws"></div>`;[head,ws]=box.children;TD.html=new Map()}
  morphTo(head,top);
  const fresh=TD.shown!==q,want=new Map(secs),has=new Map([...ws.children].map(x=>[x.dataset.key,x]));
  has.forEach((x,k)=>{if(!want.has(k))x.remove()});
  let at=ws.firstElementChild;
  secs.forEach(([k,html])=>{
    let x=has.get(k);
    if(!x){x=document.createElement("section");x.className="trm-wk";x.dataset.key=k;x.innerHTML=html}
    else if(TD.html.get(k)!==html){if(fresh)x.innerHTML=html;else morphTo(x,html)}
    if(x===at)at=x.nextElementSibling;else ws.insertBefore(x,at);
  });
  TD.html=want;TD.shown=q;
}
/* 打開一項的內容（唯讀）。畫的時候 state 是那一份資料（withState）：負責人、母議題的名稱才對得到 */
function tdBody(x,pick,kept){
  const o=x.o,line=a=>{const s=a.filter(Boolean).join("・");return s?`<p class="sub">${s}</p>`:""},day=d=>d?`<span class="num">${esc(fmt(d))}</span>`:"";
  const main=x.k==="week"?line([day(x.d)])+`<div class="trm-w">${esc(o.text||"")}</div>`
    :x.k==="done"?line([day(x.d)&&`${day(x.d)} 完成`,esc(staffNames(o.staff).join("、")),o.issueId&&esc((state.issues.find(i=>i.id===o.issueId)||{}).title||"")])+lcLinesHTML(o,false,true)
    :line([`${day(x.d)} 結案`,hasDates(o)&&`期間 ${day(o.start)} – ${day(o.end)}`])+(o.note?`<p class="trm-w">${esc(o.note)}</p>`:"")
      +(o.markers.length?`<ul class="trm-mk">${sortedMarkers(o).map(m=>`<li>${m.date?`${day(m.date)} `:""}${m.stage?`【${esc(m.stage)}】`:""}${esc(m.text)}</li>`).join("")}</ul>`:"")
      +(o.links.length?`<div class="lnks">${o.links.map(doneLink).join("")}</div>`:"");
  const ops=(x.k==="week"?`<button type="button" class="ghost" data-tdcopy="${esc(x.key)}">複製文字</button>`:"")
    +(!pick&&fsAdmin()?`<button type="button" class="ghost" data-tdback="${esc(x.key)}">${kept?"收回學期資料":"放回原本的畫面"}</button>`:"");
  return main+(ops?`<div class="trm-ops">${ops}</div>`:"");
}

/* ---------- 從別的地方打開（搜尋、提示、每週報告） ---------- */
/* 打開設定直接到這一頁，q＝先填好的搜尋字、t＝哪個學期（不給＝上一個學期）；看完（沒有換去設定的別頁）就把設定收掉，回到原本那一頁 */
async function termOpen(q="",t=""){
  if(!tdPick()&&!tdPast().length||setOpen||editing&&!(await lvEndEdit()))return;
  const on=wsOn?"wksheet":notiOpen?"noti":"";if(on)Back.replace(on,"settings",i=>closeSettings(i));   /* 底下開著的那一層的瀏覽紀錄直接換成設定的（back.js 的 replace）：先退一筆再推一筆，晚到的那一退會把設定撤掉，按返回就離開部門頁 */
  if(wsOn)wsClose(true);   /* 從底部拉上來的報告（week.js）裡按的：先收掉，底下才點得到 */
  TD.ask={q,t};if(HS.q)hsClear();if(notiOpen)closeNoti(true);
  await openSettings();
  await (PANE_MQ.matches?paneRun("terms",termPanel):subRun(termPanel));
  if(setOpen&&!paneKey&&!subOpen)closeSettings();
}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-term-open]");if(b)termOpen(b.dataset.termOpen||"")});

/* ---------- 開學日（系統管理，只有總管理員） ----------
   存在 org/config 的 termStart（每學期一個日期），全會共用。改完立刻照新的分界重讀；別人的裝置下次讀部門資料時跟著變 */
async function termDays(){
  const n=Term.now(),nx=Term.next()||{y:n.y+(n.s==="down"),s:n.s==="up"?"down":"up",from:""},M={up:"8 月到 12 月",down:"1 月到 7 月"};
  const bad=(t,d)=>{const y=+d.slice(0,4)-1911,m=+d.slice(5,7);return Term.ok(d)&&(t.s==="up"?y===t.y&&m>=8:y===t.y+1&&m<8)?"":`${tdName(t)}的開學日要在 ${t.y+1911+(t.s==="down")} 年 ${M[t.s]}`};
  const v=await ask("開學日",[{name:"now",label:tdName(n),type:"date",value:n.from},{name:"next",label:tdName(nx),type:"date",value:nx.from}],
    {note:`到了 ${tdName(nx)}開學那天，各部門完成的資料會收進「學期資料」，只能檢視。日期往後改，已經收起來的會回到原本的畫面。`,validate:o=>bad(n,o.now)||(o.next||nx.from?bad(nx,o.next):"")});
  if(!v||v.now===n.from&&v.next===nx.from)return;
  const days=[...new Set([...Term.days().filter(d=>d!==n.from&&d!==nx.from),v.now,v.next].filter(Boolean))].sort();
  if(await acctTry(async()=>{await (await storeWriteGet()).setTermDays(CFG.firebase,days);Term.learn(days);TD.data.clear();await acctFresh()},"已更新開學日"))renderSettings();
}

/* ---------- 開學前後的提示：每台裝置每個學期各一次 ----------
   開學前 14 天內：有「這學期可以先挑」的人（部長、總管理員），直接帶到勾選的那一頁。
   開學後 21 天內：這個部門能編輯的人，說明完成的資料收到哪裡。
   等登入狀態讀到、畫面上沒有別的東西（導覽、設定、對話框、編輯中…，tour.js 的 ntBlocked）才出現；自動化測試不跳（跟導覽一樣） */
const TD_SEEN="board-term-note";
function termNoteDue(){
  if(navigator.webdriver||!tdOn()||!fsWriter())return null;
  const d=Term.today(),n=Term.now(),nx=tdPick()&&Term.next(),pre=nx&&Term.add(nx.from,-14)<=d,post=n.i&&Term.add(n.from,21)>=d;
  const t=pre?nx:post?n:null,k=t&&(pre?"pre|":"post|")+t.from;let seen="";try{seen=localStorage.getItem(TD_SEEN)||""}catch(_){return null}
  return !t||seen===k?null:{k,pre,t,from:pre?n:Term.past()[0]};
}
async function termNotice(){
  await Promise.race([acctKnown,new Promise(r=>setTimeout(r,8000))]);
  for(let i=0;i<80;i++){
    const x=termNoteDue();if(!x)return;
    if(!ntHold()&&!ntBlocked()){
      try{localStorage.setItem(TD_SEEN,x.k)}catch(_){}
      const what=`完成的卡片、每週報告和結案的${ISS}`,v=await (x.pre
        ?ask("先挑要保留的資料",[],{ok:"挑要保留的",cancel:"先不用",note:`${fmt(x.t.from).slice(5)} 開學那天，${tdName(x.from)}${what}會收進設定裡的「學期資料」，只能檢視。勾起來的保留在原本的畫面，還沒完成的不會收。`})
        :ask(`${tdName(x.from)}的資料收好了`,[],{ok:"去看看",cancel:"知道了",note:`${what}在設定裡的「學期資料」，隨時可以看。還沒完成的都留在原本的畫面。`}));
      if(v)termOpen("",x.pre?x.from.id:"");return;
    }
    await new Promise(r=>setTimeout(r,1500));
  }
}
