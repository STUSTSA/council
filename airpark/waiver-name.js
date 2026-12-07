/* 氣DAMN樂園：切結書 PDF 的檔名規則（主網站和管理頁共用，兩邊都要用這一支，不要各寫一份）
   「氣DAMN樂園切結書_姓名_20261208.pdf」：日期是送出那天（沒有就用今天）；
   姓名去掉檔名不能用的字元（\ / : * ? " < > | 和控制字元）、連續空白縮成一個、最多 30 字，去掉後是空的就不放姓名那一段 */
"use strict";
window.waiverFileName=function(d){
  d=d||{};const t=new Date(d.at||Date.now()),z=n=>String(n).padStart(2,"0");
  const name=String(d.name||"").replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,"").replace(/\s+/g," ").trim().replace(/^\.+|\.+$/g,"").slice(0,30);
  return `氣DAMN樂園切結書_${name?name+"_":""}${t.getFullYear()}${z(t.getMonth()+1)}${z(t.getDate())}.pdf`;
};
