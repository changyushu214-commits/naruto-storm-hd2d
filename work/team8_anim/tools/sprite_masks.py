#!/usr/bin/env python3
"""Heuristic part-mask + joints generator for the normalized 256x256 sheets.
Part ids: 0 none,1 head,2 torso,3 arm_back,4 arm_front,5 leg_back,6 leg_front,7 weapon,8 accessory.
Each alpha>0 pixel gets exactly one label (nearest weighted capsule). Output: <id>/parts.png, <id>/meta.json (merged), index.json.
Usage: sprite_masks.py [form ...]
"""
import json, os, sys
import numpy as np, cv2
from PIL import Image

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
SRC = os.path.join(REPO, 'work', 'team8_anim', 'src')
CELL = 256


def seg_dist(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    l2 = vx * vx + vy * vy + 1e-6
    t = np.clip(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1)
    return np.hypot(px - (ax + t * vx), py - (ay + t * vy))


def analyse(rgba):
    a = rgba[..., 3] > 0
    m = a.astype(np.uint8)
    # main body = component containing the most mass after closing small gaps
    mc = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lab, st, cen = cv2.connectedComponentsWithStats(mc, connectivity=8)
    if n <= 1:
        return None
    # body = largest component by area
    bi = 1 + int(np.argmax(st[1:, 4]))
    body = (lab == bi) & a
    other = a & ~body
    ys, xs = np.where(body)
    top, bot = ys.min(), ys.max()
    H = bot - top + 1
    # head: top rows window
    rows = ys < top + 0.16 * H
    hx = np.median(xs[rows])
    # trim window ±0.16H around hx for head centre
    sel = rows & (abs(xs - hx) < 0.18 * H)
    hcx = xs[sel].mean() if sel.any() else hx
    hcy = top + 0.10 * H
    hr = 0.13 * H
    neck = (hcx, top + 0.21 * H)
    hip = (hcx * 0.5 + 128 * 0.5 if False else None)
    # hip centre x: x-median of mid rows (torso zone)
    zone = (ys > top + 0.40 * H) & (ys < top + 0.58 * H)
    hipx = float(np.median(xs[zone])) if zone.any() else 128.0
    hipy = top + 0.55 * H
    chest = ((neck[0] + hipx) / 2, (neck[1] + hipy) / 2)
    return dict(body=body, other=other, top=top, bot=bot, H=H, head=(hcx, hcy, hr), neck=neck,
                hip=(hipx, hipy), chest=chest, xs=xs, ys=ys)


def label_frame(rgba, fi):
    h, w = rgba.shape[:2]
    out = np.zeros((h, w), np.uint8)
    an = analyse(rgba)
    joints = None
    if an is None:
        return out, None
    H = an['H']
    hcx, hcy, hr = an['head']
    nx, ny = an['neck']
    hx, hy = an['hip']
    body = an['body']
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    # shoulders: torso half-width ~0.11H, front side to the right (facing right)
    sw = 0.09 * H
    sb = (nx - sw * 0.6, ny + 0.05 * H)
    sf = (nx + sw * 0.6, ny + 0.05 * H)
    ys, xs = an['ys'], an['xs']
    # hands: extreme body pixels in arm band
    band = (ys > ny - 0.02 * H) & (ys < hy + 0.05 * H)
    def far(sel, score):
        if not sel.any(): return None
        i = np.argmax(np.where(sel, score, -1e9))
        return (float(xs[i]), float(ys[i]))
    tw = 0.13 * H  # torso half width for exclusion
    # front hand: max x in band, beyond torso
    hf = far(band, xs.astype(np.float32))
    if hf is None or hf[0] < nx + tw: hf = (sf[0] + 0.05 * H, sf[1] + 0.22 * H)
    hb = far(band & (xs < nx), -xs.astype(np.float32))
    if hb is None or hb[0] > nx - tw * 0.8: hb = (sb[0] - 0.03 * H, sb[1] + 0.22 * H)
    # feet: leg zone
    lz = ys > hy
    left = lz & (xs < hx + 2)
    right = lz & (xs >= hx + 2)
    ff = far(right, ys * 1.0 + xs * 0.35) or (hx + 0.1 * H, an['bot'])
    fb = far(left, ys * 1.0 - xs * 0.15) or (hx - 0.1 * H, an['bot'])
    hipf = (hx + 0.03 * H, hy); hipb = (hx - 0.03 * H, hy)
    # capsules: (name,id,A,B,radius)
    caps = [
        (1, (hcx, hcy), (hcx, hcy + 0.02 * H), 0.15 * H),
        (2, (nx, ny + 0.02 * H), (hx, hy + 0.03 * H), 0.12 * H),
        (3, sb, hb, 0.055 * H),
        (4, sf, hf, 0.06 * H),
        (5, hipb, fb, 0.075 * H),
        (6, hipf, ff, 0.08 * H),
    ]
    best = np.full((h, w), 1e9, np.float32)
    lbl = np.zeros((h, w), np.uint8)
    for pid, A, B, r in caps:
        d = seg_dist(X, Y, A[0], A[1], B[0], B[1]) / r
        if pid == 1:
            d = d * 0.85  # head wins ties
        upd = d < best
        best = np.where(upd, d, best); lbl = np.where(upd, pid, lbl)
    # accessory: head-zone pixels behind (left of) head beyond head radius, plus body pixels hugely beyond head radius up top
    away = np.hypot(X - hcx, Y - hcy)
    acc = (lbl == 1) & ((away > hr * 1.15) & (X < hcx - 0.5 * hr))
    lbl[acc] = 8
    # lower-torso accessories (scarf/cape behind torso: far behind x<hip-0.2H in torso zone)
    acc2 = (lbl == 2) & (X < hx - 0.17 * H)
    lbl[acc2] = 8
    out = np.where(body, lbl, 0).astype(np.uint8)
    # non-body components: weapon (7) if touching proximity of hands else weapon too (effects/held items)
    oth = an['other']
    out[oth] = 7
    # weapon info
    wg = wt = None
    if oth.sum() > 40:
        oy, ox = np.where(oth)
        # nearest hand = grip
        hands = [hf, hb]
        d = [np.hypot(ox - p[0], oy - p[1]).min() for p in hands]
        g = hands[int(np.argmin(d))]
        dd = np.hypot(ox - g[0], oy - g[1])
        k = int(np.argmax(dd))
        wg = [round(g[0], 1), round(g[1], 1)]; wt = [float(ox[k]), float(oy[k])]
    # fill: guarantee every alpha>0 pixel labelled
    miss = (rgba[..., 3] > 0) & (out == 0)
    if miss.any():
        idx = np.where(out > 0)
        if len(idx[0]):
            _, lb2 = cv2.distanceTransformWithLabels((out == 0).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
            # map label->value
            lut = {}
            ly, lx = np.where(out > 0)
            _, lb_src = cv2.distanceTransformWithLabels((out == 0).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
            val = np.zeros(lb_src.max() + 1, np.uint8)
            val[lb_src[ly, lx]] = out[ly, lx]
            out[miss] = val[lb_src[miss]]
    out[rgba[..., 3] == 0] = 0
    r1 = lambda p: [round(float(p[0]), 1), round(float(p[1]), 1)]
    joints = {'neck': r1(an['neck']), 'chest': r1(an['chest']), 'hip': r1(an['hip']),
              'shoulder_back': r1(sb), 'shoulder_front': r1(sf), 'hand_back': r1(hb), 'hand_front': r1(hf),
              'hip_back': r1(hipb), 'hip_front': r1(hipf), 'foot_back': r1(fb), 'foot_front': r1(ff),
              'weapon_grip': wg, 'weapon_tip': wt}
    return out, joints


def run(fid):
    d = os.path.join(SRC, fid)
    sheet = np.array(Image.open(os.path.join(d, 'sheet.png')).convert('RGBA'))
    meta = json.load(open(os.path.join(d, 'meta.json')))
    parts = np.zeros((CELL, CELL * 8), np.uint8)
    joints = []
    for i in range(8):
        cell = sheet[:, i * CELL:(i + 1) * CELL]
        lb, j = label_frame(cell, i)
        parts[:, i * CELL:(i + 1) * CELL] = lb
        if j is None:
            j = {}
        joints.append(j)
    Image.fromarray(parts, 'L').save(os.path.join(d, 'parts.png'), optimize=True)
    fixed = [f['i'] for f in meta['frames'] if 'fixed_from' in f]
    notes = []
    for f in meta['frames']:
        if f['issues']: notes.append('f%d:%s' % (f['i'], ','.join(f['issues'])))
    out = {'id': fid, 'cell': [CELL, CELL], 'frames': 8, 'baseline': 248, 'srcScale': meta['scale'],
           'joints': joints, 'qa': {'fixedFrames': fixed, 'notes': '; '.join(notes) or 'clean', 'frames': meta['frames'],
                                   'source': meta['kind'], 'srcCell': meta['src_cell']}}
    json.dump(out, open(os.path.join(d, 'meta.json'), 'w'))
    return out


def main():
    ids = sys.argv[1:] or sorted(x for x in os.listdir(SRC) if os.path.isdir(os.path.join(SRC, x)) and os.path.exists(os.path.join(SRC, x, 'meta.json')))
    for fid in ids:
        run(fid); print('masks', fid)


if __name__ == '__main__':
    main()
