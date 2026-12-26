/* trm1：學期分界的計算（core/js/term.js，2026-12-25）。不用瀏覽器、不用模擬器：在 Node 裡固定「今天」跑 term.js。
   開學前後（台北時間）哪一天開始只讀這學期、開學第一週多留前一週、第幾週、改開學日（往前、往後、舊格式、壞掉的值）、三個學期。
   執行：node tools/tests/trm1.js */
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.resolve(__dirname,'..','..'),SM=require(path.join(ROOT,'core/js/store-map.js')),src=fs.readFileSync(path.join(ROOT,'core/js/term.js'),'utf8');
/* 某個時刻（UTC）打開的頁面：回傳那一刻的 Term。emu＝firebase.emulator 設定、start＝dept/config.js 的開學日、store＝這台裝置的 localStorage */
const mk=(iso,{emu,start='2026-09-07',store={}}={})=>{const R=Date,at=R.parse(iso);class D extends R{constructor(...a){if(a.length)super(...a);else super(at)}static now(){return at}}
  const w={},ls={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=v}};
  vm.runInNewContext(src,{window:w,CFG:{firebase:{emulator:emu},term:{start}},StoreMap:SM,localStorage:ls,Date:D,JSON,Number,String,Math,Array,Set,Map});return w.Term};
let fails=0;const eq=(got,want,m)=>{const c=JSON.stringify(got)===JSON.stringify(want);console.log((c?'通過 ':'失敗 ')+m+(c?'':`：${JSON.stringify(got)}，應為 ${JSON.stringify(want)}`));if(!c)fails++};

let T=mk('2026-12-25T12:00:00Z');
eq([T.cut(),T.now().name,T.next().from,T.past().length,T.now().lo,T.now().hi],['','115 學年度上學期','2027-02-22',0,'','2027-02-22'],'第一個學期：不分界，下一個開學日是學校行事曆的 2027/2/22');
eq(mk('2027-02-21T15:59:00Z').cut(),'','開學前一天 23:59（台北）：還沒分界');
T=mk('2027-02-21T16:01:00Z');
eq([T.cut(),T.now().name,T.past().map(t=>t.id),T.next()],['2027-02-15','115 學年度下學期',['115up'],null],'開學當天 00:01（台北）：換學期，現行畫面多留前一週');
eq([mk('2027-02-28T15:59:00Z').cut(),mk('2027-02-28T16:01:00Z').cut(),mk('2027-06-10T00:00:00Z').cut()],['2027-02-15','2027-02-22','2027-02-22'],'第二週起從開學那一週讀起');
T=mk('2027-03-10T00:00:00Z');
eq([T.week('2026-10-27'),T.week('2026-12-15'),T.week('2027-02-21'),T.week('2027-02-22'),T.week('2027-03-10'),T.week('2026-09-01'),T.week('')],[8,15,24,1,3,0,0],'第幾週照那一天所在的學期算');
T.learn(['2026-09-07','2027-03-01']);eq([T.cut(),T.list().map(t=>t.from)],['2027-03-01',['2026-09-07','2027-03-01']],'同一個學期以總管理員改過的為準');
T.learn(['2026-09-07','2027-03-20']);eq([T.cut(),T.past().length],['',0],'開學日往後改：全部回到現行畫面');
T.learn('2026-09-07');eq(T.cut(),'2027-02-22','舊格式（一個日期）照樣讀');
T.learn('');eq([T.days(),T.cut()],[[],'2027-02-22'],'沒有改過：用內建的');
T.learn(['x','2027-02-30',5,null,'2027-13-01']);eq(T.days(),[],'不合格的日期不收');
T.learn(['2020-02-17']);eq([T.list().length,T.cut()],[2,'2027-02-22'],'比第一個學期還早的日期不收：填錯不會把資料收起來');
eq(mk('2027-03-10T00:00:00Z',{store:{'board-terms':'["2027-03-08"]'}}).cut(),'2027-03-01','這台裝置記得改過的開學日');
eq(mk('2027-03-10T00:00:00Z',{store:{'board-terms':'壞掉'}}).cut(),'2027-02-22','這台裝置的記錄壞掉：當成沒有');
T=mk('2027-02-24T04:00:00Z',{store:{'board-terms':'["2027-02-24"]'}});
eq([mk('2027-02-23T04:00:00Z',{store:{'board-terms':'["2027-02-24"]'}}).cut(),T.now().lo,T.past()[0].hi,T.cut()],['','2027-02-22','2027-02-22','2027-02-15'],'週三開學：前一天還沒分界，學期切在那一週的週一');
T=mk('2027-10-01T00:00:00Z',{store:{'board-terms':'["2026-09-07","2027-02-22","2027-09-13"]'}});
eq([T.now().name,T.cut(),T.past().map(t=>t.name)],['116 學年度上學期','2027-09-13',['115 學年度下學期','115 學年度上學期']],'第三個學期：過去的兩個學期由新到舊');
eq([T.has(T.list()[0],'2020-01-01'),T.has(T.list()[0],''),T.has(T.list()[0],'2027-02-22 09:00'),T.has(T.list()[1],'2027-02-22 09:00'),T.has(T.list()[1],'')],[true,true,false,true,false],'每一天只屬於一個學期；沒有日期的舊資料算在最早的學期');
eq([mk('2027-06-10T00:00:00Z',{emu:{host:'x'}}).cut(),mk('2027-06-10T00:00:00Z',{emu:{terms:true}}).cut()],['','2027-02-22'],'模擬器預設不分界（其他測試不受日期影響），terms:true 才分');
eq([mk('2027-06-10T00:00:00Z',{start:''}).cut(),mk('2026-08-01T00:00:00Z').now().id],['','115up'],'設定檔沒有開學日、還沒開學：不分界');
console.log(fails?`${fails} 項失敗`:'全部通過');process.exit(fails?1:0);
