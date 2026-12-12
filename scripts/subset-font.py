"""把思源宋體（Noto Serif TC，SIL OFL 開放授權）裁成遊戲用得到的字，輸出 public/assets/fonts/wh-serif.woff2。
用到的字＝src 與 index.html 裡的所有字（題目內文用黑體，不需要宋體），再加上 ASCII 與常用標點。新增文字後重跑：python scripts/subset-font.py
需要：pip install fonttools brotli；字型來源：本機 C:/Windows/Fonts/NotoSerifTC-VF.ttf（或用環境變數 WH_FONT 指定）。"""
import glob, io, os
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SRC = os.environ.get('WH_FONT', 'C:/Windows/Fonts/NotoSerifTC-VF.ttf')
files = glob.glob('src/**/*.ts', recursive=True) + glob.glob('src/**/*.css', recursive=True) + ['index.html']
chars = set(chr(c) for c in range(0x20, 0x7f)) | set('，。、！？：；「」『』（）《》〈〉…—・％＋－×÷／０１２３４５６７８９★☆')
for f in files:
    chars |= set(io.open(f, encoding='utf-8').read())
chars = {c for c in chars if ord(c) >= 0x20}
font = TTFont(SRC, lazy=False)
opts = subset.Options()
opts.flavor = 'woff2'
opts.layout_features = ['*']
opts.name_IDs = ['*']
opts.notdef_outline = True
sub = subset.Subsetter(opts)
sub.populate(text=''.join(sorted(chars)))
sub.subset(font)
# 只留 500～900 粗細（標題 700／900 為主），檔案小一點（要在裁字之後做）
if 'fvar' in font:
    font = instancer.instantiateVariableFont(font, {'wght': (500, 900)})
out = 'public/assets/fonts/wh-serif.woff2'
font.flavor = 'woff2'
font.save(out)
print(len(chars), 'chars ->', out, os.path.getsize(out) // 1024, 'KB')
