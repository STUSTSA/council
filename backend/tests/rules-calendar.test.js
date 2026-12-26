// 日曆與約時間（2026-12-25，docs/architecture/calendar.md）：
// 個人時間只有本人讀寫；別人只看得到 freeBusy 的「哪一段沒空」（格式鎖死，寫不進名稱、地點）；
// 約時間（meetInvites）只有發起人、被約的人、被約部門的編輯者看得到，對方才能回覆、發起人才能取消；
// 部門時間（events 不屬於卡片的）本部門編輯者可以刪，發起人取消時可以連對方部門那一筆一起拿掉、其他的都不行。
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { env, google, anon, seed, seedRole, seedDepts, eventData, assertSucceeds, assertFails, NOW, TS, commit, readDoc } from './helpers.js';

const H = 3600000;
const U = {
  boss: { super: true },
  adm: { depts: { rights: 'admin' } },
  ed: { depts: { rights: 'editor' } },
  ed2: { depts: { events: 'editor' } },
  pr: { depts: { pr: 'editor' } },
  gone: { depts: {} },            // 核准過、後來被移出部門
};                                // guest＝登入但沒有角色文件
let t;
before(async () => { t = await env(); });
after(async () => { await t.cleanup(); });
beforeEach(async () => {
  await t.clearFirestore();
  await seedDepts(t);
  for (const [u, r] of Object.entries(U)) await seedRole(t, u, r);
});
const db = u => google(t, u);
const at = h => TS.fromMillis(Math.floor(Date.now() / H) * H + h * H);
const item = (o = {}) => ({ title: '看牙醫', start: at(24), end: at(25), allDay: false, place: '', updatedAt: NOW(), ...o });
const free = (o = {}) => ({ week: ['1-08', '3-21'], busy: ['202612281000-202612281100'], updatedAt: NOW(), ...o });
const MID = 'm0123456789abcdef', ID = MID + '_0';
const inv = (from, o = {}) => ({ meetId: MID, from, fromDept: '', toUid: null, toDept: null, title: '開會', place: '', start: at(48), end: at(49), ym: '2026-12',
  with: ['u:ed2'], status: 'pending', rev: 1, createdAt: NOW(), updatedAt: NOW(), updatedBy: from, ...o });
const put = (id, o) => seed(t, x => x.doc(`meetInvites/${id}`).set({ ...inv('ed', { toUid: 'ed2' }), createdAt: TS.now(), updatedAt: TS.now(), ...o }));
const ans = (who, status, rev = 2, o = {}) => ({ status, rev, updatedAt: NOW(), updatedBy: who, ...o });
const solo = (who, dept, o = {}) => eventData(who, null, { deptId: dept, label: '部門開會', ...o });

describe('K 日曆：個人時間', () => {
  const P = (x, u, id = 'a1') => x.doc(`personalTimes/${u}/items/${id}`);
  it('K-01 本人新增、修改、讀、列出、刪除自己的', async () => {
    const x = db('ed');
    await assertSucceeds(P(x, 'ed').set(item()));
    await assertSucceeds(P(x, 'ed').set(item({ title: '補習', place: 'S 棟' })));
    await assertSucceeds(P(x, 'ed').get());
    await assertSucceeds(x.collection('personalTimes/ed/items').where('start', '>=', at(0)).where('start', '<', at(200)).get());
    await assertSucceeds(P(x, 'ed').delete());
  });
  it('K-02 攻擊：同部門部長、總管理員、別部門、沒有角色、未登入都讀不到、列不出、改不了、刪不掉別人的', async () => {
    await seed(t, x => P(x, 'ed').set({ ...item(), updatedAt: TS.now() }));
    for (const x of [db('adm'), db('boss'), db('ed2'), db('guest'), anon(t)]) {
      await assertFails(P(x, 'ed').get());
      await assertFails(x.collection('personalTimes/ed/items').get());
      await assertFails(P(x, 'ed', 'a2').set(item()));
      await assertFails(P(x, 'ed').delete());
    }
    for (const x of [db('ed'), db('boss')]) await assertFails(x.collectionGroup('items').get());   // 跨人的查詢一律不行
  });
  it('K-03 沒有核准的人（沒有角色、已被移出部門）不能寫；被移出的仍可以刪自己的', async () => {
    await assertFails(P(db('guest'), 'guest').set(item()));
    await assertFails(P(db('gone'), 'gone').set(item()));
    await seed(t, x => P(x, 'gone').set({ ...item(), updatedAt: TS.now() }));
    await assertSucceeds(P(db('gone'), 'gone').delete());
  });
  it('K-04 形狀：多欄位、少欄位、空名稱、太長、結束不晚於開始、用戶端時間、怪 ID 都拒絕', async () => {
    const x = db('ed');
    for (const o of [{ note: 'x' }, { title: '' }, { title: 'x'.repeat(101) }, { title: 5 }, { place: 'x'.repeat(201) }, { place: null }, { end: at(24) }, { end: at(20) },
      { start: '2026-12-28' }, { allDay: 'no' }, { updatedAt: new Date() }]) await assertFails(P(x, 'ed').set(item(o)));
    const { place, ...less } = item();
    await assertFails(P(x, 'ed').set(less));
    await assertFails(P(x, 'ed', 'a"><img').set(item()));
  });
});

describe('K 日曆：有空沒空', () => {
  const F = (x, u) => x.doc(`freeBusy/${u}`);
  it('K-05 本人寫自己的；核准過的成員（別部門、總管理員）逐一讀得到', async () => {
    await assertSucceeds(F(db('ed'), 'ed').set(free()));
    await assertSucceeds(F(db('ed'), 'ed').set(free({ week: [], busy: [] })));
    for (const u of ['ed', 'adm', 'ed2', 'boss']) await assertSucceeds(F(db(u), 'ed').get());
    await assertSucceeds(F(db('ed2'), 'nobody').get());   // 還沒填過的人＝查得到「沒有」
  });
  it('K-06 攻擊：沒有角色、被移出部門、未登入讀不到；任何人都不能列出全部', async () => {
    await seed(t, x => F(x, 'ed').set({ ...free(), updatedAt: TS.now() }));
    for (const x of [db('guest'), db('gone'), anon(t)]) await assertFails(F(x, 'ed').get());
    for (const x of [db('ed'), db('boss'), db('guest'), anon(t)]) await assertFails(x.collection('freeBusy').get());
  });
  it('K-07 攻擊：替別人寫、刪別人的（同部門部長、總管理員也不行）；沒有核准的人寫不進去', async () => {
    await seed(t, x => F(x, 'ed').set({ ...free(), updatedAt: TS.now() }));
    for (const u of ['adm', 'boss', 'ed2']) { await assertFails(F(db(u), 'ed').set(free())); await assertFails(F(db(u), 'ed').delete()); }
    await assertFails(F(db('guest'), 'guest').set(free()));
    await assertFails(F(db('gone'), 'gone').set(free()));
  });
  it('K-08 格式鎖死：名稱、地點、其他文字、多餘的空白或分隔、超量都寫不進去', async () => {
    const x = db('ed');
    for (const o of [{ title: '看牙醫' }, { week: ['1-07'] }, { week: ['8-10'] }, { week: ['1-22'] }, { week: ['1-08 2-09'] }, { week: ['看牙醫'] }, { week: '1-08' }, { week: Array(99).fill('1-08') },
      { busy: ['202612281000'] }, { busy: ['202612281000-202612281100 看牙醫'] }, { busy: ['看牙醫'] }, { busy: [5] }, { busy: Array(301).fill('202612281000-202612281100') }, { updatedAt: new Date() }])
      await assertFails(F(x, 'ed').set(free(o)));
    await assertSucceeds(F(x, 'ed').set(free({ week: Array.from({ length: 98 }, (_, i) => `${1 + (i % 7)}-${String(8 + Math.floor(i / 7)).padStart(2, '0')}`), busy: Array(300).fill('202612281000-202612281100') })));
  });
});

describe('K 日曆：約時間', () => {
  const I = (x, id = ID) => x.doc(`meetInvites/${id}`);
  it('K-09 成員約個人、約部門；總管理員也可以約', async () => {
    await assertSucceeds(I(db('ed')).set(inv('ed', { toUid: 'ed2', fromDept: 'rights' })));
    await assertSucceeds(I(db('ed'), MID + '_1').set(inv('ed', { toDept: 'events' })));
    await assertSucceeds(I(db('boss'), 'mfedcba9876543210_0').set(inv('boss', { meetId: 'mfedcba9876543210', toUid: 'ed' })));
  });
  it('K-10 攻擊：冒名發起、冒用別的部門、一建立就是已接受、版本不是 1', async () => {
    await assertFails(I(db('ed')).set(inv('adm', { toUid: 'ed2' })));
    await assertFails(I(db('ed')).set(inv('ed', { toUid: 'ed2', updatedBy: 'adm' })));
    await assertFails(I(db('ed')).set(inv('ed', { toUid: 'ed2', fromDept: 'president' })));
    await assertFails(I(db('ed')).set(inv('ed', { toUid: 'ed2', status: 'accepted' })));
    await assertFails(I(db('ed')).set(inv('ed', { toUid: 'ed2', rev: 2 })));
  });
  it('K-11 對象：沒有、兩個都填、約自己、沒有角色的人、不存在的部門都拒絕', async () => {
    for (const o of [{}, { toUid: 'ed2', toDept: 'events' }, { toUid: 'ed' }, { toUid: 'guest' }, { toDept: 'nowhere' }, { toUid: '' }, { toUid: 5 }]) await assertFails(I(db('ed')).set(inv('ed', o)));
  });
  it('K-12 沒有核准的人（沒有角色、已移出、未登入）不能約', async () => {
    await assertFails(I(db('guest')).set(inv('guest', { toUid: 'ed2' })));
    await assertFails(I(db('gone')).set(inv('gone', { toUid: 'ed2' })));
    await assertFails(I(anon(t)).set(inv('ed', { toUid: 'ed2' })));
  });
  it('K-13 形狀：過去的時間、太久以後、太長、空名稱、過長、多欄位、ID 不合、月份與名單格式', async () => {
    for (const o of [{ start: at(-2), end: at(-1) }, { start: at(24 * 400), end: at(24 * 400 + 1) }, { end: at(48 + 24 * 15) }, { end: at(48) }, { title: '' }, { title: 'x'.repeat(101) }, { place: 'x'.repeat(201) },
      { note: 'x' }, { ym: '12 月' }, { with: 'u:ed2' }, { with: Array(31).fill('u:x') }, { with: ['a\nb'] }, { createdAt: new Date() }, { meetId: 'mfedcba9876543210' }])
      await assertFails(I(db('ed')).set(inv('ed', { toUid: 'ed2', ...o })));
    for (const id of ['x', MID, MID + '_100', MID + '_a', 'm0123_0']) await assertFails(I(db('ed'), id).set(inv('ed', { toUid: 'ed2' })));
  });
  it('K-14 讀：發起人、被約的人、被約部門的編輯者；別人（同部門、總管理員、沒有角色、未登入）讀不到、列不出', async () => {
    await put(ID, {});
    await put(MID + '_1', { toUid: null, toDept: 'events' });
    for (const u of ['ed', 'ed2']) { await assertSucceeds(I(db(u)).get()); await assertSucceeds(I(db(u), MID + '_1').get()); }
    for (const x of [db('adm'), db('boss'), db('pr'), db('guest'), anon(t)]) { await assertFails(I(x).get()); await assertFails(I(x, MID + '_1').get()); await assertFails(x.collection('meetInvites').get()); }
    const c = x => x.collection('meetInvites');
    await assertSucceeds(c(db('ed')).where('from', '==', 'ed').where('ym', '==', '2026-12').get());
    await assertSucceeds(c(db('ed2')).where('toUid', '==', 'ed2').where('status', '==', 'pending').get());
    await assertSucceeds(c(db('ed2')).where('toDept', '==', 'events').where('ym', '==', '2026-12').get());
    await assertFails(c(db('pr')).where('toDept', '==', 'events').get());
    await assertFails(c(db('pr')).where('toUid', '==', 'ed2').get());
    await assertFails(c(db('pr')).where('from', '==', 'ed').get());
  });
  it('K-15 回覆：被約的人接受、改成沒空；被約部門的編輯者可以替部門回覆', async () => {
    await put(ID, {}); await put(MID + '_1', { toUid: null, toDept: 'events' });
    await assertSucceeds(I(db('ed2')).update(ans('ed2', 'accepted')));
    await assertSucceeds(I(db('ed2')).update(ans('ed2', 'declined', 3)));
    await assertSucceeds(I(db('ed2'), MID + '_1').update(ans('ed2', 'accepted')));
  });
  it('K-16 攻擊：發起人替對方答應、不相干的人回覆、改回等待中、重複同一個答案、跳版本', async () => {
    await put(ID, {}); await put(MID + '_1', { toUid: null, toDept: 'events' });
    for (const u of ['ed', 'adm', 'pr', 'boss', 'guest']) { await assertFails(I(db(u)).update(ans(u, 'accepted'))); await assertFails(I(db(u), MID + '_1').update(ans(u, 'accepted'))); }
    await assertFails(I(anon(t)).update(ans('ed2', 'accepted')));
    await assertFails(I(db('ed2')).update(ans('ed2', 'pending')));
    await assertFails(I(db('ed2')).update(ans('ed2', 'accepted', 3)));
    await assertFails(I(db('ed2')).update(ans('ed', 'accepted')));
    await put(ID, { status: 'accepted', rev: 2 });
    await assertFails(I(db('ed2')).update(ans('ed2', 'accepted', 3)));
  });
  it('K-17 攻擊：回覆或取消時順便改時間、名稱、對象、發起人；刪除', async () => {
    await put(ID, {});
    for (const o of [{ start: at(72) }, { end: at(72) }, { title: '改掉' }, { toUid: 'pr' }, { from: 'ed2' }, { with: [] }, { place: 'x' }]) {
      await assertFails(I(db('ed2')).update(ans('ed2', 'accepted', 2, o)));
      await assertFails(I(db('ed')).update(ans('ed', 'cancelled', 2, o)));
    }
    for (const u of ['ed', 'ed2', 'boss']) await assertFails(I(db(u)).delete());
  });
  it('K-18 取消：只有發起人（接受之後也可以）；取消之後誰都不能再改', async () => {
    await put(ID, { status: 'accepted', rev: 2 });
    for (const u of ['ed2', 'adm', 'boss']) await assertFails(I(db(u)).update(ans(u, 'cancelled', 3)));
    await assertSucceeds(I(db('ed')).update(ans('ed', 'cancelled', 3)));
    await assertFails(I(db('ed2')).update(ans('ed2', 'accepted', 4)));
    await assertFails(I(db('ed')).update(ans('ed', 'cancelled', 4)));
  });
});

describe('K 日曆：部門時間', () => {
  const E = (x, id) => x.doc(`events/${id}`);
  const seedE = (id, dept, o = {}) => seed(t, x => E(x, id).set({ ...solo('seed', dept, o), updatedAt: TS.now() }));
  const MEET = `events__meet_${ID}`;
  it('K-19 本部門編輯者新增、改、刪不屬於卡片的部門時間；別部門、沒有角色、未登入不行', async () => {
    const id = 'rights__c1';
    await assertSucceeds(E(db('ed'), id).set(solo('ed', 'rights')));
    await assertSucceeds(E(db('ed'), id).update({ label: '改名', rev: 2, updatedAt: NOW(), updatedBy: 'ed' }));
    for (const x of [db('ed2'), db('pr'), db('gone'), db('guest'), anon(t)]) { await assertFails(E(x, id).delete()); await assertFails(E(x, id).update({ label: 'x', rev: 3, updatedAt: NOW() })); }
    await assertFails(E(db('ed2'), 'rights__c2').set(solo('ed2', 'rights')));
    await assertSucceeds(E(db('ed'), id).delete());
  });
  it('K-20 攻擊：卡片的時間、公開活動、匯入的不能從這條路刪', async () => {
    await seed(t, x => x.doc('cards/k1').set({ deptId: 'rights', state: 'open', timeIds: ['rights__k1t'] }));
    await seedE('rights__k1t', 'rights', { cardId: 'k1' });
    await seedE('rights__pub', 'rights', { visibility: 'public', title: '公開活動' });
    await seedE('rights__imp', 'rights', { importBatch: 'b1' });
    for (const id of ['rights__k1t', 'rights__pub', 'rights__imp']) await assertFails(E(db('ed'), id).delete());
    await assertSucceeds(E(db('boss'), 'rights__imp').delete());
  });
  it('K-21 部門接受：同一批改狀態＋新增部門時間；改成沒空時同一批刪掉', async () => {
    await put(ID, { toUid: null, toDept: 'events' });
    await assertSucceeds(commit(db('ed2'), [[`events/${MEET}`, solo('ed2', 'events', { label: '開會' })], [`meetInvites/${ID}`, { ...(await readDoc(t, `meetInvites/${ID}`)), ...ans('ed2', 'accepted') }]]));
    assert.equal((await readDoc(t, `events/${MEET}`)).label, '開會');
    await assertSucceeds(commit(db('ed2'), [[`events/${MEET}`, null, 'delete'], [`meetInvites/${ID}`, { ...(await readDoc(t, `meetInvites/${ID}`)), ...ans('ed2', 'declined', 3) }]]));
  });
  it('K-22 發起人取消：同一批把對方部門那一筆一起拿掉', async () => {
    await put(ID, { toUid: null, toDept: 'events', status: 'accepted', rev: 2 });
    await seedE(MEET, 'events');
    await assertFails(E(db('ed'), MEET).delete());   // 沒有同時取消：不行
    await assertSucceeds(commit(db('ed'), [[`events/${MEET}`, null, 'delete'], [`meetInvites/${ID}`, { ...(await readDoc(t, `meetInvites/${ID}`)), ...ans('ed', 'cancelled', 3) }]]));
    assert.equal(await readDoc(t, `events/${MEET}`), undefined);
  });
  it('K-23 攻擊：拿自己的邀請去刪別人部門其他的時間（ID 對不上、部門對不上、不是自己的邀請、屬於卡片的）', async () => {
    const cancel = async who => [`meetInvites/${ID}`, { ...(await readDoc(t, `meetInvites/${ID}`)), ...ans(who, 'cancelled', 3) }];
    await put(ID, { toUid: null, toDept: 'events', status: 'accepted', rev: 2 });
    await seedE('events__c9', 'events'); await seedE(`pr__meet_${ID}`, 'pr'); await seedE(MEET, 'events', { cardId: 'k9' });
    await seedE('events__meet_m0123456789abcdef_9', 'events');
    for (const id of ['events__c9', `pr__meet_${ID}`, MEET, 'events__meet_m0123456789abcdef_9']) await assertFails(commit(db('ed'), [[`events/${id}`, null, 'delete'], await cancel('ed')]));
    await seedE(MEET, 'events');
    await assertFails(commit(db('pr'), [[`events/${MEET}`, null, 'delete'], await cancel('pr')]));
    await seed(t, x => x.doc(`meetInvites/${ID}`).update({ status: 'cancelled' }));   // 早就取消、留下來的那一筆：發起人還是可以清掉，別人不行
    await assertFails(E(db('pr'), MEET).delete());
    await assertSucceeds(E(db('ed'), MEET).delete());
  });
  it('K-24 誰在哪個部門（deptMembers）：核准過的成員讀得到全部部門，沒有角色、被移出、未登入讀不到；寫入條件沒變', async () => {
    await seed(t, async x => { await x.doc('deptMembers/rights__ed').set({ deptId: 'rights', uid: 'ed', role: 'editor', at: TS.now() }); await x.doc('deptMembers/events__ed2').set({ deptId: 'events', uid: 'ed2', role: 'editor', at: TS.now() }); });
    for (const u of ['ed', 'pr', 'boss']) assert.equal((await assertSucceeds(db(u).collection('deptMembers').get())).size, 2);
    for (const x of [db('guest'), db('gone'), anon(t)]) { await assertFails(x.collection('deptMembers').get()); await assertFails(x.doc('deptMembers/rights__ed').get()); }
    await assertFails(db('pr').doc('deptMembers/rights__pr').set({ deptId: 'rights', uid: 'pr', role: 'editor', at: NOW() }));
    await assertFails(db('pr').doc('deptMembers/rights__ed').delete());
  });
});
