/* 產生文件庫的單檔預覽：node tools/build-files-preview.js [輸出路徑]（預設 docs/預覽/文件庫.html，.gitignore 不進 repo）
   不需要安裝任何套件。files/ 的 HTML、CSS、畫面程式原樣內嵌；資料層 files-fs.js 換成記憶體裡的假資料（不連 Firebase、不登入），
   身分是「預覽」：權益部部長＋會長室編輯者（看得到每一種按鈕）。重新整理就回到原本的假資料。
   產生後檢查：不能有 http(s) 的外部資源載入（字型除外）、不能出現 Firebase 設定的字樣。 */
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, "docs", "預覽", "文件庫.html");
const rd = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const fail = m => { console.error("沒有產生：" + m); process.exit(1); };
const js = s => s.replace(/<\/script/gi, "<\\/script");

let cfg = rd("dept/config.js").replace(/firebase:\s*\{[^}]*\}/, "firebase: null");
if (/apiKey/.test(cfg)) fail("dept/config.js 的 firebase 設定沒有拿掉");

const D = (n, o) => ({ id: "p" + n, note: "", versions: [], finalV: 0, rev: 1, vis: "all", ...o });
const V = (label, day, note = "") => ({ url: "https://example.com/" + encodeURIComponent(label), label, note, at: Date.parse(day + "T12:00:00+08:00"), by: "u1" });
const seed = [
  D(1, { title: "第六次行政會議資料", cat: "meeting", deptId: "secretariat", year: "115", date: "2026-12-08", versions: [V("第一版", "2026-12-06"), V("第二版", "2026-12-08", "補上財務部週報")], finalV: 2 }),
  D(2, { title: "第五次行政會議資料", cat: "meeting", deptId: "secretariat", year: "115", date: "2026-12-01", versions: [V("第一版", "2026-12-01")], finalV: 1 }),
  D(3, { title: "學生會法規彙編", cat: "rules", deptId: "org", year: "115", date: "2026-12-03", versions: [V("初版", "2026-10-02"), V("二版", "2026-12-03", "第十二條修正")], finalV: 2 }),
  D(4, { title: "會內迎新活動企劃書", cat: "plan", deptId: "events", year: "115", date: "2026-12-01", versions: [V("第一版", "2026-12-01")] }),
  D(5, { title: "場地贊助合作效益說明", cat: "contract", deptId: "pr", year: "115", date: "2026-12-10", vis: "dept", versions: [V("第一版", "2026-12-10")] }),
  D(6, { title: "設計師簽約契約書", cat: "contract", deptId: "president", year: "115", date: "2026-12-10", vis: "lead", versions: [V("簽約版", "2026-12-10")], finalV: 1 }),
  D(7, { title: "選課輔助介面提案", cat: "plan", deptId: "rights", year: "115", date: "2026-12-14", note: "給課務組與註冊組的版本", versions: [V("第三版", "2026-12-10"), V("第五版", "2026-12-13"), V("第六版", "2026-12-14", "加回政大比較")], finalV: 3 }),
  D(8, { title: "學生權利問卷結果", cat: "other", deptId: "rights", year: "115", date: "2026-12-01", vis: "dept", versions: [V("第一版", "2026-12-01")] }),
  D(9, { title: "社團評鑑流程", cat: "letter", deptId: "affairs", year: "115", date: "2026-12-06", versions: [V("第一版", "2026-12-06")] }),
  D(10, { title: "上學期財務結算", cat: "finance", deptId: "finance", year: "114", date: "2026-07-20", vis: "dept", versions: [V("結算", "2026-07-20")], finalV: 1 }),
  D(11, { title: "第 26 屆交接清單", cat: "handover", deptId: "org", year: "114", date: "2026-06-28", versions: [V("第一版", "2026-06-28")], finalV: 1 }),
  D(12, { title: "學生會識別素材庫", cat: "design", deptId: "marketing", year: "115", date: "2026-12-11", versions: [V("第一版", "2026-12-11")] }),
];
const mock = `/* 預覽專用：記憶體裡的假資料（正式網站是 files-fs.js） */
(()=>{const roles={super:false,depts:{rights:"admin",president:"editor"}},user={uid:"u1",name:"預覽"};
let list=${JSON.stringify(seed)};let n=100;const wait=()=>new Promise(r=>setTimeout(r,250));
const clone=x=>JSON.parse(JSON.stringify(x));
window.LibStore={start(cb){setTimeout(()=>cb({user,roles}),50)},async signIn(){return ""},
  async list(){await wait();return clone(list)},async names(){return {u1:"預覽"}},
  async create(o){await wait();const id="p"+(++n);list.push({id,...clone(o),versions:o.versions.map(v=>({...v,at:Date.now(),by:"u1"})),finalV:0,rev:1});return id},
  async update(id,p,rev){await wait();const f=list.find(x=>x.id===id);if(!f||f.rev!==rev)throw Object.assign(new Error("conflict"),{code:"conflict"});
    const nx=clone(p);if(nx.versions){const v=nx.versions[nx.versions.length-1];nx.versions=[...f.versions,{...v,at:Date.now(),by:"u1"}]}Object.assign(f,nx,{rev:rev+1})},
  async remove(id){await wait();list=list.filter(x=>x.id!==id)}};
dispatchEvent(new Event("lib-store-ready"))})();`;

let html = rd("files/index.html");
const tag = s => `<script>${js(s)}</script>`;
html = html
  .replace(/<title>[^<]*<\/title>/, '<title>文件庫預覽</title>\n<meta name="claude:search" content="學生會文件庫的預覽：一頁文件目錄，可以搜尋、依分類、部門、學年篩選，打開文件看版本與定稿，也能試新增、編輯、加版本。用的是假資料，重新整理就回到原樣。">')
  .replace(/<script src="\.\.\/core\/js\/theme\.js"><\/script>/, () => tag(rd("core/js/theme.js")))
  .replace(/<link rel="icon"[^>]*>\n/, "")
  .replace(/<link rel="preconnect" href="https:\/\/firestore[^>]*>\n/, "")
  .replace(/<link rel="stylesheet" href="\.\.\/core\/theme\.css">/, () => `<style>${rd("core/theme.css")}</style>`)
  .replace(/<link rel="stylesheet" href="files\.css">/, () => `<style>${rd("files/files.css")}</style>`)
  .replace(/<a class="rbtn" id="libHome" href="\.\.\/home\.html"/, '<a class="rbtn" id="libHome" href="#"')
  .replace(/<script src="\.\.\/dept\/config\.js"><\/script>/, () => tag(cfg))
  .replace(/<script src="\.\.\/core\/js\/icons\.js"><\/script>/, () => tag(rd("core/js/icons.js")))
  .replace(/<script src="files\.js"><\/script>/, () => tag(rd("files/files.js")))
  .replace(/<script type="module" src="files-fs\.js"><\/script>/, () => tag(mock));
if (/<(?:script|link)[^>]+(?:src|href)="(?!https:\/\/fonts\.)[^"#]+"/.test(html)) fail("還有沒內嵌的檔案");
if (/apiKey|firebaseapp|gstatic\.com\/firebasejs/.test(html)) fail("出現 Firebase 的字樣");
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log("已產生 " + path.relative(ROOT, OUT) + "（" + Math.round(html.length / 1024) + " KB）");
