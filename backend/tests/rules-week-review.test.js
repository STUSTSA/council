// 週報的秘書處批閱（2026-12-13）：weekReviews/{部門}_{那一輪的週一}，以及 weeks 的 skip（系統整理的週報裡部門自己拿掉的項目）。
// 規則：firestore.rules 的 weekReviews、weeks 的 shape（permissions.md 第 5.1m 節）。
// WR-01～WR-08：秘書處與總管理員能標已閱與取消；部門只能讀自己的；形狀攻擊；不能刪；skip 的格式。
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { env, google, anon, seed, seedRole, seedDepts, assertSucceeds, assertFails, NOW, TS, readDoc } from './helpers.js';

let t;
const U = { boss: { super: true }, sec: { depts: { secretariat: 'editor' } }, seca: { depts: { secretariat: 'admin' } },
            secm: { depts: { secretariat: 'member' } }, ed: { depts: { rights: 'editor' } }, adm: { depts: { rights: 'admin' } },
            pres: { depts: { president: 'admin' } }, vw: {} };
before(async () => { t = await env(); });
after(async () => { await t.cleanup(); });
beforeEach(async () => {
  await t.clearFirestore();
  await seedDepts(t);
  for (const [u, r] of Object.entries(U)) await seedRole(t, u, r);
});
const db = u => google(t, u);
const W = '2026-12-14';
const rev = (u, o = {}) => ({ deptId: 'rights', week: W, seen: true, sig: 'k3x9a', name: '小芸', at: NOW(), by: u, ...o });
const put = (u, o = {}, id = `rights_${W}`) => db(u).doc(`weekReviews/${id}`).set(rev(u, o));

describe('WR 週報的秘書處批閱', () => {
  it('WR-01 秘書處編輯者、管理員、總管理員可以標已閱，也可以取消（seen:false）', async () => {
    await assertSucceeds(put('sec'));
    assert.equal((await readDoc(t, `weekReviews/rights_${W}`)).seen, true);
    await assertSucceeds(put('seca', { seen: false, sig: '' }));
    assert.equal((await readDoc(t, `weekReviews/rights_${W}`)).seen, false);
    await assertSucceeds(put('boss', { deptId: 'finance' }, `finance_${W}`));
    await assertSucceeds(put('sec', { name: '' }));   // 名字可以空
    await assertSucceeds(db('sec').doc(`weekReviews/marketing_${W}`).set({ deptId: 'marketing', week: W, seen: true, at: NOW(), by: 'sec' }));   // sig、name 選填
  });
  it('WR-02 部門自己（編輯者、管理員）、秘書處部員、其他部門、沒有角色的登入者、沒登入：都不能寫', async () => {
    for (const u of ['ed', 'adm', 'secm', 'pres', 'vw']) {
      await assertFails(put(u));
      await assertFails(put(u, { deptId: 'finance' }, `finance_${W}`));
    }
    await assertFails(anon(t).doc(`weekReviews/rights_${W}`).set(rev('x')));
    // 已經有一份：部門自己也不能改成 false 或改名字
    await assertSucceeds(put('sec'));
    await assertFails(db('ed').doc(`weekReviews/rights_${W}`).update({ seen: false, at: NOW(), by: 'ed' }));
    await assertFails(db('adm').doc(`weekReviews/rights_${W}`).set(rev('adm', { seen: false })));
  });
  it('WR-03 讀：秘書處（任何角色）與總管理員讀全部；部門只讀自己的（還沒有的那一份也讀得到「不存在」）；別的部門、沒有角色、沒登入讀不到', async () => {
    await assertSucceeds(put('sec'));
    for (const u of ['boss', 'sec', 'seca', 'secm']) {
      await assertSucceeds(db(u).doc(`weekReviews/rights_${W}`).get());
      await assertSucceeds(db(u).collection('weekReviews').where('week', '==', W).get());
    }
    for (const u of ['ed', 'adm']) {
      await assertSucceeds(db(u).doc(`weekReviews/rights_${W}`).get());
      await assertSucceeds(db(u).doc(`weekReviews/rights_2026-12-21`).get());   // 還沒有的那一份
      await assertSucceeds(db(u).collection('weekReviews').where('deptId', '==', 'rights').get());
      await assertFails(db(u).doc(`weekReviews/finance_${W}`).get());              // 別的部門
      await assertFails(db(u).collection('weekReviews').where('week', '==', W).get());   // 不限部門的查詢
    }
    for (const u of ['vw', 'pres']) {
      await assertFails(db(u).doc(`weekReviews/rights_${W}`).get());
      await assertFails(db(u).collection('weekReviews').where('week', '==', W).get());
    }
    await assertFails(db('ed').doc('weekReviews/x').get());                       // 文件 ID 不是「部門_週」
    await assertFails(anon(t).doc(`weekReviews/rights_${W}`).get());
    await assertFails(anon(t).collection('weekReviews').where('week', '==', W).get());
  });
  it('WR-04 形狀：文件 ID 要等於「部門_週」、週要是日期、部門要在名單裡', async () => {
    await assertFails(put('sec', {}, `finance_${W}`));
    await assertFails(put('sec', {}, `rights_2026-12-21`));
    await assertFails(put('sec', { week: '2026-12' }, 'rights_2026-12'));
    await assertFails(put('sec', { deptId: 'nobody' }, `nobody_${W}`));
    await assertFails(put('sec', { week: 'x' }, 'rights_x'));
  });
  it('WR-05 形狀：時間是伺服器時間、by 是自己、seen 是布林、sig 只能是小寫英數 32 字內、名字 40 字內、不能多欄位、不能缺欄位', async () => {
    await assertFails(put('sec', { by: 'boss' }));
    await assertFails(put('sec', { at: TS.fromMillis(Date.UTC(2026, 11, 14)) }));
    await assertFails(put('sec', { seen: 'yes' }));
    await assertFails(put('sec', { sig: 'ABC' }));
    await assertFails(put('sec', { sig: 'a'.repeat(33) }));
    await assertFails(put('sec', { sig: '<b>' }));
    await assertFails(put('sec', { sig: 12 }));
    await assertFails(put('sec', { name: 'x'.repeat(41) }));
    await assertFails(put('sec', { name: 3 }));
    await assertFails(put('sec', { text: '週報內容' }));
    const { seen, ...noSeen } = rev('sec');
    await assertFails(db('sec').doc(`weekReviews/rights_${W}`).set(noSeen));
    const { by, ...noBy } = rev('sec');
    await assertFails(db('sec').doc(`weekReviews/rights_${W}`).set(noBy));
  });
  it('WR-06 修改：不能換部門或週（用 update 改內容）', async () => {
    await assertSucceeds(put('sec'));
    await assertFails(db('sec').doc(`weekReviews/rights_${W}`).update({ deptId: 'finance', at: NOW(), by: 'sec' }));
    await assertFails(db('sec').doc(`weekReviews/rights_${W}`).update({ week: '2026-12-21', at: NOW(), by: 'sec' }));
    await assertSucceeds(db('sec').doc(`weekReviews/rights_${W}`).update({ seen: false, at: NOW(), by: 'sec' }));
  });
  it('WR-07 不能刪（含總管理員）', async () => {
    await assertSucceeds(put('sec'));
    for (const u of ['sec', 'seca', 'boss', 'adm']) await assertFails(db(u).doc(`weekReviews/rights_${W}`).delete());
  });
});

describe('WR weeks 的 skip（系統整理的週報裡拿掉的項目）', () => {
  const week = (u, o = {}) => ({ deptId: 'rights', date: W, text: '週報', auto: true, createdAt: NOW(), updatedAt: NOW(), updatedBy: u, ...o });
  it('WR-08 部門編輯者可以寫字串陣列、可以清掉；不是字串、超過 300 項、含換行的項目被拒絕；別的部門不能寫', async () => {
    await assertSucceeds(db('ed').doc('weeks/rights__wauto1').set(week('ed', { skip: ['i:i1', 'e:e2'] })));
    const cur = await readDoc(t, 'weeks/rights__wauto1');
    assert.deepEqual(cur.skip, ['i:i1', 'e:e2']);
    await assertSucceeds(db('ed').doc('weeks/rights__wauto1').set({ ...cur, skip: [], updatedAt: NOW(), updatedBy: 'ed' }));
    await assertFails(db('ed').doc('weeks/rights__wauto2').set(week('ed', { skip: [1, 2] })));
    await assertFails(db('ed').doc('weeks/rights__wauto2').set(week('ed', { skip: 'e:e2' })));
    await assertFails(db('ed').doc('weeks/rights__wauto2').set(week('ed', { skip: ['e:a\ne:b'] })));
    await assertFails(db('ed').doc('weeks/rights__wauto2').set(week('ed', { skip: Array.from({ length: 301 }, (_, i) => 'e:' + i) })));
    await assertFails(db('sec').doc('weeks/rights__wauto2').set(week('sec', { skip: ['e:e2'] })));
    await assertSucceeds(db('ed').doc('weeks/rights__wauto3').set(week('ed')));   // 沒有 skip 也可以（舊的週報）
  });
});
