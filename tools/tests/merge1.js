/* merge1：多人同時改的合併（core/js/store-merge.js，純函式，不用模擬器）。node tools/tests/merge1.js
   前面是一條一條講得出來的情況；後面用亂數各改各的跑幾千次，看有沒有哪邊的字、哪一行、哪個時間不見。 */
const path=require('path'),SM=require(path.join(__dirname,'../../core/js/store-map.js')),M=require(path.join(__dirname,'../../core/js/store-merge.js'));
let good=0,fail=0;const ok=(c,m)=>{console.log((c?'通過 ':'失敗 ')+m);c?good++:fail++};
const cp=v=>JSON.parse(JSON.stringify(v)),J=JSON.stringify;
const fix=e=>{e.desc=SM.descOf(e.blocks);return e};
const card=(id,o={})=>fix({id,name:'卡'+id,desc:'',blocks:[{id:'L0',text:'第一行',check:null,timeId:null},{id:'L1',text:'第二行',check:false,timeId:null}],issueId:null,staff:[],labels:[],links:[],report:false,times:[],createdAt:'2026-12-01 10:00',doneAt:null,round:1,touched:['2026-12-01'],touchedAt:'2026-12-01T10:00',...o});
const st=(events,o={})=>({id:'b',schemaVersion:14,title:'部',range:{start:'2026-08',end:'2027-07'},reportBase:null,docs:[],follows:[],members:[],labels:[],issues:[],weeks:[],events,...o});
/* A 改成 L、B 之後併起來 */
const go=(A,l,b)=>{const L=cp(A),B=cp(A);l(L);b(B);const k=[J(A),J(L),J(B)],r=M.merge(A,L,B);if(J([J(A),J(L),J(B)])!==J(k))ok(false,'併的時候動到原本的資料');return r};
const ev=(s,id)=>s.events.find(e=>e.id===id),txt=(s,id)=>ev(s,id).blocks.map(b=>b.text+(b.check===true?'✓':b.check===false?'□':'')).join('/');
const A=st([card('a'),card('b'),card('c')]);
const set=(id,i,o)=>s=>{Object.assign(ev(s,id).blocks[i],o);fix(ev(s,id))};

{const r=go(A,set('a',0,{text:'甲'}),set('b',0,{text:'乙'}));ok(txt(r.state,'a')==='甲/第二行□'&&txt(r.state,'b')==='乙/第二行□'&&!r.clash.size&&!r.both.length,'各改一張：兩邊都在')}
{const r=go(A,set('a',0,{text:'甲'}),set('a',1,{check:true}));ok(txt(r.state,'a')==='甲/第二行✓'&&r.both[0]==='events/a','同一張、不同行：兩邊都在')}
{const r=go(A,set('a',0,{text:'第一行甲'}),set('a',0,{text:'乙寫的'}));ok(txt(r.state,'a')==='乙寫的/第一行甲/第二行□'&&r.twin===1,'同一行兩邊都改：兩行都留著（'+txt(r.state,'a')+'）');
  const r2=M.merge(A,r.state,(()=>{const b=cp(A);set('a',0,{text:'乙寫的'})(b);return b})());ok(txt(r2.state,'a')===txt(r.state,'a'),'同一次修改再併一次：不會再多一行')}
{const r=go(A,set('a',0,{text:'第一行，加長'}),set('a',0,{text:'第一行，加長了'}));ok(txt(r.state,'a')==='第一行，加長了/第二行□'&&!r.twin,'一邊的字包含另一邊：留長的那個')}
{const r=go(A,s=>{ev(s,'a').name='甲名'},s=>{ev(s,'a').name='乙名'});ok(r.clash.has('events/a')&&ev(r.state,'a').name==='乙名','名稱兩邊改成不一樣：併不起來，問人')}
{const r=go(A,s=>{ev(s,'a').name='甲名'},s=>{s.events=s.events.filter(e=>e.id!=='a')});ok(r.clash.get('events/a').gone&&!ev(r.state,'a'),'我在改、別人刪掉：問人')}
{const r=go(A,s=>{s.events=s.events.filter(e=>e.id!=='a')},set('a',0,{text:'乙'}));ok(r.back[0]==='events/a'&&txt(r.state,'a').startsWith('乙'),'我刪掉、別人剛改過：放回來')}
{const r=go(A,s=>{s.events=s.events.filter(e=>e.id!=='a')},set('b',0,{text:'乙'}));ok(!ev(r.state,'a')&&!r.back.length,'我刪掉、別人改別張：照刪')}
{const r=go(A,s=>{ev(s,'a').doneAt='2026-12-27'},set('a',0,{text:'乙'}));ok(ev(r.state,'a').doneAt&&txt(r.state,'a').startsWith('乙'),'我完成、別人改內容：完成了、內容也在')}
{const r=go(A,s=>{s.events.push(card('n1'))},s=>{s.events.push(card('n2'))});ok(r.state.events.map(e=>e.id).join()==='a,b,c,n2,n1','各新增一張：都在，先存的在前')}
{const r=go(A,s=>{s.events.unshift(s.events.pop())},s=>{s.events.push(card('n2'));set('a',0,{text:'乙'})(s)});ok(r.state.events.map(e=>e.id).join()==='c,a,b,n2'&&txt(r.state,'a').startsWith('乙'),'我換順序、別人新增與修改：都在')}
{const T=(id,t,o)=>s=>{const e=ev(s,id);e.times.push({id:t,label:t,start:'2026-12-30',end:'',place:'',toIssue:false,...o});e.blocks.push({id:'b'+t,text:'',check:false,timeId:t});fix(e)};
  let r=go(A,T('a','t1'),T('a','t2'));ok(ev(r.state,'a').times.length===2&&ev(r.state,'a').blocks.filter(b=>b.timeId).length===2,'同一張各加一個時間：兩個都在');
  const A2=cp(A);T('a','t1')(A2);r=go(A2,s=>{const e=ev(s,'a');e.times=[];e.blocks.pop();fix(e)},s=>{ev(s,'a').times[0].place='會議室'});ok(ev(r.state,'a').times.length===1&&ev(r.state,'a').blocks.some(b=>b.timeId==='t1'),'我刪掉時間、別人剛改了地點：留著，而且還掛在那一行');
  r=go(A2,s=>{const e=ev(s,'a');e.times=[];e.blocks.pop();fix(e)},set('a',0,{text:'乙'}));ok(!ev(r.state,'a').times.length&&ev(r.state,'a').blocks.length===2,'我刪掉時間、別人改別行：時間刪掉');
  r=go(A2,s=>{ev(s,'a').times[0].start='2026-12-31'},s=>{ev(s,'a').times[0].place='會議室'});ok(ev(r.state,'a').times[0].start==='2026-12-31'&&ev(r.state,'a').times[0].place==='會議室','同一個時間，一邊改日期一邊改地點：都在');
  r=go(A2,s=>{ev(s,'a').times[0].start='2026-12-31'},s=>{ev(s,'a').times[0].start='2027-01-02'});ok(r.clash.has('events/a'),'同一個時間改成不同日期：問人')}
{const r=go(A,set('a',0,{check:false}),set('a',0,{text:'乙'}));ok(txt(r.state,'a')==='乙□/第二行□','一邊改成核取行、一邊改字：都在')}
{const r=go(A,s=>{ev(s,'a').staff=['x'];ev(s,'a').labels=['p']},s=>{ev(s,'a').staff=['y']});ok(ev(r.state,'a').staff.join()==='y,x'&&ev(r.state,'a').labels.join()==='p','專員各加一個：都在')}
{const w={id:'wauto20261228',date:'2026-12-28',auto:true,text:'舊'},A3=st([card('a')],{weeks:[w]});
  let r=go(A3,s=>{s.weeks[0].text='我'},s=>{s.weeks[0].text='他'});ok(!r.clash.size&&r.state.weeks[0].text==='他','自動的每週報告兩邊都重排：不算衝突');
  r=go(st([]),s=>{s.weeks.push({...w,id:'wautoABC'})},s=>{s.weeks.push(w)});ok(r.state.weeks.length===1&&r.state.weeks[0].id===w.id,'同一週兩邊都建了報告：只留一份');
  r=go(st([],{weeks:[{id:'w1',date:'2026-12-21',text:'手寫'}]}),s=>{s.weeks[0].text='我'},s=>{s.weeks[0].text='他'});ok(r.clash.has('weeks/w1'),'手寫的週報兩邊都改：問人')}
{const i={id:'i1',title:'專案',tags:['一','二','三'],cur:0,start:'',end:'',note:'',staff:[],labels:[],links:[],markers:[],doneAt:null},A4=st([card('a'),card('b')],{issues:[i]}),mk=(id,e,t)=>({id,evId:e,tmId:t,text:id,date:'2026-12-30',at:50,pos:'down',stage:'一'}),I=r=>r.state.issues[0];
  let r=go(A4,s=>{s.issues[0].markers.push(mk('m1','a','t1'))},s=>{s.issues[0].markers.push(mk('m2','b','t2'))});ok(I(r).markers.length===2&&!r.clash.size,'兩張卡片寫進同一個議題：兩筆都在');
  r=go(A4,s=>{s.issues[0].cur=1},s=>{s.issues[0].tags=['零','一','二','三'];s.issues[0].cur=1});ok(I(r).tags[I(r).cur]==='二'&&!r.clash.size,'一邊往下一段、一邊前面插一段：段名對得上');
  r=go(A4,s=>{s.issues[0].cur=1},s=>{s.issues[0].cur=2});ok(r.clash.has('issues/i1'),'兩邊換到不同段：問人');
  r=go(A4,s=>{s.issues[0].tags[0]='起頭'},s=>{s.issues[0].note='備註'});ok(I(r).tags[0]==='起頭'&&I(r).note==='備註'&&I(r).cur===0,'一邊改段名、一邊寫備註：都在');
  const A5=cp(A4);A5.issues[0].markers.push(mk('m1','a','t1'));
  r=go(A5,s=>{s.events=s.events.filter(e=>e.id!=='a');delete s.issues[0].markers[0].evId;delete s.issues[0].markers[0].tmId},set('a',0,{text:'乙'}));ok(ev(r.state,'a')&&I(r).markers[0].evId==='a','刪不掉放回來的卡片：議題的紀錄還連著它');
  r=go(A5,s=>{s.issues=[]},s=>{s.issues[0].markers.push(mk('m2','b','t2'))});ok(!r.state.issues.length,'我刪議題、別人的卡片剛寫一筆進去：照刪')}
{const r=go(A,s=>{s.docs=[{id:'d1',name:'文件',url:'u'}]},s=>{s.title='新標題'});ok(r.state.docs.length===1&&r.state.title==='新標題','部門設定改不同欄：都在')}
{const r=go(A,s=>{s.title='我'},s=>{s.title='他'});ok(r.clash.has('settings/')&&r.state.title==='他','部門標題兩邊都改：問人')}

/* 打日期變成時間標記（2026-12-30，live.js 的 dtTurn）：同一行兩台轉出來的時間 ID 一樣。今天固定 2026-12-30（沒寫年份的日期要看今天） */
globalThis.today=()=>'2026-12-30';
{const A9=st([card('a',{blocks:[{id:'L0',text:'1/24 教育日',check:null,timeId:null},{id:'L1',text:'尾巴',check:null,timeId:null}]})]);
  const turn=(text,start='2027-01-24',o={})=>s=>{const e=ev(s,'a'),b=e.blocks[0];b.text=text;b.check=false;b.timeId='ta_L0';e.times.push({id:'ta_L0',label:text,start,end:'',place:'',toIssue:false,...o});fix(e)},tx=t=>set('a',0,{text:t});
  const see=r=>{const e=ev(r.state,'a');return (r.clash.size?'問人 ':'')+e.blocks.map(b=>{const t=b.timeId&&e.times.find(t=>t.id===b.timeId);return (t?t.start.slice(5)+'|'+(t.label===b.text?'':'名稱不同'):'')+b.text+(b.check===null?'':b.check?'✓':'□')}).join('/')+(e.times.length===e.blocks.filter(b=>b.timeId).length?'':' 多了時間')};
  const T=[[turn('教育日'),turn('教育日'),'01-24|教育日□/尾巴','兩邊都轉：一筆'],[turn('教育日'),s=>{},'01-24|教育日□/尾巴','只有我轉'],[s=>{},turn('教育日'),'01-24|教育日□/尾巴','只有別人轉'],
    [turn('教育日'),set('a',1,{text:'尾巴長'}),'01-24|教育日□/尾巴長','我轉、別人改別行'],
    [turn('教育日'),tx('1/25 教育日'),'01-25|教育日□/尾巴','我只是轉、別人改了那行字的日期：時間跟著改'],[tx('1/25 教育日'),turn('教育日'),'01-25|教育日□/尾巴','別人只是轉、我改了那行字的日期：時間跟著改'],[turn('教育日'),tx('取消了'),'取消了/尾巴','我只是轉、別人整行改成沒有日期的字：用別人的'],[tx('12/20 教育日'),turn('教育日'),'12/20 教育日/尾巴','別人只是轉、我改成過去的日期：留著當字'],
    [turn('教育日甲'),turn('教育日'),'01-24|教育日甲□/尾巴','都轉、只有我加字'],[turn('教育日'),turn('教育日乙','2027-01-25'),'01-25|教育日乙□/尾巴','都轉、只有別人改字改日期'],[turn('教育日甲乙'),turn('教育日甲'),'01-24|教育日甲乙□/尾巴','都轉、我接著打得比較長'],
    [turn('教育日甲'),turn('教育日乙'),'01-24|教育日乙□/2027/01/24 教育日甲/尾巴','都轉、都加字：兩邊都在，我的變回文字、寫著日期'],[turn('教育日甲','2027-01-26T14:00',{end:'2027-01-26T16:00'}),turn('教育日乙'),'01-26T14:00|教育日乙□/2027/01/26 14:00-16:00 教育日甲/尾巴','都轉、都加字、只有我改時間：時間用我的'],
    [turn('教育日甲'),tx('1/25 教育日乙'),'01-25|教育日乙□/2027/01/24 教育日甲/尾巴','我轉又加字、別人改字和日期：都在'],[tx('1/25 教育日甲'),turn('教育日乙'),'01-25|教育日乙□/1/25 教育日甲/尾巴','我改字和日期、別人轉又加字：都在']];
  T.forEach(([l,b,want,m])=>{const r=go(A9,l,b),g=see(r);ok(g===want,m+'（'+g+'）');const r2=M.merge(A9,r.state,(()=>{const x=cp(A9);b(x);return x})());ok(see(r2)===g,'　同一次修改再併一次：一樣')});
  /* 一欄一欄併（#431 驗收）：只有一邊改過的都留著，誰先存都一樣。原本＝那行字轉出來的樣子 */
  const full=r=>{const e=ev(r.state,'a');return see(r)+e.times.map(t=>` ${t.end?'到'+t.end.slice(5):''}${t.place?'在'+t.place:''}${t.toIssue?'進議題':''}`).join('').trimEnd()};
  [[turn('教育日','2027-01-24T14:30'),turn('教育日'),'01-24T14:30|教育日□/尾巴','一台轉又加時刻、一台只是轉'],[turn('教育日','2027-01-24',{place:'圖書館'}),turn('教育日'),'01-24|教育日□/尾巴 在圖書館','一台轉又填地點、一台只是轉'],
   [turn('教育日','2027-01-24T14:30'),tx('1/24 教育日活動'),'01-24T14:30|教育日活動□/尾巴','一台轉又加時刻、一台在同一行加字'],[turn('教育日','2027-01-24T14:30',{end:'2027-01-24T16:00',toIssue:true}),turn('教育日活動','2027-01-24',{place:'圖書館'}),'01-24T14:30|教育日活動□/尾巴 到01-24T16:00在圖書館進議題','兩台都轉、各改不同欄'],
   [turn('教育日'),s=>{const e=ev(s,'a');e.blocks.shift();fix(e)},'尾巴','一台刪掉那一行、一台只是轉：刪掉，沒有多出來的時間']]
   .forEach(([p,q,want,m])=>{for(const [l,b,w] of [[p,q,'我、別人'],[q,p,'別人、我']]){const g=full(go(A9,l,b));ok(g===want,`${m}（${w}）：${g}`)}});
  ok(full(go(A9,turn('教育日甲','2027-01-24',{place:'圖書館'}),turn('教育日乙')))==='01-24|教育日乙□/2027/01/24 教育日甲 · 圖書館/尾巴 在圖書館','兩台都轉都加字：多出來的那一行文字帶地點');
  ok(go(A9,turn('教育日','2027-01-25'),turn('教育日','2027-01-26')).clash.has('events/a')&&go(A9,turn('教育日','2027-01-25'),tx('1/26 教育日')).clash.has('events/a'),'兩邊改成不同的日期（寫在時間或字裡）：問人');
  /* 轉好存好以後：一台按「復原」（變回字），另一台動了那一行 */
  const B9=(()=>{const x=cp(A9);turn('教育日')(x);return x})(),back=(t='1/24 教育日')=>s=>{const e=ev(s,'a');Object.assign(e.blocks[0],{text:t,check:null,timeId:null});e.times=[];fix(e)},on=(o,t)=>s=>{const e=ev(s,'a');Object.assign(e.blocks[0],o);Object.assign(e.times[0],t,{label:e.blocks[0].text});fix(e)};
  [[on({text:'教育日活動'}),'01-24|教育日活動□/尾巴','加字'],[on({},{start:'2027-01-24T14:30',place:'圖書館'}),'01-24T14:30|教育日□/尾巴 在圖書館','改時刻、地點'],[on({check:true}),'01-24|教育日✓/尾巴','打勾'],[set('a',1,{text:'尾巴長'}),'1/24 教育日/尾巴長','改別行（照樣復原）'],
   [s=>{const e=ev(s,'a');e.blocks.shift();e.times=[];fix(e)},'尾巴','刪掉那一行']]
   .forEach(([q,want,m])=>{for(const [l,b,w] of [[back(),q,'我復原'],[q,back(),'別人復原']]){const g=full(go(B9,l,b));ok(g===want,`復原時另一台${m}（${w}）：${g}`)}});
  ok(full(go(B9,back('1/24 教育日甲'),on({text:'教育日乙'})))==='01-24|教育日乙□/1/24 教育日甲/尾巴'&&full(go(B9,back('取消了'),on({text:'教育日乙'})))==='01-24|教育日乙□/取消了/尾巴'&&full(go(B9,on({text:'教育日乙'}),back('取消了')))==='取消了/2027/01/24 教育日乙/尾巴','復原又改了字、另一台也改字：兩邊的字都在，沒有多出來的時間');
  /* 轉到一半（store-write.js：一次轉很多行，先寫帶日期的字、再寫時間、最後才連起來）：畫面上是一行字、加上另外一列時間。一台接著存完，另一台動了那一列或那一行 */
  const C9=(()=>{const x=cp(A9);turn('教育日')(x);Object.assign(ev(x,'a').blocks[0],{text:'2027/01/24 教育日',check:null,timeId:null});fix(ev(x,'a'));return x})(),link=s=>{const e=ev(s,'a');Object.assign(e.blocks[0],{text:e.times[0].label,check:false,timeId:'ta_L0'});fix(e)},
    far=o=>s=>{Object.assign(ev(s,'a').times[0],o)},all=(...f)=>s=>f.forEach(x=>x(s));
  [[far({label:'教育日活動'}),'01-24|教育日活動□/尾巴','改那一列的名稱'],[far({start:'2027-01-24T14:30',place:'圖書館'}),'01-24T14:30|教育日□/尾巴 在圖書館','改那一列的時刻、地點'],[tx('2027/01/24 教育日活動'),'01-24|教育日活動□/尾巴','改那一行的字'],[tx('2027/01/25 教育日'),'01-25|教育日□/尾巴','改那一行的日期'],
   [all(tx('2027/01/24 教育日活動'),far({place:'圖書館'})),'01-24|教育日活動□/尾巴 在圖書館','字跟那一列都改'],[s=>{ev(s,'a').times=[]},'01-24|教育日□/尾巴','刪掉那一列'],[s=>{const e=ev(s,'a');e.blocks.shift();fix(e)},'尾巴 多了時間','刪掉那一行字、留著那一列'],
   [s=>{const e=ev(s,'a');e.blocks.shift();e.times=[];fix(e)},'尾巴','兩個都刪掉'],[s=>{},'01-24|教育日□/尾巴','沒動']]
   .forEach(([q,want,m])=>{for(const [l,b,w] of [[link,q,'我接著存完'],[q,link,'別人接著存完']]){const g=full(go(C9,l,b)).trim();ok(g===want,`存到一半，另一台${m}（${w}）：${g}`)}});
  ok(full(go(C9,far({label:'教育日甲',place:'圖書館'}),all(link,on({text:'教育日乙'}))))==='01-24|教育日乙□/2027/01/24 教育日甲 · 圖書館/尾巴 在圖書館','存到一半，兩台都改名稱：都在，多出來的那一行寫著日期、地點')}

/* 比較少見的（2026-12-27 補） */
{const tm=(o={})=>({id:'t1',label:'場勘',start:'2026-12-30T10:00',end:'',place:'學務處',toIssue:false,...o}),row=(o={})=>({id:'bt',text:'場勘',check:false,timeId:'t1',...o}),T=(b,t)=>st([card('a',{blocks:b,times:t})]),a=r=>ev(r.state,'a'),ids=e=>e.blocks.filter(b=>b.timeId).length;
  let r=go(T([row()],[tm()]),s=>{const e=ev(s,'a');e.blocks=[{id:'n1',text:'場勘（補充）',check:true,timeId:null}];fix(e)},s=>{ev(s,'a').name='乙名'});ok(a(r).times.length===1&&a(r).name==='乙名'&&a(r).blocks[0].text==='場勘（補充）','完成的卡片整段重寫說明、別人改名稱：時間還在');
  r=go(T([],[tm()]),s=>{ev(s,'a').blocks.push(row({check:true}));fix(ev(s,'a'))},s=>{ev(s,'a').times[0].start='2027-01-04T10:00'});ok(a(r).times[0].start.startsWith('2027-01-04')&&a(r).blocks[0].check===true&&!r.clash.size,'舊的時間標記（沒有掛在哪一行）：一人勾、一人改期，都在');
  r=go(T([],[tm()]),s=>{ev(s,'a').blocks.push(row({id:'x1',check:true}));fix(ev(s,'a'))},s=>{ev(s,'a').blocks.push(row({id:'x2',check:true}));fix(ev(s,'a'))});ok(a(r).blocks.length===1&&ids(a(r))===1,'同一個時間兩邊各補一行：留一行');
  const ed=x=>s=>{const e=ev(s,'a');e.blocks[0].text=e.times[0].label=x;fix(e)};r=go(T([row()],[tm()]),ed('場勘甲'),ed('場勘乙'));
  ok(!r.clash.size&&a(r).blocks.map(b=>b.text).sort().join()==='場勘乙,場勘甲'&&ids(a(r))===1&&a(r).times[0].label===a(r).blocks.find(b=>b.timeId).text,'時間行的字兩邊都改：兩行都留著、時間只掛一行、名稱跟著那一行')}
{const r=go(st([card('a',{blocks:[{id:'L0',text:'預算 1000',check:false,timeId:null}]})]),set('a',0,{text:'預算 100'}),set('a',0,{text:'預算 1000 元'}));ok(txt(r.state,'a')==='預算 1000 元□/預算 100□'&&r.twin===1,'一邊把字刪短、另一邊接著打：不是「包含」就算數，兩行都留著（'+txt(r.state,'a')+'）')}
{const B1=cp(A);set('a',0,{text:'乙寫的'})(B1);const r=go(A,set('a',0,{text:'甲寫的'}),set('a',0,{text:'乙寫的'})),e=ev(r.state,'a');ok(M.merge(B1,r.state,r.state).state.events[0].blocks.length===e.blocks.length&&new Set(e.blocks.map(b=>b.id)).size===e.blocks.length,'多出來的那一行：伺服器已經有同一行就不再加');
  const A6=cp(A),x=e.blocks.find(b=>b.text==='甲寫的');ev(A6,'a').blocks.push({...x,text:'別的內容'});fix(ev(A6,'a'));const q=ev(go(A6,set('a',0,{text:'甲寫的'}),set('a',0,{text:'乙寫的'})).state,'a');ok(new Set(q.blocks.map(b=>b.id)).size===q.blocks.length&&['乙寫的','甲寫的','別的內容'].every(t=>q.blocks.some(b=>b.text===t)),'多出來的那一行跟原本的行剛好同一個 ID：換一個，三行都在')}
{const i={id:'i1',title:'專案',tags:['籌備','宣傳','執行'],cur:1,start:'',end:'',note:'',staff:[],labels:[],links:[],markers:[],doneAt:null},A7=st([card('a')],{issues:[i]}),A8=st([card('a')],{issues:[{...i,doneAt:'2026-12-26'}]}),I=r=>r.state.issues[0];
  let r=go(A7,s=>{s.issues[0].tags=['宣傳','執行'];s.issues[0].cur=1},s=>{s.issues[0].note='乙'});ok(I(r).tags[I(r).cur]==='執行'&&I(r).note==='乙','刪掉前面一段、同時換到下一段（位置的數字沒變）：還是換到的那一段');
  r=go(A8,s=>{s.issues[0].doneAt='2026-12-23'},set('a',0,{text:'乙'}));ok(I(r).doneAt==='2026-12-23'&&!r.clash.size,'改議題的完成日期、別人改卡片：日期有存');
  r=go(A8,s=>{s.issues[0].note='甲'},s=>{s.issues[0].doneAt='2026-12-24'});ok(I(r).doneAt==='2026-12-24'&&I(r).note==='甲','別人改完成日期、我改說明：都在');
  r=go(A8,s=>{s.issues[0].doneAt='2026-12-23'},s=>{s.issues[0].doneAt='2026-12-24'});ok(r.clash.has('issues/i1'),'完成日期兩邊改成不一樣：問人');
  r=go(A7,s=>{s.issues[0].doneAt='2026-12-26'},s=>{s.issues[0].doneAt='2026-12-27'});ok(!r.clash.size&&I(r).doneAt,'兩邊都按結案：不用問')}

/* ---- 亂數：每一輪兩邊各做幾個動作，併起來之後檢查 ---- */
let seed=+process.env.SEED||20261227;const rnd=n=>{let t=seed=seed+0x6D2B79F5|0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return Math.floor(((t^t>>>14)>>>0)/4294967296*n)};
let no=0;const N=()=>'x'+(++no).toString(36);
const pick=a=>a[rnd(a.length)];
const ACT=[
 (s,w)=>{const e=pick(s.events);if(!e||!e.blocks.length)return;pick(e.blocks).text=w+N()},
 (s,w)=>{const e=pick(s.events);if(!e)return;e.blocks.splice(rnd(e.blocks.length+1),0,{id:N(),text:w+N(),check:pick([null,false,true]),timeId:null})},
 s=>{const e=pick(s.events);if(!e||!e.blocks.length)return;const b=e.blocks.splice(rnd(e.blocks.length),1)[0];e.times=e.times.filter(t=>t.id!==b.timeId)},
 s=>{const e=pick(s.events);if(!e||!e.blocks.length)return;const b=pick(e.blocks);b.check=!b.check},
 (s,w)=>{const e=pick(s.events);if(!e)return;const t={id:N(),label:w+N(),start:'2026-12-'+(10+rnd(19)),end:'',place:'',toIssue:false};e.times.push(t);e.blocks.push({id:N(),text:'',check:false,timeId:t.id})},
 (s,w)=>{const e=pick(s.events),t=e&&pick(e.times);if(t)pick([()=>t.place=w+N(),()=>t.label=w+N(),()=>t.start='2027-01-'+(10+rnd(19))])()},
 (s,w)=>{s.events.splice(rnd(s.events.length+1),0,card(N(),{name:w+N()}))},
 s=>{if(s.events.length>2)s.events.splice(rnd(s.events.length),1)},
 s=>{const [e]=s.events.splice(rnd(s.events.length),1);if(e)s.events.splice(rnd(s.events.length+1),0,e)},
 s=>{const e=pick(s.events);if(e)e.doneAt=e.doneAt?null:'2026-12-27'},
 s=>{const e=pick(s.events);if(e)e.staff=e.staff.includes('p1')?e.staff.filter(x=>x!=='p1'):[...e.staff,pick(['p1','p2','p3'])].filter((x,i,a)=>a.indexOf(x)===i)},
 (s,w)=>{const e=pick(s.events);if(e)e.name=w+N()},
];
ACT.push(ACT[0],ACT[0],ACT[0],ACT[1]);   /* 打字最常見 */
const texts=s=>new Set(s.events.flatMap(e=>[...e.blocks.map(b=>b.text),...e.times.map(t=>t.label)]).filter(Boolean));
let lost=0,shape=0,again=0,side=0,mean='',clash=0,twin=0;const R=+process.env.N||6000;
for(let n=0;n<R;n++){
  const a=st([card('a'),card('b'),card('c',{times:[{id:'t0',label:'原時間',start:'2026-12-20',end:'',place:'',toIssue:false}],blocks:[{id:'q',text:'',check:false,timeId:'t0'}]})]);for(let i=rnd(6);i--;)pick(ACT)(a,'原');a.events.forEach(fix);
  const l=cp(a),b=cp(a);for(let i=1+rnd(4);i--;)pick(ACT)(l,'我');for(let i=rnd(5);i--;)pick(ACT)(b,'他');l.events.forEach(fix);b.events.forEach(fix);
  const r=M.merge(a,l,b),s=r.state,say=(k,x)=>{if(!mean)mean=`${k} seed 第 ${n} 輪：${x}`};clash+=r.clash.size;twin+=r.twin;
  /* 兩邊新寫的字都還在（併不起來的那幾張另外問人，不算） */
  const have=[...texts(s)].join('\n'),bad=new Set([...r.clash.keys()].map(k=>k.slice(7))),old=texts(a);
  for(const [who,x] of [['我',l],['他',b]])for(const e of x.events){if(bad.has(e.id)&&who==='我')continue;const m=ev(s,e.id);if(!m){const o=ev(a,e.id),y=who==='我'?ev(b,e.id):ev(l,e.id);if(!o||y||!M.same('events/'+e.id,o,e)){lost++;say('不見了',who+e.id)}continue}
    [...e.blocks.map(b=>b.text),...e.times.map(t=>t.label)].filter(t=>t&&!old.has(t)).forEach(t=>{if(!have.includes(t)&&!bad.has(e.id)){lost++;say('字不見',`${who} ${e.id} ${t}`)}})}
  /* 形狀：ID 不重複、時間都掛得到行、desc 對得上 */
  for(const e of s.events){const ids=e.blocks.map(b=>b.id),t=new Set(e.times.map(t=>t.id));if(new Set(ids).size!==ids.length||t.size!==e.times.length||e.blocks.some(b=>b.timeId&&!t.has(b.timeId))||e.times.some(t=>!e.blocks.some(b=>b.timeId===t.id))||e.desc!==SM.descOf(e.blocks)||e.blocks.some(b=>!SM.SAFE_ID.test(b.id))){shape++;say('形狀',J(e))}}
  if(new Set(s.events.map(e=>e.id)).size!==s.events.length)shape++;
  /* 併好的再跟伺服器那份併一次＝不變 */
  const r2=M.merge(b,s,b),flat=x=>x.events.map(e=>e.id).join();if(flat(r2.state)!==flat(s)||s.events.some(e=>!M.same('events/x',e,ev(r2.state,e.id)))){again++;say('再併一次變了',J(s.events)+J(r2.state.events))}
  /* 只有一邊改＝就是那一邊 */
  const only=M.merge(a,l,a);if(J(only.state.events.map(e=>e.blocks))!==J(l.events.map(e=>e.blocks))||only.clash.size){side++;say('只有我改',J(only.state.events)+J(l.events))}
  const him=M.merge(a,a,b);if(J(him.state.events)!==J(b.events)){side++;say('只有他改','')}
}
ok(!lost&&!shape&&!again&&!side,`亂數 ${R} 輪：字與行都在、形狀正確（不見 ${lost}、形狀 ${shape}、再併會變 ${again}、只有一邊改卻不同 ${side}；問人 ${clash} 張、兩行都留 ${twin} 次）${mean}`);
console.log(`\n${good} 通過，${fail} 失敗`);if(fail)process.exitCode=1;
