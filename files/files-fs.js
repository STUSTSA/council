/* 文件庫｜資料讀寫（ES module）。設定 window.LibStore 給 files.js 用（介面見 files.js 開頭）。
   登入與角色沿用看板的 core/js/fb-account.js（同一個 Firebase 專案、同一個 Google 登入），資料在 libFiles。
   查詢要讓規則「證明得了」：一般人查 vis＝all ＋ 自己有角色的每個部門的 vis＝dept；會長室與總管理員查全部。
   每次修改都在交易裡比對 rev，別人剛改過就丟 conflict（不蓋掉）。 */
import { fb, authReady } from "../core/js/fb-app.js";
import "../core/js/fb-account.js";
import { doc, collection, query, where, getDocs, runTransaction, deleteDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const CFG = window.BOARD_CONFIG || {};
const A = window.BoardAccount.init(CFG.firebase);
const NOW = () => serverTimestamp();
const fail = code => Object.assign(new Error(code), { code });
const db = () => fb(CFG.firebase).db;
const me = () => { const u = fb(CFG.firebase).auth.currentUser; if (!u) throw fail("permission-denied"); return u.uid; };
const newId = () => "f" + Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(16).padStart(2, "0")).join("");
const ms = t => (t && t.toMillis ? t.toMillis() : 0);
const plain = s => { const x = s.data(); return { id: s.id, title: x.title, cat: x.cat, deptId: x.deptId, year: x.year, date: x.date, vis: x.vis, note: x.note || "",
  versions: Array.isArray(x.versions) ? x.versions : [], finalV: x.finalV || 0, rev: x.rev, updatedAt: ms(x.updatedAt) }; };
const pick = (o, keys) => Object.fromEntries(keys.filter(k => k in o).map(k => [k, o[k]]));

function start(cb) {
  let offRoles = () => {};
  A.onUser(u => {
    offRoles();
    if (!u) { cb({ user: null, roles: null }); return; }
    const user = { uid: u.uid, name: u.name };
    offRoles = A.onRoles(r => cb({ user, roles: r ? { super: !!r.super, depts: { ...(r.depts || {}) } } : { super: false, depts: {} } }));
  });
}
async function list(roles) {
  await authReady(CFG.firebase);
  const col = collection(db(), "libFiles"), lead = roles.super || ["admin", "editor"].includes(roles.depts.president);
  const qs = [query(col, where("vis", "==", "all"))];
  if (lead) qs.push(query(col, where("vis", "in", ["dept", "lead"])));
  else for (const [d, r] of Object.entries(roles.depts || {})) if (["admin", "editor"].includes(r)) qs.push(query(col, where("deptId", "==", d), where("vis", "==", "dept")));
  const out = new Map();
  for (const snap of await Promise.all(qs.map(q => getDocs(q)))) snap.docs.forEach(s => out.set(s.id, plain(s)));
  return [...out.values()];
}
async function names() { return { ...(await A.profiles()) }; }   /* {uid: 名稱}，十分鐘內用這台裝置上存的 */
const META = ["title", "cat", "deptId", "year", "date", "vis", "note"];
async function create(o) {
  const uid = me(), id = newId(), at = Date.now();
  await runTransaction(db(), async tx => {
    tx.set(doc(db(), "libFiles", id), { ...pick(o, META), versions: o.versions.map(v => ({ url: v.url, label: v.label || "", note: v.note || "", at, by: uid })),
      finalV: 0, rev: 1, createdBy: uid, createdAt: NOW(), updatedBy: uid, updatedAt: NOW() });
  });
  return id;
}
async function update(id, patch, rev) {
  const uid = me(), ref = doc(db(), "libFiles", id);
  await runTransaction(db(), async tx => {
    const s = await tx.get(ref);
    if (!s.exists() || s.data().rev !== rev) throw fail("conflict");
    const cur = s.data(), next = { ...pick(patch, [...META, "finalV"]) };
    if (patch.versions) {
      if (patch.versions.length !== cur.versions.length + 1) throw fail("conflict");
      const v = patch.versions[patch.versions.length - 1];
      next.versions = [...cur.versions, { url: v.url, label: v.label || "", note: v.note || "", at: Date.now(), by: uid }];
    }
    tx.update(ref, { ...next, rev: rev + 1, updatedBy: uid, updatedAt: NOW() });
  });
}
async function remove(id) { me(); await deleteDoc(doc(db(), "libFiles", id)); }
async function signIn() { return A.signIn(); }

window.LibStore = { start, signIn, list, names, create, update, remove };
dispatchEvent(new Event("lib-store-ready"));
