#!/usr/bin/env python3
"""Extract 96 forms, per-frame QA/fix (including misaligned-strip stitching & faint-alpha recovery),
normalize to HD 256x256 cells (no AI generation; pure PIL/cv2/numpy processing).
Usage: sprite_process.py [form_id ...]   -> work/team8_anim/src/<id>/{sheet.png,f0..f7.png,meta.json}
"""
import json, base64, io, sys, os
import numpy as np, cv2
from PIL import Image

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
SRC = os.path.join(REPO, 'work', 'team8_anim', 'src')
UP = '/home/antigravity/upload/assets_85_v10_hd2d.json'
CELL = 256          # output cell size (px)
BASELINE = 248      # lowest foot y in output cell (contract #12)
STAND_H = 208       # idle-pose body height target (gives ~212px with 2px outline -> in 200-224px)
NF = 8
OUTLINE = (18, 16, 24)


def load_img(uri):
    return Image.open(io.BytesIO(base64.b64decode(uri.split(',', 1)[1]))).convert('RGBA')


def load_sources():
    base = json.load(open(UP))['sprites']
    b = {}
    for i in range(1, 5):
        b.update(json.load(open(os.path.join(REPO, 'work/hd2d_sprites/batch%d.json' % i))))
    ids = list(json.load(open(os.path.join(REPO, 'work/team7_portraits/portraits_96_hd.json'))).keys())
    out = {}
    for fid in ids:
        out[fid] = (load_img(b[fid]), 'batch') if fid in b else (load_img(base[fid]), 'base')
    return ids, out


def clean_alpha(a, thr=16):
    """remove isolated 1-2px speckles from source alpha without eroding thin limbs"""
    m = (a > thr).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    for i in range(1, n):
        if st[i, 4] < 3:
            a[lab == i] = 0
    return a


def trim_x(c, thr=20):
    cs = (c[..., 3] > thr).sum(axis=0)
    nz = np.where(cs > 0)[0]
    if len(nz) == 0:
        return c, 0, c.shape[1]
    return c[:, nz[0]:nz[-1] + 1].copy(), int(nz[0]), int(nz[-1])


def split_and_stitch(fid, img, kind):
    w, h = img.size
    cw = w // NF
    arr = np.array(img)
    cells = []
    notes = [[] for _ in range(NF)]
    for i in range(NF):
        c = arr[:, i * cw:(i + 1) * cw].copy()
        c[..., 3] = clean_alpha(c[..., 3], thr=16 if kind == 'base' else 24)
        cells.append(c)

    if kind == 'base':
        # 1) Remove small stray right-edge bleed in cell 0 (e.g. gaara c0 sand speck)
        c0 = cells[0]
        cs0 = (c0[..., 3] > 24).sum(axis=0)
        nz0 = np.where(cs0 > 0)[0]
        if len(nz0):
            gaps0 = np.where(np.diff(nz0) >= 3)[0]
            if len(gaps0):
                cut0 = int(nz0[gaps0[-1]]) + 1
                right_start = int(nz0[gaps0[-1] + 1])
                left_area = int((c0[:, :cut0, 3] > 24).sum())
                right_area = int((c0[:, cut0:, 3] > 24).sum())
                if right_start >= 32 and right_area < 0.22 * max(1, left_area):
                    c0[:, cut0:] = 0
                    notes[0].append('trimmed_right_stray')

        # 2) Detect & stitch misaligned 400x44 cells right-to-left (c2->c3 then c1->c2):
        #    When a cell has a vertical zero-gap separating a main left figure from a
        #    clipped right-edge fragment (ending at x>=44) and cell ci+1 begins near x<=10,
        #    detach the right fragment and stitch it seamlessly onto the left of cell ci+1.
        for ci in (2, 1):
            c = cells[ci]
            nxt = cells[ci + 1]
            cs = (c[..., 3] > 24).sum(axis=0)
            ncs = (nxt[..., 3] > 24).sum(axis=0)
            nnz = np.where(ncs > 0)[0]
            if len(nnz) == 0 or nnz[0] > 10:
                continue
            # find rightmost zero column in [22..40] with substantial content on both sides
            zero_cols = [x for x in range(22, 41) if cs[x] == 0]
            best_cut = None
            for cut in reversed(zero_cols):
                la = int((c[:, :cut, 3] > 24).sum())
                ra = int((c[:, cut + 1:, 3] > 24).sum())
                rnz = np.where(cs[cut + 1:] > 0)[0]
                if la >= 80 and ra >= 60 and len(rnz) and (cut + 1 + rnz[-1]) >= cw - 6:
                    best_cut = cut
                    break
            if best_cut is not None:
                frag, _, _ = trim_x(c[:, best_cut + 1:], thr=20)
                nxt_trim, _, _ = trim_x(nxt, thr=20)
                # zero out right fragment from cell ci
                cells[ci] = c.copy()
                cells[ci][:, best_cut + 1:] = 0
                # stitch frag directly onto left of nxt_trim (0px seam)
                cells[ci + 1] = np.concatenate([frag, nxt_trim], axis=1)
                notes[ci].append('detached_right_bleed')
                notes[ci + 1].append('stitched_from_prev')

        # 3) Repair known mangled raw frame: sakura c3 is a broken blob in v10 source
        if fid == 'sakura':
            src_c = cells[2].copy()
            # synthesize a clean forward-lunge strike2 from c2 (slight horizontal shear + scale)
            sh, sw = src_c.shape[:2]
            M = np.float32([[1.06, -0.10, 1.5], [0.0, 1.0, 0.0]])
            cells[3] = cv2.warpAffine(src_c, M, (sw, sh), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
            notes[3].append('repaired_from_c2')

    return cells, notes


def bbox(a, thr=24):
    ys, xs = np.where(a > thr)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def upscale(c, s, kind='base'):
    """premultiplied-alpha Lanczos upscale, faint-alpha recovery, crisp smoothed alpha, decontaminated colour, unsharp"""
    h, w = c.shape[:2]
    H, W = max(1, int(round(h * s))), max(1, int(round(w * s)))
    f = c.astype(np.float32) / 255.
    a0 = f[..., 3]
    # Faint-alpha recovery for washed-out 50x44 cells (e.g. ino c6)
    if kind == 'base':
        nz = a0[a0 > 0.03]
        if len(nz) > 20:
            p50 = float(np.percentile(nz, 50))
            p80 = float(np.percentile(nz, 80))
            if p50 < 0.45:
                a0 = np.where(a0 > 0.03, np.power(np.clip(a0, 0.0, 1.0), 0.45), 0.0)
            elif p80 < 0.78:
                boost = min(2.4, 0.92 / max(p80, 0.25))
                a0 = np.clip(a0 * boost, 0.0, 1.0)
    a = a0[..., None]
    pm = f[..., :3] * a
    inter = cv2.INTER_LANCZOS4
    pmu = cv2.resize(pm, (W, H), interpolation=inter)
    au_raw = np.clip(cv2.resize(a0, (W, H), interpolation=inter), 0, 1)
    # Smooth + sharpen alpha edge: gentler cutoff for 50x44 so thin limbs never dissolve
    au = cv2.GaussianBlur(au_raw, (0, 0), max(0.55, s * 0.14))
    lo = 0.20 if kind == 'base' else 0.32
    au = np.clip((au - lo) / 0.30, 0, 1)
    au = au * au * (3 - 2 * au)
    # Gentle morphological closing on 50x44 alpha to bridge tiny 1-2px pinholes in thin limbs
    if kind == 'base':
        k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        closed = cv2.morphologyEx((au > 0.5).astype(np.uint8), cv2.MORPH_CLOSE, k_close)
        # blend closed interior smoothly
        closed_f = cv2.GaussianBlur(closed.astype(np.float32), (0, 0), 0.7)
        au = np.maximum(au, np.clip(closed_f, 0, 1))
    # Un-premultiply using linear-resized alpha weight so edges take interior colour (no halo)
    wgt = np.clip(cv2.resize(a0, (W, H), interpolation=cv2.INTER_LINEAR), 0, 1)
    col = np.zeros_like(pmu)
    ok = wgt > 0.05
    col[ok] = pmu[ok] / wgt[ok][:, None]
    col = np.clip(col, 0, 1)
    # Dilate solid interior colour outward to eliminate halo/fringing
    solid_thr = 0.55 if kind == 'base' else 0.80
    solid = (wgt > solid_thr).astype(np.uint8)
    if solid.sum() < 20:
        solid = (wgt > 0.20).astype(np.uint8)
    k = np.ones((3, 3), np.uint8)
    cur = col.copy(); m = solid.copy()
    for _ in range(max(4, int(s * 1.5))):
        d = cv2.dilate(m, k)
        new = (d > 0) & (m == 0)
        if not new.any():
            break
        blur = cv2.blur(cur * m[..., None], (3, 3))
        cnt = cv2.blur(m.astype(np.float32), (3, 3))
        cur[new] = blur[new] / np.maximum(cnt[new], 1e-4)[:, None]
        m = d
    col = np.where(solid[..., None] > 0, col, cur)
    # Edge-aware sharpen (unsharp)
    bl = cv2.GaussianBlur(col, (0, 0), 1.6)
    col = np.clip(col + 0.85 * (col - bl), 0, 1)
    return col, au


def outline(col, a, px=2):
    """consistent dark outline of px pixels"""
    m = (a > 0.5).astype(np.uint8)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * px + 1, 2 * px + 1))
    d = cv2.dilate(m, k)
    ring_a = cv2.GaussianBlur(d.astype(np.float32), (0, 0), 0.6)
    ring_a = np.clip(ring_a, 0, 1) * (1 - a)
    o = np.array(OUTLINE, np.float32) / 255.
    outc = col * a[..., None] + o * ring_a[..., None]
    outa = np.clip(a + ring_a, 0, 1)
    rgb = np.where(outa[..., None] > 0, outc / np.maximum(outa[..., None], 1e-4), 0)
    return np.clip(rgb, 0, 1), outa


def process(fid, img, kind):
    cells, stitch_notes = split_and_stitch(fid, img, kind)
    bbs = [bbox(c[..., 3], thr=20 if kind == 'base' else 32) for c in cells]
    areas = [int((c[..., 3] > 24).sum()) for c in cells]
    med = float(np.median([a for a in areas if a > 0] or [1]))
    qa = {'form': fid, 'kind': kind, 'src_cell': [img.size[0] // NF, img.size[1]], 'frames': []}
    ref = 0
    for i in range(NF):
        issues = list(stitch_notes[i])
        bb = bbs[i]
        ch, cw = cells[i].shape[:2]
        if bb is None or areas[i] < 0.25 * med:
            issues.append('broken_or_empty')
        else:
            a = cells[i][..., 3]
            semi = ((a > 0) & (a < 200)).sum() / max(1, (a > 0).sum())
            if semi > 0.25:
                issues.append('fringing')
        qa['frames'].append({'i': i, 'issues': issues, 'area': areas[i]})

    good = [i for i in range(NF) if 'broken_or_empty' not in qa['frames'][i]['issues']]
    if not good:
        return None, qa
    for i in range(NF):
        if 'broken_or_empty' in qa['frames'][i]['issues']:
            src = min(good, key=lambda g: abs(g - i))
            cells[i] = cells[src].copy()
            bbs[i] = bbs[src]
            qa['frames'][i]['fixed_from'] = src

    # Global scale from idle body height, capped ONLY by idle width (so wide jutsu frames don't shrink the fighter!)
    ib = bbs[ref]
    idle_w = ib[2] - ib[0]
    idle_h = ib[3] - ib[1]
    s = STAND_H / max(idle_h, 1)
    s = min(s, (CELL - 16) / max(idle_w, 1))
    qa['scale'] = round(float(s), 3)

    out = []
    for i in range(NF):
        c = cells[i]
        bb_src = bbs[i]
        # Crop tightly around source content with 2px pad so stitched wider cells work cleanly
        ch, cw = c.shape[:2]
        if bb_src:
            x0, y0, x1, y1 = max(0, bb_src[0] - 2), max(0, bb_src[1] - 2), min(cw, bb_src[2] + 2), min(ch, bb_src[3] + 2)
            c_crop = c[y0:y1, x0:x1]
            fw, fh = bb_src[2] - bb_src[0], bb_src[3] - bb_src[1]
        else:
            c_crop = c
            fw, fh = cw, ch
        # Per-frame overflow cap (only if an attack/jutsu effect exceeds cell bounds)
        s_i = min(s, (CELL - 16) / max(fw, 1), (CELL - 16) / max(fh, 1))
        col, a = upscale(c_crop, s_i, kind=kind)
        col, a = outline(col, a, 2)
        H, W = a.shape
        canvas = np.zeros((CELL, CELL, 4), np.float32)
        bb = bbox((a * 255).astype(np.uint8), 16)
        if bb:
            bx0, by0, bx1, by1 = bb
            # Center horizontally on x=128, feet/bottom on BASELINE=248 (contract #12)
            ox = int(round(CELL / 2.0 - (bx0 + bx1) / 2.0))
            oy = int(BASELINE - (by1 - 1))
            # Clamp inside [2, CELL-2] so no cell ever touches cell boundary
            if bx0 + ox < 2: ox = 2 - bx0
            if bx1 + ox > CELL - 2: ox = (CELL - 2) - bx1
            if by0 + oy < 2: oy = 2 - by0
            if by1 + oy > CELL - 2: oy = (CELL - 2) - by1
        else:
            ox, oy = (CELL - W) // 2, BASELINE - H
        ys0, xs0 = max(0, oy), max(0, ox)
        ys1, xs1 = min(CELL, oy + H), min(CELL, ox + W)
        if ys1 > ys0 and xs1 > xs0:
            canvas[ys0:ys1, xs0:xs1, :3] = col[ys0 - oy:ys1 - oy, xs0 - ox:xs1 - ox]
            canvas[ys0:ys1, xs0:xs1, 3] = a[ys0 - oy:ys1 - oy, xs0 - ox:xs1 - ox]
        al = canvas[..., 3]
        al[al < 0.05] = 0.0
        al[al > 0.95] = 1.0
        out.append((canvas * 255).astype(np.uint8))

    # Consistent shading across frames of form
    lums = []
    for f in out:
        m = f[..., 3] > 128
        lums.append(f[..., :3][m].mean() if m.any() else 0)
    target = np.median(lums)
    for i, f in enumerate(out):
        if lums[i] > 0:
            g = np.clip(target / lums[i], 0.85, 1.15)
            f[..., :3] = np.clip(f[..., :3].astype(np.float32) * g, 0, 255).astype(np.uint8)

    # Post QA
    for i, f in enumerate(out):
        bb = bbox(f[..., 3], 16)
        qa['frames'][i]['out_bbox'] = [int(v) for v in bb] if bb else None
        qa['frames'][i]['cropped_out'] = bool(bb and (bb[0] <= 0 or bb[2] >= CELL or bb[1] <= 0 or bb[3] >= CELL))
        a = f[..., 3]
        qa['frames'][i]['halo_px'] = int(((a > 0) & (a < 25)).sum())
    return out, qa


def main():
    ids, src = load_sources()
    todo = sys.argv[1:] or ids
    os.makedirs(SRC, exist_ok=True)
    for fid in todo:
        img, kind = src[fid]
        out, qa = process(fid, img, kind)
        d = os.path.join(SRC, fid)
        os.makedirs(d, exist_ok=True)
        if out is None:
            qa['status'] = 'FAILED'
        else:
            sheet = np.concatenate(out, axis=1)
            Image.fromarray(sheet).save(os.path.join(d, 'sheet.png'), optimize=True)
            for i, f in enumerate(out):
                Image.fromarray(f).save(os.path.join(d, 'f%d.png' % i), optimize=True)
            qa['status'] = 'ok'
            qa['cell'] = CELL
            qa['baseline'] = BASELINE
        json.dump(qa, open(os.path.join(d, 'meta.json'), 'w'), indent=1)
        print(fid, qa['status'], kind, qa.get('scale'), [f['issues'] for f in qa['frames'] if f['issues']])


if __name__ == '__main__':
    main()
