/* 核心｜多人同時改：把兩邊的修改併起來（2026-12-27）。純函式，不碰網路、畫面與全域的 state（tools/tests/merge1.js 用 Node 直接測）；
   什麼時候併、併完怎麼接回畫面在 store.js 的「多人同時改」段。
   三份都是畫面上的部門資料：A＝兩邊改之前的樣子、L＝這台裝置改過的、B＝伺服器上最新的（別人改過的）。一項一項、一欄一欄看：
   - 只有一邊改過＝用那一邊；兩邊改成一樣＝照用。
   - 卡片的逐行內容、時間、超連結、議題的處理紀錄：照 ID 一筆一筆併；一邊刪掉、另一邊沒動＝刪掉，另一邊改過＝留著。專員、標籤：兩邊加的、拿掉的都算。
   - 同一行文字兩邊都改了：伺服器的那一行留在原位，這台寫的另外放在它下面一行（twin＝幾行），誰的字都不會不見。
   - 打日期變成時間標記（live.js 的 dtTurn）：只是轉、沒改字的那一邊不算改過這一行；兩邊都真的改了＝留伺服器的，這台寫的變成一行文字（日期在前面）放在下面。
   - 其他欄位（名稱、時間、期間…）兩邊改成不一樣：併不起來，整項不動、列在 clash，由 store.js 問人。
   - 這台刪掉、別人剛改過：不刪，放回來（back）。這台改過、別人刪掉：列在 clash（gone）。
   - 每週報告自動產生的那一份不用併，併完由程式照合起來的資料重算（weekly.js 的 weekAutoSync）；掛在卡片上的處理紀錄也是（syncLink）。 */
(function (root) {
  "use strict";
  const SM = typeof module === "object" && module.exports ? require("./store-map.js") : root.StoreMap;
  const LISTS = ["events", "issues", "weeks", "labels"], SET = "settings/", SETS = ["title", "range", "reportBase", "docs", "follows"];
  const copy = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
  /* 比對：鍵照順序；沒填的（null、""、false、[]、沒有這個欄位）當成一樣，只有核取框的「沒勾」跟「不是核取行」要分 */
  const nil = v => v == null || v === "" || v === false || Array.isArray(v) && !v.length;
  const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === "object"
    ? Object.keys(v).sort().reduce((o, k) => { if (k === "check" ? v[k] != null : !nil(v[k])) o[k] = canon(v[k]); return o; }, {}) : v;
  const str = v => JSON.stringify(canon(v));
  const eq = (x, y) => nil(x) && nil(y) || str(x) === str(y);

  /* 一個欄位（a、l、b＝三份的值）。one：兩邊改成不一樣＝記進 bad（併不起來） */
  const one = (a, l, b, bad, k) => { if (eq(l, a) || eq(l, b)) return b; if (!eq(b, a)) bad.push(k); return l; };
  const mine = (a, l, b) => eq(l, a) ? b : l;                                   /* 兩邊都改＝用這台的（不是人打的字） */
  const later = (a, l, b) => String(l || "") > String(b || "") ? l : b;
  const done = (a, l, b) => !!l === !!a || !!l === !!b ? b : l;                 /* 完成時間：只看有沒有完成，都完成就用伺服器的時間 */
  const day = (a, l, b, bad, k) => a && l && b ? one(a, l, b, bad, k) : done(a, l, b);   /* 議題的完成日期：人可以改的欄位 */
  const many = (a, l, b) => { if (eq(l, a)) return b; if (eq(b, a)) return l;
    const x = new Set(a || []), y = new Set(l || []), z = new Set(b || []); return [...z].filter(v => y.has(v) || !x.has(v)).concat([...y].filter(v => !x.has(v) && !z.has(v))); };
  const fields = (rule, a, l, b, bad, skip = []) => { const o = {};
    for (const k of new Set([...Object.keys(b), ...Object.keys(l)])) { if (skip.includes(k)) continue; const v = (rule[k] || one)(a[k], l[k], b[k], bad, k); if (v !== undefined) o[k] = v; }
    return o; };

  /* 清單的順序：照伺服器的，這台新增的接在它原本前一筆的後面（前一筆後面剛好有別人新增的，就排在別人的後面；本來就在最後的還是放最後）；
     這台自己換過順序的就照這台的，換成別人新增的插進來 */
  function order(A, L, B, keep) {
    const ids = x => (x || []).map(y => y.id), a = ids(A), l = ids(L), b = ids(B), inA = new Set(a), inL = new Set(l);
    const moved = a.filter(i => inL.has(i)).join("\n") !== l.filter(i => inA.has(i)).join("\n");
    const [p, q] = moved ? [l, b] : [b, l], out = p.filter(i => keep.has(i)), inQ = new Set(q), got = new Set(out);
    let at = 0, tail = q.length;
    while (tail && !got.has(q[tail - 1])) tail--;
    q.forEach((i, n) => { if (!keep.has(i)) return;
      if (got.has(i)) { at = out.indexOf(i) + 1; return; }
      if (n >= tail) at = out.length;
      while (at < out.length && !inA.has(out[at]) && !inQ.has(out[at])) at++;
      out.splice(at++, 0, i); got.add(i); });
    return out.map(i => keep.get(i));
  }
  /* 有 ID 的清單一筆一筆併。join(a,l,b)＝兩邊都有的那一筆怎麼併；still(a,x)＝一邊刪掉時，另一邊算不算「沒動過」 */
  function rows(A, L, B, join, still = eq) {
    const [ma, ml, mb] = [A, L, B].map(x => new Map((x || []).map(y => [y.id, y]))), keep = new Map();
    for (const id of new Set([...mb.keys(), ...ml.keys()])) {
      const a = ma.get(id), l = ml.get(id), b = mb.get(id);
      if (l && b) keep.set(id, join(a, l, b)); else if (!a || !still(a, l || b)) keep.set(id, l || b);
    }
    return order(A, L, B, keep);
  }
  /* 一欄裡面是清單（超連結、文件…）：每一筆都有 ID 才一筆一筆併，沒有的話整欄看 */
  const list = rule => (a, l, b, bad, k) => eq(l, a) || eq(l, b) ? b : eq(b, a) ? l
    : [a, l, b].every(x => (x || []).every(y => y && y.id)) ? rows(a, l, b, (x, y, z) => fields(rule, x || {}, y, z, bad)) : one(a, l, b, bad, k);

  /* ---- 卡片 ---- */
  const rOn = e => typeof reportOn === "function" ? reportOn(e) : !!e.report;     /* 過期的報告標記＝沒有標（util.js） */
  const CARD = { staff: many, labels: many, links: list({}), touchedAt: later, roundAt: later, doneAt: done, createdAt: (a, l, b) => b || l,
    touched: (a, l, b) => [...new Set([...(l || []), ...(b || [])])].sort().slice(-8) };
  /* 時間行跟它的時間標記當成同一筆（t）：刪掉一行＝連時間一起刪；別人只改了時間，那一行也算改過 */
  const linesOf = e => { const t = new Map((e.times || []).map(x => [x.id, x])); return (e.blocks || []).map(x => ({ ...x, t: x.timeId && t.get(x.timeId) || null })); };
  const timesOf = e => { const m = new Map((e.blocks || []).filter(x => x.timeId).map(x => [x.timeId, [x.id, x.text, x.check]])); return (e.times || []).map(x => ({ ...x, ln: m.get(x.id) || null })); };
  const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
  function card(a, l, b, r) {
    const o = fields(CARD, a, l, b, r.bad, ["desc", "blocks", "times", "report", "reportAt"]), extra = new Map(), used = new Map(), gone = new Set();   /* used＝轉出來的時間用哪一份、gone＝不要的 */
    const ck = (x, y, z) => y === x ? z : z === x ? y : [y, z].includes(true) ? true : [y, z].includes(false) ? false : null;
    const turned = (x, p) => !!x.id && !x.timeId && !!p.t;
    /* 至少有一邊把這一行轉成時間標記 */
    const turn = (x, y, z) => {
      const real = p => turned(x, p) ? !String(x.text || "").endsWith(p.text || "") : !eq(p.text, x.text), was = p => turned(x, p) && x.check == null && p.check === false ? null : p.check;
      const my = real(y), his = real(z), same = !!y.t && !!z.t && eq([y.t.start, y.t.end], [z.t.start, z.t.end]);
      const w = my && his ? same && y.text.includes(z.text) ? y : z : my || !his && !z.t ? y : z, o = w === y ? z : y;
      if (o.timeId && o.timeId === w.timeId) used.set(w.timeId, w.t); else if (o.timeId) gone.add(o.timeId);
      if (my && his && w === z && !(same && z.text.includes(y.text)) && y.text) { const text = y.t ? SM.dated(y.t.start, y.t.end, y.text) : y.text; r.twin++; extra.set(z.id, { id: `${z.id.slice(0, 100)}_${hash(text)}`, text, check: was(y), timeId: null }); }
      const c = ck(x.check, was(y), was(z));
      return { id: z.id, check: w.timeId && c == null ? false : c, timeId: w.timeId, text: w.text };
    };
    const line = (x = {}, y, z) => {
      if (turned(x, y) || turned(x, z)) return turn(x, y, z);
      const v = { id: z.id, check: ck(x.check, y.check, z.check), timeId: one(x.timeId, y.timeId, z.timeId, r.bad, "time") };
      /* more＝p 是接著 q 打的（q 裡原本的字都還在） */
      const mineTx = !eq(y.text, x.text), hisTx = !eq(z.text, x.text), more = (p, q) => p.includes(q) && q.includes(x.text || "");
      v.text = mineTx && (!hisTx || !z.text || more(y.text, z.text)) ? y.text : z.text;
      if (mineTx && y.text && v.text !== y.text && !more(z.text, y.text)) { r.twin++; extra.set(z.id, { id: `${z.id.slice(0, 100)}_${hash(y.text)}`, text: y.text, check: v.check, timeId: null }); }
      return v;
    };
    const tied = new Map(), ls = rows(linesOf(a), linesOf(l), linesOf(b), line).flatMap((x, i, all) => { const e = extra.get(x.id); if (!e || all.some(y => y.id === e.id && y.text === e.text)) return [x]; while (all.some(y => y.id === e.id)) e.id += "x"; return [x, e]; }).filter(x => {
      const p = x.timeId && tied.get(x.timeId); if (!p) { if (x.timeId) tied.set(x.timeId, x); return true; }
      if (x.check) p.check = true; if (x.text === p.text) return false; x.timeId = null; return true; });   /* 兩邊都替同一個時間補了一行：留一行 */
    /* 時間照 ID 併，行只記 ID；兩邊都改了那一行的字時，時間的名稱跟著併好的那一行 */
    const line2 = t => !!t.ln && t.ln[1] === t.label;
    o.times = rows(timesOf(a), timesOf(l), timesOf(b), (x = {}, y, z) => used.has(z.id) ? { ...used.get(z.id) } : fields({ label: (p, q, t, bad, k) => !eq(q, p) && !eq(t, p) && line2(y) && line2(z) && tied.has(z.id) ? tied.get(z.id).text : one(p, q, t, bad, k) }, x, y, z, r.bad, ["ln"])).map(({ ln, ...t }) => t).filter(t => !gone.has(t.id));
    const has = new Set(o.times.map(t => t.id));
    o.blocks = ls.map(({ id, text, check, timeId }) => ({ id, text, check: check === undefined ? null : check, timeId: has.has(timeId) ? timeId : null }));
    o.desc = SM.descOf(o.blocks);
    const [ra, rl, rb] = [a, l, b].map(rOn), from = rl === ra ? b : rl === rb ? ((l.reportAt || "") > (b.reportAt || "") ? l : b) : l;
    o.report = !!from.report; if (from.report && from.reportAt) o.reportAt = from.reportAt;
    const over = (n, max, k) => n > max && n > Math.max((l[k] || []).length, (b[k] || []).length) && r.bad.push(k);   /* 併起來超過規則的上限：寫不進去，當成併不起來 */
    over(o.blocks.length, SM.BLK_MAX, "blocks"); over((o.links || []).length, SM.LNK_MAX, "links");
    return o;
  }
  const cardView = e => str({ ...e, desc: 0, createdAt: 0, doneAt: !!e.doneAt, report: rOn(e), reportAt: rOn(e) ? e.reportAt : 0 });

  /* ---- 議題 ---- */
  const MARK = { at: mine, pos: mine, color: mine, stage: mine };
  /* 處理紀錄：掛在卡片上的（evId）是程式照卡片寫的，不會併不起來，一邊拿掉就拿掉 */
  function marks(A, L, B, r) {
    const tied = (l, b) => !!(l.evId || b.evId), seen = new Set();
    return rows(A, L, B, (a, l, b) => fields(MARK, a || {}, l, b, tied(l, b) ? [] : r.bad), (a, x) => !!a.evId || eq(a, x))
      .filter(m => { const k = m.evId ? m.evId + "\n" + (m.tmId || "") : ""; if (k && seen.has(k)) return false; if (k) seen.add(k); return true; });
  }
  const ISSUE = { staff: many, labels: many, links: list({}), doneAt: day };
  function issue(a, l, b, r) {
    const o = fields(ISSUE, a, l, b, r.bad, ["markers", "tags", "cur"]);
    o.markers = marks(a.markers, l.markers, b.markers, r);
    /* 進行到第幾段（cur）是 tags 裡的位置：一邊改段名、一邊換段時照段名對。位置跟段名都變了才算換段 */
    o.tags = one(a.tags, l.tags, b.tags, r.bad, "tags") || [];
    const name = x => (x.tags || [])[+x.cur || 0], went = x => name(x) !== name(a) && (!eq(x.cur, a.cur) || (x.tags || []).includes(name(a))), p = went(l) ? l : b, at = o.tags.indexOf(name(p));
    if (went(l) && went(b) && name(l) !== name(b)) r.bad.push("cur");
    o.cur = eq(p.tags, o.tags) || at < 0 ? Math.min(+p.cur || 0, Math.max(0, o.tags.length - 1)) : at;
    return o;
  }

  /* ---- 每一種資料：join＝怎麼併、view＝拿來比有沒有改過的樣子、still＝刪掉時算不算沒動過 ---- */
  const live = w => !!w && w.auto === true && String(w.id).startsWith("wauto");   /* 自動產生的每週報告（weekly.js 的 wkLive） */
  const KIND = {
    events: { join: card, view: cardView },
    issues: { join: issue, view: str, bare: i => str({ ...i, markers: (i.markers || []).filter(m => !m.evId) }) },
    weeks: { join: (a, l, b, r) => live(l) || live(b) ? b : fields({}, a, l, b, r.bad), view: str, bare: w => live(w) ? "" : str(w) },
    labels: { join: (a, l, b, r) => fields({}, a, l, b, r.bad), view: str },
    settings: { join: (a, l, b, r) => fields({ docs: list({}), follows: list({}), reportBase: mine }, a, l, b, r.bad), view: str }
  };
  const kindOf = key => KIND[key.split("/")[0]];
  const same = (key, x, y) => !x || !y ? !x && !y : kindOf(key).view(x) === kindOf(key).view(y);
  /* 一項（key＝"events/卡片ID"…）。回傳 {v 併好的（undefined＝沒有這一項）, bad 併不起來的欄位, gone, back, both 兩邊都改過, twin} */
  function item(key, a, l, b) {
    const K = kindOf(key), bare = K.bare || K.view, r = { v: undefined, bad: [], gone: false, back: false, both: false, twin: 0 };
    if (!b) { if (l && (!a || bare(a) !== bare(l))) { r.v = l; if (a) { r.gone = true; r.bad.push("gone"); } } }
    else if (!l) { if (!a || bare(a) !== bare(b)) { r.v = b; r.back = !!a; } }
    else if (a && K.view(a) === K.view(l) || K.view(l) === K.view(b)) r.v = b;
    else if (a && K.view(a) === K.view(b)) r.v = key.startsWith("events/") ? { ...l, createdAt: b.createdAt || l.createdAt, doneAt: done(a.doneAt, l.doneAt, b.doneAt) } : l;
    else { r.both = true; r.v = K.join(a || {}, l, b, r); }
    r.v = copy(r.v);
    return r;
  }

  /* 從一份部門資料拿出、放回一項。放回時原本沒有的接在 near（同一種資料的另一份清單）裡的前一筆後面 */
  function get(s, key) {
    if (key === SET) return Object.fromEntries(SETS.filter(k => s[k] !== undefined).map(k => [k, s[k]]));
    const [k, id] = key.split("/"); return (s[k] || []).find(x => x.id === id);
  }
  function put(s, key, v, near) {
    if (key === SET) { SETS.forEach(k => { if (v && v[k] !== undefined) s[k] = v[k]; else delete s[k]; }); return; }
    const [k, id] = key.split("/"), a = s[k] || (s[k] = []), i = a.findIndex(x => x.id === id);
    if (i >= 0) { if (v) a[i] = v; else a.splice(i, 1); return; }
    if (!v) return;
    const n = near && near[k] || [], j = n.findIndex(x => x.id === id), before = j < 0 ? [] : n.slice(0, j).reverse(), p = before.find(x => a.some(y => y.id === x.id));
    a.splice(p ? a.findIndex(x => x.id === p.id) + 1 : j < 0 ? a.length : 0, 0, v);
  }
  const keysOf = (...ss) => [...new Set(ss.flatMap(s => LISTS.flatMap(k => (s[k] || []).map(x => k + "/" + x.id)))), SET];

  /* 整份併。回傳 {state, clash:Map(key→{gone}), back:[key], both:[key], twin}；state 是全新的一份，併不起來的那幾項放伺服器的 */
  function merge(A, L, B) {
    const out = {}, res = { state: null, clash: new Map(), back: [], both: [], twin: 0 }, back = new Set();
    const take = (key, r) => { if (r.bad.length) res.clash.set(key, { gone: r.gone }); else { if (r.back) res.back.push(key); if (r.both) res.both.push(key); res.twin += r.twin; } };
    for (const k of LISTS) {
      const m = [A, L, B].map(s => new Map((s[k] || []).map(x => [x.id, x]))), keep = new Map();
      for (const id of new Set([...m[2].keys(), ...m[1].keys()])) {
        const r = item(k + "/" + id, m[0].get(id), m[1].get(id), m[2].get(id)), v = r.bad.length ? copy(m[2].get(id)) : r.v;
        take(k + "/" + id, r);
        if (r.back && k === "events") back.add(id);
        if (v && k === "issues" && back.size) (m[2].get(id) || {}).markers?.filter(x => back.has(x.evId)).forEach(x => { const i = v.markers.findIndex(y => y.id === x.id); v.markers.splice(i < 0 ? v.markers.length : i, i < 0 ? 0 : 1, copy(x)); });   /* 放回來的卡片：議題裡的紀錄照舊連著它 */
        if (v && !(k === "weeks" && !m[2].has(id) && live(v) && (B.weeks || []).some(w => live(w) && w.date === v.date))) keep.set(id, v);   /* 別人剛建了這一週的報告：不再多一份 */
      }
      out[k] = order(A[k], L[k], B[k], keep);
    }
    const st = item(SET, get(A, SET), get(L, SET), get(B, SET)); take(SET, st);
    put(out, SET, st.bad.length ? copy(get(B, SET)) : st.v);
    /* 其他欄位（不寫進部門資料的）：這台沒動過就用伺服器的 */
    const flat = v => JSON.stringify(v), own = x => Array.isArray(x) && x.every(y => y && typeof y === "object" && y.id);
    for (const k of new Set([...Object.keys(B), ...Object.keys(L)])) {
      if (LISTS.includes(k) || SETS.includes(k)) continue;
      const v = flat(L[k]) === flat(A[k]) ? B[k] : own(L[k]) && own(B[k]) && own(A[k] || []) ? rows(A[k], L[k], B[k], (a, l, b) => flat(a) === flat(l) ? b : l) : L[k];
      if (v !== undefined) out[k] = copy(v);
    }
    res.state = out;
    return res;
  }

  const api = { merge, item, same, get, put, keysOf, copy, live, SET };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StoreMerge = api;
})(typeof window !== "undefined" ? window : globalThis);
