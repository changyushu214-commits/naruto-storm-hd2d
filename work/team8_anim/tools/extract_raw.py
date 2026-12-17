#!/usr/bin/env python3
"""Extract the 96 raw sprite sheets (the exact set shipped in the built v11 HTML)
into work/team8_anim/raw/<formId>.png. Source of truth for all derived frames."""
import base64, io, json, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WORK = os.path.dirname(ROOT)
CANDIDATES = [
    os.path.join(WORK, 'NARUTO_STORM_HD2D_85人連線版.html'),
]


def load_sprites():
    for p in CANDIDATES:
        if not os.path.exists(p):
            continue
        h = open(p, encoding='utf8').read()
        i = h.find('const ASSETS = ')
        if i < 0:
            continue
        j = h.find('\n', i)
        A = json.loads(h[i + 15:j].rstrip().rstrip(';'))
        return A['sprites']
    # fallback: base assets + hd batches
    A = json.load(open(os.path.join(os.path.dirname(WORK), 'upload', 'assets_85_v10_hd2d.json')))['sprites']
    for b in range(1, 5):
        A.update(json.load(open(os.path.join(WORK, 'hd2d_sprites', f'batch{b}.json'))))
    return A


def main():
    out = os.path.join(ROOT, 'raw')
    os.makedirs(out, exist_ok=True)
    sp = load_sprites()
    for k, v in sp.items():
        im = Image.open(io.BytesIO(base64.b64decode(v.split(',', 1)[1]))).convert('RGBA')
        im.save(os.path.join(out, k + '.png'))
    json.dump(sorted(sp.keys()), open(os.path.join(out, 'forms.json'), 'w'), indent=0)
    print('extracted', len(sp))


if __name__ == '__main__':
    main()
