/* agmerge1：會議資料多人同時編輯的合併（core/js/meeting.js 的 agMerge3、agBase），三台裝置亂數操作幾千輪（2026-12-27）。不用瀏覽器、不用模擬器、不用開網站，約 8 秒：node tools/tests/agmerge1.js
   每一輪隨機：打字、清空、部門更新週報、重讀部門資料、儲存、收到別人存的、按「刷新」。檢查：
   手打的不會被自動文字或別人舊的蓋掉、剛打的存得進去、收到別人的時候自己正在打的還在、部門後來才交的週報存得進去、刷新換掉的存得進去、新週報不會換回舊的。
   第二段直接跑 meeting.js 的 agSaveDoc、agSave、agRemote、agCatch、agMeet：一次存檔拆成送出、伺服器寫好、收到回覆（或斷線），監聽可以晚到、可以跳過中間幾版。
   檢查：不是自己動手的時候，畫面上人打的字只能換成伺服器上更新的，不會退回舊的；每一台最後打的都寫進過伺服器；全部跑完後三台的畫面跟伺服器一樣。
   換一組亂數：SEED=7。不過時印出最短的一串操作（type 打字、clear 清空、week 部門更新、load 重讀、save 儲存、snap 收到別人的、pull 刷新；第二段：timer 自動存、net 伺服器做好、reply 收到回覆、lost 斷線、skip 監聽跳過中間幾版；數字是哪一台、字母是哪個部門、t 是會議名稱、m 是主席） */
const fs=require('fs'),src=fs.readFileSync(require('path').join(__dirname,'../../core/js/meeting.js'),'utf8');
const fn=(n,pre='')=>{const i=src.indexOf(`\n${pre}function ${n}(`);let k=src.indexOf('{',src.indexOf(')',i)),d=0;for(;;k++){if(src[k]==='{')d++;if(src[k]==='}'&&!--d)return src.slice(i,k+1)}};
const M=new Function(`const sortKeys=v=>v&&typeof v==="object"?Array.isArray(v)?v.map(sortKeys):Object.keys(v).sort().reduce((o,k)=>(o[k]=sortKeys(v[k]),o),{}):v,
  agCopy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v)),nowStr=d=>String(Math.floor(+d/60000)).padStart(9,"0"),agWritten=i=>!!String(i.text||"").trim();let MT={at:0};
  ${fn('agMerge3')}${fn('agBase')};return {agMerge3,agBase,mt:x=>{MT=x}}`)();
let seed=+process.env.SEED||1;const rnd=()=>{seed=seed+0x6D2B79F5|0;let z=Math.imul(seed^seed>>>15,1|seed);z=z+Math.imul(z^z>>>7,61|z)^z;return ((z^z>>>14)>>>0)/4294967296},pick=a=>a[Math.floor(rnd()*a.length)];
const D=['a','b','c'],J=JSON.stringify,cp=v=>v===undefined?undefined:JSON.parse(J(v)),nowS=t=>String(Math.floor(t/60000)).padStart(9,'0'),at=(o,d)=>o&&o.items.find(x=>x.dept===d),hand=x=>!!x&&!!x.text&&!x.auto,bad={};let saves=0;
for(let run=0;run<4000;run++){
  let t=60000,S=null,n=0;const W={a:0,b:0,c:0},C=[0,1,2].map(i=>({i,mt:{at:0,w:{}}})),log=[];
  const hit=(k,x)=>(bad[k]=bad[k]||[]).push(log.join(' ')+'：'+x);
  const fill=c=>D.forEach(d=>{let x=at(c.doc,d);if(!x)c.doc.items.push(x={dept:d,text:''});const v=c.mt.w[d];if((x.auto||!x.text)&&v){x.text='W'+d+v;x.auto=true}});   /* 同 agFill */
  const load=c=>{c.mt={at:t+=60000,w:{...W}};fill(c)};
  const save=c=>{M.mt(c.mt);const a=cp(c.doc),b=c.base,p0=cp(S);a.at=nowS(t+=60000);S=cp(S?M.agMerge3(M.agBase(b,a,S),a,S):a);saves++;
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
/* 第二段：拿 meeting.js 真的存檔與監聽那幾支函式來跑，每台各一份狀態；伺服器寫好、收到回覆、監聽送到、計時器到了都由這裡一步一步放行 */
const line=n=>src.match(new RegExp(`\\nconst ${n}=.*`))[0],DAY='2026-12-30',tick=()=>new Promise(r=>setImmediate(r)),DT=[...D,'t','m'],tx=(o,d)=>(d==='t'?o&&o.title:d==='m'?o&&o.chair:(at(o,d)||{}).text)||'';   /* t＝會議名稱；m＝主席（沒填過的存檔時記成會長，AG.boss） */
const mk=new Function('H',`const {D,AG,state}=H,sortKeys=v=>v&&typeof v==="object"?Array.isArray(v)?v.map(sortKeys):Object.keys(v).sort().reduce((o,k)=>(o[k]=sortKeys(v[k]),o),{}):v,
  fsMode=()=>true,ensureLogin=async()=>true,mtWho=()=>H.name,uid=()=>H.name,agPrev=()=>null,nowStr=H.now,busyRun=f=>f(),CFG={},MT=H.mt,agEvs=()=>[],mtLag=()=>false,agWeekOf=d=>H.mt.w[d]?{text:"W"+d+H.mt.w[d],date:"${DAY}"}:null,
  agItems=()=>D.map(d=>({dept:d,name:d})),today=()=>H.live?"${DAY}":"2027-01-09",performance={now:()=>H.clock},console={error(){}},setTimeout=H.timer,clearTimeout=H.clear,storeFsGet=async()=>({dropDept(){}}),storeWriteGet=async()=>H;
  function toast(){} function render(){} function agStatus(){} function agAgain(){} function agLand(){} function renderAgenda(){agFill()}
  ${['agSaved','AG_PRES','agWritten','agKeep','agPresOn','agLive','agChair','agPin','agCut','agCopy','agJ','agPut','agHand','agLanded','agAhead'].map(line).join('')}
  ${['agFill','agChanged','agDone','agRemote','agMeet','agMerge3','agBase'].map(n=>fn(n)).join('')}${['agSaveDoc','agSave','agCatch'].map(n=>fn(n,'async ')).join('')}
  return {agSaveDoc,agRemote,agChanged,agFill}`);
(async()=>{
for(let run=0;run<8000;run++){
  let t=6e7,S=null,n=0,seq=0,lost=false;const live=rnd()<.6,W={a:0,b:0,c:0},log=['真的函式',live?'今天':'過去'],seen={},over=(k,x)=>(bad[k]=bad[k]||[]).push(log.join(' ')+'：'+x);   /* seen：每段字第一次、最後一次是第幾次寫進伺服器的 */
  if(rnd()<.8)S={date:DAY,id:'s',title:'行政會議',at:nowS(0),items:D.filter(()=>rnd()<.7).map(d=>({dept:d,text:rnd()<.4?'H'+(++n):''}))};
  (S?S.items:[]).forEach(i=>i.text&&(seen[i.dept+i.text]=[0,0]));
  const C=[0,1,2].map(i=>{const c={i,clock:0,q:[],tm:null,net:[],last:{},typed:{},sent:{},D,name:'台'+i,live,mt:{at:t,w:rnd()<.7?{...W}:{}},state:{agendas:S?[cp(S)]:[]},AG:{doc:S?cp(S):{date:DAY,title:'行政會議',items:[]},past:[],seen:'',ahead:'',t:0,boss:rnd()<.8?'會長':''},now:d=>nowS(d?+d:t+=6e4),
      timer:(f,ms)=>ms?(c.tm=f,++seq):(c.zero=f,0),clear:()=>{c.tm=null},
      saveAgenda:(_,d,a,merge)=>new Promise((ok,no)=>{c.sent={...c.typed};c.typed={};c.net.push({k:'save',go:()=>{const p=S;S=cp(S?merge(cp(S)):a);const m=++seq;DT.forEach(d=>{const q=tx(S,d),o=tx(p,d);if(q===o)return;if(o[0]==='H'&&!c.sent[d])over('伺服器上別人寫的不見',`第 ${i} 台 ${d} ${o}→${q||'空'}`);if(q)seen[d+q]=[(seen[d+q]||[m])[0],m]});C.forEach(x=>x.q.push(cp(S)));return cp(S)},ok,no})}),
      readAgenda:()=>new Promise((ok,no)=>c.net.push({k:'read',go:()=>cp(S),ok,no}))};
    c.AG.base=cp(c.AG.doc);c.f=mk(c);c.f.agFill();return c});
  const look=c=>DT.map(d=>tx(c.AG.doc,d)),
    same=(c,was,k)=>DT.forEach((d,i)=>{const now=tx(c.AG.doc,d),w=was[i];if(w[0]!=='H'||now===w)return;   /* 不是自己動手的時候：人打的字只能換成伺服器上更新的 */
      if(!(d+w in seen)?c.last[d]===w:now&&now[0]==='H'&&seen[d+now][1]<seen[d+w][0])over(k,`第 ${c.i} 台 ${d} ${w}→${now||'空'}`)});
  const fit=(c,k)=>DT.forEach(d=>{const q=tx(S,d),now=tx(c.AG.doc,d);if((q[0]==='H'||now[0]==='H')&&q!==now)over(k,`第 ${c.i} 台 ${d} 伺服器 ${q||'空'} 畫面 ${now||'空'}`)});
  const step={save:c=>{c.f.agSaveDoc(true)},timer:c=>{const f=c.tm;c.tm=null;f()},   /* 計時器到了 */
    net:c=>{const x=c.net[0];x.r=x.go()},reply:c=>{const x=c.net.shift();x.ok(x.r)},   /* 伺服器做好；這台收到 */
    lost:c=>{lost=true;const x=c.net.shift();if(x.k==='save')c.typed={...c.sent,...c.typed};x.no(new Error('斷線'))},
    snap:c=>c.f.agRemote({agenda:cp(c.q.shift())}),skip:c=>{c.q=c.q.slice(-1)}};   /* 監聽送到；監聽跳過中間幾版 */
  const act=async(op,c)=>{const was=look(c);log.push(op+c.i);step[op](c);await tick();if(c.zero){const f=c.zero;c.zero=null;f();await tick()}same(c,was,{reply:'收到存檔結果後退回舊的',snap:'監聽送來後退回舊的'}[op]||op+' 之後退回舊的')};
  const can=c=>[...!c.tm&&c.AG.mod&&!c.AG.busy&&(c.AG.doc.id||look(c).slice(0,3).some(Boolean))?['save']:[],...c.tm?['timer','timer']:[],...c.net.length?c.net[0].r!==undefined?['reply','reply','reply','lost']:['net','net','net','lost']:[],...c.q.length?['snap','snap',...c.q.length>1?['skip']:[]]:[]];
  for(let k=0;k<22;k++){const c=pick(C),op=pick(['type','type','week','load','clear',...can(c),...can(c)]),d=pick(op==='type'?DT:D),x=at(c.AG.doc,d);t+=pick([1000,5000,40000,200000]);
    if(op==='week')W[d]++;else if(op==='load')c.mt.at=t,c.mt.w={...W},c.f.agFill();
    else if(op==='type'||op==='clear'){const v=op==='type'?'H'+(++n):'';if(d==='t')c.AG.doc.title=v;else if(d==='m')c.AG.doc.chair=v;else{x.text=v;delete x.auto}c.last[d]=v;c.typed[d]=1;c.f.agChanged()}
    else{await act(op,c);continue}
    log.push(op+c.i+(op==='load'?'':d))}
  for(let z=0;z<2;z++){log.push('｜');for(let k=0;k<200;k++){const c=pick(C.filter(c=>can(c).length));if(!c)break;await act(pick(can(c).filter(x=>x!=='lost'&&x!=='skip')),c)}if(!z&&S)C.forEach(c=>{if(!lost)fit(c,'一直沒斷過線，畫面卻跟伺服器不一樣');c.clock=6e4;c.q.push(cp(S))})}   /* 最後都連得上：全部跑完；中途斷過線的，等每分鐘一次的「誰在編輯」帶來的那一次才跟上 */
  if(S&&S.chair==='會長'&&C.some(c=>c.last.m))over('填過的主席被會長蓋掉',J(C.map(c=>c.last.m)));   /* 有人填過，最後不會是預設的 */
  if(!S)continue;   /* 每一段都清空、沒有存過：沒有東西可以存 */
  C.forEach(c=>{fit(c,'最後畫面跟伺服器不一樣');DT.forEach(d=>{const w=c.last[d];
      if(w&&!(d+w in seen))over('打的字沒有存進去',`第 ${c.i} 台 ${d} ${w}`);});
    if(c.AG.busy||c.AG.mod&&can(c).length)over('一直沒存完',`第 ${c.i} 台`)});
}
const ks=Object.keys(bad);for(const k of ks)console.log(`失敗 ${k}：${bad[k].length} 次，最短的一串 ${bad[k].sort((a,b)=>a.length-b.length)[0]}`);
console.log(ks.length?`\n${ks.length} 種失敗`:`通過 三台亂做一萬兩千輪，字都在`);process.exit(ks.length?1:0);})();
