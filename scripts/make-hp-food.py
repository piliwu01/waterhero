"""產生血量條的像素圖：貓（好漢）用小魚乾→魚骨、狗（敵人）用雞腿→骨頭。
每種食物兩張同尺寸、完全對齊的圖：full（有肉）與 bone（啃光）。
遊戲裡先畫 bone，再把 full 依血量從左邊裁一段蓋上去。
用法：python scripts/make-hp-food.py"""
from PIL import Image, ImageDraw
W, H = 64, 16
OUT = 'public/assets/ui/'
INK = (42, 26, 14, 255)
BONE, BONE_D = (244, 236, 214, 255), (190, 176, 150, 255)

def canvas():
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)

def outline(im):
    """在不透明像素外圍加一圈深色描邊（像素風）。"""
    src = im.copy(); px = src.load(); o = im.load()
    for y in range(H):
        for x in range(W):
            if px[x, y][3]: continue
            if any(0 <= x+dx < W and 0 <= y+dy < H and px[x+dx, y+dy][3] for dx, dy in ((1,0),(-1,0),(0,1),(0,-1))):
                o[x, y] = INK
    return im

# ── 小魚乾（頭在左、尾在右） ──
GOLD, GOLD_D, GOLD_L = (222, 168, 70, 255), (160, 102, 40, 255), (247, 214, 140, 255)
def fish_body(d, fill):
    d.polygon([(8, 3), (30, 2), (46, 4), (54, 7), (54, 8), (46, 12), (30, 14), (8, 13)], fill=fill)
def fish_full():
    im, d = canvas()
    d.polygon([(51, 8), (62, 2), (59, 8), (62, 14)], fill=GOLD_D)          # 尾鰭
    fish_body(d, GOLD)
    d.polygon([(12, 3), (30, 2), (46, 4), (52, 6), (12, 6)], fill=GOLD_D)   # 背部較深
    d.polygon([(14, 11), (30, 12), (44, 11), (30, 13), (14, 12)], fill=GOLD_L)  # 肚子亮
    d.ellipse((2, 3, 16, 13), fill=GOLD)                                    # 頭
    d.line((15, 4, 15, 12), fill=GOLD_D)                                    # 鰓線
    d.rectangle((6, 6, 7, 7), fill=(255, 255, 255, 255)); d.point((7, 7), fill=INK)  # 眼睛
    for x in range(21, 49, 6): d.line((x, 8, x + 2, 8), fill=GOLD_D)        # 烤紋
    return outline(im)
def fish_bone():
    im, d = canvas()
    d.polygon([(51, 8), (62, 2), (59, 8), (62, 14)], fill=BONE_D)           # 尾鰭骨
    d.ellipse((2, 3, 16, 13), fill=BONE)                                    # 魚頭骨
    d.rectangle((6, 6, 7, 7), fill=INK)                                     # 眼窩
    d.rectangle((16, 7, 53, 8), fill=BONE)                                  # 脊椎
    for x in range(20, 50, 5):                                              # 魚刺
        d.line((x, 6, x + 2, 3), fill=BONE); d.line((x, 9, x + 2, 12), fill=BONE)
    return outline(im)

# ── 雞腿（肉在左、骨頭握把在右） ──
MEAT, MEAT_D, MEAT_L = (196, 104, 44, 255), (128, 58, 22, 255), (236, 150, 74, 255)
def leg_bone(d):
    d.rectangle((8, 6, 56, 9), fill=BONE)                                   # 骨身
    for cx in (58, 58): d.ellipse((54, 1, 61, 7), fill=BONE); d.ellipse((54, 8, 61, 14), fill=BONE)  # 右端骨節
    d.ellipse((3, 3, 11, 12), fill=BONE)                                    # 左端關節
    d.line((9, 9, 55, 9), fill=BONE_D)
def drum_full():
    im, d = canvas()
    leg_bone(d)
    d.ellipse((1, 1, 44, 15), fill=MEAT)                                    # 腿肉
    d.ellipse((5, 3, 30, 8), fill=MEAT_L)                                   # 油亮反光
    d.rectangle((6, 12, 38, 13), fill=MEAT_D)                               # 底部焦色
    d.polygon([(40, 4), (48, 6), (48, 9), (40, 12)], fill=MEAT)             # 收尾到骨頭
    for x in (14, 22, 30): d.point((x, 10), fill=MEAT_D)
    return outline(im)
def drum_bone():
    im, d = canvas(); leg_bone(d); return outline(im)

for name, im in [('hp-fish-full', fish_full()), ('hp-fish-bone', fish_bone()), ('hp-leg-full', drum_full()), ('hp-leg-bone', drum_bone())]:
    im.save(OUT + name + '.png')
# 預覽（放大 6 倍，含 100/60/30/0%）
prev = Image.new('RGBA', (W*6*4 + 30, H*6*2 + 20), (40, 52, 64, 255))
for row, kind in enumerate(['fish', 'leg']):
    full, bone = Image.open(f'{OUT}hp-{kind}-full.png'), Image.open(f'{OUT}hp-{kind}-bone.png')
    slot = (0, 64) if kind == 'fish' else (0, 46)
    for col, r in enumerate([1, .6, .3, 0]):
        im = bone.copy(); cut = round(slot[0] + (slot[1]-slot[0])*r)
        if cut: im.alpha_composite(full.crop((0, 0, cut, H)), (0, 0))
        prev.alpha_composite(im.resize((W*6, H*6), Image.NEAREST), (col*(W*6+10), row*(H*6+20)))
prev.save('work/screenshots/hp-food-preview.png')
