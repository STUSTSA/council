// 每週五更新提醒（2026-12-21，DievE：「每週五提醒部門更新內容，沒有更新或沒有內容就每天持續通知」）
// 由 .github/workflows/weekly-reminder.yml 每天台灣時間 18:00 跑一次（GitHub Actions 的排程，只在 main 上跑）。
//   - 週五：每個部門都提醒一次（這週已經有更新的部門用比較輕的句子）。
//   - 週六到下週四：這一輪（那個週五所在那週的週一 00:00 起）還沒有任何卡片新增或修改的部門，每天再提醒一次，直到有更新為止。
//   - 「有更新」＝那段時間內這個部門的即時回報卡片有新的版本（cards/*/versions 的 at；新增、改內容、結案都會寫一版）。
//     只看卡片：進度（議題）與每週報告不算（每週報告是儲存卡片時自動產生的）。
//   - 收的人＝roles 裡在這個部門有角色（部長、編輯者）的人，在「通知提醒」開啟過的裝置（pushTokens）。
// 讀資料用服務帳戶（只要讀取權限＋推播權限），金鑰放在 GitHub Environment「reminder」的 secret（FIREBASE_REMINDER_KEY，只有 main 拿得到），不進 repo、不印出。
// 記錄裡只寫部門代號與數量，不寫任何人的帳號、信箱或推播代號（Actions 的紀錄是公開的）。
// 用法：node reminder/remind.js [--dry-run]（模擬器：設 FIRESTORE_EMULATOR_HOST，專案 ID 用 demo- 開頭）
import { pathToFileURL } from 'node:url';

const DAY = 864e5, TP = 8 * 3600e3;   // 台灣時間 UTC+8，沒有日光節約
const SITE = 'https://stustsa.github.io/council/';

// 這一輪：最近的週五（含今天）與它那週的週一 00:00（台灣時間），回傳 UTC 毫秒
export function cycle(now) {
  const tp = new Date(now + TP), dow = tp.getUTCDay();          // 0＝週日
  const sinceFri = (dow - 5 + 7) % 7;                          // 週五＝0、週六＝1 … 週四＝6
  const day0 = Date.UTC(tp.getUTCFullYear(), tp.getUTCMonth(), tp.getUTCDate()) - TP;   // 今天 00:00（台灣）的 UTC 毫秒
  const friday = day0 - sinceFri * DAY, since = friday - 4 * DAY;
  return { friday: sinceFri === 0, since, sinceFri };
}
const md = ms => { const d = new Date(ms + TP); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };

export function message(dept, name, updated, cyc) {
  const url = `${SITE}index.html?d=${encodeURIComponent(dept)}`, tag = `remind-${dept}`;
  if (cyc.friday && updated) return { title: `${name}・週五更新提醒`, body: '把這週還沒記的事補上，每週報告會自動整理。', url, tag };
  if (cyc.friday) return { title: `${name}・這週還沒有更新`, body: '今天週五，記得把這週做的事記到即時回報，每週報告會自動整理。', url, tag };
  return { title: `${name}・還沒有更新`, body: `從 ${md(cyc.since)} 起還沒有新增或修改卡片，記得把這週做的事記上去。`, url, tag };
}

// 整理要送的通知：[{dept, updated, msg, tokens:[...]}]（不送出）
export async function plan(db, now, { skip = [] } = {}) {
  const cyc = cycle(now);
  const [deps, roles] = await Promise.all([db.collection('departments').get(), db.collection('roles').get()]);
  const members = new Map();   // 部門 → uid[]
  roles.forEach(s => { const ds = (s.data().depts) || {}; for (const [d, r] of Object.entries(ds)) if (r === 'admin' || r === 'editor') (members.get(d) || members.set(d, []).get(d)).push(s.id); });
  // 推播代號只查有部門角色的人（每批 30 個 uid），不讀整個集合：就算有人塞了很多份，也不會多讀
  const uids = [...new Set([...members.values()].flat())], byUid = new Map();
  for (let i = 0; i < uids.length; i += 30) {
    const q = await db.collection('pushTokens').where('uid', 'in', uids.slice(i, i + 30)).get();
    q.forEach(s => { const x = s.data(); if (typeof x.uid === 'string' && typeof x.token === 'string') (byUid.get(x.uid) || byUid.set(x.uid, new Set()).get(x.uid)).add(x.token); });
  }
  const out = [];
  for (const s of deps.docs) {
    const dp = s.data(), id = s.id;
    if (dp.active === false || skip.includes(id)) continue;
    const tokens = [...new Set((members.get(id) || []).flatMap(u => [...(byUid.get(u) || [])]))];
    // 索引 Q9（collection group versions：deptId＋at）；只讀一份
    const v = await db.collectionGroup('versions').where('deptId', '==', id).where('at', '>=', new Date(cyc.since)).limit(1).get();
    const updated = !v.empty;
    if (!cyc.friday && updated) { out.push({ dept: id, updated, msg: null, tokens: [] }); continue; }
    out.push({ dept: id, updated, msg: message(id, dp.name || id, updated, cyc), tokens });
  }
  return { cyc, out };
}

// 送出：純資料訊息（網頁由 sw.js、App 由 PushService 自己顯示），回傳 {sent, failed}
export async function send(messaging, items) {
  let sent = 0, failed = 0;
  for (const it of items) {
    if (!it.msg || !it.tokens.length) continue;
    const msgs = it.tokens.map(token => ({
      token, data: { ...it.msg, dept: it.dept },
      android: { priority: 'high', ttl: 20 * 3600e3 },
      webpush: { headers: { Urgency: 'high', TTL: String(20 * 3600) } },
    }));
    for (let i = 0; i < msgs.length; i += 500) {
      const r = await messaging.sendEach(msgs.slice(i, i + 500));
      sent += r.successCount; failed += r.failureCount;
    }
  }
  return { sent, failed };
}

async function main() {
  const dry = process.argv.includes('--dry-run');
  if (process.env.REMINDER_PAUSE === '1') { console.log('REMINDER_PAUSE＝1：暫停中，不送'); return; }
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { getMessaging } = await import('firebase-admin/messaging');
  const emu = !!process.env.FIRESTORE_EMULATOR_HOST;
  let app;
  if (emu) app = initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-stustsa-board' });
  else {
    const raw = process.env.FIREBASE_REMINDER_KEY;
    if (!raw) { console.log('::warning::還沒有設定 FIREBASE_REMINDER_KEY（GitHub Environment「reminder」），這次不送'); if (process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') process.exitCode = 1; return; }   // 還沒開通時每天的排程不算失敗（不然每天寄一封失敗通知）；手動試跑就是在確認鑰匙放對沒有，照樣算失敗
    let key; try { key = JSON.parse(raw); } catch (_) { console.error('FIREBASE_REMINDER_KEY 不是有效的 JSON'); process.exitCode = 1; return; }
    app = initializeApp({ credential: cert(key), projectId: key.project_id });
  }
  const skip = (process.env.REMINDER_SKIP || 'fruit').split(',').map(s => s.trim()).filter(Boolean);
  const { cyc, out } = await plan(getFirestore(app), Date.now(), { skip });
  console.log(`${cyc.friday ? '週五' : `週五後第 ${cyc.sinceFri} 天`}；這一輪從 ${md(cyc.since)} 起算`);
  for (const it of out) console.log(`${it.dept}\t${it.updated ? '已更新' : '未更新'}\t${it.msg ? `要提醒 ${it.tokens.length} 台裝置` : '不提醒'}`);
  if (dry || emu) { console.log(dry ? '試跑：不送出' : '模擬器：不送出'); return; }
  const r = await send(getMessaging(app), out);
  console.log(`送出 ${r.sent}、失敗 ${r.failed}（失敗多半是裝置關掉通知或移除了 App）`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch(e => { console.error('執行失敗：' + (e && e.code || e && e.message || e)); process.exitCode = 1; });
