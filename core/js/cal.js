/* 核心｜日曆（2026-12-25，DievE：「日曆功能完全獨立出來放在主頁右上角，大家可編輯自己的部門時間跟自己的個人時間…直接看到大家有空的時間是什麼，直接點選發送約時間，可約個人也可約部門」）
   主頁右上角的日曆鈕打開的整層（home.js 的疊層）。三格切換，畫面一次看七天（從今天起，‹ › 一次七天）：
   - 我的：我的個人時間、我有編輯權限的部門的時間、我約的與答應的。點日期旁的 ＋ 或「新增」＝加一筆，點一筆＝改。要我處理的放在最前面：等我回覆的邀約、我約的有人說沒空（「換個時間」＝同一批人再選一次，送出後舊的取消）。
   - 全會：全部部門的時間＋進行中的活動專案（別的部門只能看）。
   - 約時間：選人或部門 → 白色格子＝大家都有空 → 點一格 → 送出邀約。
   資料在 cal-fs.js（Firestore），權限由 Security Rules 判斷；畫面只在登入後出現，個人時間別人只看得到有空沒空。
   時間一律是台灣時間的字串（"YYYY-MM-DD HH:MM"，字串比大小就是時間先後）。
   樣式在 board.css「日曆」段（.cy-*；月曆沿用「海報月曆」.pc-*）。900px 以下＝手機排法（標題、切換、日期列固定，只有內容捲），以上＝左欄（月曆、邀約或選人）＋右邊七天 */
const Cal=(()=>{
  const cfg=CFG.firebase,FB=!!(cfg&&cfg.projectId),NARROW=matchMedia("(max-width:900px)"),EVER=(()=>{try{return Object.keys(localStorage).some(k=>k.startsWith("board-ensured:"))}catch(_){return false}})();
  const H0=8,H1=22,SEGS=[["my","我的"],["all","全會"],["meet","約時間"]],EN3=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  const wd=d=>"週"+TE_WD[pd(d).getDay()],dow=d=>pd(d).getDay()||7,md=d=>`${+d.slice(5,7)}/${+d.slice(8,10)}`,diff=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
  const ymOf=d=>d.slice(0,7),ymAdd=(m,n)=>{const d=pd(m+"-01");d.setMonth(d.getMonth()+n);return ym(d)};
  const dept=id=>BOARD_DEPTS.find(d=>d.id===id)||{id,name:id},dn=id=>dept(id).name;
  const nowS=()=>nowTaipei().slice(0,16),hr=(h,m=0)=>pad(h)+":"+pad(m);

  /* ---------- 帳號與資料 ----------
     U.u：undefined＝還不知道、null＝沒登入；U.r：undefined＝角色還沒讀到、null＝沒有任何部門 */
  const U={u:undefined,r:undefined},DB={};let A=null,F=null,booting=null,offR=null;
  const dbReset=()=>Object.assign(DB,{ev:new Map(),my:[],myYm:"",meets:new Map(),inb:[],ppl:null,free:new Map(),names:new Map(),cards:new Map(),proj:null,on:undefined,err:"",old:false});dbReset();
  const me=()=>U.u?U.u.uid:"",roleOf=d=>U.r&&(U.r.depts||{})[d];
  const mine=()=>Object.keys(U.r&&U.r.depts||{}).filter(d=>["admin","editor"].includes(roleOf(d))),member=()=>!!U.r&&(U.r.super===true||mine().length>0);
  const edits=()=>U.r&&U.r.super===true?[...new Set([...mine(),...window.BOARD_DEPTS.map(d=>d.id)])]:mine(),canEdit=d=>edits().includes(d);
  function boot(){
    return booting||(booting=Promise.all([storeModLoad("fb-account.js","board-account-ready","BoardAccount"),storeModLoad("cal-fs.js","board-cal-ready","BoardCal")]).then(([a,f])=>{
      A=a.init(cfg);F=f;
      A.onUser(u=>{const was=me();U.u=u;
        if(was!==me()||!u){if(offR)offR();offR=null;unwatch();U.r=undefined;dbReset()}
        if(u&&!offR)A.ensured().then(()=>{if(me()===u.uid&&!offR)offR=A.onRoles(r=>{const k=JSON.stringify([U.r&&U.r.depts,U.r&&U.r.super]);U.r=r||null;if(k!==JSON.stringify([U.r&&U.r.depts,U.r&&U.r.super])||DB.on===undefined){unwatch();refresh()}})});
        paint();badgePaint()});
    }).catch(e=>{booting=null;DB.err="net";paint();throw e}));
  }
  /* 主頁開著時盯著邀約：有人約我、有人回覆，日曆鈕的數字（日曆開著時連同畫面）自己更新（cal-fs.js 的 watch）；登出、換帳號、角色變了就停掉重來 */
  let offW=null,wn=0,wt=null,offB=null;
  const unwatch=()=>{wn++;clearTimeout(wt);if(offW)offW();if(offB)offB();offW=offB=null};
  /* 有東西沒讀到：記著（畫面寫「沒有連上網路」），下一次 refresh 全部再讀一次才清掉。因為沒連上網路的，連上時自己再讀 */
  const lost=e=>{DB.err="net";if(U.u&&!offB&&e&&e.code==="unavailable")offB=F.back(cfg,()=>{offB=null;if(DB.err)refresh()})};
  async function watch(){if(offW||!DB.on)return;const n=++wn,off=await F.watch(cfg,mine(),()=>{clearTimeout(wt);wt=setTimeout(()=>refresh(true),300)}).catch(()=>null);if(n===wn)offW=off;else if(off)off()}
  const errOf=e=>({"permission-denied":"沒有權限",conflict:"剛剛有人改過，已換成最新的",cancelled:"對方已經取消這次約時間",unavailable:"沒有連上網路，稍後再試"})[e&&e.code]||"沒有成功，稍後再試";

  /* ---------- 畫面狀態 ---------- */
  const C={host:null,seg:"my",auto:true,d0:today(),mon:ymOf(today()),q:"",drop:false,pk:[],re:null,step:"who",who:"",dep:"",ans:new Map(),hot:"",ls:null};   /* re＝正在換時間的那一次約；dep＝全會只看哪個部門；ans＝這次打開後回覆過的邀約（卡片留著，按錯可以改） */
  const narrow=()=>NARROW.matches,end=()=>addDays(C.d0,6);

  /* ---------- 讀取：看到哪裡讀到哪裡（一個月一包，讀過的留著） ---------- */
  const span=(a,b)=>{const o=[];for(let m=a;m<=b;m=ymAdd(m,1))o.push(m);return o};
  const evYms=()=>[...new Set([...span(ymAdd(ymOf(C.d0),-1),ymOf(end())),...span(ymAdd(C.mon,-1),C.mon),...(C.q?span(ymAdd(ymOf(today()),-1),ymAdd(ymOf(today()),4)):[])])];   /* 前一個月也讀：跨月還沒結束的事才看得到（更早就開始的另外讀，見 load 的 longs） */
  const mtYms=()=>[...new Set([...span(ymOf(today()),ymAdd(ymOf(today()),3)),ymOf(C.d0),ymOf(end())])];
  /* 還在讀：看得到的七天、我的時間、選到的人有沒有空還沒回來。七天與格子慢慢呼吸（board.css 的 .cy.wait），格子先不能點（不然每一格都像有空） */
  const unread=()=>DB.old||!U.u||U.r===undefined||span(ymAdd(ymOf(C.d0),-1),ymOf(end())).some(m=>!DB.ev.has(m))||C.seg!=="all"&&(DB.on===undefined||DB.on&&(!DB.myYm||!DB.free.has(me())))||C.seg==="meet"&&C.pk.some(p=>p[0]==="u"&&!DB.free.has(p.slice(2))),waiting=()=>!DB.err&&unread();
  /* 讀到的部門時間，一筆只算一次：很長的時間會同時在它開始的那個月和 longs 那一包，留改過比較多次的 */
  const evs=()=>{const o=new Map();DB.ev.forEach(a=>a.forEach(r=>{const x=o.get(r.id);if(!x||x.rev<r.rev)o.set(r.id,r)}));return [...o.values()]};
  let loading=0;
  /* 一起讀；回傳＝都讀到了沒有。沒有權限的不算斷線 */
  async function run(ps){loading++;try{const bad=(await Promise.allSettled(ps)).filter(x=>x.status==="rejected").map(x=>x.reason||{}),net=bad.filter(e=>e.code!=="permission-denied");if(bad.length)console.warn("日曆讀取失敗",bad[0]);if(net.length)lost(net[0]);return !bad.length}finally{loading--}}
  /* 讀到就放進 DB。沒連上網路時拿到的是這台裝置上剩的（cal-fs.js 的 read 放在 e.old）：手上還沒有的才放，先給人看；DB.old＝有這種內容，連上後要全部重讀，在那之前不能拿來算誰有空 */
  const take=(p,has,set)=>p.then(set,e=>{if(e&&e.old&&!has()){set(e.old);DB.old=true}throw e});
  const more=()=>DB.err?refresh():load();   /* 換一週、換分段：上次沒讀齊就全部再讀一次，讀齊的只讀還沒讀過的月份 */
  async function load(force,again=force,fresh=force){   /* again＝讀過的月份也再問一次（cal-fs.js 有效期限內用這台裝置存的）；force＝一定連線重讀；fresh＝這個月、下個月的邀約連線重讀 */
    if(!F||!U.u)return;
    const mt=member()&&DB.on?mtYms():[],m0=ymAdd(ymOf(C.d0),-1);
    const jobs=[...evYms().filter(m=>again||!DB.ev.has(m)).map(m=>take(F.events(cfg,m,force),()=>DB.ev.has(m),x=>DB.ev.set(m,x))),...mt.filter(m=>again||!DB.meets.has(m)).map(m=>take(F.meets(cfg,m,force||fresh&&m<=ymAdd(ymOf(today()),1)),()=>DB.meets.has(m),x=>DB.meets.set(m,x)))];
    if(again||!DB.ev.has(m0+"<"))jobs.push(F.longs(cfg,m0,force).then(x=>DB.ev.set(m0+"<",x),()=>{}));   /* 比 m0 更早開始、那時還沒結束的；讀不到就照沒有，下次再讀 */
    if(!DB.proj)jobs.push(storeDeptIssues("events").then(x=>{DB.proj=x},()=>{}));
    if(DB.on&&DB.myYm>ymAdd(ymOf(C.d0),-1))jobs.push(loadMy(false));
    if(jobs.length){const ok=await run(jobs);if(again&&ok){DB.ev.delete("+");DB.meets.delete("+")}paint()}   /* 剛讀的已經有自己加的那幾筆 */
    await extras();
  }
  const loadMy=force=>{const from=ymAdd([ymOf(C.d0),ymOf(today())].sort()[0],-1);return take(F.mine(cfg,from,force),()=>!!DB.myYm,x=>{DB.my=x;DB.myYm=from})};
  /* 角色讀到之後：個人時間、有空沒空、邀約。讀自己的 freeBusy 被拒＝規則還沒發布（docs/architecture/calendar.md）：DB.on＝false，畫面只留部門時間，不報錯 */
  async function refresh(force,fresh=force||!offW){   /* fresh：剛打開日曆、還沒開始盯著時，邀約一定讀最新的，不用這台裝置存的（盯著之後的變動才會自己跟上） */
    if(!F||!U.u||U.r===undefined)return;const u=me();DB.err="";   /* 角色還沒讀到：讀到時（boot 的 onRoles）會再叫一次 */
    const depts=async()=>{paint();badgePaint();await load(force,true);if(me()===u&&DB.old&&!DB.err){DB.old=false;paint()}};   /* 只讀得到部門時間的 */
    if(C.host&&C.auto){const k=member()?"my":"all";if(C.seg!==k){C.seg=k;C.ls.set(k)}}   /* 剛打開：有部門的看「我的」，沒有的看「全會」。自己選過分段就不再換掉 */
    if(!member()){DB.on=false;return depts()}
    try{await take(F.free(cfg,u,force),()=>DB.free.has(u),x=>DB.free.set(u,x));DB.on=true}catch(e){if(e&&e.code==="permission-denied")DB.on=false;else{lost(e);if(DB.on===undefined)DB.on=true}}   /* 連不上時先當成有開通：其他的照讀，這台裝置上有的先給人看 */
    if(me()!==u)return;
    if(!DB.on)return depts();
    const inb=()=>take(F.inbox(cfg,mine(),fresh),()=>DB.inb.length>0,x=>{DB.inb=x});
    if(!C.host){await run([inb()]);badgePaint();return watch()}   /* 主頁還沒打開日曆：只查有沒有要處理的，其他打開時才讀 */
    if(C.seg==="meet"){loadPeople(true);loadPicked(true)}   /* 還沒讀好就切到「約時間」的 */
    await Promise.all([run([loadMy(force),inb()]),load(force,true,fresh)]);
    if(me()!==u)return;if(!DB.err)DB.old=false;
    paint();badgePaint();watch();await extras();await syncFree();
  }
  /* 補名稱：邀約裡的人、這七天的卡片名稱（讀過的不再讀） */
  async function extras(){
    if(!F||!U.u)return;let n=0;
    const ppl=new Set();[...DB.inb,...[...DB.meets.values()].flat()].forEach(x=>{ppl.add(x.from);if(x.toUid)ppl.add(x.toUid);x.with.forEach(w=>{if(w.startsWith("u:"))ppl.add(w.slice(2))})});
    const known=new Map((DB.ppl||[]).map(p=>[p.uid,p.name]));known.set(me(),"我");
    const jobs=[...ppl].filter(u=>u&&!DB.names.has(u)).map(u=>known.has(u)?DB.names.set(u,known.get(u)):F.nameOf(cfg,u).then(x=>{DB.names.set(u,x||"（已離開）");n++}));
    if(C.host&&C.seg!=="meet")items().filter(i=>i.r&&i.r.cardId&&i.s<=end()&&i.e>=C.d0&&!DB.cards.has(i.r.cardId)).forEach(i=>jobs.push(F.card(cfg,i.r.cardId).then(x=>{DB.cards.set(i.r.cardId,x);n++})));
    await Promise.allSettled(jobs);if(n)paint();
  }
  /* 名單、選到的人有沒有空（一人一份，一定連線讀）。again＝手上有的也再問一次：主頁常常開著很久，進到「約時間」時要是最新的 */
  async function loadPeople(again){if(!DB.on||DB.ppl&&!again)return;try{DB.ppl=await F.people(cfg)}catch(e){if(e&&e.code==="permission-denied")DB.ppl=[];else lost(e)}paint()}
  async function loadPicked(again){const us=C.pk.filter(p=>p[0]==="u").map(p=>p.slice(2)).filter(u=>again||!DB.free.has(u));if(!us.length)return;
    await Promise.allSettled(us.map(u=>F.free(cfg,u,true).then(x=>DB.free.set(u,x),e=>{if(e&&e.code==="permission-denied")DB.free.set(u,null);else lost(e)})));paint()}

  /* ---------- 一筆一筆的時間（共用形狀）：k＝my 個人／dept 部門／sent 我約的／got 我答應的／proj 專案；s、e＝起訖日（e 含當天），t0、t1＝時刻（沒有＝空字串） ---------- */
  const mk=(k,key,o)=>({k,key,title:o.title||"（未命名）",place:o.place||"",s:o.start.slice(0,10),t0:o.start.slice(11),e:(o.end||o.start).slice(0,10),t1:(o.end||"").slice(11),...o.x});
  const deptItem=r=>mk("dept","d:"+r.id,{...r,x:{dept:r.dept,r}});
  const nameOf=u=>u===me()?"我":DB.names.get(u)||((DB.ppl||[]).find(p=>p.uid===u)||{}).name||"…",toName=x=>x.toUid?nameOf(x.toUid):dn(x.toDept),tokName=p=>p[0]==="u"?nameOf(p.slice(2)):dn(p.slice(2));
  function items(all=C.seg==="all"){
    const out=[],own=mine(),shown=new Set([...window.BOARD_DEPTS.map(d=>d.id),...own]),mt=all?[]:meetItems();
    const twin=new Set(mt.filter(i=>i.k==="sent").flatMap(i=>ownOf(i).map(p=>`${p.slice(2)}__c${i.xs[0].mid.slice(1)}@${i.xs[0].start}`)));   /* 約的時候直接加進自己部門的那一筆：「我的」只留我約的那一筆 */
    evs().forEach(r=>{if(all?shown.has(r.dept):own.includes(r.dept)&&!twin.has(`${r.id}@${r.start}`))out.push(deptItem(r))});
    if(all){(DB.proj||[]).forEach(i=>{const s=String(i.start||"").slice(0,10),e=String(i.end||"").slice(0,10);if(!i.doneAt&&/^\d{4}-\d\d-\d\d$/.test(s))out.push(mk("proj","p:"+i.id,{title:String(i.title||""),start:s,end:e>s?e:"",x:{pid:String(i.id).replace(/^events__/,"")}}))});return out}
    DB.my.forEach(r=>out.push(mk("my","m:"+r.id,{...r,x:{r}})));
    return out.concat(mt);
  }
  /* 七天、月曆上看得到的：全會可以只看一個部門（C.dep；活動專案算活動部的） */
  const vis=()=>{const a=items(C.seg!=="my");return C.seg==="all"&&C.dep?a.filter(i=>i.dept===C.dep||i.k==="proj"&&C.dep==="events"):a};
  const ownOf=i=>i.xs[0].with.filter(p=>p[0]==="d"&&!i.xs.some(x=>"d:"+x.toDept===p));   /* 這次約裡不用問的：自己有編輯權限的部門（cal-fs.js 的 send 直接加成部門時間） */
  function meetItems(){
    const sent=new Map(),out=[];
    new Map([...DB.meets.values()].flat().map(x=>[x.id,x])).forEach(x=>{
      if(x.from===me()){if(!sent.has(x.mid))sent.set(x.mid,[]);sent.get(x.mid).push(x)}
      else if(x.st==="accepted")out.push(mk("got","g:"+x.id,{...x,x:{x}}))});
    sent.forEach((xs,mid)=>{if(!xs.every(x=>x.st==="cancelled"))out.push(mk("sent","s:"+mid,{...xs[0],x:{xs:xs.sort((a,b)=>a.id<b.id?-1:1)}}))});
    return out;
  }
  const clock=i=>!i.t0?"":i.t1&&i.e===i.s?`${i.t0}–${i.t1}`:i.t0,whenT=i=>i.e>i.s?`${md(i.s)}${i.t0?" "+i.t0:""}–${md(i.e)}${i.t1?" "+i.t1:""}`:`${md(i.s)} ${wd(i.s)}${i.t0?" "+clock(i):""}`;
  const listT=a=>a.length>3?`${a.slice(0,2).join("、")}等 ${a.length} 個對象`:a.join("、");
  function sentT(xs){const no=xs.filter(x=>x.st==="declined"),wait=xs.filter(x=>x.st==="pending");return no.length?`${listT(no.map(toName))} 沒空`:wait.length?`等 ${listT(wait.map(toName))} 回覆`:xs.length>1?"大家都可以":`${toName(xs[0])} 可以`}
  function subT(i){
    if(i.k==="dept"){const c=i.r.cardId&&DB.cards.get(i.r.cardId);return [C.seg==="all"||mine().length>1?dn(i.dept):"",c&&c!==i.title?c:""].filter(Boolean).join("・")}
    return i.k==="sent"?sentT(i.xs):i.k==="got"?`和 ${nameOf(i.x.from)}`:i.k==="proj"?"活動專案":"";
  }

  /* ---------- 有空沒空 ----------
     沒空＝[起, 迄] 字串。部門只有日期、沒有時刻的單日標記（多半是期限）不算沒空；跨天的算整天；有開始沒結束算一小時。
     一個人沒空＝他填的（每週固定＋個人時間＋答應的約）＋他所屬部門的時間 */
  const plusH=s=>{const h=+s.slice(11,13)+1;return h>23?s.slice(0,10)+" 24:00":s.slice(0,11)+pad(h)+s.slice(13)};
  const busyOf=i=>!i.t0?(i.k==="my"||i.e>i.s?[i.s+" 00:00",i.e+" 24:00"]:null):[i.s+" "+i.t0,i.t1?i.e+" "+i.t1:i.e>i.s?i.e+" 24:00":plusH(i.s+" "+i.t0)];
  const packB=([a,b])=>a.replace(/\D/g,"")+"-"+b.replace(/\D/g,""),unB=s=>s.split("-").map(x=>`${x.slice(0,4)}-${x.slice(4,6)}-${x.slice(6,8)} ${x.slice(8,10)}:${x.slice(10,12)}`);
  const deptBusy=d=>evs().filter(r=>r.dept===d).map(r=>busyOf(deptItem(r))).filter(Boolean);
  const myBusy=(to="9999-12")=>[...DB.my.map(r=>busyOf(mk("my","",r))),...meetItems().filter(i=>ymOf(i.s)<=to&&(i.k==="got"||i.xs.some(x=>x.st==="pending"||x.st==="accepted"))).map(busyOf)].filter(Boolean);
  /* 對象（"u:uid"、"d:部門"）→ {week:Set, busy:[[起,迄]], none（還沒填過）} */
  function calOf(p){
    const id=p.slice(2);if(p[0]==="d")return {week:new Set(),busy:deptBusy(id)};
    const f=DB.free.get(id),own=id===me(),ds=own?mine():((DB.ppl||[]).find(x=>x.uid===id)||{depts:[]}).depts;
    return {week:new Set(f?f.week:[]),busy:[...(own?myBusy():(f?f.busy:[]).map(unB)),...ds.flatMap(deptBusy)],none:!own&&DB.free.has(id)&&!f};
  }
  /* 這段時間誰沒空（名字）；week 用起始那一格到結束前一格逐格看 */
  function busyNames(cs,a,b){const day=a.slice(0,10),h0=+a.slice(11,13),h1=b.slice(0,10)>day?24:Math.ceil(+b.slice(11,13)+(+b.slice(14,16)?.5:0));
    return cs.filter(([,c])=>c.busy.some(([s,e])=>s<b&&e>a)||Array.from({length:Math.max(1,h1-h0)},(_,i)=>`${dow(day)}-${pad(h0+i)}`).some(k=>c.week.has(k))).map(([p])=>p==="u:"+me()?"你":tokName(p))}
  const target=()=>[...(member()?["u:"+me()]:[]),...C.pk].map(p=>[p,calOf(p)]);
  /* 要寫進 freeBusy 的沒空：今天以後的、去掉重複、最多 300 段（規則的上限）。約的只算到三個月後（一定讀過的月份），不然翻到更遠的月份時會寫出不一樣的 */
  const busyOut=()=>{const t=today().replace(/\D/g,"");return [...new Set(myBusy(ymAdd(ymOf(today()),3)).map(packB).filter(x=>x.slice(13)>=t).sort())].slice(0,300)};
  /* 把自己的沒空寫回 freeBusy（別人選到我時看的就是這一份）：內容有變才寫。
     手上的可能是舊的（日曆一直開著、另一台裝置剛加了一筆）：看起來有變時先連線讀最新的再算一次，還是不一樣才寫 */
  let syncT=null;
  const synced=()=>{const f=DB.free.get(me()),b=busyOut();return f?JSON.stringify(f.busy)===JSON.stringify(b):!b.length};   /* 什麼都沒填過：不建立，別人會看到「還沒填」 */
  function syncFree(){return syncT=(syncT||Promise.resolve()).then(async()=>{
    if(!DB.on||!member()||synced())return;const u=me();
    await Promise.all([loadMy(true),F.free(cfg,u,true).then(x=>DB.free.set(u,x)),...mtYms().map(m=>F.meets(cfg,m,true).then(x=>DB.meets.set(m,x)))]);
    if(me()!==u||synced())return;
    DB.free.set(u,await F.setFree(cfg,{busy:busyOut()}))}).catch(e=>console.warn("有空沒空沒有同步",e))}

  /* ---------- 畫面 ---------- */
  const go=(k,label,ic,cls="")=>`<button type="button" class="hm-round cy-rb${cls}" data-cy="${k}" aria-label="${label}">${ico(ic,"solo")}</button>`;
  const itHTML=i=>{const t=clock(i),s=subT(i),st=i.k==="sent"?(i.xs.some(x=>x.st==="declined")?" no":i.xs.some(x=>x.st==="pending")?" wait":""):"";
    return `<button type="button" class="cy-it k-${i.k}${st}${C.hot===i.key?" hot":""}" data-cyit="${esc(i.key)}">${t?`<span class="cy-t num">${t}</span>`:""}<b>${esc(i.title)}</b>${s?`<small>${esc(s)}</small>`:""}${i.place?`<small class="cy-pl">${ico("pin","solo")}<span>${esc(i.place)}</span></small>`:""}</button>`};
  /* 課表裡這一天沒空的時段："9–12、13–15"（連著的小時合起來） */
  const weekT=d=>{const f=DB.free.get(me()),k=dow(d)+"-",o=[];(f?f.week:[]).filter(x=>x.startsWith(k)).map(x=>+x.slice(2)).sort((a,b)=>a-b).forEach(h=>{const l=o[o.length-1];if(l&&l[1]===h)l[1]=h+1;else o.push([h,h+1])});return o.map(x=>x.join("–")).join("、")};
  const byT=(a,b)=>(a.t0||"").localeCompare(b.t0||"")||a.title.localeCompare(b.title);
  function daysHTML(){
    const its=vis(),t=today(),a=C.d0,b=end(),long=its.filter(i=>i.e>i.s&&i.s<=b&&i.e>=a).sort((x,y)=>x.s.localeCompare(y.s)),add=edits().length||DB.on;
    return `${long.length?`<div class="cy-sp">${long.map(i=>`<button type="button" class="cy-it cy-bar k-${i.k}${C.hot===i.key?" hot":""}" data-cyit="${esc(i.key)}" style="--c0:${Math.max(0,diff(a,i.s))+1};--c1:${Math.min(6,diff(a,i.e))+2}"><b>${esc(i.title)}</b><small class="num">${md(i.s)}–${md(i.e)}</small></button>`).join("")}</div>`:""}
      <div class="cy-days">${Array.from({length:7},(_,n)=>{const d=addDays(a,n),xs=its.filter(i=>i.s===d&&i.e===d).sort(byT),w=C.seg==="my"&&DB.on?weekT(d):"";
        return `<section class="cy-d${d===t?" now":""}${d<t?" past":""}${xs.length?"":" none"}" data-cyday="${d}" aria-label="${md(d)} ${wd(d)}"><button type="button" class="cy-dh" data-cynew="${d}" aria-label="${md(d)} ${wd(d)}，新增行程"${add?"":" disabled"}><span class="cy-w">${wd(d)}</span><b class="cy-n num">${+d.slice(8)}</b>${add?ico("plus","solo"):""}</button><div class="cy-its">${w?`<button type="button" class="cy-wt num" data-cy="week">沒空 ${w}</button>`:""}${xs.map(itHTML).join("")}</div></section>`}).join("")}</div>`;
  }
  /* 海報月曆：點日期＝從那天起看七天；看得到的七天是一條底色，有事的日子下面一點 */
  function monthHTML(){
    const m=C.mon,f=pd(m+"-01"),y=f.getFullYear(),mi=f.getMonth(),dim=new Date(y,mi+1,0).getDate(),off=(f.getDay()+6)%7,t=today(),its=vis(),b=end();
    let days="";for(let n=1-off;n<=dim;n++){if(n<1){days+=`<span class="pc-d pc-pad" aria-hidden="true"></span>`;continue}
      const d=`${m}-${pad(n)}`,k=its.filter(i=>i.s<=d&&i.e>=d).length,on=d>=C.d0&&d<=b;
      days+=`<button type="button" class="pc-d${d===t?" is-today":""}${on?" in":""}${d===C.d0?" sel":""}${d===b?" end":""}${k?" has":""}" data-cygo="${d}" aria-label="${md(d)} ${wd(d)}${k?`，${k} 件`:""}"${d===C.d0?' aria-current="date"':""}><span class="pc-n num">${n}</span></button>`}
    return `<div class="cy-mo pc"><div class="pc-head"><b class="pc-mon"><span class="pc-mn num">${mi+1}</span>${EN3[mi]}</b><span class="cy-ml">${go("mprev","上個月","prev")}${go("mnext","下個月","next")}</span></div>
      <div class="pc-wk" aria-hidden="true">${["MON","TUE","WED","THU","FRI","SAT","SUN"].map(x=>`<span>${x}</span>`).join("")}</div><div class="cy-mg" role="group" aria-label="${y} 年 ${mi+1} 月">${days}</div></div>`;
  }
  const searchHTML=()=>`<label class="dsearch cy-q"><svg class="ds-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="搜尋行程或部門" aria-label="搜尋行程或部門" data-cyq value="${esc(C.q)}"></label><div class="cy-res" data-cyres aria-live="polite">${resHTML()}</div>`;
  const kw=s=>s.replace(/[ㄅ-ㄩˊˇˋ˙]/g,"").trim().toLowerCase();   /* 搜尋用的字：注音還沒選字的部分不算，打到一半時清單不會先變成「找不到」 */
  function resHTML(){
    const q=kw(C.q);if(!q)return "";const t=today();
    const xs=[...new Map([...items(true),...items(false)].map(i=>[i.key,i])).values()].filter(i=>[i.title,i.place,i.dept?dn(i.dept):"",i.r&&i.r.cardId?DB.cards.get(i.r.cardId):""].some(x=>String(x||"").toLowerCase().includes(q)))
      .sort((a,b)=>(a.e<t)-(b.e<t)||(a.e<t?b.s.localeCompare(a.s):a.s.localeCompare(b.s))).slice(0,12);
    return xs.length?xs.map(i=>`<button type="button" class="cy-it k-${i.k}" data-cyto="${esc(i.key)}" data-d="${i.s}"><span class="cy-t num">${esc(whenT(i))}</span><b>${esc(i.title)}</b>${i.dept?`<small>${esc(dn(i.dept))}</small>`:""}</button>`).join(""):`<p class="cy-none">${loading?"讀取中…":"找不到"}</p>`;
  }
  /* 要我處理的：等我回覆的（時間、誰約的、這時候我有沒有事，兩顆鈕直接回答）；我約的、有人沒空的（換個時間、知道了） */
  function inbHTML(){
    const xs=[...DB.inb.filter(x=>!C.ans.has(x.id)),...C.ans.values()].sort((a,b)=>a.start.localeCompare(b.start)||(a.id<b.id?-1:1));if(!DB.on||!xs.length)return "";
    return `<div class="cy-inb">${xs.map(x=>{const i=mk("got","",x);
      if(x.no)return `<article class="cy-iv" data-iv="${esc(x.id)}"><span class="cy-t num">${esc(whenT(i))}</span><b>${esc(x.title)}</b><small class="cy-bz">${esc(listT(x.no.map(tokName)))} 沒空</small><span class="cy-ans"><button type="button" class="primary" data-cyre>換個時間</button><button type="button" data-cyhu>知道了</button></span></article>`;
      /* 回覆過的：選的那一格變成「已回覆」，另一格是「改成…」（兩格位置不變） */
      const done=x.ans!==undefined,yn=(k,t)=>!done?`<button type="button"${k?` class="primary"`:""} data-cyans="${k}">${t}</button>`:x.ans===!!k?`<span class="cy-did">${ico("check","solo")}已回覆${t}</span>`:`<button type="button" data-cyans="${k}">改成${t}</button>`;
      const mineC=[[x.toDept?"d:"+x.toDept:"u:"+me(),calOf(x.toDept?"d:"+x.toDept:"u:"+me())]],bz=!done&&busyNames(mineC,x.start,x.end).length;
      return `<article class="cy-iv${done?" done":""}" data-iv="${esc(x.id)}"><span class="cy-t num">${esc(whenT(i))}</span><b>${esc(x.title)}</b><small>${esc(`${nameOf(x.from)}${x.fromDept?`（${dn(x.fromDept)}）`:""} 約${x.toDept?dn(x.toDept):"你"}`)}${x.place?`・${esc(x.place)}`:""}</small>${bz?`<small class="cy-bz">這時候${esc(x.toDept?dn(x.toDept):"你")}有別的事</small>`:""}
        <span class="cy-ans">${yn(1,"可以")}${yn(0,"沒空")}</span></article>`}).join("")}</div>`;
  }
  const weekHTML=()=>{if(!DB.on||!DB.free.has(me()))return "";const f=DB.free.get(me()),n=f&&f.week.length;
    return `<button type="button" class="cy-wkb${n?"":" todo"}" data-cy="week">${ico("clock","solo")}<span><b>${n?"我的課表":"填課表"}</b><small>${n?`每週 ${n} 小時沒空`:"大家才知道你什麼時候有空"}</small></span></button>`};
  const netHTML=(t="看到的可能不是最新的")=>DB.err==="net"?`<p class="cy-none">沒有連上網路，${t} <button type="button" data-cy="retry">再試一次</button></p>`:"";
  /* 約時間：選人（部門＋每個部門的成員） */
  const chip=(p,t,s="")=>`<button type="button" class="cy-chip" data-cypk="${esc(p)}" aria-pressed="${C.pk.includes(p)}">${esc(t)}${s?`<small>${esc(s)}</small>`:""}</button>`;
  function pickHTML(){
    const q=kw(C.who),own=mine(),ds=[...window.BOARD_DEPTS].sort((a,b)=>own.includes(b.id)-own.includes(a.id)),hit=t=>!q||t.toLowerCase().includes(q);
    const dps=ds.filter(d=>hit(d.name)),lead=(p,d)=>p.lead.includes(d.id)?(d.adminTitle||"部長").split("／")[0]:"";
    const grp=(DB.ppl||[]).length?ds.map(d=>[d,DB.ppl.filter(p=>p.uid!==me()&&p.depts.includes(d.id)&&(hit(p.name)||hit(d.name))).sort((a,b)=>b.lead.includes(d.id)-a.lead.includes(d.id)||a.name.localeCompare(b.name,"zh-Hant"))]).filter(([,x])=>x.length):[];
    return `<label class="dsearch cy-q"><svg class="ds-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="搜尋名字或部門" aria-label="搜尋名字或部門" data-cywho value="${esc(C.who)}"></label>
      <div class="cy-pks">${dps.length?`<section class="cy-pg"><h4>部門</h4><div class="cy-chs">${q?"":`<button type="button" class="cy-chip" data-cypk="all" aria-pressed="${window.BOARD_DEPTS.every(d=>C.pk.includes("d:"+d.id))}">全部部門</button>`}${dps.map(d=>chip("d:"+d.id,d.name)).join("")}</div></section>`:""}
      ${grp.map(([d,ps])=>`<section class="cy-pg"><h4>${esc(d.name)}</h4><div class="cy-chs">${ps.map(p=>chip("u:"+p.uid,p.name,lead(p,d))).join("")}</div></section>`).join("")}
      ${DB.on===false?`<p class="cy-none">個人時間與邀約還沒開通</p>`:!DB.ppl?DB.err?narrow()?netHTML("名單還沒讀到"):"":`<p class="cy-none">讀取中…</p>`:q&&!dps.length&&!grp.length?`<p class="cy-none">找不到</p>`:""}</div>`;
  }
  /* 約時間：七天 × 每小時一格；大家都有空的格子寫時間，其他的只留淡淡一格（照樣可以點，送出前會寫誰沒空） */
  function gridHTML(){
    if(DB.err&&unread())return "";   /* 沒讀到（或手上是舊的）就不畫：空的格子會被當成大家都有空 */
    const cs=target(),t=today(),now=nowS(),none=cs.filter(([,c])=>c.none).map(([p])=>tokName(p)),days=Array.from({length:7},(_,n)=>addDays(C.d0,n));
    const nm=C.pk.map(tokName),ttl=!nm.length?"你有空的時間":`${listT(nm)}和你都有空`;
    return `<div class="cy-gh"><b>${esc(ttl)}</b>${C.re?`<small>${esc(`「${C.re.title}」原本約 ${C.re.t}`)}</small>`:""}${none.length?`<small>${esc(listT(none))} 還沒填課表，可能不準</small>`:""}</div>
      <div class="cy-g">${days.map(d=>`<span class="cy-gd${d===t?" now":""}"><small>${wd(d)}</small><b class="num">${+d.slice(8)}</b></span>`).join("")}
      ${Array.from({length:H1-H0},(_,i)=>H0+i).map(h=>days.map(d=>{const a=`${d} ${hr(h)}`,b=`${d} ${hr(h+1)}`;if(a<=now)return `<span class="cy-c" aria-hidden="true"></span>`;
        const who=busyNames(cs,a,b);return `<button type="button" class="cy-c${who.length?" bz":" ok"}" data-cyc="${a}" aria-label="${md(d)} ${wd(d)} ${hr(h)}，${who.length?`${esc(listT(who))} 沒空`:"都有空"}"><span class="num">${who.length?"":hr(h)}</span></button>`}).join("")).join("")}</div>`;
  }
  /* 全會：全部、或只看一個部門（自己的排前面）；手機一排左右滑，電腦在左欄 */
  const depHTML=()=>{const own=mine();return `<div class="cy-ds" role="group" aria-label="部門">${[{id:"",name:"全部"},...[...window.BOARD_DEPTS].sort((a,b)=>own.includes(b.id)-own.includes(a.id))].map(d=>`<button type="button" class="cy-chip" data-cydep="${esc(d.id)}" aria-pressed="${C.dep===d.id}">${esc(d.name)}</button>`).join("")}</div>`};
  const selHTML=()=>`<div class="cy-sel">${C.pk.map(p=>`<span class="cy-chip on">${esc(tokName(p))}<button type="button" data-cyun="${esc(p)}" aria-label="拿掉 ${esc(tokName(p))}">${ico("close","solo")}</button></span>`).join("")}<button type="button" class="cy-chip cy-more" data-cy="who" aria-label="再加人或部門">${ico("plus","solo")}</button></div>`;
  /* 上排：標題、切換、新增、關閉；日期列：起訖、今天、‹ › */
  const rangeT=()=>`${md(C.d0)} – ${md(end())}`;
  const wkHTML=()=>`<div class="cy-wk"><button type="button" class="cy-rg num" data-cy="drop" aria-expanded="${C.drop}"${narrow()?"":" disabled"}>${rangeT()}${narrow()?ico("down","solo"):""}</button><span class="cy-ns">${C.d0===today()?"":`<button type="button" class="cy-td" data-cy="today">今天</button>`}${go("prev","前七天","prev")}${go("next","後七天","next")}</span></div>`;
  /* 沒登入、還沒加入部門 */
  function gateHTML(){
    if(!FB)return "";const g=(t,p,b,k)=>`<div class="cy-gate">${ico("calendar","solo")}<b>${t}</b>${p?`<p>${p}</p>`:""}${k?`<button type="button" class="primary" data-cy="${k}">${b}</button>`:""}</div>`;
    if(DB.err==="net"&&!U.u)return g("沒有連上網路","","再試一次","retry");
    if(U.u===null)return g("登入後就能用日曆","看大家的時間、放自己的時間、直接約人","用 Google 登入","login");
    if(U.u===undefined&&!EVER)return `<p class="cy-none">讀取中…</p>`;
    if(U.r===undefined)return "";   /* 登入過的裝置、剛登入還在讀角色：先把日期畫出來，不要先看到一片空白 */
    if(!member()&&C.seg!=="all")return g("加入部門後就能用","放自己的時間、約人和部門","選部門","apply");
    return "";
  }
  function bodyHTML(){
    const gate=gateHTML();if(gate)return {main:gate,side:"",gate:true};
    const err=netHTML(C.seg==="meet"&&unread()?"還看不到誰有空":undefined),n=narrow(),wk=wkHTML(),drop=n&&C.drop?`<div class="cy-dp">${searchHTML()}${monthHTML()}</div>`:"";   /* 搜尋在上：打字時鍵盤佔掉下半，結果緊接在輸入框下面 */
    if(C.seg==="meet"){
      if(!n)return {side:pickHTML(),main:wk+`<div class="cy-sc">${err}${gridHTML()}</div>`};
      return C.step==="who"||!C.pk.length?{main:`<div class="cy-sc cy-who">${pickHTML()}</div>`,go:C.pk.length?`看${listT(C.pk.map(tokName))}有空的時間`:""}:{main:selHTML()+wk+drop+`<div class="cy-sc">${err}${gridHTML()}</div>`};
    }
    const inb=C.seg==="my"?inbHTML():"",week=C.seg==="my"?weekHTML():"",todo=C.seg==="my"&&DB.on&&!(DB.free.get(me())||{week:[]}).week.length,dep=C.seg==="all"?depHTML():"";
    if(n)return {main:wk+dep+drop+`<div class="cy-sc">${err}${inb}${todo?week:""}${daysHTML()}${todo?"":week}</div>`};
    return {side:monthHTML()+searchHTML()+dep+(todo?week:"")+inb+(todo?"":week),main:wk+`<div class="cy-sc">${err}${daysHTML()}</div>`};
  }
  /* 正在打字的輸入框（k）留在原地，只換它前後的東西：整個換掉的話，注音組到一半的字會散掉、手機鍵盤會閃。o＝現在的、n＝新畫的，nk＝新的那一個輸入框 */
  const around=(o,n,k,nk)=>{const a=[...o.childNodes].find(x=>x.contains(k)),xs=[...n.childNodes],i=xs.findIndex(x=>x.contains(nk));
    [...o.childNodes].forEach(x=>{if(x!==a)x.remove()});xs.forEach((x,j)=>{if(j<i)a.before(x);else if(j>i)o.append(x)});
    if(a!==k){a.className=xs[i].className;around(a,xs[i],k,nk)}};
  /* 重畫：內容一樣就不動；同一區捲到哪裡、輸入到哪裡都留著（換分段、換一週＝從頭看起；橫排的部門、對象一律留著） */
  const put=(el,h)=>{if(!el||el._h===h)return false;const k=C.seg+C.step+(C.seg==="meet"?"":C.d0),keep=el._k===k,at=new Map([...el.querySelectorAll(".cy-sc,.cy-pks,.cy-ds,.cy-sel")].map(x=>[x.className,[x.scrollLeft,x.scrollTop]])),f=document.activeElement,t=document.createElement("template"),inp=f&&el.contains(f)&&[["[data-cyq]",C.q],["[data-cywho]",C.who]].filter(([x,v])=>f.matches(x)&&f.value===v).map(x=>x[0])[0],fk=!inp&&f&&el.contains(f)?["data-cy","data-cypk","data-cydep","data-cyit","data-cynew","data-cygo","data-cyc"].map(a=>f.getAttribute(a)&&`[${a}="${CSS.escape(f.getAttribute(a))}"]`).find(Boolean):"";
    el._h=h;el._k=k;t.innerHTML=h;const ni=inp&&t.content.querySelector(inp);if(ni)around(el,t.content,f,ni);else el.replaceChildren(t.content);at.forEach(([l,t],c)=>{const x=el.getElementsByClassName(c)[0];if(x){x.scrollLeft=l;if(keep)x.scrollTop=t}});
    if(fk){const b=el.querySelector(fk);if(b)b.focus({preventScroll:true})}
    return true};
  function paint(how){
    const h=C.host;if(!h)return;const b=bodyHTML(),x=h.querySelector(".cy");
    x.classList.toggle("nar",narrow());x.classList.toggle("gate",!!b.gate);{const w=!b.gate&&waiting();x.classList.toggle("wait",w);x.setAttribute("aria-busy",w)}x.dataset.seg=C.seg;x.dataset.step=C.step;
    h.querySelector(".cy-seg").hidden=!U.u&&!(EVER&&U.u===undefined);
    const add=h.querySelector(".cy-add");add.hidden=!!b.gate||C.seg==="meet"||!(DB.on||edits().length);
    put(h.querySelector(".cy-l"),b.side||"");const m=h.querySelector(".cy-r"),moved=put(m,b.main);
    const g=h.querySelector(".cy-go");g.classList.toggle("on",!!b.go);g.inert=!b.go;if(b.go)g.firstElementChild.textContent=b.go;
    if(how&&moved&&!reduceMotion()){const t=m.querySelector(".cy-sc")||m.firstElementChild;if(t)t.animate([{transform:`translateX(${how*28}px)`,opacity:0},{transform:"none",opacity:1}],{duration:MO.base,easing:MO.out})}
    if(C.hot){const e=h.querySelector(".cy-it.hot");if(e){e.scrollIntoView({block:"nearest",behavior:reduceMotion()?"auto":"smooth"});clearTimeout(C.hotT);C.hotT=setTimeout(()=>{C.hot="";e.classList.remove("hot");m._h=""},2400)}}
  }
  const shift=(d,how)=>{const dir=d>C.d0?1:-1;C.d0=d;C.mon=ymOf(d);paint(how===undefined?dir:how);more()};

  /* ---------- 新增、修改 ---------- */
  /* 預設的開始：那天第一個沒有別的事的整點（今天＝下一個整點起、最晚 22 點，結束才不會跨到明天；其他天、還沒天亮＝10 點起）。
     沒指定哪一天時從今天起；晚上九點以後今天已經沒有整格的時段，改從明天 */
  const freeHr=d=>{const c=[["u:"+me(),calOf("u:"+me())]],n=new Date().getHours()+1,h0=d===today()&&n>=H0?Math.min(H1,n):10;for(let h=h0;h<H1;h++)if(!busyNames(c,`${d} ${hr(h)}`,`${d} ${hr(h+1)}`).length)return hr(h);return hr(h0)},dayFrom=()=>new Date().getHours()<H1-1?today():addDays(today(),1);
  /* 標題下面跟著時間變的紅字（撞到什麼事、誰沒空）：只提醒、不擋；text() 回空字串＝不出現 */
  function noteBind(f,text){const n=document.createElement("p");n.className="dlg-note cy-bz";n.setAttribute("aria-live","polite");f.querySelector(".sec-h").after(n);
    const show=()=>{n.textContent=text();n.hidden=!n.textContent};f.querySelectorAll("input").forEach(x=>x.addEventListener("change",show));show()}
  const segEnd=(d,t)=>{const h=+t.slice(0,2)+1;return h>23?[addDays(d,1),hr(0,+t.slice(3))]:[d,hr(h,+t.slice(3))]};
  /* 時間卡的連動：開始改了、結束跟著移（長度不變）；整天＝不用選時刻；好幾天＝多一顆結束日期（沒勾＝同一天） */
  function whenBind(f){
    const g=n=>f.querySelector(`[name="${n}"]`),box=n=>g(n).closest(".ts-f"),min=t=>+t.slice(0,2)*60+ +t.slice(3),on=n=>!!g(n)&&g(n).checked;let d0=g("sd").value,t0=g("st").value;
    const sync=()=>{f.classList.toggle("allday",on("all"));f.classList.toggle("multi",on("multi"));if(g("ed")&&g("sd").value&&(on("multi")?g("ed").value<=g("sd").value:g("ed").value!==g("sd").value))tsSet(box("ed"),addDays(g("sd").value,on("multi")?1:0))};
    g("sd").addEventListener("change",()=>{const d=g("sd").value;if(!d)return;if(on("multi")&&g("ed").value&&d0)tsSet(box("ed"),addDays(g("ed").value,diff(d0,d)));d0=d;sync()});
    g("st").addEventListener("change",()=>{const t=g("st").value,e=g("et").value;if(t&&e&&t0&&!on("multi")&&min(e)>min(t0)){const m=Math.min(1435,min(e)+min(t)-min(t0));if(m>min(t))tsSet(box("et"),hr(Math.floor(m/60),m%60))}t0=t||t0});
    ["all","multi"].forEach(n=>g(n)&&g(n).addEventListener("change",sync));sync();
  }
  const deadNow=()=>{toast("現在還不能存，稍後再試")};
  async function edit(i,day){
    if(!F)return;const isMy=i&&i.k==="my",isD=i&&i.k==="dept",ds=edits();
    if(!i&&!DB.on&&!ds.length)return deadNow();
    const d=day||(C.d0>today()?C.d0:dayFrom()),t=freeHr(d),[ed,et]=i?[i.e,i.t1]:segEnd(d,t),own=mine(),who=[...(DB.on?[["me","我自己"]]:[]),...(own.length?own:ds).map(x=>[x,dn(x)])];
    const fs=[...(!i&&who.length>1?[{name:"who",label:"誰的行程",type:"pick",value:C.lastWho&&who.some(w=>w[0]===C.lastWho)?C.lastWho:who[0][0],options:who}]:[]),
      {name:"title",label:"名稱",value:i?(isD?i.r.title:i.title):""},
      {type:"when",label:"時間",parts:[{kind:"date",name:"sd",value:i?i.s:d,label:"日期"},{kind:"time",name:"st",value:i?i.t0:t,label:"開始"},"–",{kind:"date",name:"ed",value:ed,label:"結束日期",cls:"ts-ed"},{kind:"time",name:"et",value:et,label:"結束",clear:true}],checks:[["all","整天",i&&!i.t0],["multi","好幾天",ed!==(i?i.s:d)]]},
      {name:"place",label:"地點",value:i?i.place:""}];
    /* 表單 → 起訖字串：整天只有日期；沒選結束時刻＝沒有結束（好幾天的算到那天最後） */
    const read=o=>{const all=o.all==="on",ed=o.multi==="on"?o.ed:o.sd,far=ed>o.sd;return {title:o.title,place:o.place||"",start:all?o.sd:`${o.sd} ${o.st}`,end:all?(far?ed:""):o.et?`${ed} ${o.et}`:far?ed+" 23:55":""}};
    /* 按下去、寫成功了視窗才關：沒連上網路時視窗留著，寫的字不會不見；別人剛改過＝關掉換成最新的 */
    let stale=null;const tr={},put=async(x,w)=>{
      if(isMy||w==="me"){const id=await F.myPut(cfg,isMy?i.r.id:"",x);DB.my=DB.my.filter(r=>r.id!==id).concat({id,...x,end:x.end||(x.start.length>10?plusH(x.start):x.start),allDay:x.start.length===10});C.hot="m:"+id;return}
      const dd=isD?i.dept:w,{id,rev}=await F.deptPut(cfg,dd,isD?i.r.id:"",{...x,rev:isD?i.r.rev:0},tr[dd]=tr[dd]||{}),ym=ymOf(x.start),m=DB.ev.has(ym)?ym:"+";evDrop(id);   /* 那個月還沒讀過＝先放在 "+"（約時間也是）：不能算成那個月讀過了，不然那個月別的事會不見 */
      DB.ev.set(m,(DB.ev.get(m)||[]).concat({id,dept:dd,cardId:isD?i.r.cardId:"",title:x.title,place:x.place,start:x.start,end:x.end,allDay:x.start.length===10,toIssue:false,pub:false,rev}));C.hot="d:"+id};
    /* 跟哪些事撞到：自己的＝我的日曆上全部＋課表，部門的＝那個部門的 */
    const hits=f=>{const o=Object.fromEntries(new FormData(f)),w=i?isMy?"me":i.dept:o.who||who[0][0];if(!o.sd||o.all!=="on"&&!o.st)return "";
      const x=read(o),b=busyOf(mk(w==="me"?"my":"dept","",x));if(!b||b[1]<=b[0])return "";
      const xs=(w==="me"?items(false):items(true).filter(y=>y.dept===w)).filter(y=>(!i||y.key!==i.key)&&(c=>c&&c[0]<b[1]&&c[1]>b[0])(busyOf(y))).map(y=>`「${y.title}」`);
      if(w==="me"&&x.start.length>10&&busyNames([["u:"+me(),{week:calOf("u:"+me()).week,busy:[]}]],...b).length)xs.push("課表上的事");
      return xs.length?`這時候有${listT(xs)}`:""};
    const v=await ask(i?"改行程":"新增行程",fs,{en:i?"EDIT":"NEW",ok:i?"存好":"加上去",danger:i&&(isMy||canDel(i))?"刪除":"",alt:isD&&i.r.cardId?"看卡片":"",focus:i?false:'[name="title"]',init:f=>{whenBind(f);noteBind(f,()=>hits(f))},
      note:isD&&i.r.cardId?`${dn(i.dept)}的卡片${DB.cards.get(i.r.cardId)?`「${DB.cards.get(i.r.cardId)}」`:""}`:"",
      validate:async o=>{if(!o.title)return "請寫名稱";if(o.title.length>100)return "名稱最多 100 個字";if((o.place||"").length>200)return "地點最多 200 個字";if(!o.sd)return "請選日期";if(o.all!=="on"&&!o.st)return "請選開始時刻，或勾整天";
        const x=read(o);if(x.end&&x.end<=x.start)return "結束要晚於開始";
        try{await busyRun(()=>put(x,i?"":o.who||who[0][0]),"儲存中…")}catch(e){if(!e||e.code!=="conflict")return errOf(e);stale=e}return ""}});
    if(!v)return;if(v==="alt")return toDept(i.dept);
    if(v==="delete")return del(i);
    if(stale){toast(errOf(stale));return load(true)}
    const x=read(v),w=i?"":v.who||who[0][0];if(!i)C.lastWho=w;
    Sfx.play("ok");toast(i?"已改好":"已加上");const sd=x.start.slice(0,10);if((x.end||sd).slice(0,10)<C.d0||sd>end())shift(sd);else paint();   /* 還看得到就留在原位（好幾天的事常常從更早開始） */
    if(C.seg==="all"&&(isMy||w==="me"))setSeg("my");
    syncFree();more();
  }
  const evDrop=id=>DB.ev.forEach((a,m)=>DB.ev.set(m,a.filter(r=>r.id!==id)));
  const canDel=i=>i.k==="dept"&&canEdit(i.dept)&&!i.r.cardId&&!i.r.pub&&(DB.on||U.r.super===true);
  async function del(i){
    if(await ask(`刪除「${i.title}」？`,[],{danger:"刪除"})!=="delete")return;
    try{await busyRun(()=>i.k==="my"?F.myDel(cfg,i.r.id):F.deptDel(cfg,i.dept,i.r.id),"刪除中…")}catch(e){return toast(errOf(e))}
    if(i.k==="my")DB.my=DB.my.filter(r=>r.id!==i.r.id);else evDrop(i.r.id);
    toast("已刪除");paint();syncFree();
  }
  const toDept=(d,q="&tab=live")=>PageFx.leave(`index.html?d=${encodeURIComponent(d)}${q}`);

  /* ---------- 點開一筆 ---------- */
  const line=(t,v)=>v?`<p><span>${t}</span><b>${esc(v)}</b></p>`:"",info=(...l)=>`<div class="cy-inf">${l.join("")}</div>`;
  const invLines=x=>info(line("時間",whenT(mk("got","",x))),line("地點",x.place),line("誰約的",`${nameOf(x.from)}${x.fromDept?`（${dn(x.fromDept)}）`:""}`),line("還約了",listT(x.with.filter(w=>w!=="u:"+me()&&w!=="d:"+x.toDept).map(tokName))));
  async function openItem(key){
    const i=[...items(true),...items(false)].find(x=>x.key===key);if(!i)return;
    if(i.k==="my")return edit(i);
    if(i.k==="sent")return openSent(i);
    if(i.k==="got")return openGot(i.x);
    if(i.k==="proj"){if(await ask(i.title,[],{en:"PROJECT",body:info(line("時間",whenT(i)),line("部門","活動專案")),ok:"看專案",cancel:"關閉",focus:false}))toDept("events","&proj="+encodeURIComponent(i.pid));return}
    const mt=i.r.id.split("__meet_")[1];
    if(canEdit(i.dept)&&mt&&DB.on){const x=await busyRun(()=>F.invite(cfg,mt)).catch(()=>null);if(x)return openGot(x)}
    if(canEdit(i.dept)&&!i.r.pub&&!i.r.toIssue)return edit(i);
    const c=i.r.cardId&&DB.cards.get(i.r.cardId),ok=canEdit(i.dept),v=await ask(i.title,[],{en:"DETAIL",body:info(line("時間",whenT(i)),line("地點",i.place),line("部門",dn(i.dept)),line("卡片",c&&c!==i.title?c:"")),ok:ok?"到部門頁改":DB.on?`約${dn(i.dept)}`:"知道了",cancel:ok||DB.on?"關閉":"",focus:false});
    if(!v)return;if(ok)return toDept(i.dept);if(DB.on)meetWith(["d:"+i.dept]);
  }
  /* 補名稱要連線：等的時候日曆關掉了（C.host 空的）就不再跳視窗 */
  async function openGot(x){
    await extras();if(!C.host)return;const own=x.from===me();if(await ask(x.title,[],{en:"MEETING",body:invLines(x),ok:"知道了",cancel:"",alt:own?"":"改成沒空",focus:false})==="alt")reply(x,false);
  }
  /* 帶著對象直接看有空的時間（全會的「約○○」、有人沒空的「換個時間」）；手機＝第二步 */
  function meetWith(pk,re=null){C.pk=pk;C.who="";if(narrow())stepWhen(true);setSeg("meet",re)}
  const again=x=>meetWith(x.with.filter(p=>p!=="u:"+me()),{mid:x.mid,title:x.title,place:x.place,t:whenT(mk("got","",x))});
  const ST={pending:"等回覆",accepted:"可以",declined:"沒空",cancelled:"已取消"};
  async function openSent(i,fresh){
    const no=i.xs.some(x=>x.st==="declined"),wait=i.xs.some(x=>x.st==="pending");   /* 主要的那顆＝接下來最可能要做的：有人沒空＝換時間、還沒回＝提醒、都可以＝看完了 */
    await extras();if(!C.host)return fresh&&toast("送出了");const v=await ask(fresh?"送出了":i.title,[],{en:fresh?"SENT":"MEETING",body:info(line("名稱",fresh?i.title:""),line("時間",whenT(i)),line("地點",i.place))+`<div class="cy-inf cy-sts">${i.xs.map(x=>`<p class="${esc(x.st)}"><b>${esc(toName(x))}</b><span>${ST[x.st]||""}</span></p>`).join("")}${ownOf(i).map(p=>`<p class="accepted"><b>${esc(tokName(p))}</b><span>已放進日曆</span></p>`).join("")}</div>`,ok:no?"換個時間":wait?SHARE()?"傳訊息提醒":"複製訊息":"知道了",cancel:no||wait?"關閉":"",alt:fresh?"":"取消這次約",focus:false});
    if(v==="alt"){if(await ask("取消這次約時間？",[],{danger:"取消這次約",note:"對方的日曆上也會拿掉"})!=="delete")return;
      try{await busyRun(()=>F.cancel(cfg,i.xs[0].mid),"取消中…")}catch(e){return toast(errOf(e))}
      toast("已取消");await refresh(true);return}
    if(v&&no)again(i.xs[0]);else if(v&&wait)share(i);
  }
  /* 提醒對方：手機叫出分享（LINE…），電腦與不支援分享的複製文字，複製也不行就把文字秀出來 */
  const SHARE=()=>!!navigator.share&&matchMedia("(pointer:coarse)").matches;
  async function share(i){
    const text=`${i.title}\n${whenT(i)}${i.place?`\n${i.place}`:""}\n可以嗎？在這裡回覆：`,url=new URL("home.html?cal=1",location.href).href;
    if(SHARE())try{await navigator.share({text,url});return}catch(e){if(e&&e.name==="AbortError")return}
    try{await navigator.clipboard.writeText(text+url);toast("已複製，貼給對方就好")}catch(_){ask("把這段傳給對方",[{name:"t",label:"訊息",type:"textarea",rows:6,value:text+url}],{en:"MESSAGE",ok:"好了",cancel:""})}
  }
  /* 回答邀約：卡片留在原位寫「已回覆」，按錯馬上可以改（下一張不會補到手指底下）；關掉日曆才收走 */
  async function reply(x,ok){
    try{await busyRun(()=>F.answer(cfg,x.id,ok),"回覆中…")}catch(e){toast(errOf(e));C.ans.delete(x.id);return refresh(true)}
    Sfx.play(ok?"ok":"no");toast(ok?"已回覆可以，也放進日曆了":"已回覆沒空");DB.inb=DB.inb.filter(i=>i.id!==x.id);C.ans.set(x.id,{...x,ans:ok});
    if(ok&&!narrow()){const d=x.start.slice(0,10);C.hot=x.toDept?`d:${x.toDept}__meet_${x.id}`:"g:"+x.id;if(d<C.d0||d>end()){C.d0=d;C.mon=ymOf(d)}}   /* 手機不捲走：下一張邀約還在原位 */
    paint();badgePaint();await refresh(true);
  }

  /* ---------- 約時間：送出 ---------- */
  async function invite(a){
    if(!DB.on)return toast("邀約還沒開通");if(!C.pk.length)return toast("先選要約的人或部門");
    const d=a.slice(0,10),t=a.slice(11),[,et]=segEnd(d,t),cs=target(),who=C.pk.map(tokName),own=C.pk.filter(p=>p[0]==="d"&&mine().includes(p.slice(2))).map(p=>p.slice(2)),only=own.length===C.pk.length;
    const at=f=>{const g=n=>f.querySelector(`[name="${n}"]`).value;return g("sd")&&g("st")&&g("et")?[`${g("sd")} ${g("st")}`,`${g("sd")} ${g("et")}`]:null};
    const re=C.re,tr={};let xs=null,left=false;   /* 送成功視窗才關；換時間的＝新的送出後才取消舊的（left＝舊的沒取消到） */
    const send=async v=>{xs=await F.send(cfg,{title:v.title,place:v.place,start:`${v.sd} ${v.st}`,end:`${v.sd} ${v.et}`,fromDept:mine()[0]||"",uids:C.pk.filter(p=>p[0]==="u").map(p=>p.slice(2)),depts:C.pk.filter(p=>p[0]==="d").map(p=>p.slice(2)),own},tr);if(re)await F.cancel(cfg,re.mid).catch(()=>{left=true})};
    const v=await ask(`約${listT(who)}`,[{name:"title",label:"名稱",value:re?re.title:"開會"},{type:"when",label:"時間",parts:[{kind:"date",name:"sd",value:d,label:"日期"},{kind:"time",name:"st",value:t,label:"開始"},"–",{kind:"time",name:"et",value:et,label:"結束"}]},{name:"place",label:"地點",value:re?re.place:""}],
      {en:"INVITE",ok:only?"放進日曆":"送出邀約",note:re?`送出後會取消原本 ${re.t} 那一次`:"",focus:false,validate:async o=>{if(!o.title)return "請寫名稱";if(o.title.length>100)return "名稱最多 100 個字";if((o.place||"").length>200)return "地點最多 200 個字";const s=`${o.sd} ${o.st}`,e=`${o.sd} ${o.et}`;if(e<=s)return "結束要晚於開始";if(s<=nowS())return "這個時間已經過了";
          try{await busyRun(()=>send(o),"送出中…")}catch(e){return errOf(e)}return ""},
        init:f=>{whenBind(f);noteBind(f,()=>{const w=at(f),b=w&&w[1]>w[0]?busyNames(cs,...w):[];return b.length?`${listT(b)} 這時候有事`:""});
          const t=f.querySelector('[name="title"]');t.addEventListener("focus",()=>setTimeout(()=>{if(t.value==="開會")t.select()}))}});   /* 預設的名稱：點進去就全選，直接打就換掉 */
    if(!v)return;
    Sfx.play("ok");C.pk=[];C.who="";C.step="who";await popSub();
    if(re&&!left){DB.meets.forEach((a,k)=>DB.meets.set(k,a.filter(x=>x.mid!==re.mid)));DB.inb=DB.inb.filter(x=>x.mid!==re.mid);badgePaint()}
    const ym=ymOf(v.sd),m=DB.meets.has(ym)?ym:"+";DB.meets.set(m,(DB.meets.get(m)||[]).concat(xs));if(own.length)DB.ev.clear();
    C.hot=xs.length?"s:"+xs[0].mid:"";if(v.sd<C.d0||v.sd>end()){C.d0=v.sd;C.mon=ym}
    setSeg("my");syncFree();
    if(xs.length){const i=meetItems().find(y=>y.key==="s:"+xs[0].mid);if(i)openSent(i,true)}else toast("已放進日曆");
    if(left)toast("原本那一次沒有取消到，點開它再取消");
  }

  /* ---------- 每週沒空的時段（課表）：點或按住滑過去塗滿 ---------- */
  async function weekEdit(){
    try{const x=await busyRun(()=>F.free(cfg,me(),true),"讀取中…");DB.free.set(me(),x)}catch(e){return toast(errOf(e))}   /* 另一台裝置可能剛改過：照最新的改 */
    if(!C.host)return;
    const on=new Set((DB.free.get(me())||{week:[]}).week);let mode=true;
    const body=`<div class="cy-wg"><div class="cy-wgg" data-wg><span></span>${[..."一二三四五六日"].map(x=>`<b>${x}</b>`).join("")}${Array.from({length:H1-H0},(_,i)=>H0+i).map(h=>`<i class="num">${h}–${h+1}</i>${[1,2,3,4,5,6,7].map(d=>`<button type="button" data-w="${d}-${pad(h)}" aria-pressed="${on.has(`${d}-${pad(h)}`)}" aria-label="週${"一二三四五六日"[d-1]} ${hr(h)}"></button>`).join("")}`).join("")}</div></div>`;
    const save=async()=>{try{DB.free.set(me(),await busyRun(()=>F.setFree(cfg,{week:[...on].sort()}),"儲存中…"));return ""}catch(e){return errOf(e)}};
    const v=await ask("每週沒空的時段",[],{en:"WEEKLY",note:"點一下或按住滑過去，把上課、打工的時段塗滿。別人只看得到有沒有空，看不到你在做什麼。",body,ok:"存好",alt:on.size?"清空":"",focus:false,validate:()=>save(),init:f=>{
      const g=f.querySelector("[data-wg]"),set=(b,v)=>{if(!b||on.has(b.dataset.w)===v)return;v?on.add(b.dataset.w):on.delete(b.dataset.w);b.setAttribute("aria-pressed",v);Sfx.play("roll")};
      g.addEventListener("pointerdown",e=>{const b=e.target.closest("[data-w]");if(!b||e.button)return;e.preventDefault();mode=!on.has(b.dataset.w);set(b,mode);try{g.setPointerCapture(e.pointerId)}catch(_){}
        const mv=x=>{const n=document.elementFromPoint(x.clientX,x.clientY),c=n&&n.closest&&n.closest("[data-w]");if(c&&g.contains(c))set(c,mode)},up=()=>{g.removeEventListener("pointermove",mv);g.removeEventListener("pointerup",up);g.removeEventListener("pointercancel",up)};
        g.addEventListener("pointermove",mv);g.addEventListener("pointerup",up);g.addEventListener("pointercancel",up)});
      g.addEventListener("click",e=>{const b=e.target.closest("[data-w]");if(b&&!e.detail)set(b,!on.has(b.dataset.w))});   /* 鍵盤 Enter／空白鍵 */
    }});
    if(!v)return;if(v==="alt"){on.clear();const m=await save();if(m)return toast(m)}
    toast(on.size?"課表存好了":"已清空");paint();
  }

  /* ---------- 操作 ---------- */
  function setSeg(k,re=null){
    const a=SEGS.findIndex(s=>s[0]===C.seg),b=SEGS.findIndex(s=>s[0]===k);C.seg=k;C.auto=false;C.drop=false;C.q="";C.re=re;if(C.ls)C.ls.set(k);if(k!=="meet"&&C.step==="when")stepWho();
    paint(Math.sign(b-a)||undefined);more();if(k==="meet"){loadPeople(true);loadPicked(true)}
  }
  /* 手機「約時間」的第二步（看有空的時間）多推一筆瀏覽紀錄：系統返回鍵回到選人（home.js 的 popstate 呼叫 back），不會整層關掉 */
  function stepWhen(later){C.step="when";try{history.pushState({hmLayer:"cal",sub:1},"")}catch(_){}if(!later)paint(1)}
  function stepWho(){if(history.state&&history.state.sub)history.back();else back()}
  /* 送出後從第二步退掉那一筆，等退好（popstate）再開下一個視窗：視窗開著時收到的 popstate 會被當成按了返回 */
  const popSub=()=>history.state&&history.state.sub?new Promise(r=>{addEventListener("popstate",r,{once:true});setTimeout(r,600);history.back()}):null;
  function back(){if(C.step!=="when")return;C.step="who";paint(-1)}
  function pick(p){
    if(p==="all"){const all=window.BOARD_DEPTS.map(d=>"d:"+d.id),on=all.every(x=>C.pk.includes(x));C.pk=C.pk.filter(x=>!all.includes(x));if(!on)C.pk.push(...all)}
    else C.pk=C.pk.includes(p)?C.pk.filter(x=>x!==p):[...C.pk,p];
    if(!C.pk.length)C.re=null;
    Sfx.play("move");paint();if(DB.err)refresh();else loadPicked();
  }
  function onClick(e){
    const q=s=>{const x=e.target.closest(s);return x&&C.host.contains(x)?x:null};let b;
    if(b=q("[data-cyun]")){C.pk=C.pk.filter(p=>p!==b.dataset.cyun);if(C.pk.length)return paint();C.re=null;return stepWho()}
    if(b=q("[data-cypk]"))return pick(b.dataset.cypk);
    if(b=q("[data-cydep]")){C.dep=b.dataset.cydep;Sfx.play("move");paint();const x=C.host.querySelector(`.cy-ds [aria-pressed="true"]`);if(x)x.scrollIntoView({block:"nearest",inline:"center",behavior:reduceMotion()?"auto":"smooth"});return extras()}
    if(b=q("[data-cyc]"))return invite(b.dataset.cyc);
    if(b=q("[data-cyre],[data-cyhu]")){const id=b.closest("[data-iv]").dataset.iv,x=DB.inb.find(i=>i.id===id&&i.no);if(!x)return;if(b.dataset.cyre!==undefined)return again(x);F.hush(x);DB.inb=DB.inb.filter(i=>i!==x);paint();badgePaint();return}
    if(b=q("[data-cyans]")){const id=b.closest("[data-iv]").dataset.iv,x=C.ans.get(id)||DB.inb.find(i=>i.id===id);if(x)reply(x,b.dataset.cyans==="1");return}
    if(b=q("[data-cyit]"))return openItem(b.dataset.cyit);
    if(b=q("[data-cyto]")){C.drop=false;C.q="";C.hot=b.dataset.cyto;const k=b.dataset.cyto[0];if(C.seg==="my"&&(k==="p"||k==="d"&&!items(false).some(i=>i.key===C.hot)))setSeg("all");if(!vis().some(i=>i.key===C.hot))C.dep="";return shift(b.dataset.d,0)}
    if(b=q("[data-cynew]"))return edit(null,b.dataset.cynew);
    if(b=q("[data-cygo]")){C.drop=false;return shift(b.dataset.cygo)}
    if(b=q("[data-cy]")){const k=b.dataset.cy;
      if(k==="next"||k==="prev")shift(addDays(C.d0,k==="next"?7:-7));else if(k==="today")shift(today());
      else if(k==="mnext"||k==="mprev"){C.mon=ymAdd(C.mon,k==="mnext"?1:-1);paint();more()}
      else if(k==="drop"){C.drop=!C.drop;if(!C.drop)C.q="";paint();const p=C.host.querySelector(".cy-dp");if(p&&!reduceMotion())p.animate([{transform:"translateY(-12px)",opacity:0},{transform:"none",opacity:1}],{duration:MO.base,easing:MO.out})}
      else if(k==="add")edit(null);else if(k==="week")weekEdit();else if(k==="who")stepWho();else if(k==="when")stepWhen();
      else if(k==="login")login();else if(k==="apply")Onboard.apply();else if(k==="retry"){DB.err="";paint();boot().then(()=>F.wake(cfg).catch(()=>{})).then(()=>refresh(true)).catch(()=>{})}
      return}
    const d=q("[data-cyday]");if(d&&!d.querySelector(".cy-dh").disabled&&e.target.closest(".cy-its,.cy-d")&&!e.target.closest("button"))edit(null,d.dataset.cyday);   /* 點那天空白的地方＝加在那天 */
  }
  /* 直接叫出 Google 登入；LINE、IG 內建瀏覽器不能登入：交給新手引導的「用瀏覽器開啟」 */
  async function login(){
    if(Onboard.inApp())return Onboard.open("auth");
    let c="";try{await boot();c=await A.signIn()}catch(e){c=e&&e.code||"error"}
    if(c&&c!=="redirect"&&!/popup-closed-by-user|cancelled-popup-request/.test(c))toast(c==="auth/network-request-failed"?"沒有連上網路，稍後再試":"登入沒有成功，再試一次");
  }
  function onInput(e){
    const t=e.target;if(t.matches("[data-cyq]")){const was=C.q;C.q=t.value;const r=C.host.querySelector("[data-cyres]");if(r)r.innerHTML=resHTML();if(!was&&C.q)more().then(()=>{const x=C.host&&C.host.querySelector("[data-cyres]");if(x)x.innerHTML=resHTML()});return}
    if(t.matches("[data-cywho]")){C.who=t.value;paint()}
  }
  /* 開著過夜：昨天停在「今天」的，回到畫面時換成新的今天；正在看別的日子就不動 */
  const newDay=()=>{const t=today();if(C.day!==t&&C.d0===C.day){C.d0=t;C.mon=ymOf(t)}C.day=t};
  /* 切回這個分頁：另一個分頁剛改的馬上跟上（那邊存檔時，這台裝置存的已經作廢）；離開超過兩分鐘才全部連線重讀 */
  const onSize=()=>paint(),onSee=()=>{if(document.hidden)return;newDay();const old=Date.now()-C.at>12e4;if(old)C.at=Date.now();refresh(old)};
  addEventListener("pageshow",e=>{if(e.persisted){newDay();refresh()}});   /* 從部門頁退回來、瀏覽器直接拿出留著的主頁（bfcache）：也跟上 */
  function mount(host){
    Object.assign(C,{host,seg:"my",auto:true,d0:today(),day:today(),mon:ymOf(today()),q:"",drop:false,step:"who",who:"",dep:"",hot:"",at:Date.now()});C.ans.clear();
    host.innerHTML=`<div class="cy"><header class="cy-h"><h2 class="sec-h cy-ti" data-en="CALENDAR">日曆</h2><div class="lseg glass cy-seg" role="tablist" aria-label="日曆顯示" hidden><span class="lseg-lens" aria-hidden="true"></span>${SEGS.map(([k,t])=>`<button type="button" role="tab" data-k="${k}" aria-selected="${k==="my"}">${t}</button>`).join("")}</div>
      <span class="cy-ac"><button type="button" class="cy-add" data-cy="add" aria-label="新增行程" hidden>${ico("plus","solo")}<span>新增</span></button><button type="button" class="hm-round hm-ly-x" aria-label="關閉">${ico("close","solo")}</button></span></header>
      <aside class="cy-l"></aside><div class="cy-r"></div><button type="button" class="cy-go" data-cy="when" inert><span></span>${ico("next","solo")}</button></div>`;
    C.ls=new LiquidSeg(host.querySelector(".cy-seg"),{onPick:k=>setSeg(k)});
    host.addEventListener("click",onClick);host.addEventListener("input",onInput);NARROW.addEventListener("change",onSize);document.addEventListener("visibilitychange",onSee);
    paint();if(FB)boot().then(()=>refresh(false,true)).catch(()=>{});
  }
  function unmount(){if(!C.host)return;C.host.removeEventListener("click",onClick);C.host.removeEventListener("input",onInput);NARROW.removeEventListener("change",onSize);document.removeEventListener("visibilitychange",onSee);C.ls.destroy();C.ls=null;C.host=null}   /* 畫面留著淡出，home.js 再整層拿掉 */
  /* 主頁日曆鈕上的數字＝等我回覆的邀約；登入過的裝置（fb-account.js 記的 board-ensured:UID）才在閒下來時去查 */
  function badgePaint(){const b=document.getElementById("hmCalN");if(!b)return;const n=DB.on?DB.inb.length:0;b.textContent=n||"";b.hidden=!n}
  function badge(){if(FB&&EVER)boot().catch(()=>{})}
  return {mount,unmount,badge,back};
})();
