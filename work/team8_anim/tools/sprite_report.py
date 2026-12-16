#!/usr/bin/env python3
"""Contact sheets + qa_report.md + index.json for team8 forms."""
import json, os
import numpy as np
from PIL import Image, ImageDraw

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
SRC = os.path.join(REPO, 'work', 'team8_anim', 'src')
PAL = np.array([[0, 0, 0], [255, 0, 0], [0, 200, 0], [0, 120, 255], [255, 255, 0], [255, 0, 255], [0, 255, 255], [255, 140, 0], [160, 160, 160]], np.uint8)


def main():
    ids = sorted(d for d in os.listdir(SRC) if os.path.exists(os.path.join(SRC, d, 'meta.json')))
    os.makedirs(os.path.join(SRC, 'contact'), exist_ok=True)
    idx = {}
    lines = ['# Sprite QA report (team8 / sprite-art)', '',
             'Pipeline: `tools/sprite_process.py` (extract → per-frame QA → premultiplied Lanczos upscale, alpha cleanup, colour decontamination, unsharp, uniform 2px outline, luminance match) and `tools/sprite_masks.py` (heuristic capsule part-labelling). '
             'No AI generation; only processing of existing sprites. Output 256x256 cells, baseline y=248, body height ≈208px idle.', '',
             'Contact sheet per form: top row = processed cells on checkerboard-free grey, bottom row = part labels (1 head red, 2 torso green, 3 arm_back blue, 4 arm_front yellow, 5 leg_back magenta, 6 leg_front cyan, 7 weapon/fx orange, 8 accessory grey).', '',
             '| form | source | scale | fixed frames | flags | contact |', '|---|---|---|---|---|---|']
    tot_fixed = tot_crop = 0
    for fid in ids:
        d = os.path.join(SRC, fid)
        m = json.load(open(os.path.join(d, 'meta.json')))
        sh = Image.open(os.path.join(d, 'sheet.png')).convert('RGBA')
        pt = np.array(Image.open(os.path.join(d, 'parts.png')))
        bg = Image.new('RGBA', sh.size, (96, 100, 120, 255)); bg.alpha_composite(sh)
        pl = Image.fromarray(PAL[pt]).convert('RGBA')
        W = Image.new('RGBA', (2048, 512)); W.paste(bg, (0, 0)); W.paste(pl, (0, 256))
        dr = ImageDraw.Draw(W)
        for i in range(8):
            dr.line([(i * 256, 0), (i * 256, 512)], fill=(255, 255, 255, 80))
            dr.line([(i * 256, 248), (i * 256 + 256, 248)], fill=(255, 255, 0, 90))
        dr.text((4, 2), fid, fill=(255, 255, 255, 255))
        W.convert('RGB').resize((1024, 256)).save(os.path.join(SRC, 'contact', fid + '.png'), optimize=True)
        qa = m['qa']
        fl = {}
        for f in qa['frames']:
            for k in f['issues']: fl[k] = fl.get(k, 0) + 1
            if f.get('cropped_out'): fl['cropped_out'] = fl.get('cropped_out', 0) + 1
            if f.get('recentered'): fl['recentered'] = fl.get('recentered', 0) + 1
        tot_fixed += len(qa['fixedFrames']); tot_crop += fl.get('cropped_out', 0)
        flags = ', '.join('%s×%d' % kv for kv in fl.items()) or 'clean'
        lines.append('| %s | %s | %.2f | %s | %s | ![](contact/%s.png) |' % (fid, qa['source'], m['srcScale'], qa['fixedFrames'] or '-', flags, fid))
        idx[fid] = {'status': 'done', 'w': 2048, 'h': 256}
    lines[2:2] = ['**Totals:** %d forms, %d frames replaced (broken), %d output frames touching cell edge.' % (len(ids), tot_fixed, tot_crop),
                  '`fringing` = source alpha had >25% soft edge pixels (halo risk); all were rebuilt with decontaminated colour + crisp 1px AA alpha. `recentered` = body centre drifted >22% from cell centre and was shifted.', '']
    open(os.path.join(SRC, 'qa_report.md'), 'w').write('\n'.join(lines) + '\n')
    json.dump({'forms': idx}, open(os.path.join(SRC, 'index.json'), 'w'))
    print(len(ids), tot_fixed, tot_crop)


if __name__ == '__main__':
    main()
