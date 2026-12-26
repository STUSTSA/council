/* 核心｜對話框 */
/* ---------- 面板標題的英文小標（DESIGN-next 第四節「標題上方放很小、字距很疏的英文小標」；ui-09） ----------
   設定頁的面板（合併頁、帳號與系統管理的面板、畫在面板裡的表單、編輯紀錄、每週概述）標題上方放英文小標。
   英文名寫在 data-en，由 board.css「區塊標題」段的 .sec-h::before 畫出來（標題元素的文字不變）。
   模擬頁有的照模擬頁（REPORT、ACCOUNT、TAGS、HISTORY、BACKUP），其他是這次暫定的（交接說明一百零五「待決定」）；
   「紀錄・某某」這種帶名字的標題看「・」前面那段。表上沒有的不放 */
const PANEL_EN={"工作報告":"REPORT","生成每週報告":"WEEKLY REPORT","匯出工作報告":"REPORT","編輯紀錄":"HISTORY",
  "身分與專員":"MEMBERS","人員":"MEMBERS","標籤":"TAGS","學年與開學日":"TERM","學年":"ACADEMIC YEAR","開學日":"TERM START","備份":"BACKUP",
  "這台裝置":"DEVICE","外觀":"APPEARANCE","網站管理":"SITE ADMIN","雲端同步設定（GitHub）":"CLOUD SYNC",
  "學期資料":"TERM RECORDS","帳號":"ACCOUNT","部門成員":"DEPT MEMBERS","系統管理":"SYSTEM ADMIN","名稱":"NAME","申請編輯權限":"REQUEST ACCESS","匯入":"IMPORT","QR 邀請":"QR INVITE","申請":"REQUESTS",
  "使用說明":"GUIDE","紀錄":"AUDIT LOG","權限歷史":"ROLE HISTORY"};
const panelEn=t=>PANEL_EN[t]||PANEL_EN[String(t).split("・")[0]]||"";
/* 面板與對話視窗的標題：<b class="sec-h" data-en="英文">中文</b>（標題文字一律在這裡跳脫）；fb＝表上沒有時用的英文小標（跳出的對話視窗用，見 ask） */
const panelHead=(t,fb)=>{const en=panelEn(t)||fb||"";return `<b class="sec-h"${en?` data-en="${esc(en)}"`:""}>${esc(t)}</b>`};
/* ---------- dialog ---------- */
function fieldHTML(x){
  if(x.type==="labels")return `<fieldset class="multi"><legend>${esc(x.label)}</legend>${labelPickerHTML(x.name,x.value)}</fieldset>`;
  if(x.type==="multi")return `<fieldset class="multi"><legend>${esc(x.label)}</legend><div class="chips">${x.options.map(([v,t])=>`<label class="chip"><input type="checkbox" name="${x.name}" value="${esc(v)}" ${(x.value||[]).includes(v)?"checked":""}><span>${esc(t)}</span></label>`).join("")}</div></fieldset>`;
  if(x.type==="pick")return `<div class="fld"><span class="fld-l">${esc(x.label)}</span><div class="chips" role="radiogroup" aria-label="${esc(x.label)}">${x.options.map(([v,t])=>`<label class="chip"><input type="radio" name="${x.name}" value="${esc(v)}" ${v===x.value?"checked":""}><span>${esc(t)}</span></label>`).join("")}</div></div>`;   /* 只能選一個的膠囊（日曆「誰的時間」） */
  if(x.type==="when")return `<div class="fld"><span class="fld-l">${esc(x.label)}</span><span class="ts-row">${x.parts.map(p=>typeof p==="string"?`<i class="ts-to">${esc(p)}</i>`:tsHTML({...p,attr:`name="${esc(p.name)}"`})).join("")}</span>${x.checks?`<span class="ts-ck">${x.checks.map(([n,t,on])=>`<label class="fld-check"><input type="checkbox" name="${n}" ${on?"checked":""}><span>${esc(t)}</span></label>`).join("")}</span>`:""}</div>`;   /* 一張卡放好幾顆時間膠囊（日期＋開始＋結束）；checks＝下面的勾選（整天、好幾天） */
  if(x.type==="stepper")return `<div class="fld"><span class="fld-l">${esc(x.label)}</span><div class="stepper" data-min="${x.min??-1e9}" data-max="${x.max??1e9}"><button type="button" data-step="-1" aria-label="減一">${ico("minus","solo")}</button><span class="stepper-v"><span class="stepper-n num" aria-live="polite">${+x.value||0}</span>${x.suffix?`<span class="stepper-s">${esc(x.suffix)}</span>`:""}</span><button type="button" data-step="1" aria-label="加一">${ico("plus","solo")}</button><input type="hidden" name="${x.name}" value="${+x.value||0}"></div></div>`;
  if(x.type==="check")return `<label class="fld-check"><input type="checkbox" name="${x.name}" ${x.value?"checked":""}><span>${esc(x.label)}</span></label>`;
  if(x.type==="textarea")return `<label>${esc(x.label)}<textarea name="${x.name}" rows="${x.rows||16}" placeholder="${esc(x.ph||"")}">${esc(x.value||"")}</textarea></label>`;
  if(x.type==="select")return `<div class="fld"><span class="fld-l">${esc(x.label)}</span>${cselHTML(x)}</div>`;
  if(x.type==="color")return `<label>${esc(x.label)}<span class="swatches">${(x.palette||COLORS).map(c=>`<button type="button" style="background:${c}" data-sw="${c}" aria-pressed="${c===x.value}" aria-label="顏色 ${c}"></button>`).join("")}<input type="color" name="${x.name}" value="${esc(x.value)}" style="width:46px;height:32px;padding:2px" aria-label="自訂顏色"></span></label>`;
  if(x.type==="date"||x.type==="time")return `<div class="fld"><span class="fld-l${x.hint?" fld-t":""}">${x.hint?`${esc(x.label)}<b class="fld-hint" data-hint="${x.name}">${esc(x.hint(x.value??"")||"")}</b>`:esc(x.label)}</span><span class="ts-row">${tsHTML({kind:x.type,attr:`name="${esc(x.name)}"`,value:x.value,label:x.label,clear:x.clear})}</span></div>`;   /* 日期、時刻＝時間膠囊（不用原生日期框，也不手打；2026-12-21 時刻也改，跟卡片時間頁同一套） */
  const t=x.type==="url"?"text":(x.type||"text");
  /* hint(值)＝標題右邊跟著欄位的值變的短字（例如日期是第幾週；ask 綁 input／change 更新，文字用 textContent 寫入） */
  return `<label>${x.hint?`<span class="fld-t">${esc(x.label)}<b class="fld-hint" data-hint="${x.name}">${esc(x.hint(x.value??"")||"")}</b></span>`:esc(x.label)}<input name="${x.name}" type="${t}" value="${esc(x.value??"")}" ${x.ph?`placeholder="${esc(x.ph)}"`:""} ${x.type==="url"?'inputmode="url"':""} ${t==="number"?'min="0" max="100"':""}></label>`;
}
/* 對話框開在哪裡：設定頁桌面版有右側面板時，一般表單畫在面板裡（非強制回應）；
   modal＝確認、輸入密碼這類要打斷操作的（沒有欄位，或只有密碼欄），一律跳出 */
const dlgHost=modal=>!modal&&typeof setPaneHost==="function"&&setPaneHost();   /* 會畫在哪個面板裡（沒有＝跳出） */
/* drop＝這次打開的表單被別的表單換掉時怎麼結束（ask 傳自己的 drop：拿 #dlg 關閉的值來結束）。
   上一個表單還沒送出結果就被換掉：還在淡出（已按確定、刪除…）＝先關完、照它第一次關閉的值結束；還開著＝returnValue 是空的，照取消（null）結束。
   之後清掉 returnValue：新表單不沿用上一個表單的「ok」（ui-10 審查：否則新表單被不帶值的 close 關掉時會被當成送出）。
   上一個表單晚到的 close 事件由 ask 的 onclose 擋掉（新表單已經開著），不會落到新表單上 */
function dlgOpen(modal,drop){
  const d=$("#dlg"),prev=d._drop;d._drop=drop||null;
  if(d._fadeEnd)d._fadeEnd();   /* 上一個面板表單還在淡出：先關完 */
  if(prev&&prev!==drop)prev(d.returnValue);
  d.returnValue="";
  const host=dlgHost(modal);
  if(host){d.classList.add("in-pane");if(d.parentNode!==host)host.append(d);d.show()}
  else{d.classList.remove("in-pane");if(d.parentNode!==document.body)document.body.append(d);d.showModal()}
}
/* 面板裡開著的表單當成取消收掉：離開那個面板時（nav.js 的 paneDismiss；account.js 的 acctPanel 疊一層或收掉時），表單不留在別的頁面。
   已經在淡出（按了確定、刪除…）＝第一次關閉的值算數：馬上關完、照那個值結束（確定就照確定送出，寫入可能在離開面板後才完成）。
   還開著＝先把這個 ask 同步照取消（null）結束（非同步 validate 還在等也不會再送出），
   再送 cancel（身分與專員、標籤這種整頁就是 #dlg 的自己攔下來，照「完成」處理），沒被攔就關掉 */
function dlgPaneCancel(){
  const d=$("#dlg");if(!d||!d.open||!d.classList.contains("in-pane"))return;
  if(d._fade){d._fadeEnd();d._drop?.(d.returnValue);return}
  d._drop?.(null);
  const ev=new Event("cancel",{cancelable:true});d.dispatchEvent(ev);if(!ev.defaultPrevented)d.close();
}
/* ask(標題, 欄位, 選項)：
   note＝標題下面的使用提示（一般文字，可以多行）；
   欄位的 hint(值)＝標題右邊跟著值變的短字（見 fieldHTML）；
   validate(值)＝按「確定」時先檢查，回傳錯誤文字就在視窗裡用紅字顯示、視窗不關（可以是 async）；回傳空值才關掉並回傳結果；
   en＝標題上面的英文小標（表 PANEL_EN 沒有時用）；ok＝主要按鈕的字（沒給＝確定）；cancel＝取消鈕的字（空字串＝不放）；body＝放在欄位前面的 HTML（呼叫端自己跳脫）；
   init(表單)＝畫好後呼叫一次（接欄位之間的連動）；focus＝開好後焦點放在哪（選擇器，false＝主要按鈕，手機不會一開就跳鍵盤；沒給＝第一個輸入框） */
function ask(title,fields,{danger,wide,alt,note,validate,en="",ok:okT="確定",cancel="取消",body="",init,focus}={}){
  return new Promise(res=>{
    const d=$("#dlg"),f=$("#dlgForm"),modal=!fields.length||fields.every(x=>x.type==="password"||x.type==="check");
    d.classList.toggle("wide",!!wide);
    f.innerHTML=panelHead(title,en||(dlgHost(modal)||fields.length?"":danger?"CONFIRM":"NOTICE"))   /* 標題＝區塊標題（英文小標＋標題）；跳出、沒有欄位的：確認刪除＝CONFIRM、只有訊息＝NOTICE */+(note?`<p class="dlg-note">${esc(note).replace(/\n/g,"<br>")}</p>`:"")+`<p class="dlg-err" role="alert" hidden></p>`+body+fields.map(fieldHTML).join("")
      +(!fields.length&&danger&&!body
        ?`<div class="dlg-actions"><button type="button" data-act="delete" class="danger-solid">${esc(danger)}</button><button type="button" data-act="cancel">取消</button></div>`
        :`<div class="dlg-actions"><button type="button" data-act="ok" class="primary">${esc(okT)}</button>${cancel?`<button type="button" data-act="cancel">${esc(cancel)}</button>`:""}${danger?`<button type="button" data-act="delete" class="danger-btn">${esc(danger)}</button>`:""}${alt?`<button type="button" data-act="alt" class="ghost alt-btn">${esc(alt)}</button>`:""}</div>`);
    /* 數字上下按鈕：按一下加減 1，數字往按的方向滾一下 */
    f.querySelectorAll(".stepper").forEach(st=>st.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>{
      const inp=st.querySelector("input"),n=st.querySelector(".stepper-n"),d=+b.dataset.step,v=Math.min(+st.dataset.max,Math.max(+st.dataset.min,(+inp.value||0)+d));
      if(v===+inp.value)return;inp.value=v;n.textContent=v;
      if(!reduceMotion())n.animate([{transform:`translateY(${d>0?60:-60}%)`,opacity:0},{transform:"none",opacity:1}],{duration:220,easing:"cubic-bezier(.2,.9,.25,1)"})}));
    fields.filter(x=>x.hint).forEach(x=>{const i=f.querySelector(`input[name="${x.name}"]`),h=f.querySelector(`[data-hint="${x.name}"]`);if(i&&h)i.oninput=i.onchange=()=>{h.textContent=x.hint(i.value)||""}});
    f.querySelectorAll("[data-sw]").forEach(b=>b.onclick=()=>{f.querySelectorAll("[data-sw]").forEach(x=>x.setAttribute("aria-pressed",x===b));f.querySelector("input[type=color]").value=b.dataset.sw});
    /* no form submission: works inside sandboxed previews too */
    const collect=()=>{const o={},fd=new FormData(f);fd.forEach((val,k)=>o[k]=f.querySelector(`textarea[name="${k}"]`)?String(val).replace(/\s+$/,""):String(val).trim());fields.filter(x=>x.type==="multi"||x.type==="labels").forEach(x=>o[x.name]=fd.getAll(x.name).map(String));return o};
    /* 按「確定」：有 validate 就先檢查，錯了在視窗裡顯示紅字（每次重新顯示時輕輕晃一下），游標回到第一個輸入框 */
    /* 送出的值在按「確定」、檢查通過的那一刻記下來（okv）：淡出中被換成別的表單時，#dlgForm 已經是新表單的欄位 */
    let busy=false,okv=null;
    const ok=async()=>{if(busy||done||d._fade)return;const o=collect();   /* 已經在淡出（按過確定、取消）：不再算一次 */
      if(validate){busy=true;let m;try{m=await validate(o)}finally{busy=false}
        if(done||d._drop!==drop||d._fade)return;   /* 檢查還在跑時這個表單已經結束或正在關（離開面板、取消、被別的表單換掉）：不送出、也不關掉別的表單 */
        if(m){Sfx.play("no");const e=f.querySelector(".dlg-err");e.textContent=m;e.hidden=false;if(!reduceMotion())e.animate([{transform:"translateX(-4px)"},{transform:"translateX(4px)"},{transform:"none"}],{duration:240,easing:"ease-out"});
          f.querySelector("input:not([type=hidden]):not([type=checkbox])")?.focus();return}}
      okv=o;d.close("ok")};
    f.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>b.dataset.act==="ok"?ok():d.close(b.dataset.act));
    f.onsubmit=ev=>{ev.preventDefault();if(!fields.length&&danger&&!body)d.close("delete");else ok()};
    f.onkeydown=ev=>{if(ev.key==="Enter"&&!ev.isComposing&&ev.target.tagName==="INPUT"&&ev.target.type!=="color"&&ev.target.type!=="checkbox"){ev.preventDefault();ok()}};
    /* drop(關閉的值)：照 #dlg 關閉的值結束（"ok"＝按確定時記下的值）；被換掉、離開面板時由 dlgOpen／dlgPaneCancel 呼叫 */
    let done=false;const fin=v=>{if(done)return;done=true;if(d._drop===drop)d._drop=null;res(v)},
      drop=rv=>fin(rv==="ok"?okv:rv==="delete"?"delete":rv==="alt"?"alt":null);
    d.onclose=()=>{if(d.open)return;   /* 上一個表單晚到的 close 事件（這個表單已經開著）：不算 */
      drop(d.returnValue)};
    if(init)init(f);
    dlgOpen(modal,drop);(focus===false?f.querySelector('[data-act="ok"]'):focus?f.querySelector(focus):f.querySelector("textarea")||f.querySelector("input"))?.focus();
  });
}
const markerFields=(m,it)=>[
  {name:"text",label:"註記文字",value:m.text||""},
  {name:"stage",label:"對應階段（選填）",type:"select",value:m.stage||"",options:[["","（不指定）"],...[...new Set([...it.tags,...(m.stage?[m.stage]:[])])].map(t=>[t,t])]},
  {name:"date",label:hasDates(it)?"日期（決定在時程條與甘特圖上的位置）":"日期（選填，填了也會顯示在甘特圖）",type:"date",value:m.date||today()},
  ...(hasDates(it)?[]:[{name:"at",label:"位置（時程條上的 %；議題填了開始／結束日後改照日期放）",type:"number",value:m.at}]),
  {name:"pos",label:"文字放在",type:"select",value:m.pos||"up",options:[["up","時程條上方"],["down","時程條下方"]]}];
/* 有期間的議題：位置跟著日期走；沒有日期就照 % */
const applyMarker=(m,v,it)=>{Object.assign(m,{text:v.text||m.text,stage:v.stage||"",date:v.date||"",pos:v.pos,color:v.color||m.color});
  m.at=hasDates(it)&&m.date?schedPct(it,m.date):clamp(Math.round(+(v.at??m.at)||0));return m};
async function editMarker(it,mk){
  const v=await ask("編輯註記",markerFields(mk,it),{danger:"刪除註記"});
  if(v==="delete")it.markers=it.markers.filter(x=>x!==mk);else if(v)applyMarker(mk,v,it);if(v)changed();
}

/* 即時回報的時間標記：只填日期＝一個日子；加時刻＝具體時間；填了結束＝一段期間 */
const parseHM=s=>{s=String(s||"").trim().replace(/[：.．]/g,":");if(!s)return "";const m=s.match(/^(\d{1,2})(?::?(\d{2}))?$/);if(!m||+m[1]>23||+(m[2]||0)>59)return null;return pad(+m[1])+":"+pad(+(m[2]||0))};
/* 時間標記的欄位（名稱、日期、時刻、結束日期、結束時刻）→ start／end；有錯回傳 msg（即時回報的逐欄編輯用） */
function evTimeParts({label,sd,st,ed,et}){
  const hs=parseHM(st),he=parseHM(et);
  if(!label)return {msg:"請填這個時間是什麼"};
  if(!sd)return {msg:"請選日期"};
  if(hs===null||he===null)return {msg:"時刻請用 14:00 這種格式"};
  const e2=ed||(he?sd:"");
  const start=sd+(hs?"T"+hs:""),end=e2?e2+(he?"T"+he:""):"";
  if(end&&(end.slice(0,10)<start.slice(0,10)||(hs&&he&&end<start)))return {msg:"結束要晚於開始"};
  return {start,end:!end||end===start||(e2===sd&&!he)?"":end};
}

/* ---------- 時間膠囊（2026-12-07，DievE：進度、秘書處、對話框的選時間跟即時回報卡的時間頁同一套） ----------
   日期一顆膠囊（「12/10 週四」，不是今年加年份）、時刻一顆（時：分兩段）；沒有值＝虛線「--/--」「--:--」，點了先填一個預設值（日期＝今天或前一個日期欄的隔天、時刻＝現在取到 5 分鐘或前一個時刻＋1 小時）。
   點一段＝叫出系統的月曆或錶盤（tsPickNative，跟時間頁共用）；滑鼠滾輪、手指按住上下滑＝一格一格調（日期 1 天、時 1 小時、分 5 分鐘），調的時候畫面不動（wheel／touch 在 live.js 的「時間膠囊的滾輪與上下滑」段，跟時間頁同一份）。
   值存在膠囊旁邊的隱藏欄（attr＝它的 name 或 data-e），表單照舊讀 .value；改了會對隱藏欄發 change（對話框的 hint 跟著更新）。
   tsHTML({kind:"date"|"time",attr:'data-e="start"',value,label,clear（可以清掉）,cls（外框多帶的 class）}) */
const TE_WD="日一二三四五六";
const teDay=d=>d?`${+d.slice(5,7)}/${+d.slice(8,10)} 週${TE_WD[pd(d).getDay()]}`:"";
const tsDay=d=>(d.slice(0,4)!==today().slice(0,4)?d.slice(0,4)+"/":"")+teDay(d);
function tsPills(kind,v,label,clear){
  const x=clear?`<button type="button" class="te-cx" data-tsclr aria-label="清除${esc(label)}">${ico("close","solo")}</button>`:"";
  const sg=(k,t,l)=>`<button type="button" class="sg num" data-sg="${k}" data-own-gesture aria-label="${esc(l)}">${esc(t)}</button>`;
  if(!v)return `<button type="button" class="te-pl dsh num" data-tsset aria-label="${esc(label)}">${kind==="date"?"--/--":"--:--"}</button>`;
  return kind==="date"?`<span class="te-pl">${sg("d",tsDay(v),label)}${x}</span>`
    :`<span class="te-pl">${sg("h",v.slice(0,2),label+"（時）")}:${sg("m",v.slice(3,5),label+"（分）")}${x}</span>`;
}
const tsHTML=x=>`<span class="ts-f${x.cls?" "+x.cls:""}" data-tsk="${x.kind}" data-tsl="${esc(x.label)}"${x.clear?" data-tsc":""}><input type="hidden" ${x.attr} value="${esc(x.value||"")}"><span class="ts-v">${tsPills(x.kind,x.value||"",x.label,x.clear)}</span></span>`;
const tsInp=f=>f.querySelector("input[type=hidden]");
const tsOff=f=>(f.closest(".evf-ed,form")||f).querySelectorAll(".ts-f .sg.on").forEach(x=>x.classList.remove("on"));   /* 同一個表單裡一次只選一段 */
/* 寫回隱藏欄、只換這一組的膠囊（不重畫整張卡片）；k＝剛調的那一段（重畫後保持選取） */
function tsSet(f,v,k){const i=tsInp(f);f.classList.remove("bad");if(i.value===v)return;i.value=v;
  f.querySelector(".ts-v").innerHTML=tsPills(f.dataset.tsk,v,f.dataset.tsl,f.hasAttribute("data-tsc"));
  i.dispatchEvent(new Event("change",{bubbles:true}));
  const sg=k&&f.querySelector(`.sg[data-sg="${k}"]`);if(sg){tsOff(f);sg.classList.add("on");sg.focus({preventScroll:true})}}
/* 同一組欄位裡前一個同種類、有值的欄（結束日的預設＝開始日，結束時刻＝開始時刻＋1 小時） */
const tsPrev=f=>{const all=[...(f.closest(".evf-when,form,.evf-ed")||document).querySelectorAll(`.ts-f[data-tsk="${f.dataset.tsk}"]`)];return all.slice(0,all.indexOf(f)).reverse().map(tsInp).find(i=>i.value)};
function tsDefault(f){const p=tsPrev(f);
  if(f.dataset.tsk==="date")return p?addDays(p.value,1):today();
  if(p)return pad(Math.min(23,+p.value.slice(0,2)+1))+":"+p.value.slice(3,5);
  const d=new Date(),m=Math.round(d.getMinutes()/5)*5;return pad((d.getHours()+(m===60?1:0))%24)+":"+pad(m%60)}
/* 一格：日期 ±1 天、時 ±1（0～23 循環）、分 ±5（取到 5 分鐘、0～55 循環） */
function tsTick(f,k,dir){const v=tsInp(f).value;if(!v)return;
  if(k==="d")tsSet(f,addDays(v,dir),k);
  else{let [h,m]=v.split(":").map(Number);if(k==="h")h=(h+dir+24)%24;else m=(Math.round(m/5)*5+5*dir+60)%60;tsSet(f,pad(h)+":"+pad(m),k)}
  if(typeof Sfx!=="undefined")Sfx.play("roll");
  const el=f.querySelector(".sg.on");if(el&&!reduceMotion())el.animate([{transform:`translateY(${dir>0?8:-8}px)`,opacity:.2},{transform:"none",opacity:1}],{duration:MO.fast,easing:MO.out})}
/* 叫出系統的月曆（date）或錶盤（time）：在 sg 下面放一個看不見的原生欄位、showPicker；選好呼叫 done(值)。不支援 showPicker 的瀏覽器回傳 false（照舊用滾輪、方向鍵） */
function tsPickNative(sg,type,cur,done){
  if(typeof HTMLInputElement.prototype.showPicker!=="function")return false;
  document.querySelectorAll(".te-pk").forEach(x=>x.remove());
  const inp=document.createElement("input"),r=sg.getBoundingClientRect();
  inp.type=type;inp.className="te-pk";inp.tabIndex=-1;inp.setAttribute("aria-hidden","true");inp.value=cur||"";inp.style.left=r.left+"px";inp.style.top=r.bottom+"px";
  const gone=()=>{clearTimeout(inp._t);inp.remove()};inp._t=setTimeout(gone,120000);
  inp.addEventListener("cancel",gone);
  inp.addEventListener("change",()=>{const v=inp.value;gone();if(v)done(v)});
  (sg.closest("dialog[open]")||document.body).append(inp);   /* 開著的對話框是最上層：放在裡面選擇器才叫得出來 */
  try{inp.showPicker()}catch(_){gone();return false}
  return true;
}
document.addEventListener("click",e=>{const t=e.target;if(!t.closest)return;const f=t.closest(".ts-f");if(!f)return;
  if(t.closest("[data-tsclr]")){e.preventDefault();tsSet(f,"");return}
  if(t.closest("[data-tsset]")){e.preventDefault();tsSet(f,tsDefault(f),f.dataset.tsk==="date"?"d":"h");return}
  const sg=t.closest(".sg[data-sg]");if(!sg)return;e.preventDefault();
  tsOff(f);sg.classList.add("on");sg.focus({preventScroll:true});
  if(typeof lvDragAt!=="undefined"&&performance.now()-lvDragAt<500)return;   /* 剛用手指上下滑過：放開那一下不算點 */
  tsPickNative(sg,f.dataset.tsk,tsInp(f).value,v=>tsSet(f,v,sg.dataset.sg))});
/* 鍵盤：選到一段時上下鍵調整 */
document.addEventListener("keydown",e=>{const sg=e.target.closest&&e.target.closest(".ts-f .sg[data-sg]");if(!sg||(e.key!=="ArrowUp"&&e.key!=="ArrowDown"))return;e.preventDefault();e.stopPropagation();tsTick(sg.closest(".ts-f"),sg.dataset.sg,e.key==="ArrowUp"?1:-1)},true);

/* ---------- 自製下拉選單：外觀在每個瀏覽器都一樣 ---------- */
/* x＝{name,value,options:[[值,文字,右邊的小字（可省）]],cls（外框多帶的 class）,aria（沒有欄位標題時給按鈕的 aria-label）}；選了會在隱藏的 input 觸發 change */
function cselHTML(x){const cur=x.options.find(o=>o[0]===x.value)||x.options[0]||["",""];
  return `<div class="csel${x.cls?" "+x.cls:""}"><input type="hidden" name="${esc(x.name)}" value="${esc(cur[0])}"><button type="button" class="csel-btn" aria-haspopup="listbox" aria-expanded="false"${x.aria?` aria-label="${esc(x.aria)}"`:""}><span class="csel-v">${esc(cur[1])}</span><svg class="csel-chev" viewBox="0 0 12 8" width="11" height="7" aria-hidden="true"><path d="M1.5 1.5 6 6l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="csel-list" role="listbox" hidden>${x.options.map(([v,t,s])=>`<button type="button" role="option" class="csel-opt" data-v="${esc(v)}" aria-selected="${v===cur[0]}">${s?`<span class="csel-t">${esc(t)}</span><small class="num">${esc(s)}</small>`:esc(t)}</button>`).join("")}</div></div>`}
function cselClose(c,focus){
  const l=c.querySelector(".csel-list"),b=c.querySelector(".csel-btn");if(!c.classList.contains("open"))return;
  c.classList.remove("open");b.setAttribute("aria-expanded","false");
  const done=()=>{if(!c.classList.contains("open")){l.hidden=true;c.classList.remove("up")}};
  if(reduceMotion())done();else l.animate([{opacity:1,transform:"none"},{opacity:0,transform:`translateY(${c.classList.contains("up")?6:-6}px) scale(.98)`}],{duration:140,easing:"cubic-bezier(.4,0,1,1)"}).onfinish=done;
  if(focus)b.focus();
}
function cselOpen(c){
  document.querySelectorAll(".csel.open").forEach(o=>o!==c&&cselClose(o));
  const l=c.querySelector(".csel-list"),b=c.querySelector(".csel-btn");
  l.hidden=false;c.classList.add("open");c.classList.remove("up");b.setAttribute("aria-expanded","true");
  const r=l.getBoundingClientRect();if(r.bottom>innerHeight-12&&b.getBoundingClientRect().top>r.height+20)c.classList.add("up");
  if(!reduceMotion())l.animate([{opacity:0,transform:`translateY(${c.classList.contains("up")?8:-8}px) scale(.97)`},{opacity:1,transform:"none"}],{duration:240,easing:"cubic-bezier(.2,.9,.25,1.1)"});
  (l.querySelector('[aria-selected="true"]')||l.querySelector(".csel-opt")).focus({preventScroll:true});
}
document.addEventListener("click",e=>{
  const t=e.target;if(!t.closest)return;
  const b=t.closest(".csel-btn");if(b){const c=b.closest(".csel");c.classList.contains("open")?cselClose(c):cselOpen(c);return}
  const o=t.closest(".csel-opt");if(o){const c=o.closest(".csel");const inp=c.querySelector("input"),chg=inp.value!==o.dataset.v;inp.value=o.dataset.v;c.querySelector(".csel-v").textContent=(o.querySelector(".csel-t")||o).textContent;if(chg)inp.dispatchEvent(new Event("change",{bubbles:true}));c.querySelectorAll(".csel-opt").forEach(x=>x.setAttribute("aria-selected",x===o));cselClose(c,true);return}
  document.querySelectorAll(".csel.open").forEach(c=>{if(!c.contains(t))cselClose(c)});
});
document.addEventListener("keydown",e=>{
  const c=document.querySelector(".csel.open");
  if(!c){const b=e.target.closest&&e.target.closest(".csel-btn");if(b&&(e.key==="ArrowDown"||e.key==="ArrowUp")){e.preventDefault();cselOpen(b.closest(".csel"))}return}
  const os=[...c.querySelectorAll(".csel-opt")],i=os.indexOf(document.activeElement);
  if(e.key==="Escape"){e.preventDefault();e.stopPropagation();cselClose(c,true)}
  else if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();os[(i+(e.key==="ArrowDown"?1:os.length-1)+os.length)%os.length].focus()}
  else if(e.key==="Tab")cselClose(c);
},true);

/* ---------- 對話視窗：開關都有過渡（外觀與進退場動畫在 board.css「對話框與下拉選單」段） ---------- */
(function(){
  const d=$("#dlg");if(!d)return;
  d.addEventListener("cancel",e=>{if(e.isTrusted)Sfx.play("no")});   /* Esc＝取消（設定子頁返回送的 cancel 不是使用者按的，那一下由返回自己響） */
  const nativeClose=HTMLDialogElement.prototype.close;
  d.close=function(v){
    if(!this.open)return;
    if(this._fade)return this._fadeEnd();   /* 已經在淡出（面板裡的表單按了確定、取消…）又被關：馬上關完，第一次關閉的值算數（後來不帶值或帶別的值都不改） */
    if(v==="ok"||v==="alt")Sfx.play("ok");else if(v==="cancel"||v==="delete")Sfx.play("no");   /* 確定＝確認音；取消、刪除＝否定音（其他程式關掉 #dlg 時不帶 v，不響） */
    if(this.classList.contains("in-pane")){
      /* 右側面板裡的表單：先在原地淡出、往右滑一點再關，避免內容一關就整片消失（面板接著自己收起）。
         淡出中又要打開（例如時間格式錯了重問）時，dlgOpen 會先把這次關完 */
      if(reduceMotion())return nativeClose.call(this,v);
      const a=this._fade=this.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateX(18px)"}],{duration:MO.fast+40,easing:MO.in,fill:"forwards"});
      this._fadeEnd=()=>{a.onfinish=null;a.cancel();this._fade=null;this._fadeEnd=null;nativeClose.call(this,v)};
      a.onfinish=this._fadeEnd;return;
    }
    if(reduceMotion())return nativeClose.call(this,v);
    const r=this.getBoundingClientRect(),g=this.cloneNode(true);
    g.removeAttribute("id");g.querySelectorAll("[id]").forEach(x=>x.removeAttribute("id"));
    this.querySelectorAll("input,textarea,select").forEach((x,i)=>{const y=g.querySelectorAll("input,textarea,select")[i];if(y&&x.type!=="password")y.value=x.value});
    g.classList.add("dlg-ghost");g.setAttribute("aria-hidden","true");g.removeAttribute("open");   /* 分身不算開著的視窗：返回鍵、Esc、存檔後要不要重畫都是看有沒有 dialog[open] */
    Object.assign(g.style,{position:"fixed",left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px",margin:"0",zIndex:"2147483000"});
    const bd=document.createElement("div");bd.className="dlg-ghost-bd";
    (document.fullscreenElement||document.body).append(bd,g);
    nativeClose.call(this,v);
    /* 分身的退場寫在 board.css（.dlg-ghost 的 dlgOut）；播完拿掉，動畫沒跑（分頁在背景）也在 600ms 後拿掉 */
    g.addEventListener("animationend",e=>{if(e.target===g)g.remove()});setTimeout(()=>g.remove(),600);
    bd.animate([{opacity:1},{opacity:0}],{duration:220,fill:"forwards"}).onfinish=()=>bd.remove();
  };
})();
