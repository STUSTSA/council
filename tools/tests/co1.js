const {start,score,sleep,until}=require('./emu.js');
const {ok,done}=score();
const mk=([id,name,o={}])=>{const ev={id,name,desc:'',blocks:(o.lines||['第一行','第二行']).map((x,i)=>({id:'L'+i,text:x,check:o.check?false:null,timeId:null})),createdAt:today(),staff:[],links:[],times:[],round:1,touched:[],issueId:o.issue||null};
  (o.times||[]).forEach(([t,l,s,iss])=>{ev.times.push({id:t,label:l,start:s,end:'',place:'',toIssue:!!iss});ev.blocks.push({id:'b'+t,text:l,check:false,timeId:t})});ev.desc=StoreMap.descOf(ev.blocks);if(o.report){ev.report=true;ev.reportAt=nowTaipei()}evTouch(ev);state.events.push(ev)};
(async()=>{
  const s=await start({seed:true});
  const save=(p,fn,arg)=>p.evaluate(async([src,arg])=>{if(src)(0,eval)('('+src+')')(arg);const ok=await fsPersist('',{quiet:true});return ok?'ok':fsLastErr||'失敗'},[fn?fn.toString():'',arg]);
  const two=async(D,cards)=>{const a=await s.open({dept:D,role:'editor',sub:'a'+D,fast:true});
    await a.evaluate(([src,cs])=>{const f=(0,eval)('('+src+')');cs.forEach(f)},[mk.toString(),cards]);const r=await save(a);if(r!=='ok')console.log(D,'準備失敗',r);
    const b=await s.open({dept:D,role:'editor',sub:'b'+D,fast:true});await sleep(500);return [a,b]};
  const C=(D,id)=>s.read(`cards/${D}__${id}`);
  /* 真的用滑鼠鍵盤改：點膠囊 → 點那一行 → 打字 → 點外面 */
  const G={
   async rights(){const D='rights',[a,b]=await two(D,[['c1','甲卡'],['c2','乙卡']]);
     const r1=await save(a,()=>{const e=state.events.find(x=>x.id==='c1');e.blocks[0].text='甲改';kpSync(e);evTouch(e)});const r2=await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.blocks[0].text='乙改';kpSync(e);evTouch(e)});
     ok(r1==='ok'&&r2==='ok',`1 各改一張的文字：${r1}／${r2}`)},
   async marketing(){const D='marketing',[a,b]=await two(D,[['c1','甲卡',{check:true,report:true}],['c2','乙卡',{check:true,report:true}]]);
     const f=id=>{const e=state.events.find(x=>x.id===id);e.blocks[0].check=true;kpSync(e);evTouch(e)};
     const r1=await save(a,f,'c1'),r2=await save(b,f,'c2');ok(r1==='ok'&&r2==='ok',`2 各勾一張的一行（週報跟著變）：${r1}／${r2}`);
     const r3=await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.name='乙卡再改';evTouch(e)});ok(r3==='ok',`2 接著再存：${r3}`)},
   async finance(){const D='finance',[a,b]=await two(D,[['c1','甲卡',{report:true}],['c2','乙卡']]);
     const r1=await save(a,mk,['n1','新卡一']);const r2=await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.blocks[0].text='乙改';kpSync(e);evTouch(e)});const r3=await save(b,mk,['n2','新卡二']);const r4=await save(a,mk,['n3','新卡三']);
     ok([r1,r2,r3,r4].every(x=>x==='ok'),`3 一邊新增、一邊改：${[r1,r2,r3,r4]}`)},
   async secretariat(){const D='secretariat',[a,b]=await two(D,[['c1','甲卡',{report:true}],['c2','乙卡',{report:true}],['c3','丙卡']]);
     const f=([id,n])=>{const e=state.events.find(x=>x.id===id);e.name=n;evTouch(e)};
     const r=await Promise.all([save(a,f,['c1','甲改名']),save(b,f,['c2','乙改名'])]);ok(r.every(x=>x==='ok'),`4 同一時間改兩張標了報告的卡名：${r}；${(await C(D,'c1')).title}、${(await C(D,'c2')).title}`)},
   async president(){const D='president',[a,b]=await two(D,[['c1','甲卡',{report:true}],['c2','乙卡'],['c3','丙卡']]);
     const r1=await save(a,()=>{const x=state.events.findIndex(e=>e.id==='c3');const [e]=state.events.splice(x,1);state.events.unshift(e)});
     const r2=await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.blocks[0].text='乙改';kpSync(e);evTouch(e)});ok(r1==='ok'&&r2==='ok',`5 一邊換順序、一邊改：${r1}／${r2}`);
     const r3=await save(a,()=>{const e=state.events.find(x=>x.id==='c1');e.doneAt=today();evTouch(e);syncLink(e)}),r4=await save(b,()=>{const e=state.events.find(x=>x.id==='c2');e.doneAt=today();evTouch(e);syncLink(e)});ok(r3==='ok'&&r4==='ok',`5 各完成一張：${r3}／${r4}`)},
   async events(){const D='events',[a,b]=await two(D,[['c1','甲卡'],['c2','乙卡']]);
     await save(a,()=>{state.issues.push({id:'i1',title:'專案',tags:['一'],cur:0,start:'',end:'',doneAt:null,markers:[],links:[],labels:[],staff:[],note:''})});await b.evaluate(()=>storeFsLoad(true).then(storeFsUse));
     const f=([id,t])=>{const e=state.events.find(x=>x.id===id);e.issueId='i1';e.times.push({id:t,label:t,start:'2026-12-30',end:'',place:'',toIssue:true});e.blocks.push({id:'b'+t,text:t,check:false,timeId:t});kpSync(e);evTouch(e)};
     const r1=await save(a,f,['c1','t1']),r2=await save(b,f,['c2','t2']),i=await s.read(`issues/${D}__i1`);ok(r1==='ok'&&r2==='ok'&&i.markers.length===2,`6 兩張卡掛同一個議題、各寫一筆時間：${r1}／${r2}；處理紀錄 ${i.markers.length}`)},
  };
  const t0=Date.now();
  await Promise.all(Object.entries(G).map(async([k,f])=>{try{await f()}catch(e){ok(false,`${k}：${e.message.split('\n')[0]}`)}}));
  console.log('秒',(Date.now()-t0)/1000);
  await s.close();done();process.exit();
})();
