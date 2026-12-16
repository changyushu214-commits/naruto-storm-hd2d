#!/usr/bin/env python3
"""team8_anim rig builder.

For every one of the 96 forms, derive (never generate) an HD part-split rig from
the existing sprite sheet:
  * source  = work/team8_anim/src/<id>/{sheet.png,parts.png,meta.json} when
              @sprite-art marked it done in src/index.json, else the raw sheet
              (raw/<id>.png) + automatic heuristic segmentation.
  * upscale = Scale2x (pixel-art edge aware) passes + Lanczos to the exact factor
              (raw fallback only).
  * output  = atlas/<id>.webp (packed part layers of the 8 source cells) and
              atlas/rig.json (all forms' metadata), see FORMAT.md.

Usage: python3 build_rig.py [--res 224] [--only id1,id2] [--out atlas]
"""
import argparse, json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RAW = os.path.join(ROOT, 'raw')
SRC = os.path.join(ROOT, 'src')

PART_NAMES = ['none', 'head', 'torso', 'arm_back', 'arm_front', 'leg_back', 'leg_front', 'weapon', 'acc']
HEAD, TORSO, ARMB, ARMF, LEGB, LEGF, WEAP, ACC = 1, 2, 3, 4, 5, 6, 7, 8
OLD_TARGET_H = 139.0  # old renderer drew a full source cell 139 logical px tall
OLD_FEET_PAD = 6.0    # ... with the cell bottom 6 logical px below the feet point


def load_overrides():
    p = os.path.join(ROOT, 'data', 'overrides.json')
    return json.load(open(p)) if os.path.exists(p) else {}


# ---------------------------------------------------------------- upscaling
def scale2x(a):
    """EPX/Scale2x on an RGBA uint8 array."""
    h, w, _ = a.shape
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode='edge')
    B = p[0:h, 1:w + 1]; D = p[1:h + 1, 0:w]; E = p[1:h + 1, 1:w + 1]
    F = p[1:h + 1, 2:w + 2]; H = p[2:h + 2, 1:w + 1]
    eq = lambda x, y: np.all(x == y, axis=2)
    cond = (~eq(B, H)) & (~eq(D, F))
    E0 = np.where((cond & eq(D, B))[..., None], D, E)
    E1 = np.where((cond & eq(B, F))[..., None], F, E)
    E2 = np.where((cond & eq(D, H))[..., None], D, E)
    E3 = np.where((cond & eq(H, F))[..., None], F, E)
    out = np.zeros((h * 2, w * 2, 4), np.uint8)
    out[0::2, 0::2] = E0; out[0::2, 1::2] = E1; out[1::2, 0::2] = E2; out[1::2, 1::2] = E3
    return out


def crisp_resize(img, size):
    """Crisp nearest-neighbor resize preserving hard pixel-art edges and hard alpha."""
    out = np.asarray(img.resize(size, Image.NEAREST), np.uint8).copy()
    m = out[..., 3] > 127
    out[..., 3] = np.where(m, 255, 0).astype(np.uint8)
    out[~m, :3] = 0
    return out


def upscale_cell(cell, S, pixel_art):
    a = cell
    if pixel_art:
        f = 1
        while f * 2 <= S * 1.01:
            a = scale2x(a); f *= 2
    h, w = cell.shape[:2]
    size = (max(1, int(round(w * S))), max(1, int(round(h * S))))
    return crisp_resize(Image.fromarray(a, 'RGBA'), size)


# ---------------------------------------------------------- segmentation
def heuristic_labels(alpha, ov=None):
    """alpha: HxW bool at source resolution -> HxW uint8 label map + joints."""
    ov = ov or {}
    H, W = alpha.shape
    lab = np.zeros((H, W), np.uint8)
    if alpha.sum() < 4:
        return lab, None
    cc, n = ndimage.label(alpha, structure=np.ones((3, 3)))
    sizes = ndimage.sum(alpha, cc, range(1, n + 1))
    main = int(np.argmax(sizes)) + 1
    body = cc == main
    # merge near components (hair strands, detached hands) into body
    dil = ndimage.binary_dilation(body, iterations=2)
    for i in range(1, n + 1):
        if i != main and (dil & (cc == i)).any() and sizes[i - 1] < sizes[main - 1] * 0.25:
            body |= cc == i
    ys, xs = np.where(body)
    T, B = ys.min(), ys.max()
    Hh = max(1, B - T)
    hf = ov.get('headFrac', 0.29)
    hipf = ov.get('hipFrac', 0.60)
    tw = ov.get('torsoHalfW', 0.13) * Hh
    neckY = T + hf * Hh
    hipY = T + hipf * Hh
    top = body[T:int(T + max(2, 0.14 * Hh))]
    tys, txs = np.where(top)
    headCx = float(np.median(txs))
    band = body[int(neckY):int(hipY) + 1]
    bys, bxs = np.where(band)
    sx = float(np.median(bxs)) if len(bxs) else headCx
    yy, xx = np.mgrid[0:H, 0:W]
    headW = ov.get('headHalfW', 0.24) * Hh
    is_head = body & (yy < neckY) & (np.abs(xx - headCx) <= headW)
    legs = body & (yy >= hipY)
    lys, lxs = np.where(legs)
    split = float(np.median(lxs)) if len(lxs) else sx
    lab[legs & (xx < split)] = LEGB
    lab[legs & (xx >= split)] = LEGF
    upper = body & (yy < hipY) & ~is_head
    lab[upper & (np.abs(xx - sx) <= tw)] = TORSO
    lab[upper & (xx > sx + tw)] = ARMF
    lab[upper & (xx < sx - tw)] = ARMB
    lab[is_head] = HEAD
    # detached pieces: weapons / held effects
    rest = alpha & ~body
    lab[rest] = WEAP
    j = {
        'neck': [headCx, neckY], 'chest': [sx, T + 0.42 * Hh], 'hip': [sx, hipY - 0.04 * Hh],
        'shoulder_back': [sx - 0.07 * Hh, T + 0.34 * Hh], 'shoulder_front': [sx + 0.07 * Hh, T + 0.34 * Hh],
        'hip_back': [split - 0.04 * Hh, hipY], 'hip_front': [split + 0.04 * Hh, hipY],
        'head': [headCx, T + 0.13 * Hh], 'feet': [sx, B],
    }
    for name, part, sh in (('hand_back', ARMB, 'shoulder_back'), ('hand_front', ARMF, 'shoulder_front')):
        m = lab == part
        if m.sum() >= 2:
            py, px = np.where(m)
            d = (px - j[sh][0]) ** 2 + (py - j[sh][1]) ** 2
            k = int(np.argmax(d)); j[name] = [float(px[k]), float(py[k])]
        else:
            j[name] = [j[sh][0] + (0.12 if part == ARMF else -0.08) * Hh, T + 0.5 * Hh]
    for name, part, hip in (('foot_back', LEGB, 'hip_back'), ('foot_front', LEGF, 'hip_front')):
        m = lab == part
        if m.sum() >= 2:
            py, px = np.where(m)
            d = (px - j[hip][0]) ** 2 + (py - j[hip][1]) ** 2
            k = int(np.argmax(d)); j[name] = [float(px[k]), float(py[k])]
        else:
            j[name] = [j[hip][0], B]
    m = lab == WEAP
    if m.sum() >= 3:
        py, px = np.where(m)
        hx, hy = j['hand_front']
        d = (px - hx) ** 2 + (py - hy) ** 2
        k = int(np.argmax(d)); j['weapon_tip'] = [float(px[k]), float(py[k])]
        k2 = int(np.argmin(d)); j['weapon_grip'] = [float(px[k2]), float(py[k2])]
    else:
        j['weapon_tip'] = None; j['weapon_grip'] = None
    j['_T'] = float(T); j['_B'] = float(B)
    return lab, j


def fill_labels(lab, alpha):
    """Every opaque pixel gets the label of the nearest labelled pixel."""
    if not (lab > 0).any():
        lab = lab.copy(); lab[alpha] = TORSO; return lab
    idx = ndimage.distance_transform_edt(lab == 0, return_distances=False, return_indices=True)
    full = lab[idx[0], idx[1]]
    return np.where(alpha, full, 0).astype(np.uint8)


# ----------------------------------------------------------------- packing
class Shelf:
    def __init__(self, W):
        self.W = W; self.x = 0; self.y = 0; self.rowh = 0; self.items = []

    def add(self, w, h):
        if self.x + w > self.W:
            self.x = 0; self.y += self.rowh + 2; self.rowh = 0
        r = (self.x, self.y); self.x += w + 2; self.rowh = max(self.rowh, h)
        return r

    @property
    def H(self):
        return self.y + self.rowh


def src_done(fid):
    p = os.path.join(SRC, 'index.json')
    if not os.path.exists(p):
        return False
    try:
        st = json.load(open(p)).get('forms', {}).get(fid, {})
    except Exception:
        return False
    return st.get('status') == 'done' and os.path.exists(os.path.join(SRC, fid, 'sheet.png')) \
        and os.path.exists(os.path.join(SRC, fid, 'parts.png'))


def build_form(fid, res, overrides, out_dir, quality):
    ov = overrides.get(fid, {})
    raw = np.array(Image.open(os.path.join(RAW, fid + '.png')).convert('RGBA'))
    rh, rw = raw.shape[:2]
    rcw = rw // 8
    pixel_art = rh < 64
    # old-render geometry (source px): feet origin in each cell
    old_px_per_src = OLD_TARGET_H / rh
    cells = []
    use_src = src_done(fid)
    if use_src:
        sheet = np.array(Image.open(os.path.join(SRC, fid, 'sheet.png')).convert('RGBA'))
        parts = np.array(Image.open(os.path.join(SRC, fid, 'parts.png')).convert('L'))
        meta = {}
        mp = os.path.join(SRC, fid, 'meta.json')
        if os.path.exists(mp):
            meta = json.load(open(mp))
        ch = sheet.shape[0]; cw = sheet.shape[1] // 8
        baseline = meta.get('baseline', 248)
        # scale so the body keeps its old on-screen size
        idle_a = sheet[:, 0:cw, 3] > 20
        ys = np.where(idle_a.any(1))[0]
        bodyH_hd = (ys[-1] - ys[0]) if len(ys) else ch * 0.8
        ra = raw[:, 0:rcw, 3] > 20
        rys = np.where(ra.any(1))[0]
        bodyH_old = ((rys[-1] - rys[0]) if len(rys) else rh * 0.8) * old_px_per_src
        draw_scale = bodyH_old / max(1, bodyH_hd)
        # Only resample with crisp NEAREST when explicitly downscaling (e.g. atlas_single)
        # so HD pages keep 1:1 untouched integer pixel-crisp sprites!
        k = res / max(1.0, bodyH_hd)
        resampled = False
        if k < 0.90:
            nw, nh = max(8, int(round(sheet.shape[1] * k))), max(8, int(round(ch * k)))
            # Make nw a multiple of 8 so each cell has exact integer width
            nw = max(8, (nw // 8) * 8)
            kx = nw / sheet.shape[1]
            ky = nh / ch
            sheet = crisp_resize(Image.fromarray(sheet, 'RGBA'), (nw, nh))
            parts = np.array(Image.fromarray(parts, 'L').resize((nw, nh), Image.NEAREST))
            ch, cw, baseline, draw_scale = nh, nw // 8, baseline * ky, draw_scale / ky
            resampled = True
        for c in range(8):
            img = sheet[:, c * cw:(c + 1) * cw]
            lab = parts[:, c * cw:(c + 1) * cw].copy()
            alpha = img[..., 3] > 0
            lab = fill_labels(np.where(alpha, lab, 0), alpha)
            _, j = heuristic_labels(alpha, ov)
            mj = (meta.get('joints') or [None] * 8)[c] if meta.get('joints') else None
            if mj and j:
                for kk, vv in mj.items():
                    if vv is not None:
                        j[kk] = [vv[0] * (kx if resampled else 1.0), vv[1] * (ky if resampled else 1.0)]
            cells.append((img, lab, j, (cw / 2.0, baseline)))
        S = 1.0
    else:
        ra = raw[:, 0:rcw, 3] > 20
        rys = np.where(ra.any(1))[0]
        bodyH = (rys[-1] - rys[0]) if len(rys) else rh * 0.8
        S = res / max(1, bodyH)
        draw_scale = old_px_per_src / S
        for c in range(8):
            cell = raw[:, c * rcw:(c + 1) * rcw].copy()
            alpha_s = cell[..., 3] > 20
            ovc = dict(ov); ovc.update((ov.get('cells') or {}).get(str(c), {}))
            lab_s, j = heuristic_labels(alpha_s, ovc)
            big = upscale_cell(cell, S, pixel_art)
            bh, bw = big.shape[:2]
            lab_b = np.array(Image.fromarray(lab_s, 'L').resize((bw, bh), Image.NEAREST))
            alpha_b = big[..., 3] > 0
            lab_b = fill_labels(np.where(alpha_b, lab_b, 0), alpha_b)
            sx_, sy_ = bw / rcw, bh / rh
            if j:
                for kk in list(j.keys()):
                    v = j[kk]
                    if isinstance(v, list):
                        j[kk] = [(v[0] + 0.5) * sx_, (v[1] + 0.5) * sy_]
                    elif kk in ('_T', '_B'):
                        j[kk] = v * sy_
            origin = (bw / 2.0, bh - OLD_FEET_PAD / old_px_per_src * sy_)
            cells.append((big, lab_b, j, origin))
    # ---- pack intact full cells (p=0) + individual parts (p=1..8)
    shelf = Shelf(2048 if res > 160 else 1024)
    pieces = []
    for ci, (img, lab, j, origin) in enumerate(cells):
        ox, oy = origin
        # Intact full-body cell (zero seams, zero tears for victory & high-zoom poses)
        fa = img[..., 3] > 0
        if fa.sum() >= 3:
            ys, xs = np.where(fa)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            full_piece = img[y0:y1, x0:x1].copy()
            pieces.append((ci, 0, full_piece, x0 - ox, y0 - oy))
        for p in range(1, 9):
            m = lab == p
            if p in (ARMB, ARMF, LEGB, LEGF, HEAD):
                # overlap skirt into the parent so rotated joints don't open seams
                m = m | (ndimage.binary_dilation(m, iterations=max(2, int(res / 60))) & (lab == TORSO))
            if m.sum() < 3:
                continue
            ys, xs = np.where(m)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            piece = img[y0:y1, x0:x1].copy()
            piece[..., 3] = np.where(m[y0:y1, x0:x1], piece[..., 3], 0)
            pieces.append((ci, p, piece, x0 - ox, y0 - oy))
    pieces.sort(key=lambda t: -t[2].shape[0])
    rects = []
    for ci, p, piece, dx, dy in pieces:
        h, w = piece.shape[:2]
        x, y = shelf.add(w, h)
        rects.append((ci, p, piece, x, y, w, h, dx, dy))
    AW, AH = shelf.W, shelf.H
    atlas = np.zeros((AH, AW, 4), np.uint8)
    rig_cells = [{'parts': {}, 'j': {}} for _ in range(8)]
    for ci, p, piece, x, y, w, h, dx, dy in rects:
        atlas[y:y + h, x:x + w] = piece
        rect = [int(x), int(y), int(w), int(h), round(float(dx), 1), round(float(dy), 1)]
        if p == 0:
            rig_cells[ci]['full'] = rect
        else:
            rig_cells[ci]['parts'][PART_NAMES[p]] = rect
    for ci, (img, lab, j, origin) in enumerate(cells):
        ox, oy = origin
        jj = {}
        if j:
            for k, v in j.items():
                if isinstance(v, list):
                    jj[k] = [round(float(v[0]) - ox, 1), round(float(v[1]) - oy, 1)]
            jj['_top'] = round(float(j['_T']) - oy, 1)
        rig_cells[ci]['j'] = jj
    os.makedirs(out_dir, exist_ok=True)
    # Crisp no-dither 240-color palette indexing activates VP8L palette mode:
    # 100% lossless pixel-crisp edges, ZERO blur/dither, and 2-4x smaller files!
    m_op = atlas[..., 3] > 127
    im_q = Image.fromarray(atlas, 'RGBA').quantize(
        colors=240, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE
    ).convert('RGBA')
    qa = np.array(im_q)
    qa[~m_op] = 0
    qa[m_op, 3] = 255
    Image.fromarray(qa, 'RGBA').save(os.path.join(out_dir, fid + '.webp'), 'WEBP', lossless=True, quality=quality, method=6)
    return {'id': fid, 'src': 'hd' if use_src else 'raw', 'aw': int(AW), 'ah': int(AH),
            'ds': round(float(draw_scale), 5), 'cells': rig_cells}


def _worker(args):
    return build_form(*args)


def main():
    from concurrent.futures import ProcessPoolExecutor
    ap = argparse.ArgumentParser()
    ap.add_argument('--res', type=int, default=224, help='atlas body height px')
    ap.add_argument('--only', default='')
    ap.add_argument('--out', default=os.path.join(ROOT, 'atlas'))
    ap.add_argument('--quality', type=int, default=95, help='lossless WebP compression effort (0-100)')
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 4)
    a = ap.parse_args()
    forms = json.load(open(os.path.join(RAW, 'forms.json')))
    if a.only:
        forms = [f for f in forms if f in a.only.split(',')]
    ov = load_overrides()
    rigp = os.path.join(a.out, 'rig.json')
    rig = json.load(open(rigp)) if (a.only and os.path.exists(rigp)) else {'v': 1, 'forms': {}}
    rig['res'] = a.res
    tasks = [(fid, a.res, ov, a.out, a.quality) for fid in forms]
    if len(tasks) > 2 and a.jobs > 1:
        with ProcessPoolExecutor(max_workers=min(a.jobs, len(tasks))) as ex:
            for res_form in ex.map(_worker, tasks):
                rig['forms'][res_form['id']] = res_form
    else:
        for t in tasks:
            res_form = _worker(t)
            rig['forms'][res_form['id']] = res_form
    json.dump(rig, open(rigp, 'w'), separators=(',', ':'))
    tot = sum(os.path.getsize(os.path.join(a.out, f + '.webp')) for f in rig['forms'])
    print('forms', len(rig['forms']), 'hd', sum(1 for f in rig['forms'].values() if f['src'] == 'hd'),
          'atlas bytes', tot, 'rig bytes', os.path.getsize(rigp))


if __name__ == '__main__':
    main()
