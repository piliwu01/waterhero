"""從好漢全身圖自動裁出頭像（public/assets/heroes/head/<id>.png，160×160）。
找法：由上往下掃，每列找最長的一段不透明像素；第一段夠寬（>60px）的列就是頭（武器細，不會被當成頭）。"""
import glob, os, sys
from PIL import Image

OUT = 'public/assets/heroes/head'
SIZE = 160
ADJ = {}  # 個別微調：id -> (dx, dy, 邊長倍率)

def runs(row):
    best = (0, 0, 0)
    start = None
    for x, a in enumerate(row + [0]):
        if a > 40 and start is None: start = x
        elif a <= 40 and start is not None:
            if x - start > best[0]: best = (x - start, start, x)
            start = None
    return best

for f in sorted(glob.glob('public/assets/heroes/*.png')):
    hid = os.path.splitext(os.path.basename(f))[0]
    im = Image.open(f).convert('RGBA')
    w, h = im.size
    a = im.split()[3].load()
    rows = [[a[x, y] for x in range(w)] for y in range(h)]
    top = next(y for y in range(h) if runs(rows[y])[0] > 60)
    # 頭的左右範圍：頭頂往下 10～100px，各列最長段的最左與最右（含口鼻），取中點
    L, R = [], []
    for y in range(top + 10, min(h, top + 100)):
        n, st, e = runs(rows[y])
        if n > 60: L.append(st); R.append(e)
    L.sort(); R.sort()
    cx = (L[len(L) // 5] + R[len(R) * 4 // 5]) / 2
    dx, dy, k = ADJ.get(hid, (0, 0, 1))
    side = int(204 * k)
    # 耳朵和帽子在「第一段夠寬的列」上方，往上多留 40px
    y0 = top - 44 + dy
    box = (int(cx + dx - side / 2), int(y0), int(cx + dx + side / 2), int(y0 + side))
    crop = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    crop.paste(im.crop(box), (0, 0))
    crop.resize((SIZE, SIZE), Image.NEAREST).save(f'{OUT}/{hid}.png')
    print(hid, 'top', top, 'cx', round(cx))

# 對照表
fs = sorted(glob.glob(f'{OUT}/*.png'))
sheet = Image.new('RGBA', (10 * 170, ((len(fs) + 9) // 10) * 170), (58, 26, 12, 255))
for i, f in enumerate(fs):
    sheet.alpha_composite(Image.open(f), ((i % 10) * 170 + 5, (i // 10) * 170 + 5))
sheet.save('work/screenshots/hero-heads.png')
