/* wr2：在每週報告裡打字，遇到狀況時字不會不見（2026-12-28；week.js「在報告裡打字」段、store.js「還沒寫進去的」段、events.js 的 leaveWait、tour.js）。
   模擬器版（emu.js：真的登入、真的寫入、動畫開著）。一般的建立、改、手機在 wr1.js。
   存不成：沒有連上時按 Enter，不跳視窗打斷、卡片留著、可以接著打；連上了自己存進去；還沒連上就要離開＝先問，視窗的焦點在「取消」（空白鍵、Enter 不會放棄修改）；關分頁也會提醒；
     別的地方存失敗選了「取消」的，離開前一樣再存、再問。
   只跑一組：WR2=more（off、move、both、more、pad）
   換一行：Tab、點另一個空白行＝前一行存好，正在打的那一行不會被切斷；按在字左邊的空隙＝游標到最前面；從字裡拖到外面放開＝還在打；手機以外的平板點一行＝打開卡片。
   同一張卡片：編輯中到報告打它的名稱，兩邊都存、再點回卡片接著改；別人改了名稱，游標停在那一行的會換成新的、打到一半的不動，存的時候問。
   撞在一起：斷線時別人也改了同一張，連上之後會問；卡片正在存、沒存成的同時打的新的一行，放棄那張卡片時還在；完成的卡片寫到一半去點報告，游標留在那一行、卡片還開著；網路慢時連打兩件不會黏在一起；放棄的是沒存成的那一張；裝置斷網（整頁變成唯讀）按 Enter 照樣可以接著打。
   新手練習：打到一半開始練習＝先真的存；練習中打到一半按結束＝不留。唯讀的學期資料：「沒有說明」不能點 */
const {start,score,sleep,until}=require('./emu.js');const {ok,done}=score();
const E=k=>`#wkPane .wr-e[data-wre="${k}"]`,DB=/127\.0\.0\.1:8080/;
const has=(p,n)=>p.evaluate(n=>state.events.some(x=>x.name===n),n);
const typing=p=>p.evaluate(()=>{const a=document.activeElement;return a.matches('.wr-e')?a.dataset.wre+'|'+a.textContent:a.tagName});
const cur=p=>p.evaluate(()=>{const c=lcCur(),e=c&&state.events.find(x=>x.id===c[1]);return e?e.name:''});
const dlg=p=>p.evaluate(()=>{const d=document.querySelector('dialog[open]:not(.dlg-ghost)');return d?d.innerText.replace(/\s+/g,' '):''});
const row=(p,t)=>p.locator('#wkPane .wr-l[data-wr] .wr-e',{hasText:t}).first();
(async()=>{const s=await start({seed:true});
const card=async t=>{let r=null;await s.admin(async d=>{r=(await d.collection('cards').where('title','==',t).get()).docs[0]||null});return r};
const saved=t=>until(()=>card(t),70000);   /* 斷線後重連最慢隔 30 秒才再試一次（store-firestore.js 的 back） */
const off=async()=>{const p=await s.open({dept:'rights',role:'editor'});await p.waitForSelector(E('+rep'));const errs=p.errs;
  await p.ctx.route(DB,r=>r.abort());
  await p.click(E('+rep'));await p.keyboard.type('斷線第一件');await p.keyboard.press('Enter');await p.keyboard.type('接著打');
  await p.waitForFunction(()=>fsLeft()&&!fsBusy(),null,{timeout:30000});await sleep(600);await p.keyboard.press('Space');await p.keyboard.type('的');
  ok(!(await dlg(p))&&await has(p,'斷線第一件')&&await typing(p)==='+rep|接著打 的','沒有連上：不跳視窗，剛打的那張留著，可以接著打 '+(await p.toasts()).slice(-1));
  const ask=await p.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});dispatchEvent(e);return e.defaultPrevented});ok(ask,'關分頁會提醒還沒存');
  await p.keyboard.press('Enter');await p.waitForFunction(()=>state.events.some(e=>e.name==='接著打 的'));
  await p.locator('.dhead a,.dhead button').first().click();await p.waitForSelector('dialog[open]',{timeout:40000});await sleep(500);
  const fo=await p.evaluate(()=>document.activeElement.textContent);await p.keyboard.press('Space');await sleep(700);
  ok(fo==='取消'&&!(await dlg(p))&&await has(p,'斷線第一件')&&await has(p,'接著打 的')&&/d=rights/.test(p.url()),'還沒連上就要離開：先問；焦點在「取消」，按空白鍵留在這一頁、卡片都在');
  await p.ctx.unroute(DB);ok(!!(await saved('斷線第一件'))&&!!(await saved('接著打 的')),'連上了自己存進去');await p.waitForFunction(()=>!fsLeft()&&!fsBusy());
  ok(await p.evaluate(()=>leaveWait()===null),'存好之後離開不再問');
  /* 別的地方存失敗、選了取消 */
  const nm=await p.evaluate(()=>state.events.find(e=>e.name==='斷線第一件').id);await p.locator(`#events .cp[data-cp="${nm}"]`).click();await sleep(800);
  await p.ctx.route(DB,r=>r.abort());await p.click('#evDetail .lc:not(.lc-ghost) [data-evrep]');await p.waitForSelector('dialog[open]',{timeout:40000});await sleep(400);await p.keyboard.press('Enter');await sleep(700);
  ok(!(await dlg(p))&&await p.evaluate(id=>!state.events.find(e=>e.id===id).report&&leaveWait()!==null,nm),'其他修改存失敗、選「取消」：離開前還會再處理');
  await p.waitForSelector('dialog[open]',{timeout:40000});await sleep(400);await p.locator('dialog[open] button',{hasText:'放棄修改'}).click();await sleep(700);
  ok(await p.evaluate(id=>state.events.find(e=>e.id===id).report&&!fsLeft()&&leaveWait()===null,nm),'選「放棄修改」：回到存好的樣子，可以離開');
  /* 卡片自己沒存成：回到編輯、由那張卡片說，不算在「連上了自己存」裡（不然會誤報存好了） */
  await p.locator('#evDetail .lc:not(.lc-ghost) .ln-empty').click();await p.waitForFunction(()=>kp);await sleep(300);await p.keyboard.type('卡片裡寫的');await p.keyboard.press('Escape');
  await p.waitForFunction(()=>kpSt&&kpSt.st==='fail'&&editing,null,{timeout:40000});ok(await p.evaluate(()=>fsLeftOn&&!fsLeft()),'卡片自己沒存成：回到編輯，不會誤報「存好了」');
  ok(!errs.length,'斷線沒有例外 '+errs.join())};
const move=async()=>{const p=await s.open({dept:'works',role:'editor'});await p.waitForSelector(E('+rep'));
  await p.click(E('+done'));await p.keyboard.type('跳格件');await p.keyboard.press('Tab');await p.waitForFunction(()=>state.events.some(e=>e.name==='跳格件'));await sleep(300);
  ok(/^[^|]+\|/.test(await typing(p))&&!(await typing(p)).startsWith('+done'),'按 Tab 換到下一行：前一行存好，游標在下一行 '+await typing(p));
  await p.click(E('+done'));await p.keyboard.type('換行件');await p.click(E('+rep'));await p.keyboard.type('半句');await p.waitForFunction(()=>state.events.some(e=>e.name==='換行件'));await sleep(1200);
  ok(await typing(p)==='+rep|半句'&&!(await has(p,'半句')),'點另一個空白行：前一行存好，正在打的不會被切斷');
  let b=await p.$eval(E('+rep'),e=>{const q=e.getBoundingClientRect();return {l:q.left,y:q.top+q.height/2}});await p.mouse.click(b.l-3,b.y);await sleep(400);await p.keyboard.type('前面');
  ok(await typing(p)==='+rep|前面半句'&&!(await has(p,'半句')),'按在字左邊的空隙：游標到最前面，還沒存');
  b=await p.$eval(E('+rep'),e=>{const g=document.createRange();g.selectNodeContents(e);const q=g.getBoundingClientRect();return {l:q.left,r:q.right,y:(q.top+q.bottom)/2}});
  await p.mouse.move(b.r-1,b.y);await p.mouse.down();await p.mouse.move(b.l+20,b.y-10,{steps:4});await p.mouse.move(b.l+4,b.y-90,{steps:4});await p.mouse.up();await sleep(800);
  ok((await typing(p)).startsWith('+rep|')&&!(await has(p,'前面半句'))&&await p.evaluate(()=>String(getSelection()).length>0),'從字裡拖到外面放開：還在打、選取還在');
  await p.keyboard.press('End');await p.keyboard.press('Enter');await p.waitForFunction(()=>state.events.some(e=>e.name==='前面半句'));await sleep(900);
  /* 同一張卡片兩邊改 */
  await p.click('#evDetail .lc:not(.lc-ghost) .ln-empty');await p.waitForFunction(()=>kp);await sleep(300);await p.keyboard.type('卡片裡第一段');
  await row(p,'前面半句').click();await p.keyboard.press('End');await p.keyboard.type('改');await p.waitForFunction(()=>!editing&&!kpBusy()&&!fsBusy());await sleep(600);
  ok(!(await p.evaluate(()=>editing))&&(await typing(p)).endsWith('|前面半句改')&&await cur(p)==='前面半句','卡片寫到一半，到報告打它的名稱：卡片先存好、還開著');
  await p.locator('#evDetail .lc:not(.lc-ghost) .ln[data-blk]').first().click();await p.waitForFunction(()=>kp);await sleep(500);await p.keyboard.press('End');await p.keyboard.type('後續');await p.keyboard.press('Escape');await p.waitForFunction(()=>!editing);
  const c=await saved('前面半句改');ok(!!c&&!!(await until(async()=>(await card('前面半句改')).data().blocks.text[0]==='卡片裡第一段後續')),'再點回卡片接著寫：名稱與內容都存進去');
  ok(await p.evaluate(()=>{const e={...state.events.find(x=>!(x.blocks||[]).length&&!(x.times||[]).length&&!(x.links||[]).length),doneAt:'2026-12-01 10:00'};return !lcLinesHTML(e,false,true).includes('data-dngo')&&/沒有說明/.test(lcLinesHTML(e,false,true))&&lcLinesHTML(e,false,true,true).includes('data-dngo')}),'唯讀的完成卡片（學期資料）：「沒有說明」只是字');
  ok(!p.errs.length,'換行沒有例外 '+p.errs.join())};
const both=async()=>{const p=await s.open({dept:'rights',role:'editor',sub:'both'});await p.waitForSelector(E('+rep'));
  const [a,b]=await p.evaluate(()=>[...document.querySelectorAll('#wkPane .wr-l[data-wr^="live:"] .wr-e[data-wrb=""]')].slice(0,2).map(e=>e.textContent));
  const ren=async(x,to)=>{const c=await card(x);await s.admin(async d=>{await d.doc(c.ref.path).update({title:to,version:c.data().version+1,updatedAt:s.TS.now()})})};
  const pull=()=>p.evaluate(async()=>{fsMove(await storeFsLoad(true),storeFsBase.state);render()});
  await row(p,a).click();await sleep(700);await ren(a,a+'（別人改）');await pull();await sleep(300);
  ok((await typing(p)).endsWith(`|${a}（別人改）`),'游標停在那一行、還沒打：別人改的名稱會換上');
  await row(p,b).click();await sleep(700);await p.keyboard.press('End');await p.keyboard.type('我改');await ren(b,b+'他改');await pull();await sleep(300);
  ok((await typing(p)).endsWith(`|${b}我改`),'打到一半別人改了同一張：正在打的字不動');
  await p.keyboard.press('Enter');await p.waitForSelector('dialog[open]',{timeout:15000});await sleep(300);const t=await dlg(p);
  ok(/別人改過/.test(t)&&(await card(b+'他改'))!==null&&!(await card(b+'我改')),'存的時候問，不會悄悄蓋掉別人的 '+t);
  await p.locator('dialog[open] button',{hasText:'重新載入'}).click();await sleep(1500);ok(await has(p,b+'他改'),'選重新載入：換成別人改的');
  /* 新手練習 */
  await p.click(E('+rep'));await p.keyboard.type('練習前打的');await p.evaluate(()=>tourStart());await p.waitForFunction(()=>tourSand());await sleep(400);
  ok(!!(await saved('練習前打的')),'打到一半開始練習：先真的存好');
  await p.click(E('+rep'));await p.keyboard.type('練習中打的');await p.click('#tour [data-tourskip]');await sleep(2500);
  ok(!(await has(p,'練習中打的'))&&!(await card('練習中打的'))&&await has(p,'練習前打的')&&await p.$eval(E('+rep'),e=>e.textContent==='')&&!(await p.evaluate(()=>wrD.size)),'練習中打到一半按結束：不留、不會存');
  ok(!p.errs.length,'同時改沒有例外 '+p.errs.join())};
const more=async()=>{const p=await s.open({dept:'finance',role:'editor',sub:'more'});await p.waitForSelector(E('+rep'));
  const idle=()=>p.waitForFunction(()=>!editing&&!kpBusy()&&!fsBusy()&&!fsLeft(),null,{timeout:70000});
  const put=async(k,t)=>{await p.click(E(k));await p.keyboard.type(t);await p.keyboard.press('Enter');await p.waitForFunction(t=>state.events.some(e=>e.name===t),t)};
  await put('+rep','撞名件');await put('+rep','卡片件');await idle();await saved('撞名件');await saved('卡片件');
  /* 斷線時改名，這段時間別人也改了同一張：連上之後自己再存會撞到，要問，不能沒有聲音 */
  await p.ctx.route(DB,r=>r.abort());await row(p,'撞名件').click();await p.keyboard.press('End');await p.keyboard.type('我改');await p.keyboard.press('Enter');
  await p.waitForFunction(()=>fsLeft()&&!fsBusy(),null,{timeout:30000});const c=await card('撞名件');
  await s.admin(async d=>{await d.doc(c.ref.path).update({title:'撞名件他改',version:c.data().version+1,updatedAt:s.TS.now()})});
  await p.ctx.unroute(DB);await p.waitForSelector('dialog[open]',{timeout:70000});await sleep(300);const t=await dlg(p);
  ok(/別人改過/.test(t)&&await has(p,'撞名件我改')&&!!(await card('撞名件他改')),'斷線時別人也改了同一張：連上之後會問，不會蓋掉別人的、也不會沒有聲音 '+t);
  await p.locator('dialog[open] button',{hasText:'重新載入'}).click();await sleep(1500);ok(await has(p,'撞名件他改')&&await p.evaluate(()=>!fsLeft()&&leaveWait()===null),'選重新載入：換成別人改的，可以離開');
  /* 卡片正在存（會失敗）的時候在報告打了新的一行：放棄那張卡片，新的這一行不會一起不見 */
  await row(p,'卡片件').click();await sleep(700);await p.locator('#evDetail .lc:not(.lc-ghost) .ln-empty').click();await p.waitForFunction(()=>kp);await sleep(300);await p.keyboard.type('存不進去的字');
  await p.ctx.route(DB,async r=>{await sleep(2500);r.abort().catch(()=>{})});await p.keyboard.press('Escape');await p.waitForFunction(()=>!editing&&!!fsBusy());
  await p.click(E('+rep'));await p.keyboard.type('排隊件');await p.keyboard.press('Enter');
  await p.waitForFunction(()=>editing&&kpSt&&kpSt.st==='fail'&&!fsBusy(),null,{timeout:60000});await sleep(500);
  ok(await has(p,'排隊件')&&await p.evaluate(()=>fsLeftN()===1&&JSON.parse(snapshot).events.some(e=>e.name==='排隊件')),'卡片沒存成、同時打的新的一行：分開記，各算各的');
  const btn=async n=>{await p.waitForSelector('dialog[open]:not(.dlg-ghost)',{timeout:60000});await sleep(400);const t=await dlg(p);await p.locator('dialog[open]:not(.dlg-ghost) button',{hasText:n}).click();await sleep(700);return t};
  await p.locator('.dhead a,.dhead button').first().click();await btn('放棄修改');const t2=await btn('取消');
  ok(/還有 1 項修改沒有存進去/.test(t2)&&/d=finance/.test(p.url())&&await has(p,'排隊件')&&!(await p.evaluate(()=>JSON.stringify(state.events).includes('存不進去的字'))),'離開時放棄那張卡片的修改：新的一行還在，再問一次才走 '+t2);
  await p.evaluate(()=>tourReplay());await sleep(700);ok(!(await p.evaluate(()=>tourSand())),'還有沒存進去的：先不開始新手練習');
  await p.ctx.unroute(DB);ok(!!(await saved('排隊件')),'連上了自己存進去');await idle();
  /* 完成的卡片：說明寫到一半，到報告改它的名稱 */
  await put('+done','完成件');await idle();await sleep(900);await p.locator('#evDetail .lc:not(.lc-ghost) .ln-empty').click();await p.waitForFunction(()=>editing);await sleep(400);await p.keyboard.type('完成的說明');
  await row(p,'完成件').click({position:{x:4,y:8}});await p.waitForFunction(()=>!editing&&!fsBusy());await sleep(700);await p.keyboard.press('End');await p.keyboard.type('改');
  ok((await typing(p)).endsWith('|完成件改')&&await cur(p)==='完成件','完成的卡片寫到一半，到報告點它的名稱：卡片存好、還開著，游標留在那一行 '+await typing(p));
  await p.keyboard.press('Enter');const f=await saved('完成件改');ok(!!f&&JSON.stringify(f.data()).includes('完成的說明'),'名稱與說明都存進去');
  /* 網路慢：完成的卡片還在存，就在空白的一行連打兩件 */
  const lc='#evDetail .lc:not(.lc-ghost) ',desc=async(n,t)=>{await p.locator('#wkPane .wr-l[data-wr] .wr-e',{hasText:n}).first().click({position:{x:4,y:8}});await sleep(900);await p.locator(lc+'[data-dngo],'+lc+'[data-ev-edit]').first().click();await p.waitForFunction(()=>editing);await sleep(400);if(await p.evaluate(()=>!document.activeElement.matches('textarea')))throw Error('說明沒有打開');await p.keyboard.type(t)};
  await put('+done','慢件');await idle();await desc('慢件','慢的說明');await p.ctx.route(DB,async r=>{await sleep(1500);r.continue().catch(()=>{})});
  await row(p,'卡片件').click();await p.click(E('+done'));await p.keyboard.type('買水果');await p.keyboard.press('Enter');await p.keyboard.type('印海報');const mid=await typing(p);await p.keyboard.press('Enter');
  await p.waitForFunction(()=>state.events.some(e=>e.name==='印海報'));ok(mid==='+done|印海報'&&await has(p,'買水果'),'卡片還在存就連打兩件：各是一張，不會黏在一起 '+mid);
  await p.ctx.unroute(DB);await idle();ok(!!(await saved('買水果'))&&!!(await saved('印海報'))&&JSON.stringify((await saved('慢件')).data()).includes('慢的說明'),'三樣都存進去');
  /* 上一張沒存成、已經在寫別張：放棄的是上一張 */
  await put('+done','放棄件');await idle();await desc('放棄件','不要的說明');await p.ctx.route(DB,async r=>{await sleep(2000);r.abort().catch(()=>{})});await p.locator(lc+'button',{hasText:'儲存'}).first().click();
  await p.waitForFunction(()=>!editing);const cid=await p.evaluate(()=>state.events.find(e=>e.name==='排隊件').id);await p.locator(`#events .cp[data-cp="${cid}"]`).click();await sleep(700);await p.locator(lc+'.ln-empty').click();await p.waitForFunction(()=>kp);await p.keyboard.type('正在寫的');await btn('放棄修改');
  ok(await p.evaluate(()=>editing&&JSON.stringify(kpEv()).includes('正在寫的')&&!JSON.stringify(state.events).includes('不要的說明')&&!JSON.stringify(JSON.parse(snapshot).events).includes('不要的說明')),'放棄的是沒存成的那一張，正在寫的還在');
  await p.ctx.unroute(DB);await p.keyboard.press('Escape');await idle();ok(await until(async()=>JSON.stringify((await card('排隊件')).data()).includes('正在寫的'))&&!JSON.stringify((await card('放棄件')).data()).includes('不要的說明'),'連上之後：正在寫的存進去，放棄的沒有');
  /* 裝置真的斷網（整頁變成唯讀）：按 Enter 之後照樣可以打下一行 */
  await p.click(E('+rep'));await p.keyboard.type('飛航第一件');await p.ctx.setOffline(true);await sleep(500);await p.keyboard.press('Enter');await sleep(300);await p.keyboard.type('飛航第二件');
  ok(await typing(p)==='+rep|飛航第二件'&&await p.locator('#wkPane .wr-l',{hasText:'飛航第一件'}).count()>0,'斷網時按 Enter：報告看得到剛打的，游標還在，可以接著打 '+await typing(p));
  await p.keyboard.press('Enter');await p.waitForFunction(()=>state.events.some(e=>e.name==='飛航第二件'));await p.evaluate(()=>document.activeElement.blur());await p.waitForFunction(()=>fsLeft()&&!fsBusy(),null,{timeout:40000});await sleep(300);
  ok(await p.locator('#wkPane .wr-l',{hasText:'飛航第二件'}).count()>0,'離開那一行：報告照樣看得到還沒寫進去的');await p.ctx.setOffline(false);ok(!!(await saved('飛航第一件'))&&!!(await saved('飛航第二件')),'連上之後兩件都存進去');
  ok(!p.errs.length,'撞在一起沒有例外 '+p.errs.join())};
const pad=async()=>{const p=await s.open({dept:'rights',role:'editor',sub:'pad',w:1180,h:820,touch:true});await p.waitForSelector(E('+rep'));
  ok(await p.$$eval('#wkPane .wr-e',x=>x.every(e=>e.dataset.wre[0]==='+')),'觸控平板：只有空白的那一行可以打，點其他行是打開卡片');
  await p.locator('#wkPane .wr-l[data-wr^="live:"]').first().tap();await sleep(800);ok(!!(await cur(p))&&!(await p.evaluate(()=>document.activeElement.isContentEditable)),'點一行：打開卡片，不跳出鍵盤')};
await Promise.all([off,move,both,more,pad].filter(f=>!process.env.WR2||process.env.WR2.split(',').includes(f.name)).map(f=>f().catch(e=>ok(false,f.name+' 中斷：'+e.message.split('\n').slice(0,4).join(' ')))));
await s.close();done()})().catch(e=>{console.error(e);process.exit(1)});
