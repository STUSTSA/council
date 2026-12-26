/* 核心｜推播通知的 Firebase 部分（2026-12-21，每週五更新提醒）。ES module，第一次打開「通知提醒」或這台裝置開過通知時才載入（push.js 的 pushMod）。
   - 網頁（電腦、Android 的 Chrome、iPhone 加入主畫面後的 App）：Firebase Cloud Messaging 用我們自己的 sw.js 訂閱（sw.js 的 push 事件自己顯示通知，不另外放 firebase-messaging-sw.js）。
   - 我們的 Android App（WebView 收不到網頁推播）：代號由 App 原生取得（MainActivity 的 pushEnable），這裡只負責存。
   - 存法：pushTokens/{token 的 SHA-256}＝{uid, token, platform, at}（firestore.rules「推播通知」）；只有本人讀寫得到，每天的提醒由 GitHub Actions 讀（backend/reminder）。
   錯誤一律回傳代碼，不回 Firebase 原始訊息。 */
import { fb, authReady } from "./fb-app.js";
import { doc, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

let cfg = null;
const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const msgMod = () => import("https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js");

/* 這個瀏覽器能不能收網頁推播（iPhone 要先加入主畫面、從主畫面打開才有） */
async function webSupported() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return false;
  try { return await (await msgMod()).isSupported(); } catch (_) { return false; }
}
/* 網頁：要權限（一定要在按鈕的點擊裡呼叫）→ 用 sw.js 訂閱 → 拿 FCM 代號 */
async function webToken(vapidKey) {
  const p = await Notification.requestPermission();
  if (p !== "granted") throw new Error(p === "denied" ? "denied" : "dismissed");
  const reg = await navigator.serviceWorker.ready;
  const M = await msgMod();
  return M.getToken(M.getMessaging(fb(cfg).app), { vapidKey, serviceWorkerRegistration: reg });
}
/* 取消這個瀏覽器的訂閱：Firebase 要先連得上網路才會往下取消，連不上就自己取消，不然連回來還會收到上一位部門的提醒 */
async function webDrop() {
  try { const M = await msgMod(); await M.deleteToken(M.getMessaging(fb(cfg).app)); }
  catch (_) { try { const r = await navigator.serviceWorker.getRegistration(), s = r && await r.pushManager.getSubscription(); if (s) await s.unsubscribe(); } catch (_) { } }
}
/* 存／刪這台裝置那一份（回傳文件 ID，push.js 記在這台裝置） */
async function save(token, platform) {
  await authReady(cfg);
  const u = fb(cfg).auth.currentUser;
  if (!u) throw new Error("signin");
  const id = await sha(token);
  await setDoc(doc(fb(cfg).db, "pushTokens", id), { uid: u.uid, token, platform, at: serverTimestamp() });
  return id;
}
async function remove(id) {
  if (!id || !/^[a-f0-9]{64}$/.test(id)) return;
  await authReady(cfg);
  if (!fb(cfg).auth.currentUser) return;
  try { await Promise.race([deleteDoc(doc(fb(cfg).db, "pushTokens", id)), new Promise(r => setTimeout(r, 4000))]); }   /* 沒有網路時刪除不會回來：最多等 4 秒，登出、關閉通知不能卡在這裡（這台的訂閱另外由 webDrop、App 的 pushDisable 取消） */ catch (_) { /* 已經被別的帳號接手、或本來就沒有 */ }
}
function init(c) { cfg = c; return api; }
const api = { init, webSupported, webToken, webDrop, save, remove };
window.BoardPush = api;
dispatchEvent(new Event("board-push-ready"));
