#!/usr/bin/env python3
"""
gen_v124_assets.py — Procedural HD-2D Pixel-Art Asset Generator for v12.4 Roster & Assist Expansion.

Generates crisp, lossless pixel-art sprites (768x96 RGBA = 8 poses of 96x96, drawn on a 48x48 pixel
grid and 2x nearest-scaled) and 64x64 pixel portraits (drawn on a 32x32 pixel grid and 2x nearest-scaled)
for:
  - Playable #81: danzo (Shimura Danzo) & awakened form danzo_izanagi
  - 16 Brand-New Non-Duplicate Assists:
    iruka, kurenai, anko, karin, jugo, darui, kurotsuchi, chojuro,
    tayuya, zetsu, hanzo, yugito, utakata, fu, gamabunta, ibiki

Also writes:
  - assets/rig_v124.json (ANIM_V12 cell.full rig definitions for all 18 forms)
  - assets/contact_sheet.png (labeled visual inspection sheet)

Pure Python/PIL procedural pixel art — zero external copyrighted sprites, zero AI-generated images.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
ASSETS_DIR = HERE / 'assets'
SPRITES_DIR = ASSETS_DIR / 'sprites'
PORTRAITS_DIR = ASSETS_DIR / 'portraits'

# Palette helpers
def hx(s: str, a: int = 255) -> tuple[int, int, int, int]:
    s = s.lstrip('#')
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)

def shade(col: tuple[int, int, int, int], factor: float) -> tuple[int, int, int, int]:
    return (
        max(0, min(255, int(col[0] * factor))),
        max(0, min(255, int(col[1] * factor))),
        max(0, min(255, int(col[2] * factor))),
        col[3],
    )

OUTLINE = (18, 20, 30, 255)
WHITE = (244, 246, 252, 255)
SHARINGAN_RED = (224, 36, 48, 255)
SKIN_LIGHT = hx('#f6d2b4')
SKIN_TAN = hx('#d9a377')
SKIN_DARK = hx('#8b5a3c')
SKIN_PALE = hx('#e8e4ea')
SKIN_WHITE = hx('#f1f5f9')
SKIN_BLACK = hx('#242732')


# Character visual specs for all 18 forms
SPECS = [
    {
        'id': 'danzo', 'label': 'Danzo',
        'skin': SKIN_LIGHT, 'hair': hx('#1f2430'), 'hair_style': 'danzo',
        'top': hx('#262936'), 'trim': hx('#d6d3cb'), 'pants': hx('#1c1f29'),
        'accent': hx('#94a3b8'), 'eye': hx('#1f2937'), 'aura': hx('#38bdf8'),
        'bandaged_eye': True, 'bandaged_arm': True, 'chin_scar': True, 'robe': True,
        'weapon': 'wind_blade', 'headband': None,
    },
    {
        'id': 'danzo_izanagi', 'label': 'Danzo Izanagi',
        'skin': SKIN_LIGHT, 'hair': hx('#151822'), 'hair_style': 'danzo',
        'top': hx('#1c1e2a'), 'trim': hx('#e5e2da'), 'pants': hx('#141620'),
        'accent': hx('#dc2626'), 'eye': SHARINGAN_RED, 'aura': hx('#dc2626'),
        'izanagi_arm': True, 'wood_shoulder': True, 'chin_scar': True, 'robe': True,
        'weapon': 'izanagi_orb', 'headband': None,
    },
    {
        'id': 'iruka', 'label': 'Iruka',
        'skin': SKIN_TAN, 'hair': hx('#3b2820'), 'hair_style': 'ponytail_spiky',
        'top': hx('#3f6b47'), 'trim': hx('#1f2937'), 'pants': hx('#1e293b'),
        'accent': hx('#facc15'), 'eye': hx('#1e1b18'), 'aura': hx('#facc15'),
        'nose_scar': True, 'flak_vest': True, 'headband': hx('#1e3a5f'),
        'weapon': 'seal_tag',
    },
    {
        'id': 'kurenai', 'label': 'Kurenai',
        'skin': SKIN_LIGHT, 'hair': hx('#1b1824'), 'hair_style': 'wild_long',
        'top': hx('#ece8f2'), 'trim': hx('#dc2626'), 'pants': hx('#2a2438'),
        'accent': hx('#f43f5e'), 'eye': hx('#dc2626'), 'aura': hx('#fb7185'),
        'red_lipstick': True, 'bandage_tunic': True, 'headband': None,
        'weapon': 'petals',
    },
    {
        'id': 'anko', 'label': 'Anko',
        'skin': SKIN_LIGHT, 'hair': hx('#5b4675'), 'hair_style': 'spiky_bun',
        'top': hx('#c9a679'), 'trim': hx('#4c3b5c'), 'pants': hx('#27272a'),
        'accent': hx('#a855f7'), 'eye': hx('#5c4033'), 'aura': hx('#a855f7'),
        'trench_coat': True, 'mesh_shirt': True, 'headband': hx('#334155'),
        'weapon': 'snake',
    },
    {
        'id': 'karin', 'label': 'Karin',
        'skin': SKIN_LIGHT, 'hair': hx('#dc2626'), 'hair_style': 'karin',
        'top': hx('#6d4c7d'), 'trim': hx('#e2e8f0'), 'pants': hx('#1e1b2e'),
        'accent': hx('#4ade80'), 'eye': hx('#dc2626'), 'aura': hx('#4ade80'),
        'glasses': hx('#991b1b'), 'headband': None,
        'weapon': 'heal_pulse',
    },
    {
        'id': 'jugo', 'label': 'Jugo',
        'skin': SKIN_LIGHT, 'hair': hx('#ea580c'), 'hair_style': 'spiky_tall',
        'top': hx('#374151'), 'trim': hx('#7c3aed'), 'pants': hx('#1f2937'),
        'accent': hx('#f97316'), 'eye': hx('#f59e0b'), 'aura': hx('#f97316'),
        'bulky': True, 'curse_arm': True, 'headband': None,
        'weapon': 'curse_fist',
    },
    {
        'id': 'darui', 'label': 'Darui',
        'skin': SKIN_DARK, 'hair': hx('#e2e8f0'), 'hair_style': 'spiky_wild',
        'top': hx('#e5e7eb'), 'trim': hx('#1e293b'), 'pants': hx('#1e293b'),
        'accent': hx('#e879f9'), 'eye': hx('#1e293b'), 'aura': hx('#e879f9'),
        'flak_vest': True, 'headband': hx('#1e293b'),
        'weapon': 'cleaver',
    },
    {
        'id': 'kurotsuchi', 'label': 'Kurotsuchi',
        'skin': SKIN_LIGHT, 'hair': hx('#18181b'), 'hair_style': 'bob',
        'top': hx('#b91c1c'), 'trim': hx('#475569'), 'pants': hx('#27272a'),
        'accent': hx('#cbd5e1'), 'eye': hx('#334155'), 'aura': hx('#cbd5e1'),
        'headband': hx('#991b1b'),
        'weapon': 'lime_wave',
    },
    {
        'id': 'chojuro', 'label': 'Chojuro',
        'skin': SKIN_LIGHT, 'hair': hx('#60a5fa'), 'hair_style': 'spiky_short',
        'top': hx('#2563eb'), 'trim': hx('#dbeafe'), 'pants': hx('#1e3a5f'),
        'accent': hx('#38bdf8'), 'eye': hx('#1e293b'), 'aura': hx('#38bdf8'),
        'glasses': hx('#1e293b'), 'headband': hx('#1e3a5f'),
        'weapon': 'hiramekarei',
    },
    {
        'id': 'tayuya', 'label': 'Tayuya',
        'skin': SKIN_LIGHT, 'hair': hx('#e11d48'), 'hair_style': 'long_straight',
        'top': hx('#d6b98c'), 'trim': hx('#7c3aed'), 'pants': hx('#27272a'),
        'accent': hx('#c084fc'), 'eye': hx('#78350f'), 'aura': hx('#c084fc'),
        'hat': hx('#27272a'), 'rope_belt': True, 'headband': None,
        'weapon': 'flute',
    },
    {
        'id': 'zetsu', 'label': 'Zetsu',
        'skin': SKIN_WHITE, 'hair': hx('#15803d'), 'hair_style': 'flytrap',
        'top': hx('#14141c'), 'trim': hx('#dc2626'), 'pants': hx('#14141c'),
        'accent': hx('#22c55e'), 'eye': hx('#facc15'), 'aura': hx('#4ade80'),
        'split_face': True, 'akatsuki_cloak': True, 'headband': None,
        'weapon': 'spores',
    },
    {
        'id': 'hanzo', 'label': 'Hanzo',
        'skin': SKIN_PALE, 'hair': hx('#9ca3af'), 'hair_style': 'hood',
        'top': hx('#27272a'), 'trim': hx('#7e22ce'), 'pants': hx('#18181b'),
        'accent': hx('#a855f7'), 'eye': hx('#94a3b8'), 'aura': hx('#9333ea'),
        'gas_mask': True, 'robe': True, 'headband': hx('#475569'),
        'weapon': 'kusarigama',
    },
    {
        'id': 'yugito', 'label': 'Yugito',
        'skin': SKIN_LIGHT, 'hair': hx('#fde047'), 'hair_style': 'high_ponytail',
        'top': hx('#1e293b'), 'trim': hx('#38bdf8'), 'pants': hx('#0f172a'),
        'accent': hx('#38bdf8'), 'eye': hx('#2563eb'), 'aura': hx('#38bdf8'),
        'blue_flames': True, 'headband': hx('#1e293b'),
        'weapon': 'blue_fire',
    },
    {
        'id': 'utakata', 'label': 'Utakata',
        'skin': SKIN_LIGHT, 'hair': hx('#3b2820'), 'hair_style': 'bang_cover',
        'top': hx('#bae6fd'), 'trim': hx('#0284c7'), 'pants': hx('#1e293b'),
        'accent': hx('#7dd3fc'), 'eye': hx('#d97706'), 'aura': hx('#7dd3fc'),
        'robe': True, 'headband': None,
        'weapon': 'bubble_pipe',
    },
    {
        'id': 'fu', 'label': 'Fu',
        'skin': SKIN_TAN, 'hair': hx('#34d399'), 'hair_style': 'short_fluffy',
        'top': hx('#f1f5f9'), 'trim': hx('#f97316'), 'pants': hx('#334155'),
        'accent': hx('#a3e635'), 'eye': hx('#f97316'), 'aura': hx('#a3e635'),
        'wings': True, 'headband': hx('#ea580c'),
        'weapon': 'scale_powder',
    },
    {
        'id': 'gamabunta', 'label': 'Gamabunta',
        'skin': hx('#c2410c'), 'hair': hx('#9a3412'), 'hair_style': 'toad',
        'top': hx('#1e3a8a'), 'trim': hx('#f8fafc'), 'pants': hx('#9a3412'),
        'accent': hx('#38bdf8'), 'eye': hx('#facc15'), 'aura': hx('#0ea5e9'),
        'is_toad': True, 'headband': None,
        'weapon': 'toad_blade',
    },
    {
        'id': 'ibiki', 'label': 'Ibiki',
        'skin': SKIN_TAN, 'hair': hx('#1e293b'), 'hair_style': 'bandana',
        'top': hx('#1f2937'), 'trim': hx('#64748b'), 'pants': hx('#111827'),
        'accent': hx('#94a3b8'), 'eye': hx('#18181b'), 'aura': hx('#94a3b8'),
        'bulky': True, 'trench_coat': True, 'face_scars': True, 'headband': hx('#1e293b'),
        'weapon': 'iron_chains',
    },
]


def add_pixel_outline(img: Image.Image, outline_col=OUTLINE) -> Image.Image:
    """Adds a crisp 1px dark outline around non-transparent pixels."""
    w, h = img.size
    src = img.load()
    out = img.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] == 0:
                has_n = False
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 200:
                        has_n = True
                        break
                if has_n:
                    dst[x, y] = outline_col
    return out


def draw_rect(d: ImageDraw.ImageDraw, x0, y0, x1, y1, col):
    d.rectangle([int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))], fill=col)


def draw_toad_cell(spec: dict, pose: int) -> Image.Image:
    """Custom crisp pixel-art boss toad (Gamabunta) on 48x48 grid -> 2x scaled to 96x96."""
    im = Image.new('RGBA', (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    red = spec['skin']
    red_dk = shade(red, 0.72)
    red_hi = shade(red, 1.18)
    belly = hx('#fde68a')
    coat = spec['top']
    coat_dk = shade(coat, 0.72)

    ox, oy = 0, 0
    if pose == 1:
        ox, oy = 2, -2
    elif pose in (2, 3):
        ox, oy = 3, -1
    elif pose == 4:
        oy = -5
    elif pose == 5:
        oy = 2
    elif pose == 6:
        oy = -2
    elif pose == 7:
        ox, oy = -3, 1

    # Hind legs
    draw_rect(d, 8 + ox, 34 + oy, 16 + ox, 44 + oy, red_dk)
    draw_rect(d, 30 + ox, 34 + oy, 38 + ox, 44 + oy, red_dk)
    draw_rect(d, 7 + ox, 42 + oy, 17 + ox, 45 + oy, red)
    draw_rect(d, 30 + ox, 42 + oy, 40 + ox, 45 + oy, red)

    # Wide toad body + dark blue happi coat
    d.ellipse([9 + ox, 16 + oy, 39 + ox, 42 + oy], fill=red)
    d.ellipse([11 + ox, 17 + oy, 36 + ox, 30 + oy], fill=red_hi)
    # Coat over torso
    draw_rect(d, 11 + ox, 22 + oy, 37 + ox, 38 + oy, coat)
    draw_rect(d, 11 + ox, 34 + oy, 37 + ox, 38 + oy, coat_dk)
    # Belly strip
    draw_rect(d, 20 + ox, 22 + oy, 28 + ox, 39 + oy, belly)
    # White collar trim
    draw_rect(d, 17 + ox, 21 + oy, 20 + ox, 35 + oy, WHITE)
    draw_rect(d, 28 + ox, 21 + oy, 31 + ox, 35 + oy, WHITE)

    # Broad toad head
    d.ellipse([12 + ox, 9 + oy, 36 + ox, 24 + oy], fill=red)
    d.ellipse([14 + ox, 10 + oy, 33 + ox, 17 + oy], fill=red_hi)
    # Yellow toad eyes (slanted fierce)
    draw_rect(d, 16 + ox, 11 + oy, 21 + ox, 15 + oy, hx('#facc15'))
    draw_rect(d, 27 + ox, 11 + oy, 32 + ox, 15 + oy, hx('#facc15'))
    draw_rect(d, 18 + ox, 12 + oy, 20 + ox, 14 + oy, OUTLINE)
    draw_rect(d, 29 + ox, 12 + oy, 31 + ox, 14 + oy, OUTLINE)
    # Cheek scar + wide mouth
    draw_rect(d, 15 + ox, 18 + oy, 34 + ox, 19 + oy, red_dk)
    # Smoking kiseru pipe!
    draw_rect(d, 31 + ox, 17 + oy, 40 + ox, 18 + oy, hx('#d97706'))
    draw_rect(d, 39 + ox, 15 + oy, 42 + ox, 18 + oy, hx('#f59e0b'))
    if pose in (0, 6):
        d.ellipse([40 + ox, 10 + oy, 45 + ox, 14 + oy], fill=(226, 232, 240, 210))

    # Giant tanto sword on hip or swung
    if pose in (2, 3):
        draw_rect(d, 33 + ox, 15 + oy, 45 + ox, 19 + oy, hx('#e2e8f0'))
        draw_rect(d, 32 + ox, 14 + oy, 34 + ox, 20 + oy, hx('#facc15'))
    elif pose == 6:
        # Water cannonball charging at mouth!
        d.ellipse([33 + ox, 13 + oy, 45 + ox, 25 + oy], fill=hx('#38bdf8'))
        d.ellipse([36 + ox, 16 + oy, 42 + ox, 22 + oy], fill=WHITE)
    else:
        draw_rect(d, 9 + ox, 26 + oy, 15 + ox, 31 + oy, hx('#cbd5e1'))

    im = add_pixel_outline(im)
    return im.resize((96, 96), Image.NEAREST)


def draw_character_cell(spec: dict, pose: int) -> Image.Image:
    """Draws one 48x48 crisp pixel-art ninja pose and 2x nearest-scales to 96x96.
    Poses: 0=idle, 1=run, 2=strike1, 3=strike2, 4=jump, 5=guard, 6=jutsu, 7=hurt.
    Character faces RIGHT (+x). Feet touch y=45 (90px in 96x96).
    """
    if spec.get('is_toad'):
        return draw_toad_cell(spec, pose)

    im = Image.new('RGBA', (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    skin = spec['skin']
    skin_dk = shade(skin, 0.80)
    hair = spec['hair']
    hair_hi = shade(hair, 1.28)
    hair_dk = shade(hair, 0.72)
    top = spec['top']
    top_dk = shade(top, 0.72)
    top_hi = shade(top, 1.22)
    trim = spec['trim']
    pants = spec['pants']
    pants_dk = shade(pants, 0.72)
    accent = spec['accent']
    eye = spec['eye']
    aura = spec['aura']
    bulky = spec.get('bulky', False)

    # Pose transforms (cx = center X, baseY = feet Y)
    cx = 23
    by = 45
    lean = 0
    bob = 0
    leg_l = (-3, 0)
    leg_r = (3, 0)
    arm_b = (-6, -20)
    arm_f = (6, -20)
    arm_f_ext = 0

    if pose == 1:  # ninja run
        lean = 4; bob = 1; leg_l = (-6, -1); leg_r = (5, 0)
        arm_b = (-9, -18); arm_f = (-7, -16)
    elif pose == 2:  # strike 1
        lean = 3; bob = 1; leg_l = (-5, 0); leg_r = (5, 0)
        arm_b = (-6, -19); arm_f = (10, -21); arm_f_ext = 5
    elif pose == 3:  # strike 2 / kick / heavy slash
        lean = 4; bob = 0; leg_l = (-4, 0); leg_r = (8, -4)
        arm_b = (-7, -21); arm_f = (11, -24); arm_f_ext = 6
    elif pose == 4:  # jump
        lean = 1; bob = -5; leg_l = (-4, -3); leg_r = (3, -5)
        arm_b = (-7, -23); arm_f = (7, -25)
    elif pose == 5:  # guard / brace
        lean = -1; bob = 2; leg_l = (-4, 0); leg_r = (4, 0)
        arm_b = (2, -21); arm_f = (6, -22)
    elif pose == 6:  # jutsu / hand-seal / cast
        lean = 1; bob = 0; leg_l = (-4, 0); leg_r = (4, 0)
        arm_b = (3, -21); arm_f = (9, -22); arm_f_ext = 4
    elif pose == 7:  # hurt
        lean = -4; bob = 1; leg_l = (-3, 0); leg_r = (3, -1)
        arm_b = (-7, -24); arm_f = (5, -24)

    tx = cx + lean
    ty = by - 25 + bob  # torso top Y
    tw = 6 if bulky else 5

    # Optional back aura / wings / blue flames / wood shoulder
    if spec.get('wings'):
        wcol = hx('#bef264', 210)
        d.polygon([(tx - 4, ty + 2), (tx - 15, ty - 5), (tx - 13, ty + 6)], fill=wcol)
        d.polygon([(tx - 4, ty + 6), (tx - 14, ty + 8), (tx - 10, ty + 14)], fill=hx('#84cc16', 200))
    if spec.get('blue_flames') and pose in (2, 3, 6):
        d.ellipse([tx - 12, ty - 6, tx + 13, ty + 16], fill=(56, 189, 248, 95))
    if spec.get('wood_shoulder'):
        # Hashirama Wood Release sprouting from Danzo's right shoulder!
        wood = hx('#854d0e')
        wood_hi = hx('#a16207')
        d.polygon([(tx + 3, ty + 2), (tx + 12, ty - 7), (tx + 9, ty + 1)], fill=wood)
        d.polygon([(tx + 4, ty + 1), (tx + 10, ty - 5), (tx + 8, ty + 0)], fill=wood_hi)
        if pose in (2, 3, 6):
            d.ellipse([tx - 11, ty - 8, tx + 14, ty + 16], fill=(220, 38, 38, 80))

    # Back arm
    bax, bay = tx + arm_b[0], by + arm_b[1] + bob
    draw_rect(d, bax - 2, bay, bax + 2, bay + 8, top_dk)
    draw_rect(d, bax - 1, bay + 7, bax + 2, bay + 10, skin_dk)

    # Legs (boots + pants)
    for lx_off, ly_off in (leg_l, leg_r):
        lx = cx + lx_off
        ly = by + ly_off
        draw_rect(d, lx - 2, ty + 11, lx + 2, ly - 3, pants)
        draw_rect(d, lx - 2, ty + 11, lx - 1, ly - 3, pants_dk)
        # Shinobi sandal
        draw_rect(d, lx - 2, ly - 3, lx + 3, ly, hx('#1e293b'))

    # Torso / Robe / Cloak
    if spec.get('robe') or spec.get('akatsuki_cloak') or spec.get('trench_coat'):
        draw_rect(d, tx - tw, ty, tx + tw, by - 5 + bob, top)
        draw_rect(d, tx - tw, ty, tx - tw + 2, by - 5 + bob, top_dk)
        draw_rect(d, tx + tw - 2, ty + 1, tx + tw, by - 6 + bob, top_hi)
        # Diagonal inner robe/trim
        if spec['id'] in ('danzo', 'danzo_izanagi'):
            d.polygon([(tx - 4, ty), (tx + 3, ty), (tx - 1, ty + 11), (tx - 4, ty + 11)], fill=trim)
            draw_rect(d, tx - tw, ty + 9, tx + tw, ty + 11, hx('#475569'))
        elif spec.get('akatsuki_cloak'):
            # Iconic red cloud motif
            draw_rect(d, tx - 3, ty + 5, tx + 2, ty + 8, trim)
            draw_rect(d, tx - 1, ty + 12, tx + 4, ty + 15, trim)
        else:
            draw_rect(d, tx - 1, ty, tx + 1, by - 7 + bob, trim)
    else:
        draw_rect(d, tx - tw, ty, tx + tw, ty + 13, top)
        draw_rect(d, tx - tw, ty, tx - tw + 2, ty + 13, top_dk)
        draw_rect(d, tx + tw - 2, ty + 1, tx + tw, ty + 12, top_hi)
        if spec.get('flak_vest'):
            draw_rect(d, tx - tw, ty + 2, tx + tw, ty + 11, top)
            draw_rect(d, tx - 1, ty + 2, tx + 1, ty + 11, top_dk)
            draw_rect(d, tx - tw + 1, ty + 5, tx - 2, ty + 8, trim)
            draw_rect(d, tx + 2, ty + 5, tx + tw - 1, ty + 8, trim)
        elif spec.get('bandage_tunic'):
            for yy in range(ty + 1, ty + 12, 3):
                draw_rect(d, tx - tw, yy, tx + tw, yy, trim)
        elif spec.get('rope_belt'):
            draw_rect(d, tx - tw - 1, ty + 10, tx + tw + 1, ty + 12, trim)
        else:
            draw_rect(d, tx - tw, ty + 10, tx + tw, ty + 12, trim)

    # Head
    hx0 = tx - 5
    hy0 = ty - 11
    if spec.get('split_face'):
        # Zetsu: half white, half black + green flytrap collar!
        draw_rect(d, hx0 - 3, hy0 - 2, hx0 + 13, hy0 + 11, hair)
        draw_rect(d, hx0, hy0, hx0 + 5, hy0 + 9, SKIN_WHITE)
        draw_rect(d, hx0 + 5, hy0, hx0 + 10, hy0 + 9, SKIN_BLACK)
        draw_rect(d, hx0 + 2, hy0 + 4, hx0 + 3, hy0 + 5, eye)
        draw_rect(d, hx0 + 7, hy0 + 4, hx0 + 8, hy0 + 5, eye)
    else:
        draw_rect(d, hx0, hy0, hx0 + 10, hy0 + 10, skin)
        draw_rect(d, hx0, hy0, hx0 + 2, hy0 + 10, skin_dk)
        # Eyes (facing right)
        if spec.get('bandaged_eye'):
            # White bandage over right eye (facing right = front eye bandaged!)
            draw_rect(d, hx0, hy0 + 1, hx0 + 10, hy0 + 5, WHITE)
            draw_rect(d, hx0 + 2, hy0 + 5, hx0 + 4, hy0 + 6, eye)
        else:
            draw_rect(d, hx0 + 3, hy0 + 4, hx0 + 4, hy0 + 6, WHITE)
            draw_rect(d, hx0 + 4, hy0 + 4, hx0 + 5, hy0 + 6, eye)
            draw_rect(d, hx0 + 7, hy0 + 4, hx0 + 8, hy0 + 6, WHITE)
            draw_rect(d, hx0 + 8, hy0 + 4, hx0 + 9, hy0 + 6, eye)
        if spec.get('glasses'):
            gc = spec['glasses']
            draw_rect(d, hx0 + 2, hy0 + 3, hx0 + 10, hy0 + 3, gc)
            draw_rect(d, hx0 + 2, hy0 + 6, hx0 + 10, hy0 + 6, gc)
        if spec.get('nose_scar'):
            draw_rect(d, hx0 + 3, hy0 + 6, hx0 + 9, hy0 + 6, hx('#b45309'))
        if spec.get('chin_scar'):
            draw_rect(d, hx0 + 5, hy0 + 8, hx0 + 7, hy0 + 9, hx('#9a3412'))
        if spec.get('face_scars'):
            draw_rect(d, hx0 + 3, hy0 + 5, hx0 + 5, hy0 + 8, hx('#7c2d12'))
            draw_rect(d, hx0 + 7, hy0 + 6, hx0 + 9, hy0 + 8, hx('#7c2d12'))
        if spec.get('gas_mask'):
            draw_rect(d, hx0 + 2, hy0 + 5, hx0 + 10, hy0 + 10, hx('#334155'))
            draw_rect(d, hx0 + 5, hy0 + 6, hx0 + 8, hy0 + 9, hx('#64748b'))
        if spec.get('red_lipstick'):
            draw_rect(d, hx0 + 6, hy0 + 8, hx0 + 8, hy0 + 8, hx('#dc2626'))

        # Hair styles
        hs = spec['hair_style']
        if hs == 'danzo':
            draw_rect(d, hx0 - 1, hy0 - 3, hx0 + 10, hy0 + 2, hair)
            draw_rect(d, hx0 - 2, hy0 - 1, hx0 + 1, hy0 + 6, hair_dk)
            draw_rect(d, hx0 + 2, hy0 - 3, hx0 + 8, hy0 - 1, hair_hi)
        elif hs == 'ponytail_spiky':
            draw_rect(d, hx0 - 1, hy0 - 3, hx0 + 10, hy0 + 2, hair)
            draw_rect(d, hx0 - 5, hy0 - 2, hx0 - 1, hy0 + 2, hair_dk)
        elif hs == 'wild_long':
            draw_rect(d, hx0 - 3, hy0 - 3, hx0 + 11, hy0 + 3, hair)
            draw_rect(d, hx0 - 4, hy0 + 1, hx0 + 1, hy0 + 12, hair_dk)
        elif hs == 'spiky_bun':
            draw_rect(d, hx0 - 2, hy0 - 3, hx0 + 10, hy0 + 2, hair)
            draw_rect(d, hx0 - 5, hy0 - 4, hx0 - 1, hy0 + 1, hair_hi)
        elif hs == 'karin':
            draw_rect(d, hx0 - 2, hy0 - 3, hx0 + 11, hy0 + 2, hair)
            draw_rect(d, hx0 - 3, hy0 + 1, hx0 + 2, hy0 + 12, hair_dk)
            draw_rect(d, hx0 + 1, hy0 - 3, hx0 + 8, hy0 - 1, hair_hi)
        elif hs == 'spiky_tall':
            draw_rect(d, hx0 - 1, hy0 - 5, hx0 + 10, hy0 + 2, hair)
            draw_rect(d, hx0 + 1, hy0 - 6, hx0 + 8, hy0 - 2, hair_hi)
        elif hs == 'spiky_wild':
            draw_rect(d, hx0 - 2, hy0 - 4, hx0 + 11, hy0 + 2, hair)
            draw_rect(d, hx0 + 2, hy0 - 5, hx0 + 9, hy0 - 1, WHITE)
        elif hs == 'bob':
            draw_rect(d, hx0 - 2, hy0 - 3, hx0 + 11, hy0 + 2, hair)
            draw_rect(d, hx0 - 2, hy0 + 1, hx0 + 1, hy0 + 9, hair_dk)
        elif hs == 'spiky_short':
            draw_rect(d, hx0 - 1, hy0 - 4, hx0 + 11, hy0 + 2, hair)
            draw_rect(d, hx0 + 2, hy0 - 4, hx0 + 9, hy0 - 1, hair_hi)
        elif hs == 'long_straight':
            draw_rect(d, hx0 - 2, hy0 - 3, hx0 + 11, hy0 + 2, hair)
            draw_rect(d, hx0 - 3, hy0 + 1, hx0 + 1, hy0 + 14, hair_dk)
            if spec.get('hat'):
                draw_rect(d, hx0 - 2, hy0 - 4, hx0 + 11, hy0 - 1, spec['hat'])
        elif hs == 'hood':
            draw_rect(d, hx0 - 2, hy0 - 4, hx0 + 11, hy0 + 3, top)
            draw_rect(d, hx0 - 3, hy0, hx0 + 1, hy0 + 10, top_dk)
        elif hs == 'high_ponytail':
            draw_rect(d, hx0 - 1, hy0 - 3, hx0 + 10, hy0 + 2, hair)
            draw_rect(d, hx0 - 6, hy0 - 5, hx0 - 1, hy0 + 4, hair_hi)
        elif hs == 'bang_cover':
            draw_rect(d, hx0 - 2, hy0 - 3, hx0 + 11, hy0 + 3, hair)
            draw_rect(d, hx0 - 2, hy0 + 1, hx0 + 1, hy0 + 11, hair_dk)
            draw_rect(d, hx0 + 5, hy0 + 2, hx0 + 7, hy0 + 6, hair)
        elif hs == 'short_fluffy':
            draw_rect(d, hx0 - 2, hy0 - 4, hx0 + 11, hy0 + 2, hair)
            draw_rect(d, hx0, hy0 - 4, hx0 + 9, hy0 - 1, hair_hi)
        elif hs == 'bandana':
            draw_rect(d, hx0 - 1, hy0 - 3, hx0 + 10, hy0 + 2, hair)
            draw_rect(d, hx0 - 4, hy0, hx0 - 1, hy0 + 3, hair_dk)

        # Headband
        if spec.get('headband'):
            draw_rect(d, hx0, hy0 + 1, hx0 + 10, hy0 + 3, spec['headband'])
            draw_rect(d, hx0 + 4, hy0 + 1, hx0 + 8, hy0 + 3, hx('#cbd5e1'))

    # Front arm + iconic arm traits (Danzo bandaged/Sharingan arm, Jugo curse arm)
    fax, fay = tx + arm_f[0], by + arm_f[1] + bob
    if spec.get('izanagi_arm'):
        # Pale Hashirama-cell arm studded with glowing red Sharingan eyes!
        draw_rect(d, fax - 2, fay, fax + 3 + arm_f_ext, fay + 7, WHITE)
        draw_rect(d, fax, fay + 1, fax + 1, fay + 2, SHARINGAN_RED)
        draw_rect(d, fax + 2, fay + 3, fax + 3, fay + 4, SHARINGAN_RED)
        if arm_f_ext > 0:
            draw_rect(d, fax + 4, fay + 2, fax + 5, fay + 3, SHARINGAN_RED)
    elif spec.get('bandaged_arm'):
        draw_rect(d, fax - 2, fay, fax + 2 + arm_f_ext, fay + 7, WHITE)
        draw_rect(d, fax - 1, fay + 2, fax + 2, fay + 3, hx('#cbd5e1'))
        draw_rect(d, fax - 1, fay + 5, fax + 2, fay + 5, hx('#cbd5e1'))
    elif spec.get('curse_arm'):
        draw_rect(d, fax - 2, fay - 1, fax + 4 + arm_f_ext, fay + 8, hx('#9a3412'))
        draw_rect(d, fax, fay + 1, fax + 3 + arm_f_ext, fay + 6, hx('#ea580c'))
    else:
        draw_rect(d, fax - 2, fay, fax + 2 + arm_f_ext, fay + 6, top_hi)
        draw_rect(d, fax + arm_f_ext, fay + 5, fax + 3 + arm_f_ext, fay + 8, skin)

    # Signature weapon / jutsu prop in strike/jutsu poses
    wp = spec.get('weapon')
    wx = fax + 3 + arm_f_ext
    wy = fay + 3
    if wp == 'wind_blade' and pose in (2, 3, 6):
        d.polygon([(wx, wy), (wx + 11, wy - 4), (wx + 12, wy + 2)], fill=hx('#7dd3fc', 230))
        d.line([(wx, wy), (wx + 10, wy - 2)], fill=WHITE, width=1)
    elif wp == 'izanagi_orb' and pose in (2, 3, 6):
        d.ellipse([wx - 2, wy - 5, wx + 8, wy + 5], fill=SHARINGAN_RED)
        d.ellipse([wx + 1, wy - 2, wx + 5, wy + 2], fill=OUTLINE)
    elif wp == 'hiramekarei':
        # Giant twinblade (glowing cyan in strike/jutsu!)
        if pose in (2, 3, 6):
            d.polygon([(wx - 1, wy - 6), (wx + 12, wy - 8), (wx + 13, wy + 5), (wx - 1, wy + 4)], fill=hx('#38bdf8', 235))
            draw_rect(d, wx + 1, wy - 3, wx + 9, wy + 2, WHITE)
        else:
            draw_rect(d, tx - 9, ty - 4, tx - 5, ty + 11, hx('#e2e8f0'))
            draw_rect(d, tx - 8, ty - 2, tx - 6, ty + 9, hx('#38bdf8'))
    elif wp == 'cleaver':
        if pose in (2, 3, 6):
            draw_rect(d, wx - 1, wy - 4, wx + 11, wy + 2, hx('#475569'))
            draw_rect(d, wx, wy - 4, wx + 11, wy - 3, hx('#e879f9'))
        else:
            draw_rect(d, tx - 8, ty - 5, tx - 5, ty + 9, hx('#475569'))
    elif wp == 'flute' and pose in (0, 2, 3, 6):
        draw_rect(d, wx - 2, wy - 1, wx + 8, wy + 1, hx('#3f3f46'))
        if pose == 6:
            d.ellipse([wx + 6, wy - 5, wx + 13, wy + 3], outline=hx('#c084fc'), width=1)
    elif wp == 'bubble_pipe' and pose in (0, 2, 3, 6):
        draw_rect(d, wx - 1, wy, wx + 7, wy + 1, hx('#a16207'))
        if pose == 6:
            d.ellipse([wx + 5, wy - 6, wx + 11, wy], outline=hx('#7dd3fc'), width=1)
            d.ellipse([wx + 8, wy - 2, wx + 13, wy + 3], outline=WHITE, width=1)
    elif wp == 'kusarigama' and pose in (2, 3, 6):
        draw_rect(d, wx, wy - 3, wx + 8, wy - 1, hx('#cbd5e1'))
        draw_rect(d, wx + 6, wy - 6, wx + 9, wy, hx('#a855f7'))
    elif wp == 'snake' and pose in (2, 3, 6):
        d.line([(wx, wy), (wx + 5, wy - 3), (wx + 10, wy + 1), (wx + 13, wy - 2)], fill=hx('#a855f7'), width=2)
    elif wp == 'seal_tag' and pose in (2, 3, 6):
        draw_rect(d, wx + 1, wy - 4, wx + 6, wy + 3, hx('#fef08a'))
        draw_rect(d, wx + 3, wy - 2, wx + 4, wy + 1, hx('#dc2626'))
    elif wp == 'heal_pulse' and pose == 6:
        d.ellipse([tx - 11, ty - 4, tx + 11, ty + 14], outline=hx('#4ade80'), width=1)
    elif wp == 'petals' and pose in (2, 3, 6):
        for px, py in ((wx + 3, wy - 4), (wx + 8, wy), (wx + 5, wy + 4)):
            draw_rect(d, px, py, px + 2, py + 1, hx('#fb7185'))
    elif wp == 'blue_fire' and pose in (2, 3, 6):
        d.ellipse([wx, wy - 4, wx + 8, wy + 4], fill=hx('#38bdf8'))
        d.ellipse([wx + 2, wy - 2, wx + 6, wy + 2], fill=WHITE)
    elif wp == 'scale_powder' and pose in (2, 3, 6):
        for px, py in ((wx + 2, wy - 3), (wx + 7, wy - 1), (wx + 4, wy + 3), (wx + 9, wy + 2)):
            draw_rect(d, px, py, px + 1, py + 1, hx('#bef264'))
    elif wp == 'spores' and pose in (2, 3, 6):
        for px, py in ((wx + 2, wy - 4), (wx + 7, wy - 2), (wx + 5, wy + 3)):
            d.ellipse([px, py, px + 3, py + 3], fill=hx('#f8fafc'))
    elif wp == 'iron_chains' and pose in (2, 3, 6):
        d.line([(wx, wy), (wx + 11, wy - 2)], fill=hx('#94a3b8'), width=2)
    elif wp == 'lime_wave' and pose in (2, 3, 6):
        d.ellipse([wx, wy - 3, wx + 9, wy + 4], fill=hx('#cbd5e1'))

    im = add_pixel_outline(im)
    return im.resize((96, 96), Image.NEAREST)


def draw_portrait(spec: dict) -> Image.Image:
    """Draws a crisp 32x32 arcade pixel portrait and 2x nearest-scales to 64x64."""
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Classic HD-2D arcade scanline blue-slate gradient backdrop + theme glow
    aura = spec['aura']
    for y in range(32):
        t = y / 31.0
        base_r = int(58 * (1 - t) + 28 * t)
        base_g = int(76 * (1 - t) + 38 * t)
        base_b = int(108 * (1 - t) + 62 * t)
        if y % 2 == 0:
            base_r = min(255, base_r + 12)
            base_g = min(255, base_g + 12)
            base_b = min(255, base_b + 14)
        # Subtle aura tint near bottom/corners
        r = int(base_r * 0.82 + aura[0] * 0.18)
        g = int(base_g * 0.82 + aura[1] * 0.18)
        b = int(base_b * 0.82 + aura[2] * 0.18)
        draw_rect(d, 0, y, 31, y, (r, g, b, 255))

    fg = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fg)

    skin = spec['skin']
    skin_dk = shade(skin, 0.80)
    hair = spec['hair']
    hair_hi = shade(hair, 1.28)
    hair_dk = shade(hair, 0.72)
    top = spec['top']
    trim = spec['trim']
    eye = spec['eye']

    if spec.get('is_toad'):
        # Gamabunta close-up portrait
        draw_rect(fd, 4, 22, 27, 31, top)
        draw_rect(fd, 12, 22, 19, 31, hx('#fde68a'))
        fd.ellipse([5, 6, 26, 24], fill=skin)
        fd.ellipse([7, 7, 24, 15], fill=shade(skin, 1.18))
        draw_rect(fd, 8, 10, 13, 14, hx('#facc15'))
        draw_rect(fd, 18, 10, 23, 14, hx('#facc15'))
        draw_rect(fd, 10, 11, 12, 13, OUTLINE)
        draw_rect(fd, 20, 11, 22, 13, OUTLINE)
        draw_rect(fd, 9, 18, 22, 19, shade(skin, 0.65))
        # Pipe
        draw_rect(fd, 21, 17, 29, 18, hx('#d97706'))
        draw_rect(fd, 28, 15, 30, 18, hx('#f59e0b'))
    else:
        # Shoulders / Collar
        draw_rect(fd, 5, 23, 26, 31, top)
        draw_rect(fd, 5, 23, 8, 31, shade(top, 0.72))
        if spec['id'] in ('danzo', 'danzo_izanagi'):
            fd.polygon([(9, 23), (22, 23), (15, 31), (9, 31)], fill=trim)
            if spec.get('izanagi_arm'):
                # Sharingan eyes glowing on right shoulder!
                draw_rect(fd, 22, 24, 26, 30, WHITE)
                draw_rect(fd, 23, 25, 25, 27, SHARINGAN_RED)
                draw_rect(fd, 23, 28, 25, 30, SHARINGAN_RED)
        elif spec.get('akatsuki_cloak'):
            draw_rect(fd, 7, 20, 24, 24, top)
            draw_rect(fd, 13, 25, 18, 28, trim)
        else:
            draw_rect(fd, 12, 23, 19, 31, trim)

        # Neck
        draw_rect(fd, 13, 20, 18, 24, skin_dk)

        # Head (centered 9..22, y 7..21)
        if spec.get('split_face'):
            # Zetsu flytrap + split face
            fd.polygon([(3, 12), (9, 4), (10, 23), (4, 23)], fill=hair)
            fd.polygon([(28, 12), (22, 4), (21, 23), (27, 23)], fill=hair)
            draw_rect(fd, 9, 8, 15, 21, SKIN_WHITE)
            draw_rect(fd, 16, 8, 22, 21, SKIN_BLACK)
            draw_rect(fd, 11, 13, 13, 15, eye)
            draw_rect(fd, 18, 13, 20, 15, eye)
        else:
            draw_rect(fd, 9, 8, 22, 21, skin)
            draw_rect(fd, 9, 8, 11, 21, skin_dk)
            # Eyes
            if spec.get('bandaged_eye'):
                # Bandaged right eye (viewer's left for Danzo)
                draw_rect(fd, 9, 9, 17, 15, WHITE)
                draw_rect(fd, 10, 11, 16, 12, hx('#cbd5e1'))
                draw_rect(fd, 18, 13, 20, 15, WHITE)
                draw_rect(fd, 19, 13, 20, 15, eye)
            else:
                draw_rect(fd, 11, 13, 14, 15, WHITE)
                draw_rect(fd, 12, 13, 13, 15, eye)
                draw_rect(fd, 17, 13, 20, 15, WHITE)
                draw_rect(fd, 18, 13, 19, 15, eye)
            # Eyebrows
            draw_rect(fd, 11, 11, 14, 11, hair_dk)
            draw_rect(fd, 17, 11, 20, 11, hair_dk)
            # Features
            if spec.get('glasses'):
                gc = spec['glasses']
                draw_rect(fd, 10, 12, 14, 12, gc); draw_rect(fd, 10, 16, 14, 16, gc)
                draw_rect(fd, 17, 12, 21, 12, gc); draw_rect(fd, 17, 16, 21, 16, gc)
                draw_rect(fd, 15, 13, 16, 13, gc)
            if spec.get('nose_scar'):
                draw_rect(fd, 11, 16, 20, 16, hx('#b45309'))
            if spec.get('chin_scar'):
                draw_rect(fd, 15, 19, 17, 20, hx('#9a3412'))
            if spec.get('face_scars'):
                draw_rect(fd, 11, 16, 13, 19, hx('#7c2d12'))
                draw_rect(fd, 18, 16, 20, 19, hx('#7c2d12'))
            if spec.get('gas_mask'):
                draw_rect(fd, 10, 15, 21, 21, hx('#334155'))
                draw_rect(fd, 13, 16, 18, 20, hx('#64748b'))
            if spec.get('red_lipstick'):
                draw_rect(fd, 14, 19, 17, 19, hx('#dc2626'))
            else:
                draw_rect(fd, 14, 18, 17, 18, skin_dk)

            # Hair
            hs = spec['hair_style']
            draw_rect(fd, 8, 4, 23, 10, hair)
            draw_rect(fd, 10, 5, 21, 7, hair_hi)
            if hs in ('wild_long', 'long_straight', 'karin', 'bang_cover'):
                draw_rect(fd, 6, 8, 9, 25, hair_dk)
                draw_rect(fd, 22, 8, 25, 25, hair_dk)
            elif hs in ('spiky_tall', 'spiky_wild', 'spiky_short'):
                draw_rect(fd, 9, 2, 13, 5, hair)
                draw_rect(fd, 14, 1, 18, 5, hair_hi)
                draw_rect(fd, 19, 2, 22, 5, hair)
            elif hs in ('ponytail_spiky', 'high_ponytail', 'spiky_bun'):
                draw_rect(fd, 4, 3, 8, 12, hair_dk)
                draw_rect(fd, 23, 7, 25, 14, hair_dk)
            elif hs == 'bob':
                draw_rect(fd, 7, 8, 9, 20, hair_dk)
                draw_rect(fd, 22, 8, 24, 20, hair_dk)
            elif hs == 'hood':
                draw_rect(fd, 6, 3, 25, 11, top)
                draw_rect(fd, 6, 8, 9, 24, shade(top, 0.72))
                draw_rect(fd, 22, 8, 25, 24, shade(top, 0.72))
            if spec.get('hat'):
                draw_rect(fd, 7, 3, 24, 7, spec['hat'])
            if spec.get('headband'):
                draw_rect(fd, 9, 8, 22, 10, spec['headband'])
                draw_rect(fd, 13, 8, 18, 10, hx('#cbd5e1'))

    fg = add_pixel_outline(fg)
    im.alpha_composite(fg)
    # Crisp 1px inner border
    d.rectangle([0, 0, 31, 31], outline=OUTLINE)
    return im.resize((64, 64), Image.NEAREST)


def build_rig_entry(fid: str, is_toad: bool = False) -> dict:
    cells = []
    for i in range(8):
        x0 = i * 96
        if is_toad:
            cells.append({
                'full': [x0, 0, 96, 96, -48.0, -92.0],
                'parts': {'torso': [x0, 0, 96, 96, -48.0, -92.0]},
                'j': {
                    '_top': -84.0, 'hips': [0.0, -34.0], 'chest': [0.0, -52.0],
                    'head': [0.0, -70.0], 'hand_L': [-24.0, -44.0], 'hand_R': [26.0, -44.0],
                    'weapon_tip': [38.0, -52.0], 'feet': [0.0, -2.0],
                },
            })
        else:
            cells.append({
                'full': [x0, 0, 96, 96, -48.0, -92.0],
                'parts': {'torso': [x0, 0, 96, 96, -48.0, -92.0]},
                'j': {
                    '_top': -88.0, 'hips': [0.0, -38.0], 'chest': [0.0, -56.0],
                    'head': [0.0, -74.0], 'hand_L': [-16.0, -50.0], 'hand_R': [18.0, -50.0],
                    'weapon_tip': [30.0, -52.0], 'feet': [0.0, -2.0],
                },
            })
    return {
        'id': fid,
        'src': 'hd',
        'aw': 768,
        'ah': 96,
        'ds': 1.24 if not is_toad else 1.38,
        'cells': cells,
    }


def main():
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    PORTRAITS_DIR.mkdir(parents=True, exist_ok=True)

    rig_forms = {}
    sheet_rows = []

    for spec in SPECS:
        fid = spec['id']
        # 8-cell 768x96 sprite sheet
        sheet = Image.new('RGBA', (768, 96), (0, 0, 0, 0))
        cells = []
        for pose in range(8):
            c = draw_character_cell(spec, pose)
            sheet.paste(c, (pose * 96, 0))
            cells.append(c)
        sheet.save(SPRITES_DIR / f'{fid}.webp', 'WEBP', lossless=True, method=6)

        # 64x64 portrait
        port = draw_portrait(spec)
        port.save(PORTRAITS_DIR / f'{fid}.webp', 'WEBP', lossless=True, method=6)

        rig_forms[fid] = build_rig_entry(fid, is_toad=bool(spec.get('is_toad')))
        sheet_rows.append((spec['label'], port, cells[0], cells[2], cells[6]))

    (ASSETS_DIR / 'rig_v124.json').write_text(
        json.dumps(rig_forms, separators=(',', ':'), ensure_ascii=False),
        encoding='utf-8',
    )

    # Build contact sheet for visual verification (3 columns x 6 rows = 18 characters)
    cols = 3
    rows = math.ceil(len(sheet_rows) / cols)
    tile_w, tile_h = 370, 120
    contact = Image.new('RGBA', (cols * tile_w, rows * tile_h), (15, 23, 42, 255))
    cd = ImageDraw.Draw(contact)
    for idx, (label, port, c_idle, c_atk, c_jutsu) in enumerate(sheet_rows):
        r, col = divmod(idx, cols)
        x0, y0 = col * tile_w, r * tile_h
        cd.rectangle([x0 + 4, y0 + 4, x0 + tile_w - 4, y0 + tile_h - 4], fill=(30, 41, 59, 255), outline=(71, 85, 105, 255))
        cd.text((x0 + 10, y0 + 8), f'#{idx+1} {label}', fill=(250, 204, 21, 255))
        contact.alpha_composite(port, (x0 + 10, y0 + 30))
        contact.alpha_composite(c_idle, (x0 + 80, y0 + 18))
        contact.alpha_composite(c_atk, (x0 + 174, y0 + 18))
        contact.alpha_composite(c_jutsu, (x0 + 268, y0 + 18))
    contact.save(ASSETS_DIR / 'contact_sheet.png', 'PNG')
    print(f'Generated {len(SPECS)} sprites (768x96 lossless WebP), {len(SPECS)} portraits (64x64 lossless WebP), rig_v124.json, and contact_sheet.png')


if __name__ == '__main__':
    main()
