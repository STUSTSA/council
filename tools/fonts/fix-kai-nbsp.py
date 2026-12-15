"""全字庫正楷體的不換行空白（U+00A0）字形是一個方框（2026-12-15，DievE：會議資料空白行出現□；週報空白行用 &nbsp; 撐高）。
把 core/fonts/ 兩個常用字檔（一般、粗體）的 uni00A0 改成空的字形、寬度同一般空白。重做粗體檔（mk-kai-bold.py）後要再跑一次。
用法：pip install fonttools brotli；在 repo 根目錄 python3 tools/fonts/fix-kai-nbsp.py"""
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
for fn in ['core/fonts/tw-kai-common.woff2','core/fonts/tw-kai-common-bold.woff2']:
  f=TTFont(fn);g=f.getBestCmap()[0xa0];w=f['hmtx']['space'][0]
  f['glyf'][g]=TTGlyphPen(None).glyph();f['hmtx'][g]=(w,0);f.save(fn);print('ok',fn,g,w)
