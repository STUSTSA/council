/* 核心｜使用說明（主頁設定層的「使用說明」，打開的是看板設定的同一頁，nav.js 的 setShared；DESIGN.md「設定頁」的「使用說明」）
   一項教學一頁：上面是一塊縮小的示範畫面（.gd-stage），先自動播一次操作（一顆手指點給你看），按「開始練習」後同一塊畫面換成自己動手。
   - 示範與練習是同一份假畫面、同一份假資料（每一項的 init()）：示範＝程式照 demo 的步驟去點、打字、拖曳；練習＝使用者自己來。
   - 假資料只活在這一頁的變數裡：不讀也不寫 state、Firestore、localStorage，離開這一頁就沒了。
   - 畫面用 morphTo 原位更新；所有文字經 esc()。外框沿用帳號面板（account.js 的 acctPanel）：桌面在設定右側面板、手機在子頁，
     左上「上一頁」、系統返回一次退一層（教學 → 教學清單 → 設定）。
   - 減少動態時不自動播，直接進練習。
   新增一項教學：在 GUIDE 加一筆 {k, ic, t, steps, init, html, act, input?, drag?, tasks, demo}。
   drag＝{sel, hold, tf, drop, to, out, move?}：move(dx,dy,el) 在拖動中每次移動時呼叫（點名教學用來亮起手指下的那一格，寫在 el.dataset.pick），放開後 data-pick 會被清掉。 */
const gdDay=n=>{const d=new Date();d.setDate(d.getDate()+n);return d};
const gdMD=n=>{const d=gdDay(n);return `${d.getMonth()+1}/${d.getDate()}`};
const gdBar=(t,{back,bell,n}={})=>`<div class="gd-bar">${back?`<button type="button" class="gd-ib" data-gd="back" aria-label="上一頁">${ico("back","solo")}</button>`:""}<b>${esc(t)}</b>${bell?`<button type="button" class="gd-ib gd-bell" data-gd="bell" aria-label="通知">${ico("bell","solo")}${n?`<span class="gd-n num">${n}</span>`:""}</button>`:""}</div>`;
const gdCps=list=>`<div class="gd-cps">${list.map(([t,st])=>`<span class="gd-cp" data-st="${esc(st)}"><i class="gd-dot"></i><b>${esc(t)}</b></span>`).join("")}</div>`;
const GD_BOARD=[["社團博覽會場地","ok"],["校車時刻調整","stall"],["期中問卷","ok"]];
/* 底部分頁（真的看板的順序：即時回報｜完成紀錄｜進度｜行事曆）：on＝目前這一頁，go＝這一步能點的那一個（data-gd="tab-分頁"） */
const gdTabs=(on,go)=>`<div class="gd-tabs">${[["live","即時回報","live"],["done","完成紀錄","done"],["progress","進度","progress"],["cal","行事曆","calendar"]].map(([k,t,ic])=>`<button type="button" class="gd-tab${k===on?" on":""}"${k===go?` data-gd="tab-${k}"`:""} aria-label="${t}">${ico(ic,"solo")}</button>`).join("")}</div>`;
/* 行事曆分頁最上面的今日／明日兩張：hot＝這一項教學要點的那一張（是按鈕，另一張淡掉） */
const gdDays=(hot,nToday)=>`<div class="gd-view" data-key="calp">${gdBar("行事曆")}<div class="gd-ncs gd-nds">${
  [["today","TODAY","今日",nToday],["tmr","TOMORROW","明日",1]]
    .map(([k,en,t,n])=>`<${k===hot?`button type="button" data-gd="${k}"`:"span"} class="gd-nc${k===hot?" hot":""}"><small>${en}</small><b>${t}</b><span class="num">${n}</span></${k===hot?"button":"span"}>`).join("")}</div>${gdTabs("cal")}</div>`;
const gdBoard=n=>`<div class="gd-view" data-key="board">${gdBar("即時回報",{bell:true,n})}${gdCps(GD_BOARD)}</div>`;

const GUIDE=[
  /* 1 即時回報卡片：新增、編輯、完成、刪除 */
  {k:"live",ic:"live",t:"即時回報卡片",
    steps:["新增：按右下角的 ＋，選時間、清單或文字，幫卡片取名。","編輯：點卡片的內容直接改，按上一頁或點外面就存好。","完成：事情做完了，長按卡片拖到右上角，卡片移到完成紀錄（寫完內容不用按完成，按上一頁或點外面就存好）。","刪除：打開卡片按「刪除」，或長按卡片拖到左上角，確認後永久刪除。"],
    init:()=>({cards:[{id:"a",name:"社團博覽會場地",note:"已送出場地申請",st:"ok"},{id:"b",name:"校車時刻調整",note:"等總務處回覆",st:"stall"},{id:"c",name:"期中問卷",note:"",st:"ok"}],open:"",fab:false,ask:"",seq:0,snap:"",msg:"",did:{}}),
    html(s){
      const c=s.cards.find(x=>x.id===s.open),q=s.cards.find(x=>x.id===s.ask);
      if(c)return `<div class="gd-view gd-card" data-key="card"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="close" aria-label="上一頁">${ico("back","solo")}</button><input class="gd-name" data-gdin="name" value="${esc(c.name)}" maxlength="30" placeholder="名稱" aria-label="名稱" autocomplete="off"></div>
        <textarea class="gd-note" data-gdin="note" rows="5" maxlength="200" placeholder="寫下進度" aria-label="內容">${esc(c.note)}</textarea>
        ${c.fresh?"":`<div class="gd-acts gd-end" data-key="ca"><button type="button" class="icon danger" data-gd="c-del">刪除</button></div>`}${s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:""}</div>`;
      return `<div class="gd-view" data-key="list">${gdBar("即時回報")}<i class="gd-zone gd-zdel" aria-hidden="true">刪除</i><i class="gd-zone gd-zok" aria-hidden="true">完成</i>
        <div class="gd-cps">${s.cards.map(x=>`<button type="button" class="gd-cp" data-gd="open" data-key="${esc(x.id)}" data-st="${esc(x.st)}"><i class="gd-dot"></i><b>${esc(x.name)}</b></button>`).join("")}</div>
        ${s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:""}
        ${s.fab?`<div class="gd-fabopts" data-key="fo">${[["clock","時間"],["box","清單"],["text","文字"]].map(([ic,t])=>`<button type="button" class="gd-fo" data-gd="add" data-k="${ic}">${ico(ic,"solo")}<span>${t}</span></button>`).join("")}</div>`:""}
        <button type="button" class="gd-fab${s.fab?" on":""}" data-gd="fab" aria-label="新增即時回報">${ico("plus","solo")}</button>
        ${q?`<div class="gd-ask" data-key="ask" role="alertdialog" aria-label="刪除確認"><div><b>${q.name.trim()?`刪除「${esc(q.name.trim())}」？`:"刪除這張卡片？"}</b><p><button type="button" data-gd="ask-no">取消</button><button type="button" class="danger" data-gd="ask-yes">刪除</button></p></div></div>`:""}</div>`;
    },
    act(s,a,el){
      const id=el&&el.dataset.key,c=s.cards.find(x=>x.id===s.open);s.msg="";
      if(a==="fab")s.fab=!s.fab;
      else if(a==="add"){const n={id:"n"+(++s.seq),name:"",note:"",st:"ok",fresh:true};s.cards.unshift(n);s.open=n.id;s.fab=false;s.snap="";return "name"}
      else if(a==="open"){const x=s.cards.find(y=>y.id===id);if(!x)return;s.open=id;s.fab=false;s.snap=x.name+"\n"+x.note}
      else if(a==="close"&&c){
        if(!c.name.trim()){if(c.note.trim()){s.msg="請填名稱";return "name"}s.cards=s.cards.filter(x=>x!==c);s.open="";return}   /* 新增後什麼都沒填的卡片不留（跟真的看板一樣） */
        if(c.fresh){c.fresh=false;s.did.add=true;s.msg="已儲存"}else if(c.name+"\n"+c.note!==s.snap){s.did.edit=true;s.msg="已儲存"}
        s.open="";
      }
      else if(a==="c-del"&&c){s.open="";s.ask=c.id}   /* 卡片上的「刪除」鈕：跟拖到左上角同一個結果 */
      else if(a==="drop-ok"){s.cards=s.cards.filter(x=>x.id!==id);s.did.ok=true;s.msg="已移到完成紀錄"}
      else if(a==="drop-del")s.ask=id;
      else if(a==="ask-no")s.ask="";
      else if(a==="ask-yes"){s.cards=s.cards.filter(x=>x.id!==s.ask);s.ask="";s.did.del=true;s.msg="已刪除"}
    },
    input(s,k,v){const c=s.cards.find(x=>x.id===s.open);if(c&&(k==="name"||k==="note"))c[k]=v},
    /* 長按（滑鼠拖 6px）後拖到角落：右上＝完成、左上＝刪除；沒拖到角落就彈回 */
    drag:{sel:".gd-cp[data-gd]",hold:true,
      tf:(dx,dy)=>`translate(${dx}px,${dy}px) scale(1.04)`,
      drop(dx,dy,el,box){const r=el.getBoundingClientRect(),b=box.getBoundingClientRect(),x=r.left+r.width/2-b.left,y=r.top+r.height/2-b.top;
        return y>96?"":x>b.width*.62?"drop-ok":x<b.width*.38?"drop-del":""},
      to(a,el,box){const r=el.getBoundingClientRect(),b=box.getBoundingClientRect(),cx=r.left+r.width/2-b.left,cy=r.top+r.height/2-b.top;return [(a==="drop-ok"?b.width*.8:b.width*.2)-cx,52-cy]},
      out:(a,dx,dy)=>a==="drop-ok"?`translate(${dx+40}px,${dy-30}px) scale(.2)`:""},
    tasks:[["按右下角的 ＋ 選一種，幫新卡片取名，再按左上的上一頁",s=>s.did.add],["點一張卡片改一下內容，再按上一頁",s=>s.did.edit],["把一張卡片完成：長按卡片，拖到右上角",s=>s.did.ok],["把一張卡片刪除：點開按「刪除」，或長按拖到左上角",s=>s.did.del]],
    demo:[{do:"tap",on:"[data-gd=fab]",say:"按右下角的 ＋ 新增"},{do:"tap",on:"[data-k=text]",say:"選要先放哪一種內容"},{do:"type",on:"[data-gdin=name]",text:"迎新茶會",say:"幫卡片取名"},{do:"tap",on:"[data-gd=close]",say:"按上一頁就存好"},
      {do:"tap",on:".gd-cp:nth-child(3)",say:"點卡片就能編輯"},{do:"type",on:"[data-gdin=note]",text:"，已排上議程",say:"直接改內容"},{do:"tap",on:"[data-gd=close]",say:"按上一頁就存好"},
      {do:"drag",on:".gd-cp:nth-child(4)",to:"drop-ok",say:"事情做完了：長按卡片拖到右上角＝完成"},{do:"drag",on:".gd-cp:nth-child(2)",to:"drop-del",say:"長按拖到左上角＝刪除"},{do:"tap",on:"[data-gd=ask-yes]",say:"確認後才會刪除"}]},

  /* 2 進度（活動部叫專案）：新增、看詳情、改階段 */
  {k:"prog",ic:"progress",t:"進度與專案",
    steps:["進度放要追好幾週的長期目標（議題），例如爭取一項政策、籌備一場活動；當天的小事放即時回報。","新增：到「進度」分頁按「＋ 議題」，取名、填起訖日期，時程條就會照日期往前走。","點一列看詳情；按「編輯」可以改階段與目前進度，改完按「完成」。","活動部的這一頁叫「專案」，一個活動一個專案，用法一樣；填了日期的專案會出現在行事曆的「活動」，主頁也看得到（見「活動專案」）。"],
    stages:["收案","處理中","待回覆","結案"],
    init:()=>({view:"gantt",issues:[{id:"i1",title:"宿舍門禁時間",pct:62,stage:1,note:"已送提案給學務處"},{id:"i2",title:"校園飲水機汰換",pct:28,stage:2,note:"等總務處報價"}],open:"",edit:false,seq:0,msg:"",did:{}}),
    html(s){
      const x=s.issues.find(i=>i.id===s.open);
      if(!x)return `<div class="gd-view" data-key="gantt"><div class="gd-bar"><b>進度</b><button type="button" class="primary gd-new" data-gd="new">${ico("plus","solo")}議題</button></div>
        <div class="gd-rows">${s.issues.map(i=>`<button type="button" class="gd-row" data-gd="open" data-key="${esc(i.id)}"><b>${esc(i.title)}</b><span class="gd-track"><i style="width:${+i.pct}%"></i></span></button>`).join("")}</div>
        ${s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:""}</div>`;
      return `<div class="gd-view gd-card" data-key="issue"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="close" aria-label="上一頁">${ico("back","solo")}</button>
          ${x.fresh?`<input class="gd-name" data-gdin="title" value="${esc(x.title)}" maxlength="30" placeholder="議題名稱" aria-label="議題名稱" autocomplete="off">`:`<b>${esc(x.title)}</b><button type="button" class="icon" data-gd="edit">${s.edit?"完成":"編輯"}</button>`}</div>
        <small class="gd-sub num">${gdMD(-20)} – ${gdMD(70)}・時程 ${+x.pct}%</small>
        <div class="gd-stages${s.edit?" ed":""}">${this.stages.map((t,n)=>`<button type="button" class="gd-st${n===x.stage?" on":""}" data-gd="stage" data-n="${n}">${t}</button>`).join("")}</div>
        <span class="gd-track big"><i style="width:${+x.pct}%"></i></span>
        ${s.edit?`<textarea class="gd-note" data-gdin="note" rows="3" maxlength="200" placeholder="目前進度" aria-label="目前進度">${esc(x.note)}</textarea>`:`<p class="gd-box"><small>目前進度</small>${esc(x.note)||"還沒寫"}</p>`}
        ${s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:""}</div>`;
    },
    act(s,a,el){
      const x=s.issues.find(i=>i.id===s.open);s.msg="";
      if(a==="new"){const n={id:"n"+(++s.seq),title:"",pct:0,stage:0,note:"",fresh:true};s.issues.push(n);s.open=n.id;s.edit=false;return "title"}
      else if(a==="open"){s.open=el.dataset.key;s.edit=false;s.did.open=true}
      else if(a==="close"&&x){
        if(x.fresh){if(!x.title.trim()){s.issues=s.issues.filter(i=>i!==x);s.open="";return}x.fresh=false;s.did.add=true;s.msg="已新增"}
        s.open="";s.edit=false}
      else if(a==="edit"&&x){if(s.edit&&s.snap!==x.stage+x.note){s.did.edit=true;s.msg="已儲存"}s.snap=x.stage+x.note;s.edit=!s.edit}
      else if(a==="stage"&&x&&s.edit)x.stage=+el.dataset.n;
    },
    input(s,k,v){const x=s.issues.find(i=>i.id===s.open);if(x&&(k==="title"||k==="note"))x[k]=v},
    tasks:[["按「＋ 議題」，取個名字，再按左上的上一頁",s=>s.did.add],["點一列，看它的詳情",s=>s.did.open],["按「編輯」，換一個階段，再按「完成」",s=>s.did.edit]],
    demo:[{do:"tap",on:"[data-gd=new]",say:"按「＋ 議題」新增"},{do:"type",on:"[data-gdin=title]",text:"學餐價格調查",say:"取個名字"},{do:"tap",on:"[data-gd=close]",say:"按上一頁就存好"},
      {do:"tap",on:".gd-row:nth-child(1)",say:"點一列看詳情"},{do:"tap",on:"[data-gd=edit]",say:"按「編輯」"},{do:"tap",on:".gd-st:nth-child(3)",say:"換階段"},{do:"tap",on:"[data-gd=edit]",say:"改完按「完成」"}]},

  /* 3 通知裡看過期的事：通知頁就是清點，卡片堆右滑完成、左滑改期 */
  {k:"overdue",ic:"bell",t:"看過期的事",
    steps:["按右上角的鈴鐺，進通知頁，裡面就是清點。鈴鐺上的紅色數字就是過期幾件。","已過期的事會疊成一疊卡片，下面是本週到期的事。","最上面那張往右滑＝完成，往左滑＝改期。","卡片下面也有「改期」「完成」兩顆按鈕，滑鼠和鍵盤也能用。"],
    init:()=>({view:"board",pile:[{id:"p1",name:"送出場地申請表",from:"社團博覽會場地",d:gdMD(-4)},{id:"p2",name:"回覆總務處",from:"校車時刻調整",d:gdMD(-3)},{id:"p3",name:"問卷題目定稿",from:"期中問卷",d:gdMD(-1)}],msg:"",did:{}}),
    html(s){
      if(s.view==="board")return gdBoard(s.pile.length);
      return `<div class="gd-view" data-key="check">${gdBar("清點",{back:true})}<small class="gd-late">已過期</small>
        ${s.pile.length?`<div class="gd-pile">${s.pile.slice(0,3).map((x,i)=>`<div class="gd-pc${i?"":" top"}" data-key="${esc(x.id)}" style="--i:${i}"><small class="num">${esc(x.d)}</small><b>${esc(x.name)}</b><span>${esc(x.from)}</span></div>`).reverse().join("")}</div>
          <div class="gd-pbtns"><button type="button" class="icon" data-gd="p-later">改期</button><span class="num">剩 ${s.pile.length} 張</span><button type="button" class="icon" data-gd="p-ok">完成</button></div>`
          :`<p class="gd-none" data-key="none">過期的事都處理完了</p>`}
        ${s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:""}</div>`;
    },
    act(s,a){
      const top=s.pile[0];s.msg="";
      if(a==="bell"){s.view="check";s.did.bell=true}
      else if(a==="back")s.view="board";
      else if((a==="p-ok"||a==="p-later")&&top){s.pile.shift();if(a==="p-ok"){s.did.ok=true;s.msg=`已完成「${top.name}」`}else{s.did.later=true;s.msg="改期：實際使用時會打開那張卡片的時間頁"}}
    },
    drag:{sel:".gd-pc.top",hold:false,
      tf:dx=>`translateX(${dx}px) rotate(${(dx/18).toFixed(2)}deg)`,
      drop:(dx,dy,el)=>Math.abs(dx)<el.offsetWidth*.3?"":dx>0?"p-ok":"p-later",
      to:(a,el)=>[(a==="p-ok"?1:-1)*el.offsetWidth*.45,0],
      out:(a,dx)=>`translateX(${dx>0?460:-460}px) rotate(${dx>0?22:-22}deg)`},
    tasks:[["按右上角的鈴鐺",s=>s.did.bell],["把最上面那張往右滑（完成）",s=>s.did.ok],["再把一張往左滑（改期）",s=>s.did.later]],
    demo:[{do:"tap",on:"[data-gd=bell]",say:"按右上角的鈴鐺，進清點"},{do:"drag",on:".gd-pc.top",to:"p-ok",say:"往右滑＝完成"},{do:"drag",on:".gd-pc.top",to:"p-later",say:"往左滑＝改期"}]},

  /* 4 今天要處理的事：行事曆分頁的「今日」卡片 → 今日層 */
  {k:"today",ic:"calendar",t:"看今天要處理的事",
    steps:["按工具列的「行事曆」。","最上面「今日」卡片寫今天最該先看的一件事，右下角是今天總共幾件。","點「今日」卡片，放大成今天的完整清單，照時間排好。","看完按右上角的關閉；旁邊「明日」卡片是明天的，點了行事曆跳到明天。"],
    init:()=>({view:"board",did:{}}),
    items:()=>[["09:00","交週報給秘書處","每週回報"],["12:10","行政會議","學生會辦公室"],["到 "+gdMD(2),"問卷題目定稿","期中問卷"]],
    html(s){
      if(s.view==="board")return `<div class="gd-view" data-key="board">${gdBar("即時回報")}${gdCps(GD_BOARD)}${gdTabs("live","cal")}</div>`;
      if(s.view==="calp")return gdDays("today",3);
      const d=gdDay(0),it=this.items();
      return `<div class="gd-view gd-today" data-key="today"><button type="button" class="gd-ib" data-gd="shut" aria-label="關閉">${ico("close","solo")}</button>
        <span class="gd-big num">${d.getDate()}</span><b>今日</b><small>${d.getMonth()+1} 月・週${"日一二三四五六"[d.getDay()]}</small>
        <h4>本來就要做<span class="num">${it.length}</span></h4><ol>${it.map(([w,t,sub],i)=>`<li style="--i:${i}"><span class="num">${esc(w)}</span><span><b>${esc(t)}</b><small>${esc(sub)}</small></span></li>`).join("")}</ol></div>`;
    },
    act(s,a){
      if(a==="tab-cal"){s.view="calp";s.did.tab=true}
      else if(a==="today"){s.view="today";s.did.open=true}
      else if(a==="shut"){s.view="calp";s.did.shut=true}
    },
    tasks:[["按工具列的「行事曆」",s=>s.did.tab],["點「今日」那張卡片",s=>s.did.open],["看完按右上角的關閉",s=>s.did.shut]],
    demo:[{do:"tap",on:"[data-gd=tab-cal]",say:"按工具列的「行事曆」"},{do:"tap",on:"[data-gd=today]",say:"點「今日」卡片"},{do:"wait",ms:2200,say:"今天要做的事照時間排好"},{do:"tap",on:"[data-gd=shut]",say:"看完按關閉"}]},

  /* 5 完成紀錄：記了什麼、怎麼看 */
  {k:"done",ic:"done",t:"完成紀錄",
    steps:["完成紀錄是自動記的：即時回報拖到右上角完成、議題結案，就會搬到這裡，不用另外登記。","按下面第二個分頁進完成紀錄，一週一張卡，最新的一週在最上面。","點一週，看那一週完成了哪些事與每週報告；再點一項看當時的內容。電腦版左邊是一週一張的卡、右邊是點到的那一週。","記下來的有：名稱、完成時間、當時寫的內容與負責的人。"],
    init:()=>({view:"board",open:"",did:{}}),
    items:()=>[["d1","迎新茶會",gdMD(-1),"場地、餐點都確認完成"],["d2","校車時刻調整",gdMD(-2),"總務處同意加開一班"],["d3","宿舍門禁時間（議題結案）",gdMD(-4),"門禁延後到 12 點"]],
    html(s){
      if(s.view==="board")return `<div class="gd-view" data-key="board">${gdBar("即時回報")}${gdCps(GD_BOARD)}${gdTabs("live","done")}</div>`;
      if(s.view==="weeks")return `<div class="gd-view" data-key="weeks">${gdBar("完成紀錄")}<div class="gd-ncs gd-wks">${[["第 14 週",0,3],["第 13 週",-7,5],["第 12 週",-14,2]].map(([t,d,n],i)=>
        `<${i?"span":'button type="button" data-gd="week"'} class="gd-nc"><small>${gdMD(d-6)} – ${gdMD(d)}</small><b>${t}</b><span class="num">${n}</span></${i?"span":"button"}>`).join("")}</div>${gdTabs("done")}</div>`;
      return `<div class="gd-view" data-key="week">${gdBar("第 14 週",{back:true})}<div class="gd-cps">${this.items().map(([id,t,d,note])=>
        `<button type="button" class="gd-cp gd-dn${s.open===id?" open":""}" data-gd="item" data-key="${id}"><b>${esc(t)}</b><small class="num">${esc(d)}</small>${s.open===id?`<span class="gd-dnote" data-key="n${id}">${esc(note)}</span>`:""}</button>`).join("")}</div></div>`;
    },
    act(s,a,el){
      if(a==="tab-done"){s.view="weeks";s.did.tab=true}
      else if(a==="week"){s.view="week";s.did.week=true}
      else if(a==="back"){s.view="weeks";s.open=""}
      else if(a==="item"){s.open=s.open===el.dataset.key?"":el.dataset.key;s.did.item=true}
    },
    tasks:[["按下面第二個分頁（完成紀錄）",s=>s.did.tab],["點最上面那一週的卡",s=>s.did.week],["點一項，看當時記了什麼",s=>s.did.item]],
    demo:[{do:"tap",on:"[data-gd=tab-done]",say:"按第二個分頁"},{do:"tap",on:"[data-gd=week]",say:"一週一張卡，點最上面那一週"},{do:"tap",on:".gd-dn:nth-child(1)",say:"點一項看當時的內容"},{do:"tap",on:".gd-dn:nth-child(3)",say:"議題結案也記在這裡"}]},

  /* 6 每週報告（2026-12-13 起，DievE：「智障都看的懂的介面」）：即時回報最上面一張卡、系統整理好的兩個清單（這週做完的事、要在會議上說的事）＋每一項的開關、
     「自己改一份」（存了就交這份）、「換回系統版本」；上面一顆秘書處批閱狀態（還沒送出／秘書處還沒看／秘書處已閱） */
  {k:"weekly",ic:"doc",t:"每週報告",
    steps:["每週報告是系統幫你整理好的，不用自己寫：即時回報最上面那張「這週的每週報告」，一句話告訴你好了沒；點它就看到這週的報告。","報告分兩個清單：「這週做完的事」（完成的卡片、這週勾起來的清單項目）和「要在會議上說的事」（按了「報告」的卡片）。每一項右邊有開關，關掉就不放進報告，不用回卡片裡改。","想自己改字：按「自己改一份」，改完按「儲存」，秘書處拿到的就是你改的這份；想回到系統整理的，按「換回系統版本」。","最上面寫著秘書處看過了沒：「還沒送出」「秘書處還沒看」「秘書處已閱」。秘書處開會時會自動拿到這份報告，「複製文字」可以貼到別處。"],
    init:()=>({view:"board",items:[["題目定稿",false],["發給各班代表",false]],skip:{},rep:true,draft:"",man:"",msg:"",did:{}}),
    /* 交給秘書處的正式格式（「複製文字」、自己改一份的底稿）：照目前的假資料當場排 */
    text(s){const t=s.items.filter(x=>x[1]).map(x=>x[0]),q=t.length===1?[["3. 期中問卷："+t[0],1]]:t.length?[["3. 期中問卷",1],...t.map((x,i)=>[`　(${i+1}) ${x}`,1])]:[];
      const done=[["1. 迎新茶會"],...(s.skip.bus?[]:[["2. 校車時刻調整"]]),...q];
      return [["權益部"],["（一）完成事項"],...done,...(s.rep?[["（二）週例行政工作回報"],["說 明：本週行政工作相關執行狀況如下："],["1. 社團博覽會場地"]]:[])]},
    html(s){
      const msg=s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:"";
      const st=`<span class="wr-st" data-st="wait">秘書處還沒看</span>`;
      if(s.view==="board")return `<div class="gd-view" data-key="board">${gdBar("即時回報")}
        <button type="button" class="gd-rep gd-wrl" data-gd="wr" data-key="wr"><span class="gd-wrh"><b>這週的每週報告</b>${st}</span><small>整理好了，秘書處開會時會自動拿到</small></button>
        <div class="gd-cps">${[["a","社團博覽會場地","ok",1],["b","校車時刻調整","stall"],["c","期中問卷","ok"]].map(([id,t,st,rep])=>
        `<${id==="c"?'button type="button" data-gd="open"':"span"} class="gd-cp" data-key="${id}" data-st="${st}"><i class="gd-dot"></i><b>${esc(t)}</b>${rep?`<em class="gd-rpt">報告</em>`:""}</${id==="c"?"button":"span"}>`).join("")}</div>${msg}</div>`;
      if(s.view==="card")return `<div class="gd-view gd-card" data-key="card"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="close" aria-label="上一頁">${ico("back","solo")}</button><b>期中問卷</b></div>
        <div class="gd-chk">${s.items.map(([t,on],i)=>`<button type="button" class="gd-ck${on?" on":""}" data-gd="tick" data-n="${i}" data-key="k${i}" aria-pressed="${on}"><i aria-hidden="true">${ico("check","solo")}</i><span>${esc(t)}</span></button>`).join("")}</div>${msg}</div>`;
      if(s.view==="edit")return `<div class="gd-view gd-card" data-key="edit"><div class="gd-bar"><b>自己改一份每週報告</b></div>
        <textarea class="gd-note" data-gdin="wtext" rows="9" maxlength="600" aria-label="內容">${esc(s.draft)}</textarea>
        <div class="gd-acts gd-end"><button type="button" data-gd="e-no">取消</button><button type="button" class="primary" data-gd="e-ok">儲存</button></div></div>`;
      /* 一項＝名稱（勾起來的行接在下面小字）＋右邊開關；關掉的變淡 */
      const sw=(k,on)=>`<button type="button" class="sw${on?" on":""}" role="switch" aria-checked="${on}" data-gd="sw" data-n="${k}"><i></i></button>`;
      const li=(k,t,sub,on)=>`<li class="gd-wli${on?"":" off"}" data-key="li-${k}"><span><b>${esc(t)}</b>${sub?`<small>${esc(sub)}</small>`:""}</span>${sw(k,on)}</li>`;
      const tk=s.items.filter(x=>x[1]).map(x=>x[0]);
      const done=[li("tea","迎新茶會","",!s.skip.tea),li("bus","校車時刻調整","",!s.skip.bus),...(tk.length?[li("q","期中問卷",tk.join("、"),!s.skip.q)]:[])];
      const use=`<em class="gd-autotag">交給秘書處的是這份</em>`;
      return `<div class="gd-view" data-key="week">${gdBar("每週報告",{back:true})}<div class="gd-wtop" data-key="st">${st}</div>
        ${s.man?`<div class="gd-rep gd-own" data-key="own"><b>你改過的版本</b>${use}<button type="button" class="icon" data-gd="auto">換回系統版本</button></div>`:""}
        <div class="gd-wsys" data-key="sys"><div class="gd-wsh"><b>系統幫你整理好的</b>${s.man?"":use}</div>
          <h4 class="gd-wh">這週做完的事</h4><ul class="gd-wl">${done.join("")}</ul>
          <h4 class="gd-wh">要在會議上說的事</h4><ul class="gd-wl">${li("expo","社團博覽會場地","",s.rep)}</ul></div>
        <div class="gd-acts" data-key="ra"><button type="button" class="icon" data-gd="copy">複製文字</button>${s.man?"":`<button type="button" class="icon" data-gd="edit">${ico("edit")}自己改一份</button>`}</div>
        ${msg}</div>`;
    },
    act(s,a,el){
      s.msg="";
      if(a==="open"){s.view="card"}
      else if(a==="tick"){const it=s.items[+el.dataset.n];if(!it)return;it[1]=!it[1];if(it[1]){s.did.tick=true;s.msg="勾好了，每週報告已經跟著更新"}}
      else if(a==="close"){s.view="board";if(s.did.tick)s.did.back=true}
      else if(a==="wr"){s.view="week";if(s.did.tick)s.did.see=true}
      else if(a==="back"){s.view="board"}
      else if(a==="sw"){const k=el.dataset.n;if(k==="expo"){s.rep=!s.rep;s.msg=s.rep?"放回報告了":"這一項不在會議上說"}else{s.skip[k]=!s.skip[k];s.msg=s.skip[k]?"這一項不放進報告":"放回報告了";if(k==="bus"&&s.skip.bus)s.did.skip=true}}
      else if(a==="copy")s.msg="已複製（練習不會真的複製）";
      else if(a==="edit"){s.draft=this.text(s).map(x=>x[0]).join("\n");s.view="edit";return "wtext"}
      else if(a==="e-no")s.view="week";
      else if(a==="e-ok"){s.man=s.draft.trim()?s.draft:"（空白）";s.view="week";s.did.edit=true;s.msg="已儲存，秘書處拿到的是你改的這份"}
      else if(a==="auto"){s.man="";s.did.auto=true;s.msg="換回系統版本了"}
    },
    input(s,k,v){if(k==="wtext")s.draft=v},
    tasks:[["點「期中問卷」，勾一個項目，再按上一頁",s=>s.did.back],["點最上面那張「這週的每週報告」：剛勾的已經在「這週做完的事」",s=>s.did.see],["把「校車時刻調整」右邊的開關關掉",s=>s.did.skip],["按「自己改一份」，改一個字再按「儲存」",s=>s.did.edit],["按「換回系統版本」",s=>s.did.auto]],
    demo:[{do:"tap",on:".gd-cp:nth-child(3)",say:"點一張有清單的卡片"},{do:"tap",on:".gd-ck:nth-child(1)",say:"做完一項就勾一項"},{do:"tap",on:"[data-gd=close]",say:"按上一頁"},
      {do:"tap",on:"[data-gd=wr]",say:"最上面這張就是這週的每週報告"},{do:"wait",ms:2000,say:"剛勾的已經在「這週做完的事」，不用自己寫"},
      {do:"tap",on:"[data-key=li-bus] .sw",say:"不想放進報告：把開關關掉"},{do:"wait",ms:1200,say:"上面寫著秘書處看過了沒"},
      {do:"tap",on:"[data-gd=edit]",say:"想自己改字：按「自己改一份」"},{do:"type",on:"[data-gdin=wtext]",text:"\n3. 補充：下週發放",say:"直接加字"},{do:"tap",on:"[data-gd=e-ok]",say:"按「儲存」，秘書處拿到的就是這份"},{do:"tap",on:"[data-gd=auto]",say:"想回到系統整理的，按「換回系統版本」"}]},

  /* 7 工作報告：設定 → 工作報告 → 選期間 → 預覽 → 存成 PDF */
  {k:"report",ic:"download",t:"產生工作報告",
    steps:["到設定按「工作報告」（要有這個部門的編輯權限才有這一列）。","選期間的開始與結束，預設是開學日到今天。","出現白紙預覽：封面、目錄、各章都自動排好，紙上的字可以直接改，「＋ 章節」可以加一章。","按「存成 PDF」，在列印畫面選「另存為 PDF」。預覽裡改的字不會存回系統。"],
    init:()=>({view:"set",msg:"",did:{}}),
    html(s){
      if(s.view==="set")return `<div class="gd-view" data-key="set">${gdBar("設定")}<div class="gd-cps">${[["doc","工作報告",1],["history","編輯紀錄"],["tag","標籤"],["home","帳號與共用設定在主頁"]].map(([ic,t,hot])=>
        `<${hot?'button type="button" data-gd="rpt"':"span"} class="gd-cp gd-srow">${ico(ic,"solo")}<b>${t}</b></${hot?"button":"span"}>`).join("")}</div></div>`;
      if(s.view==="form")return `<div class="gd-view" data-key="form">${gdBar("匯出工作報告",{back:true})}<p class="gd-box"><small>期間開始</small><span class="num">${gdMD(-75)}</span></p><p class="gd-box"><small>期間結束</small><span class="num">${gdMD(0)}</span></p>
        <div class="gd-acts gd-end"><button type="button" class="primary" data-gd="go">確定</button></div></div>`;
      return `<div class="gd-view" data-key="paper"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="back" aria-label="關閉">${ico("close","solo")}</button><b>預覽</b><button type="button" class="icon" data-gd="chap">＋ 章節</button><button type="button" class="primary icon" data-gd="pdf">存成 PDF</button></div>
        <div class="gd-paper"><small>STUDENT RIGHTS</small><b>權益部 工作報告</b><span class="num">${gdMD(-75)} – ${gdMD(0)}</span><i></i><span>一、本期摘要</span><span>二、議題處理情形</span><span>三、工作檢討與下期規劃</span>${s.did.chap?`<span data-key="c4">四、新的章節</span>`:""}</div>
        ${s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:""}</div>`;
    },
    act(s,a){
      s.msg="";
      if(a==="rpt"){s.view="form";s.did.rpt=true}
      else if(a==="go"){s.view="paper";s.did.go=true}
      else if(a==="back")s.view=s.view==="paper"?"form":"set";
      else if(a==="chap"){s.did.chap=true;s.msg="加了一章"}
      else if(a==="pdf"){s.did.pdf=true;s.msg="實際使用時會開列印，選「另存為 PDF」"}
    },
    tasks:[["在設定裡按「工作報告」",s=>s.did.rpt],["期間不用改，按「確定」",s=>s.did.go],["按「存成 PDF」",s=>s.did.pdf]],
    demo:[{do:"tap",on:"[data-gd=rpt]",say:"設定裡按「工作報告」"},{do:"tap",on:"[data-gd=go]",say:"選好期間按「確定」"},{do:"wait",ms:1500,say:"白紙預覽，字可以直接改"},{do:"tap",on:"[data-gd=chap]",say:"「＋ 章節」加一章"},{do:"tap",on:"[data-gd=pdf]",say:"按「存成 PDF」"}]},

  /* 8 清單與「報告」標記：卡片裡的核取行、開會要報告的卡片 */
  {k:"check",ic:"check",t:"清單與會議報告",
    steps:["新增卡片時選「清單」，每一行前面有一個框；做完一項就勾一項，整張卡片不用急著完成。","這七天勾起來的項目，會自動列進每週報告的「完成事項」。","開會要講的卡片：打開後按右上的「報告」，卡片排到最上面、右邊出現紅字「報告」，每週報告會列進去。","「報告」標記每週三自動失效；下週還要報告就再按一次。"],
    init:()=>({cards:[{id:"a",name:"社團博覽會場地",st:"ok",rep:false,items:[["送出場地申請表",true],["確認攤位數量",false],["借桌椅",false]]},{id:"b",name:"校車時刻調整",st:"stall",rep:false,items:[["回覆總務處",false]]},{id:"c",name:"期中問卷",st:"ok",rep:false,items:[["題目定稿",false],["發給各班代表",false]]}],open:"",msg:"",did:{}}),
    html(s){
      const c=s.cards.find(x=>x.id===s.open);
      if(c)return `<div class="gd-view gd-card" data-key="card"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="close" aria-label="上一頁">${ico("back","solo")}</button><b>${esc(c.name)}</b><button type="button" class="icon gd-rp${c.rep?" on":""}" data-gd="rep" aria-pressed="${c.rep}">報告</button></div>
        <div class="gd-chk">${c.items.map(([t,on],i)=>`<button type="button" class="gd-ck${on?" on":""}" data-gd="tick" data-n="${i}" data-key="k${i}" aria-pressed="${on}"><i aria-hidden="true">${ico("check","solo")}</i><span>${esc(t)}</span></button>`).join("")}</div>
        ${s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:""}</div>`;
      return `<div class="gd-view" data-key="list">${gdBar("即時回報")}
        <div class="gd-cps">${[...s.cards.filter(x=>x.rep),...s.cards.filter(x=>!x.rep)].map(x=>`<button type="button" class="gd-cp" data-gd="open" data-key="${esc(x.id)}" data-st="${esc(x.st)}"><i class="gd-dot"></i><b>${esc(x.name)}</b>${x.rep?`<em class="gd-rpt">報告</em>`:""}</button>`).join("")}</div>
        ${s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:""}</div>`;
    },
    act(s,a,el){
      const c=s.cards.find(x=>x.id===s.open);s.msg="";
      if(a==="open"){s.open=el.dataset.key;s.did.open=true}
      else if(a==="tick"&&c){const it=c.items[+el.dataset.n];if(!it)return;it[1]=!it[1];if(it[1]){s.did.tick=true;s.msg="勾好了，每週報告的完成事項會自動列進去"}}
      else if(a==="rep"&&c){c.rep=!c.rep;if(c.rep){s.did.rep=true;s.msg="已標成會議要報告"}}
      else if(a==="close"&&c){s.open="";if(s.did.rep)s.did.back=true}
    },
    tasks:[["點一張卡片打開",s=>s.did.open],["勾一個還沒做完的項目",s=>s.did.tick],["按右上的「報告」",s=>s.did.rep],["按左上的上一頁，看卡片排到最上面",s=>s.did.back]],
    demo:[{do:"tap",on:".gd-cp:nth-child(3)",say:"點一張卡片打開"},{do:"tap",on:".gd-ck:nth-child(1)",say:"做完一項就勾一項"},{do:"tap",on:"[data-gd=rep]",say:"開會要講的，按「報告」"},{do:"tap",on:"[data-gd=close]",say:"按上一頁"},{do:"wait",ms:1800,say:"排到最上面，右邊有紅字「報告」"}]},

  /* 9 行事曆與撞期分析：工具列的「行事曆」→ 點一天 → 撞期分析（勾好幾個部門或專員） */
  {k:"cal",ic:"both",t:"行事曆與撞期分析",
    steps:["按工具列的「行事曆」（要先登入）。月曆上有小點的日子有事，點那一天，下面列出當天的事。","卡片裡有寫日期的時間行，才會出現在行事曆；上面的切換可以改看會長室、活動、會議與其他部門。可以編輯的人在那一天下面按「+ 新增行程」，打名稱與時間就記下來。","撞期分析與約時間：按行事曆標題右邊的雙圈圓鈕，勾要一起看的部門或專員，可以勾好幾個；有短條的日子＝勾的對象在同一個時段都排了事。","點有短條的那一天，看撞期的是幾點到幾點、撞到哪幾件事，下面還有大家都有空的時段。"],
    parties:[["events","活動部"],["sec","秘書處"],["m1","王小明"]],
    evs:{1:[["14:00","行政會議"]],3:[["10:00","場地會勘"],["18:30","幹部會議"]],8:[["整天","社團博覽會"]]},
    hits:{events:{3:["18:30 – 20:00","幹部會議","活動部：攤位分配"]},sec:{1:["14:00 – 15:00","行政會議","秘書處：會議記錄整理"]},m1:{3:["10:00 – 11:00","場地會勘","王小明：社課"]}},
    free:{1:"08:00 – 14:00、15:00 – 22:00",3:"08:00 – 10:00、11:00 – 18:30、20:00 – 22:00"},
    init:()=>({view:"board",day:-1,find:false,pick:[],did:{}}),
    html(s){
      if(s.view==="board")return `<div class="gd-view" data-key="board">${gdBar("即時回報")}${gdCps(GD_BOARD)}${gdTabs("live","cal")}</div>`;
      const d=s.day>=0?gdDay(s.day):null,hitOn=i=>s.pick.some(k=>this.hits[k]&&this.hits[k][i]);
      const mark=i=>s.find?(hitOn(i)?`<i class="bar"></i>`:""):this.evs[i]?`<i></i>`:"";
      const hs=d?s.pick.map(k=>this.hits[k]&&this.hits[k][s.day]).filter(Boolean):[];
      const body=!d?"":s.find?(!s.pick.length?`<p class="gd-box" data-key="pick"><small>${gdMD(s.day)}</small>再勾一個對象</p>`
          :`<p class="gd-box" data-key="hit"><small>${gdMD(s.day)}・撞期 ${hs.length}</small>${hs.map(([w,a,b])=>`<span><span class="num">${esc(w)}</span>　${esc(a)}／${esc(b)}</span>`).join("")||"這一天沒有撞期"}${this.free[s.day]?`<small>大家都有空　<span class="num">${esc(this.free[s.day])}</span></small>`:""}</p>`)
        :`<p class="gd-box" data-key="day"><small>${gdMD(s.day)}・週${"日一二三四五六"[d.getDay()]}</small>${(this.evs[s.day]||[]).map(([w,t])=>`<span><span class="num">${esc(w)}</span>　${esc(t)}</span>`).join("")||"沒有安排"}</p>`;
      return `<div class="gd-view" data-key="cal"><div class="gd-bar"><b>行事曆</b><button type="button" class="gd-ib gd-find${s.find?" on":""}" data-gd="find" aria-pressed="${s.find}" aria-label="撞期分析與約時間">${ico("both","solo")}</button></div>
        ${s.find?`<div class="gd-chips" data-key="chips"><span class="gd-chip on">權益部</span>${this.parties.map(([k,t])=>`<button type="button" class="gd-chip${s.pick.includes(k)?" on":""}" data-gd="dept" data-k="${k}" aria-pressed="${s.pick.includes(k)}">${t}</button>`).join("")}</div>`:""}
        <div class="gd-mon">${[...Array(14)].map((_,i)=>`<button type="button" class="gd-day${s.day===i?" on":""}" data-gd="day" data-n="${i}" data-key="d${i}"><span class="num">${gdDay(i).getDate()}</span>${mark(i)}</button>`).join("")}</div>
        ${body}</div>`;
    },
    act(s,a,el){
      if(a==="tab-cal"){s.view="cal";s.did.tab=true}
      else if(a==="day"){s.day=+el.dataset.n;if(!s.find&&this.evs[s.day])s.did.day=true;if(s.find&&s.pick.some(k=>this.hits[k][s.day]))s.did.hit=true}
      else if(a==="find"){s.find=!s.find;s.pick=[];s.day=-1;if(s.find)s.did.find=true}
      else if(a==="dept"){const k=el.dataset.k;s.pick=s.pick.includes(k)?s.pick.filter(x=>x!==k):[...s.pick,k];s.day=-1;if(s.pick.length)s.did.dept=true}
    },
    tasks:[["按工具列的「行事曆」",s=>s.did.tab],["點一個有小點的日子",s=>s.did.day],["按右上的雙圈圓鈕（撞期分析）",s=>s.did.find],["再勾一個部門或專員",s=>s.did.dept],["點有短條的那一天",s=>s.did.hit]],
    demo:[{do:"tap",on:"[data-gd=tab-cal]",say:"按工具列的「行事曆」"},{do:"tap",on:"[data-n='3']",say:"有小點的日子有事，點一下"},{do:"wait",ms:1400,say:"下面列出當天的事"},
      {do:"tap",on:"[data-gd=find]",say:"撞期分析：按右上的雙圈圓鈕"},{do:"tap",on:"[data-k=events]",say:"勾要一起看的部門"},{do:"tap",on:"[data-k=m1]",say:"專員也可以一起勾"},{do:"tap",on:"[data-n='3']",say:"有短條＝同一個時段撞期"},{do:"wait",ms:1800,say:"看撞到哪幾件事、大家什麼時候有空"}]},

  /* 10 登入與申請編輯權限：設定 → 用 Google 登入 → 申請編輯權限 → 等審核 */
  {k:"join",ic:"people",t:"登入與申請編輯權限",
    steps:["不登入也能看卡片、進度、完成紀錄與每週報告；要新增或修改，或要看通知與行事曆，就要先登入。","按設定鍵（手機在右下角、電腦在左邊），再按「用 Google 登入」，選自己的 Google 帳號。從 LINE、Instagram 點進來的，要先改用瀏覽器開啟。","登入後設定最上面有「申請編輯權限」：選部門與位階（部員、次長、部長）送出。","部員、次長由部長審核，部長由總管理員審核；通過後重新整理就能編輯。拿到邀請 QR 的人，掃了就直接加入。"],
    depts:["權益部","活動部","秘書處"],ranks:["部員","次長","部長"],
    init:()=>({view:"gate",dept:"",rank:"",sent:false,msg:"",did:{}}),
    html(s){
      const pick=(k,list)=>`<div class="gd-chips">${list.map(t=>`<button type="button" class="gd-chip${s[k]===t?" on":""}" data-gd="${k}" data-k="${t}" aria-pressed="${s[k]===t}">${t}</button>`).join("")}</div>`;
      if(s.view==="gate")return `<div class="gd-view" data-key="gate">${gdBar("設定")}<div class="gd-gate">${ico("people","solo")}<b>未登入</b><button type="button" class="primary" data-gd="login">用 Google 登入</button></div></div>`;
      if(s.view==="form")return `<div class="gd-view" data-key="form">${gdBar("申請編輯權限",{back:true})}<small class="gd-sub">部門</small>${pick("dept",this.depts)}<small class="gd-sub">位階</small>${pick("rank",this.ranks)}
        <div class="gd-acts gd-end"><button type="button" class="primary" data-gd="send">確定</button></div>${s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:""}</div>`;
      return `<div class="gd-view" data-key="set">${gdBar("設定")}${s.sent?`<p class="gd-box" data-key="wait"><small>帳號</small>申請已送出，等待${esc(s.dept)}${s.rank==="部長"?"總管理員":"部長"}審核。審核完成後重新整理就能編輯。</p>`:""}
        <div class="gd-cps">${[...(s.sent?[]:[["edit","申請編輯權限",1]]),["refresh","強制刷新"],["home","帳號與共用設定在主頁"]].map(([ic,t,hot])=>`<${hot?'button type="button" data-gd="apply"':"span"} class="gd-cp gd-srow" data-key="r${ic}">${ico(ic,"solo")}<b>${t}</b></${hot?"button":"span"}>`).join("")}</div></div>`;
    },
    act(s,a,el){
      s.msg="";
      if(a==="login"){s.view="set";s.did.login=true}
      else if(a==="apply"){s.view="form";s.did.apply=true}
      else if(a==="back")s.view="set";
      else if(a==="dept"||a==="rank"){s[a]=el.dataset.k;if(s.dept&&s.rank)s.did.pick=true}
      else if(a==="send"){if(!s.dept||!s.rank){s.msg="請先選部門與位階";return}s.sent=true;s.view="set";s.did.send=true}
    },
    tasks:[["按「用 Google 登入」（練習不會真的登入）",s=>s.did.login],["按「申請編輯權限」",s=>s.did.apply],["選一個部門和一個位階",s=>s.did.pick],["按「確定」送出",s=>s.did.send]],
    demo:[{do:"tap",on:"[data-gd=login]",say:"設定裡按「用 Google 登入」"},{do:"tap",on:"[data-gd=apply]",say:"登入後按「申請編輯權限」"},{do:"tap",on:"[data-gd=dept]",say:"選部門"},{do:"tap",on:"[data-gd=rank]",say:"選位階"},{do:"tap",on:"[data-gd=send]",say:"按「確定」送出"},{do:"wait",ms:2000,say:"等部長審核，通過後重新整理就能編輯"}]},
  /* 11 秘書處會議資料：長按工具列的完成紀錄或點完成紀錄頁最上面的切換鈕 →「會議資料」→ 打開就帶好各部門這一輪的週報；編輯欄的「刷新」再帶一次、存成 PDF、儲存 */
  {k:"agenda",ic:"doc",t:"秘書處會議資料",
    steps:["秘書處看板長按工具列的「完成紀錄」選「會議資料」，或到完成紀錄頁點最上面切換鈕的「會議資料」，再按「打開會議資料」打開這次行政會議的文件（要有秘書處的編輯權限）。","打開時，各部門這一輪的每週報告已經放進文件，不用自己貼；還沒交的部門，紙上會寫紅字「本週週報還沒交」。","部門後來才交或改了報告，按編輯欄上的「刷新」再帶一次最新的；已經改過字的部門會先問要不要換成最新的，選取消就保留你改的。紙上的字可以直接點著改。看完一個部門的報告，把編輯欄最上面的「秘書處已閱」打開，那個部門就看得到秘書處已經看過了。","按「存成 PDF」，在列印畫面選「另存為 PDF」就下載好了；文件改完記得按「儲存」。"],
    init:()=>({view:"tab",late:["財務部","公關部"],msg:"",did:{}}),
    secs:[["權益部",["（一）完成事項","1. 迎新茶會","（二）週例行政工作回報","1. 社團博覽會場地"]],["財務部",["（一）完成事項","1. 請款進度"]],["公關部",[]]],
    html(s){
      const msg=s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:"",n=this.secs.length-s.late.length;
      if(s.view==="tab")return `<div class="gd-view" data-key="tab">${gdBar("秘書處")}
        <button type="button" class="gd-rep" data-gd="doc"><small>會議資料</small><small>打開會議資料 →</small><b class="gd-wide">行政會議</b><small class="num gd-wide">${gdMD(1)}・各部門報告已帶入 ${n} 份</small></button>
        <p class="gd-box gd-dim"><small>點名</small>今天的點名</p></div>`;
      return `<div class="gd-view" data-key="doc"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="back" aria-label="關閉">${ico("close","solo")}</button><b>行政會議資料</b></div>
        <div class="gd-acts"><button type="button" class="icon" data-gd="pull">刷新</button><button type="button" class="icon" data-gd="pdf">存成 PDF</button><button type="button" class="primary icon" data-gd="save">儲存</button></div>
        <div class="gd-paper gd-agp">${this.secs.map(([d,ls])=>`<span class="gd-agh" data-key="h${esc(d)}">${esc(d)}</span>${s.late.includes(d)?`<em class="gd-late" data-key="l${esc(d)}">本週週報還沒交。</em>`:ls.map(t=>`<span>${esc(t)}</span>`).join("")}`).join("")}</div>${msg}</div>`;
    },
    act(s,a){
      s.msg="";
      if(a==="doc"){s.view="doc";s.did.doc=true}
      else if(a==="back")s.view="tab";
      else if(a==="pull"){const got=s.late.includes("財務部");s.late=s.late.filter(d=>d!=="財務部");s.did.pull=true;s.msg=(got?"已放進 1 個部門的週報":"沒有新的週報要放")+"；還沒交：公關部"}
      else if(a==="pdf"){s.did.pdf=true;s.msg="實際使用時會開列印，選「另存為 PDF」"}
      else if(a==="save"){s.did.save=true;s.msg="已儲存"}
    },
    tasks:[["按「打開會議資料」",s=>s.did.doc],["財務部剛交了報告：按「刷新」",s=>s.did.pull],["按「存成 PDF」",s=>s.did.pdf],["按「儲存」",s=>s.did.save]],
    demo:[{do:"tap",on:"[data-gd=doc]",say:"按「打開會議資料」"},{do:"wait",ms:2000,say:"各部門的每週報告已經放好；沒交的寫紅字"},{do:"tap",on:"[data-gd=pull]",say:"部門後來才交：按「刷新」再帶一次"},{do:"wait",ms:1400,say:"財務部的報告放進來了"},
      {do:"tap",on:"[data-gd=pdf]",say:"按「存成 PDF」下載"},{do:"tap",on:"[data-gd=save]",say:"改完按「儲存」"}]},

  /* 12 秘書處點名：點一下＝出席；長按跳出「出席｜請假｜缺席」滑過去放開；匯出 PDF 時才打標題；管理 → 名冊 → 上傳試算表 */
  {k:"attend",ic:"people",t:"秘書處點名",
    steps:["秘書處看板長按工具列的「完成紀錄」選「點名」，或到完成紀錄頁點最上面切換鈕的「點名」，打開就是今天的點名，不用先設定第幾次會議（只有秘書處的編輯者看得到）。","點一下名字＝出席，再點一下取消；長按名字會跳出「出席｜請假｜缺席」，手指滑到要的那一格再放開。","最上面是出席人數、請假、缺席。按「匯出 PDF」才在紙上打標題，再按「存成 PDF」。","右上「管理」：名冊可以上傳試算表（三欄：部門、職稱、姓名，匯入前會先預覽），也看得到出席統計與之前的點名。"],
    ppl:[["林昱辰","部長"],["陳柏叡","次長"],["張品妤","部員"],["黃苡安","部員"],["吳承恩","部員"]],
    lb:{present:"出席",leave:"請假",absent:"缺席"},
    init:()=>({view:"list",st:{},title:"",msg:"",did:{}}),
    html(s){
      const msg=s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:"",c=k=>Object.values(s.st).filter(v=>v===k).length;
      if(s.view==="list")return `<div class="gd-view" data-key="list"><div class="gd-bar"><b>點名</b><button type="button" class="icon" data-gd="menu">管理</button></div>
        <p class="gd-atn"><span class="num">${c("present")}</span>／${this.ppl.length} 出席<small>請假 ${c("leave")}　缺席 ${c("absent")}</small></p><small class="gd-sub">權益部</small>
        <div class="gd-ats">${this.ppl.map(([n,r],i)=>{const v=s.st[i]||"";return `<button type="button" class="gd-at" data-gd="at" data-n="${i}" data-key="p${i}" data-v="${v}"><b>${esc(n)}</b><small>${esc(r)}</small><span>${v?this.lb[v]:"還沒點"}</span>
          <i class="gd-atm" aria-hidden="true">${Object.entries(this.lb).map(([k,t])=>`<em data-k="${k}">${t}</em>`).join("")}</i></button>`}).join("")}</div>
        <div class="gd-acts gd-end"><button type="button" class="icon" data-gd="pdf">匯出 PDF</button></div>${msg}</div>`;
      if(s.view==="paper")return `<div class="gd-view" data-key="paper"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="back" aria-label="關閉">${ico("close","solo")}</button><b>預覽</b><button type="button" class="primary icon" data-gd="save">存成 PDF</button></div>
        <div class="gd-paper"><input class="gd-name" data-gdin="title" value="${esc(s.title)}" maxlength="30" placeholder="點一下打標題" aria-label="標題" autocomplete="off"><span class="num">${gdMD(0)}・出席 ${c("present")}／${this.ppl.length}</span><i></i>${this.ppl.map(([n],i)=>`<span>${esc(n)}　${s.st[i]?this.lb[s.st[i]]:"—"}</span>`).join("")}</div>${msg}</div>`;
      if(s.view==="menu")return `<div class="gd-view" data-key="menu">${gdBar("管理",{back:true})}<div class="gd-cps">${[["people","名冊",1],["progress","出席統計"],["history","之前的點名"],["doc","複製結果"]].map(([ic,t,hot])=>
        `<${hot?'button type="button" data-gd="roster"':"span"} class="gd-cp gd-srow">${ico(ic,"solo")}<b>${t}</b></${hot?"button":"span"}>`).join("")}</div></div>`;
      return `<div class="gd-view" data-key="roster">${gdBar("名冊",{back:true})}<div class="gd-acts"><button type="button" class="icon" data-gd="up">上傳試算表</button><button type="button" class="icon gd-dim">貼上名單</button><button type="button" class="icon gd-dim">+ 成員</button></div>
        <div class="gd-cps">${this.ppl.slice(0,3).map(([n,r])=>`<span class="gd-cp gd-srow"><b>${esc(n)}</b><small class="gd-sub">權益部・${esc(r)}</small></span>`).join("")}</div>${msg}</div>`;
    },
    /* 選到原本的狀態＝退回還沒點（跟真的一樣） */
    set(s,i,v){s.st[i]=s.st[i]===v?"":v},
    act(s,a,el){
      const i=el&&el.dataset.n;s.msg="";
      if(a==="at"){this.set(s,i,"present");if(s.st[i])s.did.tap=true}
      else if(a&&a.startsWith("at-")){const v=a.slice(3);this.set(s,i,v);if(v!=="present"&&s.st[i])s.did.hold=true;s.msg=s.st[i]?`${this.ppl[i][0]}：${this.lb[v]}`:"退回還沒點"}
      else if(a==="pdf"){s.view="paper";return "title"}
      else if(a==="save"){if(!s.title.trim()){s.msg="先在紙上打標題";return "title"}s.did.pdf=true;s.msg="實際使用時會開列印，選「另存為 PDF」"}
      else if(a==="menu")s.view="menu";
      else if(a==="roster")s.view="roster";
      else if(a==="up"){s.did.up=true;s.msg="實際使用時會選 .xlsx 或 .csv 檔，先預覽再匯入"}
      else if(a==="back")s.view=s.view==="roster"?"menu":"list";
    },
    input(s,k,v){if(k==="title")s.title=v},
    /* 長按（滑鼠拖 6px）後，手指往上滑到跳出來的三格之一放開；沒滑上去＝不改 */
    drag:{sel:".gd-at",hold:true,
      pick:(dx,dy)=>dy>-18?"":dx<-32?"present":dx>32?"absent":"leave",
      tf:()=>"scale(1.02)",
      move(dx,dy,el){el.dataset.pick=this.pick(dx,dy)},
      drop(dx,dy){const k=this.pick(dx,dy);return k?"at-"+k:""},
      to:a=>[{"at-present":-64,"at-leave":0,"at-absent":64}[a]||0,-48],
      out:()=>""},
    tasks:[["點一下一個名字（出席）",s=>s.did.tap],["長按一個名字，手指往上滑到「請假」或「缺席」再放開",s=>s.did.hold],["按「匯出 PDF」，在紙上打標題，再按「存成 PDF」",s=>s.did.pdf],["回到點名，按右上「管理」→「名冊」→「上傳試算表」",s=>s.did.up]],
    demo:[{do:"tap",on:".gd-at:nth-child(1)",say:"點一下＝出席"},{do:"tap",on:".gd-at:nth-child(3)",say:"再點一個"},{do:"drag",on:".gd-at:nth-child(2)",to:"at-leave",say:"長按，手指滑到「請假」放開"},{do:"drag",on:".gd-at:nth-child(4)",to:"at-absent",say:"滑到「缺席」＝缺席"},
      {do:"tap",on:"[data-gd=pdf]",say:"按「匯出 PDF」"},{do:"type",on:"[data-gdin=title]",text:"第 14 週行政會議",say:"這時才在紙上打標題"},{do:"tap",on:"[data-gd=save]",say:"按「存成 PDF」"},{do:"tap",on:"[data-gd=back]",say:"回到點名"},
      {do:"tap",on:"[data-gd=menu]",say:"右上「管理」"},{do:"tap",on:"[data-gd=roster]",say:"點「名冊」"},{do:"tap",on:"[data-gd=up]",say:"上傳試算表：部門、職稱、姓名三欄"}]},

  /* 13 活動專案：主頁切到「專案」→ 點專案進它自己的一頁 →「管理專案」新增（取名、挑圖示） */
  {k:"proj",ic:"flag",t:"活動專案",
    steps:["主頁最上面切到「專案」：進行中的專案排前面，小字是階段與倒數（D−12＝還有 12 天）；已結案的排後面、字比較淡。","點專案卡片，進這個專案自己的一頁：只有即時回報、完成紀錄與行事曆，在這裡新增的卡片自動歸在這個專案；通知的清點、行事曆的今日與明日只看這個專案。","新增或修改專案：點最後一張「管理專案」，到活動部的「專案」分頁按「＋ 專案」，填名稱與起訖日期，可以挑一個圖示，主頁的專案卡片會顯示。","活動結束後在專案裡按「結案」，專案頁就只能看不能改，主頁移到已結案。新增、修改、結案要有活動部的編輯權限。"],
    icos:["flag","calendar","people","cap","bell"],
    init:()=>({view:"home",seg:"dept",pj:[{id:"x",t:"聖誕點燈",tag:"執行　D−12",d:gdMD(12),ic:"flag"},{id:"y",t:"新生盃球類聯賽",tag:"規劃　D−35",d:gdMD(35),ic:"people"},{id:"z",t:"校慶園遊會",tag:"已結案",d:gdMD(-30),done:true}],cards:["場佈分工","燈飾採購"],fab:false,name:"",ic:"",open:false,seq:0,msg:"",did:{}}),
    html(s){
      const msg=s.msg?`<p class="gd-msg" data-key="msg">${esc(s.msg)}</p>`:"";
      if(s.view==="home")return `<div class="gd-view" data-key="home"><div class="gd-seg" role="tablist">${[["dept","部門"],["proj","專案"]].map(([k,t])=>`<button type="button" class="gd-chip${s.seg===k?" on":""}" data-gd="seg" data-k="${k}" role="tab" aria-selected="${s.seg===k}">${t}</button>`).join("")}</div>
        ${s.seg==="dept"?`<div class="gd-cps" data-key="depts">${["權益部","活動部","秘書處"].map(t=>`<span class="gd-cp gd-srow"><b>${t}</b></span>`).join("")}</div>`
          :`<div class="gd-pjs" data-key="pjs">${s.pj.map(p=>`<${p.done?"span":`button type="button" data-gd="go" data-key="${esc(p.id)}"`} class="gd-pj${p.done?" end":""}"><small>${esc(p.tag)}</small><b>${esc(p.t)}</b><span class="num">${esc(p.d)}</span>${p.ic?ico(p.ic,"solo"):""}</${p.done?"span":"button"}>`).join("")}
            <button type="button" class="gd-pj" data-gd="admin" data-key="adm"><small>活動部</small><b>管理專案</b>${ico("plus","solo")}</button></div>`}</div>`;
      if(s.view==="proj")return `<div class="gd-view" data-key="proj"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="home" aria-label="回主頁">${ico("home","solo")}</button>${ico("flag","solo")}<b class="gd-pjt"><small class="num">PROJECT　${gdMD(12)}　D−12</small>聖誕點燈</b></div>
        <div class="gd-cps">${s.cards.map(t=>`<span class="gd-cp"><i class="gd-dot"></i><b>${esc(t)}</b></span>`).join("")}</div>
        ${s.fab?`<div class="gd-fabopts" data-key="fo">${[["clock","時間"],["box","清單"],["text","文字"]].map(([ic,t])=>`<button type="button" class="gd-fo" data-gd="add">${ico(ic,"solo")}<span>${t}</span></button>`).join("")}</div>`:""}
        <button type="button" class="gd-fab${s.fab?" on":""}" data-gd="fab" aria-label="新增即時回報">${ico("plus","solo")}</button>${msg}</div>`;
      if(s.view==="card")return `<div class="gd-view gd-card" data-key="card"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="close" aria-label="上一頁">${ico("back","solo")}</button><input class="gd-name" data-gdin="name" value="${esc(s.name)}" maxlength="30" placeholder="名稱" aria-label="名稱" autocomplete="off"></div>
        <small class="gd-sub">在專案頁新增的卡片，自動歸在「聖誕點燈」</small>${msg}</div>`;
      if(s.view==="admin")return `<div class="gd-view" data-key="admin"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="back" aria-label="上一頁">${ico("back","solo")}</button><b>專案</b><button type="button" class="primary gd-new" data-gd="new">${ico("plus","solo")}專案</button></div>
        <div class="gd-rows">${s.pj.filter(p=>!p.done).map(p=>`<span class="gd-row"><b>${esc(p.t)}</b><span class="gd-track"><i style="width:${p.fresh?0:40}%"></i></span></span>`).join("")}</div>${msg}</div>`;
      return `<div class="gd-view gd-card" data-key="new"><div class="gd-bar"><button type="button" class="gd-ib" data-gd="n-close" aria-label="上一頁">${ico("back","solo")}</button><input class="gd-name" data-gdin="pname" value="${esc(s.name)}" maxlength="30" placeholder="專案名稱" aria-label="專案名稱" autocomplete="off"></div>
        <p class="gd-box"><small>起訖日期</small><span class="num">${gdMD(20)} – ${gdMD(22)}</span></p><small class="gd-sub">圖示（主頁的專案卡片會顯示）</small>
        <div class="gd-chips">${this.icos.map(n=>`<button type="button" class="gd-chip gd-ipk${s.ic===n?" on":""}" data-gd="ico" data-k="${n}" aria-pressed="${s.ic===n}" aria-label="${n}">${ico(n,"solo")}</button>`).join("")}</div>${msg}</div>`;
    },
    act(s,a,el){
      s.msg="";
      if(a==="seg"){s.seg=el.dataset.k;if(s.seg==="proj")s.did.seg=true}
      else if(a==="go"){if(el.dataset.key!=="x"){s.msg="練習請點「聖誕點燈」";return}s.view="proj";s.did.go=true}
      else if(a==="home"){s.view="home";s.fab=false}
      else if(a==="fab")s.fab=!s.fab;
      else if(a==="add"){s.fab=false;s.name="";s.view="card";return "name"}
      else if(a==="close"){s.view="proj";if(s.name.trim()){s.cards.unshift(s.name.trim());s.did.add=true;s.msg="已加進這個專案"}}
      else if(a==="admin"){s.view="admin";s.did.admin=true}
      else if(a==="back")s.view="home";
      else if(a==="new"){s.name="";s.ic="";s.view="new";return "pname"}
      else if(a==="ico")s.ic=s.ic===el.dataset.k?"":el.dataset.k;
      else if(a==="n-close"){s.view="admin";if(s.name.trim()){s.pj.splice(s.pj.findIndex(p=>p.done),0,{id:"n"+(++s.seq),t:s.name.trim(),tag:"收案　D−20",d:gdMD(20),ic:s.ic,fresh:true});s.did.new=true;s.msg="已新增，主頁的專案也會出現"}}
    },
    input(s,k,v){if(k==="name"||k==="pname")s.name=v},
    tasks:[["主頁最上面切到「專案」",s=>s.did.seg],["點「聖誕點燈」，進這個專案的頁面",s=>s.did.go],["按右下角的 ＋ 新增一張卡片，取名後按上一頁",s=>s.did.add],["按左上的主頁鍵回去，點最後一張「管理專案」",s=>s.did.admin],["按「＋ 專案」，取名、挑一個圖示，再按上一頁",s=>s.did.new]],
    demo:[{do:"tap",on:"[data-k=proj]",say:"主頁最上面切到「專案」"},{do:"wait",ms:1400,say:"進行中的在前，已結案的字比較淡"},{do:"tap",on:"[data-key=x]",say:"點專案卡片"},{do:"tap",on:"[data-gd=fab]",say:"專案頁一樣按 ＋ 新增"},{do:"tap",on:".gd-fo:nth-child(3)",say:"選一種"},
      {do:"type",on:"[data-gdin=name]",text:"點燈彩排",say:"自動歸在這個專案"},{do:"tap",on:"[data-gd=close]",say:"按上一頁就存好"},{do:"tap",on:"[data-gd=home]",say:"回主頁"},{do:"tap",on:"[data-gd=admin]",say:"點「管理專案」"},
      {do:"tap",on:"[data-gd=new]",say:"按「＋ 專案」"},{do:"type",on:"[data-gdin=pname]",text:"耶誕交換禮物",say:"取名、填日期"},{do:"tap",on:"[data-k=calendar]",say:"挑一個圖示"},{do:"tap",on:"[data-gd=n-close]",say:"按上一頁就新增好"}]},
];

function guideOpen(){
  return acctPanel("使用說明",p=>{
    const box=p.box;box.classList.add("gd-hub");let L=null,S=null,mode="demo",run=0,drag=null,dragged=false;
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const stage=()=>box.querySelector(".gd-stage"),inner=()=>box.querySelector(".gd-in");
    const left=()=>L.tasks.filter(([,ok])=>!ok(S));
    const tipHTML=say=>{
      if(mode==="demo")return `<b>示範</b>${esc(say||"")}`;
      const l=left(),n=L.tasks.length;
      return l.length?`<b class="num">練習 ${n-l.length+1}／${n}</b>${esc(l[0][0])}`:`<b>練習完成</b>這裡的內容不會存進系統`;
    };
    const tip=say=>{const t=box.querySelector(".gd-tip");if(t)morphTo(t,tipHTML(say))};
    const stageDraw=focus=>{const el=inner();if(!el)return;morphTo(el,L.html(S));tip();
      if(focus&&mode==="practice"){const f=el.querySelector(`[data-gdin="${focus}"]`);if(f)f.focus()}};
    function draw(){
      if(!L){p.html=`${p.head()}<div class="set-list gd-go">${canEdit()&&secTab("live")?setRow("go","live","跟著做一次（在真的畫面上練習）",false,"tour-replay"):""}${setRow("nav","eye","重看導覽",false,"navtour-replay")}${setRow("intro","eye","重看歡迎介紹",false,"gd-intro")}</div><div class="set-list">${GUIDE.map(l=>setRow(l.k,l.ic,l.t,false,"gdl")).join("")}</div>`;return}   /* 能編輯的人：最上面一列直接開始新手引導（tour.js，在真的畫面上一步步做）；「重看導覽」誰都有（tour.js 的 ntReplay，看一遍工具列、鈴鐺、首頁鈕） */
      p.html=`<div class="gd-lesson">${panelHead(L.t)}
        <div class="gd-stage${mode==="demo"?" gd-auto":""}"><div class="gd-in">${L.html(S)}</div><i class="gd-finger" aria-hidden="true" hidden></i></div>
        <div class="gd-side"><p class="gd-tip" role="status">${tipHTML()}</p>
        <div class="gd-acts">${mode==="demo"?`<button type="button" class="primary" data-gdmode="practice">開始練習</button>`
          :`${reduceMotion()?"":`<button type="button" data-gdmode="demo">看示範</button>`}<button type="button" data-gdreset>重來</button>`}</div>
        <ol class="dev-steps">${L.steps.map(t=>`<li>${esc(t)}</li>`).join("")}</ol></div></div>`;
    }
    const doAct=(a,el)=>{const f=L.act(S,a,el);stageDraw(f)};
    function setMode(m){run++;drag=null;mode=m;S=L.init();draw();if(m==="demo")play()}
    function openLesson(k){L=GUIDE.find(l=>l.k===k);if(!L)return;p.sub(true,()=>{run++;L=null;S=null;p.sub(false);draw()});setMode(reduceMotion()?"practice":"demo")}

    /* ----- 示範：一顆手指照 demo 的步驟操作同一塊畫面（my!==run＝已經換模式、離開或重播，後面的步驟不做） ----- */
    let fx=0,fy=0;
    const finger=()=>box.querySelector(".gd-finger");
    async function fingerTo(el,ms=620){
      const f=finger(),st=stage();if(!f||!st||!el)return;
      const r=el.getBoundingClientRect(),b=st.getBoundingClientRect(),x=r.left+r.width/2-b.left,y=r.top+r.height/2-b.top;
      if(f.hidden){f.hidden=false;fx=b.width*.5;fy=b.height*.82}
      const a=f.animate([{transform:`translate(${fx}px,${fy}px)`},{transform:`translate(${x}px,${y}px)`}],{duration:ms,easing:MO.out,fill:"forwards"});
      fx=x;fy=y;await a.finished.catch(()=>{});
    }
    const press=()=>{const f=finger();return f?f.animate([{scale:1},{scale:.72},{scale:1}],{duration:320,easing:"ease-out"}).finished.catch(()=>{}):0};
    async function play(){
      const my=++run,live=()=>my===run&&p.alive&&L&&mode==="demo";
      while(live()){
        S=L.init();stageDraw();{const f=finger();if(f){f.getAnimations().forEach(a=>a.cancel());f.hidden=true}}
        await wait(700);
        for(const st of L.demo){
          if(!live())return;tip(st.say);
          if(st.do==="wait"){await wait(st.ms);continue}
          const el=inner().querySelector(st.on);if(!el)break;
          await fingerTo(el);if(!live())return;
          if(st.do==="tap"){await press();if(!live())return;doAct(el.dataset.gd,el);tip(st.say)}
          else if(st.do==="type"){await press();for(const ch of st.text){if(!live())return;el.value+=ch;L.input(S,el.dataset.gdin,el.value);await wait(95)}}
          else if(st.do==="drag"){
            const f=finger(),stg=stage(),[dx,dy]=L.drag.to(st.to,el,stg);
            await f.animate([{scale:1},{scale:.72}],{duration:L.drag.hold?420:160,fill:"forwards"}).finished.catch(()=>{});if(!live())return;
            stg.classList.add("gd-dragging");el.classList.add("gd-drag");
            const o={duration:760,easing:"cubic-bezier(.4,0,.2,1)",fill:"forwards"};
            const a1=el.animate([{transform:L.drag.tf(0,0)},{transform:L.drag.tf(dx,dy)}],o);
            f.animate([{transform:`translate(${fx}px,${fy}px)`,scale:.72},{transform:`translate(${fx+dx}px,${fy+dy}px)`,scale:.72}],o);fx+=dx;fy+=dy;
            await a1.finished.catch(()=>{});if(!live())return;
            if(L.drag.move){L.drag.move(dx,dy,el);await wait(260);if(!live())return}
            await dragDone(el,st.to,dx,dy,a1);f.animate([{scale:.72},{scale:1}],{duration:200,fill:"forwards"});tip(st.say);
          }
          await wait(st.hold||900);
        }
        await wait(1500);
      }
    }

    /* ----- 拖曳（示範與練習共用收尾）：放開時算出動作 a；有飛出動畫的先飛出再改資料，還留在畫面上的彈回原位 ----- */
    async function dragDone(el,a,dx,dy,held){
      const stg=stage(),out=a&&L.drag.out(a,dx,dy),from=L.drag.tf(dx,dy);
      if(out&&!reduceMotion()){const fly=el.animate([{transform:from},{transform:out,opacity:0}],{duration:220,easing:"ease-in",fill:"forwards"});if(held)held.cancel();el.style.transform="";await fly.finished.catch(()=>{})}
      if(stg)stg.classList.remove("gd-dragging");el.removeAttribute("data-pick");
      if(a&&L)doAct(a,el);
      if(el.isConnected){el.getAnimations().forEach(x=>x.cancel());el.style.transform="";el.classList.remove("gd-drag");
        if(!reduceMotion())el.animate([{transform:from},{transform:"none"}],{duration:MO.slow,easing:MO.spring})}
    }
    box.addEventListener("pointerdown",e=>{
      if(!L||!L.drag||mode!=="practice"||drag||(e.pointerType==="mouse"&&e.button))return;
      const el=e.target.closest(L.drag.sel);if(!el||!inner().contains(el))return;
      const d=drag={el,id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,on:false,t:0};
      if(L.drag.hold)d.t=setTimeout(()=>{if(drag===d&&!d.on)dragOn(d)},380);
    });
    function dragOn(d){d.on=true;dragged=true;try{d.el.setPointerCapture(d.id)}catch(_){}d.el.classList.add("gd-drag");stage().classList.add("gd-dragging");d.el.style.transform=L.drag.tf(d.dx,d.dy)}
    box.addEventListener("pointermove",e=>{
      const d=drag;if(!d||e.pointerId!==d.id)return;
      d.dx=e.clientX-d.x;d.dy=e.clientY-d.y;
      if(!d.on){
        const far=Math.hypot(d.dx,d.dy)>6;
        if(L.drag.hold){if(far&&e.pointerType==="mouse")dragOn(d);else if(far){clearTimeout(d.t);drag=null}}   /* 觸控要先長按；還沒按夠久就移動＝不是拖曳 */
        else if(Math.abs(d.dx)>6)dragOn(d);
        return;
      }
      d.el.style.transform=L.drag.tf(d.dx,d.dy);if(L.drag.move)L.drag.move(d.dx,d.dy,d.el);
    });
    const dragEnd=e=>{
      const d=drag;if(!d||e.pointerId!==d.id)return;clearTimeout(d.t);drag=null;
      if(!d.on)return;
      setTimeout(()=>{dragged=false},0);   /* 放開後緊接著的 click 不算點一下 */
      dragDone(d.el,e.type==="pointerup"?L.drag.drop(d.dx,d.dy,d.el,stage()):"",d.dx,d.dy);
    };
    box.addEventListener("pointerup",dragEnd);box.addEventListener("pointercancel",dragEnd);

    box.addEventListener("click",e=>{
      const t=e.target;if(!t.closest)return;
      if(t.closest("[data-gd-intro]")){location.href="home.html#intro";return}   /* 主頁的第一次打開引導（onboard.js）：介紹、登入或註冊、申請 */
      const row=t.closest("[data-gdl]");if(row){openLesson(row.dataset.gdl);return}
      if(!L)return;
      const m=t.closest("[data-gdmode]");if(m){setMode(m.dataset.gdmode);return}
      if(t.closest("[data-gdreset]")){setMode("practice");return}
      const b=t.closest("[data-gd]");
      if(!b||mode!=="practice"||dragged||!inner().contains(b))return;
      doAct(b.dataset.gd,b);
    });
    box.addEventListener("input",e=>{const f=e.target.closest&&e.target.closest("[data-gdin]");if(f&&L&&L.input&&mode==="practice"){L.input(S,f.dataset.gdin,f.value);tip()}});
    box.addEventListener("keydown",e=>{   /* 練習的名稱欄按 Enter＝存好返回（真的看板是換到內容；這裡只有一欄名稱）；Esc 不往外傳，免得把整個設定面板關掉 */
      if(!L||mode!=="practice"||!e.target.matches("[data-gdin]"))return;
      if(e.key==="Escape"){e.stopPropagation();e.target.blur()}
      else if(e.key==="Enter"&&e.target.dataset.gdin==="name"&&!e.isComposing){e.preventDefault();doAct("close")}
    });
    p.onEnd(()=>{run++;drag=null});
    draw();
  });
}
