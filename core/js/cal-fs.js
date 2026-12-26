/* 核心｜日曆的資料讀寫（2026-12-25，docs/architecture/calendar.md）。ES module：打開主頁的日曆（cal.js）、部門頁要看有沒有人約時才載入。
   授權一律由 Security Rules 判斷（backend/firestore.rules），這裡只照規則要求的形狀讀寫：
   - 部門時間＝events（跟即時回報卡片的時間同一個集合）：日曆直接加的不屬於卡片（cardId 是 null），卡片的時間在這裡只改名稱、起訖、地點，不動卡片。
   - 個人時間＝personalTimes/{uid}/items：只有本人讀得到。別人看到的是 freeBusy/{uid}：每週固定沒空的格子＋沒空的起訖，沒有名稱、地點。
   - 約時間＝meetInvites：一個對象一份，同一次約的 meetId 相同；部門接受時同一批新增一筆部門時間（ID＝{部門}__meet_{邀請 ID}），改成沒空、取消時同一批拿掉。
     約到自己有編輯權限的部門不用問，直接加一筆部門時間（ID＝{部門}__c{meetId 去掉 m}），取消時一起拿掉。
   查詢只用「單一欄位範圍」或「幾個相等條件」：都是 Firestore 自動建好的單一欄位索引，不必另外建複合索引。
   時間在這裡進出都是台灣時間的字串："YYYY-MM-DD"（整天）或 "YYYY-MM-DD HH:MM"。錯誤一律丟出帶 code 的 Error */
import { fb, authReady } from "./fb-app.js";
import { cached, drop, stats } from "./fs-cache.js";
import { doc, collection, query, where, orderBy, limit, startAfter, documentId, getDoc, getDocs, getCountFromServer, onSnapshot, setDoc, deleteDoc, writeBatch, runTransaction, serverTimestamp, enableNetwork, disableNetwork, Timestamp }
  from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const SM = window.StoreMap, T = Timestamp, MIN = 60e3, DAY = 864e5;
const NOW = () => serverTimestamp();
const fail = code => Object.assign(new Error(code), { code });
const rand = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");
const ms = t => (t && t.toMillis ? t.toMillis() : 0);
const at = s => T.fromMillis(SM.parseTaipei(s).ms);                              /* 台灣時間的字串 → Timestamp */
const str = (t, all) => SM.fmtTaipei(ms(t), all);
const nextDay = s => SM.fmtTaipei(SM.parseTaipei(s).ms + DAY, true);
const ctx = async cfg => { await authReady(cfg); const { db, auth } = fb(cfg); if (!auth.currentUser) throw fail("permission-denied"); return { db, me: auth.currentUser.uid }; };
/* 寫入用：裝置沒連網就馬上說。Firestore 的寫入沒連上時會一直等，畫面會停在「儲存中…」 */
const online = cfg => navigator.onLine ? ctx(cfg) : Promise.reject(fail("unavailable"));
/* 讀一批、讀一份。沒連上網路（或等太久）時 SDK 不會報錯，會把這台裝置上剩的當成讀到了：可能是舊的、少了幾筆、整個是空的。
   有給 c＝記下 c.old（由 read 處理）；讀一批時沒給 c＝直接說沒有連上網路 */
const rows = async (q, c) => { const s = await getDocs(q); stats.docs += Math.max(1, s.docs.length); if (s.metadata.fromCache) { if (!c) throw fail("unavailable"); c.old = true; } return s.docs; };
const one = async (r, c) => { const s = await getDoc(r); stats.docs += 1; if (c && s.metadata.fromCache) c.old = true; return s.exists() ? s.data() : null; };
/* 讀到的存在這台裝置一陣子（fs-cache.js）。沒連上網路時拿到的不存、也不算讀到：丟 unavailable，內容放在錯誤的 old，畫面先給人看、同時寫「沒有連上網路」（cal.js 的 take） */
const read = (key, ttl, fn, force) => cached(key, ttl, async () => { const c = {}, v = await fn(c); if (c.old) throw Object.assign(fail("unavailable"), { old: v }); return v; }, T, force);
/* 斷線後 SDK 隔幾秒到一分鐘才自己再連一次，這段時間怎麼讀都是舊的。wake＝馬上重連（按「再試一次」）；
   back＝連上了叫 cb 一次（盯著自己的 freeBusy，拿到伺服器給的內容＝連上了），回傳停止用的函式 */
const wake = async cfg => { const { db } = await ctx(cfg); await disableNetwork(db); await enableNetwork(db); };
const back = (cfg, cb) => { const { db, auth } = fb(cfg), off = onSnapshot(doc(db, "freeBusy", auth.currentUser.uid), { includeMetadataChanges: true }, s => { if (!s.metadata.fromCache) { off(); cb(); } }, () => {}); return off; };
const gone = e => { if (e && e.code === "permission-denied") return null; throw e; };   /* 沒有權限＝當作沒有；沒連上網路就丟出去（讀名稱時不把「沒有」存起來，下次再讀） */
const chunk = (a, n) => a.length ? [a.slice(0, n), ...chunk(a.slice(n), n)] : [];
const nextYm = ym => { const [y, m] = ym.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; };

/* ---------- 部門時間（events）：一個月一包，全部部門一起讀 ---------- */
const evRow = s => {
  const d = s.data(), all = !!d.allDay;
  if (!SM.SAFE_ID.test(s.id) || typeof d.deptId !== "string" || !ms(d.start)) return null;
  return { id: s.id, dept: d.deptId, cardId: typeof d.cardId === "string" && SM.SAFE_ID.test(d.cardId) ? d.cardId : "", title: String(d.label || d.title || ""), place: String(d.place || ""),
    start: str(d.start, all), end: d.endRaw === "" || d.endRaw == null && ms(d.end) === ms(d.start) ? "" : SM.isDay(d.endRaw) ? d.endRaw : str(d.end, all), allDay: all, toIssue: !!d.toIssue, pub: d.visibility === "public", rev: d.rev | 0 };
};
async function events(cfg, ym, force) {
  const { db, me } = await ctx(cfg), b = at(nextYm(ym) + "-01");
  return read(`${me}|calev|${ym}`, b.toMillis() < Date.now() ? 6 * 60 * MIN : 10 * MIN, async c =>
    (await rows(query(collection(db, "events"), where("start", ">=", at(ym + "-01")), where("start", "<", b)), c)).map(evRow).filter(Boolean), force);
}
/* ym 以前就開始、到 ym 還沒結束的部門時間（很少，例如三個月的徵選期）。先數有幾筆：「結束在 ym 以後」減「開始在 ym 以後」，兩次計數各算 1 次讀取；
   有才從 ym 往前找，找齊就停（最多往前 200 筆） */
async function longs(cfg, ym, force) {
  const { db, me } = await ctx(cfg), a = at(ym + "-01"), ev = collection(db, "events");
  return read(`${me}|calev|${ym}<`, 6 * 60 * MIN, async c => {
    const num = async f => { stats.docs += 1; return (await getCountFromServer(query(ev, where(f, ">=", a)))).data().count; };
    const [ends, starts] = await Promise.all([num("end"), num("start")]), out = [];
    let q = query(ev, where("start", "<", a), orderBy("start", "desc"), limit(50));
    for (let i = 0, left = ends - starts; left > 0 && i < 4; i++) {
      const d = await rows(q, c), hit = d.filter(s => ms(s.data().end) >= a.toMillis());
      out.push(...hit); left -= hit.length;
      if (d.length < 50) break;
      q = query(q, startAfter(d[49]));
    }
    return out.map(evRow).filter(Boolean);
  }, force);
}
/* 時間所屬卡片的名稱（一張卡 1 次讀取，存 6 小時）；卡片刪掉了、沒有權限＝空字串 */
async function card(cfg, id) {
  const { db, me } = await ctx(cfg);
  return cached(`${me}|calcard|${id}`, 6 * 60 * MIN, async () => { const c = await one(doc(db, "cards", id)).catch(gone); return c ? String(c.title || "") : ""; }, T);
}
/* 一筆時間 → events 的欄位（跟 store-map.js 的 desired 同一種寫法：整天的結束日含當天；沒有結束＝endRaw 空字串、end 等於 start） */
const evTime = it => {
  const a = SM.parseTaipei(it.start), b = it.end ? SM.parseTaipei(it.end) : a, raw = s => s.replace(" ", "T");
  return { label: it.title, place: it.place || "", start: T.fromMillis(a.ms), end: T.fromMillis(Math.max(a.ms, b.ms)), startRaw: raw(it.start), endRaw: it.end ? raw(it.end) : "", allDay: a.allDay };
};
const soloDoc = (dept, it, me) => ({ deptId: dept, cardId: null, blockId: null, ...evTime(it), toIssue: false, scope: "dept", visibility: "internal", rev: 1, updatedAt: NOW(), updatedBy: me });
const stale = (me, dept) => Promise.all([drop(`${me}|calev|`), drop(`${me}|dept|${dept}`)]);   /* 部門頁存在這台裝置的那一份也作廢：進部門時看得到剛改的 */
/* 新增（id 空的）或修改一筆，回傳 {id, rev}。寫進去了、回覆卻在路上掉了（手機換網路那一下），這筆交易會再跑一次，使用者也可能再按一次：
   所以同一張表單沿用同一份 tr（id＝新增時取的，sent＝送出過的內容），資料庫裡現在的就是自己送出過的那一份＝已經存好，不會多一筆、也不會說成別人改過 */
const sameTime = (a, b) => ["label", "place", "startRaw", "endRaw", "allDay"].every(k => a[k] === b[k]) && ms(a.start) === ms(b.start) && ms(a.end) === ms(b.end);
async function deptPut(cfg, dept, id, it, tr = {}) {
  const { db, me } = await online(cfg), x = evTime(it), sent = tr.sent = tr.sent || [];
  id = id || (tr.id = tr.id || `${dept}__c${rand(8)}`);
  const r = doc(db, "events", id), rev = await runTransaction(db, async tx => {
    const s = await tx.get(r), d = s.exists() ? s.data() : null, now = d ? d.rev | 0 : 0;
    const mine = !!d && d.updatedBy === me && sent.some(y => y.rev === now && sameTime(y, d));
    if (mine && sameTime(x, d)) return now;
    if (!mine && now !== it.rev) throw fail("conflict");   /* 別人剛改過或刪掉：不蓋掉 */
    sent.push({ ...x, rev: now + 1 });
    if (d) tx.update(r, { ...x, rev: now + 1, updatedAt: NOW(), updatedBy: me }); else tx.set(r, soloDoc(dept, it, me));
    return now + 1;
  });
  await stale(me, dept);
  return { id, rev };
}
/* 已經不在＝刪好了（回覆掉了再刪一次，規則會說沒有權限） */
async function deptDel(cfg, dept, id) {
  const { db, me } = await online(cfg), r = doc(db, "events", id);
  await runTransaction(db, async tx => { if ((await tx.get(r)).exists()) tx.delete(r); });
  await stale(me, dept);
}

/* ---------- 個人時間（只有本人）：fromYm 那個月起還沒結束的全部（更早就開始的也算） ---------- */
const myRow = s => {
  const d = s.data(), all = !!d.allDay;
  return SM.SAFE_ID.test(s.id) && ms(d.start) ? { id: s.id, title: String(d.title || ""), place: String(d.place || ""), start: str(d.start, all), end: all ? SM.fmtTaipei(ms(d.end) - DAY, true) : str(d.end), allDay: all } : null;
};
async function mine(cfg, fromYm, force) {
  const { db, me } = await ctx(cfg);
  return read(`${me}|calmy|${fromYm}`, MIN, async c =>   /* 只存一分鐘：手機剛加的，打開電腦就要看得到 */
    (await rows(query(collection(db, "personalTimes", me, "items"), where("end", ">=", at(fromYm + "-01"))), c)).map(myRow).filter(Boolean), force);
}
/* 規則要求結束晚於開始：整天＝到隔天 00:00；沒填結束＝一小時 */
async function myPut(cfg, id, it) {
  const { db, me } = await online(cfg), a = SM.parseTaipei(it.start);
  id = id || "p" + rand(8);
  await setDoc(doc(db, "personalTimes", me, "items", id), { title: it.title, place: it.place || "", allDay: a.allDay, updatedAt: NOW(),
    start: T.fromMillis(a.ms), end: a.allDay ? at(nextDay(it.end || it.start)) : it.end ? at(it.end) : T.fromMillis(a.ms + 60 * MIN) });
  await drop(`${me}|calmy|`);
  return id;
}
async function myDel(cfg, id) { const { db, me } = await online(cfg); await deleteDoc(doc(db, "personalTimes", me, "items", id)); await drop(`${me}|calmy|`); }

/* ---------- 有空沒空（freeBusy） ---------- */
async function free(cfg, uid, force) {
  const { db, me } = await ctx(cfg);
  return read(`${me}|calfree|${uid}`, MIN, async c => { const d = await one(doc(db, "freeBusy", uid), c); return d ? { week: d.week || [], busy: d.busy || [] } : null; }, force);
}
/* part＝{week}（課表）或 {busy}（沒空的起訖）：只換那一半，另一半留資料庫裡現在的（同一個人的手機和電腦可能剛各改一半）。回傳寫進去的整份 */
async function setFree(cfg, part) {
  const { db, me } = await online(cfg), r = doc(db, "freeBusy", me);
  const all = await runTransaction(db, async tx => { const s = await tx.get(r), d = s.exists() ? s.data() : {}, x = { week: d.week || [], busy: d.busy || [], ...part }; tx.set(r, { ...x, updatedAt: NOW() }); return x; });
  await drop(`${me}|calfree|${me}`);
  return all;
}

/* ---------- 可以約的人：每個部門的成員名單（deptMembers）＋名稱（profiles） ---------- */
async function people(cfg, force) {
  const { db, me } = await ctx(cfg);
  return read(`${me}|calppl`, 120 * MIN, async c => {
    const m = new Map();
    (await rows(collection(db, "deptMembers"), c)).forEach(s => { const d = s.data(); if (!m.has(d.uid)) m.set(d.uid, { uid: d.uid, name: "", depts: [], lead: [] }); const p = m.get(d.uid); p.depts.push(d.deptId); if (d.role === "admin") p.lead.push(d.deptId); });
    await Promise.all(chunk([...m.keys()], 30).map(async ids => (await rows(query(collection(db, "profiles"), where(documentId(), "in", ids)), c)).forEach(s => { m.get(s.id).name = String(s.data().displayName || ""); })));
    return [...m.values()].filter(p => p.name);
  }, force);
}
/* 名單上沒有的人（例如已經離開部門的發起人）的名稱 */
async function nameOf(cfg, uid) {
  const { db, me } = await ctx(cfg);
  return cached(`${me}|calname|${uid}`, 120 * MIN, async () => { const p = await one(doc(db, "profiles", uid)).catch(gone); return p ? String(p.displayName || "") : ""; }, T);
}

/* ---------- 約時間（meetInvites） ---------- */
const INV_ID = /^m[0-9a-f]{16}_\d{1,2}$/;
const inRow = (id, d) => INV_ID.test(id) ? { id, mid: d.meetId, from: d.from, fromDept: d.fromDept || "", toUid: d.toUid || "", toDept: d.toDept || "", title: String(d.title || ""), place: String(d.place || ""),
  start: str(d.start), end: str(d.end), with: Array.isArray(d.with) ? d.with.map(String) : [], st: String(d.status), rev: d.rev | 0 } : null;
const inv = async (db, c, ...w) => (await rows(query(collection(db, "meetInvites"), ...w), c)).map(s => inRow(s.id, s.data())).filter(Boolean);
const oneMeet = (db, me, mid) => inv(db, null, where("from", "==", me), where("meetId", "==", mid));   /* 我約的某一次，每個對象一份（一定要齊：少一份就會漏掉取消） */
/* 要我處理的（還沒過的）：等我或我的部門回覆的；我約的、有人說沒空的（一次約合成一筆，no＝誰沒空）。按過「知道了」的不再出現（hush，記在這台裝置；又多一個人沒空才再出現） */
const HUSH = "cal-hush", hushed = () => { try { return JSON.parse(localStorage.getItem(HUSH)) || []; } catch (_) { return []; } }, hushKey = x => `${x.mid}:${x.no.length}`;
const hush = x => { try { localStorage.setItem(HUSH, JSON.stringify([hushKey(x), ...hushed()].slice(0, 50))); } catch (_) {} };
async function inbox(cfg, depts, force) {
  const { db, me } = await ctx(cfg), is = s => where("status", "==", s);
  const tidy = all => {
    const now = str(T.now()), old = hushed(), no = new Map(), xs = all.filter(x => x.end > now);
    xs.filter(x => x.st === "declined").forEach(x => { if (!no.has(x.mid)) no.set(x.mid, { ...x, no: [] }); no.get(x.mid).no.push(x.toUid ? "u:" + x.toUid : "d:" + x.toDept); });
    return [...[...no.values()].filter(x => !old.includes(hushKey(x))), ...xs.filter(x => x.st === "pending" && (x.from !== me || x.toDept))];
  };
  return read(`${me}|calinb|${depts.join()}`, MIN, async c => (await Promise.all([inv(db, c, where("toUid", "==", me), is("pending")), ...depts.map(d => inv(db, c, where("toDept", "==", d), is("pending"))),
    inv(db, c, where("from", "==", me), is("declined"))])).flat(), force).then(tidy, e => { if (e && e.old) e.old = tidy(e.old); throw e; });
}
/* 某個月我發出的、約我的（部門的看 events）；這個月與下個月的常有人回覆，只存一分鐘 */
async function meets(cfg, ym, force) {
  const { db, me } = await ctx(cfg), m = where("ym", "==", ym);
  return read(`${me}|calmt|${ym}`, ym > nextYm(str(T.now()).slice(0, 7)) ? 10 * MIN : MIN, async c => (await Promise.all([inv(db, c, where("from", "==", me), m), inv(db, c, where("toUid", "==", me), m)])).flat(), force);
}
/* 主頁開著時盯著邀約：有人約我、約我的部門，我約的（這個月、下個月）有人回覆 → 叫 cb。第一次的內容、自己剛寫的不算。回傳停止用的函式，登出、換帳號、角色變了一定要呼叫 */
async function watch(cfg, depts, cb) {
  const { db, me } = await ctx(cfg), wait = where("status", "==", "pending"), ym = str(T.now()).slice(0, 7);
  const off = [[where("toUid", "==", me), wait], ...depts.map(d => [where("toDept", "==", d), wait]), ...[ym, nextYm(ym)].map(m => [where("from", "==", me), where("ym", "==", m)])].map(w => {
    let first = true;
    return onSnapshot(query(collection(db, "meetInvites"), ...w), s => { stats.docs += first ? Math.max(1, s.docs.length) : s.docChanges().length; if (!first && !s.metadata.hasPendingWrites) cb(); first = false; }, () => {});
  });
  return () => off.forEach(f => f());
}
async function invite(cfg, id) { const { db } = await ctx(cfg); const d = await one(doc(db, "meetInvites", id)); return d && inRow(id, d); }
const staleMeet = me => Promise.all([drop(`${me}|calmt|`), drop(`${me}|calinb|`)]);
/* 送出：m＝{title, place, start, end, fromDept, uids, depts}；自己有編輯權限的部門（own）不用問，直接加成部門時間。
   規則每筆要讀角色與對象（每批最多 20 次讀取）：一批 3 份。有一批沒成功＝整次收回；那時連收回都沒成功的記在同一張表單的 tr.mid，
   再按一次先收回那一次（不會有人收到兩份） */
async function send(cfg, m, tr = {}) {
  const { db, me } = await online(cfg), own = m.own || [];
  if (tr.mid) await cancel(cfg, tr.mid, own);
  const mid = tr.mid = "m" + rand(8), to = [...m.uids.map(u => ["toUid", u]), ...m.depts.filter(d => !own.includes(d)).map(d => ["toDept", d])];
  const all = [...m.uids.map(u => "u:" + u), ...m.depts.map(d => "d:" + d)], base = { meetId: mid, from: me, fromDept: m.fromDept || "", title: m.title, place: m.place || "", start: at(m.start), end: at(m.end),
    ym: m.start.slice(0, 7), with: all, status: "pending", rev: 1, updatedBy: me };
  const list = to.map(([k, v], i) => ({ id: `${mid}_${i}`, d: { ...base, toUid: null, toDept: null, [k]: v } }));
  /* 寫進去了、回覆在路上掉了：重送會被規則當成修改（沒有權限）。這一批的都在（ID 是這次才取的，一定是自己剛寫的）＝送出了 */
  const put = c => { const b = writeBatch(db); c.forEach(x => b.set(doc(db, "meetInvites", x.id), { ...x.d, createdAt: NOW(), updatedAt: NOW() }));
    return b.commit().catch(async e => { const had = e.code === "permission-denied" ? (await oneMeet(db, me, mid)).map(x => x.id) : []; if (!c.every(x => had.includes(x.id))) throw e; }); };
  const bad = (await Promise.allSettled([...chunk(list, 3).map(put),
    ...own.map(d => deptPut(cfg, d, "", { title: m.title, place: m.place, start: m.start, end: m.end, rev: 0 }, { id: `${d}__c${mid.slice(1)}` }))])).find(x => x.status === "rejected");
  if (bad) { await cancel(cfg, mid, own).then(() => { tr.mid = ""; }, () => {}); throw bad.reason; }
  await staleMeet(me);
  return list.map(x => inRow(x.id, x.d));
}
/* 改一份邀請的狀態；約部門的同一筆交易裡一起加上或拿掉部門時間 */
async function setStatus(cfg, id, st) {
  const { db, me } = await online(cfg), r = doc(db, "meetInvites", id);
  const dept = await runTransaction(db, async tx => {
    const s = await tx.get(r);
    if (!s.exists() || s.data().status === "cancelled" && st !== "cancelled") throw fail("cancelled");   /* 自己剛取消、回覆掉了再跑一次：已經是取消＝好了 */
    const d = s.data(), v = d.toDept ? doc(db, "events", `${d.toDept}__meet_${id}`) : null, had = v && (await tx.get(v)).exists();
    if (d.status !== st) tx.update(r, { status: st, rev: (d.rev | 0) + 1, updatedAt: NOW(), updatedBy: me });
    if (v && st === "accepted" && !had) tx.set(v, soloDoc(d.toDept, { title: d.title, place: d.place, start: str(d.start), end: str(d.end) }, me));
    if (v && st !== "accepted" && had) tx.delete(v);
    return d.toDept;
  });
  await staleMeet(me); if (dept) await stale(me, dept);
}
const answer = (cfg, id, ok) => setStatus(cfg, id, ok ? "accepted" : "declined");
/* 取消整次約時間：每個對象一筆交易（已經取消的略過）；約的時候直接加進自己部門的那幾筆也拿掉（已經刪掉的、已經不是那個部門的編輯者的略過） */
async function cancel(cfg, mid, own) {
  const { db, me } = await online(cfg), all = await oneMeet(db, me, mid);
  await Promise.all(all.filter(x => x.st !== "cancelled").map(x => setStatus(cfg, x.id, "cancelled")));
  await Promise.all((own || (all.length ? all[0].with.filter(p => p.startsWith("d:") && !all.some(x => "d:" + x.toDept === p)).map(p => p.slice(2)) : [])).map(d => deptDel(cfg, d, `${d}__c${mid.slice(1)}`).catch(gone)));
}

window.BoardCal = { events, longs, card, deptPut, deptDel, mine, myPut, myDel, free, setFree, people, nameOf, inbox, hush, meets, watch, invite, send, answer, cancel, wake, back, stats };
dispatchEvent(new Event("board-cal-ready"));
