"""配樂處理：裁頭尾空白、統一響度、轉 128 kbps，輸出到 public/assets/music/。

用法：python scripts/process-music.py [場景名 ...]
原檔放在 music/（不進 repo），檔名以「水滸 編號」開頭。
先量測再套用固定增益，保留原曲的強弱起伏。
"""
import json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'music', ROOT / 'public/assets/music'
NAMES = ['title', 'map', 'quiz', 'prep', 'menu', 'story', 'story-tense', 'bond',
         *[f'battle-{i}' for i in range(1, 9)],
         'judgment', 'boss', 'boss-final', 'duel', 'endless', 'raid', 'win', 'clear', 'lose', 'ending']
TRIM = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05'
TRIM = f'{TRIM},areverse,{TRIM},areverse'
LOUD = 'loudnorm=I=-16:TP=-1.5:LRA=11'


def ffmpeg(*args):
    r = subprocess.run(['ffmpeg', '-y', '-hide_banner', *map(str, args)], capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode:
        raise RuntimeError(r.stderr[-800:])
    return r.stderr


def convert(no, name):
    found = list(SRC.glob(f'水滸 {no:02d} *.mp3'))
    if len(found) != 1:
        return f'{name}: 找到 {len(found)} 個來源檔，略過'
    log = ffmpeg('-i', found[0], '-af', f'{TRIM},{LOUD}:print_format=json', '-f', 'null', '-')
    m = json.loads(re.findall(r'\{[^{}]+\}', log)[-1])
    # 固定增益，峰值不超過 -1.5 dB
    gain = min(-16 - float(m['input_i']), -1.5 - float(m['input_tp']))
    ffmpeg('-i', found[0], '-map', '0:a', '-map_metadata', '-1', '-af', f'{TRIM},volume={gain:.2f}dB',
           '-ac', 2, '-b:a', '128k', OUT / f'{name}.mp3')
    return f"{name}: {found[0].name}  原 {m['input_i']} LUFS，增益 {gain:+.1f} dB → {float(m['input_i']) + gain:.1f} LUFS"


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = [(i, n) for i, n in enumerate(NAMES, 1) if not sys.argv[1:] or n in sys.argv[1:]]
    with ThreadPoolExecutor(3) as pool:
        for line in pool.map(lambda j: convert(*j), jobs):
            print(line, flush=True)
