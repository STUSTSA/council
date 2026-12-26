/* 核心｜音效（DESIGN-next 第十五節）：Web Audio 現場合成，不載音檔；短、軟、帶一點敲擊的質感。合成方式與每種音的參數照模擬頁（docs/預覽/新介面模擬.html 的 sfx）。
   十一種（名稱沿用模擬頁）：move 移動焦點、enter 進入、back 返回、tab 換頁、open 展開、check 勾選、ok 確認、no 否定、roll 滾動、tap 一般按鈕、fete 慶祝。
   - Sfx.play(名稱)：功能自己要出聲的地方（換焦點、進出、換頁、展開、換月、慶祝…；鍵盤、系統返回鍵、拖曳走到同一個函式也會響）。
   - 點擊的預設音（下面 CLICK）：在 window 的捕獲階段、各功能還沒改狀態之前看點到什麼；同一次點擊裡功能自己呼叫的 Sfx.play 蓋過它。
   - Sfx.result(成功?)：儲存的結果（save.js 的 persist、live.js 的 kpSave）：成功＝ok（這次操作已經響過就不再響，例如對話框按確定、完成的慶祝）；失敗＝no。
   一次操作只響一種：同一個工作（task）裡的呼叫先收著，工作結束才挑一個播（功能呼叫優先於點擊預設音，先到先播；慶祝最優先）；
   按下（pointerdown／keydown）之後已經響過，接著來的點擊預設音就不響（例如主頁卡片堆放開就換焦點，後面跟來的 click）；按下後移動超過 8px 才放開（拖曳）也不響。
   節流：同一種 40ms 內只響一次。音量：各音 .03–.22 照模擬頁，總音量 1（模擬頁 .5，2026-11-20 使用者反映太小而加倍）、後面接 DynamicsCompressor 防止疊音削波。
   開關是主頁設定層外觀的「音效」（theme.js 的 UI.get().sound，存在這台裝置，預設開）；關閉時不建立 AudioContext、不出聲。
   AudioContext 只在使用者操作（按下、放開、點擊、按鍵）時建立或 resume，或在操作後 1 秒內要出聲時建立；不用 <audio> 播靜音檔之類的方式解除系統靜音。
   例外：還沒操作過就先滾滾輪（電腦從部門回到主頁＝新的一頁，直接滾）時，這一頁試著建立一次——瀏覽器允許（同網站點過後換頁過來、安裝成 App）就有聲，不允許就停在 suspended 等第一次按下。
   不出聲的情況：音效關閉；第一次按下或按鍵之前（上面滾輪的例外除外）；分頁在背景（document.hidden）；瀏覽器沒有 Web Audio；iPhone 靜音開關開著（Web Audio 跟著系統靜音）。
   減少動態（prefers-reduced-motion）不影響音效。 */
const Sfx=(()=>{
  let ctx=null,out=null,nz=null,pend=null,gestAt=-1e9,fired=false,down=null,waiting=[],stuck=false,dead=false,probeT=0,probeC=0,lastBuild=-1e9;
  const last={},now=()=>performance.now();
  const LEAD=.02;   /* 每個音往後排 20ms：剛啟動的音訊裝置頭幾毫秒常被吃掉，短音（約 0.1 秒）會整個聽不到 */
  const WAIT=1500,REBUILD=2000;   /* 等 resume 最久 1.5 秒（超過就不排，免得很晚才響）；重建 context 至少隔 2 秒 */
  const on=()=>{try{return UI.get().sound!==false}catch(_){return true}};
  /* 生命週期（全站只有這一個 AudioContext，這一份程式是唯一的管理者）：
     - 建立：只在使用者操作裡（init）。建立失敗（瀏覽器的同時 context 上限、沒有 Web Audio）只回傳 false，下一次操作再試，不丟例外。
     - 喚醒：每一次使用者操作（按下、放開、點擊、按鍵）與切回前景、從往返快取還原（pageshow）都 resume——任何狀態（suspended、iOS 的 interrupted）都一樣。
       不因為還原頁面就丟掉 context：以前 pageshow 丟掉重建、resume 等 300ms 沒回來也重建，慢的裝置每響一下就關一個開一個，
       累積到瀏覽器的上限（Chrome 約 6 個）後 new AudioContext 一直失敗＝整頁從此沒聲音。
     - 重建（retire）：只有 context 已經 closed，或「操作過卻 1.5 秒都 resume 不起來」又隔了 2 秒以上，才在下一次使用者操作裡關掉舊的、開一個新的。 */
  function retire(){const c=ctx;ctx=out=nz=null;waiting=[];stuck=false;dead=false;probeT=0;try{c&&c.state!=="closed"&&c.close&&c.close().catch(()=>{})}catch(_){}}
  function init(){
    if(ctx&&ctx.state==="closed")retire();
    if(ctx)return true;
    try{
      const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;
      const c=new AC();ctx=c;out=c.createGain();out.gain.value=1;   /* 總音量（原 .5，2026-11-20 加倍）；後面接壓縮器，疊音（慶祝）不會削波破音 */
      const cp=c.createDynamicsCompressor();cp.threshold.value=-14;cp.knee.value=12;cp.ratio.value=6;cp.attack.value=.003;cp.release.value=.15;out.connect(cp);cp.connect(c.destination);
      const b=c.createBuffer(1,Math.round(c.sampleRate*.05),c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);nz=b;
      c.onstatechange=()=>{if(ctx===c)drain()};
      /* 在使用者操作裡先播一段無聲的短 buffer：iOS 要真的 start 過一個節點才算解鎖（不用 <audio> 靜音檔） */
      try{const u=c.createBufferSource();u.buffer=c.createBuffer(1,1,c.sampleRate);u.connect(c.destination);u.start(0)}catch(_){}
      return true;
    }catch(_){ctx=out=nz=null;return false}
  }
  /* context 跑起來了：把等著的音排進去（超過 WAIT 的丟掉），並清掉「卡住」旗標 */
  function drain(){
    if(!ctx||ctx.state!=="running")return;stuck=false;
    const w=waiting;waiting=[];const t=now();w.forEach(x=>{if(x.c===ctx&&t-x.t<WAIT)x.go()});
  }
  /* 一個音：f0→f1（Hz）、長度、音量、波形、延遲（秒） */
  function tone(f0,f1,dur,vol,type="sine",at=0){const t=ctx.currentTime+LEAD+at,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);if(f1!==f0)o.frequency.exponentialRampToValueAtTime(f1,t+dur);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(out);o.start(t);o.stop(t+dur+.03)}
  /* 敲擊聲：一小段雜訊過帶通濾波 */
  function tick(vol,freq=2600,at=0){const t=ctx.currentTime+LEAD+at,n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();n.buffer=nz;f.type="bandpass";f.frequency.value=freq;f.Q.value=1.2;
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+.035);n.connect(f).connect(g).connect(out);n.start(t)}
  const K={
    move(){tick(.22,3000);tone(1320,1040,.05,.1,"triangle")},
    enter(){tone(523,784,.1,.14);tone(1047,1568,.14,.08,"sine",.06);tick(.14,2000)},
    back(){tone(784,494,.11,.13);tick(.1,1500)},
    tab(){tick(.14,2600);tone(660,880,.07,.11,"triangle")},
    open(){tick(.12,1800);tone(520,780,.09,.13)},
    check(){tick(.2,3200);tone(1200,1700,.05,.09)},
    ok(){tone(784,784,.08,.13);tone(1175,1175,.18,.11,"sine",.07)},
    no(){tone(300,170,.13,.15,"triangle");tick(.12,900)},
    roll(){tick(.12,3600);tone(1800,1500,.02,.03,"square")},
    tap(){tick(.16,2200);tone(880,700,.045,.08)},
    fete(){[523,659,784,1047,1319].forEach((f,i)=>{tone(f,f,.22,.13,"triangle",i*.11);tone(f*2,f*2,.16,.05,"sine",i*.11+.03)});
      [0,.04,.3,.42,.66,.8,1.02,1.2,1.45].forEach((t,i)=>tick(.1,3000+i*260,.55+t));[1047,1319,1568].forEach(f=>tone(f,f,.9,.07,"sine",.62));tone(2093,2093,.5,.04,"sine",1.1)},
  };
  /* 使用者操作或回到前景的當下：建立或喚醒 AudioContext（音效關閉時不建立）。
     卡住（上次操作等了 1.5 秒都沒跑起來）又隔了 2 秒以上：只在真的使用者操作裡（gesture）關掉舊的、重建一個新的 */
  /* 輸出裝置死掉的偵測：state 是 running，但 currentTime 隔了 0.8 秒以上還是沒在走（電腦的音訊輸出睡著、藍牙耳機斷線、被別的程式搶走）。
     這種 context 不會自己恢復，也不會丟任何事件；標成 dead，下一次使用者操作時重建 */
  function probe(){const t=now(),c=ctx.currentTime;
    if(probeT&&t-probeT>800){dead=c-probeC<.05;probeT=t;probeC=c}else if(!probeT){probeT=t;probeC=c}}
  function wake(gesture){
    if(!on()||(!gesture&&!ctx))return;   /* 沒有操作又還沒有 context：不建立 */
    try{
      if(ctx&&ctx.state==="running")probe();
      if(gesture&&ctx&&((stuck&&ctx.state!=="running")||dead)&&now()-lastBuild>REBUILD){lastBuild=now();retire()}
      if(!init())return;
      if(ctx.state!=="running")ctx.resume().then(drain,()=>{});
    }catch(_){}
  }
  function fire(k){
    if(!on()||document.hidden||!K[k])return;
    const t=now(),fresh=t-gestAt<1000;
    if(ctx&&ctx.state==="closed")retire();
    if(!ctx&&!(fresh&&init()))return;   /* 還沒有操作過：不建立（剛在設定裡打開音效的那一下例外：操作後 1 秒內） */
    fired=true;if(t-(last[k]||-1e9)<40)return;last[k]=t;
    const go=()=>{try{K[k]()}catch(_){}};
    if(ctx.state==="running"){go();return}
    /* 還沒在跑（剛開的 context 一開始是 suspended；被系統暫停後也是）：等它真的跑起來（drain）才排音，resume 的同時排會被吃掉。
       等超過 WAIT 還沒起來＝卡住：這些音不要了，標記卡住，下一次使用者操作才重建（wake） */
    const c=ctx;waiting.push({go,t,c});c.resume().then(drain,()=>{});
    setTimeout(()=>{if(ctx===c&&c.state!=="running"){waiting=waiting.filter(x=>x.c!==c);if(gestAt>0)stuck=true}},WAIT);   /* 還沒操作過（滾輪先建立、瀏覽器不放行）不算卡住：第一次按下 resume 就好，不用重建 */
  }
  function flush(){const p=pend;pend=null;if(p)fire(p.k)}
  /* 收著，這個工作結束才播；pri：1＝點擊預設音、2＝功能呼叫、3＝慶祝。比收著的高才換掉（同級先到先播） */
  function queue(k,pri){if(!K[k])return;if(!pend)setTimeout(flush,0);else if(pri<=pend.pri)return;pend={k,pri}}
  const play=k=>queue(k,k==="fete"?3:2);
  const result=ok=>{if(!ok)play("no");else if(!fired&&!pend)play("ok")};

  /* 點擊的預設音：由上往下第一個符合的。""＝不響（功能自己決定，或等儲存結果） */
  const CLICK=[
    [".hm-wc,.hm-tile,#dlg [data-act],[data-tlgo],[data-edsave],[aria-disabled='true'],#wkBar,[data-lcwk],[data-wsx],[data-wrstep],[data-wr]",""],   /* 每週報告（week.js）：打開、收起、換週、打開卡片都由那邊的函式響 */
    ["#setBtn[aria-expanded='true'],#notiBtn[aria-pressed='true'],.csel.open>.csel-btn,[data-calmon][aria-expanded='true'],[data-lcback],[data-tdclose],.hm-ly-x,.dh-home","back"],
    ["#tabbar .tab,#notiBtn,[role='tab'],[data-lctool],[data-lcstep],[data-kptm]","tab"],
    ["[data-cp],[data-jump],[data-set],[data-hub]","enter"],
    ["#setBtn,.csel-btn,[data-calmon],[data-lcpa],[aria-haspopup],.nd-card.today,summary","open"],   /* 今日卡片：按壓回彈後才打開今日層，音在按下的當下響 */
    ["[data-kpck],[role='checkbox'],[role='switch'],[role='radio'],input[type='checkbox'],input[type='radio'],.fld-check,.chip,[data-evrep],[data-teplc],[data-teiss]","check"],
    ["[data-evfx='ok'],[data-iffx='ok']","ok"],
    ["[data-evfx='cancel'],[data-iffx='cancel'],[data-edcancel],[data-evfx='del'],[data-iffx='del'],[data-stgdel],[data-kpdel],[data-kptdel],[data-kplkdel],.danger-btn,.danger-solid","no"],
    ["button,[role='button'],a[href],.csel-opt,[data-calday],[data-calset]","tap"],
  ];
  const clickKind=t=>{if(!t||!t.closest)return "";for(const [s,k] of CLICK)if(t.closest(s))return k;return ""};
  const begin=()=>{gestAt=now();wake(true)};
  /* 切回前景、從返回／快取還原頁面：喚醒（沒有操作時瀏覽器可能拒絕，下一次操作的 begin 會再喚醒）；不丟掉 context */
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)wake(false)});addEventListener("pageshow",()=>wake(false));addEventListener("focus",()=>wake(false));
  /* 滾輪、滑鼠移動不是「使用者啟用」手勢，但頁面操作過就有粘性啟用，resume() 照樣有效：電腦上只用滾輪的時候，context 被暫停或輸出裝置死掉也要能救回來（以前只有按下、按鍵才喚醒，滾輪響完後面就一路沒聲音）。
     沒有 context（這一頁還沒操作過，例如電腦從部門回到主頁就直接滾）：試著建立一次（wheelTry，每頁只試一次）。同網站點過後換頁過來或安裝成 App 時瀏覽器會放行；
     不放行就停在 suspended，等第一次按下喚醒同一個，不重建。100ms 節流 */
  let wheelT=0,wheelTry=false;addEventListener("wheel",()=>{const t=now();if(t-wheelT<100)return;wheelT=t;if(!ctx){if(wheelTry)return;wheelTry=true}wake(true)},{capture:true,passive:true});
  addEventListener("pointerdown",e=>{fired=false;down={x:e.clientX,y:e.clientY};begin()},true);
  addEventListener("keydown",e=>{if(!e.repeat)fired=false;down=null;begin()},true);
  addEventListener("pointerup",begin,true);addEventListener("touchend",begin,true);   /* 觸控：瀏覽器把放開當成「使用者操作」，在這裡才能喚醒 */
  addEventListener("click",e=>{begin();
    const drag=down&&e.detail>0&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8;
    const k=drag||fired?"":clickKind(e.target);if(k)queue(k,1)},true);
  return {play,result};
})();
