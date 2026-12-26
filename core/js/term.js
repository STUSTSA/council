/* 核心｜學期分界（2026-12-25，DievE：「到下學期開學前的資料會自動歸納成上學期的檢視區域」）。只在新資料庫（firestore）的部門有作用。
   只回答兩件事：某一天是哪一個學期、現行畫面從哪一天開始讀（cut）。不碰畫面、不寫資料。
   - 開學日：內建學校行事曆的（DAYS），加上總管理員在「系統管理 → 開學日」改過的（org/config 的 termStart：一個日期，或每學期一個的日期陣列）；同一個學期以改過的為準。
     改過的日期每次連線讀部門時順便拿到（store-firestore.js 呼叫 learn），記在這台裝置，下次開頁第一次讀就知道要從哪一天讀起。
   - 上下學期看開學日的月份：8 月以後＝那一年的上學期，1～7 月＝前一年入學的下學期（跟甘特圖的上下學期同一條線）。
   - 過了下一個開學日，之前完成的東西就不在現行畫面讀，改在「設定 → 學期資料」看（termdata.js）。資料沒有搬、沒有刪、也沒有另外做記號：把開學日往後改就全部回到現行畫面。
   - 還在第一個學期、或下一個開學日沒有設＝cut() 是空字串＝照以前全部讀。
   store.js 之前載入（看板與主頁都有），這時 util.js 還沒載入，所以日期自己算（UTC，沒有時區與日光節約的問題）。 */
window.Term=(()=>{
  const KEY="board-terms",DAY=864e5;
  /* 模擬器測試預設只有第一個開學日（舊測試不會因為真的過了 2027/2/22 而少讀資料）；要測學期分界時 cfg.emulator.terms＝true（同 fs-cache.js 的 emulator.cache） */
  const emu=(CFG.firebase||{}).emulator,DAYS=[CFG.term.start,...(emu&&!emu.terms?[]:["2027-02-22"])];   /* 南臺科大 115 學年度行事曆「正式上課」：第 1 學期 2026/9/7（dept/config.js）、第 2 學期 2027/2/22 */
  const ms=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d||"")),t=m?Date.UTC(+m[1],m[2]-1,+m[3]):NaN;return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d?t:NaN};
  const ok=d=>typeof d==="string"&&Number.isFinite(ms(d));
  const add=(d,n)=>new Date(ms(d)+n*DAY).toISOString().slice(0,10);
  const mon=d=>add(d,-((new Date(ms(d)).getUTCDay()+6)%7));   /* 那一週的週一（跟 views.js 的 wkStart 同一種週） */
  const of=d=>{const y=+d.slice(0,4),up=+d.slice(5,7)>=8;return {y:y-(up?1911:1912),s:up?"up":"down"}};
  const no=d=>{const t=of(d);return t.y*2+(t.s==="down")};   /* 學期的先後（同一個學期＝同一個數字） */
  const today=()=>StoreMap.fmtTaipei(Date.now(),true);
  let own=null,memo=null;
  const mine=()=>{if(!own){try{own=JSON.parse(localStorage.getItem(KEY)||"[]")}catch(_){}own=Array.isArray(own)?own.filter(ok):[]}return own};
  /* 每個學期 {id,y（學年度）,s（up／down）,name,from（開學日）,lo,hi}：lo～hi＝這個學期涵蓋的日子（含 lo、不含 hi，切在週一，一週不會分到兩個學期）；
     最早的學期 lo 是空的（更早的也算進去，不會有資料掉在外面），還沒有下一個開學日的 hi 是空的 */
  function list(){
    if(memo)return memo;
    const m=new Map(),base=DAYS.filter(ok);[...base,...mine().filter(d=>!base.length||no(d)>=no(base[0]))].forEach(d=>m.set(no(d),d));   /* 比第一個學期（dept/config.js 的開學日）還早的不收：不會因為一個填錯的日期就把資料收起來 */
    const a=[...m.values()].sort();
    return memo=a.map((from,i)=>{const t=of(from);return {i,id:t.y+t.s,...t,name:`${t.y} 學年度${t.s==="up"?"上":"下"}學期`,from,lo:i?mon(from):"",hi:a[i+1]?mon(a[i+1]):""}});
  }
  const now=(d=today())=>{const a=list();return a.filter(t=>t.from<=d).pop()||a[0]||null};
  const next=()=>{const t=now();return t&&list()[t.i+1]||null};
  const past=()=>{const t=now();return t?list().slice(0,t.i).reverse():[]};
  return {
    ok,add,mon,today,list,now,next,past,
    /* 讀到 org/config 的 termStart 時呼叫；空的＝沒有改過，用內建的 */
    learn(v){const a=[...new Set((Array.isArray(v)?v:[v]).filter(ok))].sort();if(JSON.stringify(a)===JSON.stringify(mine()))return;own=a;memo=null;try{localStorage.setItem(KEY,JSON.stringify(a))}catch(_){}},
    days:()=>[...mine()],   /* 改過的開學日（改日期時接著寫） */
    /* 現行畫面從哪一天開始讀（週一）：這學期開學那一週；開學第一週多留前一週（剛交的每週報告、上週的完成事項還在用）。空字串＝全部讀 */
    cut(){const t=now();return !t||!t.i?"":[t.lo,mon(add(today(),-7))].sort()[0]},
    /* 那一天是它那個學期的第幾週（1 起算；算不出來＝0） */
    week(d){if(!ok(d))return 0;const w=mon(d),t=list().filter(t=>mon(t.from)<=w).pop(),n=t?Math.round((ms(w)-ms(mon(t.from)))/(7*DAY))+1:0;return n<=40?n:0},
    has:(t,d)=>{const x=String(d||"").slice(0,10);return (!t.lo||x>=t.lo)&&(!t.hi||x<t.hi)},   /* 那一天算不算在學期 t 裡 */
  };
})();
