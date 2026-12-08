// 氣墊樂園切結書（airparkWaivers＋airparkWaiverStatus）：未登入只能新增合格的一筆；欄位、型別、長度、伺服器時間、ID 格式都鎖死。
// 成年 status＝signed；未成年（生日晚於 2008-12-08）status＝pending，同一批要建公開狀態。拿到 ID 的人在 pending 且 7 天內讀得到那一份、
// 能用法定代理人身分簽一次（同一批把兩份改成 signed，只能加代理人四欄），簽完就讀不到；全部只有總管理員讀得到；只有總管理員能刪。
// 2026-12-08 起：系級／學號可以不送；未成年送出時可以先填法定代理人的關係／電話（guardianRel），代理人簽名時可以照用或改掉。
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { env, google, anon, seed, seedRole, assertSucceeds, assertFails, NOW, TS, FV } from './helpers.js';

const SIG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ID = 'Ab3dEf6hIj9lMn2pQr5t';
const ID2 = 'Zz3dEf6hIj9lMn2pQr5t';
const DAY = 864e5;
const adult = (o = {}) => ({
  v: 2, name: '王小明', studentId: '資工三甲 4B0G0001', phone: '0912345678', birth: '2004-05-06',
  emgName: '王大明', emgRel: '父親 0987654321', photoConsent: true, agree: true, minor: false, sig: SIG, status: 'signed', createdAt: NOW(), ...o,
});
const minor = (o = {}) => adult({ name: '陳小華', birth: '2010-01-01', minor: true, status: 'pending', ...o });
const guard = (o = {}) => ({ status: 'signed', guardianName: '陳媽媽', guardianRel: '母親 0933444555', guardianSig: SIG, guardianAt: NOW(), ...o });
const drop = (d, k) => { const c = { ...d }; delete c[k]; return c; };

const W = (db, id = ID) => db.collection('airparkWaivers').doc(id);
const S = (db, id = ID) => db.collection('airparkWaiverStatus').doc(id);
const put = (db, d, id = ID) => W(db, id).set(d);
// 未成年送出：同一批建切結書＋公開狀態（st 給 null＝不建狀態）
const send = (db, d = minor(), id = ID, st = { status: 'pending', at: NOW() }) => {
  const b = db.batch(); b.set(W(db, id), d); if (st) b.set(S(db, id), st); return b.commit();
};
// 法定代理人簽名：同一批改兩份（g 或 st 給 null＝那一份不改）
const gsign = (db, g = guard(), id = ID, st = { status: 'signed', at: NOW() }) => {
  const b = db.batch(); if (g) b.update(W(db, id), g); if (st) b.update(S(db, id), st); return b.commit();
};
// 布置一份「送出 days 天前、還在等代理人」的未成年切結書
const seedPending = (days, id = ID) => seed(t, async db => {
  const at = TS.fromDate(new Date(Date.now() - days * DAY));
  await db.doc(`airparkWaivers/${id}`).set({ ...minor(), createdAt: at });
  await db.doc(`airparkWaiverStatus/${id}`).set({ status: 'pending', at });
});

let t;
before(async () => { t = await env(); });
after(async () => { await t.cleanup(); });
beforeEach(async () => {
  await t.clearFirestore();
  await seedRole(t, 'boss', { super: true });
  await seedRole(t, 'ed', { depts: { rights: 'admin' } });
});

describe('AP 氣墊樂園切結書：送出', () => {
  it('AP-01 未登入可以新增合格的一筆（成年單筆、未成年連同公開狀態）', async () => {
    await assertSucceeds(put(anon(t), adult()));
    await assertSucceeds(send(anon(t), minor(), ID2));
  });
  it('AP-02 已登入的一般帳號也可以新增', async () => { await assertSucceeds(put(google(t, 'ed'), adult())); });
  it('AP-03 缺任一必填欄位被拒（系級／學號 2026-12-08 起不是必填，見 AP-31）', async () => {
    for (const k of Object.keys(adult()).filter(k => k !== 'studentId')) await assertFails(put(anon(t), drop(adult(), k)));
    for (const k of Object.keys(minor()).filter(k => k !== 'studentId')) await assertFails(send(anon(t), drop(minor(), k)));
  });
  it('AP-04 多出欄位被拒（含送出時就帶法定代理人欄位）', async () => {
    await assertFails(put(anon(t), adult({ admin: true })));
    await assertFails(put(anon(t), adult({ guardianName: '王大明' })));
    await assertFails(send(anon(t), minor({ guardianName: '陳媽媽', guardianRel: '母親', guardianSig: SIG })));
  });
  it('AP-05 型別或版本錯被拒', async () => {
    await assertFails(put(anon(t), adult({ v: '2' })));
    await assertFails(put(anon(t), adult({ v: 1 })));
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
  it('AP-08 手機格式錯被拒（碼數不限，但數字太少、太多、夾字母或符號、+ 不在最前面、太長、空字串、不是字串都不行）', async () => {
    for (const p of ['0912', '123456', '1234567890123456', '0912345678a', '0912+345678', '++63 917 123 4567', '0912-345-678' + '-'.repeat(13),
      '', '０９１２３４５６７８', '0912<b>345678', '0912\n345678', '0912.345.678', 912345678, null]) await assertFails(put(anon(t), adult({ phone: p })));
  });
  it('AP-34 外籍生的國際號碼可以：不限制固定碼數（數字 7～15 個，可以有 + - ( ) # 空白）', async () => {
    const ok = ['0912345678', '+63 917 123 4567', '09171234567', '+886 912-345-678', '(02) 2533-1313 #123', '+1 (555) 123-4567', '1234567', '123456789012345'];
    for (const [i, p] of ok.entries()) await assertSucceeds(put(anon(t), adult({ phone: p }), 'T' + String(i).padStart(2, '0') + 'dEf6hIj9lMn2pQr5t'));
    assert.equal((await assertSucceeds(W(google(t, 'boss'), 'T01dEf6hIj9lMn2pQr5t').get())).data().phone, '+63 917 123 4567');
    await assertSucceeds(send(anon(t), minor({ phone: '+84 912 345 678' }), ID2));   // 未成年也一樣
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
    await assertFails(send(anon(t), minor(), 'Ab3dEf6hIj9lMn2pQr_t'));
  });
  it('AP-13 成年／未成年要跟生日一致（未成年不能自己勾成年，以 2026-12-08 滿十八歲為界）', async () => {
    await assertFails(put(anon(t), adult({ birth: '2010-01-01' })));
    await assertFails(put(anon(t), adult({ birth: '2008-12-09' })));
    await assertFails(send(anon(t), minor({ birth: '2004-05-06' })));
    await assertSucceeds(put(anon(t), adult({ birth: '2008-12-08' })));
    await assertSucceeds(send(anon(t), minor({ birth: '2008-12-09' }), ID2));
  });
  it('AP-14 狀態要對：成年只能 signed、未成年只能 pending', async () => {
    await assertFails(put(anon(t), adult({ status: 'pending' })));
    await assertFails(put(anon(t), adult({ status: 'done' })));
    await assertFails(put(anon(t), minor({ status: 'signed' })));
    await assertFails(send(anon(t), minor({ status: 'signed' })));
  });
  it('AP-15 未成年一定要同一批建公開狀態；狀態不能單獨建、不能補建、成年不能有、欄位鎖死', async () => {
    await assertFails(put(anon(t), minor()));
    await assertFails(send(anon(t), minor(), ID, { status: 'signed', at: NOW() }));
    await assertFails(send(anon(t), minor(), ID, { status: 'pending', at: NOW(), name: '陳小華' }));
    await assertFails(send(anon(t), minor(), ID, { status: 'pending', at: TS.fromDate(new Date('2026-12-08T00:00:00Z')) }));
    await assertFails(send(anon(t), adult(), ID));
    await assertFails(S(anon(t)).set({ status: 'pending', at: NOW() }));
    await assertSucceeds(put(anon(t), adult(), ID2));
    await assertFails(S(anon(t), ID2).set({ status: 'pending', at: NOW() }));
  });
  it('AP-16 未登入、一般登入者與部門管理員讀不到成年那份，也不能列出', async () => {
    await assertSucceeds(put(anon(t), adult()));
    for (const db of [anon(t), google(t, 'ed')]) {
      await assertFails(W(db).get());
      await assertFails(db.collection('airparkWaivers').get());
    }
  });
  it('AP-17 總管理員讀得到（get、list，成年與未成年）', async () => {
    await assertSucceeds(put(anon(t), adult()));
    await assertSucceeds(send(anon(t), minor(), ID2));
    await assertSucceeds(W(google(t, 'boss')).get());
    await assertSucceeds(W(google(t, 'boss'), ID2).get());
    await assertSucceeds(google(t, 'boss').collection('airparkWaivers').get());
  });
  it('AP-18 送出後不能覆寫（同一個 ID 再寫一次）', async () => {
    await assertSucceeds(put(anon(t), adult()));
    await assertFails(put(anon(t), adult({ name: '冒名' })));
    await assertSucceeds(send(anon(t), minor(), ID2));
    await assertFails(send(anon(t), minor({ name: '冒名' }), ID2));
  });
  it('AP-19 成年那份任何人都不能改（含總管理員）；只有總管理員能刪，其他人不能刪切結書或狀態', async () => {
    await seed(t, db => db.doc(`airparkWaivers/${ID}`).set({ ...adult(), createdAt: TS.now() }));
    for (const db of [anon(t), google(t, 'ed'), google(t, 'boss')]) {
      await assertFails(W(db).update({ name: '改' }));
      await assertFails(W(db).update(guard()));
    }
    for (const db of [anon(t), google(t, 'ed')]) await assertFails(W(db).delete());
    await assertSucceeds(send(anon(t), minor(), ID2));
    for (const db of [anon(t), google(t, 'ed')]) { await assertFails(S(db, ID2).delete()); await assertFails(W(db, ID2).delete()); }
  });
  it('AP-30 總管理員可以刪：成年單份、未成年同一批刪切結書＋狀態（狀態不存在也能刪）', async () => {
    await seed(t, db => db.doc(`airparkWaivers/${ID}`).set({ ...adult(), createdAt: TS.now() }));
    await assertSucceeds(send(anon(t), minor(), ID2));
    const db = google(t, 'boss');
    await assertSucceeds(W(db).delete());
    const b = db.batch(); b.delete(W(db, ID2)); b.delete(S(db, ID2)); await assertSucceeds(b.commit());
    const b2 = db.batch(); b2.delete(W(db, 'Xx3dEf6hIj9lMn2pQr5t')); b2.delete(S(db, 'Xx3dEf6hIj9lMn2pQr5t')); await assertSucceeds(b2.commit());
    await assertFails(W(anon(t), ID2).get());
  });
  it('AP-29 系級／學號可以空白，但要是字串、最多 40 字', async () => {
    await assertSucceeds(put(anon(t), adult({ studentId: '' })));
    await assertSucceeds(send(anon(t), minor({ studentId: '' }), ID2));
    await assertFails(put(anon(t), adult({ studentId: 'x'.repeat(41) }), 'Yy3dEf6hIj9lMn2pQr5t'));
    await assertFails(put(anon(t), adult({ studentId: null }), 'Yy3dEf6hIj9lMn2pQr5t'));
  });
  it('AP-31 系級／學號可以不送（成年、未成年都可以；舊網頁送空字串照樣可以，見 AP-29）', async () => {
    await assertSucceeds(put(anon(t), drop(adult(), 'studentId')));
    await assertSucceeds(send(anon(t), drop(minor(), 'studentId'), ID2));
    assert.equal('studentId' in (await assertSucceeds(W(google(t, 'boss')).get())).data(), false);
  });
  it('AP-32 未成年送出時可以先填法定代理人的關係／電話；成年不能帶；空字串、太長、不是字串被拒；姓名、簽名、時間還是不能先帶', async () => {
    await assertSucceeds(send(anon(t), minor({ guardianRel: '母親 0933444555' })));
    assert.equal((await assertSucceeds(W(google(t, 'boss')).get())).data().guardianRel, '母親 0933444555');
    await assertSucceeds(send(anon(t), drop(minor({ guardianRel: 'x'.repeat(60) }), 'studentId'), ID2));
    const id = n => 'Q' + String(n).padStart(2, '0') + 'dEf6hIj9lMn2pQr5t';
    await assertFails(put(anon(t), adult({ guardianRel: '父親 0987654321' }), id(1)));
    await assertFails(send(anon(t), minor({ guardianRel: '' }), id(2)));
    await assertFails(send(anon(t), minor({ guardianRel: 'x'.repeat(61) }), id(3)));
    await assertFails(send(anon(t), minor({ guardianRel: 912345678 }), id(4)));
    await assertFails(send(anon(t), minor({ guardianRel: '母親', guardianName: '陳媽媽' }), id(5)));
    await assertFails(send(anon(t), minor({ guardianRel: '母親', guardianSig: SIG }), id(6)));
    await assertFails(send(anon(t), minor({ guardianRel: '母親', guardianAt: NOW() }), id(7)));
    await assertFails(send(anon(t), minor({ guardianRel: '母親', status: 'signed' }), id(8)));
    // 成年卻謊報未成年來夾帶 guardianRel：minor 要跟生日一致，照樣被拒
    await assertFails(send(anon(t), adult({ minor: true, status: 'pending', guardianRel: '母親' }), id(9)));
  });
  it('AP-20 不能藉這兩個集合寫到別的集合', async () => {
    await assertFails(W(anon(t)).collection('x').doc('y').set({ a: 1 }));
    await assertFails(S(anon(t)).collection('x').doc('y').set({ a: 1 }));
  });
});

describe('AP 氣墊樂園切結書：法定代理人遠端簽', () => {
  it('AP-21 拿到連結的人：等代理人簽的那份讀得到、狀態讀得到；不能列出（含查 pending）', async () => {
    await assertSucceeds(send(anon(t)));
    for (const db of [anon(t), google(t, 'ed')]) {
      const w = await assertSucceeds(W(db).get());
      assert.equal(w.data().name, '陳小華');
      const s = await assertSucceeds(S(db).get());
      assert.equal(s.data().status, 'pending');
      await assertFails(db.collection('airparkWaivers').where('status', '==', 'pending').get());
      await assertFails(db.collection('airparkWaiverStatus').get());
    }
  });
  it('AP-22 代理人簽名（同一批改兩份）成功；之後那一份讀不到、狀態變 signed、總管理員看得到完整內容', async () => {
    await assertSucceeds(send(anon(t)));
    await assertSucceeds(gsign(anon(t)));
    await assertFails(W(anon(t)).get());
    await assertFails(W(google(t, 'ed')).get());
    assert.equal((await assertSucceeds(S(anon(t)).get())).data().status, 'signed');
    const d = (await assertSucceeds(W(google(t, 'boss')).get())).data();
    assert.equal(d.status, 'signed');
    assert.equal(d.name, '陳小華');
    assert.equal(d.guardianName, '陳媽媽');
    assert.ok(d.guardianSig.startsWith('data:image/png;base64,'));
  });
  it('AP-23 代理人欄位少一欄、多一欄、簽名不是 PNG、時間不是伺服器時間、狀態不是 signed 被拒', async () => {
    await assertSucceeds(send(anon(t)));
    for (const k of ['guardianName', 'guardianRel', 'guardianSig', 'guardianAt', 'status']) await assertFails(gsign(anon(t), drop(guard(), k)));
    await assertFails(gsign(anon(t), guard({ admin: true })));
    await assertFails(gsign(anon(t), guard({ guardianSig: 'data:image/svg+xml;base64,PHN2Zz4=' })));
    await assertFails(gsign(anon(t), guard({ guardianName: '' })));
    await assertFails(gsign(anon(t), guard({ guardianRel: 'x'.repeat(61) })));
    await assertFails(gsign(anon(t), guard({ guardianAt: TS.fromDate(new Date('2026-12-08T00:00:00Z')) })));
    await assertFails(gsign(anon(t), guard({ status: 'pending' })));
    await assertFails(gsign(anon(t), guard(), ID, { status: 'signed', at: TS.fromDate(new Date('2026-12-08T00:00:00Z')) }));
    await assertFails(gsign(anon(t), guard(), ID, { status: 'signed', at: NOW(), by: 'x' }));
    await assertSucceeds(gsign(anon(t)));   // 上面都沒寫進去，還是 pending
  });
  it('AP-24 簽名時不能改學生填的任何欄位', async () => {
    await assertSucceeds(send(anon(t)));
    for (const o of [{ name: '冒名' }, { minor: false }, { photoConsent: false }, { birth: '2004-05-06' }, { createdAt: NOW() }, { v: 3 }]) {
      await assertFails(gsign(anon(t), guard(o)));
    }
  });
  it('AP-25 兩份要同一批改：只改切結書、只改狀態都不行', async () => {
    await assertSucceeds(send(anon(t)));
    await assertFails(gsign(anon(t), guard(), ID, null));
    await assertFails(gsign(anon(t), null));
    await assertFails(S(anon(t)).set({ status: 'signed', at: NOW() }));
  });
  it('AP-26 簽過不能再簽（不能覆寫代理人簽名、不能改回 pending）', async () => {
    await assertSucceeds(send(anon(t)));
    await assertSucceeds(gsign(anon(t)));
    await assertFails(gsign(anon(t), guard({ guardianName: '冒名' })));
    await assertFails(W(anon(t)).update({ guardianName: '冒名' }));
    await assertFails(S(anon(t)).update({ status: 'pending', at: NOW() }));
  });
  it('AP-27 送出超過 7 天：連結讀不到、不能簽（6 天還可以）', async () => {
    await seedPending(8);
    await assertFails(W(anon(t)).get());
    await assertFails(gsign(anon(t)));
    assert.equal((await assertSucceeds(S(anon(t)).get())).data().status, 'pending');
    await seedPending(6, ID2);
    await assertSucceeds(W(anon(t), ID2).get());
    await assertSucceeds(gsign(anon(t), guard(), ID2));
  });
  it('AP-28 成年那份不能被當成未成年加代理人簽名；不能幫別份的狀態改 signed', async () => {
    await assertSucceeds(put(anon(t), adult()));
    await assertFails(W(anon(t)).update(guard()));
    await assertSucceeds(send(anon(t), minor(), ID2));
    await assertFails(gsign(anon(t), null, ID2, { status: 'signed', at: NOW() }));
    const db = anon(t), b = db.batch(); b.update(W(db), guard()); b.update(S(db, ID2), { status: 'signed', at: NOW() });
    await assertFails(b.commit());
  });
  it('AP-33 學生先填了關係／電話：代理人簽名時可以照用（不送）或改掉；不能刪掉；不簽名只改關係／電話不行', async () => {
    const pre = minor({ guardianRel: '母親 0933444555' });
    await assertSucceeds(send(anon(t), pre));
    await assertFails(W(anon(t)).update({ guardianRel: '阿姨 0900000000' }));
    await assertFails(gsign(anon(t), drop(guard(), 'guardianName')));
    await assertFails(gsign(anon(t), { ...drop(guard(), 'guardianRel'), guardianRel: FV.delete() }));
    await assertSucceeds(gsign(anon(t), drop(guard(), 'guardianRel')));
    const kept = (await assertSucceeds(W(google(t, 'boss')).get())).data();
    assert.equal(kept.guardianRel, '母親 0933444555');
    assert.equal(kept.status, 'signed');
    await assertSucceeds(send(anon(t), pre, ID2));
    await assertSucceeds(gsign(anon(t), guard({ guardianRel: '父親 0966777888' }), ID2));
    assert.equal((await assertSucceeds(W(google(t, 'boss'), ID2).get())).data().guardianRel, '父親 0966777888');
    // 學生沒填（舊網頁）：代理人簽名時一定要補上
    const id3 = 'Pp3dEf6hIj9lMn2pQr5t';
    await assertSucceeds(send(anon(t), minor(), id3));
    await assertFails(gsign(anon(t), drop(guard(), 'guardianRel'), id3));
    await assertSucceeds(gsign(anon(t), guard(), id3));
  });
});
