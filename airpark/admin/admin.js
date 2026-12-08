/* 氣墊樂園切結書管理頁：只有總管理員（開發專案 stustsa-council-dev 的 roles/{uid}.super == true）能列出 airparkWaivers。
   權限完全靠 backend/firestore.rules（allow list/get: isSuper()），這頁只負責顯示與下載；不改、不刪任何資料。
   PDF：WvPdf 整段照抄 airpark/airpark.js（同一套排版），紙上條文從 ../index.html 的 #wvForm 讀，條文改了這裡自動跟著變；
   airpark.js 的 WvPdf 改了排版，要把那段再複製過來。網址加 ?emu=1 改連本機模擬器。 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, connectAuthEmulator, onAuthStateChanged, signInWithPopup, signInWithRedirect, GoogleAuthProvider, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, connectFirestoreEmulator, collection, query, orderBy, getDocs, doc, writeBatch } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const CONFIG = { apiKey: "AIzaSyBCgnzKIUjC_hHkLwCyiSI0KUMPQif24rA", authDomain: "stustsa-council-dev.firebaseapp.com", projectId: "stustsa-council-dev", appId: "1:252023581385:web:e248b3b1968c5796bc7b18" };
const emu = new URLSearchParams(location.search).get("emu") === "1";
const app = initializeApp(emu ? { ...CONFIG, projectId: "demo-stustsa-board" } : CONFIG, "airpark-admin");
const auth = getAuth(app), db = getFirestore(app);
if (emu) { connectFirestoreEmulator(db, "127.0.0.1", 8080); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); }

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
function rocDate(d){return `中華民國 ${d.getFullYear()-1911} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日`}
let form = null;   /* 主網站那張紙（#wvForm），WvPdf 從這裡讀條文 */
async function loadForm() {
  if (form) return form;
  const html = await (await fetch("../index.html", { cache: "no-cache" })).text();
  form = new DOMParser().parseFromString(html, "text/html").querySelector("#wvForm");
  if (!form) throw new Error("no form");
  return form;
}

const WvPdf=(()=>{
  const PT=595.28,PH=841.89,S=1240/PT,M=50,R=PT-M,SERIF='"Noto Serif TC","Songti TC","PMingLiU",serif';
  const NOBR="，。、；：）」』！？…％";
  function wrap(g,text,w){const out=[];let line="";for(const ch of text){const t=line+ch;
      if(g.measureText(t).width>w&&line){if(NOBR.includes(ch)){out.push(t);line="";continue}out.push(line);line=ch}else line=t}
    if(line)out.push(line);return out}
  function spaced(g,text,cx,y,sp){const ws=[...text].map(c=>g.measureText(c).width),tw=ws.reduce((a,b)=>a+b,0)+sp*(ws.length-1);let x=cx-tw/2;
    [...text].forEach((c,i)=>{g.fillText(c,x,y);x+=ws[i]+sp})}
  const loadImg=src=>new Promise(r=>{if(!src)return r(null);const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src});
  async function canvas(d){
    const all=form.textContent+Object.values(d).join("");
    try{await Promise.all([document.fonts.load(`400 16px "Noto Serif TC"`,all),document.fonts.load(`700 16px "Noto Serif TC"`,all)])}catch(_){}
    const c=document.createElement("canvas");c.width=1240;c.height=1754;const g=c.getContext("2d");
    g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.scale(S,S);g.fillStyle="#1a1a1a";g.strokeStyle="#222";g.lineWidth=.6;g.textBaseline="alphabetic";
    const F=(sz,w=400)=>g.font=`${w} ${sz}px ${SERIF}`;
    const box=(x,y,w,h)=>g.strokeRect(x,y,w,h);
    /* 一格字：放不下先縮小（最小原本的七成、7.5）；還是放不下就換行（英文照空白斷，中文逐字），行數塞不下再縮（最小 6）；字一律留在格子裡（外籍生的長名字，2026-12-08） */
    const brk=(t,room)=>t.split("\n").flatMap(p=>{if(g.measureText(p).width<=room)return [p];const ws=p.split(/(?<=\s)/);if(ws.length<2)return wrap(g,p,room);
      const out=[];let ln="";ws.forEach(w=>{if(ln&&g.measureText((ln+w).trimEnd()).width>room){out.push(ln.trimEnd());ln=w}else ln+=w});out.push(ln.trimEnd());
      return out.flatMap(l=>g.measureText(l).width>room?wrap(g,l,room):[l])});
    const cell=(t,x,y,w,h,sz=10.5,center=false)=>{t=String(t??"");const room=w-(center?4:12),base=t.split("\n"),over=()=>base.some(l=>g.measureText(l).width>room);
      let s=sz,lines=base,lh=s*1.35;F(s);while(over()&&s>Math.max(7.5,sz*.7)){s-=.5;F(s)}lh=s*1.35;
      if(over()){s=sz;for(;;){F(s);lines=brk(t,room);if(lines.length*s*1.25<=h-3||s<=6)break;s-=.5}lh=s*1.25}
      const ty=y+h/2-(lines.length-1)*lh/2+s*.36;g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
      lines.forEach((ln,i)=>{const tw=g.measureText(ln).width;g.fillText(ln,center?x+(w-tw)/2:x+6,ty+i*lh)});g.restore()};
    const pen=()=>g.fillStyle="#1d2f6f",ink=()=>g.fillStyle="#1a1a1a";
    /* 標題 */
    F(12);spaced(g,"南臺科技大學學生會",PT/2,52,3.5);F(20,700);spaced(g,"氣墊樂園活動參加者切結書",PT/2,84,8);
    /* 活動資訊表 */
    let y=100;const c1=M,c2=M+70,c3=M+290,c4=M+345,rh=21;
    box(c1,y,R-c1,rh*3);g.beginPath();[y+rh,y+rh*2].forEach(yy=>{g.moveTo(c1,yy);g.lineTo(R,yy)});[c2].forEach(x=>{g.moveTo(x,y);g.lineTo(x,y+rh*3)});g.moveTo(c3,y);g.lineTo(c3,y+rh);g.moveTo(c4,y);g.lineTo(c4,y+rh);g.stroke();
    cell("活動名稱",c1,y,c2-c1,rh,10,true);cell("校園紓壓體驗活動－氣墊城堡",c2,y,c3-c2,rh,10);cell("主辦單位",c3,y,c4-c3,rh,10,true);cell("南臺科技大學學生會",c4,y,R-c4,rh,10);
    cell("活動日期",c1,y+rh,c2-c1,rh,10,true);cell("中華民國115年12月8日至12月10日，每日11時00分至21時00分",c2,y+rh,R-c2,rh,10);
    cell("活動地點",c1,y+rh*2,c2-c1,rh,10,true);cell("天圓地方周邊活動場域（紓壓體驗區）",c2,y+rh*2,R-c2,rh,10);
    y+=rh*3+20;
    /* 本文：字太多時自動縮小，整份放進一頁 */
    const lead=$(".p-lead",form).textContent.trim();
    const arts=$$(".p-arts>li",form).map(li=>{const parts=[];let main="";
      li.childNodes.forEach(n=>{if(n.nodeType===1&&n.classList.contains("p-sub"))parts.push({t:n.textContent.trim(),ind:1});
        else if(n.nodeType===1&&n.classList.contains("p-cont"))parts.push({t:n.textContent.trim(),ind:0});
        else if(n.nodeType===1&&n.classList.contains("p-photo"))main+="本人"+(d.photoConsent?"☑同意 □不同意":"□同意 ☑不同意")+"。";
        else main+=n.textContent});
      return {n:li.dataset.n,main:main.replace(/\s+/g,""),parts}});
    let sz=10.5;
    const measure=s=>{F(s);const lh=s*1.72;let h=wrap(g,"　　"+lead,R-M).length*lh;
      arts.forEach(a=>{h+=wrap(g,a.main,R-M-26).length*lh;a.parts.forEach(p=>h+=wrap(g,p.t,R-M-26-(p.ind?12:0)).length*lh)});return h};
    while(sz>8.5&&measure(sz)>340)sz-=.25;
    F(sz);const lh=sz*1.72;
    wrap(g,"　　"+lead,R-M).forEach(l=>{y+=lh;g.fillText(l,M,y)});
    arts.forEach(a=>{wrap(g,a.main,R-M-26).forEach((l,i)=>{y+=lh;if(!i)g.fillText(a.n,M,y);g.fillText(l,M+26,y)});
      a.parts.forEach(p=>wrap(g,p.t,R-M-26-(p.ind?12:0)).forEach(l=>{y+=lh;g.fillText(l,M+26+(p.ind?12:0),y)}))});
    y+=lh*1.3;g.fillText("此　致",M,y);y+=lh*1.2;F(12);g.fillText("南臺科技大學學生會",M+24,y);
    F(sz);y+=lh*1.3;g.fillText("☑ 本人已詳細閱讀並充分了解上述各條內容，同意確實遵守。",M,y);
    /* 簽名表 */
    /* 緊急聯絡人、法定代理人那兩列的右邊各分「關係」「電話」兩格（同紙上） */
    y+=12;const s1=M,s2=M+80,s3=M+300,s4=M+372,hs=[30,26,26,44,52],tot=hs.reduce((a,b)=>a+b,0),ys=[y];hs.forEach(h=>ys.push(ys[ys.length-1]+h));
    const h3=hs[3]/2,h4=hs[4]/2;
    box(s1,y,R-s1,tot);g.beginPath();
    [[s1,ys[2]],[s1,ys[3]],[s1,ys[4]],[s3,ys[3]+h3],[s3,ys[4]+h4]].forEach(([x,yy])=>{g.moveTo(x,yy);g.lineTo(R,yy)});
    [s2,s3,s4].forEach(x=>{g.moveTo(x,y);g.lineTo(x,y+tot)});g.stroke();
    cell("立切結書人\n簽　　名",s1,ys[0],s2-s1,ys[2]-ys[0],10,true);cell("姓名（正楷）",s3,ys[0],s4-s3,ys[2]-ys[0],9.5,true);
    cell("手機號碼",s1,ys[2],s2-s1,hs[2],10,true);cell("出生日期",s3,ys[2],s4-s3,hs[2],10,true);
    cell("緊急聯絡人",s1,ys[3],s2-s1,hs[3],10,true);cell("關　　係",s3,ys[3],s4-s3,h3,10,true);cell("電　　話",s3,ys[3]+h3,s4-s3,h3,10,true);
    cell("法定代理人\n簽　　名\n（未滿十八歲者）",s1,ys[4],s2-s1,hs[4],9,true);cell("關　　係",s3,ys[4],s4-s3,h4,10,true);cell("電　　話",s3,ys[4]+h4,s4-s3,h4,10,true);
    pen();const [by,bm,bd]=d.birth.split("-").map(Number);
    cell(d.name,s4,ys[0],R-s4,ys[2]-ys[0],14);cell(d.phone,s2,ys[2],s3-s2,hs[2],12);
    const er=waiverRel.split(d.emgRel);   /* 存成一欄「關係 / 電話」（waiver-name.js），之前一格自由填的也拆得開 */
    cell(`${by} 年 ${bm} 月 ${bd} 日`,s4,ys[2],R-s4,hs[2],12);cell(d.emgName,s2,ys[3],s3-s2,hs[3],12);cell(er.rel,s4,ys[3],R-s4,h3,12);cell(er.tel,s4,ys[3]+h3,R-s4,h3,12);
    if(d.guardianRel){const gr=waiverRel.split(d.guardianRel);cell(gr.rel,s4,ys[4],R-s4,h4,12);cell(gr.tel,s4,ys[4]+h4,R-s4,h4,12)}   /* 未成年學生先填的也印（家長還沒簽時下載的 PDF） */
    if(d.guardianSig){F(8.5);ink();g.fillText("姓名",s2+5,ys[5]-6);pen();let gs=11;F(gs);while(gs>6&&g.measureText(d.guardianName).width>s3-s2-34){gs-=.5;F(gs)}g.fillText(d.guardianName,s2+28,ys[5]-6)}
    const fit=(im,x,yy,w,h)=>{if(!im)return;const k=Math.min(w/im.width,h/im.height);g.drawImage(im,x+(w-im.width*k)/2,yy+(h-im.height*k)/2,im.width*k,im.height*k)};
    fit(await loadImg(d.sig),s2+4,ys[0]+3,s3-s2-8,ys[2]-ys[0]-6);if(d.guardianSig)fit(await loadImg(d.guardianSig),s2+4,ys[4]+2,s3-s2-8,hs[4]-16);
    ink();F(12);spaced(g,rocDate(new Date(d.at||Date.now())).replace(/ /g,""),PT/2,ys[5]+34,6);
    return c}
  /* 最小的 PDF：一頁、一張 JPEG 鋪滿 A4 */
  async function pdf(d){const c=await canvas(d);
    const jpg=new Uint8Array(await (await new Promise(r=>c.toBlob(r,"image/jpeg",.9))).arrayBuffer());
    const enc=s=>new TextEncoder().encode(s),parts=[],offs=[];let len=0;const push=b=>{parts.push(b);len+=b.length};
    push(enc("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"));
    const obj=(n,body,stream)=>{offs[n]=len;push(enc(`${n} 0 obj\n${body}\n`));if(stream){push(enc("stream\n"));push(stream);push(enc("\nendstream\n"))}push(enc("endobj\n"))};
    const content=enc(`q ${PT} 0 0 ${PH} 0 0 cm /Im0 Do Q`);
    obj(1,"<</Type/Catalog/Pages 2 0 R>>");obj(2,"<</Type/Pages/Kids[3 0 R]/Count 1>>");
    obj(3,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PT} ${PH}]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>`);
    obj(4,`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>`,jpg);
    obj(5,`<</Length ${content.length}>>`,content);
    const xref=len;push(enc(`xref\n0 6\n0000000000 65535 f \n${[1,2,3,4,5].map(n=>String(offs[n]).padStart(10,"0")+" 00000 n \n").join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`));
    return new Blob(parts,{type:"application/pdf"})}
  function save(blob,d){const a=document.createElement("a"),u=URL.createObjectURL(blob);a.href=u;a.download=waiverFileName(d);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
  return {pdf,save,canvas};
})();


/* ===== 小工具 ===== */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const z = n => String(n).padStart(2, "0");
const fmt = ms => { if (!ms) return ""; const d = new Date(ms); return `${d.getFullYear()}/${z(d.getMonth() + 1)}/${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };
const ymd = ms => { const d = new Date(ms || Date.now()); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}`; };
/* PDF 檔名用主網站的 ../waiver-name.js（window.waiverFileName，兩邊共用）；總表：氣DAMN樂園切結書總表_今天.csv */
const pdfName = w => window.waiverFileName(w).replace(/\.pdf$/, "");
let toastT = 0;
function toast(t, ms = 2600) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toastT); if (ms) toastT = setTimeout(() => el.classList.remove("on"), ms); }
function download(blob, name) { const a = document.createElement("a"), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
const DAY7 = 7 * 864e5;
const stateOf = w => w.status === "signed" ? (w.minor ? "guardian" : "signed") : (w.at && Date.now() < w.at + DAY7 ? "pending" : "expired");
const STATE_TXT = { signed: "已完成", guardian: "家長已簽章", pending: "等家長簽", expired: "已逾期" };

/* ===== 點陣字（5×7，跟參考錄影的大數字一樣一格一格）：畫成 SVG，亮的格子＋很淡的暗格 ===== */
const PXF = {
  "0": "11111,10001,10001,10001,10001,10001,11111", "1": "00100,01100,00100,00100,00100,00100,01110", "2": "11111,00001,00001,11111,10000,10000,11111",
  "3": "11111,00001,00001,01111,00001,00001,11111", "4": "10001,10001,10001,11111,00001,00001,00001", "5": "11111,10000,10000,11111,00001,00001,11111",
  "6": "11111,10000,10000,11111,10001,10001,11111", "7": "11111,00001,00001,00010,00100,00100,00100", "8": "11111,10001,10001,11111,10001,10001,11111",
  "9": "11111,10001,10001,11111,00001,00001,11111",
  };
function pxSvg(text, { min = 0, ghost = true } = {}) {
  const s = String(text).padStart(min, "0"); let x = 0, on = "", off = "";
  for (const ch of s) {
    const g = (PXF[ch] || "00000,00000,00000,00000,00000,00000,00000").split(",");
    g.forEach((row, y) => [...row].forEach((b, i) => { const r = `<rect x="${x + i}" y="${y}" width=".86" height=".86"/>`; if (b === "1") on += r; else off += r; }));
    x += 6;
  }
  return `<svg viewBox="0 0 ${x - 1.14} 6.86" aria-hidden="true">${ghost ? `<g class="off">${off}</g>` : ""}<g>${on}</g></svg>`;
}

/* ===== 讀資料：登入後每 30 秒自己更新一次（畫面在前景時） ===== */
let all = [], filter = "all", tab = "home", day = "", lastAt = 0;
const sel = new Set();   /* 勾選要刪的文件 ID */
async function load() {
  $("#reBtn").disabled = true; $("#reBtn").classList.add("spin");
  try {
    const snap = await getDocs(query(collection(db, "airparkWaivers"), orderBy("createdAt", "desc")));
    all = snap.docs.map(s => { const d = s.data(); return { ...d, id: s.id, at: d.createdAt ? d.createdAt.toMillis() : 0, gAt: d.guardianAt ? d.guardianAt.toMillis() : 0 }; });
    lastAt = Date.now(); render();
    return true;
  } catch (e) {
    if (e && e.code === "permission-denied") return false;
    toast("讀取失敗，請再試一次"); throw e;
  } finally { $("#reBtn").disabled = false; $("#reBtn").classList.remove("spin"); }
}
let pollT = 0;
function poll(on) { clearInterval(pollT); if (on) pollT = setInterval(() => { if (document.visibilityState === "visible" && $("#qrFull").hidden) load().catch(() => {}); }, 30000); }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !$("#main").hidden && Date.now() - lastAt > 20000) load().catch(() => {}); });

/* 篩選：狀態四種＋可入場（已完成＋家長已簽）、未成年、今天 */
const sameDay = (a, b) => { const x = new Date(a), y = new Date(b); return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate(); };
const FILTERS = [
  ["all", "全部", () => true],
  ["ok", "可入場", w => w.status === "signed"],
  ["signed", "已完成", w => stateOf(w) === "signed"],
  ["guardian", "家長已簽", w => stateOf(w) === "guardian"],
  ["pending", "等家長簽", w => stateOf(w) === "pending"],
  ["expired", "已逾期", w => stateOf(w) === "expired"],
  ["minor", "未成年", w => !!w.minor],
  ["today", "今天", w => sameDay(w.at, Date.now())],
];
const fOf = k => (FILTERS.find(f => f[0] === k) || FILTERS[0])[2];
function shown() {
  const q = $("#q").value.trim().toLowerCase(), f = fOf(filter);
  return all.filter(w => f(w) && (!q || [w.name, w.phone, w.emgName, w.emgRel].some(x => String(x || "").toLowerCase().includes(q))));
}

/* ===== 總覽 ===== */
const DAYS = [new Date(2026, 11, 8), new Date(2026, 11, 9), new Date(2026, 11, 10)];   /* 活動三天，每天 11～21 時 */
const HOURS = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
function renderHome() {
  const n = all.length, c = { signed: 0, guardian: 0, pending: 0, expired: 0 }; all.forEach(w => c[stateOf(w)]++);
  const ok = c.signed + c.guardian, now = Date.now();
  const today = all.filter(w => sameDay(w.at, now)).length, minor = all.filter(w => w.minor).length;
  /* 大數字＋完成比例點點（最多 60 格：橘＝可入場、奶油＝等家長簽） */
  $("#heroN").innerHTML = pxSvg(ok, { min: 2 }); $("#heroN").setAttribute("aria-label", `可入場 ${ok} 人`);
  const cells = Math.max(20, Math.min(60, n || 20)), on = n ? Math.round(ok / n * cells) : 0, half = n ? Math.min(cells - on, Math.round(c.pending / n * cells)) : 0;
  $("#heroDots").innerHTML = Array.from({ length: cells }, (_, i) => `<i${i < on ? ' class="on"' : i < on + half ? ' class="half"' : ""}></i>`).join("");
  /* 可入場拆成兩種：成年自己簽完、未成年家長也簽好（2026-12-08 DievE：「家長已簽名的類別消失了」） */
  $("#heroSplit").innerHTML = `<button class="split-b" data-go="signed"><i class="dot signed"></i>已完成 <span class="n">${c.signed}</span></button><button class="split-b" data-go="guardian"><i class="dot guardian"></i>家長已簽 <span class="n">${c.guardian}</span></button>`;
  $("#heroCap").innerHTML = n ? `共 <span class="n">${n}</span> 份 · <span class="n">${Math.round(ok / n * 100)}%</span>` : "還沒有人送出";
  const kpi = (k, l, v, sub, cls = "") => `<button class="tile kpi ${cls}${v ? "" : " zero"}" data-go="${k}"><span class="k-n">${v}</span><span class="k-l">${l}${sub ? `<small>${sub}</small>` : ""}</span></button>`;
  $("#kpis").innerHTML =
    kpi("today", "今天送出", today, md(new Date()), "hot") +
    kpi("pending", "等家長簽", c.pending, "", c.pending ? "warn" : "") +
    kpi("minor", "未成年", minor, n ? `${Math.round(minor / n * 100)}%` : "") +
    kpi("expired", "已逾期", c.expired, "");
  /* 每小時：預設今天（活動期間），否則最後一個有資料的那天 */
  if (!day) { const t = DAYS.find(d => sameDay(d, now)); day = md(t || [...DAYS].reverse().find(d => all.some(w => sameDay(w.at, d))) || DAYS[0]); }
  $("#daySeg").innerHTML = DAYS.map(d => `<button role="tab" aria-selected="${md(d) === day}" class="${md(d) === day ? "on" : ""}" data-day="${md(d)}">${md(d)}</button>`).join("");
  const D = DAYS.find(d => md(d) === day), dayList = all.filter(w => sameDay(w.at, D));
  const per = HOURS.map(h => dayList.filter(w => new Date(w.at).getHours() === h).length), max = Math.max(1, ...per);
  const curH = sameDay(D, now) ? new Date(now).getHours() : -1, STEPS = 12;
  $("#hrs").innerHTML = HOURS.map((h, i) => { const k = per[i] ? Math.max(1, Math.round(per[i] / max * STEPS)) : 0;
    return `<div class="hr${h === curH ? " now" : ""}" title="${h}:00 ${per[i]} 份"><span class="v">${per[i] || ""}</span><span class="stack">${k ? "<i></i>".repeat(k) : '<i class="ghost"></i>'}</span><span class="t">${h}</span></div>`; }).join("");
  const out = dayList.length - per.reduce((a, b) => a + b, 0), peak = per.indexOf(Math.max(...per));
  $("#dayFoot").innerHTML = dayList.length ? `這天共 <span class="n">${dayList.length}</span> 份 · 最多在 <span class="n">${HOURS[peak]}:00</span>${out ? ` · 時段外 <span class="n">${out}</span> 份` : ""}` : "這天還沒有人送出";
  /* 肖像同意：20 格 */
  const yes = all.filter(w => w.photoConsent).length, yc = n ? Math.round(yes / n * 20) : 0;
  $("#photoBar").innerHTML = Array.from({ length: 20 }, (_, i) => `<i${i < yc ? ' class="on"' : ""}></i>`).join("");
  $("#photoCap").innerHTML = `<span>同意 <span class="n">${yes}</span></span><span>不同意 <span class="n">${n - yes}</span></span>`;
  $("#updAt").textContent = lastAt ? `${z(new Date(lastAt).getHours())}:${z(new Date(lastAt).getMinutes())} 更新 · 每 30 秒自動更新` : "";
  $("#liveN").textContent = `今天 ${today}`;
}

/* ===== 名單：每列只有姓名、時間、狀態；點一列開詳細資料；要刪多份才進「選取」 ===== */
let selMode = false;
const hm = ms => { const d = new Date(ms); return sameDay(ms, Date.now()) ? `${z(d.getHours())}:${z(d.getMinutes())}` : `${d.getMonth() + 1}/${d.getDate()} ${z(d.getHours())}:${z(d.getMinutes())}`; };
function renderList() {
  /* 篩選膠囊：數量是 0 的先收起來（全部和正在用的那個一定在） */
  $("#filt").innerHTML = FILTERS.map(([k, t, f]) => { const n = all.filter(f).length; return (n || k === "all" || k === filter) ? `<button role="tab" aria-selected="${filter === k}" class="${filter === k ? "on" : ""}" data-f="${k}">${t}<span class="c">${n}</span></button>` : ""; }).join("");
  const list = shown();
  $("#rows").innerHTML = list.map(w => { const st = stateOf(w), on = sel.has(w.id); return `<button class="row${on ? " sel" : ""}" data-open="${esc(w.id)}">
    ${selMode ? `<span class="chk" role="checkbox" aria-checked="${on}"></span>` : ""}
    <span class="r-main"><span class="r-nm">${esc(w.name)}</span><span class="r-sub">${esc(hm(w.at))}${w.minor ? " · 未成年" : ""}</span></span>
    <span class="st ${st}">${STATE_TXT[st]}</span></button>`; }).join("");
  $("#rows").hidden = !list.length; $("#empty").hidden = list.length > 0;
  const allOn = list.length > 0 && list.every(w => sel.has(w.id));
  $("#ckAll").hidden = !selMode; $("#selMode").textContent = selMode ? "完成" : "選取";
  $("#ckAll").setAttribute("aria-checked", allOn ? "true" : list.some(w => sel.has(w.id)) ? "mixed" : "false");
  $("#ckAll").textContent = allOn ? "取消全選" : "全選";
}
$("#selMode").addEventListener("click", () => { selMode = !selMode; if (!selMode) sel.clear(); render(); });
/* 詳細資料 */
let detId = "";
function openDet(w) {
  detId = w.id; const st = stateOf(w);
  $("#detT").textContent = w.name; $("#detSt").className = `st ${st}`; $("#detSt").textContent = STATE_TXT[st];
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : "";
  $("#detList").innerHTML = row("送出時間", fmt(w.at)) + row("手機", w.phone) + row("出生日期", String(w.birth || "").replace(/-/g, "/")) +
    row("緊急聯絡人", `${w.emgName || ""}　${w.emgRel || ""}`.trim()) +
    (w.minor ? row("法定代理人", `${w.guardianName || "還沒簽"}　${w.guardianRel || ""}`.trim()) + row("家長簽名時間", fmt(w.gAt)) : "") +
    row("肖像", w.photoConsent ? "同意" : "不同意");
  openSheet($("#det"));
}
$("#det").addEventListener("click", e => { if (e.target.id === "det") closeSheet($("#det")); });
$("#detDel").addEventListener("click", () => { closeSheet($("#det")); remove([detId]); });
function render() {
  for (const id of [...sel]) if (!all.some(w => w.id === id)) sel.delete(id);
  renderHome(); renderList();
  $("#selbar").hidden = !sel.size || tab !== "list"; $("#selN").textContent = `已選 ${sel.size} 份`;
}

/* ===== 分頁 ===== */
const TAB_KEY = "airpark-admin-tab";
function go(t, f) {
  tab = ["home", "list", "qr"].includes(t) ? t : "home"; try { localStorage.setItem(TAB_KEY, tab); } catch (_) {}
  if (f) { filter = f; $("#q").value = ""; }
  $$(".tab").forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-current", on ? "page" : "false"); });
  $$(".pg").forEach(p => p.hidden = p.dataset.pg !== tab);
  if (tab === "qr" && !$("#qrPrev").src) $("#qrPrev").src = "../qr/";
  if (tab === "qr") requestAnimationFrame(sizeSlide);
  render(); scrollTo(0, 0);
}
$("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b && b.dataset.tab !== tab) go(b.dataset.tab); });
$("#pgHome").addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) go("list", b.dataset.go); const d = e.target.closest("[data-day]"); if (d) { day = d.dataset.day; renderHome(); } });
$("#filt").addEventListener("click", e => { const b = e.target.closest("[data-f]"); if (!b) return; filter = b.dataset.f; render(); });

/* ===== QR 全螢幕：滑到底切過去，按住右上角一秒才回來；記住狀態，重新整理後還是 QR ===== */
const QR_KEY = "airpark-admin-qr";
let lock = null;
function keepAwake() { if (!("wakeLock" in navigator) || document.visibilityState !== "visible" || lock || $("#qrFull").hidden) return;
  navigator.wakeLock.request("screen").then(l => { lock = l; l.addEventListener("release", () => { lock = null; }); }).catch(() => {}); }
document.addEventListener("visibilitychange", keepAwake);
function enterQr() {
  const f = $("#qrFull"); if (!$("#qrFrame").src) $("#qrFrame").src = "../qr/";
  f.hidden = false; $("#tabs").hidden = true; $("#selbar").hidden = true; document.body.style.overflow = "hidden";
  try { localStorage.setItem(QR_KEY, "1"); } catch (_) {}
  const d = document.documentElement; if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen().catch(() => {});
  keepAwake();
}
function exitQr() {
  $("#qrFull").hidden = true; $("#tabs").hidden = false; document.body.style.overflow = "";
  try { localStorage.removeItem(QR_KEY); } catch (_) {}
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  if (lock) { lock.release().catch(() => {}); lock = null; }
  resetSlide(); render();
}
/* 按住離開 */
(() => {
  const b = $("#holdBtn"); let t0 = 0, raf = 0;
  const stop = () => { cancelAnimationFrame(raf); t0 = 0; b.style.setProperty("--h", 0); };
  const step = t => { const p = Math.min(1, (t - t0) / 1000); b.style.setProperty("--h", p); if (p >= 1) { stop(); exitQr(); return; } raf = requestAnimationFrame(step); };
  b.addEventListener("pointerdown", e => { e.preventDefault(); b.setPointerCapture(e.pointerId); t0 = performance.now(); raf = requestAnimationFrame(step); });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(k => b.addEventListener(k, stop));
  b.addEventListener("contextmenu", e => e.preventDefault());
})();
/* 滑動切換 */
const slide = $("#slide");
function sizeSlide() { slide.style.setProperty("--w", slide.clientWidth + "px"); }
addEventListener("resize", sizeSlide);
function setP(p) { slide.style.setProperty("--p", p); slide.setAttribute("aria-valuenow", Math.round(p * 100)); }
function resetSlide() { slide.classList.add("back"); setP(0); }
(() => {
  let x0 = 0, drag = false;
  slide.addEventListener("pointerdown", e => { sizeSlide(); drag = true; x0 = e.clientX - (parseFloat(slide.style.getPropertyValue("--p")) || 0) * (slide.clientWidth - 88); slide.classList.remove("back"); slide.setPointerCapture(e.pointerId); });
  slide.addEventListener("pointermove", e => { if (!drag) return; setP(Math.max(0, Math.min(1, (e.clientX - x0) / (slide.clientWidth - 88)))); });
  const end = () => { if (!drag) return; drag = false; if ((parseFloat(slide.style.getPropertyValue("--p")) || 0) > .9) { setP(1); enterQr(); } else resetSlide(); };
  slide.addEventListener("pointerup", end); slide.addEventListener("pointercancel", () => { drag = false; resetSlide(); });
  slide.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") { e.preventDefault(); setP(1); enterQr(); } });
})();

/* ===== 加到主畫面：Android／電腦 Chrome 用安裝提示；iPhone 只能教他按分享 → 加入主畫面 ===== */
const standalone = () => matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone === true;
let installEvt = null;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; $("#installBtn").hidden = standalone(); });
addEventListener("appinstalled", () => { $("#installBtn").hidden = true; installEvt = null; toast("裝好了，從主畫面打開"); });
if (isIOS && !standalone()) { $("#installBtn").hidden = false; $("#installTxt").textContent = "Safari 下方「分享」→「加入主畫面」，開起來就是全螢幕"; }
$("#installBtn").addEventListener("click", async () => {
  if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); if (r && r.outcome === "accepted") $("#installBtn").hidden = true; installEvt = null; return; }
  toast(isIOS ? "按 Safari 下方的「分享」→「加入主畫面」" : "用瀏覽器選單的「安裝」或「加到主畫面」", 4200);
});

/* ===== Q彈（DievE：「要有拉伸跟回彈動畫，物件也是」）=====
   1. 方塊、按鈕、分頁、勾選框：按下去 CSS 壓扁（:active），放開播一段拉伸回彈（橫豎交替、越來越小）。
   2. 頁面：在最上面往下拉、最下面往上拉，內容跟著被拉長，放手像橡皮筋彈回；最上面拉超過 90px 放手就重新整理。
   都用 scale／transform，減少動態效果時不做。 */
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const JELLY = ".row,.split-b,.tile[data-go],button.tile,.pill,.tab,.chip.who,.seg button";
function jelly(el, k = 1) {
  if (calm() || !el.animate) return;
  const s = (x, y) => ({ scale: `${1 + x * k} ${1 + y * k}` });
  el.animate([s(-.07, -.12), s(.06, -.04), s(-.03, .04), s(.015, -.015), s(0, 0)], { duration: 560, easing: "cubic-bezier(.25,.7,.3,1)" });
}
addEventListener("pointerup", e => { const el = e.target.closest && e.target.closest(JELLY); if (el && !el.disabled) jelly(el, el.matches(".tile,.row") ? .5 : 1); });
(() => {
  const app = $("#main"), ptr = $("#ptr"); let y0 = null, edge = 0, pull = 0, raf = 0;
  const atTop = () => scrollY <= 0, atBottom = () => innerHeight + scrollY >= document.documentElement.scrollHeight - 1;
  const set = v => { pull = v; app.style.setProperty("--pull", v.toFixed(1)); app.style.setProperty("--pull-a", Math.abs(v).toFixed(1)); app.style.setProperty("--po", v >= 0 ? "0%" : "100%"); ptr.style.setProperty("--pull", Math.max(0, v).toFixed(1)); };
  function back() {   /* 放手：阻尼彈簧回 0，會稍微彈過頭 */
    let v = pull, s = 0, last = 0; cancelAnimationFrame(raf);
    const step = t => { const dt = Math.min(.032, last ? (t - last) / 1000 : .016); last = t; s += (-v * 260 - s * 16) * dt; v += s * dt; set(v);
      if (Math.abs(v) < .3 && Math.abs(s) < 4) { set(0); return; } raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  }
  addEventListener("touchstart", e => { if (calm() || app.hidden || !$("#qrFull").hidden || e.touches.length > 1) return; if (e.target.closest(".slide,.seg.wide,.hold")) return;
    edge = atTop() ? 1 : atBottom() ? -1 : 0; y0 = edge ? e.touches[0].clientY : null; cancelAnimationFrame(raf); }, { passive: true });
  addEventListener("touchmove", e => { if (y0 == null) return; const d = e.touches[0].clientY - y0;
    if ((edge === 1 && d <= 0) || (edge === -1 && d >= 0)) { if (pull) set(0); return; }
    const r = Math.sign(d) * 160 * (1 - Math.exp(-Math.abs(d) / 260));   /* 越拉越緊 */
    set(r); if (e.cancelable) e.preventDefault(); }, { passive: false });
  const end = () => { if (y0 == null) return; y0 = null; if (pull > 90 && tab !== "qr") { ptr.classList.add("go"); load().then(ok => { if (ok) toast("已更新"); }).catch(() => {}).finally(() => ptr.classList.remove("go")); } if (pull) back(); };
  addEventListener("touchend", end); addEventListener("touchcancel", end);
})();

/* ===== 帳號選單 ===== */
function openSheet(el) { el.hidden = false; requestAnimationFrame(() => el.classList.add("on")); }
function closeSheet(el) { el.classList.remove("on"); setTimeout(() => { el.hidden = true; }, 220); }
$("#who").addEventListener("click", () => openSheet($("#acct")));
$("#acctNo").addEventListener("click", () => closeSheet($("#acct")));
$("#acct").addEventListener("click", e => { if (e.target.id === "acct") closeSheet($("#acct")); });

/* ===== 刪除：自製確認框 → 同一批刪切結書＋公開狀態（規則只准總管理員刪；成年那份沒有狀態文件，刪不存在的也沒關係） ===== */
let dlgDone = null;
function ask(ws) {
  $("#dlgT").textContent = `刪除 ${ws.length} 份切結書？`;
  const names = ws.slice(0, 6).map(w => w.name).join("、");
  $("#dlgList").textContent = ws.length > 6 ? `${names}⋯等 ${ws.length} 份` : names;
  openSheet($("#dlg")); $("#dlgNo").focus();
  return new Promise(r => { dlgDone = r; });
}
function closeDlg(v) { closeSheet($("#dlg")); if (dlgDone) { dlgDone(v); dlgDone = null; } }
$("#dlgNo").addEventListener("click", () => closeDlg(false));
$("#dlgYes").addEventListener("click", () => closeDlg(true));
$("#dlg").addEventListener("click", e => { if (e.target.id === "dlg") closeDlg(false); });
addEventListener("keydown", e => { if (e.key !== "Escape") return; if (!$("#dlg").hidden) closeDlg(false); else if (!$("#acct").hidden) closeSheet($("#acct")); else if (!$("#det").hidden) closeSheet($("#det")); });
async function remove(ids) {
  const ws = all.filter(w => ids.includes(w.id)); if (!ws.length) return;
  if (!await ask(ws)) return;
  try {
    for (let i = 0; i < ws.length; i += 200) {   /* 一批最多 500 筆寫入，每份 2 筆 */
      const b = writeBatch(db);
      ws.slice(i, i + 200).forEach(w => { b.delete(doc(db, "airparkWaivers", w.id)); b.delete(doc(db, "airparkWaiverStatus", w.id)); });
      await b.commit();
    }
    const gone = new Set(ws.map(w => w.id)); all = all.filter(w => !gone.has(w.id)); gone.forEach(id => sel.delete(id));
    render(); toast(`已刪除 ${ws.length} 份`);
  } catch (e) { toast(e && e.code === "permission-denied" ? "沒有刪除權限（規則還沒更新？）" : "刪除失敗，請再試一次"); }
}
$("#ckAll").addEventListener("click", () => { const list = shown(), on = !list.every(w => sel.has(w.id)); list.forEach(w => on ? sel.add(w.id) : sel.delete(w.id)); render(); });
$("#selClear").addEventListener("click", () => { sel.clear(); selMode = false; render(); });
$("#selDel").addEventListener("click", () => remove([...sel]));

/* ===== 匯出 Excel（CSV，UTF-8 BOM 讓 Excel 直接認中文；手機、學號用 ="…" 保留開頭的 0） ===== */
function csv() {
  const head = ["送出時間", "姓名", "手機", "出生日期", "未成年", "狀態", "緊急聯絡人", "緊急聯絡人關係／電話", "肖像同意", "法定代理人", "法定代理人關係／電話", "法定代理人簽名時間", "文件編號"];
  const cell = v => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const keep = v => v ? `="${String(v).replace(/"/g, '""')}"` : "";
  const rows = shown().map(w => [fmt(w.at), w.name, keep(w.phone), w.birth, w.minor ? "是" : "否", STATE_TXT[stateOf(w)], w.emgName, w.emgRel, w.photoConsent ? "同意" : "不同意", w.guardianName || "", w.guardianRel || "", fmt(w.gAt), w.id]);
  return "﻿" + [head, ...rows].map(r => r.map(cell).join(",")).join("\r\n");
}

/* ===== ZIP（不壓縮，PDF 本身已經是 JPEG） ===== */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)), dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate());
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), n = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
    h.setUint32(14, crc, true); h.setUint32(18, n, true); h.setUint32(22, n, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
    c.setUint32(16, crc, true); c.setUint32(20, n, true); c.setUint32(24, n, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + n;
  }
  const size = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "application/zip" });
}

/* ===== PDF ===== */
const pdfOf = async w => { await loadForm(); return WvPdf.pdf(w); };
$("#rows").addEventListener("click", e => {
  const r = e.target.closest("[data-open]"); if (!r) return; const w = all.find(x => x.id === r.dataset.open); if (!w) return;
  if (selMode) { sel.has(w.id) ? sel.delete(w.id) : sel.add(w.id); render(); return; }
  openDet(w);
});
$("#detPdf").addEventListener("click", async () => {
  const b = $("#detPdf"), w = all.find(x => x.id === detId); if (!w) return;
  b.disabled = true;
  try { download(await pdfOf(w), pdfName(w) + ".pdf"); }
  catch (_) { toast("PDF 產生失敗，請再試一次"); }
  finally { b.disabled = false; }
});
$("#zipBtn").addEventListener("click", async () => {
  const list = shown(); if (!list.length) return toast("沒有可以下載的切結書");
  const btn = $("#zipBtn"); btn.disabled = true;
  try {
    const files = [], used = new Set();
    for (let i = 0; i < list.length; i++) {
      toast(`產生 PDF ${i + 1}／${list.length}…`, 0);
      const w = list[i], base = pdfName(w);
      let name = base, k = 2; while (used.has(name)) name = `${base}_${k++}`; used.add(name);
      files.push({ name: name + ".pdf", data: new Uint8Array(await (await pdfOf(w)).arrayBuffer()) });
    }
    download(zip(files), `氣DAMN樂園切結書_全部_${ymd()}.zip`); toast(`已下載 ${files.length} 份`);
  } catch (_) { toast("產生失敗，請再試一次"); }
  finally { btn.disabled = false; }
});
$("#csvBtn").addEventListener("click", () => { const list = shown(); if (!list.length) return toast("沒有可以下載的切結書"); download(new Blob([csv()], { type: "text/csv;charset=utf-8" }), `氣DAMN樂園切結書總表_${ymd()}.csv`); });
$("#reBtn").addEventListener("click", async () => { if (await load()) toast("已更新"); });
$("#q").addEventListener("input", render);

/* ===== 登入 ===== */
const gateMsg = t => $("#gateMsg").textContent = t || "";
$("#inBtn").addEventListener("click", async () => {
  gateMsg(""); const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
  try { await signInWithPopup(auth, p); }
  catch (e) {
    if (e.code === "auth/popup-blocked") { try { await signInWithRedirect(auth, p); } catch (_) { gateMsg("登入失敗，請再試一次"); } }
    else if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") gateMsg("登入失敗，請再試一次");
  }
});
$("#outBtn").addEventListener("click", () => { closeSheet($("#acct")); signOut(auth); });
onAuthStateChanged(auth, async u => {
  if (!u) { $("#main").hidden = true; $("#who").hidden = true; $("#liveChip").hidden = true; $("#tabs").hidden = true; $("#selbar").hidden = true; $("#gate").hidden = false; poll(false); return; }
  $("#inBtn").disabled = true; gateMsg("確認權限中…");
  let ok = false;
  try { ok = await load(); } catch (_) { gateMsg("讀取失敗，請重新整理"); $("#inBtn").disabled = false; return; }
  $("#inBtn").disabled = false;
  if (!ok) { const m = u.email; await signOut(auth); gateMsg(`${m} 不是總管理員，請換帳號登入`); return; }
  gateMsg(""); $("#whoMail").textContent = u.email || ""; $("#acctMail").textContent = u.email || ""; $("#whoAv").textContent = (u.displayName || u.email || "?").trim().charAt(0).toUpperCase();
  $("#who").hidden = false; $("#liveChip").hidden = false; $("#gate").hidden = true; $("#main").hidden = false; $("#tabs").hidden = false;
  let t = "home"; try { t = localStorage.getItem(TAB_KEY) || "home"; } catch (_) {}
  go(t); poll(true);
  let q = null; try { q = localStorage.getItem(QR_KEY); } catch (_) {}
  if (q) enterQr();   /* 平板重新整理後回到 QR 畫面 */
  loadForm().catch(() => {});
});
