/* 核心｜把網頁排好的文件直接做成 PDF 檔（2026-12-25，DievE：會議資料編輯完要能直接上傳到雲端）。
   「存成 PDF」走瀏覽器的列印，程式拿不到印出來的檔；要上傳就得自己產生。做法：
   1. stage：看不見的 iframe 套同一份 CSS、把 @media print 打開（列印樣式仍然只寫在 board.css 一處），每張紙用多欄排版分頁（一欄＝一頁）；
   2. read：讀出每個字、底色、框線的位置，照原位寫進 PDF。字是真的文字（可以選取、搜尋、放大不糊），不是整頁圖片；
   3. glyphs／ttf：網站的字檔是 woff2，瀏覽器沒有給程式拿字形的介面，所以把用到的字各畫一次大圖、描出外框，做成只含這份文件用字的 TrueType。
      不用 Type 3（iPhone 上會閃，見 board.css「標楷體」那段）。彩色表情符號改放小圖；
   4. write：組成 PDF。頁首頁尾（列印時是 @page 邊界框）由呼叫端用 o.deco 給每一頁的 HTML 與圖形。
   ES module，第一次用到才載入（meeting.js 的 agPdfBlob），沒有外部相依、不連任何網站。
   BoardPdf.make({title,html,body,sheet,page,deco}) → Promise<Blob>；字型下載不下來丟 Error("font")。 */
const PX = .75;                             /* 1px＝0.75pt */
const EM = 384, UPM = 1024, TOL = .3;       /* 描字的字級（px）、字型單位、折線化簡的容許誤差（px，約字高的 0.08%） */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = ms => new Promise(r => setTimeout(r, ms));
/* 讓畫面有空重畫（處理中的動畫不會停住）。不用 setTimeout：分頁在背景時會被拖慢成一秒一次 */
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

/* ---------- 1. 排版 ---------- */
function printOn(rules) {   /* print 與 screen 對調：@media print 的規則生效、只給螢幕的不生效 */
  for (const r of rules) {
    if (r.media && r.cssRules) r.media.mediaText = r.media.mediaText.replace(/\b(print|screen)\b/g, m => m === "print" ? "screen" : "print");
    if (r.cssRules && r.cssRules.length) printOn(r.cssRules);
  }
}
async function stage(o) {
  const p = o.page, cw = Math.round((p.w - p.l - p.r) / PX), ch = Math.round((p.h - p.t - p.b) / PX), f = document.createElement("iframe");   /* 內文區取整數 px：跟瀏覽器列印一樣，換頁的地方才會相同 */
  f.tabIndex = -1; f.setAttribute("aria-hidden", "true");
  f.style.cssText = `position:fixed;left:-9999px;top:0;width:${p.w}pt;height:${p.h}pt;border:0;visibility:hidden;pointer-events:none`;
  const css = [...document.querySelectorAll("link[rel=stylesheet]")].filter(l => new URL(l.href).origin === location.origin).map(l => `<link rel="stylesheet" href="${esc(l.href)}">`).join("");
  f.srcdoc = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">${css}<style>
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}   /* 安卓瀏覽器會自動放大「比螢幕寬」的段落 */
.pdf-flow{box-sizing:content-box;width:${cw}px;height:${ch}px;padding:${p.t}pt ${p.r}pt ${p.b}pt ${p.l}pt;column-count:1;column-gap:${p.w / PX - cw}px;column-fill:auto}
.pdf-deco{position:absolute;left:0;top:0;width:${p.w}pt;height:${p.h}pt}</style></head><body class="${esc(o.body)}">${o.html}</body></html>`;
  await new Promise(r => { f.onload = r; document.body.append(f); setTimeout(r, 15000); });
  const doc = f.contentDocument;
  for (const s of doc.styleSheets) try { printOn(s.cssRules); } catch (_) { /* 讀不到的樣式檔略過 */ }
  doc.getAnimations().forEach(a => a.cancel());
  const flows = [...doc.querySelectorAll(o.sheet)].map(s => { const d = doc.createElement("div"); d.className = "pdf-flow"; s.replaceWith(d); d.append(s); return d; });
  await fontsIn(doc);
  return { frame: f, doc, win: f.contentWindow, flows };
}
/* 字檔是排版時發現缺字才開始下載（常用字、粗體、次常用字三個檔），下載完重排可能又缺下一個，所以等到沒有新的為止。
   看每個字檔自己的 load()，不看 doc.fonts.status：下載失敗它也會變成「好了」，PDF 就會是別的字型 */
async function fontsIn(doc) {
  const late = new Promise((_, no) => setTimeout(no, 25000)); late.catch(() => {});   /* 最多等 25 秒 */
  for (let n = 0; ;) {
    void doc.documentElement.offsetHeight; await breathe();
    const a = [...doc.fonts].filter(f => f.status !== "unloaded"); if (a.length === n) return; n = a.length;
    try { await Promise.race([Promise.all(a.map(f => f.load())), late]); } catch (_) { throw new Error("font"); }
  }
}

/* ---------- 2. 讀位置（單位 pt，從那一頁的左上角算） ---------- */
/* 顏色 → [r,g,b]（0～1，半透明的先疊在白紙上）；透明＝null */
function rgb(s) {
  const v = (s.replace(/^color\(\S+/, "").match(/[\d.]+(?:e-?\d+)?/g) || []).map(Number), k = s.startsWith("color(") ? 1 : 255, a = v.length > 3 ? v[3] : 1;
  return v.length < 3 || !a ? null : v.slice(0, 3).map(x => 1 - a + a * x / k);
}
function reader(win, doc, host) {
  const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter("zh", { granularity: "grapheme" }) : null;
  const split = t => { if (seg) return [...seg.segment(t)].map(x => [x.index, x.segment]); let i = 0; return [...t].map(c => { const q = [i, c]; i += c.length; return q; }); };
  const asc = new Map(), rg = doc.createRange();
  /* 字的外框上緣到基線的距離：照同一組字型設定量一次（行內零高度的小方塊會坐在基線上） */
  const ascent = cs => {
    const k = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join("|");
    if (!asc.has(k)) {
      const d = doc.createElement("div"); d.style.cssText = "position:absolute;left:0;top:0;white-space:pre";
      Object.assign(d.style, { fontStyle: cs.fontStyle, fontWeight: cs.fontWeight, fontSize: cs.fontSize, fontFamily: cs.fontFamily, lineHeight: "normal" });
      const t = doc.createTextNode("國"), b = doc.createElement("i"); b.style.cssText = "display:inline-block;width:1px;height:0"; d.append(t, b); host.append(d);   /* 放在紙裡：body 底下別的東西列印時都藏起來 */
      const q = doc.createRange(); q.selectNodeContents(t); asc.set(k, b.getBoundingClientRect().bottom - q.getClientRects()[0].top); d.remove();
    }
    return asc.get(k);
  };
  /* at(x,y)（視窗座標 px）→ {n,x,y}；text、rects 收結果 */
  return function read(el, at, text, rects) {
    const cs = win.getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "collapse" || el.namespaceURI !== "http://www.w3.org/1999/xhtml") return;
    const bg = rgb(cs.backgroundColor), bd = ["Top", "Right", "Bottom", "Left"].map(s => cs[`border${s}Style`] === "none" ? 0 : parseFloat(cs[`border${s}Width`]) || 0);
    if ((bg && Math.min(...bg) < 1) || bd.some(Boolean)) {
      const q = [...el.getClientRects()].filter(r => r.height || r.width);
      q.forEach((r, i) => {
        const box = (x, y, w, h, c) => { if (w > 0 && h > 0 && c) rects.push({ ...at(x, y), w: w * PX, h: h * PX, c }); };
        if (bg && Math.min(...bg) < 1) box(r.left, r.top, r.width, r.height, bg);
        if (i === 0) box(r.left, r.top, r.width, bd[0], rgb(cs.borderTopColor));
        if (i === q.length - 1) box(r.left, r.bottom - bd[2], r.width, bd[2], rgb(cs.borderBottomColor));
        box(r.left, r.top, bd[3], r.height, rgb(cs.borderLeftColor));
        box(r.right - bd[1], r.top, bd[1], r.height, rgb(cs.borderRightColor));
      });
    }
    let st = null;
    for (const n of el.childNodes) {
      if (n.nodeType === 1) { read(n, at, text, rects); continue; }
      if (n.nodeType !== 3 || !n.data) continue;
      /* 這份文件的字型只有一般與粗體兩種字重：500 用一般、600 用粗體（跟瀏覽器選字檔的規則一樣），併起來少嵌一份 */
      st = st || { font: `${cs.fontStyle} ${+cs.fontWeight >= 600 ? 700 : 400} ${EM}px ${cs.fontFamily}`, size: parseFloat(cs.fontSize) * PX, c: rgb(cs.color) || [0, 0, 0], up: ascent(cs) };
      for (const [i, s] of split(n.data)) {
        rg.setStart(n, i); rg.setEnd(n, i + s.length);
        const q = rg.getClientRects(), r = q[q.length - 1];   /* 行尾被收掉的空白沒有寬度，不寫 */
        if (r && r.width) text.push({ ...at(r.left, r.top + st.up), s: /\s/.test(s) ? " " : s, st });
      }
    }
  };
}

/* ---------- 3. 字形：畫大圖、描外框 ---------- */
/* px＝整張畫布的像素（一個像素一個 32 位元整數，最高位元組是不透明度）。半透明值 0.5 的等值線（marching squares＋內插）→ 封閉折線；線的右手邊是墨（螢幕上看外圈順時針），跟 TrueType 的規定一樣，字裡的洞自然反向 */
const SIDE = [null, [3, 2], [2, 1], [3, 1], [1, 0], null, [2, 0], [3, 0], [0, 3], [0, 2], null, [0, 1], [1, 3], [1, 2], [2, 3], null];   /* 邊：0 上 1 右 2 下 3 左；四角的位元 左上8 右上4 右下2 左下1 */
let NEXT = new Int32Array(0);   /* 每條邊接到哪一條（邊號＋1，0＝沒有）；整份文件共用一塊，不用每個字重開 */
function trace(px, W, x0, y0, w, h) {
  const N = w * h, at = (x, y) => px[(y0 + y) * W + x0 + x] >>> 24, T = 127.5, used = []; if (NEXT.length < N * 2) NEXT = new Int32Array(N * 2);
  const next = NEXT, link = (e, m) => { const a = e[m[0]]; next[a] = e[m[1]] + 1; used.push(a); };
  for (let y = 0; y < h - 1; y++) {
    let i = (y0 + y) * W + x0, j = i + W, l = px[i] >>> 31 << 1 | px[j] >>> 31;   /* l、r＝這一格左邊、右邊上下兩點是不是墨 */
    for (let x = 0; x < w - 1; x++) {
      const r = px[++i] >>> 31 << 1 | px[++j] >>> 31, k = l === r && (l === 0 || l === 3) ? 0 : (l & 2) << 2 | (r & 2) << 1 | (r & 1) << 1 | l & 1;
      l = r;
      if (k) {
        const e = [y * w + x, N + y * w + x + 1, (y + 1) * w + x, N + y * w + x];
        if (k === 5 || k === 10) {   /* 對角兩點：看中間是不是連著 */
          const on = at(x, y) + at(x + 1, y) + at(x, y + 1) + at(x + 1, y + 1) > T * 4;
          for (const m of k === 10 ? (on ? [11, 14] : [8, 2]) : (on ? [7, 13] : [4, 1])) link(e, SIDE[m]);
        } else link(e, SIDE[k]);
      }
    }
  }
  const pt = e => { const v = e >= N, q = v ? e - N : e, x = q % w, y = (q - x) / w, A = at(x, y), B = v ? at(x, y + 1) : at(x + 1, y), t = (T - A) / (B - A); return v ? [x + .5, y + .5 + t] : [x + .5 + t, y + .5]; };
  const out = [];
  for (const s of used) {
    const l = []; let e = s; while (next[e]) { const n = next[e] - 1; next[e] = 0; l.push(pt(e)); e = n; }
    if (l.length > 2) { const q = thin(l); if (q.length > 2) out.push(q); }
  }
  return out;
}
/* 折線化簡（Douglas–Peucker）：封閉線先從第一點與離它最遠的點切成兩段 */
function thin(l) {
  const n = l.length; if (n < 4) return l;
  let far = 0, m = -1; for (let i = 1; i < n; i++) { const d = (l[i][0] - l[0][0]) ** 2 + (l[i][1] - l[0][1]) ** 2; if (d > m) { m = d; far = i; } }
  const keep = new Uint8Array(n + 1), todo = [[0, far], [far, n]]; keep[0] = keep[far] = 1;
  while (todo.length) {
    const [a, b] = todo.pop(), p = l[a], q = l[b % n], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1; let k = 0, t = TOL;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((l[i][0] - p[0]) * dy - (l[i][1] - p[1]) * dx) / len; if (d > t) { t = d; k = i; } }
    if (k) { keep[k] = 1; todo.push([a, k], [k, b]); }
  }
  return l.filter((_, i) => keep[i]);
}
const paper = (doc, w, h) => { const c = doc.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d", { willReadFrequently: true }); };
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;
/* 一種字型用到的字（Map 字→{id}）逐批畫在一張大畫布上描出來：g.polys（字型單位、y 往上）、g.adv；彩色的（表情符號）放 g.img */
async function glyphs(doc, font, map) {
  const W = 2200, H = 1200, g = paper(doc, W, H); g.font = font; g.textBaseline = "alphabetic"; g.fillStyle = "#000";
  const k = UPM / EM; let batch = [], x = 0, y = 0, row = 0;
  const flush = () => {
    if (!batch.length) return;
    const px = new Uint32Array(g.getImageData(0, 0, W, H).data.buffer);
    for (const { s, q, x, y, w, h, ox, oy } of batch) {
      let color = false; if (EMOJI.test(s)) for (let i = y * W + x, n = 0; n < h * W && !color; n++, i++) color = n % W < w && px[i] >>> 24 > 200 && (px[i] & 0xE0E0E0) > 0;   /* 畫的是黑字：有顏色的像素＝彩色表情符號 */
      if (color) q.img = { d: g.getImageData(x, y, w, h), x: -ox / EM, y: -oy / EM, w: w / EM, h: h / EM };
      else q.polys = trace(px, W, x, y, w, h).map(l => l.map(p => [Math.round((p[0] - ox) * k), Math.round((oy - p[1]) * k)]).filter((p, i, a) => { const b = a[(i || a.length) - 1]; return p[0] !== b[0] || p[1] !== b[1]; })).filter(l => l.length > 2);
    }
    g.clearRect(0, 0, W, H); batch = []; x = y = row = 0;
  };
  for (const [s, q] of map) {
    const m = g.measureText(s); q.adv = Math.round(m.width * k); q.polys = [];
    if (s === " ") continue;
    /* 每個字的格子照它的墨跡大小留，四周多 2px（描線要有一圈空白） */
    const ox = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)) + 2, oy = Math.ceil(Math.max(0, m.actualBoundingBoxAscent)) + 2;
    const w = Math.min(W, ox + Math.ceil(Math.max(1, m.actualBoundingBoxRight)) + 2), h = Math.min(H, oy + Math.ceil(Math.max(1, m.actualBoundingBoxDescent)) + 2);
    if (x + w > W) { x = 0; y += row; row = 0; }
    if (y + h > H) { flush(); await breathe(); }
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillText(s, x + ox, y + oy); g.restore();
    batch.push({ s, q, x, y, w, h, ox, oy }); x += w; row = Math.max(row, h);
  }
  flush(); await breathe();
}
/* 標誌、印章（SVG，只有 path 與 rect）→ PDF 畫圖指令：每個形狀放大畫出來描外框，填原本的顏色 */
function artOps(doc, svg) {
  const el = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement, [vx, vy, vw, vh] = el.getAttribute("viewBox").split(/[ ,]+/).map(Number);
  const k = 1500 / vw, W = 1504, H = Math.ceil(vh * k) + 4, g = paper(doc, W, H), num = (e, a) => +e.getAttribute(a) || 0; let ops = "";
  for (const e of el.children) {
    const p = e.localName === "rect" ? new Path2D() : new Path2D(e.getAttribute("d") || ""), line = e.getAttribute("stroke"), c = rgb(hex(line || e.getAttribute("fill")));
    if (e.localName === "rect") p[p.roundRect ? "roundRect" : "rect"](num(e, "x"), num(e, "y"), num(e, "width"), num(e, "height"), num(e, "rx"));   /* 舊瀏覽器沒有 roundRect：畫直角 */
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(k, 0, 0, k, 2 - vx * k, 2 - vy * k);
    if (line) { g.lineWidth = num(e, "stroke-width") || 1; g.stroke(p); } else g.fill(p);
    ops += `${c.map(n3).join(" ")} rg\n` + trace(new Uint32Array(g.getImageData(0, 0, W, H).data.buffer), W, 0, 0, W, H).map(l => l.map((q, i) => `${n3((q[0] - 2) / k)} ${n3(vh - (q[1] - 2) / k)} ${i ? "l" : "m"}`).join(" ") + " h").join("\n") + "\nf\n";
  }
  return { ops, w: vw, h: vh };
}
const hex = s => { const m = /^#([0-9a-f]{6})$/i.exec(s || ""); return m ? `rgb(${[0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)).join()})` : "rgb(0,0,0)"; };
/* 只含這些字的 TrueType（PDF 需要的六個表）；0 號字是空的 .notdef */
function ttf(list, up, down) {
  const be = (v, n) => { const a = []; for (let i = n - 1; i >= 0; i--) a.push(Math.floor(v / 2 ** (8 * i)) & 255); return a; }, i16 = v => be(v & 65535, 2);
  const all = [{ adv: UPM, polys: [] }, ...list], glyf = [], loca = [0], hmtx = []; let len = 0, mp = 0, mc = 0; const bb = [0, 0, 0, 0];
  for (const q of all) {
    const pts = q.polys.flat(); let lsb = 0;
    if (pts.length) {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], F = [], X = [], Y = []; let e = -1, x = 0, y = 0;
      const d = [...i16(q.polys.length), ...b.flatMap(i16), ...q.polys.flatMap(l => i16(e += l.length)), 0, 0];
      for (const [u, v] of pts) {
        const dx = u - x, dy = v - y; let f = 1; x = u; y = v;
        if (!dx) f |= 16; else if (Math.abs(dx) < 256) { f |= dx > 0 ? 18 : 2; X.push(Math.abs(dx)); } else X.push(...i16(dx));
        if (!dy) f |= 32; else if (Math.abs(dy) < 256) { f |= dy > 0 ? 36 : 4; Y.push(Math.abs(dy)); } else Y.push(...i16(dy));
        F.push(f);
      }
      const u8 = new Uint8Array(Math.ceil((d.length + F.length + X.length + Y.length) / 4) * 4); u8.set([...d, ...F, ...X, ...Y]); glyf.push(u8); len += u8.length;
      lsb = b[0]; mp = Math.max(mp, pts.length); mc = Math.max(mc, q.polys.length); for (const i of [0, 1]) { bb[i] = Math.min(bb[i], b[i]); bb[i + 2] = Math.max(bb[i + 2], b[i + 2]); }
    }
    loca.push(len); hmtx.push(...i16(q.adv), ...i16(lsb));
  }
  const n = all.length, adv = Math.max(...all.map(q => q.adv));
  const tab = {
    glyf: join(glyf),
    head: [0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0x5F, 0x0F, 0x3C, 0xF5, 0, 3, ...i16(UPM), ...be(3849984000, 8), ...be(3849984000, 8), ...bb.flatMap(i16), 0, 0, 0, 8, 0, 2, 0, 1, 0, 0],   /* 時間固定（2026-01-01），同樣的內容產生同樣的檔 */
    hhea: [0, 1, 0, 0, ...i16(up), ...i16(-down), 0, 0, ...i16(adv), ...i16(bb[0]), 0, 0, ...i16(bb[2]), 0, 1, ...Array(14).fill(0), ...i16(n)],
    hmtx, loca: loca.flatMap(v => be(v, 4)),
    maxp: [0, 1, 0, 0, ...i16(n), ...i16(mp), ...i16(mc), 0, 0, 0, 0, 0, 2, ...Array(16).fill(0)]
  };
  const names = Object.keys(tab), pow = 2 ** Math.floor(Math.log2(names.length)), sum = u => { let s = 0; for (let i = 0; i < u.length; i += 4) s = (s + ((u[i] << 24 | u[i + 1] << 16 | u[i + 2] << 8 | u[i + 3]) >>> 0)) >>> 0; return s; };
  let off = 12 + names.length * 16; const dir = [], body = [];
  for (const t of names) { const d = tab[t], u = new Uint8Array(Math.ceil(d.length / 4) * 4); u.set(d); dir.push(...[...t].map(c => c.charCodeAt(0)), ...be(sum(u), 4), ...be(off, 4), ...be(d.length, 4)); body.push(u); off += u.length; }
  const font = join([new Uint8Array([0, 1, 0, 0, ...i16(names.length), ...i16(pow * 16), ...i16(Math.log2(pow)), ...i16((names.length - pow) * 16), ...dir]), ...body]);
  const head = 12 + names.length * 16 + body[0].length; font.set(be((0xB1B0AFBA - sum(font) + 2 ** 32) % 2 ** 32, 4), head + 8);
  return { font, bb };
}
const join = a => { const u = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { u.set(x, i); i += x.length; } return u; };

/* ---------- 4. 組成 PDF ---------- */
const n3 = v => String(Math.round(v * 1000) / 1000), h4 = v => v.toString(16).padStart(4, "0").toUpperCase(), utf16 = s => [...Array(s.length).keys()].map(i => h4(s.charCodeAt(i))).join("");
async function deflate(u8) {   /* 沒有內建壓縮的舊瀏覽器：不壓，檔案大一點，照樣打得開 */
  if (typeof CompressionStream === "undefined") return null;
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
}
function file() {
  const out = [], off = []; let len = 0, last = 0;
  const put = d => { const u = typeof d === "string" ? Uint8Array.from(d, c => c.charCodeAt(0)) : d; out.push(u); len += u.length; };
  put("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n");
  const obj = (body, id = ++last) => { off[id] = len; put(`${id} 0 obj\n${body}\nendobj\n`); return id; };
  return {
    id: () => ++last, obj,
    async stream(dict, d, id = ++last) {
      const u = typeof d === "string" ? Uint8Array.from(d, c => c.charCodeAt(0)) : d, z = await deflate(u), b = z || u;
      off[id] = len; put(`${id} 0 obj\n<<${dict}${z ? "/Filter/FlateDecode" : ""}/Length ${b.length}>>\nstream\n`); put(b); put("\nendstream\nendobj\n"); return id;
    },
    end(root, info) {
      const at = len; put(`xref\n0 ${last + 1}\n0000000000 65535 f \n` + Array.from({ length: last }, (_, i) => `${String(off[i + 1]).padStart(10, "0")} 00000 n \n`).join("") + `trailer\n<</Size ${last + 1}/Root ${root} 0 R/Info ${info} 0 R>>\nstartxref\n${at}\n%%EOF\n`);
      return new Blob(out, { type: "application/pdf" });
    }
  };
}
async function write(doc, o, pages) {
  const H = o.page.h, F = file(), fonts = new Map(), art = new Map(), imgs = [];
  /* 每種字型用到哪些字，順便編號 */
  for (const p of pages) for (const t of p.text) { let f = fonts.get(t.st.font); if (!f) fonts.set(t.st.font, f = { name: `F${fonts.size + 1}`, map: new Map() }); if (!f.map.has(t.s)) f.map.set(t.s, { id: f.map.size + 1 }); }
  for (const [font, f] of fonts) {
    await glyphs(doc, font, f.map);
    const g = paper(doc, 8, 8); g.font = font; const m = g.measureText("國"), up = Math.round((m.fontBoundingBoxAscent || EM * .88) * UPM / EM), down = Math.round((m.fontBoundingBoxDescent || EM * .12) * UPM / EM);
    const list = [...f.map.values()], { font: bin, bb } = ttf(list, up, down), k = 1000 / UPM, bold = font.includes(" 700 ");
    const name = `AAAAA${String.fromCharCode(64 + (+f.name.slice(1) % 26 || 26))}+${(/"([^"]+)"/.exec(font) || ["", ""])[1].replace(/[^A-Za-z0-9]/g, "") || "Font"}${bold ? "-Bold" : ""}`;   /* 前六碼是「只含部分字」的記號 */
    const cmap = [...f.map].map(([s, q]) => `<${h4(q.id)}> <${utf16(s)}>`), groups = []; while (cmap.length) groups.push(cmap.splice(0, 100));
    const uni = await F.stream("", `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${groups.map(q => `${q.length} beginbfchar\n${q.join("\n")}\nendbfchar`).join("\n")}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`);
    const bytes = await F.stream(`/Length1 ${bin.length}`, bin);
    const desc = F.obj(`<</Type/FontDescriptor/FontName/${name}/Flags 4/FontBBox[${bb.map(v => Math.round(v * k)).join(" ")}]/ItalicAngle 0/Ascent ${Math.round(up * k)}/Descent ${-Math.round(down * k)}/CapHeight ${Math.round(up * k)}/StemV ${bold ? 120 : 80}/FontFile2 ${bytes} 0 R>>`);
    const cid = F.obj(`<</Type/Font/Subtype/CIDFontType2/BaseFont/${name}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${desc} 0 R/DW 1000/W[1[${list.map(q => n3(q.adv * k)).join(" ")}]]/CIDToGIDMap/Identity>>`);
    f.ref = F.obj(`<</Type/Font/Subtype/Type0/BaseFont/${name}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${uni} 0 R>>`);
    for (const q of list) if (q.img) {
      const { data, width: w, height: h } = q.img.d, c = new Uint8Array(w * h * 3), a = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { c.set(data.subarray(i * 4, i * 4 + 3), i * 3); a[i] = data[i * 4 + 3]; }
      const dim = `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/BitsPerComponent 8`, mask = await F.stream(`${dim}/ColorSpace/DeviceGray`, a);
      q.img.name = `I${imgs.length + 1}`; imgs.push([q.img.name, await F.stream(`${dim}/ColorSpace/DeviceRGB/SMask ${mask} 0 R`, c)]);
    }
  }
  for (const p of pages) for (const a of p.art) if (!art.has(a.svg)) { const g = artOps(doc, a.svg); art.set(a.svg, { ...g, name: `A${art.size + 1}`, ref: await F.stream(`/Type/XObject/Subtype/Form/BBox[0 0 ${n3(g.w)} ${n3(g.h)}]`, g.ops) }); }
  const res = F.obj(`<</Font<<${[...fonts.values()].map(f => `/${f.name} ${f.ref} 0 R`).join("")}>>/XObject<<${[...art.values()].map(a => `/${a.name} ${a.ref} 0 R`).join("")}${imgs.map(([n, r]) => `/${n} ${r} 0 R`).join("")}>>>>`);
  const tree = F.id(), kids = [];
  for (const p of pages) {
    const c = [];
    for (const r of p.rects) c.push(`${r.c.map(n3).join(" ")} rg ${n3(r.x)} ${n3(H - r.y - r.h)} ${n3(r.w)} ${n3(r.h)} re f`);
    for (const a of p.art) { const g = art.get(a.svg); c.push(`q ${n3(a.w / g.w)} 0 0 ${n3(a.h / g.h)} ${n3(a.x)} ${n3(H - a.y - a.h)} cm /${g.name} Do Q`); }
    /* 文字：同一行、同一種樣式的連在一起；每個字之間補上跟網頁排版的差距（兩端對齊、字距、縮排都照原樣） */
    let run = null; const pics = [];
    const close = () => { if (run) { c.push(`BT /${run.f.name} ${n3(run.st.size)} Tf ${run.st.c.map(n3).join(" ")} rg 1 0 0 1 ${n3(run.x)} ${n3(H - run.y)} Tm [${run.tj}] TJ ET`); run = null; } };
    for (const t of p.text) {
      const f = fonts.get(t.st.font), q = f.map.get(t.s), k = t.st.size / 1000;
      if (!run || run.st !== t.st || Math.abs(run.y - t.y) > .01 || t.x < run.at - t.st.size) { close(); run = { st: t.st, f, x: t.x, y: t.y, at: t.x, tj: "" }; }
      const gap = Math.round((run.at - t.x) / k); if (gap) { run.tj += gap; run.at -= gap * k; }
      run.tj += `<${h4(q.id)}>`; run.at += Math.round(q.adv * 1000000 / UPM) / 1000 * k;
      if (q.img) { const g = q.img, s = t.st.size; pics.push(`q ${n3(g.w * s)} 0 0 ${n3(g.h * s)} ${n3(t.x + g.x * s)} ${n3(H - t.y - (g.y + g.h) * s)} cm /${g.name} Do Q`); }
    }
    close(); c.push(...pics);
    const s = await F.stream("", c.join("\n")); kids.push(F.obj(`<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${n3(o.page.w)} ${n3(H)}]/Resources ${res} 0 R/Contents ${s} 0 R>>`));
  }
  F.obj(`<</Type/Pages/Count ${kids.length}/Kids[${kids.map(k => `${k} 0 R`).join(" ")}]>>`, tree);
  const d = new Date(Date.now() + 8 * 3600000).toISOString().replace(/\D/g, "").slice(0, 14);
  const info = F.obj(`<</Title<FEFF${utf16(o.title)}>/CreationDate(D:${d}+08'00')/ModDate(D:${d}+08'00')>>`);
  return F.end(F.obj(`<</Type/Catalog/Pages ${tree} 0 R/Lang(zh-TW)/ViewerPreferences<</DisplayDocTitle true>>>>`), info);
}

async function make(o) {
  const st = await stage(o);
  try {
    const W = o.page.w, pages = [], page = n => pages[n] || (pages[n] = { text: [], rects: [], art: [] }), host = st.flows[0].parentNode, read = reader(st.win, st.doc, host);
    const take = (el, at) => { const text = [], rects = []; read(el, at, text, rects); for (const t of text) page(t.n).text.push(t); for (const r of rects) page(r.n).rects.push(r); };
    for (const f of st.flows) {   /* 一張紙可能排成好幾頁：往右第幾欄＝這張紙的第幾頁 */
      const base = pages.length, b = f.getBoundingClientRect();
      take(f.firstElementChild, (x, y) => { const c = Math.max(0, Math.floor(((x - b.left) * PX + .5) / W)); return { n: base + c, x: (x - b.left) * PX - c * W, y: (y - b.top) * PX }; });
      page(Math.max(base, pages.length - 1)); await breathe();
    }
    for (let i = 0; i < pages.length; i++) {
      const d = o.deco(i + 1, pages.length), el = st.doc.createElement("div"), p = page(i); el.className = "pdf-deco"; el.innerHTML = d.html || ""; host.append(el);
      const b = el.getBoundingClientRect(); take(el, (x, y) => ({ n: i, x: (x - b.left) * PX, y: (y - b.top) * PX })); p.art.push(...d.art || []); el.remove();
    }
    return await write(st.doc, o, pages);
  } finally { st.frame.remove(); }
}

window.BoardPdf = { make };
dispatchEvent(new Event("board-pdf-ready"));
