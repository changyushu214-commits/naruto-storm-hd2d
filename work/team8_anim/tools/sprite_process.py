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
UP = os.path.join(REPO, 'upload', 'assets_85_v10_hd2d.json')
CELL = 256          # output cell size (px)
BASELINE = 248      # lowest foot y in output cell (contract #12)
STAND_H = 208       # idle-pose body height target (gives ~212px with 2px outline -> in 200-224px)
NF = 8
OUTLINE = (18, 16, 24)


def load_img(uri):
    return Image.open(io.BytesIO(base64.b64decode(uri.split(',', 1)[1]))).convert('RGBA')


PROMOTE_FROM_BATCH = {
    'itachi': 'edo_itachi',
    'kakashi': 'dms_kakashi',
    'madara': 'valley_madara',
    'hashirama': 'sage_hashirama',
    'minato': 'edo_minato',
    'rocklee': 'gate6_lee',
    'boruto': 'karma_boruto',
}


def load_sources():
    import glob
    base = json.load(open(UP))['sprites']
    b = {}
    batch_dir = os.path.join(REPO, 'work', 'hd2d_sprites')
    batch_files = sorted(glob.glob(os.path.join(batch_dir, 'batch*.json')))
    custom_path = os.path.join(batch_dir, 'batch_custom.json')
    batch_files = [p for p in batch_files if os.path.abspath(p) != os.path.abspath(custom_path)]
    if os.path.exists(custom_path):
        batch_files.append(custom_path)
    for bp in batch_files:
        b.update(json.load(open(bp)))
    ids = list(json.load(open(os.path.join(REPO, 'work/team7_portraits/portraits_96_hd.json'))).keys())
    for fid in b:
        if fid not in ids:
            ids.append(fid)
    out = {}
    for fid in ids:
        if fid in b:
            out[fid] = (load_img(b[fid]), 'batch')
        elif fid in PROMOTE_FROM_BATCH and PROMOTE_FROM_BATCH[fid] in b:
            out[fid] = (load_img(b[PROMOTE_FROM_BATCH[fid]]), 'batch')
        else:
            out[fid] = (load_img(base[fid]), 'base')
    return ids, out


def _remove_small_disconnected(cell, min_frac=0.06):
    m = (cell[..., 3] > 32).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    if n <= 2:
        return cell
    main_area = int(st[1:, 4].max())
    out = cell.copy()
    for i in range(1, n):
        if st[i, 4] < main_area * min_frac:
            out[lab == i] = 0
    return out


def _strip_aura_by_mask(cell, aura_mask):
    out = cell.copy()
    out[aura_mask] = 0
    m = (out[..., 3] > 32).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    if n > 2:
        main_area = int(st[1:, 4].max())
        for i in range(1, n):
            if st[i, 4] < max(18, main_area * 0.03):
                out[lab == i] = 0
    return out


def apply_promoted_or_awakened_style(fid, cells):
    """Apply clean aura-strip / canon palette styling for the 7 promoted 96x96 base forms
    and Edo-Tensei burgundy cloak styling for awakened edo_itachi."""
    if fid == 'itachi':
        # Clean ground orange flames at feet in idle f0 -> crisp Akatsuki Itachi
        out = [c.copy() for c in cells]
        c0 = out[0]
        r, g, bl, a = c0[..., 0].astype(int), c0[..., 1].astype(int), c0[..., 2].astype(int), c0[..., 3]
        yy = np.arange(c0.shape[0])[:, None]
        flame = (a > 20) & (yy >= 66) & (r > 145) & (g > 68) & (r - bl > 55)
        fdil = cv2.dilate(flame.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        fcore = (a > 20) & (yy >= 68) & fdil & (r > 180) & (g > 130)
        out[0] = _strip_aura_by_mask(c0, flame | fcore)
        return out

    if fid == 'edo_itachi':
        # Edo-Tensei burgundy/dark-crimson cloak + bright fiery Susanoo rim
        out = []
        for fi, c in enumerate(cells):
            arr = c.copy()
            r, g, bl, a = arr[..., 0].astype(np.float32), arr[..., 1].astype(np.float32), arr[..., 2].astype(np.float32), arr[..., 3]
            op = a > 32
            hsv = cv2.cvtColor(arr[..., :3], cv2.COLOR_RGB2HSV)
            S, V = hsv[..., 1], hsv[..., 2]
            yy = np.arange(arr.shape[0])[:, None]
            cloak = op & (yy >= 27) & (V >= 28) & (V <= 105) & (S < 80)
            arr[..., 0] = np.where(cloak, np.clip(r * 1.45 + 32, 0, 255), arr[..., 0]).astype(np.uint8)
            arr[..., 1] = np.where(cloak, np.clip(g * 0.65 + 4, 0, 255), arr[..., 1]).astype(np.uint8)
            arr[..., 2] = np.where(cloak, np.clip(bl * 0.72 + 10, 0, 255), arr[..., 2]).astype(np.uint8)
            flame = op & (r > 150) & (g > 65) & (r - bl > 50)
            arr[..., 0] = np.where(flame, np.clip(r * 1.15 + 15, 0, 255), arr[..., 0]).astype(np.uint8)
            arr[..., 1] = np.where(flame, np.clip(g * 1.18 + 10, 0, 255), arr[..., 1]).astype(np.uint8)
            if fi in (0, 5, 6):
                er = cv2.erode(op.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
                rim = op & (~er) & (yy >= 24) & (V < 140)
                arr[..., 0] = np.where(rim, np.clip(arr[..., 0].astype(float) * 0.55 + 240 * 0.45, 0, 255), arr[..., 0]).astype(np.uint8)
                arr[..., 1] = np.where(rim, np.clip(arr[..., 1].astype(float) * 0.55 + 125 * 0.45, 0, 255), arr[..., 1]).astype(np.uint8)
                arr[..., 2] = np.where(rim, np.clip(arr[..., 2].astype(float) * 0.55 + 30 * 0.45, 0, 255), arr[..., 2]).astype(np.uint8)
            out.append(arr)
        return out

    if fid == 'kakashi':
        # Strip cyan Susanoo aura wisps on idle/run/jump (keep Chidori on atk frames!)
        out = [c.copy() for c in cells]
        for fi in (0, 1, 4):
            c = out[fi]
            r, g, bl, a = c[..., 0].astype(int), c[..., 1].astype(int), c[..., 2].astype(int), c[..., 3]
            op = a > 20
            cyan = op & (bl - r > (18 if fi == 1 else 22)) & (g - r > 10) & (bl > (115 if fi == 1 else 130))
            cdil = cv2.dilate(cyan.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
            core = op & cdil & (bl > 185) & (g > 175) & (r > 140) & (bl >= r)
            c_clean = _strip_aura_by_mask(c, cyan | core)
            out[fi] = _remove_small_disconnected(c_clean, min_frac=0.08)
        return out

    if fid == 'madara':
        # Strip electric blue Susanoo flames on base Armor Madara
        out = [c.copy() for c in cells]
        for fi in (0, 1, 3, 4, 5):
            c = out[fi]
            r, g, bl, a = c[..., 0].astype(int), c[..., 1].astype(int), c[..., 2].astype(int), c[..., 3]
            op = a > 20
            blue = op & (bl - r > 24) & (bl > 95)
            bdil = cv2.dilate(blue.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
            core = op & bdil & (bl > 160) & (g > 140) & (bl > r + 10)
            c_clean = _strip_aura_by_mask(c, blue | core)
            out[fi] = _remove_small_disconnected(c_clean, min_frac=0.05)
        return out

    if fid == 'hashirama':
        # Strip golden Sage ground/aura swirls on idle/run/jump
        out = [c.copy() for c in cells]
        for fi in (0, 1, 4):
            c = out[fi]
            r, g, bl, a = c[..., 0].astype(int), c[..., 1].astype(int), c[..., 2].astype(int), c[..., 3]
            op = a > 20
            yy = np.arange(c.shape[0])[:, None]
            gold = op & (yy >= 36) & (g > 105) & (r > 110) & (((r + g) // 2) - bl > 28) & (r - g < 55)
            gdil = cv2.dilate(gold.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
            olive = op & (yy >= 54) & gdil & (g > 45) & (r > 45) & (bl < 85) & (r - g < 35)
            c_clean = _strip_aura_by_mask(c, gold | olive)
            out[fi] = _remove_small_disconnected(c_clean, min_frac=0.07)
        return out

    if fid == 'minato':
        # Strip floating KCM sparks & shift golden KCM cloak to crisp Hokage White + Red flame hem
        out = []
        for fi, c in enumerate(cells):
            arr = c.copy()
            if fi in (0, 1, 4, 7):
                arr = _remove_small_disconnected(arr, min_frac=0.05)
            r, g, bl, a = arr[..., 0].astype(np.float32), arr[..., 1].astype(np.float32), arr[..., 2].astype(np.float32), arr[..., 3]
            op = a > 20
            ys = np.where(op)[0]
            top_y = int(ys.min()) if len(ys) else 0
            bot_y = int(ys.max()) if len(ys) else 95
            h_body = max(1, bot_y - top_y)
            yy = np.arange(arr.shape[0])[:, None]
            in_cloak_y = yy > (top_y + 0.30 * h_body)
            cloak_white = op & in_cloak_y & (r > 165) & (g > 130) & (bl > 55) & (r - g < 65)
            luma = 0.299 * r + 0.587 * g + 0.114 * bl
            w_val = np.clip(luma * 1.06 + 14, 175, 248)
            arr[..., 0] = np.where(cloak_white, w_val, arr[..., 0]).astype(np.uint8)
            arr[..., 1] = np.where(cloak_white, np.clip(w_val * 0.99, 0, 248), arr[..., 1]).astype(np.uint8)
            arr[..., 2] = np.where(cloak_white, np.clip(w_val * 1.02, 0, 252), arr[..., 2]).astype(np.uint8)
            if fi in (0, 1, 4, 7):
                hem_flame = op & in_cloak_y & (r > 155) & (g > 65) & (g < 175) & (bl < 95) & (r - bl > 85) & (~cloak_white)
                arr[..., 0] = np.where(hem_flame, np.clip(r * 0.95 + 10, 140, 235), arr[..., 0]).astype(np.uint8)
                arr[..., 1] = np.where(hem_flame, np.clip(g * 0.32, 15, 75), arr[..., 1]).astype(np.uint8)
                arr[..., 2] = np.where(hem_flame, np.clip(bl * 0.45 + 10, 15, 75), arr[..., 2]).astype(np.uint8)
            out.append(arr)
        return out

    if fid == 'rocklee':
        # Strip bright mint-green 6th-Gate steam aura while preserving emerald jumpsuit & white bandages
        out = []
        for fi, c in enumerate(cells):
            arr = c.copy()
            r, g, bl, a = arr[..., 0].astype(int), arr[..., 1].astype(int), arr[..., 2].astype(int), arr[..., 3]
            op = a > 20
            steam = op & (g > 155) & (r > 95) & (g - r >= 6) & (g - bl >= 4)
            glow = op & (g > 135) & (r > 80) & (g - r > 22) & (bl < 145)
            sdil = cv2.dilate((steam | glow).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
            core = op & sdil & (g > 180) & (r > 150) & (bl > 140) & (g >= r - 2)
            c_clean = _strip_aura_by_mask(arr, steam | glow | core)
            out.append(_remove_small_disconnected(c_clean, min_frac=0.08))
        return out

    if fid == 'boruto':
        # Neutralize cyan Karma seal markings + blend Karma forehead horn into blonde hair
        out = []
        for fi, c in enumerate(cells):
            arr = c.copy()
            r, g, bl, a = arr[..., 0].astype(int), arr[..., 1].astype(int), arr[..., 2].astype(int), arr[..., 3]
            op = a > 20
            ys = np.where(op)[0]
            top_y = int(ys.min()) if len(ys) else 0
            bot_y = int(ys.max()) if len(ys) else 95
            h_body = max(1, bot_y - top_y)
            yy = np.arange(arr.shape[0])[:, None]
            if fi in (0, 1, 4, 5, 7):
                cyan = op & (bl - r > 20) & (g - r > 10) & (bl > 110)
                in_face = yy < (top_y + 0.42 * h_body)
                arr[..., 0] = np.where(cyan & in_face, 232, np.where(cyan, 42, arr[..., 0])).astype(np.uint8)
                arr[..., 1] = np.where(cyan & in_face, 186, np.where(cyan, 40, arr[..., 1])).astype(np.uint8)
                arr[..., 2] = np.where(cyan & in_face, 152, np.where(cyan, 48, arr[..., 2])).astype(np.uint8)
            # Tint pale-grey/white Momoshiki horn in top hair band to warm blonde hair
            hsv = cv2.cvtColor(arr[..., :3], cv2.COLOR_RGB2HSV)
            horn = op & (yy < top_y + 0.23 * h_body) & (hsv[..., 1] < 46) & (hsv[..., 2] > 145)
            arr[..., 0] = np.where(horn, 236, arr[..., 0]).astype(np.uint8)
            arr[..., 1] = np.where(horn, 202, arr[..., 1]).astype(np.uint8)
            arr[..., 2] = np.where(horn, 92, arr[..., 2]).astype(np.uint8)
            out.append(arr)
        return out

    return cells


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

    if kind == 'batch':
        cells = apply_promoted_or_awakened_style(fid, cells)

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
            # synthesize a clean forward-lunge strike2 from c2 using crisp NEAREST (no cubic blur)
            sh, sw = src_c.shape[:2]
            M = np.float32([[1.06, -0.10, 1.5], [0.0, 1.0, 0.0]])
            cells[3] = cv2.warpAffine(src_c, M, (sw, sh), flags=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
            notes[3].append('repaired_from_c2')

    return cells, notes


def bbox(a, thr=24):
    ys, xs = np.where(a > thr)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def scale2x_tol(a, tol=22):
    """Edge-preserving EPX/Scale2x with RGB tolerance on RGBA uint8 array.
    Rounds diagonal pixel stairs without blurring eyes, hair spikes, outlines, or colors.
    """
    h, w, _ = a.shape
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode='edge')
    B = p[0:h, 1:w + 1].astype(np.int16)
    D = p[1:h + 1, 0:w].astype(np.int16)
    E = p[1:h + 1, 1:w + 1].astype(np.int16)
    F = p[1:h + 1, 2:w + 2].astype(np.int16)
    H = p[2:h + 2, 1:w + 1].astype(np.int16)
    if tol <= 0:
        eq = lambda x, y: np.all(x == y, axis=2)
    else:
        eq = lambda x, y: ((x[..., 3] > 127) == (y[..., 3] > 127)) & (np.max(np.abs(x[..., :3] - y[..., :3]), axis=2) <= tol)
    cond = (~eq(B, H)) & (~eq(D, F))
    E0 = np.where((cond & eq(D, B))[..., None], D, E)
    E1 = np.where((cond & eq(B, F))[..., None], F, E)
    E2 = np.where((cond & eq(D, H))[..., None], D, E)
    E3 = np.where((cond & eq(H, F))[..., None], F, E)
    out = np.zeros((h * 2, w * 2, 4), np.uint8)
    out[0::2, 0::2] = E0.astype(np.uint8)
    out[0::2, 1::2] = E1.astype(np.uint8)
    out[1::2, 0::2] = E2.astype(np.uint8)
    out[1::2, 1::2] = E3.astype(np.uint8)
    return out


def harden_source(c, kind='base'):
    """Faint-alpha recovery + hard binary alpha (0 or 255) + subtle contrast/vibrancy lift."""
    arr = c.copy()
    a = arr[..., 3]
    if kind == 'base':
        nz = a[a > 8]
        if len(nz) > 20 and float(np.percentile(nz, 50)) < 140.0:
            # Faint-alpha recovery for washed-out 50x44 cells (e.g. ino c6)
            thr = max(10, int(np.percentile(nz, 10)))
        else:
            thr = 28
    else:
        thr = 96
    m = (a > thr).astype(np.uint8)
    # Remove isolated 1px stray speckles
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    for i in range(1, n):
        if st[i, 4] < 2:
            m[lab == i] = 0
    mask = m > 0
    arr[..., 3] = np.where(mask, 255, 0).astype(np.uint8)
    arr[~mask, :3] = 0

    # Subtle contrast + vibrancy lift on opaque pixels (batch only; base uses form-wide cel pass)
    if kind != 'base' and mask.any():
        rgb = arr[..., :3].astype(np.float32)
        mean_luma = float(rgb[mask].mean())
        pivot = min(124.0, max(72.0, mean_luma))
        rgb = np.clip((rgb - pivot) * 1.10 + pivot, 0.0, 255.0)
        gray = rgb.mean(axis=2, keepdims=True)
        rgb = np.clip(gray + (rgb - gray) * 1.12, 0.0, 255.0)
        arr[..., :3] = np.where(mask[..., None], rgb.astype(np.uint8), 0)
    return arr


def enhance_base_form_cells(cells):
    """Form-wide adaptive toe-preserving shadow-lift, HSV vibrancy boost, and clean 22-color
    cel quantization across all 8 cells of a 50x44 base sprite BEFORE 2-pass EPX upscaling."""
    hard = [harden_source(c, kind='base') for c in cells]
    masks = [c[..., 3] > 127 for c in hard]
    all_pix = [c[..., :3][m] for c, m in zip(hard, masks) if m.any()]
    if not all_pix:
        return hard
    all_rgb = np.concatenate(all_pix, axis=0)
    rgb_f = all_rgb.astype(np.float32)
    luma = 0.299 * rgb_f[:, 0] + 0.587 * rgb_f[:, 1] + 0.114 * rgb_f[:, 2]
    med_l = float(np.median(luma))
    p90_l = float(np.percentile(luma, 90))
    p10_l = float(np.percentile(luma, 10))

    # Toe-preserving shadow-lift: keep deep blacks anchored so dark cloaks don't turn dusty grey,
    # while lifting muddy midtones & highlights brightly!
    black_floor = min(p10_l * 0.65, 22.0)
    if med_l < 115.0:
        gamma = float(np.clip(0.70 + 0.28 * (med_l / 115.0), 0.70, 0.96))
    else:
        gamma = 0.98
    span = max(255.0 - black_floor, 180.0)
    p90_post = black_floor + span * (max(0.0, (p90_l - black_floor) / span) ** gamma)
    gain = float(np.clip(204.0 / max(p90_post, 95.0), 1.0, 1.24)) if p90_post < 192.0 else 1.0

    hsv_all = cv2.cvtColor(all_rgb.reshape(-1, 1, 3), cv2.COLOR_RGB2HSV).reshape(-1, 3)
    med_sat = float(np.median(hsv_all[:, 1]))
    sat_boost = float(np.clip(1.40 - 0.22 * (med_sat / 140.0), 1.16, 1.40))

    lifted = []
    for c, mask in zip(hard, masks):
        arr = c.copy()
        if mask.any():
            rgb = arr[..., :3].astype(np.float32)
            norm = np.clip((rgb - black_floor) / span, 0.0, 1.0)
            rgb = black_floor + span * np.power(norm, gamma)
            if gain > 1.01:
                rgb = np.clip(black_floor + (rgb - black_floor) * gain, 0.0, 255.0)
            ml = float((0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2])[mask].mean())
            pivot = min(130.0, max(78.0, ml))
            rgb = np.clip((rgb - pivot) * 1.16 + pivot, 0.0, 255.0)
            rgb_u8 = rgb.astype(np.uint8)
            hsv = cv2.cvtColor(rgb_u8, cv2.COLOR_RGB2HSV).astype(np.float32)
            hsv[..., 1] = np.clip(hsv[..., 1] * sat_boost, 0.0, 255.0)
            rgb_u8 = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2RGB)
            arr[..., :3] = np.where(mask[..., None], rgb_u8, 0)
        lifted.append(arr)

    # Form-wide clean cel-palette quantization (22 crisp cel tones, ZERO dither)
    pix_list = [c[..., :3][m] for c, m in zip(lifted, masks) if m.any()]
    flat = np.concatenate(pix_list, axis=0)
    uniq = np.unique(flat.reshape(-1, 3), axis=0)
    K = min(22, len(uniq))
    if K >= 4:
        rng = np.random.default_rng(42)
        sample = flat if len(flat) <= 4000 else flat[rng.choice(len(flat), 4000, replace=False)]
        criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 15, 1.0)
        cv2.setRNGSeed(42)
        _, _, centers = cv2.kmeans(sample.astype(np.float32), K, None, criteria, 2, cv2.KMEANS_PP_CENTERS)
        centers = np.clip(np.round(centers), 0, 255).astype(np.float32)
        for c, mask in zip(lifted, masks):
            if not mask.any():
                continue
            pts = c[..., :3][mask].astype(np.float32)
            d2 = np.sum((pts[:, None, :] - centers[None, :, :]) ** 2, axis=2)
            c[..., :3][mask] = centers[np.argmin(d2, axis=1)].astype(np.uint8)
    return lifted


def interior_cel_accent(rgba):
    """Subtle 1px dark interior cel-line accent ONLY along high-gradient seams on the darker side."""
    out = rgba.copy()
    op = out[..., 3] > 127
    if not op.any():
        return out
    rgb = out[..., :3].astype(np.float32)
    luma = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    seam = np.zeros(luma.shape, dtype=bool)
    op_h = op[:, :-1] & op[:, 1:]
    strong_h = op_h & ((np.max(np.abs(rgb[:, :-1] - rgb[:, 1:]), axis=2) > 58) | (np.abs(luma[:, :-1] - luma[:, 1:]) > 44))
    seam[:, :-1] |= strong_h & (luma[:, :-1] <= luma[:, 1:]) & (luma[:, :-1] > 36)
    seam[:, 1:] |= strong_h & (luma[:, 1:] < luma[:, :-1]) & (luma[:, 1:] > 36)
    op_v = op[:-1, :] & op[1:, :]
    strong_v = op_v & ((np.max(np.abs(rgb[:-1, :] - rgb[1:, :]), axis=2) > 58) | (np.abs(luma[:-1, :] - luma[1:, :]) > 44))
    seam[:-1, :] |= strong_v & (luma[:-1, :] <= luma[1:, :]) & (luma[:-1, :] > 36)
    seam[1:, :] |= strong_v & (luma[1:, :] < luma[:-1, :]) & (luma[1:, :] > 36)
    if seam.any():
        out[seam, 0] = np.clip(rgb[seam, 0] * 0.58 + OUTLINE[0] * 0.42, 0, 255).astype(np.uint8)
        out[seam, 1] = np.clip(rgb[seam, 1] * 0.58 + OUTLINE[1] * 0.42, 0, 255).astype(np.uint8)
        out[seam, 2] = np.clip(rgb[seam, 2] * 0.58 + OUTLINE[2] * 0.42, 0, 255).astype(np.uint8)
    return out


def upscale(c, s, kind='base'):
    """Pixel-crisp HD-2D upscaler:
    - batch (96x96): hard alpha -> 1-pass Tolerance-EPX (2x) -> zero mixels, razor sharp!
    - base (50x44, already cel-enhanced): 2-pass Tolerance-EPX (4x) -> crisp nearest -> subtle interior cel accent.
    """
    if kind == 'base':
        ep1 = scale2x_tol(c, tol=18)
        ep = scale2x_tol(ep1, tol=14)
        eh, ew = ep.shape[:2]
        s_rem = s / 4.0
        W, H = max(1, int(round(ew * s_rem))), max(1, int(round(eh * s_rem)))
        up = ep if (W == ew and H == eh) else cv2.resize(ep, (W, H), interpolation=cv2.INTER_NEAREST)
        m = up[..., 3] > 127
        up[..., 3] = np.where(m, 255, 0).astype(np.uint8)
        up[~m, :3] = 0
        up = interior_cel_accent(up)
        return up

    arr = harden_source(c, kind=kind)
    ep = scale2x_tol(arr, tol=22)
    eh, ew = ep.shape[:2]
    s_rem = s / 2.0
    if s_rem <= 1.48 and eh <= CELL - 8 and ew <= CELL - 8:
        # Exact 2x EPX for 96x96 batch sprites -> zero mixels, razor sharp!
        up = ep
    else:
        si = max(1, int(round(s_rem)))
        if abs(s_rem - si) <= 0.42 and eh * si <= CELL - 10 and ew * si <= CELL - 10:
            W, H = ew * si, eh * si
        else:
            W, H = max(1, int(round(ew * s_rem))), max(1, int(round(eh * s_rem)))
        up = ep if (W == ew and H == eh) else cv2.resize(ep, (W, H), interpolation=cv2.INTER_NEAREST)
    # Enforce hard alpha {0, 255}
    m = up[..., 3] > 127
    up[..., 3] = np.where(m, 255, 0).astype(np.uint8)
    up[~m, :3] = 0
    return up


def outline(rgba, px=2):
    """Crisp hard-alpha dark ink outline (#121018) with ZERO Gaussian blur."""
    pad = px + 1
    out = np.pad(rgba, ((pad, pad), (pad, pad), (0, 0)), mode='constant', constant_values=0)
    m = (out[..., 3] > 127).astype(np.uint8)
    if px <= 1:
        k = np.ones((3, 3), np.uint8)
    else:
        k = np.array([
            [0, 1, 1, 1, 0],
            [1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1],
            [0, 1, 1, 1, 0],
        ], np.uint8)
    d = cv2.dilate(m, k)
    ring = (d > 0) & (m == 0)
    out[ring, 0] = OUTLINE[0]
    out[ring, 1] = OUTLINE[1]
    out[ring, 2] = OUTLINE[2]
    out[ring, 3] = 255
    out[m > 0, 3] = 255
    return out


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

    if kind == 'base':
        cells = enhance_base_form_cells(cells)
        bbs = [bbox(c[..., 3], thr=127) or bbs[i] for i, c in enumerate(cells)]

    # Global scale from idle body height, capped ONLY by idle width
    ib = bbs[ref]
    idle_w = ib[2] - ib[0]
    idle_h = ib[3] - ib[1]
    s = STAND_H / max(idle_h, 1)
    s = min(s, (CELL - 16) / max(idle_w, 1))
    qa['scale'] = round(float(s), 3)

    out_px = 1 if kind == 'batch' else 2
    out = []
    for i in range(NF):
        c = cells[i]
        bb_src = bbs[i]
        ch, cw = c.shape[:2]
        if bb_src:
            x0, y0, x1, y1 = max(0, bb_src[0] - 1), max(0, bb_src[1] - 1), min(cw, bb_src[2] + 1), min(ch, bb_src[3] + 1)
            c_crop = c[y0:y1, x0:x1]
            fw, fh = bb_src[2] - bb_src[0], bb_src[3] - bb_src[1]
        else:
            c_crop = c
            fw, fh = cw, ch
        # Per-frame overflow cap (only if an attack/jutsu effect exceeds cell bounds)
        s_i = min(s, (CELL - 14) / max(fw, 1), (CELL - 14) / max(fh, 1))
        up = upscale(c_crop, s_i, kind=kind)
        up = outline(up, px=out_px)
        H, W = up.shape[:2]
        canvas = np.zeros((CELL, CELL, 4), np.uint8)
        bb = bbox(up[..., 3], 127)
        if bb:
            bx0, by0, bx1, by1 = bb
            # Center horizontally on x=128, feet/bottom on BASELINE=248 (contract #12)
            ox = int(round(CELL / 2.0 - (bx0 + bx1) / 2.0))
            oy = int(BASELINE - (by1 - 1))
            if bx0 + ox < 2: ox = 2 - bx0
            if bx1 + ox > CELL - 2: ox = (CELL - 2) - bx1
            if by0 + oy < 2: oy = 2 - by0
            if by1 + oy > CELL - 2: oy = (CELL - 2) - by1
        else:
            ox, oy = (CELL - W) // 2, BASELINE - H
        ys0, xs0 = max(0, oy), max(0, ox)
        ys1, xs1 = min(CELL, oy + H), min(CELL, ox + W)
        if ys1 > ys0 and xs1 > xs0:
            canvas[ys0:ys1, xs0:xs1] = up[ys0 - oy:ys1 - oy, xs0 - ox:xs1 - ox]
        out.append(canvas)

    # Consistent shading across frames of form (only on interior non-outline pixels)
    lums = []
    for f in out:
        m = (f[..., 3] > 128) & ((f[..., 0] != OUTLINE[0]) | (f[..., 1] != OUTLINE[1]) | (f[..., 2] != OUTLINE[2]))
        lums.append(float(f[..., :3][m].mean()) if m.any() else 0.0)
    valid_lums = [v for v in lums if v > 0]
    target = float(np.median(valid_lums)) if valid_lums else 0.0
    for i, f in enumerate(out):
        if lums[i] > 0 and target > 0:
            g = float(np.clip(target / lums[i], 0.88, 1.12))
            if abs(g - 1.0) > 0.02:
                m = (f[..., 3] > 128) & ((f[..., 0] != OUTLINE[0]) | (f[..., 1] != OUTLINE[1]) | (f[..., 2] != OUTLINE[2]))
                f[..., :3][m] = np.clip(f[..., :3][m].astype(np.float32) * g, 0, 255).astype(np.uint8)

    # Post QA
    for i, f in enumerate(out):
        bb = bbox(f[..., 3], 127)
        qa['frames'][i]['out_bbox'] = [int(v) for v in bb] if bb else None
        qa['frames'][i]['cropped_out'] = bool(bb and (bb[0] <= 0 or bb[2] >= CELL or bb[1] <= 0 or bb[3] >= CELL))
        a = f[..., 3]
        qa['frames'][i]['halo_px'] = int(((a > 0) & (a < 255)).sum())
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
