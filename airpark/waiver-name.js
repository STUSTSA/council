/* 氣DAMN樂園：主網站和管理頁共用的小規則（兩邊都要用這一支，不要各寫一份）
   一、切結書 PDF 的檔名
   「氣DAMN樂園切結書_姓名_20261208.pdf」：日期是送出那天（沒有就用今天）；
   姓名去掉檔名不能用的字元（\ / : * ? " < > | 和控制字元）、連續空白縮成一個、最多 30 字，去掉後是空的就不放姓名那一段 */
"use strict";
window.waiverFileName=function(d){
  d=d||{};const t=new Date(d.at||Date.now()),z=n=>String(n).padStart(2,"0");
  const name=String(d.name||"").replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,"").replace(/\s+/g," ").trim().replace(/^\.+|\.+$/g,"").slice(0,30);
  return `氣DAMN樂園切結書_${name?name+"_":""}${t.getFullYear()}${z(t.getMonth()+1)}${z(t.getDate())}.pdf`;
};
/* 二、關係／電話（緊急聯絡人 emgRel、法定代理人 guardianRel）：紙上分「關係」「電話」兩格填（2026-12-08 起），
   資料照舊存成一個欄位「關係 / 電話」（規則、管理頁不用改）；PDF、家長頁用 split 拆回兩格。
   split 也看得懂之前一格自由填的（「父親 0987654321」「Mother / 0933…」「母親0912…」）：從後面找電話，找不到就整段當關係。
   isTel：電話格式（參加者手機、緊急聯絡人、法定代理人共用；規則 apTel 同一個條件）：只有數字和 + - ( ) # 空白、+ 只能在最前面，
   數字 7～15 個、全長 24 字以內。不限制固定碼數，外籍生的國際號碼（+63 917 123 4567）也可以（2026-12-08 DievE：「電話的部分不要限制固定碼數，有外籍生」） */
window.waiverRel=(()=>{
  const isTel=t=>(t=String(t??"").trim()).length<=24&&/^[+(]?[\d\-()# ]+$/.test(t)&&/^\d{7,15}$/.test(t.replace(/\D/g,""));
  const join=(rel,tel)=>`${String(rel??"").trim()} / ${String(tel??"").trim()}`;
  const tidy=s=>s.replace(/[\s\u3000,，、\/／:：\-]+$/,"").trim();
  function split(s){s=String(s??"").trim();if(!s)return {rel:"",tel:""};
    const i=s.lastIndexOf(" / ");if(i>=0&&isTel(s.slice(i+3)))return {rel:s.slice(0,i).trim(),tel:s.slice(i+3).trim()};
    const tk=s.split(/\s+/);let j=tk.length;while(j>0&&/^[+(]?[\d\-()#]+$/.test(tk[j-1]))j--;
    if(j<tk.length&&isTel(tk.slice(j).join(" ")))return {rel:tidy(tk.slice(0,j).join(" ")),tel:tk.slice(j).join(" ")};
    const m=s.match(/^(.*?)([+(]?\d[\d\-()#]{6,})$/);if(m&&isTel(m[2]))return {rel:tidy(m[1]),tel:m[2]};
    return {rel:s,tel:""}}
  return {isTel,join,split};
})();
