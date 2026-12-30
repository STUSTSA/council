/* 核心｜Firestore 寫入（02D，docs/architecture/permissions.md 第 5.1 節、5.1d 節）。ES module：
   只有 source:"firestore" 的部門才由 store.js 載入（登入的人打開部門後先載好，沒登入的不載）。授權一律由 Security Rules 判斷，這裡只照規則要求的形狀寫：
   - 比對「上次讀回來時的畫面資料」與「現在的畫面資料」（store-map.js 的 desired），只寫改過的文件。
   - 卡片：新增＝卡片＋第 1 版同一批；修改內容＝version +1＋同一批新建那一版；從卡片拿掉的時間標記同一批刪掉（一批最多 3 個）；
     只換順序＝只改 order；結案時間＝伺服器時間。新建就是完成的卡片（完成這一段）先建成進行中，下一批再結案。
   - 新的時間標記跟卡片同一批；多到一批放不下：先寫一版「那幾行暫時是日期＋名稱的文字」，時間標記都寫好了再換成時間行（多一個版本），中途關掉也不會少掉日期。
   - 時間標記（events）一定列在卡片的 timeIds；換到別張卡片的時間標記（完成這一段）用新的 ID 重建。
   - 永久刪除：開始（purging＋刪除紀錄，亂數 nonce）→ 時間標記每批 3 個 → 版本由新往舊每批 3 個 → 最後一批刪卡片。
   - 議題、週報、標籤的刪除：部門管理員或總管理員，同一批寫刪除紀錄 auditLogs/{集合}_{ID}_delete_{被刪那一版 updatedAt 的毫秒}（02D D-d）。
   - 部門設定：rev +1＋同一批稽核紀錄 auditLogs/deptSettings_{部門}_{rev}；只有部門管理員與總管理員寫（週報基準 reportBase 只留著讀舊資料，2026-12-19 起畫面不再寫）。
   - 上次中斷的永久刪除（卡片停在 purging）：先查哪些時間標記與版本還在，用自己的一輪寫入接著清（失敗不擋這次的儲存）。
   - 前面的批已寫入、後面失敗：e.committed＞0，並帶 e.draft（換過 ID 的畫面資料）；已經寫進去的那幾份就地換進比對基準（base），store.js 重新讀、
     把別人改的併進來之後再呼叫一次，只會寫還沒寫進去的（store.js 的「多人同時改」段）。
   - 每一批規則讀取不超過 20 次（照 permissions.md 的算法、不依賴快取），用交易：先讀要改的文件，版本號（version、rev、updatedAt）
     跟上次讀到的不同就整批不寫（conflict），不會蓋掉別人剛存的內容；怎麼併、怎麼再存一次在 store.js。
   - 送出後斷線、收不到回覆的那一批：先讀伺服器上現在的內容，認出是自己剛寫的就算寫好（run 的重送、settle），不會被當成別人改的。
   錯誤一律丟出帶 code 的 Error（conflict、permission-denied、unavailable、badtime…）；e.committed＝失敗前已經寫入的批數。 */
import { fb, authReady } from "./fb-app.js";
import { doc, collection, query, where, getDoc, getDocs, runTransaction, serverTimestamp, Timestamp, onSnapshot, setDoc, deleteField }
  from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const MAX_READS = 20;
/* 每個寫入的規則讀取次數（不同文件的 get／exists／getAfter／existsAfter 各算一次；角色文件 2） */
const COST = { simple: 2, cardNew: 4, cardEdit: 4, ver: 1, reorder: 2, ev: 4, settings: 4, purgeStart: 6, sweepCard: 5, verDel: 5, cardDel: 3, delLogged: 12 };
const M = () => window.StoreMap;
const fail = code => Object.assign(new Error(code), { code });
/* 比對用：鍵排序後的 JSON */
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, y) => (o[y] = x[y], o), {}) : x);
const omit = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const chunks = (a, n) => { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; };
const rand = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");

/* {__now}／{__ts} → Firestore 型別；跟原本文件相同的欄位直接用原本的值（時間戳記保留微秒，規則的 unchanged 才會成立） */
function typed(v) {
  if (Array.isArray(v)) return v.map(typed);
  if (v && typeof v === "object") {
    if (v.__now) return serverTimestamp();
    if (typeof v.__ts === "number") return Timestamp.fromMillis(v.__ts);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typed(x)]));
  }
  return v;
}
function finalize(data, orig) {
  const o = {};
  for (const [k, v] of Object.entries(data)) o[k] = orig && k in orig && stable(M().plain(orig[k])) === stable(v) ? orig[k] : typed(v);
  return o;
}

/* 換到別張卡片的時間標記（完成這一段把過去的時間標記移到完成紀錄）：events 的 cardId 不能改，換新的 ID 重建；母議題的處理紀錄跟著換 */
function movedTimes(dept, s, src) {
  const at = new Map((src.events || []).map(e => [e.id, e.cardId])), nid = M().nid;
  (s.events || []).forEach(e => (e.times || []).forEach(t => {
    const was = at.get(nid(dept, t.id));
    if (!was || was === nid(dept, e.id)) return;
    const id = "t" + rand(6);
    (s.issues || []).forEach(i => (i.markers || []).forEach(m => { if (m.evId === e.id && m.tmId === t.id) m.tmId = id; }));
    t.id = id;
  }));
}

let db = null, me = "";
const stamp = () => ({ updatedAt: serverTimestamp(), updatedBy: me });
const sameTs = (a, b) => !!a && !!b && typeof a.isEqual === "function" && a.isEqual(b);
/* 一個不可分割的寫入單位：cost＝規則讀取次數、checks＝交易裡先讀的文件與條件、writes＝寫入 */
const unit = (cost, writes, checks = []) => ({ cost, writes, checks, paths: writes.map(w => w.path) });

/* ---------- 斷線：認得自己剛寫的（2026-12-26） ----------
   送出一批之後斷線，收不到回覆就不知道寫進去了沒有；照原樣重送，版本檢查會當成「別人改過」、新建的會被規則當成「沒有權限」，其實是自己剛寫的。
   所以每一批送出時記下寫完後每一份文件該是什麼內容（sentOf：跟著那一份比對基準的 src，重新讀過部門就是新的一份，舊紀錄跟著丟掉），
   重送之前（run）與下一次存檔一開始（settle）先讀伺服器上現在的內容來認：版本號、updatedBy、每一個欄位都跟送出的一模一樣才算自己寫的；
   只要有一點不同（別人改過、別人剛好也寫到同一個版本號、同一個帳號在另一台裝置改的）就不算，照舊由版本檢查擋下、重讀、併起來。 */
const SENT = new WeakMap(), NOW = serverTimestamp();
/* 路徑 → 伺服器上可能的樣子（最後一次確定寫進去的，加上之後沒收到回覆的；null＝刪掉） */
const sentOf = src => SENT.get(src) || SENT.set(src, new Map()).get(src);
/* 一批寫完後每一份文件的內容 [[路徑, 內容]…]。was＝寫入前的內容（update 只寫一部分欄位）。稽核紀錄與新建的那一版不列：跟主文件同一批，認主文件就夠 */
const outcome = (writes, was) => writes.filter(w => !w.path.startsWith("auditLogs/") && (w.op === "delete" || !w.path.includes("/versions/")))
  .map(w => [w.path, w.op === "delete" ? null : w.op === "update" ? { ...was.get(w.path), ...w.data } : w.data]);
function isMine(want, got) {
  if (!want || !got) return want === got;
  const w = { ...want };
  for (const k in w) if (NOW.isEqual(w[k]) && got[k] instanceof Timestamp) w[k] = got[k];   /* 伺服器時間：送出時還不知道是幾點 */
  return stable(M().plain(w)) === stable(M().plain(got));
}
/* 在交易裡讀伺服器上現在的內容（照 paths 的順序）。沒有這份＝null：不存在的卡片與版本，規則回的是沒有權限 */
const readIn = (tx, paths) => Promise.all(paths.map(p => tx.get(doc(db, p)).then(s => s.exists() ? s.data() : null, e => { if (e.code === "permission-denied") return null; throw e; })));
/* 送出的內容換成比對基準裡的樣子（伺服器時間用現在的：版本檢查不看它，只有議題、週報、標籤的 updatedAt 對不上，下次會重讀一次） */
const landed = x => x && Object.fromEntries(Object.entries(x).map(([k, v]) => [k, NOW.isEqual(v) ? Timestamp.now() : v]));
/* 用交易讀：一定連到伺服器。一般的讀取在斷線、剛連回來時會拿這台裝置存著的；正被監聽的那一份，連 getDocFromServer 給的都是監聽手上的（可能是更早的一版）。只讀不寫，讀完就丟出來結束。tries＝沒連上時最多試幾次（一次馬上知道，三次約兩三秒） */
async function readSrv(paths, tries = 3) {
  let got = null;
  await runTransaction(db, async tx => { got = await readIn(tx, paths); throw fail("read"); }, { maxAttempts: tries }).catch(e => { if (e.code !== "read") throw e; });
  return got;
}
const docAt = (src, path) => { const [col, id] = path.split("/"); return col === "deptSettings" ? src.settings : (src[col] || []).find(d => d.id === id); };
/* 存檔一開始：這份比對基準之後送出過的文件，是自己寫的就換進 base（就地換，store.js 手上的是同一份），之後的修改才接得上。
   新建的那一份已經在、但不是自己寫的樣子（別人接著改過）：當成送出的那個樣子已經寫進去了，接下來的版本檢查會發現別人改過，不會再當成新的寫一次。
   讀不到（還在斷線）就丟 unavailable，紀錄留著下次再認 */
async function settle(dept, base) {
  const sent = sentOf(base.src), paths = [...sent.keys()], mine = [];
  if (!paths.length) return;
  const got = await readSrv(paths);
  paths.forEach((p, i) => {
    if (sent.get(p).some(x => isMine(x, got[i]))) mine.push([p, got[i]]);
    else if (got[i] && !docAt(base.src, p)) mine.push([p, landed(sent.get(p).find(x => x))]);
  });
  if (mine.length) window.fsBaseSet(dept, base, mine);
}

/* 永久刪除（permissions.md 第 5.1 節，順序同 backend/tests/helpers.js 的 purgeCard）。versions＝現存的版本號（由新往舊刪） */
function purgeUnits(dept, id, card, versions, { start, srcEvents }) {
  const cp = `cards/${id}`, out = [];
  if (start) {
    const nonce = rand(12);
    out.push(unit(COST.purgeStart, [
      { path: cp, op: "update", data: { state: "purging", deletedAt: serverTimestamp(), deletedBy: me, purgeLog: nonce, ...stamp() } },
      { path: `auditLogs/cards_${id}_purge_${nonce}`, op: "set", data: { col: "cards", docId: id, rev: card.version, action: "purge", actor: me, at: serverTimestamp(),
        before: { title: card.title, deptId: card.deptId, state: card.state }, after: { state: "purging" }, ref: nonce } }],
      [{ path: cp, ok: s => s && s.version === card.version && (s.state === "open" || s.state === "done") }]));
  }
  /* 交易裡先確認：卡片的 timeIds 還是算的時候那一份、要刪的時間標記與版本都還在（兩個人同時接著清時，後到的整批不寫、重算） */
  const left = [...(card.timeIds || [])], exists = p => ({ path: p, ok: s => !!s });
  while (left.length) {
    const was = left.slice(), gone = left.splice(0, 3), rest = left.slice();
    const dels = gone.filter(e => srcEvents.has(e));   /* timeIds 裡沒有文件的 ID（中斷過的寫入）只從清單拿掉（規則 onlyShrinks 允許） */
    out.push(unit(COST.sweepCard + COST.ev * dels.length,
      [...dels.map(e => ({ path: `events/${e}`, op: "delete" })), { path: cp, op: "update", data: { timeIds: rest, ...stamp() } }],
      [{ path: cp, ok: s => s && s.state === "purging" && stable(s.timeIds || []) === stable(was) }, ...dels.map(e => exists(`events/${e}`))]));
  }
  const vs = versions.slice().sort((a, b) => b - a);
  while (vs.length > 3) { const part = vs.splice(0, 3);
    out.push(unit(COST.verDel * 3, part.map(v => ({ path: `${cp}/versions/${v}`, op: "delete" })), part.map(v => exists(`${cp}/versions/${v}`)))); }
  out.push(unit(COST.verDel * vs.length + COST.cardDel, [...vs.map(v => ({ path: `${cp}/versions/${v}`, op: "delete" })), { path: cp, op: "delete" }],
    [{ path: cp, ok: s => s && s.state === "purging" && !(s.timeIds || []).length }, ...vs.map(v => exists(`${cp}/versions/${v}`))]));
  return out;
}

/* 上次中斷的永久刪除（卡片停在 purging）：同部門的編輯者下次儲存時接著清完。
   timeIds 裡的 ID 不一定有文件（中斷過的寫入）：規則不允許編輯者刪不存在的時間標記（rules-02d P-02），所以先查這張卡片現存的時間標記，
   不在的只從清單拿掉（P-01）。版本也照現存的刪。 */
async function resumeUnits(dept) {
  const out = [];
  const qs = await getDocs(query(collection(db, "cards"), where("deptId", "==", dept), where("state", "==", "purging")));
  for (const s of qs.docs) {
    const c = s.data(), ids = new Set();
    const have = new Set((await getDocs(query(collection(db, "events"), where("cardId", "==", s.id)))).docs.map(x => x.id));
    for (const e of c.timeIds || []) if (have.has(e)) ids.add(e);
    const vs = (await getDocs(collection(db, `cards/${s.id}/versions`))).docs.map(v => +v.id).filter(Number.isFinite);
    out.push(...purgeUnits(dept, s.id, c, vs, { start: false, srcEvents: ids }));
  }
  return out;
}
/* 接續清除用自己的一輪寫入：失敗（別人同時在清＝conflict）就重新查、再試，最多 3 次；其他錯誤丟給呼叫端（呼叫端不擋這次的儲存） */
async function resume(dept) {
  for (let i = 0; i < 3; i++) {
    const units = await resumeUnits(dept);
    if (!units.length) return;
    try { await run(units); return; } catch (e) { if (e.code !== "conflict") throw e; }
  }
}

async function saveDept(cfg, dept, base, next, opt = {}) {
  await authReady(cfg);
  const f = fb(cfg);
  db = f.db; me = f.auth.currentUser && f.auth.currentUser.uid;
  if (!me) throw fail("permission-denied");
  const kept = ["weeks", ...(opt.admin ? [] : ["issues", "labels"])], had = kept.map(k => new Set(base.state[k].map(x => x.id)));
  await settle(dept, base);
  const src = base.src, orig = base.orig;
  const draft = JSON.parse(JSON.stringify(next));
  /* 剛剛才認出來是自己寫進去了的（回覆掉了，使用者又放棄修改）：畫面上沒有，不是使用者刪掉的。每週報告是程式建的；議題、標籤這個身分本來就不能刪 */
  kept.forEach((k, i) => base.state[k].forEach(x => { if (!had[i].has(x.id) && !draft[k].some(y => y.id === x.id)) draft[k].push(JSON.parse(JSON.stringify(x))); }));
  movedTimes(dept, draft, src);
  const B = M().desired(dept, base.state, src, me), N = M().desired(dept, draft, src, me);
  const rawOf = k => new Map((src[k] || []).map(d => [d.id, d]));
  const R = { cards: rawOf("cards"), issues: rawOf("issues"), weeks: rawOf("weeks"), labels: rawOf("labels"), events: rawOf("events") };
  const units = [];
  const ts = t => { if (!t.start || !t.end) throw fail("badtime"); return t; };
  /* ---- 部門設定（管理員以上；稽核鏈） ---- */
  if (stable(B.settings) !== stable(N.settings) && opt.admin) {
    const r = src.settings, o = orig.settings[dept];
    if (!r && !opt.super) throw fail("permission-denied");
    const rev = r ? r.rev + 1 : 1, keys = Object.keys({ ...B.settings, ...N.settings }).filter(k => stable(B.settings[k]) !== stable(N.settings[k]));
    units.push(unit(COST.settings, [
      { path: `deptSettings/${dept}`, op: "set", data: { ...finalize(N.settings, o), rev, ...stamp() } },
      { path: `auditLogs/deptSettings_${dept}_${rev}`, op: "set", data: { col: "deptSettings", docId: dept, rev, action: "update", actor: me, at: serverTimestamp(),
        before: {}, after: { fields: keys }, ref: "" } }],
      r ? [{ path: `deptSettings/${dept}`, ok: s => s && s.rev === r.rev }] : []));
  }

  /* ---- 標籤、議題、週報：新增、修改；刪除＝部門管理員或總管理員，同一批寫刪除紀錄（02D D-d，permissions.md 第 5.1g 節） ---- */
  for (const kind of ["labels", "issues", "weeks"]) {
    const rev = kind === "issues";
    for (const [id, d] of Object.entries(N[kind])) {
      const b = B[kind][id], p = `${kind}/${id}`, r = R[kind].get(id), o = orig[kind][id];
      if (b && stable(b) === stable(d)) continue;
      if (!b) units.push(unit(COST.simple, [{ path: p, op: "set", data: { ...typed(d), ...(rev ? { rev: 1 } : {}), ...stamp() } }],
        kind === "weeks" ? [{ path: p, ok: s => !s }] : []));   /* 自動的每週報告 ID 是固定的（weekly.js）：別人剛建了同一週那一份＝conflict，併過再存 */
      else units.push(unit(COST.simple, [{ path: p, op: "set", data: { ...finalize(d, o), ...(rev ? { rev: r.rev + 1 } : {}), ...stamp() } }],
        [{ path: p, ok: s => s && (rev ? s.rev === r.rev : sameTs(s.updatedAt, o && o.updatedAt)) }]));
    }
    for (const id of Object.keys(B[kind])) if (!N[kind][id]) {
      if (!opt.admin) throw fail("permission-denied");
      const r = R[kind].get(id), o = orig[kind][id];
      if (!o || !o.updatedAt || typeof o.updatedAt.toMillis !== "function") throw fail("conflict");
      /* 紀錄 ID 由被刪的那一版決定（updatedAt 的毫秒）；交易裡確認文件還是那一版。
         正式專案的伺服器時間到微秒，SDK 的 toMillis() 會帶小數，規則的 toMillis() 是整數（捨去）：取整數才對得上（02D 審查 P1-1） */
      const title = kind === "issues" ? r.title : kind === "weeks" ? r.date : r.name;
      units.push(unit(COST.delLogged, [{ path: `${kind}/${id}`, op: "delete" },
        { path: `auditLogs/${kind}_${id}_delete_${Math.floor(o.updatedAt.toMillis())}`, op: "set", data: { col: kind, docId: id, rev: rev ? r.rev : 0, action: "delete", actor: me,
          at: serverTimestamp(), before: { title, deptId: r.deptId }, after: {}, ref: "" } }],
        [{ path: `${kind}/${id}`, ok: s => s && sameTs(s.updatedAt, o.updatedAt) && (!rev || s.rev === r.rev) }]));
    }
  }

  /* ---- 卡片與時間標記 ---- */
  const verDoc = (id, c, v, times) => ({ path: `cards/${id}/versions/${v}`, op: "set", data: { cardId: id, deptId: c.deptId, version: v, title: c.title,
    blocks: c.blocks, times, state: c.state, by: me, at: serverTimestamp(), imported: false } });
  const timesOf = (D, id, c) => (c.timeIds || []).filter(e => D.events[e]).map(e => ({ id: e, label: D.events[e].label, startRaw: D.events[e].startRaw, endRaw: D.events[e].endRaw }));
  const evNew = eid => ({ path: `events/${eid}`, op: "set", data: { ...typed(ts(N.events[eid])), rev: 1, ...stamp() } });
  /* 這張卡片新的時間標記：放得下就跟卡片同一批（fit，cost＝卡片那一個單位的讀取次數）；放不下時 text＝先寫的那一版內容（沒有哪一行連著它的不用） */
  const evFresh = (d, cost) => {
    const all = d.timeIds.filter(e => !B.events[e]), fit = all.length <= Math.floor((MAX_READS - cost) / COST.ev) ? all : [], late = new Set(fit.length ? [] : all.filter(e => d.blocks.time.includes(e)));
    const at = i => late.has(d.blocks.time[i]) ? N.events[d.blocks.time[i]] : null;
    return { fit, text: !late.size ? null : { ...d, blocks: { ...d.blocks, time: d.blocks.time.map((x, i) => at(i) ? null : x), check: d.blocks.check.map((x, i) => at(i) && !x ? null : x),
      text: d.blocks.text.map((x, i) => at(i) ? M().dated({ start: at(i).startRaw, end: at(i).endRaw, place: at(i).place }, x) : x) } } };
  };
  /* 先寫了文字的那一版：時間標記都寫好了，換成時間行。look＝這中間別人改了、刪了那幾個時間標記：先重讀、併起來 */
  const evLast = (id, d, v, times) => ({ ...unit(COST.cardEdit + COST.ver, [{ path: `cards/${id}`, op: "update", data: { blocks: d.blocks, version: v, ...stamp() } }, verDoc(id, d, v, times)],
    [{ path: `cards/${id}`, ok: s => s && s.version === v - 1 && (s.state === "open" || s.state === "done") }]),
    look: d.blocks.time.filter(e => e && !B.events[e]).map(e => ({ path: `events/${e}`, ok: s => s && s.rev === 1 })) });
  const evWrites = (id, skip = []) => {
    const out = [];
    for (const [eid, e] of Object.entries(N.events)) {
      if (e.cardId !== id) continue;
      const b = B.events[eid], r = R.events.get(eid);
      if (b && stable(b) === stable(e) || skip.includes(eid)) continue;
      if (!b) out.push(unit(COST.ev, [evNew(eid)]));
      else out.push(unit(COST.ev, [{ path: `events/${eid}`, op: "set", data: { ...finalize(ts(e), orig.events[eid]), rev: r.rev + 1, ...stamp() } }],
        [{ path: `events/${eid}`, ok: s => s && s.rev === r.rev }]));
    }
    return out;
  };
  /* 新卡片先寫、再改舊卡片（完成這一段：完成紀錄與它的時間標記先建好，才從原本的卡片拿掉，中途失敗也不會少掉時間標記） */
  const cardOrder = Object.entries(N.cards).sort(([a], [b]) => (B.cards[a] ? 1 : 0) - (B.cards[b] ? 1 : 0));
  for (const [id, d] of cardOrder) {
    const b = B.cards[id], cp = `cards/${id}`;
    if (!b) {   /* 新增：卡片＋第 1 版（一定是進行中）；時間標記接在後面；完成這一段產生的完成紀錄再結案（下一版） */
      const F = evFresh(d, COST.cardNew + COST.ver), c0 = { ...d, state: "open", doneAt: null }, c1 = { ...(F.text || d), state: "open", doneAt: null };
      let v = 1;
      units.push(unit(COST.cardNew + COST.ver + COST.ev * F.fit.length, [{ path: cp, op: "set", data: { ...typed(c1), version: 1, ...stamp() } }, verDoc(id, c1, 1, timesOf(N, id, d)), ...F.fit.map(evNew)]));
      units.push(...evWrites(id, F.fit));
      if (F.text) units.push(evLast(id, c0, ++v, timesOf(N, id, d)));
      if (d.state === "done") {   /* createdAt 已是第一批的伺服器時間，不能再寫：只改狀態 */
        const c2 = { ...c0, state: "done" }, want = v++;
        units.push(unit(COST.cardEdit + COST.ver, [{ path: cp, op: "update", data: { state: "done", doneAt: serverTimestamp(), version: v, ...stamp() } }, verDoc(id, c2, v, timesOf(N, id, d))],
          [{ path: cp, ok: s => s && s.version === want }]));
      }
      continue;
    }
    const r = R.cards.get(id), o = orig.cards[id];
    const content = stable(omit(b, ["order"])) !== stable(omit(d, ["order"]));
    const at = s => s && s.order === r.order && (s.state === "open" || s.state === "done");   /* 排序也要是上次讀到的：只換順序不會動版本號，照舊的寫會把別人剛換的順序改回去 */
    let v = r.version, fit = [], text = null;
    if (content) {
      /* 從 timeIds 拿掉的時間標記同一批刪掉，一批最多 3 個；超過就先分批只拿掉時間標記（每批也是一個新版本），最後一批再寫全部內容。
         只是變回文字的那幾行（打日期轉的按了復原），文字跟著那一批一起換回來：中途關掉也不會少掉日期 */
      const drop = (r.timeIds || []).filter(e => !d.timeIds.includes(e)), parts = chunks(drop, 3);
      if (!parts.length) parts.push([]);
      let left = (r.timeIds || []).slice();
      const nowAt = new Map(d.blocks.id.map((x, i) => [x, i])), to = (k, i, was) => { const j = nowAt.get(b.blocks.id[i]), x = b.blocks.time[i]; return x && !left.includes(x) && j !== undefined && !d.blocks.time[j] ? d.blocks[k][j] : was; };
      parts.forEach((part, k) => {
        const last = k === parts.length - 1, dels = part.filter(e => R.events.has(e));
        left = left.filter(e => !part.includes(e));
        const cost = COST.cardEdit + part.length + COST.ver + COST.ev * dels.length;
        if (last) ({ fit, text } = evFresh(d, cost));
        const c = last ? text || d : { ...b, timeIds: left.slice(), blocks: { ...b.blocks, time: b.blocks.time.map(x => left.includes(x) ? x : null), text: b.blocks.text.map((x, i) => to("text", i, x)), check: b.blocks.check.map((x, i) => to("check", i, x)) } }, want = v;
        v++;
        units.push({ ...unit(cost + COST.ev * fit.length,
          [{ path: cp, op: "set", data: { ...finalize(c, o), version: v, ...stamp() } }, verDoc(id, c, v, timesOf(last ? N : B, id, c)),
           ...dels.map(e => ({ path: `events/${e}`, op: "delete" })), ...fit.map(evNew)],
          [{ path: cp, ok: s => at(s) && s.version === want }, ...dels.map(e => ({ path: `events/${e}`, ok: s => s && s.rev === R.events.get(e).rev }))]),   /* 別人只改那個時間的時刻、地點時卡片的版本號不會動：要刪的、這次才連到行的也要是上次讀到的那一版 */
          look: last ? d.blocks.time.filter(e => R.events.has(e) && !b.blocks.time.includes(e)).map(e => ({ path: `events/${e}`, ok: s => s && s.rev === R.events.get(e).rev })) : [] });
      });
    } else if (b.order !== d.order) {
      units.push(unit(COST.reorder, [{ path: cp, op: "update", data: { order: d.order, ...stamp() } }],
        [{ path: cp, ok: s => at(s) && s.version === v }]));
    }
    units.push(...evWrites(id, fit));
    if (text) units.push(evLast(id, d, v + 1, timesOf(N, id, d)));
  }
  /* 畫面上刪掉的卡片：永久刪除（版本是連續的 1～version） */
  for (const id of Object.keys(B.cards)) if (!N.cards[id]) {
    const r = R.cards.get(id);
    units.push(...purgeUnits(dept, id, r, Array.from({ length: r.version }, (_, i) => i + 1), { start: true, srcEvents: R.events }));
  }

  /* 中斷的永久刪除先接著清（自己的一輪；失敗不擋這次的儲存，下次再試） */
  try { await resume(dept); } catch (_) { /* 下次儲存再試 */ }
  let done;
  try {
    done = await run(units, sentOf(src));
  } catch (e) {
    if (e.wrote && e.wrote.length) window.fsBaseSet(dept, base, e.wrote.map(([p, x]) => [p, landed(x)]));
    throw Object.assign(e, { draft });
  }
  done.landed = done.wrote.map(([p, x]) => [p, landed(x)]);   /* 寫進去的那幾份，換成比對基準裡的樣子（存完讀不到新的時用） */
  done.draft = draft;   /* 實際寫進去的那一份（換過 ID 的時間標記）：store.js 把同樣的 ID 套回畫面 */
  return done;
}

/* ---------- 秘書處會議編輯（2026-11-20；規則 cards 的 meetingEdit、events 的 meetingEditOfReportedCard，permissions.md 第 5.1i 節） ----------
   會長室開放（grants/meetingEdit 到期時間還沒到）時，秘書處在自己的看板改各部門標了報告的卡片。只寫規則允許秘書處改的：
   報告卡片的名稱、逐行內容（version +1＋同一批新建那一版）；它已有的時間標記的名稱、時間、地點、寫進母議題（rev +1）。
   其他差異：更新紀錄（touched、touchedAt）不寫（秘書處改的不算部門的更新）、
   母議題的處理紀錄（syncLink 改的）不寫（部門下次編輯那張卡片時會同步），其餘任何差異（專員、標籤、超連結、母議題、新增或刪掉卡片與時間標記、
   週報、標籤、部門設定）整次不寫、丟出 meeting-field。base＝{src, orig, state}（讀那個部門時留下的）；next＝改過的畫面資料。 */
const MEET_CARD = ["title", "blocks"], MEET_SKIP = ["touched", "touchedAt"],
  MEET_EV = ["label", "start", "end", "startRaw", "endRaw", "allDay", "place", "toIssue"];
async function saveMeeting(cfg, dept, base, next) {
  await authReady(cfg);
  const f = fb(cfg);
  db = f.db; me = f.auth.currentUser && f.auth.currentUser.uid;
  if (!me) throw fail("permission-denied");
  await settle(dept, base);
  const src = base.src, orig = base.orig;
  const B = M().desired(dept, base.state, src, me), N = M().desired(dept, JSON.parse(JSON.stringify(next)), src, me);
  const diff = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter(k => stable(a && a[k]) !== stable(b && b[k]));
  const sameKeys = (a, b) => stable(Object.keys(a).sort()) === stable(Object.keys(b).sort());
  if (stable(B.labels) !== stable(N.labels) || stable(B.weeks) !== stable(N.weeks) || stable(B.settings) !== stable(N.settings)
    || !sameKeys(B.cards, N.cards) || !sameKeys(B.events, N.events)) throw fail("meeting-field");
  const RC = new Map((src.cards || []).map(d => [d.id, d])), RE = new Map((src.events || []).map(d => [d.id, d]));
  const units = [];
  for (const [id, d] of Object.entries(N.cards)) {
    const ks = diff(B.cards[id], d).filter(k => !MEET_SKIP.includes(k));
    if (!ks.length) continue;
    const r = RC.get(id), o = orig.cards[id];
    if (!r || !o || r.report !== true || ks.some(k => !MEET_CARD.includes(k))) throw fail("meeting-field");
    const patch = finalize(Object.fromEntries(ks.map(k => [k, d[k]])), o), v = r.version + 1;
    const title = "title" in patch ? patch.title : o.title, blocks = "blocks" in patch ? patch.blocks : o.blocks;
    const times = (r.timeIds || []).filter(e => N.events[e]).map(e => ({ id: e, label: N.events[e].label, startRaw: N.events[e].startRaw, endRaw: N.events[e].endRaw }));
    units.push(unit(7, [
      { path: `cards/${id}`, op: "update", data: { ...patch, version: v, ...stamp() } },
      { path: `cards/${id}/versions/${v}`, op: "set", data: { cardId: id, deptId: r.deptId, version: v, title, blocks, times, state: r.state, by: me, at: serverTimestamp(), imported: false } }],
      [{ path: `cards/${id}`, ok: s => s && s.version === r.version && s.report === true && (s.state === "open" || s.state === "done") }]));
  }
  for (const [eid, e] of Object.entries(N.events)) {
    const ks = diff(B.events[eid], e);
    if (!ks.length) continue;
    const r = RE.get(eid), c = r && RC.get(r.cardId);
    if (!r || !c || c.report !== true || ks.some(k => !MEET_EV.includes(k))) throw fail("meeting-field");
    if (!e.start || !e.end) throw fail("badtime");
    units.push(unit(6, [{ path: `events/${eid}`, op: "update", data: { ...finalize(Object.fromEntries(ks.map(k => [k, e[k]])), orig.events[eid]), rev: r.rev + 1, ...stamp() } }],
      [{ path: `events/${eid}`, ok: s => s && s.rev === r.rev }]));
  }
  return run(units, sentOf(src));
}
/* 會長室開放秘書處今天的會議編輯（只有總管理員，規則 grants）：until＝到期的毫秒（今天結束）；null＝關閉（到期＝寫入的那一刻）。rev +1＋同一批稽核紀錄 */
async function setMeetGrant(cfg, until, by) {
  await authReady(cfg);
  const f = fb(cfg);
  db = f.db; me = f.auth.currentUser && f.auth.currentUser.uid;
  if (!me) throw fail("permission-denied");
  try {
    await runTransaction(db, async tx => {
      const ref = doc(db, "grants", "meetingEdit"), s = await tx.get(ref), rev = s.exists() ? (s.data().rev || 0) + 1 : 1;
      tx.set(ref, { until: until == null ? serverTimestamp() : Timestamp.fromMillis(until), by: String(by || "").slice(0, 40), at: serverTimestamp(), rev, ...stamp() });
      tx.set(doc(db, "auditLogs", `grants_meetingEdit_${rev}`), { col: "grants", docId: "meetingEdit", rev, action: until == null ? "close" : "open", actor: me,
        at: serverTimestamp(), before: {}, after: {}, ref: "" });
    }, { maxAttempts: 3 });
  } catch (e) { throw e && e.code ? e : fail("error"); }
}
/* 部門設定的 follows 清單（最多 100 筆 {id, dept, kind, ref（新資料庫的文件 ID）}，同一個部門同一個 ref 只留一筆；規則本來就允許那個部門的管理員與總管理員改，不新增欄位）：
   交易裡讀現在的清單、交給 edit 算出新的，有變才寫（rev +1＋同一批稽核紀錄）。回傳寫完的 {follows, rev} */
async function editFollows(cfg, owner, edit) {
  await authReady(cfg);
  const fx = fb(cfg);
  db = fx.db; me = fx.auth.currentUser && fx.auth.currentUser.uid;
  if (!me) throw fail("permission-denied");
  const r = doc(db, "deptSettings", owner), revOf = s => s.data().rev || 0;let seen;
  for (let n = 0; ; n++) try {
    return await runTransaction(db, async tx => {
      const s = await tx.get(r);
      if (!s.exists()) throw fail("permission-denied");
      const cur = Array.isArray(s.data().follows) ? s.data().follows : [], follows = edit(cur), rev = (seen = revOf(s)) + 1;
      if (stable(follows) === stable(cur)) return { follows, rev: seen };
      if (follows.length > 100) throw fail("full");
      tx.update(r, { follows, rev, ...stamp() });
      tx.set(doc(db, "auditLogs", `deptSettings_${owner}_${rev}`), { col: "deptSettings", docId: owner, rev, action: "update", actor: me, at: serverTimestamp(), before: {}, after: { fields: ["follows"] }, ref: "" });
      return { follows, rev };
    }, { maxAttempts: 3 });
  } catch (e) {
    /* 兩台裝置同時改：晚到的那一筆版本號對不上，規則回的是「沒有權限」（不是衝突），SDK 不會自己重試。讀一次版本，真的被別人先改了就照最新的清單再算一次 */
    const now = n < 3 && e && e.code === "permission-denied" ? await getDoc(r).then(s => s.exists() ? revOf(s) : seen, () => seen) : seen;
    if (now === seen) throw e && e.code ? e : fail("error");
  }
}
/* 清單裡加進（on）或拿掉一項；已經是那樣就原樣 */
function followSet(cur, f) {
  const ref = M().nid(f.dept, f.ref), hit = x => !!x && x.dept === f.dept && x.ref === ref;
  return cur.some(hit) === !!f.on ? cur : f.on ? cur.concat([{ id: "f" + rand(6), dept: f.dept, kind: f.kind, ref }]) : cur.filter(x => !hit(x));
}
/* 會長室的「收藏」（2026-11-23）：會長在別的部門看板按收藏＝把那一項加進（或拿掉）會長室自己的 follows */
const setFavorite = (cfg, f) => editFollows(cfg, "president", cur => followSet(cur, f));
/* 學期資料（2026-12-25，termdata.js）：部門自己的 follows 裡、dept 是自己的＝收進學期資料之後還要留在現行畫面的舊項目（kind：done 卡片／issue 議題／week 每週報告）。
   list＝這次改的幾項 [{kind, ref（畫面上的 ID）, on}]，一起寫 */
const setKeep = (cfg, dept, list) => editFollows(cfg, dept, cur => list.reduce((a, f) => followSet(a, { ...f, dept }), cur));
/* 開學日（2026-12-25）：org/config 的 termStart 存每學期一個的日期陣列（term.js；規則只有總管理員能寫）。學年名稱與甘特圖預設學期照現在的留著；文件還沒有就建一份 */
async function setTermDays(cfg, days) {
  await authReady(cfg);
  const fx = fb(cfg);
  db = fx.db; me = fx.auth.currentUser && fx.auth.currentUser.uid;
  if (!me) throw fail("permission-denied");
  try {
    await runTransaction(db, async tx => {
      const r = doc(db, "org", "config"), s = await tx.get(r);
      if (s.exists()) tx.update(r, { termStart: days, ...(["up", "down", ""].includes(s.data().semester) ? {} : { semester: "" }), ...stamp() });   /* 規則要求 semester 一定要有 */
      else tx.set(r, { yearLabel: "", semester: "", termStart: days, ...stamp() });
    }, { maxAttempts: 3 });
  } catch (e) { throw e && e.code ? e : fail("error"); }
}
/* 會議紀錄（規則 meetingMinutes：秘書處與總管理員）：一天一份 meetingMinutes/{日期}，items＝那一天的會議（state.minutes 裡日期相同的，跟遷移的寫法一樣） */
async function saveMinutes(cfg, date, items) {
  await authReady(cfg);
  const f = fb(cfg);
  db = f.db;
  try {
    await runTransaction(db, async tx => { tx.set(doc(db, "meetingMinutes", date), { date, items: JSON.parse(JSON.stringify(items)), deptId: "secretariat" }, { merge: true }); });   /* merge：同一天的 agenda（行政會議議程定版）要留著 */
  } catch (e) { throw e && e.code ? e : fail("error"); }
}
/* 行政會議議程定版（2026-11-21）：存在 meetingMinutes/{日期} 的 agenda 欄位；規則同 meetingMinutes（秘書處與總管理員）。
   多人同時編輯（2026-12-16）：交易裡先讀伺服器上現在的 agenda，有的話交給 merge(現在的) 併成要寫的那一份（meeting.js 的 agMerge3：別人改的欄位留著、這台改的蓋上去），
   沒傳 merge 或伺服器上還沒有就整份寫。agenda 欄位整個換掉（mergeFields，拿掉的欄位才真的拿掉）；同一份文件的 items（會議紀錄）、live（誰在編輯）不動。回傳實際寫進去的那一份 */
async function saveAgenda(cfg, date, agenda, merge) {
  await authReady(cfg);
  const f = fb(cfg);
  db = f.db;
  try {
    return await runTransaction(db, async tx => {
      const r = doc(db, "meetingMinutes", date), s = await tx.get(r), cur = s.exists() ? s.data().agenda : null;
      const out = JSON.parse(JSON.stringify(merge && cur && typeof cur === "object" && Array.isArray(cur.items) ? merge(cur) : agenda));
      tx.set(r, { date, deptId: "secretariat", agenda: out }, { mergeFields: ["date", "deptId", "agenda"] });
      return out;
    });
  } catch (e) { throw e && e.code ? e : fail("error"); }
}
/* 伺服器上某一天的議程（沒有、沒有權限＝null）；連不上就丟錯誤，不用這台裝置上剩的 */
async function readAgenda(cfg, date, tries) {
  await authReady(cfg);
  db = fb(cfg).db;
  const a = ((await readSrv(["meetingMinutes/" + date], tries))[0] || {}).agenda;
  return a && Array.isArray(a.items) ? a : null;
}
/* 即時監聽一天的議程（2026-12-16 多人同時編輯）：別人存了就 cb({agenda,live,me})；自己還沒送到伺服器的寫入（hasPendingWrites）不回報，
   這台裝置上剩的（fromCache）也不回報：交易寫進去的不會更新裝置上那一份，剛存完就換一天再換回來，會先拿到存之前的樣子。等伺服器的到（includeMetadataChanges：內容一樣也會通知）。
   live＝{uid:{n 名字,sec 正在看的段落,at 伺服器時間毫秒}}。讀不到（沒有權限）就安靜不回報。回傳取消監聽的函式 */
function watchAgenda(cfg, date, cb) {
  let off = () => {}, dead = false;
  authReady(cfg).then(() => {
    if (dead) return;
    const f = fb(cfg), me = f.auth.currentUser && f.auth.currentUser.uid;
    off = onSnapshot(doc(f.db, "meetingMinutes", date), { includeMetadataChanges: true }, s => {
      if (s.metadata.hasPendingWrites || s.metadata.fromCache) return;
      const d = s.exists() ? s.data() : {}, live = {};
      Object.entries(d.live && typeof d.live === "object" ? d.live : {}).forEach(([k, v]) => {
        if (v && typeof v === "object") live[k] = { n: String(v.n || ""), sec: String(v.sec || ""), at: v.at && v.at.toMillis ? v.at.toMillis() : 0 };
      });
      cb({ agenda: d.agenda && typeof d.agenda === "object" && Array.isArray(d.agenda.items) ? JSON.parse(JSON.stringify(d.agenda)) : null, live, me });
    }, () => {});
  }, () => {});
  return () => { dead = true; off(); };
}
/* 「誰正在編輯」：live.{自己的 uid}＝{n,sec,at}；info＝null 拿掉自己。只寫自己那一格，不碰 agenda */
async function setAgendaLive(cfg, date, info) {
  await authReady(cfg);
  const f = fb(cfg), me = f.auth.currentUser && f.auth.currentUser.uid;
  if (!me) throw fail("permission-denied");
  try {
    await setDoc(doc(f.db, "meetingMinutes", date), { live: { [me]: info ? { n: String(info.n || "").slice(0, 40), sec: String(info.sec || "").slice(0, 40), at: serverTimestamp() } : deleteField() } }, { merge: true });
  } catch (e) { throw e && e.code ? e : fail("error"); }
}

/* 依序裝進每一批（規則讀取 ≤ 20、同一份文件一批只寫一次），每一批一個交易。sent＝送出紀錄（sentOf），沒給的不留到下一次存檔 */
async function run(units, sent = new Map()) {
  const batches = [];
  let cur = null;
  for (const u of units) {
    if (u.cost > MAX_READS) throw fail("too-big");
    if (!cur || cur.cost + u.cost > MAX_READS || u.paths.some(p => cur.paths.has(p))) { cur = { cost: 0, paths: new Set(), units: [] }; batches.push(cur); }
    cur.cost += u.cost; u.paths.forEach(p => cur.paths.add(p)); cur.units.push(u);
  }
  let committed = 0;
  const wrote = [];   /* 已經確定寫進去的 [[路徑, 內容]…]，失敗時帶在 e.wrote */
  for (const b of batches) {
    const checks = b.units.flatMap(u => u.checks), writes = b.units.flatMap(u => u.writes);
    let last = null;   /* 這一批上一次送出的內容 */
    const look = b.units.flatMap(u => u.look || []).filter(c => !b.paths.has(c.path));   /* 這一批不寫、只看有沒有變的（交易裡只放要寫的） */
    const docsOf = l => l.filter(([p]) => p.split("/").length === 2), note = keep => docsOf(last).forEach(([p, x]) => sent.set(p, (keep && sent.get(p) || []).concat([x])));
    try {
      if (look.length) (await readSrv(look.map(c => c.path))).forEach((s, i) => { if (!look[i].ok(s)) throw fail("conflict"); });
      await runTransaction(db, async tx => {
        if (last) {   /* 重送：上一次可能已經寫進去了，只是沒收到回覆 */
          const got = await readIn(tx, last.map(([p]) => p));
          if (last.length && last.every(([, x], i) => isMine(x, got[i]))) throw fail("landed");
          if (last.some(([p, x], i) => x && got[i] && !checks.some(c => c.path === p))) { wrote.push(...docsOf(last)); throw fail("conflict"); }   /* 新建的那一份已經在、但不是剛送出的樣子：這一批寫進去了，別人接著改過 */
        }
        const now = await readIn(tx, checks.map(c => c.path));
        now.forEach((s, i) => { if (!checks[i].ok(s)) throw fail("conflict"); });
        for (const w of writes) {
          const ref = doc(db, w.path);
          if (w.op === "delete") tx.delete(ref); else if (w.op === "update") tx.update(ref, w.data); else tx.set(ref, w.data);
        }
        last = outcome(writes, new Map(checks.map((c, i) => [c.path, now[i]])));
        note(true);
      }, { maxAttempts: 3 });
    } catch (e) {
      if (!e || e.code !== "landed") {
        const err = e && e.code ? e : fail("error");
        Object.assign(err, { committed, wrote });
        throw err;
      }
    }
    note(false);   /* 確定寫進去了：之前的樣子不用再認 */
    wrote.push(...docsOf(last));
    committed++;
  }
  return { batches: committed, wrote };
}

window.BoardStoreWrite = { saveDept, saveMeeting, setMeetGrant, setFavorite, setKeep, setTermDays, saveMinutes, saveAgenda, readAgenda, watchAgenda, setAgendaLive };
dispatchEvent(new Event("board-store-write-ready"));
