// 推播代號 pushTokens（2026-12-21）：有角色的本人登入才能寫、文件 ID 一定是 token 的 SHA-256、uid 只能是自己、欄位與格式鎖死、伺服器時間；只有本人讀得到、刪得掉；不能列出。
import { describe, it, before, after, beforeEach } from 'node:test';
import { createHash } from 'node:crypto';
import { env, google, anon, seed, seedRole, assertSucceeds, assertFails, NOW, TS } from './helpers.js';

const TOK = 'fcm-token-' + 'x'.repeat(140), TOK2 = 'fcm-token-' + 'z'.repeat(140);
const H = t => createHash('sha256').update(t).digest('hex');
const ID = H(TOK), ID2 = H(TOK2);
const good = (uid, o = {}) => ({ uid, token: TOK, platform: 'web', at: NOW(), ...o });
const P = (db, id = ID) => db.collection('pushTokens').doc(id);

let t;
before(async () => { t = await env(); });
after(async () => { await t.cleanup(); });
beforeEach(async () => {
  await t.clearFirestore();
  for (const u of ['u1', 'u2', 'u3']) await seedRole(t, u, { depts: { rights: 'editor' } });
});

describe('PT 推播代號', () => {
  it('PT-01 本人可以建立、覆寫自己的那份（web、android）', async () => {
    const db = google(t, 'u1');
    await assertSucceeds(P(db).set(good('u1')));
    await assertSucceeds(P(db).set(good('u1', { platform: 'android' })));
  });
  it('PT-02 本人讀得到、刪得掉自己的', async () => {
    const db = google(t, 'u1');
    await assertSucceeds(P(db).set(good('u1')));
    await assertSucceeds(P(db).get());
    await assertSucceeds(P(db).delete());
  });
  it('PT-03 未登入不能寫、讀、列出', async () => {
    await seed(t, db => P(db).set({ uid: 'u1', token: TOK, platform: 'web', at: TS.now() }));
    const a = anon(t);
    await assertFails(P(a, ID2).set(good('u1', { token: TOK2 })));
    await assertFails(P(a).get());
    await assertFails(a.collection('pushTokens').get());
  });
  it('PT-04 攻擊：替別人建立（uid 不是自己）', async () => {
    await assertFails(P(google(t, 'u2')).set(good('u1')));
  });
  it('PT-05 攻擊：讀別人的、刪別人的、列出全部', async () => {
    await seed(t, db => P(db).set({ uid: 'u1', token: TOK, platform: 'web', at: TS.now() }));
    const db = google(t, 'u2');
    await assertFails(P(db).get());
    await assertFails(P(db).delete());
    await assertFails(db.collection('pushTokens').get());
    await assertFails(db.collection('pushTokens').where('uid', '==', 'u2').get());
  });
  it('PT-06 攻擊：多塞欄位、少欄位、平台亂填、token 太短太長、時間不是伺服器時間', async () => {
    const db = google(t, 'u1');
    await assertFails(P(db).set(good('u1', { depts: ['rights'] })));
    const { platform, ...noPlat } = good('u1'); await assertFails(P(db).set(noPlat));
    await assertFails(P(db).set(good('u1', { platform: 'ios' })));
    await assertFails(P(db, H('short')).set(good('u1', { token: 'short' })));
    await assertFails(P(db, H('x'.repeat(4097))).set(good('u1', { token: 'x'.repeat(4097) })));
    await assertFails(P(db).set(good('u1', { token: 42 })));
    await assertFails(P(db).set(good('u1', { at: TS.fromMillis(Date.now() + 864e5) })));
  });
  it('PT-07 攻擊：文件 ID 不是這個 token 的雜湊（灌很多份、大寫、亂寫）', async () => {
    const db = google(t, 'u1');
    await assertFails(P(db, ID2).set(good('u1')));
    await assertFails(P(db, ID.toUpperCase()).set(good('u1')));
    await assertFails(P(db, 'a'.repeat(64)).set(good('u1')));
    await assertFails(P(db, 'abc').set(good('u1')));
    for (let i = 0; i < 3; i++) await assertFails(P(db, H(TOK + i)).set(good('u1')));
  });
  it('PT-10 攻擊：沒有角色文件的登入帳號不能存（沒有部門也收不到提醒，免得被拿來灌資料）', async () => {
    await assertFails(P(google(t, 'nobody')).set(good('nobody')));
    await seedRole(t, 'boss', { super: true });
    await assertSucceeds(P(google(t, 'boss')).set(good('boss')));
  });
  it('PT-08 同一台裝置換帳號：新帳號可以覆寫成自己的 uid（只能寫成自己）', async () => {
    await seed(t, db => P(db).set({ uid: 'u1', token: TOK, platform: 'web', at: TS.now() }));
    await assertSucceeds(P(google(t, 'u2')).set(good('u2')));
    await assertFails(P(google(t, 'u3')).set(good('u1')));
  });
  it('PT-09 沒驗證信箱或不是 Google 登入的不能寫', async () => {
    const db = t.authenticatedContext('u1', { email: 'u1@example.test', email_verified: false, firebase: { sign_in_provider: 'google.com' } }).firestore();
    await assertFails(P(db).set(good('u1')));
    const pw = t.authenticatedContext('u1', { email: 'u1@example.test', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
    await assertFails(P(pw).set(good('u1')));
  });
});
