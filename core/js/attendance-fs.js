/* 核心｜點名的資料讀寫（07，docs/architecture/data-model.md 第 5 節）。ES module：只有秘書處看板在 firestore 模式、attendance.js 要用時才載入。
   授權一律由 Security Rules 判斷（backend/firestore.rules 的 attendanceMembers／attendanceSessions／attendanceRecords：秘書處編輯者以上與總管理員；刪除只有總管理員），
   這裡只管讀寫。三個集合：
   - attendanceMembers/{id}：名冊 {name, dept（部門名稱）, role（職稱）, active}；停用＝active:false（不刪）
   - attendanceSessions/{id}：場次 {title, date（YYYY-MM-DD，台灣時間）, at（那天 00:00 的時間戳，排序用）}
   - attendanceRecords/{場次ID}_{成員ID}：每人每場一份 {sessionId, memberId, status: present｜leave｜absent｜none, sessionAt}；ID 決定性，快速連點只會覆寫同一份
   規則不讓秘書處刪除文件，所以「退回還沒點」是把 status 寫成 none（2026-12-06）；讀的時候 none 當成沒有這份紀錄。
   錯誤一律丟出帶 code 的 Error（permission-denied、unavailable…）。 */
import { fb, authReady } from "./fb-app.js";
import { doc, collection, query, where, orderBy, limit, getDocs, setDoc, updateDoc, writeBatch, serverTimestamp, Timestamp }
  from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const NOW = () => serverTimestamp();
const rand = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");
const ctx = async cfg => { await authReady(cfg); const { db, auth } = fb(cfg); if (!auth.currentUser) throw Object.assign(new Error("permission-denied"), { code: "permission-denied" }); return { db, me: auth.currentUser.uid }; };
const dayStart = date => Timestamp.fromMillis(Date.parse(`${date}T00:00:00+08:00`));

async function members(cfg) {
  const { db } = await ctx(cfg);
  return (await getDocs(collection(db, "attendanceMembers"))).docs.map(s => { const m = s.data(); return { id: s.id, name: m.name || "", dept: m.dept || "", role: m.role || "", active: m.active !== false }; });
}
/* 匯入名冊（rows＝[{name,dept,role}]，去重在畫面端做）：一次最多 400 筆一批 */
async function addMembers(cfg, rows) {
  const { db, me } = await ctx(cfg);
  for (let i = 0; i < rows.length; i += 400) {
    const b = writeBatch(db);
    rows.slice(i, i + 400).forEach(r => b.set(doc(db, "attendanceMembers", "m" + rand(8)), { name: r.name, dept: r.dept, role: r.role, active: true, updatedAt: NOW(), updatedBy: me }));
    await b.commit();
  }
}
/* 編輯一個人：{name, dept, role, active}（不刪文件，過去的點名紀錄用成員 ID 連著，不受影響） */
async function updateMember(cfg, id, f) {
  const { db, me } = await ctx(cfg);
  await updateDoc(doc(db, "attendanceMembers", id), { name: f.name, dept: f.dept, role: f.role, active: f.active, updatedAt: NOW(), updatedBy: me });
}
/* 停用／恢復（不刪文件：規則只讓總管理員刪）：changes＝[{id, active}] */
async function setActive(cfg, changes) {
  const { db, me } = await ctx(cfg);
  for (let i = 0; i < changes.length; i += 400) {
    const b = writeBatch(db);
    changes.slice(i, i + 400).forEach(c => b.update(doc(db, "attendanceMembers", c.id), { active: c.active, updatedAt: NOW(), updatedBy: me }));
    await b.commit();
  }
}
/* 場次：最近的 40 場，新的在前 */
async function sessions(cfg) {
  const { db } = await ctx(cfg);
  return (await getDocs(query(collection(db, "attendanceSessions"), orderBy("at", "desc"), limit(40)))).docs.map(s => ({ id: s.id, title: s.data().title || "", date: s.data().date || "" }));
}
async function addSession(cfg, title, date) {
  const { db, me } = await ctx(cfg), id = "s" + rand(8);
  await setDoc(doc(db, "attendanceSessions", id), { title, date, at: dayStart(date), createdAt: NOW(), createdBy: me, updatedAt: NOW(), updatedBy: me });
  return id;
}
/* 改場次的名稱、日期（at 跟著日期；已經點的紀錄用場次 ID 連著，不受影響） */
async function updateSession(cfg, id, title, date) {
  const { db, me } = await ctx(cfg);
  await updateDoc(doc(db, "attendanceSessions", id), { title, date, at: dayStart(date), updatedAt: NOW(), updatedBy: me });
}
/* 幾個場次的點名結果 → { 場次ID: { 成員ID: 狀態 } }（none＝退回還沒點，不放進結果）。一次查最多 30 個場次（in 的上限） */
async function recordsFor(cfg, sids) {
  const { db } = await ctx(cfg), out = {};
  sids.forEach(id => { out[id] = {}; });
  for (let i = 0; i < sids.length; i += 30)
    (await getDocs(query(collection(db, "attendanceRecords"), where("sessionId", "in", sids.slice(i, i + 30))))).docs.forEach(s => { const r = s.data(); if (STATUS.includes(r.status) && out[r.sessionId]) out[r.sessionId][r.memberId] = r.status; });
  return out;
}
/* 某場次的點名結果（Q28）→ { 成員ID: 狀態 } */
const records = async (cfg, sid) => (await recordsFor(cfg, [sid]))[sid];
const STATUS = ["present", "leave", "absent"];
const recDoc = (session, mid, status, me) => ({ sessionId: session.id, memberId: mid, status, sessionAt: dayStart(session.date), updatedAt: NOW(), updatedBy: me });
const okStatus = status => { if (status !== "none" && !STATUS.includes(status)) throw Object.assign(new Error("bad-status"), { code: "bad-status" }); };
async function mark(cfg, session, mid, status) {
  okStatus(status);
  const { db, me } = await ctx(cfg);
  await setDoc(doc(db, "attendanceRecords", `${session.id}_${mid}`), recDoc(session, mid, status, me));
}
/* 一次把很多人記成同一個狀態（「其餘都出席」）：400 筆一批 */
async function markMany(cfg, session, mids, status) {
  okStatus(status);
  const { db, me } = await ctx(cfg);
  for (let i = 0; i < mids.length; i += 400) {
    const b = writeBatch(db);
    mids.slice(i, i + 400).forEach(mid => b.set(doc(db, "attendanceRecords", `${session.id}_${mid}`), recDoc(session, mid, status, me)));
    await b.commit();
  }
}

window.BoardAttendance = { members, addMembers, updateMember, setActive, sessions, addSession, updateSession, records, recordsFor, mark, markMany };
dispatchEvent(new Event("board-attendance-ready"));
