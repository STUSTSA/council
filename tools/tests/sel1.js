/* sel1：膠囊清單選到的那一顆＝反白（底＝文字色 --ink、字＝卡片底色 --blk），不再加框（2026-12-06）。
   即時回報、每週報告下面「這週完成」的膠囊共用同一條 .cp.sel；淺色、深色各量一次，紅字「報告」在反白底上對比至少 3。
   node sel1.js [截圖資料夾] */
const c=require('./common');const out=process.argv[2];
const lum=s=>{let m=s.match(/[\d.]+/g).map(Number);if(/^color\(/.test(s))m=m.map(v=>v*255);   /* color-mix 算出來是 color(srgb 0～1) */const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2])};
const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
(async()=>{let bad=0;const ok=(x,m)=>{console.log((x?'OK  ':'FAIL')+' '+m);if(!x)bad++};
const {b,mk}=await c.setup(__dirname+'/data_test.json');
for(const th of ['light','dark']){
  const p=await mk(1366,800,th,false);await p.waitForTimeout(1800);
  await p.waitForFunction(()=>!document.getElementById('splash'),null,{timeout:8000}).catch(()=>{});
  await p.evaluate(()=>{const a=state.events.filter(x=>!x.doneAt);a[0].report=true;delete a[0].reportAt;a[a.length-1].doneAt=ymd(new Date());window.__dn=a[a.length-1].id;renderEvents()});await p.waitForTimeout(400);
  await p.click('#events .cp[data-ev]:has(.cp-rp)');await p.waitForTimeout(900);
  const r=await p.evaluate(()=>{const tmp=document.createElement('i');document.body.append(tmp);const v=n=>{tmp.style.color='var('+n+')';return getComputedStyle(tmp).color};
    const e=document.querySelector('#events .cp.sel'),s=getComputedStyle(e),o=getComputedStyle(document.querySelector('#events .cp:not(.sel)')),rp=e.querySelector('.cp-rp');
    const x={n:document.querySelectorAll('#events .cp.sel').length,bg:s.backgroundColor,fg:s.color,sh:s.boxShadow,osh:o.boxShadow,obg:o.backgroundColor,tr:s.transitionProperty,ink:v('--ink'),blk:v('--blk'),rp:rp?getComputedStyle(rp).color:null,cur:e.getAttribute('aria-current')};tmp.remove();return x});
  ok(r.n===1&&r.cur==='true','['+th+'] 即時回報：選到一顆（aria-current）');
  ok(r.bg===r.ink&&r.fg===r.blk,'['+th+'] 選到的那顆底＝文字色、字＝卡片底色：'+r.bg+' / '+r.fg);
  ok(r.sh===r.osh&&!/inset/.test(r.sh),'['+th+'] 沒有框（陰影跟沒選到的一樣）：'+r.sh);
  ok(r.obg===r.blk,'['+th+'] 沒選到的照舊：'+r.obg);
  ok(/background-color/.test(r.tr)&&/(^|, )color/.test(r.tr),'['+th+'] 底色與字色都有過渡');
  ok(cr(r.fg,r.bg)>=7,'['+th+'] 名稱對比 '+cr(r.fg,r.bg).toFixed(1));
  if(r.rp)ok(cr(r.rp,r.bg)>=3,'['+th+'] 紅字「報告」對比 '+cr(r.rp,r.bg).toFixed(1));else ok(false,'['+th+'] 測試資料要有一顆標了報告');
  if(out)await p.screenshot({path:out+'/即時回報_'+(th==='light'?'淺色':'深色')+'_1366.png'});
  await p.keyboard.press('Escape');await p.waitForTimeout(500);
  await p.evaluate(()=>{state.weeks.push({id:'wsel',date:wkStart(today()),text:'權益部'});if(repWeek()===wkStart(today()))wkGo(wkStart(addDays(today(),-7)));else wkGo(wkStart(today()));render()});await p.waitForTimeout(500);   /* 完成的膠囊在「看以前的週」時、報告沒寫到它才列出來 */
  await p.evaluate(()=>{const w=wkCur(),e=state.events.find(x=>x.id===window.__dn);e.doneAt=w;render()});await p.waitForTimeout(400);
  await p.click('#wkPane .cp.done[data-done]:has(b)');await p.waitForTimeout(900);
  {
    const d=await p.evaluate(()=>{const e=document.querySelector('.cp.done.sel');if(!e)return null;const s=getComputedStyle(e),t=getComputedStyle(e.querySelector('.cp-d'));return {bg:s.backgroundColor,fg:s.color,op:s.opacity,d:t.color}});
    ok(d&&d.fg===r.blk&&d.bg===r.ink&&d.op==='1'&&d.d===d.fg,'['+th+'] 這週完成：選到的那顆同樣反白、不半透明，日期跟著字色');
    if(out)await p.screenshot({path:out+'/這週完成_'+(th==='light'?'淺色':'深色')+'_1366.png'})}
  ok(p.errs.length===0,'['+th+'] 沒有 console 錯誤 '+p.errs.join('|'));
  await p.close()}
await b.close();console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0)})();
