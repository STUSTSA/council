/* 氣墊樂園切結書：寫進 Firestore（開發專案 stustsa-council-dev，集合 airparkWaivers）。
   規則（backend/firestore.rules）：未登入只能新增、欄位鎖死；只有總管理員讀得到；不能改、不能刪。
   網址加 ?emu=1 改連本機模擬器（測試用）。對外只掛 window.AirparkFS.submit(data) → Promise<文件 ID> */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getFirestore, connectFirestoreEmulator, doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const CONFIG = { apiKey: "AIzaSyBCgnzKIUjC_hHkLwCyiSI0KUMPQif24rA", authDomain: "stustsa-council-dev.firebaseapp.com", projectId: "stustsa-council-dev", appId: "1:252023581385:web:e248b3b1968c5796bc7b18" };
const emu = new URLSearchParams(location.search).get("emu") === "1";
const app = initializeApp(emu ? { ...CONFIG, projectId: "demo-stustsa-board" } : CONFIG, "airpark");
const db = getFirestore(app);
if (emu) connectFirestoreEmulator(db, "127.0.0.1", 8080);

const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
function newId() { const b = crypto.getRandomValues(new Uint8Array(20)); return Array.from(b, x => ABC[x % ABC.length]).join(""); }

window.AirparkFS = {
  async submit(data) {
    const id = newId();
    await setDoc(doc(db, "airparkWaivers", id), { ...data, createdAt: serverTimestamp() });
    return id;
  },
};
