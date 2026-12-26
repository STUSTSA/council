/* agmerge1：會議資料多人同時編輯的合併（core/js/meeting.js 的 agMerge3、agBase），三台裝置亂數操作幾千輪（2026-12-27）。不用瀏覽器、不用模擬器、不用開網站，約 1 秒：node tools/tests/agmerge1.js
   每一輪隨機：打字、清空、部門更新週報、重讀部門資料、儲存、收到別人存的、按「刷新」。檢查：
   手打的不會被自動文字或別人舊的蓋掉、剛打的存得進去、收到別人的時候自己正在打的還在、部門後來才交的週報存得進去、刷新換掉的存得進去、新週報不會換回舊的。
   換一組亂數：SEED=7。不過時印出最短的一串操作（type 打字、clear 清空、week 部門更新、load 重讀、save 儲存、snap 收到別人的、pull 刷新；數字是哪一台、字母是哪個部門） */
const fs=require('fs'),src=fs.readFileSync(require('path').join(__dirname,'../../core/js/meeting.js'),'utf8');
const fn=n=>{const i=src.indexOf(`\nfunction ${n}(`);let k=src.indexOf('{',src.indexOf(')',i)),d=0;for(;;k++){if(src[k]==='{')d++;if(src[k]==='}'&&!--d)return src.slice(i,k+1)}};
const M=new Function(`const sortKeys=v=>v&&typeof v==="object"?Array.isArray(v)?v.map(sortKeys):Object.keys(v).sort().reduce((o,k)=>(o[k]=sortKeys(v[k]),o),{}):v,
  agCopy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v)),nowStr=d=>String(+d).padStart(9,"0"),agKeep=i=>!!String(i.text||"").trim();let MT={at:0};
  ${fn('agMerge3')}${fn('agBase')};return {agMerge3,agBase,mt:x=>{MT=x}}`)();
let seed=+process.env.SEED||1;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff,pick=a=>a[Math.floor(rnd()*a.length)];
const D=['a','b','c'],J=JSON.stringify,cp=v=>v===undefined?undefined:JSON.parse(J(v)),at=(o,d)=>o&&o.items.find(x=>x.dept===d),hand=x=>!!x&&!!x.text&&!x.auto,bad={};let saves=0;
for(let run=0;run<4000;run++){
  let t=1,S=null,n=0;const W={a:0,b:0,c:0},C=[0,1,2].map(i=>({i,mt:{at:0,w:{}}})),log=[];
  const hit=(k,x)=>(bad[k]=bad[k]||[]).push(log.join(' ')+'：'+x);
  const fill=c=>D.forEach(d=>{let x=at(c.doc,d);if(!x)c.doc.items.push(x={dept:d,text:''});const v=c.mt.w[d];if((x.auto||!x.text)&&v){x.text='W'+d+v;x.auto=true}});   /* 同 agFill */
  const load=c=>{c.mt={at:++t,w:{...W}};fill(c)};
  const save=c=>{M.mt(c.mt);const a=cp(c.doc),b=c.base,p0=cp(S);a.at=String(++t).padStart(9,'0');S=cp(S?M.agMerge3(M.agBase(b,a,S),a,S):a);saves++;
    D.forEach(d=>{const p=at(p0,d),q=at(S,d),m=at(a,d),w=`第 ${c.i} 台 ${d} ${p?p.text||'空':'沒有'}→${q?q.text||'空':'沒有'}`;
      if(!q)return hit('整段不見',w);
      if(hand(p)&&!hand(q)&&!c.pulled[d]&&c.typed[d]!=='')hit('手打的被自動文字蓋掉',w);
      if(hand(p)&&hand(q)&&p.text!==q.text&&c.typed[d]!==q.text)hit('手打的換成別人舊的',w);
      if(p&&p.auto&&q.auto&&+q.text.slice(2)<+p.text.slice(2))hit('新週報換回舊的',w);
      if(p&&!p.text&&m.auto&&!q.text&&J(p)===J(at(b,d)))hit('部門後來才交的沒存進去',w);
      if(c.pulled[d]&&m.auto&&q.text!==m.text&&J(p)===J(at(b,d)))hit('刷新換掉的沒存進去',w);
      if(c.typed[d]&&m.text===c.typed[d]&&(q.text!==m.text||q.auto))hit('剛打的沒存進去',w)});
    c.base=cp(S);c.doc=cp(S);c.typed={};c.pulled={};fill(c)};
  const snap=c=>{if(!S||J(S)===J(c.base))return;M.mt(c.mt);c.doc=M.agMerge3(M.agBase(c.base,c.doc,S),c.doc,S);c.base=cp(S);fill(c);
    D.forEach(d=>c.typed[d]&&at(c.doc,d).text!==c.typed[d]&&hit('收到別人的，自己正在打的不見',`第 ${c.i} 台 ${d}`))};
  C.forEach(c=>{c.doc={items:[]};c.typed={};c.pulled={};load(c);c.base=cp(c.doc)});
  for(let k=0;k<14;k++){
    const c=pick(C),d=pick(D),op=pick(['type','type','week','week','load','save','save','snap','snap','pull','clear']);log.push(op+c.i+(/type|week|pull|clear/.test(op)?d:''));const x=at(c.doc,d);
    if(op==='week')W[d]++;
    else if(op==='type'||op==='clear'){x.text=c.typed[d]=op==='type'?'H'+(++n):'';delete x.auto;c.pulled[d]=false}
    else if(op==='load')load(c);else if(op==='save')save(c);else if(op==='snap')snap(c);
    else{load(c);const y=at(c.doc,d),v=c.mt.w[d];if(v&&y.text!=='W'+d+v){y.text='W'+d+v;y.auto=true;c.pulled[d]=true;delete c.typed[d];save(c)}}
    if(rnd()<.5)C.forEach(x=>x!==c&&snap(x))}
}
const ks=Object.keys(bad);for(const k of ks)console.log(`失敗 ${k}：${bad[k].length} 次，最短的一串 ${bad[k].sort((a,b)=>a.length-b.length)[0]}`);
console.log(ks.length?`\n${ks.length} 種失敗`:`通過 三台亂做、存了 ${saves} 次，字都在`);process.exit(ks.length?1:0);
