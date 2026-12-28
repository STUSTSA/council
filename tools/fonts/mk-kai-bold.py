"""從 core/fonts/tw-kai-common.woff2 做出粗體字檔 core/fonts/tw-kai-common-bold.woff2（2026-12-15，DievE 要「粗體標楷」）。
做法：把每個字的外框往外推 R 單位、轉角是圓的（pyclipper，整數座標），等於用圓筆把筆畫加粗；字寬不變。
2026-12-28 換掉原本的做法（八個方向各移一份再用 skia-pathops 聯集）：那套運算會算錯，十來個字缺筆畫
（「暮」幾乎整個不見、「錶」少一半），另有兩百來個字有小缺角，筆畫尾端還有鋸齒，檔案也大七成。做完一定跑 tools/tests/kai1.js，它逐字比對有沒有缺。
這是真的字型檔（靜態 TrueType），Chrome 存 PDF 會內嵌成 CID TrueType；瀏覽器自己加粗（合成粗體）會變 Type 3，iPhone 上會閃。
用法：pip install fonttools brotli pyclipper；在 repo 根目錄 python3 tools/fonts/mk-kai-bold.py（約一分鐘）。
字檔內容一換，sw.js 的 FONTS 名字也要跟著換（kai1.js 會說要換成什麼），不然存過舊檔的裝置會一直用舊的"""
import math,sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
import pyclipper as pc
R=float(sys.argv[1]) if len(sys.argv)>1 else 26
K,TOL=64,.6   # 座標放大幾倍再算（pyclipper 只收整數）；折線化簡的容許誤差（字型單位，一個字寬 1024）
SRC,DST='core/fonts/tw-kai-common.woff2','core/fonts/tw-kai-common-bold.woff2'
f=TTFont(SRC);gs=f.getGlyphSet();glyf=f['glyf']
def flat(n):
  """外框的二次曲線拆成折線（誤差約 0.15 單位），每一圈一串點"""
  out,cur=[],[];pen=DecomposingRecordingPen(gs);gs[n].draw(pen)
  for op,a in pen.value:
    if op=='moveTo':cur=[a[0]]
    elif op=='lineTo':cur.append(a[0])
    elif op=='qCurveTo':
      pts=list(a)
      if pts[-1] is None:   # 整圈都是控制點：從頭尾的中點開始
        pts.pop();s=((pts[0][0]+pts[-1][0])/2,(pts[0][1]+pts[-1][1])/2);cur=[s];pts.append(s)
      p=cur[-1]
      for i,c in enumerate(pts[:-1]):
        e=pts[-1] if i==len(pts)-2 else ((c[0]+pts[i+1][0])/2,(c[1]+pts[i+1][1])/2)
        k=max(1,math.ceil(math.sqrt(math.hypot(p[0]-2*c[0]+e[0],p[1]-2*c[1]+e[1])/.6)))
        cur+=[tuple((1-t)**2*p[j]+2*t*(1-t)*c[j]+t*t*e[j] for j in (0,1)) for t in (m/k for m in range(1,k+1))];p=e
    else:out.append(cur)
  return out
def thin(l,tol):
  """折線化簡（Douglas–Peucker）：封閉線先從第一點與離它最遠的點切成兩段"""
  n=len(l)
  if n<4:return l
  far=max(range(1,n),key=lambda i:(l[i][0]-l[0][0])**2+(l[i][1]-l[0][1])**2);keep,todo={0,far},[(0,far),(far,n)]
  while todo:
    a,b=todo.pop();p,q=l[a],l[b%n];dx,dy=q[0]-p[0],q[1]-p[1];L=math.hypot(dx,dy) or 1;m,k=tol,0
    for i in range(a+1,b):
      d=abs((l[i][0]-p[0])*dy-(l[i][1]-p[1])*dx)/L
      if d>m:m,k=d,i
    if k:keep.add(k);todo+=[(a,k),(k,b)]
  return [l[i] for i in sorted(keep)]
for n in f.getGlyphOrder():
  g=glyf[n]
  if g.isComposite() or g.numberOfContours<=0:continue
  o=pc.PyclipperOffset(2,.2*K);o.AddPaths(pc.SimplifyPolygons([[(round(x*K),round(y*K)) for x,y in c] for c in flat(n) if len(c)>2],pc.PFT_NONZERO),pc.JT_ROUND,pc.ET_CLOSEDPOLYGON)
  pen=TTGlyphPen(None)
  for c in o.Execute(R*K):
    q=[(round(x/K),round(y/K)) for x,y in reversed(thin(c,TOL*K))];q=[p for i,p in enumerate(q) if p!=q[i-1]]   # 反向：TrueType 外圈順時針
    if len(q)<3:continue
    pen.moveTo(q[0])
    for p in q[1:]:pen.lineTo(p)
    pen.closePath()
  glyf[n]=pen.glyph()
for n in f.getGlyphOrder():   # 左邊距（hmtx）要跟著變寬的外框改，不然整個字會往右偏 R 單位（原本的做法漏了）
  g=glyf[n];g.recalcBounds(glyf);f['hmtx'][n]=(f['hmtx'][n][0],g.xMin if g.numberOfContours else 0)
n=f['name']
for r in n.names:
  if r.nameID in(1,4,16):r.string=str(r.toUnicode())+' Bold'
  if r.nameID in(2,17):r.string='Bold'
  if r.nameID==6:r.string=str(r.toUnicode()).replace(' ','')+'-Bold'
f['OS/2'].usWeightClass=700;f['OS/2'].fsSelection=(f['OS/2'].fsSelection|0x20)&~0x40;f['head'].macStyle|=1
f.flavor='woff2';f.save(DST);print('ok',DST)
