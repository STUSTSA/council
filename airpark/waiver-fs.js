/* 氣墊樂園切結書：寫進 Firestore（開發專案 stustsa-council-dev）。集合 airparkWaivers＝切結書；airparkWaiverStatus＝未成年那份的公開狀態（只有 status、時間）。
   規則（backend/firestore.rules）：未登入只能新增、欄位鎖死；未成年送出後是 pending，拿到連結的法定代理人簽一次就變 signed，之後連結讀不到；
   全部只有總管理員讀得到，只有總管理員能刪（管理頁）。未成年送出時可以先帶法定代理人的關係／電話（guardianRel），代理人簽名時可以改。
   網址加 ?emu=1 改連本機模擬器（測試用）。
   對外掛 window.AirparkFS（掛好時發出 airparkfs 事件）：
     submit(data) → 文件 ID；open(id) → {state:"open",data}｜{state:"signed"}｜{state:"expired"}｜{state:"gone"}；
     sign(id, 代理人三欄)；watch(id, cb) → 取消監聽的函式（cb 收到 "pending"｜"signed"｜null） */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getFirestore, connectFirestoreEmulator, doc, getDoc, onSnapshot, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const CONFIG = { apiKey: "AIzaSyBCgnzKIUjC_hHkLwCyiSI0KUMPQif24rA", authDomain: "stustsa-council-dev.firebaseapp.com", projectId: "stustsa-council-dev", appId: "1:252023581385:web:e248b3b1968c5796bc7b18" };
const emu = new URLSearchParams(location.search).get("emu") === "1";
const app = initializeApp(emu ? { ...CONFIG, projectId: "demo-stustsa-board" } : CONFIG, "airpark");
const db = getFirestore(app);
if (emu) connectFirestoreEmulator(db, "127.0.0.1", 8080);

const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
function newId() { const b = crypto.getRandomValues(new Uint8Array(20)); return Array.from(b, x => ABC[x % ABC.length]).join(""); }
const W = id => doc(db, "airparkWaivers", id), S = id => doc(db, "airparkWaiverStatus", id);
const denied = e => e && e.code === "permission-denied";

window.AirparkFS = {
  /* 送出：成年直接 signed；未成年 pending，同一批建公開狀態 */
  async submit(data) {
    const id = newId(), b = writeBatch(db);
    b.set(W(id), { ...data, status: data.minor ? "pending" : "signed", createdAt: serverTimestamp() });
    if (data.minor) b.set(S(id), { status: "pending", at: serverTimestamp() });
    await b.commit();
    return id;
  },
  /* 法定代理人打開連結：先看公開狀態，還在等才讀那一份（簽過、過了 7 天、沒有這份都讀不到） */
  async open(id) {
    let st = null;
    try { const s = await getDoc(S(id)); if (s.exists()) st = s.data().status; } catch (e) { if (denied(e)) return { state: "gone" }; throw e; }
    if (st === "signed") return { state: "signed" };
    if (st !== "pending") return { state: "gone" };
    try {
      const w = await getDoc(W(id));
      if (!w.exists()) return { state: "gone" };
      const { createdAt, ...d } = w.data();
      return { state: "open", data: { ...d, at: createdAt ? createdAt.toMillis() : Date.now() } };
    } catch (e) { if (denied(e)) return { state: "expired" }; throw e; }
  },
  /* 法定代理人簽名：同一批把切結書和公開狀態都改成 signed */
  async sign(id, g) {
    const b = writeBatch(db);
    b.update(W(id), { status: "signed", guardianName: g.guardianName, guardianRel: g.guardianRel, guardianSig: g.guardianSig, guardianAt: serverTimestamp() });
    b.update(S(id), { status: "signed", at: serverTimestamp() });
    await b.commit();
  },
  /* 學生的入場憑證：即時看家長簽好了沒 */
  watch(id, cb) { return onSnapshot(S(id), s => cb(s.exists() ? s.data().status : null), () => cb(null)); },
};
dispatchEvent(new Event("airparkfs"));
