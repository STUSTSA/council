/* 模擬器前面放一台慢吞吞的轉送：只有即時監聽（Listen/channel）的回應晚 ms 毫秒才到、順序不變，讀跟存照常（2026-12-27，做法來自驗收）。
   只把監聽的回呼晚一點叫不算數：資料庫程式手上已經是新的，測不出「問伺服器卻拿到監聽手上那一版」。
   const L=await require('./lagproxy.js')(p,s);  L.ms=2500;   p＝emu.js 的 s.open 開好的頁面（會重新整理一次）。例：agdate1.js 的「午」「酉」 */
const http=require('http');
module.exports=async(p,s)=>{const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':'),L={ms:0};
  const srv=http.createServer((q,r)=>{
    const up=http.request({host,port:+port,path:q.url,method:q.method,headers:q.headers},x=>{r.writeHead(x.statusCode,x.headers);
      if(!/Listen\/channel/.test(q.url))return x.pipe(r);
      r.flushHeaders();let last=0;const later=f=>{last=Math.max(last,Date.now()+L.ms);setTimeout(f,last-Date.now())};
      x.on('data',c=>later(()=>r.write(c)));x.on('end',()=>later(()=>r.end()));x.on('error',()=>r.destroy())});
    up.on('error',()=>r.destroy());q.pipe(up);r.on('close',()=>up.destroy())});
  await new Promise(k=>srv.listen(0,'127.0.0.1',k));srv.unref();
  const cfg=await (await fetch(s.BASE+'/dept/config.js')).text(),body=cfg.replace(new RegExp(`(emulator: \\{ host: "[^"]+", port: )${port}`),`$1${srv.address().port}`);if(body===cfg)throw new Error('換不到模擬器的埠');
  await p.ctx.route('**/dept/config.js*',r=>r.fulfill({contentType:'text/javascript',body}));await p.reload();await p.mine();return L};
