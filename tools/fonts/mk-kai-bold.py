"""從 core/fonts/tw-kai-common.woff2 做出粗體字檔 core/fonts/tw-kai-common-bold.woff2（2026-12-15，DievE 要「粗體標楷」）。
做法：每個字的外框跟往八個方向各移 R 單位的副本做聯集（skia-pathops），等於用圓筆把筆畫加粗；字寬不變。
這是真的字型檔（靜態 TrueType），Chrome 存 PDF 會內嵌成 CID TrueType；瀏覽器自己加粗（合成粗體）會變 Type 3，iPhone 上會閃。
用法：pip install fonttools brotli skia-pathops；在 repo 根目錄 python3 tools/fonts/mk-kai-bold.py"""
import math,sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
import pathops
R=float(sys.argv[1]) if len(sys.argv)>1 else 26
SRC,DST='core/fonts/tw-kai-common.woff2','core/fonts/tw-kai-common-bold.woff2'
f=TTFont(SRC);gs=f.getGlyphSet();glyf=f['glyf']
offs=[(0,0)]+[(R*math.cos(a*math.pi/4),R*math.sin(a*math.pi/4)) for a in range(8)]
for n in f.getGlyphOrder():
  g=glyf[n]
  if g.isComposite() or g.numberOfContours<=0:continue
  ps=[]
  for dx,dy in offs:
    p=pathops.Path();gs[n].draw(TransformPen(p.getPen(),(1,0,0,1,dx,dy)));ps.append(p)
  u=pathops.op(ps[0],ps[1],pathops.PathOp.UNION)
  for p in ps[2:]:u=pathops.op(u,p,pathops.PathOp.UNION)
  pen=TTGlyphPen(None);u.draw(Cu2QuPen(pen,1.0,reverse_direction=False));ng=pen.glyph();ng.recalcBounds(glyf);glyf[n]=ng
n=f['name']
for r in n.names:
  if r.nameID in(1,4,16):r.string=str(r.toUnicode())+' Bold'
  if r.nameID in(2,17):r.string='Bold'
  if r.nameID==6:r.string=str(r.toUnicode()).replace(' ','')+'-Bold'
f['OS/2'].usWeightClass=700;f['OS/2'].fsSelection=(f['OS/2'].fsSelection|0x20)&~0x40;f['head'].macStyle|=1
f.flavor='woff2';f.save(DST);print('ok',DST)
