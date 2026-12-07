// 氣墊樂園切結書（airparkWaivers）：未登入只能新增合格的一筆；欄位、型別、長度、伺服器時間、ID 格式都鎖死；
// 未成年一定要有法定代理人三欄、成年不能帶；只有總管理員讀得到；任何人都不能改、不能刪。
import { describe, it, before, after, beforeEach } from 'node:test';
import { env, google, anon, seed, seedRole, assertSucceeds, assertFails, NOW, TS } from './helpers.js';

const SIG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ID = 'Ab3dEf6hIj9lMn2pQr5t';
const adult = (o = {}) => ({
  v: 1, name: '王小明', studentId: '資工三甲 4B0G0001', phone: '0912345678', birth: '2004-05-06',
  emgName: '王大明', emgRel: '父親 0987654321', photoConsent: true, agree: true, minor: false, sig: SIG, createdAt: NOW(), ...o,
});
const minor = (o = {}) => adult({ birth: '2010-01-01', minor: true, guardianName: '王大明', guardianRel: '父親 0987654321', guardianSig: SIG, ...o });
const drop = (d, k) => { const c = { ...d }; delete c[k]; return c; };

let t;
before(async () => { t = await env(); });
after(async () => { await t.cleanup(); });
beforeEach(async () => {
  await t.clearFirestore();
  await seedRole(t, 'boss', { super: true });
  await seedRole(t, 'ed', { depts: { rights: 'admin' } });
});
const put = (db, d, id = ID) => db.collection('airparkWaivers').doc(id).set(d);

describe('AP 氣墊樂園切結書', () => {
  it('AP-01 未登入可以新增合格的一筆（成年、未成年）', async () => {
    await assertSucceeds(put(anon(t), adult()));
    await assertSucceeds(put(anon(t), minor(), 'Zz3dEf6hIj9lMn2pQr5t'));
  });
  it('AP-02 已登入的一般帳號也可以新增', async () => { await assertSucceeds(put(google(t, 'ed'), adult())); });
  it('AP-03 缺任一必填欄位被拒', async () => {
    for (const k of Object.keys(adult())) await assertFails(put(anon(t), drop(adult(), k)));
  });
  it('AP-04 多出欄位被拒', async () => { await assertFails(put(anon(t), adult({ admin: true }))); });
  it('AP-05 型別錯被拒', async () => {
    await assertFails(put(anon(t), adult({ v: '1' })));
    await assertFails(put(anon(t), adult({ photoConsent: 'yes' })));
    await assertFails(put(anon(t), adult({ minor: 0 })));
    await assertFails(put(anon(t), adult({ name: 123 })));
  });
  it('AP-06 太長或空字串被拒', async () => {
    await assertFails(put(anon(t), adult({ name: 'x'.repeat(41) })));
    await assertFails(put(anon(t), adult({ name: '' })));
    await assertFails(put(anon(t), adult({ emgRel: 'x'.repeat(61) })));
    await assertFails(put(anon(t), adult({ sig: 'data:image/png;base64,' + 'A'.repeat(200000) })));
  });
  it('AP-07 沒勾同意被拒', async () => { await assertFails(put(anon(t), adult({ agree: false }))); });
  it('AP-08 手機格式錯被拒', async () => {
    for (const p of ['912345678', '09123456789', '0812345678', '09-12345678']) await assertFails(put(anon(t), adult({ phone: p })));
  });
  it('AP-09 生日格式錯被拒', async () => {
    for (const b of ['2004/05/06', '2004-13-01', '04-05-06', '2004-5-6']) await assertFails(put(anon(t), adult({ birth: b })));
  });
  it('AP-10 簽名不是 PNG data URL 被拒（含夾帶標記）', async () => {
    await assertFails(put(anon(t), adult({ sig: 'data:image/svg+xml;base64,PHN2Zz4=' })));
    await assertFails(put(anon(t), adult({ sig: 'data:image/png;base64,"><img src=x onerror=alert(1)>' })));
    await assertFails(put(anon(t), adult({ sig: 'https://example.test/x.png' })));
  });
  it('AP-11 createdAt 不是伺服器時間被拒', async () => {
    await assertFails(put(anon(t), adult({ createdAt: TS.fromDate(new Date('2026-12-08T00:00:00Z')) })));
  });
  it('AP-12 文件 ID 格式錯被拒', async () => {
    for (const id of ['short', 'Ab3dEf6hIj9lMn2pQr5tX', 'Ab3dEf6hIj9lMn2pQr_t']) await assertFails(put(anon(t), adult(), id));
  });
  it('AP-13 未成年缺法定代理人任一欄被拒', async () => {
    for (const k of ['guardianName', 'guardianRel', 'guardianSig']) await assertFails(put(anon(t), drop(minor(), k)));
    await assertFails(put(anon(t), minor({ guardianSig: 'nope' })));
  });
  it('AP-14 成年卻帶法定代理人欄位被拒', async () => {
    await assertFails(put(anon(t), adult({ guardianName: '王大明' })));
  });
  it('AP-15 未登入讀不到（get、list）', async () => {
    await assertSucceeds(put(anon(t), adult()));
    await assertFails(anon(t).collection('airparkWaivers').doc(ID).get());
    await assertFails(anon(t).collection('airparkWaivers').get());
  });
  it('AP-16 一般登入者與部門管理員讀不到', async () => {
    await assertSucceeds(put(anon(t), adult()));
    await assertFails(google(t, 'ed').collection('airparkWaivers').doc(ID).get());
    await assertFails(google(t, 'ed').collection('airparkWaivers').get());
  });
  it('AP-17 總管理員讀得到（get、list）', async () => {
    await assertSucceeds(put(anon(t), adult()));
    await assertSucceeds(google(t, 'boss').collection('airparkWaivers').doc(ID).get());
    await assertSucceeds(google(t, 'boss').collection('airparkWaivers').get());
  });
  it('AP-18 送出後不能覆寫（同一個 ID 再寫一次）', async () => {
    await assertSucceeds(put(anon(t), adult()));
    await assertFails(put(anon(t), adult({ name: '冒名' })));
  });
  it('AP-19 任何人都不能改、不能刪（含總管理員）', async () => {
    await seed(t, db => db.doc(`airparkWaivers/${ID}`).set({ ...adult(), createdAt: TS.now() }));
    for (const db of [anon(t), google(t, 'ed'), google(t, 'boss')]) {
      await assertFails(db.doc(`airparkWaivers/${ID}`).update({ name: '改' }));
      await assertFails(db.doc(`airparkWaivers/${ID}`).delete());
    }
  });
  it('AP-20 不能藉這個集合寫到別的集合', async () => {
    await assertFails(anon(t).collection('airparkWaivers').doc(ID).collection('x').doc('y').set({ a: 1 }));
  });
});
