// 每週五更新提醒（backend/reminder/remind.js）：哪一天提醒、「有更新」的判斷、收的人、訊息內容。用 Firestore 模擬器＋假的送出端。
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { cycle, plan, send, message } from '../reminder/remind.js';
import { PROJECT } from './helpers.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('只能在模擬器執行（npm test）：這支用管理員身分清資料');

// 台灣時間 → UTC 毫秒
const tw = (s) => Date.parse(s + '+08:00');
let app, db;
before(() => { app = initializeApp({ projectId: PROJECT }, 'reminder-test'); db = getFirestore(app); });
after(async () => { await deleteApp(app); });

async function clear() {
  for (const x of (await db.collectionGroup('versions').get()).docs) await x.ref.delete();   // 母卡片沒有建（只建版本），要用 collection group 找
  for (const c of ['departments', 'roles', 'pushTokens', 'cards']) {
    const s = await db.collection(c).get();
    for (const d of s.docs) { const v = await d.ref.collection('versions').get(); for (const x of v.docs) await x.ref.delete(); await d.ref.delete(); }
  }
}
async function seedBase() {
  await db.doc('departments/rights').set({ name: '權益部', order: 0, active: true });
  await db.doc('departments/finance').set({ name: '財務部', order: 1, active: true });
  await db.doc('departments/fruit').set({ name: '水果部', order: 2, active: true });
  await db.doc('departments/old').set({ name: '停用部', order: 3, active: false });
  await db.doc('roles/a').set({ depts: { rights: 'admin' } });
  await db.doc('roles/b').set({ depts: { rights: 'editor', finance: 'editor' } });
  await db.doc('roles/c').set({ depts: { finance: 'admin', fruit: 'admin' } });
  await db.doc('roles/boss').set({ super: true, depts: {} });
  await db.doc('pushTokens/' + 'a'.repeat(64)).set({ uid: 'a', token: 'tok-a', platform: 'web' });
  await db.doc('pushTokens/' + 'b'.repeat(64)).set({ uid: 'b', token: 'tok-b', platform: 'android' });
  await db.doc('pushTokens/' + 'c'.repeat(64)).set({ uid: 'b', token: 'tok-b2', platform: 'web' });
  await db.doc('pushTokens/' + 'd'.repeat(64)).set({ uid: 'boss', token: 'tok-boss', platform: 'web' });
}
const edit = (dept, at) => db.doc(`cards/${dept}-1/versions/1`).set({ cardId: `${dept}-1`, deptId: dept, version: 1, at: Timestamp.fromMillis(at) });

describe('RM 週五提醒', () => {
  beforeEach(async () => { await clear(); await seedBase(); });

  it('RM-01 這一輪：週五當天＝週五、週一 00:00 起算；週四是週五後第 6 天', () => {
    const f = cycle(tw('2026-12-25T18:00:00'));   // 週五
    assert.equal(f.friday, true); assert.equal(f.since, tw('2026-12-21T00:00:00'));
    const th = cycle(tw('2026-12-31T18:00:00'));  // 下週四：還是同一輪
    assert.equal(th.friday, false); assert.equal(th.sinceFri, 6); assert.equal(th.since, tw('2026-12-21T00:00:00'));
    const early = cycle(tw('2026-12-26T00:30:00')); // 週六凌晨（UTC 還是週五）
    assert.equal(early.sinceFri, 1);
  });

  it('RM-02 週五：每個啟用中的部門都提醒（停用的、略過的不提醒）；收的人＝有部門角色者的所有裝置', async () => {
    const { out } = await plan(db, tw('2026-12-25T18:00:00'), { skip: ['fruit'] });
    const m = Object.fromEntries(out.map(x => [x.dept, x]));
    assert.deepEqual(Object.keys(m).sort(), ['finance', 'rights']);
    assert.deepEqual(m.rights.tokens.sort(), ['tok-a', 'tok-b', 'tok-b2']);
    assert.deepEqual(m.finance.tokens.sort(), ['tok-b', 'tok-b2']);   // c 沒開通知；總管理員沒有部門角色不收
    assert.match(m.rights.msg.title, /權益部・這週還沒有更新/);
  });

  it('RM-03 這週一以後有改過卡片＝有更新：週五換成輕提醒，週六起不再提醒', async () => {
    await edit('rights', tw('2026-12-22T10:00:00'));
    const fri = await plan(db, tw('2026-12-25T18:00:00'), { skip: ['fruit'] });
    const r = fri.out.find(x => x.dept === 'rights');
    assert.equal(r.updated, true); assert.match(r.msg.title, /週五更新提醒/);
    const sat = await plan(db, tw('2026-12-26T18:00:00'), { skip: ['fruit'] });
    assert.equal(sat.out.find(x => x.dept === 'rights').msg, null);
    assert.ok(sat.out.find(x => x.dept === 'finance').msg, '財務部沒更新：週六繼續提醒');
  });

  it('RM-04 上週一以前的修改不算；下一個週五重新起算', async () => {
    await edit('rights', tw('2026-12-20T23:59:00'));   // 週日：屬於上一輪
    const sat = await plan(db, tw('2026-12-26T18:00:00'), { skip: ['fruit'] });
    assert.ok(sat.out.find(x => x.dept === 'rights').msg);
    await edit('finance', tw('2026-12-30T09:00:00'));  // 週三補上
    const thu = await plan(db, tw('2026-12-31T18:00:00'), { skip: ['fruit'] });
    assert.equal(thu.out.find(x => x.dept === 'finance').msg, null);
    const nextFri = await plan(db, tw('2027-01-01T18:00:00'), { skip: ['fruit'] });   // 新一輪從 12/28 起：週三那次算
    assert.equal(nextFri.out.find(x => x.dept === 'finance').updated, true);
  });

  it('RM-05 送出：純資料訊息、帶部門與網址；沒有裝置的不送', async () => {
    const calls = [];
    const fake = { sendEach: async ms => { calls.push(...ms); return { successCount: ms.length, failureCount: 0 }; } };
    const { out } = await plan(db, tw('2026-12-25T18:00:00'), { skip: [] });
    const r = await send(fake, out);
    assert.equal(r.sent, 5);   // 權益部 3 台＋財務部 2 台；水果部只有 c（沒開通知）
    const one = calls.find(m => m.token === 'tok-a');
    assert.equal(one.data.dept, 'rights'); assert.equal(one.data.url, 'https://stustsa.github.io/council/index.html?d=rights');
    assert.equal(one.notification, undefined);
    assert.ok(Object.values(one.data).every(v => typeof v === 'string'));
  });

  it('RM-07 沒有部門角色的人的推播代號不讀也不送（30 人以上分批查）', async () => {
    await db.doc('pushTokens/' + 'e'.repeat(64)).set({ uid: 'stranger', token: 'tok-x', platform: 'web' });
    for (let i = 0; i < 35; i++) await db.doc(`roles/m${i}`).set({ depts: { rights: 'editor' } });
    await db.doc('pushTokens/' + 'f'.repeat(64)).set({ uid: 'm33', token: 'tok-m33', platform: 'web' });
    const { out } = await plan(db, tw('2026-12-25T18:00:00'), { skip: ['fruit'] });
    const all = out.flatMap(x => x.tokens);
    assert.ok(!all.includes('tok-x') && !all.includes('tok-boss'));
    assert.ok(out.find(x => x.dept === 'rights').tokens.includes('tok-m33'), '第二批的人也查得到');
  });

  it('RM-06 訊息文字：週六起寫從哪天起算', () => {
    const m = message('rights', '權益部', false, cycle(tw('2026-12-27T18:00:00')));
    assert.match(m.body, /從 12\/21 起/);
  });
});
