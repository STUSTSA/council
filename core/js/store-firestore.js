/* 核心｜Firestore 讀取橋接（01B；02B 改用 fb-app.js 共用的 app，讀之前先等登入狀態）。ES module：
   只有部門設成 source:"firestore" 時由 store.js 載入，其他部門完全不載入 Firebase。
   只讀，不寫（02D 的寫入在 store-write.js）：查詢條件照 docs/architecture/indexes.md（規則不是篩選器，查詢要帶規則需要的條件，例如卡片只查 open／done）。
   cfg＝dept/config.js 的 BOARD_BASE.firebase（網頁設定，不是機密）。
   回傳 {data（schemaVersion 13 的部門資料）, src（每份文件 {id, ...時間值換成 __ts}）, orig（原始文件，寫入時沿用沒改的欄位，時間戳記保留微秒）}。 */
import { fb, authReady, wipePersistence } from "./fb-app.js";
import { cached, drop, stats } from "./fs-cache.js";
import { doc, getDoc, getDocs, getDocFromServer, getDocsFromServer, collection, collectionGroup, query, where, orderBy, limitToLast, endBefore, documentId, onSnapshot, enableNetwork, disableNetwork, Timestamp }
  from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const plain = v => window.StoreMap.plain(v);                 /* Timestamp → {__ts}（store-map.js） */
/* 讀取量（2026-11-23，Spark 每日 5 萬次）：部門資料、版本歷史、行事曆事件讀過就存在這台裝置（fs-cache.js），
   在期限內重新整理、進出部門都不再連線讀。寫入之後與寫入前的衝突檢查傳 force＝一定重讀。stats.docs＝這個分頁實際讀了幾份文件（量測用）。 */
const TTL_PRES = 2 * 60e3, /* 會長室含「開放秘書處會議編輯」的授權，要比較即時 */ TTL_DEPT = 10 * 60e3, TTL_HIST = 5 * 60e3, TTL_EVENTS = 10 * 60e3, TTL_TERM = 30 * 60e3; /* 過去的學期幾乎不再變動 */
const uidOf = cfg => (fb(cfg).auth.currentUser || {}).uid || "anon";
const T = Timestamp;
/* 讀一份、讀一批。c（可不給）＝這一次讀取的狀況：
   c.srv＝一定要連到伺服器：平常連不到時，SDK 不報錯，拿這台裝置上存著的舊內容當成讀到了（離線打開看得到上次的內容，照舊）；
   寫入之後、重新載入、強制刷新不能這樣，不然剛存好的會跳回舊的、之後那張卡片一直被當成別人改過。連不到就丟 unavailable，由呼叫端處理。
   c.old＝讀完由這裡記：拿到的是裝置上剩的（fs-cache.js 看到就不存；一個部門的資料用 stale 告訴呼叫端） */
const seen = (s, c) => { if (c && s.metadata.fromCache) c.old = true; return s; };
const one = async (ref, o, c) => { const s = seen(await (c && c.srv ? getDocFromServer : getDoc)(ref), c); stats.docs += 1; if (!s.exists()) return null; if (o) o[s.id] = s.data(); return { id: s.id, ...plain(s.data()) }; };
const many = async (q, o, c) => { const r = seen(await (c && c.srv ? getDocsFromServer : getDocs)(q), c); stats.docs += Math.max(1, r.docs.length); return r.docs.map(s => { if (o) o[s.id] = s.data(); return { id: s.id, ...plain(s.data()) }; }); };
/* 沒連上之後要接回來。wake＝馬上重連（SDK 斷得越久、隔越久才再試，最多一分鐘；這之前同一頁再讀還是拿到舊的） */
const wake = async cfg => { await authReady(cfg); const { db } = fb(cfg); await disableNetwork(db); await enableNetwork(db); };
/* back＝連上了叫 cb 一次（監聽 org/config，讀一份；好幾個地方一起等也只有一個監聽）。看得到這一頁時每 6 秒自己推一次，不等 SDK；
   推了 4 秒還沒有結果＝連線慢、不是不通，改成隔 30 秒，不打斷正在接的 */
let waits = null;
function back(cfg, cb) {
  if (waits) { waits.push(cb); return; }
  const mine = waits = [cb], ref = doc(fb(cfg).db, "org", "config"), end = () => { if (waits === mine) waits = null; };
  const off = onSnapshot(ref, { includeMetadataChanges: true }, s => { if (s.metadata.fromCache || waits !== mine) return; end(); off(); mine.forEach(f => f()); },
    () => { end(); setTimeout(() => mine.forEach(f => f()), 6e4); });   /* 監聽被拒絕（不是連線的問題）：一分鐘後讓等的人自己去讀讀看 */
  (async () => {
    for (let gap = 6e3; ;) {
      await new Promise(r => setTimeout(r, gap));
      if (waits !== mine) return;
      if (document.hidden || navigator.onLine === false) continue;
      const t = Date.now(); await wake(cfg); await getDoc(ref).catch(() => null); gap = Date.now() - t < 4e3 ? 6e3 : 3e4;
    }
  })().catch(end);
}

/* 一個部門的資料。過了下一個開學日（term.js 的 cut）就只讀這學期的：還沒完成的全部、這學期完成的、部門勾了留下的；之前的在「設定 → 學期資料」（loadTerm）。
   all＝不管學期，全部讀（活動專案頁、匯出備份、期間比這學期早的工作報告）。
   先照這台裝置記得的開學日讀；連線讀完才知道總管理員改過開學日（loadDeptNet 的 learn）時，照新的再讀一次（每台裝置改一次只會多讀這一次）。
   force（寫入之後、衝突檢查、刷新）＝不用這台裝置暫存的、重讀；"server"＝而且一定要連到伺服器（store.js 的 storeFsLoad）。這台裝置存著的這個部門每一份（這學期的、全部的、學期資料的）先一起作廢。只換自己那一份的話，部門頁存檔後，活動專案頁拿到的還是寫入前的 */
async function loadDept(cfg, dept, force, all) {   /* 回傳的 stale＝沒有連上，這一份（或其中一部分）是這台裝置上剩的 */
  await authReady(cfg);
  if (force) await dropDept(cfg, dept);
  const from = all ? "" : window.Term.cut();
  const r = await cached(`${uidOf(cfg)}|dept|${dept}${from && "|" + from}`, dept === "president" ? TTL_PRES : TTL_DEPT, (c = {}) => { c.srv = force === "server"; return loadDeptNet(cfg, dept, from, c); }, T, force);
  return all || window.Term.cut() === from ? r : loadDept(cfg, dept, force || true);
}
const SAFE = id => typeof id === "string" && window.StoreMap.SAFE_ID.test(id);
const dayTs = day => Timestamp.fromMillis(window.StoreMap.parseTaipei(day).ms);
/* 卡片、週報、時間事件三份清單。from 空的＝全部；有值＝只要 from 以後完成的卡片、from 以後的週報與時間，加上還沒完成的卡片。
   索引（cards：deptId＋state＋doneAt、weeks：deptId＋date、events：deptId＋start）都是本來就有的；萬一正式專案缺索引（failed-precondition）就退回全部讀，畫面跟以前一樣 */
async function deptLists(d, dept, from, c) {
  const orig = { cards: {}, weeks: {}, events: {} }, q = (col, ...w) => many(query(collection(d, col), where("deptId", "==", dept), ...w), orig[col], c);
  try {
    const [open, done, weeks, events] = await Promise.all([
      q("cards", from ? where("state", "==", "open") : where("state", "in", ["open", "done"])),
      from ? q("cards", where("state", "==", "done"), where("doneAt", ">=", dayTs(from)), orderBy("doneAt", "desc")) : [],
      q("weeks", ...(from ? [where("date", ">=", from), orderBy("date", "desc")] : [])),
      q("events", ...(from ? [where("start", ">=", dayTs(from)), orderBy("start")] : [])).catch(e => { if (e.code !== "permission-denied") throw e;return null; }),   /* 06：時間事件（行事曆）要登入才讀得到；沒登入（null）時卡片沒有時間、看板其餘照常。其他原因讀不到就整份失敗：放一份缺時間的進畫面，改卡片存檔時那些時間會不見 */
    ]);
    /* 進行中、已完成是兩次查詢：中間剛好有人把一張結案（或移回來），兩邊都會有它，留版本新的那一份 */
    const cards = new Map();for (const x of open.concat(done)) if (!(cards.get(x.id) && cards.get(x.id).version > x.version)) cards.set(x.id, x);
    return { from, cards: [...cards.values()], weeks, events, orig };
  } catch (e) {
    if (!from || e.code !== "failed-precondition") throw e;
    console.error("缺索引，改成全部讀", e);return deptLists(d, dept, "", c);
  }
}
async function loadDeptNet(cfg, dept, from, c) {
  const d = fb(cfg).db, by = () => where("deptId", "==", dept);
  const none = v => e => { if (c.srv && e.code !== "permission-denied") throw e;return v; };   /* 沒有權限讀的當成沒有；c.srv 時連不到伺服器不算「沒有」，整份失敗 */
  const orig = { settings: {}, issues: {}, labels: {} };
  const [settings, org, grant, list, issues, labels, legacy, minutes] = await Promise.all([
    one(doc(d, "deptSettings", dept), orig.settings, c),
    one(doc(d, "org", "config"), null, c),
    dept === "president" ? one(doc(d, "grants", "meetingEdit"), null, c).catch(none(null)) : null,   /* 06：沒登入讀不到（只有登入的人看得到會議授權），不影響看板 */
    deptLists(d, dept, from, c),
    many(query(collection(d, "issues"), by()), orig.issues, c),
    many(query(collection(d, "labels"), by()), orig.labels, c),
    many(query(collection(d, "legacyIdentities"), by()), null, c).catch(none([])),   /* 06：舊身分（歷史卡片負責人的名字）要登入才讀得到；沒登入時負責人不顯示（team.js staffName） */
    /* 秘書處的會議紀錄（2026-11-20）：只有秘書處與總管理員讀得到；其他人讀不到就當成沒有（不影響看板） */
    dept === "secretariat" ? many(collection(d, "meetingMinutes"), null, c).catch(none(null)) : null,
  ]);
  window.Term.learn(org && org.termStart);
  Object.assign(orig, list.orig);
  /* from：這一份從哪一天開始讀的（空的＝全部） */
  const src = { from: list.from, settings, org, grant, cards: list.cards, issues, weeks: list.weeks, labels, events: list.events || [], legacy, minutes };
  if (src.from) await keepOld(d, dept, src, orig, c);
  if (list.events) await fillTimes(d, src, orig, c);
  return { data: window.StoreMap.toState(dept, src), src, orig, stale: !!c.old };
}
/* 只讀這學期時要補回來、收起來的：
   1. 部門勾了留下的舊卡片、舊週報（deptSettings 的 follows 裡部門自己的項目，termdata.js）：一份一份讀。
   2. 結案的議題：這學期結案的、勾了留下的、讀到的卡片還掛著的（卡片的母議題要對得到）留著，其他不放進畫面。議題一學期只有幾件，照舊整份讀、在這裡篩。
   卡片早於 from 的時間標記由下面的 fillTimes 補。 */
async function keepOld(d, dept, src, orig, c) {
  const st = src.settings, kept = kind => (Array.isArray(st && st.follows) ? st.follows : []).filter(f => f && f.dept === dept && f.kind === kind && SAFE(f.ref)).map(f => f.ref);
  const more = (col, ids) => Promise.all(lack(ids, src[col]).map(id => one(doc(d, col, id), orig[col], c).catch(e => { if (e.code !== "permission-denied") throw e;return null; })))
    .then(a => src[col].push(...a.filter(x => x && x.deptId === dept && (col !== "cards" || x.state === "open" || x.state === "done"))));   /* 已經刪掉的文件讀起來是 permission-denied：略過 */
  await Promise.all([more("cards", kept("done")), more("weeks", kept("week"))]);
  const on = new Set([...kept("issue"), ...src.cards.map(x => x.issueId)]);
  src.issues = src.issues.filter(i => !i.doneAt || String(i.doneAt) >= src.from || on.has(i.id));
}
const lack = (ids, list) => { const has = new Set(list.map(x => x.id));return [...new Set(ids)].filter(id => SAFE(id) && !has.has(id)); };
/* 卡片上列了、這次沒讀到的時間標記照 ID 補讀：早於 from 的，還有別人剛好在這時候新增的（卡片跟時間是分開查的）。一張卡片的時間要是完整的，少了存檔時會被當成刪掉。
   還是沒有、卡片又是一分鐘內改的：時間可能在對方的下一批才寫進去（store-write.js），等一下再補一次。補讀失敗就整份失敗，不放一份缺時間的進畫面 */
async function fillTimes(d, src, orig, c) {
  const miss = cards => lack(cards.flatMap(x => Array.isArray(x.timeIds) ? x.timeIds : []), src.events), more = async ids => ids.length && src.events.push(...await timesOf(d, ids, orig.events, c));
  await more(miss(src.cards));
  const late = miss(src.cards.filter(x => { const t = orig.cards[x.id] && orig.cards[x.id].updatedAt;return t && t.toMillis && Math.abs(Date.now() - t.toMillis()) < 6e4; }));
  if (late.length && !c.old) { await new Promise(r => setTimeout(r, 900));await more(late); }
}
/* 照 ID 讀時間標記（一次查詢最多 30 個 ID） */
async function timesOf(d, ids, o, c) {
  const parts = [];for (let i = 0; i < ids.length; i += 30) parts.push(ids.slice(i, i + 30));
  return (await Promise.all(parts.map(p => many(query(collection(d, "events"), where(documentId(), "in", p)), o, c)))).flat();
}
/* 學期資料（2026-12-25，termdata.js，唯讀）：[lo, hi) 之間完成的卡片與每週報告；lo 空的＝最早的學期（更早的、沒有完成時間的舊資料都算進來）。
   議題整份給（結案的由 termdata.js 照日期挑，其他的當卡片的母議題名稱）。時間標記不在這裡讀：打開一張才讀那一張的（loadTimes） */
async function loadTerm(cfg, dept, lo, hi) {
  await authReady(cfg);
  const d = fb(cfg).db;
  return cached(`${uidOf(cfg)}|dept|${dept}|term|${lo}|${hi}`, TTL_TERM, async c => {
    const q = (col, ...w) => many(query(collection(d, col), where("deptId", "==", dept), ...w), null, c), done = where("state", "==", "done"), byDay = e => { if (e.code !== "failed-precondition") throw e;console.error("缺索引，改成全部讀", e);return null; };
    const [ranged, blank, weeks, issues, labels, legacy] = await Promise.all([
      q("cards", done, ...(lo ? [where("doneAt", ">=", dayTs(lo))] : []), where("doneAt", "<", dayTs(hi)), orderBy("doneAt", "desc")).catch(byDay),
      lo ? [] : q("cards", done, where("doneAt", "==", null)),
      q("weeks", ...(lo ? [where("date", ">=", lo)] : []), where("date", "<", hi), orderBy("date", "desc")).catch(byDay),
      q("issues"), q("labels"), q("legacyIdentities").catch(() => []),
    ]);
    return { cards: ranged ? ranged.concat(blank) : (await q("cards", where("state", "in", ["open", "done"]))).filter(x => x.state === "done"), weeks: weeks || await q("weeks"), issues, labels, legacy, events: [] };
  }, T);
}
const loadTimes = async (cfg, ids) => { await authReady(cfg);return timesOf(fb(cfg).db, ids.filter(SAFE)); };
/* 這個部門在這台裝置存的讀取結果作廢（保留勾選寫完、換了開學日之後，下次進來才是新的） */
const dropDept = (cfg, dept) => drop(`${uidOf(cfg)}|dept|${dept}`);

/* 02D：編輯紀錄、回復檢查（docs/遷移步驟.md）。版本歷史＝collection group versions（索引 Q9：deptId＋at；規則只給總管理員與該部門編輯者，
   其他人讀不到＝permission-denied）；稽核紀錄只有總管理員讀得到（依 at，單一欄位索引）。回傳 {t（毫秒）, by（UID）, ...}。 */
const verRow = s => { const v = s.data(); return { kind: "ver", t: v.at ? v.at.toMillis() : 0, by: v.by || "", version: v.version, title: v.title || "", deptId: v.deptId, imported: v.imported === true }; };
async function versionsSince(cfg, dept, since) {
  await authReady(cfg);
  return cached(`${uidOf(cfg)}|ver|${dept}|${since}`, TTL_HIST, async c => {
    const qs = seen(await getDocs(query(collectionGroup(fb(cfg).db, "versions"), where("deptId", "==", dept), where("at", ">=", Timestamp.fromMillis(since)), orderBy("at"))), c);
    stats.docs += Math.max(1, qs.docs.length);
    return qs.docs.map(verRow);
  });
}
/* 生成週報的「完成事項」用（2026-12-04）：卡片不記每一行是哪一天勾的，從版本歷史推回去（不改資料結構、不改規則）。
   since（毫秒）之後有存過版本的卡片，各取「這段期間開始前的最後一版」（期間內最早那一版的前一版；期間內才新建的＝沒有前一版＝空的；
   遷移匯入的第 1 版本身就是匯入前的樣子）裡已經勾起來的行。回傳 {卡片 ID（畫面上的）: {at（期間內最後一次存檔，毫秒）, checked: [{id, text}]}}；
   前一版讀不到的卡片給 null（不猜）。until（毫秒，可不給）：只看到這個時間以前的版本，往前翻一週時只補那一段。這裡不暫存；一天讀一次的那一份由 weekKeep 存 */
async function checkedBefore(cfg, dept, since, until) {
  await authReady(cfg);
  const d = fb(cfg).db, M = window.StoreMap, first = new Map(), last = new Map(), out = {};
  const qs = await getDocs(query(collectionGroup(d, "versions"), where("deptId", "==", dept), where("at", ">=", Timestamp.fromMillis(since)), ...(until ? [where("at", "<", Timestamp.fromMillis(until))] : []), orderBy("at")));
  if (qs.metadata.fromCache) throw Object.assign(new Error("offline"), { code: "unavailable" });   /* 沒連上：裝置上剩的版本不齊，算出來會少掉這週勾起來的，還會記一整天 */
  stats.docs += Math.max(1, qs.docs.length);
  qs.docs.forEach(s => { const v = s.data(), id = v.cardId; if (typeof id !== "string" || !(v.version >= 1)) return;
    if (!first.has(id) || v.version < first.get(id).version) first.set(id, v); last.set(id, Math.max(last.get(id) || 0, v.at ? v.at.toMillis() : 0)); });
  await Promise.all([...first].map(async ([id, v]) => {
    let base = v.imported === true ? v : null, known = !!base || v.version === 1;
    if (!known) { const s = await getDoc(doc(d, "cards", id, "versions", String(v.version - 1))).catch(e => { if (e.code === "unavailable") throw e;return null; }); stats.docs += 1; if (s && s.exists()) { base = s.data(); known = true; } }
    if (!known) out[M.oid(dept, id)] = null;
    else out[M.oid(dept, id)] = { at: last.get(id), checked: base ? M.fromFsBlocks(dept, base.blocks).filter(b => b.check).map(b => ({ id: b.id, text: String(b.text || "") })) : [] };
  }));
  return out;
}
/* 每週報告要的「七天前勾著哪些」（weekly.js 的 weekBase）：存在這台裝置 ms 毫秒內用同一份。鑰匙不放在 dept| 底下，存檔時不會一起作廢；登出、強制刷新照樣清掉 */
const weekKeep = async (cfg, dept, ms, make) => { await authReady(cfg);return cached(`${uidOf(cfg)}|wkb|${dept}`, ms, make, T); };
/* 一頁（由新往舊）：cursor＝上一頁最舊的那一筆（同一個時間的不會漏掉） */
async function versionsPage(cfg, dept, cursor, n) {
  await authReady(cfg);
  const qs = await getDocs(query(collectionGroup(fb(cfg).db, "versions"), where("deptId", "==", dept), orderBy("at"), ...(cursor ? [endBefore(cursor)] : []), limitToLast(n)));
  stats.docs += Math.max(1, qs.docs.length);
  return { rows: qs.docs.map(verRow), cursor: qs.docs[0] || cursor, more: qs.docs.length === n };
}
async function auditSince(cfg, since) {
  await authReady(cfg);
  return cached(`${uidOf(cfg)}|audit|${since}`, TTL_HIST, async c => {
  const qs = seen(await getDocs(query(collection(fb(cfg).db, "auditLogs"), where("at", ">=", Timestamp.fromMillis(since)), orderBy("at"))), c);
  stats.docs += Math.max(1, qs.docs.length);
  return qs.docs.map(s => { const a = s.data(); return { kind: "audit", id: s.id, t: a.at ? a.at.toMillis() : 0, by: a.actor || "", col: a.col, docId: a.docId, action: a.action, before: a.before || {}, after: a.after || {} }; });
  });
}

/* ui-06：行事曆「活動」「會議」與主頁的全會行事曆：scope 是 all-activity／all-meeting 的時間事件（索引 Q13：scope＋start）。
   讀取量：只讀 [from, to) 開始的那幾筆（呼叫端給一個月份前後的範圍，讀過的留在記憶體）；只讀不寫。回傳 {id, ...時間值換成 __ts}。
   06：行事曆（時間事件）要登入才讀（DievE 2026-11-20 決定）：沒登入直接回 permission-denied，畫面顯示「登入後才看得到」（notify.js）。
   沒有 scope＋visibility＋start 的複合索引，所以用總覽／全會行事曆（未登入）已經有的索引 Q2（visibility＋start），scope 在這裡篩 */
async function eventsByScope(cfg, scope, from, to, o = {}) {
  await authReady(cfg);
  const { db, auth } = fb(cfg);
  if (!auth.currentUser) throw Object.assign(new Error("login required"), { code: "permission-denied" });
  const range = [where("start", ">=", Timestamp.fromMillis(from)), where("start", "<", Timestamp.fromMillis(to)), orderBy("start")];
  return cached(`${auth.currentUser.uid}|scope|${scope}|${from}|${to}`, TTL_EVENTS, c => many(query(collection(db, "events"), where("scope", "==", scope), ...range), null, c), T);
}
/* 行事曆「活動」的活動專案（2026-11-24）：活動部的專案＝issues 裡 deptId 是 events 的那幾筆（名稱、起訖）。只讀這一個集合，不讀整個部門。
   跟行事曆其他內容一樣要登入才讀；期限短（2 分鐘），剛建立的專案回主頁很快就看得到 */
async function issuesOf(cfg, dept, o = {}) {   /* o.open＝主頁的專案卡片：議題本來就對外公開，沒登入也讀；行事曆不帶（行事曆要登入） */
  await authReady(cfg);
  const { db, auth } = fb(cfg);
  if (!auth.currentUser && !o.open) throw Object.assign(new Error("login required"), { code: "permission-denied" });
  return cached(`${uidOf(cfg)}|issues|${dept}`, TTL_PRES, c => many(query(collection(db, "issues"), where("deptId", "==", dept)), null, c), T);
}
/* 登出、換帳號：這台裝置上存的讀取結果全部清掉（不留給下一個人） */
const clearCache = async () => { await drop(""); return wipePersistence(); };   /* 回傳 true＝連 Firestore 的離線快取也清了（連線已終止，呼叫端要重新載入頁面） */
/* 設定的「強制刷新」：這個登入身分在這台裝置上存的讀取結果全部作廢（別的部門、行事曆、名單下次用到時才重讀；目前的部門由呼叫端立刻強制重讀） */
const dropCache = () => drop("");

window.BoardFirestore = { loadDept, loadTerm, loadTimes, dropDept, versionsSince, versionsPage, checkedBefore, weekKeep, auditSince, eventsByScope, issuesOf, clearCache, dropCache, wake, back, stats };
dispatchEvent(new Event("board-firestore-ready"));
