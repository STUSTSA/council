/* chair1：會議資料的主席預設是會長的名字（2026-12-28，meeting.js 的 agChair、agBoss、agPin；attendance.js 的 atChief；attendance-fs.js 的 chiefs）。Firestore＋Auth 模擬器（emu.js）。
   甲 新的一場：封面、內文、複製文字都有會長；沒動過不算改過；存的時候記進去，之後換會長，存過的不變   乙 自己填的、清掉的：都照使用者的，重新整理還在
   丙 存過的會議：今天以後沒填主席的補上，開過的不補、已經有主席的不動   丁 名冊沒有會長、有兩位、停用的：不亂猜   戊 兩個人同時開：別人填的主席不被預設蓋掉
   己 會長的名字晚到、讀不到：儲存、存 PDF 會等，過一下自己再讀   庚 沒登入、別部門的人：不讀名冊、照樣能開
   執行：node tools/tests/run.js chair1（單跑幾組：CHAIR1=甲乙） */
const E=require('./emu.js');const {ok,done}=E.score(),{sleep,until}=E,ONLY=process.env.CHAIR1||'甲乙丙丁戊己庚';
(async()=>{
  const s=await E.start(),TS=s.TS;
  const man=(id,name,role,active=true,dept='會長室')=>s.admin(d=>d.doc('attendanceMembers/'+id).set({name,dept,role,active,updatedAt:TS.now(),updatedBy:'su'}));
  const wipe=async()=>{await s.admin(async d=>{for(const c of ['attendanceMembers','meetingMinutes'])for(const x of (await d.collection(c).get()).docs)await x.ref.delete()});
    await man('a','林會長','會長');await man('b','陳副手','副會長');await man('c','吳秘書','處長',true,'秘書處')};
  const day=(p,n)=>p.evaluate(n=>addDays(today(),n),n),saved=async d=>((await s.read('meetingMinutes/'+d))||{}).agenda;
  const put=(date,o)=>s.admin(d=>d.doc('meetingMinutes/'+date).set({date,deptId:'secretariat',agenda:{id:'ag'+date,date,title:'行政會議',by:'同事',at:date+' 00:01',items:[{dept:'rights',deptName:'權益部',text:'寫過的'}],...o}}));
  const sec=async(sub,o={})=>{const p=await s.open({dept:'secretariat',role:'editor',sub,w:1366,h:850,fast:true,...o});return p};
  const go=async p=>{await p.evaluate(()=>setSection('agenda',{instant:true}));await until(()=>p.evaluate(()=>!MT.loading&&MT.depts.size>5));await p.evaluate(()=>openAgenda('agenda'));await p.waitForSelector('#agDoc [data-agtag=chair]');await until(()=>p.evaluate(()=>!AG.bossP&&!AG.bossNo),4000)};
  const see=p=>p.evaluate(()=>{const b=$('#agDoc [data-agtag=chair]');return b.classList.contains('dsh')?'':b.textContent.trim()});
  const doc=(p,d)=>p.evaluate(d=>{agTake(d);renderAgenda()},d),all=p=>p.evaluate(()=>({cv:$('#agDoc [data-agtag=chair]').textContent.trim(),intro:($('#agDoc .ag-intro').textContent.match(/由學生會(.*?)擔任主席/)||[])[1]||'',txt:(agDocText(AG.doc).match(/^會議主席：(.*)$/m)||[])[1]||'',raw:AG.doc.chair===undefined?'沒填過':AG.doc.chair}));
  const pick=async(p,v)=>{await p.click('#agDoc [data-agtag=chair]');await p.waitForSelector('.ag-tpop input');if(v!=null)await p.fill('.ag-tpop input',v);await p.keyboard.press('Enter');await p.waitForFunction(()=>!document.querySelector('.ag-tpop'))};
  const save=async p=>{await p.click('#agGo');return until(()=>p.evaluate(()=>agSaved()&&!AG.mod&&!AG.busy))};
  const J={
  甲:async()=>{
    const p=await sec('s1');await go(p);let a=await all(p);
    ok(a.cv==='林會長'&&a.intro==='林會長'&&a.txt==='林會長'&&a.raw==='沒填過','新的一場：封面、內文第一段、複製文字的主席都是會長 '+JSON.stringify(a));
    ok(await p.evaluate(async()=>!AG.mod&&!agAsks()&&await agLeave()),'只是打開看：不算改過，離開不用問');
    await p.click('#agDoc [data-agtag=chair]');await p.waitForSelector('.ag-tpop [data-agtv]');
    ok(await p.evaluate(()=>$('.ag-tpop input').value==='林會長'&&$('.ag-tpop [data-agtv][aria-pressed=true]').dataset.agtv==='林會長'),'點主席：小框裡是會長的名字，名單上反白的也是');
    await p.keyboard.press('Enter');await sleep(100);ok((await all(p)).raw==='沒填過'&&!await p.evaluate(()=>AG.mod),'沒改就關掉小框：不算改過');
    const T=await day(p,0);await save(p);ok((await saved(T)).chair==='林會長','按「儲存」：主席記進這一場（'+(await saved(T)).chair+'）');
    await man('a','林會長','會長',false);await man('d','新會長','學生會會長');await p.reload();await p.mine();await go(p);
    ok(await see(p)==='林會長','換了會長：存過的會議還是原本那位');await doc(p,await day(p,7));ok(await see(p)==='新會長','……下一場是新的會長（職稱寫「學生會會長」也認得）：'+await see(p));
    await man('d','改<img src=x onerror="window.__x=1">名','會長');await p.click('#agPull');await until(async()=>/改/.test(await see(p)));
    ok((await see(p)).includes('<img')&&!await p.evaluate(()=>window.__x||$('#agDoc img[src=x]')),'按「刷新」：名冊剛改過的名字跟著換，名字裡的 HTML 不會變標籤');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  乙:async()=>{
    const p=await sec('s1');await go(p);const T=await day(p,0),N=await day(p,7);
    await pick(p,'陳副手');ok((await all(p)).cv==='陳副手','主席改成別人：'+await see(p));await save(p);ok((await saved(T)).chair==='陳副手','存進去的是自己填的');
    await doc(p,N);await pick(p,'');let a=await all(p);ok(a.raw===''&&a.intro===''&&a.txt===''&&await see(p)==='','清掉主席：留白，不會自己補回來');await p.evaluate(()=>{AG.doc.place='會議室';agChanged();renderAgenda()});await save(p);
    ok((await saved(N)).chair==='','存進去也是空的');await p.reload();await p.mine();await go(p);ok(await see(p)==='陳副手','重新整理：自己填的還在');await doc(p,N);ok(await see(p)==='','……清掉的還是空的');
    await p.click('#agDoc [data-agtag=chair]');await p.waitForSelector('.ag-tpop [data-agtv]');ok(await p.evaluate(()=>$('.ag-tpop [data-agtv]').dataset.agtv==='林會長'),'要改回會長：名單第一個就是');await p.click('.ag-tpop [data-agtv]');await until(async()=>(await saved(N)).chair==='林會長');ok((await saved(N)).chair==='林會長','……點了就存回去');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  丙:async()=>{
    const p0=await s.open({dept:'secretariat',fast:true}),[O,O2,N,H,P]=await Promise.all([-7,-14,3,5,6].map(n=>day(p0,n)));await p0.ctx.close();
    await put(O,{});await put(O2,{chair:'以前的主席'});await put(N,{});await put(H,{chair:'指定的主席'});
    const p=await sec('s1');await go(p);
    await doc(p,N);ok(await see(p)==='林會長','存過、還沒開、沒填主席的會議：補上會長');await p.evaluate(()=>{AG.doc.place='G212';agChanged()});await until(async()=>(await saved(N)).place==='G212');ok((await saved(N)).chair==='林會長','……下一次存就記進去');
    await put(P,{});await until(()=>p.evaluate(()=>!AG.busy));await p.reload();await p.mine();await go(p);await doc(p,P);await p.click('#agDoc [data-agtag=chair]');await p.waitForSelector('.ag-tpop [data-agtv]');await p.click('.ag-tpop [data-agtv]');
    ok(await until(async()=>(await saved(P)).chair==='林會長',6000),'……自己在名單上選會長（跟預設的一樣）：馬上存起來');
    await doc(p,H);ok(await see(p)==='指定的主席','已經有主席的：不動');
    await doc(p,O);ok(await see(p)==='','開過的會議沒填主席：照舊空著');await p.evaluate(()=>{AG.doc.place='補地點';agChanged()});await until(async()=>(await saved(O)).place==='補地點');ok((await saved(O)).chair===undefined,'……改別的地方再存，也不會補');
    await doc(p,O2);ok(await see(p)==='以前的主席','開過的會議原本的主席還在');ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  丁:async()=>{
    const p=await sec('s1');const re=async()=>{await p.evaluate(()=>agBoss(true));await until(()=>p.evaluate(()=>!AG.bossP&&!AG.bossNo));return see(p)};await go(p);ok(await see(p)==='林會長','名冊有一位會長');
    await man('d','另一位','會長');ok(await re()==='','兩位會長都在名冊中：不猜，留給人選');await man('a','林會長','會長',false);ok(await re()==='另一位','一位停用了：用還在的那位');
    await man('d','另一位','副會長');ok(await re()===''&&/加上主席/.test(await p.textContent('#agDoc [data-agtag=chair]')),'名冊沒有會長（只有副會長）：空著，寫「加上主席」');
    await save(p);ok((await saved(await day(p,0))).chair===undefined,'……存的時候也不記空的，名冊補好了就會出現');await man('a','林會長','會長');ok(await re()==='林會長','名冊補上會長：同一場馬上帶入');ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  戊:async()=>{
    const [a,b]=await Promise.all([sec('s1'),sec('s2')]);await Promise.all([go(a),go(b)]);const T=await day(a,0),typ=(p,d,x)=>p.evaluate(([d,x])=>{const i=agItemOf(d);i.text=x;delete i.auto;agChanged();renderAgenda()},[d,x]);
    await typ(a,'rights','甲寫的');await a.evaluate(()=>{window.__r=agRemote;agRemote=()=>{}});await pick(b,'代理主席');await save(b);   /* 甲還沒收到乙存的，手上是預設的會長；存的時候才在伺服器上遇到 */
    ok(await see(a)==='林會長','乙填了別人、甲還沒收到');await a.evaluate(()=>agSaveDoc(true).then(()=>{agRemote=window.__r}));await until(async()=>JSON.stringify(await saved(T)).includes('甲寫的'));await sleep(1200);
    ok((await saved(T)).chair==='代理主席'&&await see(a)==='代理主席'&&await see(b)==='代理主席','同事填的主席：不會被這台的預設蓋掉，兩邊畫面一樣（'+[(await saved(T)).chair,await see(a),await see(b)].join('、')+'）');
    const N=await day(a,7);await Promise.all([doc(a,N),doc(b,N)]);await sleep(500);await typ(a,'rights','下一場');await save(a);await until(async()=>await b.evaluate(()=>agSaved()));await pick(b,'乙選的');await until(async()=>(await saved(N)).chair==='乙選的');await until(async()=>await see(a)==='乙選的');
    ok((await saved(N)).chair==='乙選的'&&await see(a)==='乙選的','存過預設的會長以後同事改掉：以同事改的為準');await typ(a,'finance','又改別的');await until(async()=>JSON.stringify(await saved(N)).includes('又改別的'));ok((await saved(N)).chair==='乙選的','……這台再存別的，主席不會變回會長');
    ok(!a.errs.length&&!b.errs.length,'沒有例外 '+a.errs.concat(b.errs).slice(0,2));await a.ctx.close();await b.ctx.close()},
  己:async()=>{
    const p=await sec('s1');await p.evaluate(()=>setSection('agenda',{instant:true}));await until(()=>p.evaluate(()=>!MT.loading&&MT.depts.size>5&&!AG.bossP&&!AG.bossNo));
    const slow=(ms,fail)=>p.evaluate(([ms,fail])=>{const B=window.BoardAttendance;B.__c=B.__c||B.chiefs;B.chiefs=async c=>{await new Promise(r=>setTimeout(r,ms));if(fail)throw Object.assign(new Error('offline'),{code:'unavailable'});return B.__c(c)};AG.boss='';AG.bossNo=true},[ms,fail]);
    await slow(1800);await p.evaluate(()=>{window.__pr=[];printDoc=()=>window.__pr.push($('#agDoc [data-agtag=chair]').textContent.trim());openAgenda('agenda')});await p.waitForSelector('#agDoc [data-agtag=chair]');
    ok(await see(p)==='','會長的名字還在讀：先空著，畫面照樣打得開');await p.click('#agPdf');await until(()=>p.evaluate(()=>window.__pr.length));ok(await p.evaluate(()=>window.__pr[0])==='林會長','這時按「存成 PDF」：等讀到才印，紙上有會長');
    await doc(p,await day(p,14));await slow(1500);await p.evaluate(()=>{agItemOf('rights').text='寫了';agItemOf('rights').auto=false;agBoss(true);renderAgenda()});await p.click('#agGo');const W=await day(p,14);await until(async()=>await saved(W));ok((await saved(W)).chair==='林會長','……這時按「儲存」：也等讀到才存，存進去有會長');
    await doc(p,await day(p,0));await slow(1500);await p.evaluate(()=>agBoss(true));await pick(p,'陳副手');await until(()=>p.evaluate(()=>!AG.bossP));ok(await see(p)==='陳副手','還在讀的時候自己先填了：讀到以後不會蓋掉');
    await slow(50,true);await doc(p,await day(p,7));await sleep(400);ok(await see(p)===''&&!await p.evaluate(()=>AG.bossP),'讀不到：空著，不影響別的');
    await p.evaluate(()=>{BoardAttendance.chiefs=BoardAttendance.__c;window.__pr=[];renderAgenda()});await sleep(300);ok(await see(p)==='','……不會每次重畫都再讀');await p.click('#agPdf');await until(()=>p.evaluate(()=>window.__pr.length));ok(await p.evaluate(()=>window.__pr[0])==='林會長','……按「存成 PDF」：先再讀一次才印');
    await slow(50,true);await doc(p,await day(p,21));await sleep(400);await p.evaluate(()=>{BoardAttendance.chiefs=BoardAttendance.__c});ok(await see(p)===''&&await until(async()=>await see(p)==='林會長',14000),'……什麼都沒按：十秒左右自己再讀，補上會長');
    await p.evaluate(()=>{window.__n=0;const c=BoardAttendance.__c;BoardAttendance.chiefs=x=>{window.__n++;return c(x)};for(let i=0;i<8;i++)renderAgenda()});await sleep(300);ok(await p.evaluate(()=>window.__n)===0,'讀到以後重畫八次：不會再讀');
    await p.evaluate(()=>closeAgenda(true));await p.evaluate(()=>openAgenda('agenda'));await sleep(500);ok(await p.evaluate(()=>window.__n)===1,'關掉再打開：只再讀一次（名冊可能剛改過）');
    ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()},
  庚:async()=>{
    for(const [who,o] of [['沒登入',{}],['別部門的編輯者',{depts:{rights:'editor'},sub:'r1'}]]){const p=await s.open({dept:'secretariat',fast:true,...o});await p.evaluate(()=>setSection('agenda',{instant:true}));await until(()=>p.evaluate(()=>!MT.loading&&MT.depts.size>5));await p.evaluate(()=>openAgenda('agenda'));await p.waitForSelector('#agDoc [data-agtag=chair]');await sleep(700);
      ok(await see(p)===''&&await p.evaluate(()=>!window.BoardAttendance&&!AG.bossNo),who+'：不讀名冊，主席空著，頁面照樣打得開');ok(!p.errs.length,'沒有例外 '+p.errs.slice(0,2));await p.ctx.close()}
    const p=await s.open({dept:'secretariat',role:'super',sub:'boss',fast:true});await go(p);ok(await see(p)==='林會長','總管理員：也帶入會長');await p.ctx.close()}};
  for(const k of Object.keys(J))if(ONLY.includes(k)){console.log('— '+k);await wipe();try{await J[k]()}catch(e){ok(false,k+' 組中斷：'+String(e.message).split('\n')[0])}}
  await s.close();done();
})().catch(e=>{console.error(e);process.exit(1)});
