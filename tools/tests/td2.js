/* 「記住這台裝置」開頁就登入（卡片上的編輯鈕一進來就看得到；只印結果，沒有斷言）。固定 8300 埠。
   舊 GitHub 模式的功能，照 docs/architecture/legacy-removal.md 一起拆。2026-12-25：今日層收合那一半拿掉（畫面換成「未來一週」） */
const c=require('./common');(async()=>{const {b,mk,login}=await c.setup();
/* 記住這台裝置 → 重新整理 → 不用進設定就有編輯鈕 */
{const p=await mk(412,860,'light',true);
 console.log('before login authed',await p.evaluate(()=>document.body.classList.contains('authed')));
 await login(p);
 await p.evaluate(()=>{const m=meMember();return remSave(m)});
 console.log('remember saved',await p.evaluate(()=>!!remRead()));
 await p.reload();await p.waitForTimeout(2500);
 console.log('after reload loggedIn',await p.evaluate(()=>loggedIn()),'authed',await p.evaluate(()=>document.body.classList.contains('authed')),'setOpen',await p.evaluate(()=>setOpen));
 await p.click('.ev .ev-cap, .ev').catch(()=>{});await p.waitForTimeout(800);
 console.log('edit btn visible',await p.evaluate(()=>[...document.querySelectorAll('.card-edit-btn')].some(b=>b.offsetParent)));
 await p.screenshot({path:'td2_rem.png'});console.log('errs',p.errs);}
await b.close()})();
