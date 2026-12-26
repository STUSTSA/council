// 文件庫（libFiles）：目錄只存標題、分類、部門、學年、日期、可見範圍、版本清單；檔案本身放雲端硬碟或其他 https 網址。
// LB-01～LB-10：誰能讀（三種可見範圍、查詢要限定得到）、誰能建、欄位與大小、版本只能往後加、搬部門、刪除。
import { describe, it, before, after, beforeEach } from 'node:test';
import { env, google, anon, seed, seedRole, seedDepts, assertSucceeds, assertFails, NOW, TS } from './helpers.js';

let t;
const U = { boss: { super: true }, pres: { depts: { president: 'editor' } }, sec: { depts: { secretariat: 'editor' } },
            ed: { depts: { rights: 'editor' } }, adm: { depts: { rights: 'admin' } }, ev: { depts: { events: 'editor' } },
            both: { depts: { rights: 'editor', events: 'editor' } }, vw: {} };
before(async () => { t = await env(); });
after(async () => { await t.cleanup(); });
beforeEach(async () => {
  await t.clearFirestore();
  await seedDepts(t);
  for (const [u, r] of Object.entries(U)) await seedRole(t, u, r);
});
const db = u => google(t, u);
const V = (u, o = {}) => ({ url: 'https://drive.google.com/file/d/abc/view', label: '第一版', note: '', at: 1797000000000, by: u, ...o });
const F = (u, o = {}) => ({ title: '第六次行政會議資料', cat: 'meeting', deptId: 'rights', year: '115', date: '2026-12-06', vis: 'all', note: '',
  versions: [V(u)], finalV: 0, rev: 1, createdBy: u, createdAt: NOW(), updatedBy: u, updatedAt: NOW(), ...o });
const mk = (u, id = 'f1', o = {}) => db(u).doc(`libFiles/${id}`).set(F(u, o));
const seedF = (id, o = {}) => seed(t, d => d.doc(`libFiles/${id}`).set({ ...F('ed', o), createdAt: TS.now(), updatedAt: TS.now() }));
const upd = (u, id, patch, rev = 2) => db(u).doc(`libFiles/${id}`).update({ rev, updatedBy: u, updatedAt: NOW(), ...patch });

describe('LB 文件庫', () => {
  it('LB-01 全會可見：任何登入者讀得到（單筆與限定 vis 的查詢）；未登入不行', async () => {
    await seedF('f1');
    for (const u of ['vw', 'ed', 'ev', 'pres', 'boss']) {
      await assertSucceeds(db(u).doc('libFiles/f1').get());
      await assertSucceeds(db(u).collection('libFiles').where('vis', '==', 'all').get());
    }
    await assertFails(anon(t).doc('libFiles/f1').get());
    await assertFails(anon(t).collection('libFiles').where('vis', '==', 'all').get());
  });
  it('LB-02 部門內：該部門編輯者、會長室、總管理員讀得到；別部門、一般登入者不行；沒限定的查詢被拒', async () => {
    await seedF('f1', { vis: 'dept' });
    for (const u of ['ed', 'adm', 'pres', 'boss']) await assertSucceeds(db(u).doc('libFiles/f1').get());
    for (const u of ['ev', 'vw', 'sec']) await assertFails(db(u).doc('libFiles/f1').get());
    await assertSucceeds(db('ed').collection('libFiles').where('deptId', '==', 'rights').where('vis', '==', 'dept').get());
    await assertFails(db('ev').collection('libFiles').where('deptId', '==', 'rights').where('vis', '==', 'dept').get());
    await assertFails(db('ed').collection('libFiles').get());
    await assertSucceeds(db('pres').collection('libFiles').get());   // 會長室讀全部
    await assertSucceeds(db('boss').collection('libFiles').get());
  });
  it('LB-03 會長室限定：只有會長室編輯者與總管理員；連建的部門自己都不行', async () => {
    await seedF('f1', { vis: 'lead' });
    for (const u of ['pres', 'boss']) await assertSucceeds(db(u).doc('libFiles/f1').get());
    for (const u of ['ed', 'adm', 'ev', 'vw', 'sec']) await assertFails(db(u).doc('libFiles/f1').get());
    await assertSucceeds(db('pres').collection('libFiles').where('vis', 'in', ['dept', 'lead']).get());
  });
  it('LB-04 建：部門編輯者建自己部門的；全會（org）只有會長室、秘書處；別部門、一般登入者、未登入不行', async () => {
    await assertSucceeds(mk('ed', 'a1'));
    await assertSucceeds(mk('adm', 'a2'));
    await assertSucceeds(mk('boss', 'a3', { deptId: 'events' }));
    await assertSucceeds(mk('sec', 'a4', { deptId: 'org' }));
    await assertSucceeds(mk('pres', 'a5', { deptId: 'org', vis: 'lead' }));
    await assertFails(mk('ev', 'b1'));
    await assertFails(mk('ed', 'b2', { deptId: 'org' }));
    await assertFails(mk('vw', 'b3'));
    await assertFails(anon(t).doc('libFiles/b4').set(F('x')));
    await assertFails(mk('ed', 'b5', { vis: 'lead' }));                       // 不是會長室不能設會長室限定
  });
  it('LB-05 建的內容：欄位、分類、部門、學年、日期、可見範圍、網址、長度、版本數、時間戳記、ID', async () => {
    const bad = [{ extra: 1 }, { title: '' }, { title: 'x'.repeat(121) }, { cat: 'nope' }, { deptId: 'nope' }, { year: '一一五' },
      { date: '12/06' }, { vis: 'public' }, { note: 'x'.repeat(1001) }, { versions: [] }, { versions: [V('ed'), V('ed')] },
      { versions: [V('ed', { url: 'http://x.test' })] }, { versions: [V('ed', { url: 'javascript:alert(1)' })] },
      { versions: [V('ed', { url: 'https://x.test/a b' })] }, { versions: [V('ed', { label: 'x'.repeat(41) })] },
      { versions: [V('ed', { by: 'adm' })] }, { versions: [V('ed', { at: '昨天' })] }, { versions: [{ ...V('ed'), x: 1 }] },
      { finalV: 2 }, { finalV: -1 }, { rev: 2 }, { createdBy: 'adm' }, { createdAt: TS.fromMillis(1000) }];
    for (const [i, o] of bad.entries()) await assertFails(mk('ed', 'b' + i, o));
    await assertFails(mk('ed', 'bad"id'));
    await assertSucceeds(mk('ed', 'ok1', { finalV: 1, note: 'x'.repeat(1000), title: 'x'.repeat(120) }));
  });
  it('LB-06 加版本：只能往後加一筆、前面的不能改；可以改定稿是第幾版', async () => {
    await seedF('f1');
    const cur = (await db('ed').doc('libFiles/f1').get()).data().versions;
    await assertFails(upd('ed', 'f1', { versions: [...cur, V('ed'), V('ed', { label: '第三版' })] }));     // 一次加兩筆
    await assertFails(upd('ed', 'f1', { versions: [V('ed', { label: '偷改' }), V('ed')] }));               // 改前面的
    await assertFails(upd('ed', 'f1', { versions: [V('ed')].slice(0, 0) }));                               // 清空
    await assertFails(upd('ed', 'f1', { versions: [...cur, V('ed', { url: 'ftp://x' })] }));
    await assertFails(upd('ed', 'f1', { versions: [...cur, V('ed', { by: 'adm' })] }));
    await assertSucceeds(upd('ed', 'f1', { versions: [...cur, V('ed', { label: '第二版' })], finalV: 2 }));
    await assertFails(upd('ed', 'f1', { finalV: 3 }, 3));
    await assertSucceeds(upd('ed', 'f1', { finalV: 0 }, 3));
  });
  it('LB-07 改內容：要遞增 rev、蓋時間戳記；不能改建立者；別部門、一般登入者不行', async () => {
    await seedF('f1');
    await assertFails(upd('ed', 'f1', { title: '新標題' }, 1));                // rev 沒加
    await assertFails(upd('ed', 'f1', { title: '新標題' }, 3));                // rev 跳號
    await assertFails(upd('ed', 'f1', { createdBy: 'ed2' }));
    await assertFails(upd('ev', 'f1', { title: '別部門' }));
    await assertFails(upd('vw', 'f1', { title: '一般登入者' }));
    await assertFails(db('ed').doc('libFiles/f1').update({ rev: 2, title: '沒蓋時間', updatedBy: 'ed' }));
    await assertSucceeds(upd('ed', 'f1', { title: '新標題', cat: 'plan', vis: 'dept', date: '2026-12-07', note: '補充' }));
  });
  it('LB-08 搬部門：兩邊都能寫才可以', async () => {
    await seedF('f1');
    await assertFails(upd('ed', 'f1', { deptId: 'events' }));
    await assertSucceeds(upd('both', 'f1', { deptId: 'events' }));
    await assertFails(upd('ed', 'f1', { deptId: 'rights' }, 3));               // 已經不是他的部門
  });
  it('LB-09 會長室限定的設定：只有會長室能把文件改成會長室限定', async () => {
    await seedF('f1');
    await assertFails(upd('ed', 'f1', { vis: 'lead' }));
    await assertSucceeds(upd('boss', 'f1', { vis: 'lead' }));
  });
  it('LB-10 刪除：部門管理員、全會的會長室或秘書處管理員、總管理員；編輯者不行', async () => {
    await seedF('f1'); await seedF('f2', { deptId: 'org' }); await seedRole(t, 'secadm', { depts: { secretariat: 'admin' } });
    await assertFails(db('ed').doc('libFiles/f1').delete());
    await assertFails(db('ev').doc('libFiles/f1').delete());
    await assertSucceeds(db('adm').doc('libFiles/f1').delete());
    await assertFails(db('sec').doc('libFiles/f2').delete());
    await assertSucceeds(db('secadm').doc('libFiles/f2').delete());
  });
});
