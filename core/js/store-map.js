/* 核心｜資料對照（01B）：舊資料檔（schemaVersion 13）⇄ Firestore 文件
   遷移程式（backend/migrate/，Node）與網頁的 Firestore 讀取（core/js/store-firestore.js）共用這一份，
   所以「搬進去」與「讀回來」一定是同一套對照（欄位表見 docs/architecture/migration.md 第 1 節）。
   純函式、不碰網路與畫面。時間值一律用 {__ts: 毫秒}，伺服器時間用 {__now: true}，由呼叫端換成 Firestore 的型別。
   只用白名單搬欄位：sync（權杖）、pwKdf、members[].kdf／tok 永遠不會被搬（migration.md V6）。 */
(function (root) {
  "use strict";
  const TZ_MS = 8 * 3600 * 1000;                     /* Asia/Taipei，沒有日光節約時間 */
  const NOW = { __now: true };
  const ts = ms => ({ __ts: ms });

  /* "YYYY-MM-DD"＝全天；"YYYY-MM-DDTHH:MM" 或空白分隔＝台灣時間。其他格式回傳 null（列進報告，不猜） */
  function parseTaipei(s) {
    if (typeof s !== "string") return null;
    const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (!m) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - TZ_MS;
    return { ms, allDay: m[4] == null };
  }
  const pad = n => String(n).padStart(2, "0");
  function fmtTaipei(ms, allDay) {
    const d = new Date(ms + TZ_MS);
    const day = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    return allDay ? day : `${day} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  /* 舊資料的日期欄位（createdAt、doneAt）：只有日期就存當天 00:00；讀回來時是 00:00 就只顯示日期 */
  const tsOf = s => { const p = parseTaipei(s); return p ? ts(p.ms) : null; };
  const strOf = v => v && typeof v.__ts === "number" ? fmtTaipei(v.__ts, (v.__ts + TZ_MS) % 86400000 === 0) : null;

  const nid = (dept, id) => `${dept}__${id}`;
  /* 02D 審查（P0）：文件 ID 只接受英數、底線、連字號（跟規則 safeId 相同）。讀回來時不合格的文件整份略過，不放進畫面
     （ID 會進到畫面的屬性；規則已擋下建立，這裡是第二道） */
  const SAFE_ID = /^[A-Za-z0-9_-]{1,120}$/;
  const safe = list => (list || []).filter(d => d && typeof d.id === "string" && SAFE_ID.test(d.id));
  const oid = (dept, id) => typeof id === "string" && id.startsWith(dept + "__") ? id.slice(dept.length + 2) : id;
  const legacyStaff = (dept, id) => `legacy:${dept}__${id}`;
  const fromStaff = (dept, s) => typeof s === "string" && s.startsWith(`legacy:${dept}__`) ? s.slice(`legacy:${dept}__`.length) : s;
  const clean = o => { Object.keys(o).forEach(k => o[k] === undefined && delete o[k]); return o; };
  const copy = v => v == null ? v : JSON.parse(JSON.stringify(v));

  /* ===== 日期、時刻與型別的整理（讀進畫面前的共同入口） =====
     日期只收 "YYYY-MM-DD"、月份只收 "YYYY-MM"、時刻只收 "YYYY-MM-DD" 或 "YYYY-MM-DD[T 空白]HH:MM[:SS]"（跟 parseTaipei 同一組格式；規則 firestore.rules 的 dayStr／whenStr 也是）。
     tidy(s)：把一份部門資料（schemaVersion 13／14 的形狀）裡不合格式的日期、時刻換成空值，該是陣列、字串、數字的欄位型別不對就換成空的；
     合格的值與沒填的欄位（null、沒有這個欄位）原樣不動，所以正常的資料讀進來、存回去都不會變。
     兩個地方呼叫：toState（Firestore 讀回來）與 state.js 的 normalize（資料檔、本機暫存、匯入備份），畫面上用到的資料一定經過這裡。 */
  const DAY = /^\d{4}-\d{2}-\d{2}$/, MONTH = /^\d{4}-\d{2}$/, WHEN = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/;
  const isDay = v => typeof v === "string" && DAY.test(v);
  const isWhen = v => typeof v === "string" && WHEN.test(v);
  function tidy(s) {
    if (!s || typeof s !== "object") return s;
    const fix = (o, k, ok, bad) => { if (o[k] != null && !ok(o[k])) o[k] = bad; };                     /* 有值而且不合格才換 */
    const text = (o, k) => { if (o[k] != null && typeof o[k] !== "string") o[k] = typeof o[k] === "number" ? String(o[k]) : ""; };
    const rows = (o, k) => { if (o[k] != null) o[k] = Array.isArray(o[k]) ? o[k].filter(x => x && typeof x === "object" && !Array.isArray(x)) : []; return o[k] || []; };
    const texts = (o, k) => { if (o[k] != null) o[k] = Array.isArray(o[k]) ? o[k].filter(x => typeof x === "string") : []; };
    rows(s, "weeks").forEach(w => { fix(w, "date", isDay, ""); text(w, "text"); });
    rows(s, "issues").forEach(i => {
      text(i, "title"); text(i, "note"); fix(i, "start", isDay, ""); fix(i, "end", isDay, ""); fix(i, "doneAt", isWhen, null);
      fix(i, "cur", v => typeof v === "number" && Number.isFinite(v), 0);
      texts(i, "tags"); texts(i, "staff"); texts(i, "labels");
      rows(i, "markers").forEach(m => { fix(m, "date", isDay, ""); text(m, "text"); text(m, "stage"); });
    });
    rows(s, "events").forEach(e => {
      text(e, "name"); text(e, "desc"); fix(e, "createdAt", isWhen, ""); fix(e, "doneAt", isWhen, null);
      fix(e, "roundAt", isWhen, ""); fix(e, "touchedAt", isWhen, "");
      if (e.touched != null) e.touched = Array.isArray(e.touched) ? e.touched.filter(isDay) : [];
      texts(e, "staff"); texts(e, "labels");
      rows(e, "times").forEach(t => { fix(t, "start", isWhen, ""); fix(t, "end", isWhen, ""); text(t, "label"); text(t, "place"); });
    });
    rows(s, "labels").forEach(l => { text(l, "name"); text(l, "kind"); });
    rows(s, "docs").forEach(d => { text(d, "name"); text(d, "url"); });
    rows(s, "follows"); rows(s, "members"); rows(s, "minutes");
    if (s.range != null && !(typeof s.range === "object" && typeof s.range.start === "string" && MONTH.test(s.range.start)
      && typeof s.range.end === "string" && MONTH.test(s.range.end))) delete s.range;                 /* normalize 會補預設範圍 */
    if (s.reportBase != null) {
      if (typeof s.reportBase !== "object" || Array.isArray(s.reportBase)) s.reportBase = null;
      else { fix(s.reportBase, "date", isDay, ""); if (s.reportBase.issues != null && (typeof s.reportBase.issues !== "object" || Array.isArray(s.reportBase.issues))) s.reportBase.issues = {}; }
    }
    fix(s, "termStart", isDay, "");
    return s;
  }

  /* ===== 卡片的逐行內容（03） =====
     畫面上（state、GitHub 模式的資料檔）：ev.blocks＝[{id, text, check, timeId}]，每一行三種之一：
       純文字（check null）、核取（check false／true）、時間＋核取（check＋timeId 指向這張卡片的一個時間標記 times[].id）。
     id＝行 ID（只在這張卡片裡不重複），插入、刪除一行時其他行的勾選與時間跟著 ID 走，不會掛錯行。
     desc 由 blocks 衍生（descOf，核取攤成「☑ 」「☐ 」開頭的文字）：搜尋、會議紀錄、舊網站、回復匯出都讀 desc。
     Firestore 的 cards.blocks（與版本）是四個一樣長的陣列 {id:[], text:[], check:[], time:[]}（fsBlocks／fromFsBlocks；
     規則要逐行檢查形狀，陣列才能整欄一次檢查，見 firestore.rules 的 blocksOk）。02D 遷移的舊卡片是 [{id, text, check, timeId}]，讀得到，存檔時換成新格式。
     上限跟規則相同：最多 BLK_MAX 行、每行最多 TXT_MAX 字。 */
  const BLK_MAX = 50, TXT_MAX = 1000, CHK = { done: "☑ ", todo: "☐ " };
  /* 03 審查（P1-1）：卡片最多 LNK_MAX 個超連結；超連結、議題註記的顏色只收 #rrggbb（畫面把顏色放進 style，規則 linksOk 也檢查卡片的超連結）。
     讀回來時不合格的超連結顏色換成預設色（＝util.js 的 COLORS[0]）、註記拿掉顏色（畫面用預設色）；網頁 normalize 時再清一次（state.js 的 linksFix） */
  const LNK_MAX = 10, HEX = /^#[0-9a-f]{6}$/i, LINK_COLOR = "#6a4fd8";
  const MEM_ID_MAX = 80, MEM_NAME_MAX = 60, MEM_ID = /^[A-Za-z0-9_-]{1,80}$/;   /* 舊身分（legacyIdentities）的 ID 與名字上限，跟規則相同 */
  const linksIn = l => (Array.isArray(l) ? l : []).filter(x => x && typeof x === "object").map(x => ({ ...copy(x), color: HEX.test(x.color) ? x.color : LINK_COLOR }));
  const lineOf = b => (b && typeof b.check === "boolean" ? (b.check ? CHK.done : CHK.todo) : "") + String((b && b.text) || "");
  const descOf = blocks => (blocks || []).map(lineOf).join("\n");
  /* 新的行 ID：決定性（L0、L1…），跟這張卡片已有的 ID 撞到就加後綴 */
  const freshId = (seen, n) => { let id = `L${n}`, k = 0; while (seen.has(id)) id = `L${n}_${++k}`; seen.add(id); return id; };
  const checkOf = c => typeof c === "boolean" ? c : c && typeof c === "object" ? !!c.done : null;   /* 舊的 {done} 物件也接受 */
  /* 整理一份 blocks：形狀不對的修好（行 ID 不合格或重複就換新的、文字去掉換行、check 只能是 null／true／false）；
     timeIds＝這張卡片的時間標記 ID（Set），不在裡面或被前面的行用過的 timeId 改成 null；有 timeId 一定有 check */
  function cleanBlocks(list, timeIds) {
    const seen = new Set(), used = new Set(), out = [];
    (Array.isArray(list) ? list : []).forEach(b => {
      if (!b || typeof b !== "object") return;
      const id = typeof b.id === "string" && SAFE_ID.test(b.id) && !seen.has(b.id) ? b.id : null;
      if (id) seen.add(id);
      const t = typeof b.timeId === "string" && timeIds && timeIds.has(b.timeId) && !used.has(b.timeId) ? b.timeId : null;
      if (t) used.add(t);
      const c = checkOf(b.check);
      out.push({ id, text: String(b.text == null ? "" : b.text).replace(/[\r\n]+/g, " "), check: c === null && t ? false : c, timeId: t });
    });
    out.forEach((b, n) => { if (!b.id) b.id = freshId(seen, n); });
    return out;
  }
  /* 一行文字 → {text, check}：開頭「☑ 」＝已勾的核取行、「☐ 」＝沒勾的核取行（攤平的反方向），其他純文字 */
  const chkOf = line => { const t = String(line).replace(/\r/g, ""), ck = t.startsWith(CHK.done) ? true : t.startsWith(CHK.todo) ? false : null;
    return { text: ck === null ? t : t.slice(CHK.done.length), check: ck }; };
  /* 從 desc 重建 blocks：跟舊的某一行（攤平後）完全相同的沿用那一行（ID、勾選、時間），其他是新行（開頭「☑ 」「☐ 」的還原成核取行，
     release-03：舊網站改了核取行的文字時不會變成純文字）。舊卡片（只有 desc）、舊網站或會議編輯只改了 desc 的資料都走這裡 */
  function blocksFromDesc(desc, old) {
    const pool = new Map(), keep = new Set();
    (old || []).forEach(b => { const k = lineOf(b); if (!pool.has(k)) pool.set(k, []); pool.get(k).push(b); });
    const out = (desc ? String(desc).split("\n") : []).map(line => {
      const m = (pool.get(line) || []).shift();
      if (m) { keep.add(m.id); return copy(m); }
      return { id: null, ...chkOf(line), timeId: null };   /* 對不上的行（release-03 檢查 C：「☑ 」「☐ 」開頭的還原成核取行） */
    });
    out.forEach((b, n) => { if (!b.id) b.id = freshId(keep, n); });
    return out;
  }
  /* 一張卡片（畫面上的格式：e.times、e.blocks、e.desc）的 blocks 與 desc 對齊：沒有 blocks＝每行純文字；
     desc 跟 blocks 攤平後不同（舊網站、會議編輯改了 desc）＝照 desc 重建、能對上的行沿用。回傳整理好的 blocks（不改 e） */
  function blocksOf(e) {
    const tids = new Set((e.times || []).map(t => t.id));
    const hasDesc = typeof e.desc === "string";
    if (!Array.isArray(e.blocks)) return cleanBlocks(blocksFromDesc(hasDesc ? e.desc : "", []), tids);
    const b = cleanBlocks(e.blocks, tids);
    return hasDesc && descOf(b) !== e.desc ? cleanBlocks(blocksFromDesc(e.desc, b), tids) : b;
  }
  /* ---- 一行字 ⇄ 時間標記（2026-12-30「打日期就是時間標記」，live.js） ----
     lead＝看懂一行字開頭的日期（「1/24 國際教育日」），live.js 轉的時候、store-merge.js 併的時候用同一套；要多認一種寫法改 DL_*，並在 dt1.js 的 YES、NO 清單加一行。
     dated＝反過來寫成一行字：2027/01/24 14:00-16:00 名稱 · 地點（lead 讀得回來）。存到一半（store-write.js）、兩個人改同一行併起來（store-merge.js）時用，日期不會不見 */
  const DL_DAY=/^(?:(\d{4}|1\d\d)([/.-])(\d{1,2})\2(\d{1,2})(?![\d/.%])|(\d{1,2})\/(\d{1,2})(?![\d/.%])(?:號(?![召碼角誌稱])|日(?=$|[\s\d(:,;、~–—-]))?|(?:(\d{4}|1\d\d)年)?(\d{1,2})月(\d{1,2})[日號])/,   /* 年份可以是民國（116） */
    DL_WD=/^\s*(?:\((?:週|周|星期|禮拜)?([一二三四五六日天])\)|(?:週|周|星期|禮拜)([一二三四五六日天])(?=$|[\s\d,:;、~–—-]))/,
    DL_TM=/^\s*(\d{1,2}):(\d\d)(?!\d)/,DL_AP=/^\s*[ap]\.?m\b/i,DL_TO=/^\s*(?:[-~–—〜]+|[至到])\s*/,
    DL_END=/^(\d{1,2})(?:[日號]|(?![\d/.%]|:\d|\s*-\s*\d|[點時分月元]|[人位名場樓份個組次週年](?![權才勘佈布地慶])))/,   /* 1/24-26 的 26；「1/5 - 10點開會」的 10 不是 */
    DL_MANY=/^\s*(?:[、及和與或跟]\s*\d|[,&+;]?\s*\d{1,2}(?:\/\d|月\d|[日號])|[,&+;]\s*\d{1,2}(?=$|[\s(])|(?:改(?:期)?到?|延(?:期)?[到至]|→|->)\s*\d{1,2}(?:\/\d|月\d|[日號]))/,   /* 後面還接著別的日期 */
    DL_FRAC=/^\s*(?:的|以上|以下|以內|多數|左右|版(?!面)|[人名位票席個成倍折分](?=$|[\s,。、;.]))/,   /* 幾分之幾：只看月＜日、日在 10 以內的 */
    DL_NOT=/^(?:月份?|樓|年級|節|份)(?=$|[\s,。、;:.])|^\s*(?:[人名位份系組](?=[已未沒])|(?:出席|同意|通過|連署|過半)(?=$|[,。、;.才即]))/;   /* 3/4月、3/4樓、3/12 人已交、2/3 出席、… */
  const dayMs=s=>Date.parse(s+"T00:00Z"),dlOn=(y,o)=>{const s=`${y}-${pad(o.m)}-${pad(o.d)}`,t=dayMs(s);return t===t&&new Date(t).toISOString().slice(0,10)===s?s:""};   /* 沒有那一天（2/30、13/1）＝空的 */
  /* 沒寫年份的日期是哪一天：最近過去的那次（last）跟接下來的那次（next）挑一個。過去的那次在這個學年裡＝它，除非下一次比較近（五月打 9/15＝今年開學）；在上個學年＝下一次，除非一個月內剛過 */
  function leadYear(o,t){
    const y=+t.slice(0,4),c=[-4,-3,-2,-1,0,1,2,3,4].map(n=>dlOn(y+n,o)).filter(Boolean),next=c.find(s=>s>=t),last=c.filter(s=>s<t).pop();
    if(!next||!last)return "";
    const gap=(a,b)=>(dayMs(b)-dayMs(a))/864e5,ago=gap(last,t);return (last>=`${t.slice(5)>="08"?y:y-1}-08-01`?ago<=gap(t,next):ago<=30)?last:next;
  }
  /* 一行文字 → {start,end,text,cut}（格式同 times；cut＝前面拿掉幾個字），不是日期開頭、不該當成時間標記＝null。today＝今天（YYYY-MM-DD），沒寫年份時用 */
  function lead(line,today){
    const s=String(line).replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248));let i=s.length-s.trimStart().length;   /* 全形的數字、斜線、冒號、括號當成半形（字數不變） */
    const eat=re=>{const m=re.exec(s.slice(i));if(m)i+=m[0].length;return m},is=re=>re.test(s.slice(i));
    const wd=()=>{const m=eat(DL_WD);return m&&(m[1]||m[2])};
    const day=()=>{const m=eat(DL_DAY);if(!m)return null;const y=m[1]||m[7];return {y:y?+y+(y.length<4?1911:0):0,m:+(m[3]||m[5]||m[8]),d:+(m[4]||m[6]||m[9]),frac:!!m[5]&&!/^0/.test(m[5]+m[6])&&+m[5]<+m[6]&&+m[6]<=10,w:wd()}};
    const time=()=>{const k=i,m=eat(DL_TM);if(m&&+m[1]<24&&+m[2]<60)return pad(m[1])+":"+m[2];i=k;return ""};
    const a=day();if(!a)return null;
    const h=time();let b=null,eh="",k=i;if(h&&is(DL_AP))return null;
    if(eat(DL_TO)){   /* 到哪一天、到幾點：1/24-1/26、1/24-26、14:00-16:00、1/24 14:00-1/25 12:00 */
      const n=/^\d/.test(s.slice(i));
      if(b=day())eh=h&&time();
      else if(h)eh=time();
      else{const m=eat(DL_END);if(m&&+m[1]>a.d)b={y:a.y,m:a.m,d:+m[1],w:wd()}}
      if(h&&!eh&&n||eh&&is(DL_AP))return null;   /* 到幾點看不懂（24:00、16點） */
      if(!b&&!eh)i=k}
    const rest=s.slice(i);if(/^(?:[\dA-Za-z/%.]|:\d)/.test(rest)||DL_MANY.test(rest)||!h&&!b&&(DL_NOT.test(rest)||a.frac&&DL_FRAC.test(rest)))return null;
    i+=rest.length-rest.replace(/^[\s:,;、|~〜.·・→>–—-]+/,"").length;
    const text=String(line).slice(i).trim();if(!/\p{L}/u.test(text))return null;
    if(b&&!(a.y&&b.y&&a.y!==b.y)){   /* 結束比開始早：只有跨年（12/28-1/3、8/1-7/31）算數；同一天＝當天的幾點到幾點 */
      if(a.m===b.m){if(b.d<a.d)return null;if(b.d===a.d){a.y=a.y||b.y;a.w=a.w||b.w;b=null}}
      else if(a.m>b.m&&(a.m<7||b.m>7))return null}
    let sd,ed="";
    if(!b)sd=a.y?dlOn(a.y,a):leadYear(a,today);
    else if(a.y){sd=dlOn(a.y,a);ed=b.y?dlOn(b.y,b):[0,1].map(n=>dlOn(a.y+n,b)).find(x=>x>sd)||""}
    else{ed=b.y?dlOn(b.y,b):leadYear(b,today);sd=ed&&[0,1].map(n=>dlOn(+ed.slice(0,4)-n,a)).find(x=>x&&x<ed)||""}
    if(!sd||b&&!(ed>sd)||!b&&eh&&eh<=h)return null;
    if([[a,sd],[b,ed]].some(([o,x])=>o&&o.w&&"日一二三四五六".indexOf(o.w.replace("天","日"))!==new Date(dayMs(x)).getUTCDay()))return null;
    return {start:sd+(h?"T"+h:""),end:ed||eh?(ed||sd)+(eh?"T"+eh:""):"",text,cut:i};
  }
  const dated = (t, text) => { const s = String(t.start || ""), e = String(t.end || ""), d = x => x.slice(0, 10).replace(/-/g, "/"), h = x => x.slice(11, 16),
    to = !e || e.slice(0, 10) === s.slice(0, 10) ? h(s) && h(e) : [d(e), h(e)].filter(Boolean).join(" ");
    return [d(s), h(s)].filter(Boolean).join(" ").concat(to ? "-" + to : "", " ", text || "", t.place ? " · " + t.place : "").trim().slice(0, TXT_MAX); };
  /* 畫面 → Firestore（timeId 加部門前綴） */
  const fsBlocks = (dept, list) => ({ id: list.map(b => b.id), text: list.map(b => b.text), check: list.map(b => b.check),
    time: list.map(b => b.timeId ? nid(dept, b.timeId) : null) });
  /* Firestore → 畫面（timeId 拿掉部門前綴）：新格式（四個陣列）或 02D 遷移的舊格式（每行一個物件） */
  function fromFsBlocks(dept, v) {
    const tid = x => typeof x === "string" ? oid(dept, x) : null;
    if (Array.isArray(v)) return v.filter(b => b && typeof b === "object").map(b => ({ id: b.id, text: b.text, check: checkOf(b.check), timeId: tid(b.timeId) }));
    if (!v || typeof v !== "object" || !Array.isArray(v.id)) return [];
    return v.id.map((id, n) => ({ id, text: (v.text || [])[n], check: checkOf((v.check || [])[n]), timeId: tid((v.time || [])[n]) }));
  }

  /* ===== 舊 → 新 =====
     state：已經是 schemaVersion 13 的部門資料；dept：部門代號；opt：{batch, uid}
     回傳 {docs:[{path, data, kind}], report}；kind 決定寫入順序與分批（遷移程式用） */
  function toDocs(dept, state, opt) {
    const B = opt.batch, U = opt.uid;
    const docs = [], report = { dept, broken: [], badTimes: [], multiline: 0, counts: {}, tooBig: [], badMembers: [] };
    const add = (kind, path, data) => { docs.push({ kind, path, data: clean(data) }); report.counts[kind] = (report.counts[kind] || 0) + 1; };
    const stamp = { updatedAt: NOW, updatedBy: U };
    const evIds = new Set((state.events || []).map(e => e.id));
    const tmIds = new Set([].concat(...(state.events || []).map(e => (e.times || []).map(t => t.id))));
    const isIds = new Set((state.issues || []).map(i => i.id));
    const lbIds = new Set((state.labels || []).map(l => l.id));
    const memIds = new Set((state.members || []).map(m => m.id));
    const link = (what, from, id, ok) => { if (id != null && id !== "" && !ok) report.broken.push({ what, from, id }); };

    /* 舊身分：ID 只能是英數、底線、連字號（最多 MEM_ID_MAX 字）、名字最多 MEM_NAME_MAX 字（跟規則 legacyIdentities 的檢查相同）；
       不合的先列出來（report.badMembers），匯入在寫入前停下，不要寫到一半被規則擋下才發現 */
    (state.members || []).forEach(m => {
      const name = String(m.name || ""), why = [];
      if (!MEM_ID.test(String(m.id))) why.push(`ID 只能是英數、底線、連字號（最多 ${MEM_ID_MAX} 字）`);
      if (name.length > MEM_NAME_MAX) why.push(`名字 ${name.length} 字（最多 ${MEM_NAME_MAX} 字）`);
      if (why.length) report.badMembers.push({ id: String(m.id).slice(0, 30), name: name.slice(0, 30), why });
      add("legacyIdentities", `legacyIdentities/${nid(dept, m.id)}`, {
        deptId: dept, name, oldRole: m.role === "admin" ? "admin" : "member", createdAt: String(m.createdAt || "").slice(0, 40),
        claimedBy: null, claimedAt: null, rev: 1, ...stamp });
    });

    (state.labels || []).forEach(l => add("labels", `labels/${nid(dept, l.id)}`, { deptId: dept, kind: l.kind, name: l.name, importBatch: B, ...stamp }));

    (state.issues || []).forEach((i, k) => {
      (i.staff || []).forEach(s => link("issue.staff", i.id, s, memIds.has(s)));
      (i.labels || []).forEach(s => link("issue.labels", i.id, s, lbIds.has(s)));
      const st = parseTaipei(i.start), en = parseTaipei(i.end);
      add("issues", `issues/${nid(dept, i.id)}`, {
        deptId: dept, title: String(i.title || ""), cur: +i.cur || 0, start: i.start || "", end: i.end || "",
        startAt: st ? ts(st.ms) : null, endAt: en ? ts(en.ms) : null, note: i.note || "", tags: copy(i.tags || []),
        labels: (i.labels || []).map(x => nid(dept, x)), links: copy(i.links || []), staff: (i.staff || []).map(s => legacyStaff(dept, s)),
        markers: (i.markers || []).map(m => { link("marker.evId", i.id, m.evId, evIds.has(m.evId)); link("marker.tmId", i.id, m.tmId, tmIds.has(m.tmId));
          return clean({ ...copy(m), evId: m.evId ? nid(dept, m.evId) : m.evId, tmId: m.tmId ? nid(dept, m.tmId) : m.tmId }); }),
        doneAt: i.doneAt || null, order: k * 1000, rev: 1, importBatch: B, ...stamp });
    });

    (state.weeks || []).forEach(w => add("weeks", `weeks/${nid(dept, w.id)}`, {
      deptId: dept, date: w.date || "", text: String(w.text || ""), auto: !!w.auto, createdAt: NOW, importBatch: B, ...stamp }));

    (state.events || []).forEach((e, k) => {
      const id = nid(dept, e.id), desc = String(e.desc || "");
      const lines = desc.split("\n");
      if (lines.length > 1) report.multiline++;
      /* 舊資料（只有 desc）：每行一行（ID {卡片}_L{n}），開頭「☑ 」「☐ 」的是核取行、其他純文字（跟網頁的 blocksFromDesc 同一個判斷，release-03）。
         03 之後 GitHub 模式存的檔案有 blocks：照 blocks 搬（timeId 加部門前綴） */
      const own = Array.isArray(e.blocks) ? blocksOf(e) : lines.map((text, n) => ({ id: `${id}_L${n}`, ...chkOf(text), timeId: null }));
      const blocks = fsBlocks(dept, own);
      /* 03 審查（P2-2）：超過規則上限的卡片（行數、每行字數、超連結數與顏色、名稱長度）先列出來；run.js 的 runImport 看到就在寫入前停下，
         不要讓整個部門寫到一半被規則擋下才發現（要先在看板上改短再匯入） */
      const lk = Array.isArray(e.links) ? e.links : [], long = own.reduce((n, b) => Math.max(n, String(b.text == null ? "" : b.text).length), 0), why = [];
      if (own.length > BLK_MAX) why.push(`${own.length} 行（最多 ${BLK_MAX} 行）`);
      if (long > TXT_MAX) why.push(`最長一行 ${long} 字（每行最多 ${TXT_MAX} 字）`);
      if (lk.length > LNK_MAX) why.push(`${lk.length} 個超連結（最多 ${LNK_MAX} 個）`);
      if (lk.some(l => !l || typeof l !== "object" || !HEX.test(l.color))) why.push("超連結的顏色不是 #rrggbb");
      if (String(e.name || "").length > 500) why.push(`名稱 ${String(e.name).length} 字（最多 500 字）`);
      if (why.length) report.tooBig.push({ id: e.id, name: String(e.name || "").slice(0, 30), why });
      const blockOfTime = new Map(own.filter(b => b.timeId).map(b => [nid(dept, b.timeId), b.id]));
      link("card.issueId", e.id, e.issueId, isIds.has(e.issueId));
      link("card.fromEv", e.id, e.fromEv, evIds.has(e.fromEv));
      (e.staff || []).forEach(s => link("card.staff", e.id, s, memIds.has(s)));
      (e.labels || []).forEach(s => link("card.labels", e.id, s, lbIds.has(s)));
      const done = !!e.doneAt;
      const card = {
        deptId: dept, title: String(e.name || ""), blocks, timeIds: (e.times || []).map(t => nid(dept, t.id)),
        issueId: e.issueId ? nid(dept, e.issueId) : null, staff: (e.staff || []).map(s => legacyStaff(dept, s)),
        labels: (e.labels || []).map(x => nid(dept, x)), links: copy(e.links || []), report: !!e.report,
        state: done ? "done" : "open", doneAt: done ? tsOf(e.doneAt) : null, deletedAt: null, deletedBy: null, order: k * 1000,
        round: e.round, roundAt: e.roundAt, touched: copy(e.touched), touchedAt: e.touchedAt, fromEv: e.fromEv ? nid(dept, e.fromEv) : undefined,
        version: 1, createdAt: e.createdAt ? tsOf(e.createdAt) : null, createdBy: "legacy:import", legacyDesc: desc, importBatch: B, ...stamp };
      if (done && !card.doneAt) report.badTimes.push({ what: "card.doneAt", id: e.id, value: e.doneAt });
      if (e.createdAt && !card.createdAt) report.badTimes.push({ what: "card.createdAt", id: e.id, value: e.createdAt });
      const times = (e.times || []).map(t => ({ id: nid(dept, t.id), label: t.label || "", startRaw: t.start || "", endRaw: t.end || "" }));
      add("cards", `cards/${id}`, card);
      add("versions", `cards/${id}/versions/1`, { cardId: id, deptId: dept, version: 1, title: card.title, blocks: copy(blocks),
        times: times, state: card.state, by: U, at: NOW, imported: true, importBatch: B });
      (e.times || []).forEach(t => {
        const st = parseTaipei(t.start), en = parseTaipei(t.end) || st;
        if (!st) { report.badTimes.push({ what: "time.start", id: t.id, value: t.start }); return; }
        add("events", `events/${nid(dept, t.id)}`, {
          deptId: dept, cardId: id, blockId: blockOfTime.get(nid(dept, t.id)) || null, label: t.label || "", start: ts(st.ms), end: ts(Math.max(en.ms, st.ms)),
          startRaw: t.start || "", endRaw: t.end || "", allDay: st.allDay, place: t.place || "", toIssue: !!t.toIssue,
          scope: "dept", visibility: "internal", rev: 1, importBatch: B, ...stamp });
      });
    });

    const rb = state.reportBase ? { date: state.reportBase.date || "", issues: {} } : null;
    if (rb) Object.entries(state.reportBase.issues || {}).forEach(([k, v]) => { link("reportBase.issue", "reportBase", k, isIds.has(k)); rb.issues[nid(dept, k)] = copy(v); });
    add("deptSettings", `deptSettings/${dept}`, clean({ title: String(state.title || ""), range: copy(state.range || null), reportBase: rb,
      follows: dept === "president" ? (state.follows || []).map(f => ({ ...copy(f), ref: nid(f.dept, f.ref) })) : undefined,
      docs: copy(state.docs || []), rev: 1, ...stamp }));

    if (dept === "secretariat") add("org", "org/config", { yearLabel: state.yearLabel || "", termStart: state.termStart || "",
      semester: ["up", "down"].includes(state.semester) ? state.semester : "", ...stamp });
    if (dept === "president" && state.meetGrant && state.meetGrant.date) {
      const day = parseTaipei(state.meetGrant.date), at = parseTaipei(state.meetGrant.at);
      if (day) add("grants", "grants/meetingEdit", { until: ts(day.ms + 86400000), by: String(state.meetGrant.by || ""),
        at: at ? ts(at.ms) : ts(day.ms), rev: 1, ...stamp });
    }
    const byDate = {};
    (state.minutes || []).forEach(m => { const k = m.date || "unknown"; (byDate[k] = byDate[k] || []).push(copy(m)); });
    Object.entries(byDate).forEach(([k, items]) => add("meetingMinutes", `meetingMinutes/${k}`, { date: k, items, deptId: dept }));
    return { docs, report };
  }

  /* ===== 新 → 舊（網頁讀 Firestore 時用；回傳 schemaVersion 13 的部門資料，交給 normalize） =====
     src：{settings, org, grant, cards, issues, weeks, labels, events, legacy}，每份文件是 {id, ...data}，時間值是 {__ts} */
  function toState(dept, src0, base) {
    const src = Object.assign({}, src0, { cards: safe(src0.cards), issues: safe(src0.issues), weeks: safe(src0.weeks), labels: safe(src0.labels),
      events: safe(src0.events), legacy: safe(src0.legacy) });
    const s = Object.assign({ schemaVersion: 13 }, base || {});
    const st = src.settings || {};
    s.title = st.title || s.title || "";
    if (st.range) s.range = copy(st.range);
    const rbi = st.reportBase && st.reportBase.issues;
    s.reportBase = st.reportBase && typeof st.reportBase === "object" ? { date: st.reportBase.date,
      issues: Object.fromEntries(Object.entries(rbi && typeof rbi === "object" && !Array.isArray(rbi) ? rbi : {}).map(([k, v]) => [oid(dept, k), copy(v)])) } : null;
    s.docs = copy(Array.isArray(st.docs) ? st.docs : []);
    s.follows = (Array.isArray(st.follows) ? st.follows : []).filter(f => f && typeof f === "object").map(f => ({ ...copy(f), ref: oid(f.dept, f.ref) }));
    if (src.org) {
      const t = src.org.termStart, day = fmtTaipei(Date.now(), true);   /* 開學日改過之後是每學期一個的陣列（term.js）：資料檔的格式是一個日期，放現在這個學期的（備份、還沒搬家的部門讀得懂） */
      s.yearLabel = src.org.yearLabel; s.semester = src.org.semester;
      s.termStart = Array.isArray(t) ? t.filter(x => isDay(x) && x <= day).sort().pop() || t.find(isDay) || "" : t;
    }
    s.meetGrant = null;
    if (src.grant && src.grant.until) s.meetGrant = { date: fmtTaipei(src.grant.until.__ts - 86400000, true), by: src.grant.by || "",
      at: src.grant.at ? fmtTaipei(src.grant.at.__ts, false) : "" };
    /* 會議紀錄（秘書處；2026-11-20）：一天一份 meetingMinutes/{日期}，items 是那一天的會議。讀不到（沒有權限）時 src.minutes 是 null：不設，保留原本的 */
    if (Array.isArray(src.minutes)) s.minutes = src.minutes.flatMap(m => Array.isArray(m.items) ? m.items.filter(x => x && typeof x === "object").map(copy) : [])
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    /* 行政會議議程的定版（2026-11-21）：存在同一天的 meetingMinutes/{日期} 文件的 agenda 欄位（規則不用改：秘書處與總管理員讀寫）；沒有 agenda 的日子不設 */
    if (Array.isArray(src.minutes)) s.agendas = src.minutes.filter(m => m && m.agenda && typeof m.agenda === "object" && Array.isArray(m.agenda.items)).map(m => copy(m.agenda))
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    s.members = (src.legacy || []).filter(m => m.deptId === dept).map(m => ({ id: oid(dept, m.id), name: m.name, role: m.oldRole, createdAt: m.createdAt }));
    s.labels = (src.labels || []).map(l => ({ id: oid(dept, l.id), kind: l.kind, name: l.name }));
    const byOrder = (a, b) => (a.order || 0) - (b.order || 0);
    const arr = v => Array.isArray(v) ? v : [], objs = v => arr(v).filter(x => x && typeof x === "object");   /* 型別不對的欄位當成空的 */
    s.issues = (src.issues || []).slice().sort(byOrder).map(i => clean({ id: oid(dept, i.id), title: i.title, cur: i.cur, start: i.start, end: i.end, icon: typeof i.icon === "string" && i.icon ? i.icon : undefined,
      note: i.note, tags: copy(arr(i.tags)), labels: arr(i.labels).map(x => oid(dept, x)), links: linksIn(i.links),
      staff: arr(i.staff).map(x => fromStaff(dept, x)), doneAt: i.doneAt || null,
      markers: objs(i.markers).map(m => clean({ ...copy(m), color: HEX.test(m.color) ? m.color : undefined, evId: m.evId ? oid(dept, m.evId) : m.evId, tmId: m.tmId ? oid(dept, m.tmId) : m.tmId })) }));
    s.weeks = (src.weeks || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).map(w => clean({ id: oid(dept, w.id), date: w.date, text: w.text, auto: w.auto || undefined }));
    const evByCard = {};
    (src.events || []).forEach(e => { if (e.cardId) (evByCard[e.cardId] = evByCard[e.cardId] || []).push(e); });
    s.events = (src.cards || []).filter(c => c.state === "open" || c.state === "done").sort(byOrder).map(c => {
      const ev = evByCard[c.id] || [], order = arr(c.timeIds);
      ev.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      /* 03：逐行內容原樣帶進畫面（timeId 拿掉部門前綴）；desc 由 blocks 衍生（舊網站、回復匯出讀的是 desc） */
      const blocks = fromFsBlocks(dept, c.blocks);
      return clean({ id: oid(dept, c.id), name: c.title, desc: descOf(blocks), blocks,
        issueId: c.issueId ? oid(dept, c.issueId) : null, staff: arr(c.staff).map(x => fromStaff(dept, x)),
        labels: arr(c.labels).map(x => oid(dept, x)), links: linksIn(c.links), report: !!c.report, reportAt: c.report && c.reportAt ? c.reportAt : undefined,
        /* 原本輸入的時間文字（startRaw／endRaw）合格式才用，否則照時間戳記排出來；endRaw 空字串＝沒有結束時間 */
        times: ev.map(e => ({ id: oid(dept, e.id), label: e.label, start: isWhen(e.startRaw) ? e.startRaw : fmtTaipei(e.start.__ts, e.allDay),
          end: e.endRaw === "" || isWhen(e.endRaw) ? e.endRaw : fmtTaipei(e.end.__ts, e.allDay), place: e.place || "", toIssue: !!e.toIssue })),
        createdAt: c.createdAt ? strOf(c.createdAt) : undefined, doneAt: c.state === "done" ? strOf(c.doneAt) : null,
        round: c.round, roundAt: c.roundAt, touched: copy(c.touched), touchedAt: c.touchedAt, fromEv: c.fromEv ? oid(dept, c.fromEv) : undefined });
    });
    return tidy(s);
  }

  /* ===== 畫面 → 文件內容（02D：網頁在 firestore 模式的寫入，core/js/store-write.js） =====
     s：畫面上的部門資料（schemaVersion 13）；raw：上次讀回來的文件（toState 的 src），用來保留畫面上沒有的欄位
     （importBatch、legacyDesc、createdAt、行的 id 等）；uid：新卡片的 createdBy。
     回傳每份文件「應該是什麼內容」（不含 updatedAt／updatedBy／version／rev）。store-write.js 對「上次讀回來時的畫面資料」
     與「現在的畫面資料」各算一次，只寫內容不一樣的文件，所以 normalize 補上的預設值不會讓沒改的文件被重寫。
     新文件的 ID 跟遷移一樣是 {deptId}__{畫面上的 ID}（讀回來時 oid 拿掉前綴，畫面上的 ID 不變）。 */
  function desired(dept, s, raw, uid) {
    const by = k => new Map(((raw && raw[k]) || []).map(d => [d.id, d]));
    const R = { cards: by("cards"), issues: by("issues"), weeks: by("weeks"), labels: by("labels"), events: by("events") };
    const rOn = e => typeof reportOn === "function" ? reportOn(e) : !!e.report;   /* 網頁：過期的報告標記寫回 false（util.js reportOn）；命令列沒有這個函式，照原值 */
    const keep = (r, keys) => { const o = {}; if (r) keys.forEach(k => { if (k in r) o[k] = copy(r[k]); }); return o; };
    const mem = new Set((s.members || []).map(m => m.id));
    const staff = a => (a || []).map(x => mem.has(x) ? legacyStaff(dept, x) : x);
    const ids = a => (a || []).map(x => nid(dept, x));
    /* 排序值：照畫面順序，原本的值還是遞增就沿用，否則接在前一張後面（只動到順序真的變了的文件） */
    const ordered = (list, M) => { let last = null; return list.map(id => { const r = M.get(id);
      const o = r && typeof r.order === "number" && (last === null || r.order > last) ? r.order : last === null ? 0 : last + 1000; last = o; return o; }); };
    const out = { labels: {}, issues: {}, weeks: {}, cards: {}, events: {}, settings: null };

    (s.labels || []).forEach(l => { const id = nid(dept, l.id);
      out.labels[id] = clean({ deptId: dept, kind: l.kind, name: String(l.name || ""), ...keep(R.labels.get(id), ["importBatch"]) }); });

    const isIds = (s.issues || []).map(i => nid(dept, i.id)), iord = ordered(isIds, R.issues);
    (s.issues || []).forEach((i, k) => { const id = isIds[k], a = parseTaipei(i.start), b = parseTaipei(i.end);
      out.issues[id] = clean({ deptId: dept, title: String(i.title || ""), cur: +i.cur || 0, start: i.start || "", end: i.end || "",
        startAt: a ? ts(a.ms) : null, endAt: b ? ts(b.ms) : null, note: i.note || "", tags: copy(i.tags || []), labels: ids(i.labels),
        links: copy(i.links || []), staff: staff(i.staff),
        markers: (i.markers || []).map(m => clean({ ...copy(m), evId: m.evId ? nid(dept, m.evId) : m.evId, tmId: m.tmId ? nid(dept, m.tmId) : m.tmId })),
        doneAt: i.doneAt || null, order: iord[k], ...(i.icon ? { icon: String(i.icon) } : {}), ...keep(R.issues.get(id), ["importBatch"]) }); });   /* icon：活動專案的圖示（選填；沒有就不寫這個欄位） */

    (s.weeks || []).forEach(w => { const id = nid(dept, w.id), r = R.weeks.get(id);
      out.weeks[id] = clean({ deptId: dept, date: w.date || "", text: String(w.text || ""), auto: !!w.auto,
        ...(r ? keep(r, ["createdAt", "importBatch"]) : { createdAt: NOW }) }); });

    const evIds = (s.events || []).map(e => nid(dept, e.id)), cord = ordered(evIds, R.cards);
    (s.events || []).forEach((e, k) => {
      const id = evIds[k], r = R.cards.get(id), st = e.doneAt ? "done" : "open";
      /* 03：以 e.blocks 為準（行 ID 穩定，勾選與時間跟著行走）；只改了 desc 的（舊流程）照 desc 對齊，見 blocksOf */
      const own = blocksOf(e), blocks = fsBlocks(dept, own);
      const blockOfTime = new Map(own.filter(b => b.timeId).map(b => [nid(dept, b.timeId), b.id]));
      const times = e.times || [];
      const c = { deptId: dept, title: String(e.name || ""), blocks, timeIds: times.map(t => nid(dept, t.id)),
        issueId: e.issueId ? nid(dept, e.issueId) : null, staff: staff(e.staff), labels: ids(e.labels), links: copy(e.links || []),
        report: rOn(e), reportAt: rOn(e) && e.reportAt ? e.reportAt : undefined, state: st, order: cord[k], round: e.round, roundAt: e.roundAt, touched: copy(e.touched), touchedAt: e.touchedAt,
        fromEv: e.fromEv ? nid(dept, e.fromEv) : undefined,
        ...keep(r, ["createdAt", "createdBy", "importBatch", "legacyDesc", "purgeLog", "deletedAt", "deletedBy"]) };
      /* 結案時間只能是伺服器時間（規則 stateMove）：狀態沒變就沿用原本的值，剛結案＝伺服器時間，移回＝null */
      if (!r) Object.assign(c, { doneAt: st === "done" ? NOW : null, deletedAt: null, deletedBy: null, createdAt: NOW, createdBy: uid });
      else if (r.state === st) Object.assign(c, keep(r, ["doneAt"]));
      else c.doneAt = st === "done" ? NOW : null;
      out.cards[id] = clean(c);
      times.forEach(t => { const eid = nid(dept, t.id), r2 = R.events.get(eid), a = parseTaipei(t.start), b = parseTaipei(t.end) || a;
        out.events[eid] = clean({ deptId: dept, cardId: id, blockId: blockOfTime.get(eid) || null, label: t.label || "",
          start: a ? ts(a.ms) : null, end: a ? ts(Math.max(b.ms, a.ms)) : null, startRaw: t.start || "", endRaw: t.end || "",
          allDay: a ? a.allDay : true, place: t.place || "", toIssue: !!t.toIssue,
          scope: (r2 && r2.scope) || "dept", visibility: (r2 && r2.visibility) || "internal", ...keep(r2, ["title", "summary", "importBatch"]) }); });
    });

    const rb = s.reportBase ? { date: s.reportBase.date || "", issues: Object.fromEntries(Object.entries(s.reportBase.issues || {}).map(([k, v]) => [nid(dept, k), copy(v)])) } : null;
    /* follows：會長室的是收藏清單（畫面上可以改）；其他部門的是留在現行畫面的舊項目（termdata.js 自己寫），這裡照讀到的原樣帶著，存部門設定（整份寫）時才不會不見 */
    out.settings = clean({ title: String(s.title || ""), range: copy(s.range || null), reportBase: rb,
      follows: dept === "president" ? (s.follows || []).map(f => ({ ...copy(f), ref: nid(f.dept, f.ref) })) : copy(((raw && raw.settings) || {}).follows), docs: copy(s.docs || []) });
    return out;
  }

  /* Firestore 讀回來的值 → 這裡的格式：Timestamp（有 toMillis）換成 {__ts}，其他原樣 */
  const plain = v => Array.isArray(v) ? v.map(plain) : v && typeof v === "object"
    ? (typeof v.toMillis === "function" ? { __ts: v.toMillis() } : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))) : v;

  const api = { parseTaipei, fmtTaipei, toDocs, toState, desired, nid, oid, plain, SAFE_ID, BLK_MAX, TXT_MAX, LNK_MAX, lead, leadYear, dated, descOf, lineOf, blocksOf, blocksFromDesc, fromFsBlocks, tidy, isDay, isWhen };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StoreMap = api;
})(typeof window !== "undefined" ? window : globalThis);
