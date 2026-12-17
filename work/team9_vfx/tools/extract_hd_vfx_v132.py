#!/usr/bin/env python3
"""Extract per-character native HD VFX parts for all 94 48-frame characters (v13.2).

Zero cross-character borrowing: every character's VFX parts are extracted strictly from
that character's own 48-frame sheet (`work/team8_anim/atlas48/<id>.webp`), preserving
the 55 existing v13.1 HD parts intact.

Outputs:
- `work/team9_vfx/hd_parts/*.webp` (tightly cropped, max 160px, WebP q=82)
- `work/team9_vfx/hd_parts/manifest_hd.json`
- `work/_v132_audit/char_vfx_hd_map.json`
- `/tmp/vfx_hd_v132_contact_1.png`, `_2.png`, ... (dark-background QA contact sheets)
"""

from collections import deque
import json
import pathlib
import re
import time

from PIL import Image, ImageDraw

REPO = pathlib.Path(__file__).resolve().parents[3]
ATLAS_DIR = REPO / "work" / "team8_anim" / "atlas48"
HD_DIR = REPO / "work" / "team9_vfx" / "hd_parts"
MANIFEST_PATH = HD_DIR / "manifest_hd.json"
ALL94_PATH = pathlib.Path(__file__).resolve().parents[2] / '_v132_audit/all94.json'
MAP_OUT_PATH = pathlib.Path(__file__).resolve().parents[2] / '_v132_audit/char_vfx_hd_map.json'
V12_DATA_PATH = REPO / "work" / "team6_audit" / "v12_data.js"
VFX_JS_PATH = REPO / "work" / "team9_vfx" / "vfx_anim_v12.js"

CELL_W, CELL_H = 160, 144
WEBP_QUALITY = 82
MAX_DIM = 160

# Mapping from atlas48 awakened sheet IDs to V12_MOVES '*' awakened IDs
AWAKEN_STAR_ALIAS = {
    "karma_boruto": "boruto*",
    "guy_gate8": "guy*",
    "sage_hashirama": "hashirama*",
    "baryon": "hokage_naruto*",
    "edo_itachi": "itachi*",
    "dms_kakashi": "kakashi*",
    "valley_madara": "madara*",
    "edo_minato": "minato*",
    "kcm_naruto": "naruto*",
    "kurama_naruto": "naruto_kid*",
    "war_obito": "obito*",
    "edo_nagato": "pain*",
    "gate6_lee": "rocklee*",
    "sixtails_naruto": "sage_naruto*",
    "taka_sasuke": "sasuke*",
    "cm2_sasuke": "sasuke_kid*",
}

# Preserved v13.1 55 HD part keys (never deleted or broken)
EXISTING_55_KEYS = {
    "amaterasu_hd", "beam_cyan_hd", "beam_fire_hd", "beam_gold_hd", "beam_lightning_hd",
    "bijuudama_hd", "buddha_hd", "burst_chakra_hd", "burst_crimson_hd", "burst_gold_hd",
    "burst_green_hd", "clay_birds_hd", "crater_rocks_hd", "crows_hd", "dragon_crimson_hd",
    "dragon_fire_hd", "dragon_water_hd", "dust_puff_hd", "explosion_hd", "fireball_hd",
    "hit_spark_hd", "ice_crystal_hd", "ice_shatter_hd", "kamui_hd", "katsuyu_hd",
    "kirin_hd", "lava_hd", "lightning_hd", "log_hd", "magatama_hd",
    "meteor_hd", "mushroom_blast_hd", "paper_storm_hd", "rasengan_hd", "rasenshuriken_hd",
    "sand_wave_hd", "shark_hd", "shuriken_storm_hd", "slash_blue_hd", "slash_crimson_hd",
    "slash_cyan_hd", "slash_fire_hd", "slash_gold_hd", "slash_violet_hd", "slash_wind_hd",
    "smoke_hd", "snake_hd", "toad_hd", "tso_orb_hd", "water_beam_hd",
    "water_hd", "water_splash_hd", "wind_hd", "wolf_lightning_hd", "wood_spike_hd",
}

# Generic non-character-specific impact/utility kinds allowed in SIGNATURE_HD
GENERIC_SIGNATURE_HD = {
    "hit_light": "hit_spark_hd",
    "hit_heavy": "hit_spark_hd",
    "hit_counter": "burst_chakra_hd",
    "hit_lightning": "lightning_hd",
    "guard_shatter": "ice_shatter_hd",
    "orb_ink": "tso_orb_hd",
    "smoke_puff_anime": "smoke_hd",
    "sub_log_hd": "log_hd",
}

# Explicit visually-audited extraction rules per part_id.
# Rule dict keys:
#   - cell: optional int override (always from the SAME character's own sheet!)
#   - mode: "full" | "x0" | "box" | "paper_only" | "katsuyu" | "red_only" | "skip"
#   - x0: int (keep x >= x0)
#   - box: (x0, y0, x1, y1)
#   - holes: bool (run clean_enclosed_white_holes for branches/nets/chains)
#   - min_frag: int (discard disconnected edge fragments smaller than this)
PART_RULES = {
    # --- Visually audited right_half & vfx_only exact cuts ---
    "adult_sasuke_sword_wave": {"mode": "x0", "x0": 88},
    "adult_sasuke_chidori_burst": {"mode": "x0", "x0": 90},
    "adult_sasuke_kagutsuchi_flame": {"mode": "x0", "x0": 88},
    "adult_sasuke_indra_arrow": {"mode": "x0", "x0": 84},
    "ashura_amenomihashira": {"mode": "full"},
    "ashura_wind_vortex": {"mode": "full"},
    "ashura_wood_roots": {"mode": "full", "holes": True},
    "ashura_avatar_beam": {"mode": "x0", "x0": 82},
    "asuma_hien_crescent": {"mode": "x0", "x0": 112},
    "asuma_hien_cross": {"mode": "cyan_only"},
    "asuma_ash_explosion": {"mode": "x0", "x0": 84},
    "asuma_senju_fists": {"mode": "x0", "x0": 74},
    "baryon_jab_ring": {"cell": 38, "mode": "x0", "x0": 98},
    "baryon_tail_whip": {"mode": "x0", "x0": 86},
    "baryon_rasen_swirl": {"mode": "x0", "x0": 98},
    "baryon_solar_flare": {"mode": "x0", "x0": 56},
    "boruto_lightning_burst": {"mode": "x0", "x0": 90},
    "choji_giant_slam": {"cell": 46, "mode": "full"},
    "choji_butterfly_fist": {"mode": "x0", "x0": 94},
    "dms_kakashi_kamui_raikiri": {"mode": "x0", "x0": 86},
    "dms_kakashi_susanoo_slash": {"mode": "x0", "x0": 90},
    "edo_itachi_yasaka_blast": {"mode": "x0", "x0": 88},
    "edo_itachi_totsuka_arc": {"mode": "x0", "x0": 86},
    "edo_itachi_tsukuyomi_flash": {"cell": 45, "mode": "full"},
    "edo_minato_ftg_flash": {"cell": 35, "mode": "x0", "x0": 92},
    "edo_minato_guiding_kunai": {"mode": "x0", "x0": 92},
    "edo_minato_bijuudama": {"mode": "x0", "x0": 88},
    "edo_nagato_missiles": {"mode": "x0", "x0": 84},
    "edo_nagato_laser": {"mode": "x0", "x0": 84},
    "edo_nagato_shinra": {"mode": "x0", "x0": 106},
    "edo_nagato_soul_dragon": {"mode": "x0", "x0": 82},
    "gaara_kid_shukaku_spear": {"mode": "x0", "x0": 74},
    "gate6_lee_lotus_slam": {"cell": 43, "mode": "x0", "x0": 86},
    "gate6_lee_hidden_rush": {"mode": "x0", "x0": 86},
    "gate6_lee_peacock_fan": {"mode": "x0", "x0": 86},
    "guy_morning_peacock": {"mode": "x0", "x0": 92},
    "guy_gate8_sekizo_rings": {"mode": "x0", "x0": 88},
    "haku_senbon_volley": {"mode": "x0", "x0": 90},
    "hashirama_forest_roots": {"mode": "full", "holes": True},
    "hashirama_forest_bloom": {"mode": "full", "holes": True},
    "hashirama_wood_dragon": {"mode": "x0", "x0": 92, "holes": True},
    "hidan_scythe_wave": {"mode": "x0", "x0": 92},
    "hidan_scythe_spin": {"mode": "x0", "x0": 94},
    "hidan_blood_circle": {"mode": "box", "box": (84, 80, 160, 144)},
    "hidan_curse_burst": {"mode": "red_only"},
    "hinata_air_palm": {"mode": "x0", "x0": 88},
    "hinata_chakra_burst": {"cell": 29, "mode": "x0", "x0": 92},
    "hinata_giant_lion": {"mode": "full"},
    "hinata_kid_air_palm": {"mode": "x0", "x0": 86},
    "hinata_kid_protective_dome": {"cell": 41, "mode": "box", "box": (100, 0, 160, 102)},
    "hinata_kid_palm_flurry": {"mode": "box", "box": (102, 0, 160, 106)},
    "hokage_naruto_kurama_slam": {"cell": 35, "mode": "x0", "x0": 88},
    "hokage_naruto_shuriken": {"cell": 41, "mode": "box", "box": (0, 0, 160, 54)},
    "indra_purple_lightning": {"mode": "x0", "x0": 88},
    "indra_fire_orb": {"mode": "x0", "x0": 90},
    "indra_amaterasu_ground": {"mode": "x0", "x0": 96},
    "indra_susanoo_slash": {"mode": "x0", "x0": 92},
    "ino_flower_shuriken": {"mode": "x0", "x0": 96},
    "ino_mind_beam": {"mode": "x0", "x0": 86},
    "ino_petal_tornado": {"mode": "pink_petal_only"},
    "ino_kid_flower_arc": {"mode": "x0", "x0": 94},
    "ino_kid_poison_mist": {"mode": "x0", "x0": 102},
    "ino_kid_mind_orb": {"mode": "x0", "x0": 88},
    "ino_kid_pulse_rings": {"mode": "x0", "x0": 82},
    "isshiki_black_rods": {"mode": "x0", "x0": 84},
    "itachi_totsuka_slash": {"mode": "x0", "x0": 90},
    "jiraiya_oil_flame": {"mode": "x0", "x0": 88},
    "juubidara_storm_fang": {"mode": "x0", "x0": 82},
    "juubidara_limbo_clone": {"mode": "x0", "x0": 96},
    "juubidara_tso_orb": {"mode": "x0", "x0": 94},
    "juubidara_tsukuyomi_rays": {"mode": "box", "box": (0, 0, 160, 48)},
    "juubito_tso_blast": {"mode": "x0", "x0": 86},
    "juubito_crimson_barrier": {"cell": 41, "mode": "x0", "x0": 78},
    "juubito_god_tree": {"mode": "full", "holes": True},
    "juubito_nunoboko_slash": {"mode": "x0", "x0": 82},
    "kabuto_inorganic_spikes": {"mode": "x0", "x0": 92},
    "kabuto_flute_waves": {"mode": "x0", "x0": 86},
    "kaguya_vacuum_fist": {"mode": "x0", "x0": 88},
    "kaguya_ash_bones": {"mode": "x0", "x0": 92},
    "kakashi_raikiri_cone": {"mode": "x0", "x0": 98},
    "kakashi_kid_white_arc": {"mode": "x0", "x0": 94},
    "kakashi_kid_raikiri_surge": {"mode": "x0", "x0": 98},
    "kakuzu_mask_beam": {"mode": "x0", "x0": 66},
    "kankuro_poison_cloud": {"mode": "x0", "x0": 80},
    "kankuro_black_secret": {"cell": 43, "mode": "x0", "x0": 86},
    "kankuro_sasori_flame": {"mode": "x0", "x0": 90},
    "karma_boruto_stream": {"cell": 30, "mode": "x0", "x0": 92},
    "karma_boruto_burst": {"mode": "x0", "x0": 94},
    "karma_boruto_giant_rasen": {"mode": "box", "box": (0, 0, 160, 74)},
    "kawaki_arm_blade": {"mode": "x0", "x0": 90},
    "kawaki_karma_beam": {"mode": "x0", "x0": 84},
    "kcm_naruto_flash": {"cell": 31, "mode": "x0", "x0": 94},
    "kcm_naruto_planetary": {"mode": "x0", "x0": 94},
    "kcm_naruto_mini_shuriken": {"mode": "x0", "x0": 88},
    "kiba_fang_drill": {"mode": "x0", "x0": 84},
    "killerbee_lariat_cloak": {"cell": 37, "mode": "x0", "x0": 94},
    "killerbee_ink_blast": {"mode": "x0", "x0": 88},
    "killerbee_gyuki_bijuudama": {"mode": "x0", "x0": 84},
    "kimimaro_finger_bullets": {"mode": "x0", "x0": 96},
    "kimimaro_clematis_drill": {"mode": "x0", "x0": 82},
    "konan_paper_lance": {"mode": "x0", "x0": 90},
    "konan_paper_chakram": {"mode": "x0", "x0": 90},
    "konan_paper_ocean": {"mode": "box", "box": (0, 96, 160, 144)},
    "konan_paper_scatter": {"mode": "paper_only"},
    "kurama_naruto_fox_dash": {"mode": "skip"},  # kurama_naruto already has pure fox_roar(27), bijuudama(39), beam(45)
    "madara_magatama": {"mode": "x0", "x0": 90},
    "madara_susanoo_sword": {"mode": "x0", "x0": 92},
    "mei_lava_wave": {"mode": "x0", "x0": 86},
    "mei_boil_mist": {"mode": "x0", "x0": 88},
    "minato_kunai_flash": {"mode": "x0", "x0": 94},
    "mitsuki_wind_gust": {"mode": "x0", "x0": 94},
    "mitsuki_shadow_snakes": {"mode": "x0", "x0": 90},
    "mitsuki_snake_lightning": {"mode": "x0", "x0": 86},
    "naruto_rasengan_thrust": {"mode": "x0", "x0": 102},
    "naruto_kid_rasengan_hit": {"mode": "x0", "x0": 108},
    "naruto_kid_vermilion_rasengan": {"mode": "x0", "x0": 100},
    "neji_kaiten_dome": {"cell": 29, "mode": "x0", "x0": 98},
    "neji_trigram_burst": {"mode": "x0", "x0": 92},
    "neji_kid_air_palm": {"mode": "x0", "x0": 98},
    "neji_kid_kaiten": {"cell": 28, "mode": "x0", "x0": 94},
    "neji_kid_64palms_burst": {"mode": "x0", "x0": 92},
    "obito_bomb_blast": {"mode": "x0", "x0": 84},
    "obito_wood_sprigs": {"mode": "x0", "x0": 88, "holes": True},
    "obito_kid_fireball": {"mode": "x0", "x0": 84},
    "obito_kid_phoenix_shuriken": {"mode": "x0", "x0": 90},
    "obito_kid_dragon_flame": {"mode": "x0", "x0": 82},
    "onoki_dust_cube": {"mode": "x0", "x0": 80},
    "onoki_dust_beam": {"mode": "x0", "x0": 80},
    "orochimaru_shadow_snakes": {"mode": "x0", "x0": 84},
    "orochimaru_kusanagi_wave": {"mode": "x0", "x0": 84},
    "pain_universal_pull": {"mode": "x0", "x0": 84},
    "pain_almighty_push": {"mode": "x0", "x0": 108},
    "pain_asura_missiles": {"cell": 39, "mode": "x0", "x0": 80},
    "raikage_lariat_bolt": {"mode": "x0", "x0": 118},
    "raikage_guillotine_pillars": {"mode": "box", "box": (0, 0, 160, 68)},
    "raikage_liger_bomb": {"mode": "box", "box": (0, 0, 160, 72)},
    "rinne_sasuke_kagutsuchi": {"mode": "x0", "x0": 90},
    "rinne_sasuke_amaterasu": {"mode": "x0", "x0": 92},
    "rinne_sasuke_indras_arrow": {"mode": "x0", "x0": 84},
    "rocklee_hurricane_arc": {"mode": "x0", "x0": 114},
    "rocklee_gate_aura": {"cell": 37, "mode": "x0", "x0": 84},
    "rocklee_peacock_flurry": {"cell": 44, "mode": "x0", "x0": 86},
    "rocklee_peacock_burst": {"mode": "x0", "x0": 90},
    "rocklee_kid_hurricane": {"mode": "x0", "x0": 112},
    "rocklee_kid_primary_lotus": {"cell": 43, "mode": "x0", "x0": 96},
    "rocklee_kid_hidden_lotus": {"mode": "x0", "x0": 74},
    "sage_hashirama_deep_forest": {"mode": "full", "holes": True},
    "sage_naruto_rasengan": {"mode": "x0", "x0": 86},
    "sage_naruto_frog_kata": {"mode": "x0", "x0": 94},
    "sai_ink_snakes": {"mode": "x0", "x0": 58},
    "sakura_hundred_healings": {"cell": 32, "mode": "box", "box": (94, 40, 140, 96)},
    "sakura_kid_inner_aura": {"mode": "skip"},  # sakura_kid already has pure bomb_exp(31) & blossom_crest(45)
    "sarada_fireball": {"mode": "x0", "x0": 84},
    "sarada_shannaro_slam": {"cell": 44, "mode": "x0", "x0": 90},
    "sarada_lightning_ball": {"mode": "x0", "x0": 88},
    "sasori_flamethrower": {"mode": "x0", "x0": 84},
    "sasori_water_jet": {"mode": "x0", "x0": 84},
    "sasori_iron_drizzle": {"mode": "x0", "x0": 86},
    "sasuke_chidori_thrust": {"mode": "x0", "x0": 106},
    "sasuke_fireball": {"mode": "x0", "x0": 90},
    "sasuke_chidori_stream": {"cell": 30, "mode": "x0", "x0": 88},
    "sasuke_chidori_spear": {"mode": "x0", "x0": 82},
    "sasuke_kirin": {"mode": "cyan_box", "box": (0, 0, 160, 44)},
    "sasuke_kid_fireball": {"mode": "x0", "x0": 82},
    "sasuke_kid_phoenix_fire": {"mode": "x0", "x0": 90},
    "sasuke_kid_fuma_shuriken": {"mode": "x0", "x0": 84},
    "sasuke_kid_chidori_thrust": {"mode": "x0", "x0": 104},
    "shikamaru_shadow_needles": {"mode": "x0", "x0": 88},
    "shikamaru_shadow_hand": {"mode": "x0", "x0": 98},
    "shikamaru_kid_shadow_crawl": {"mode": "box", "box": (0, 102, 160, 144)},
    "shikamaru_kid_shadow_strangle": {"mode": "x0", "x0": 88},
    "shikamaru_kid_kunai_exp": {"mode": "x0", "x0": 90},
    "shino_kid_swarm": {"mode": "x0", "x0": 86},
    "shisui_kotoamatsukami": {"cell": 33, "mode": "full"},
    "shisui_susanoo_needles": {"mode": "x0", "x0": 72},
    "shisui_susanoo_burst": {"mode": "x0", "x0": 72},
    "sixpaths_truth_orbs": {"mode": "x0", "x0": 92},
    "sixtails_claw_slash": {"mode": "x0", "x0": 112},
    "sixtails_bone_slam": {"cell": 26, "mode": "x0", "x0": 108},
    "sixtails_orb_shot": {"mode": "x0", "x0": 96},
    "sixtails_bijuudama_beam": {"mode": "x0", "x0": 92},
    "suigetsu_water_gun": {"mode": "x0", "x0": 92},
    "suigetsu_sword_wave": {"mode": "x0", "x0": 102},
    "taka_sasuke_chidori_blade": {"mode": "x0", "x0": 106},
    "taka_sasuke_amaterasu": {"mode": "x0", "x0": 88},
    "taka_sasuke_kagutsuchi": {"mode": "x0", "x0": 88},
    "taka_sasuke_susanoo_bow": {"mode": "x0", "x0": 86},
    "taka_sasuke_flame_arrow": {"mode": "x0", "x0": 82},
    "temari_crescent_wind": {"mode": "x0", "x0": 102},
    "temari_wind_net": {"mode": "x0", "x0": 84, "holes": True},
    "temari_triple_wind": {"mode": "x0", "x0": 98},
    "tenten_shuriken_fan": {"mode": "x0", "x0": 90},
    "tenten_weapon_barrage": {"mode": "x0", "x0": 90},
    "tenten_bashosen_fire": {"mode": "x0", "x0": 86},
    "tenten_bashosen_beam": {"mode": "x0", "x0": 86},
    "tenten_kid_chain_spin": {"cell": 34, "mode": "x0", "x0": 88},
    "tenten_kid_paper_bombs": {"mode": "x0", "x0": 94},
    "tenten_kid_twin_scrolls": {"mode": "x0", "x0": 96},
    "tenten_kid_weapon_storm": {"mode": "x0", "x0": 96},
    "tobirama_water_severing": {"mode": "x0", "x0": 84},
    "toneri_orb_burst": {"mode": "x0", "x0": 84},
    "toneri_tenseigan_shield": {"cell": 46, "mode": "full"},
    "toneri_golden_wheel": {"mode": "x0", "x0": 84},
    "tsunade_heavenly_kick": {"cell": 28, "mode": "box", "box": (0, 94, 160, 144)},
    "tsunade_mitotic_regen": {"cell": 43, "mode": "x0", "x0": 110},
    "tsunade_nerve_scramble": {"mode": "x0", "x0": 96},
    "tsunade_katsuyu": {"mode": "katsuyu"},
    "tsunade_ground_burst": {"cell": 37, "mode": "x0", "x0": 96},
    "valley_madara_twin_meteors": {"mode": "box", "box": (100, 0, 160, 68)},
    "war_obito_gedo_chains": {"mode": "x0", "x0": 84, "holes": True},
    "war_obito_gunbai_reflect": {"mode": "x0", "x0": 88},
}

# Bonus high-value native parts discovered during atlas visual inspection
EXTRA_PARTS = [
    {
        "cid": "ashura",
        "part_id": "ashura_avatar_arms",
        "cell": 43,
        "rule": {"mode": "full"},
        "for_kinds": ["ashuraAvatarArms"],
        "desc": "阿修羅三面六臂金色戰神本體（純獨立格，非柱間千手觀音）",
    },
    {
        "cid": "hokage_naruto",
        "part_id": "hokage_naruto_rasen_beam",
        "cell": 43,
        "rule": {"mode": "x0", "x0": 88},
        "for_kinds": ["hokageRasenFlash"],
        "desc": "火影鳴人金身擲出青金螺旋光束",
    },
    {
        "cid": "hokage_naruto",
        "part_id": "hokage_naruto_kurama_barrier",
        "cell": 34,
        "rule": {"mode": "x0", "x0": 100},
        "for_kinds": ["kcmChakraArms"],
        "desc": "火影鳴人九喇嘛金色查克拉巨掌護盾",
    },
    {
        "cid": "pain",
        "part_id": "pain_almighty_ring",
        "cell": 29,
        "rule": {"mode": "x0", "x0": 106},
        "for_kinds": ["airAlmightyPush"],
        "desc": "佩恩神羅天征空中斥力光環",
    },
    {
        "cid": "deidara",
        "part_id": "deidara_c2_dragon",
        "cell": 39,
        "rule": {"mode": "full"},
        "for_kinds": ["c2ClayDragon"],
        "desc": "迪達拉展翼C2白色黏土巨龍純獨立格",
    },
    {
        "cid": "deidara",
        "part_id": "deidara_clay_spiders",
        "cell": 25,
        "rule": {"mode": "x0", "x0": 96},
        "for_kinds": ["claySpider"],
        "desc": "迪達拉起爆黏土小蜘蛛群",
    },
    {
        "cid": "sixpaths_naruto",
        "part_id": "sixpaths_magnet_rasen",
        "cell": 43,
        "rule": {"mode": "x0", "x0": 90},
        "for_kinds": ["magnetRasen"],
        "desc": "六道鳴人磁遁彩紋螺旋丸",
    },
    {
        "cid": "guy",
        "part_id": "guy_leaf_hurricane",
        "cell": 30,
        "rule": {"mode": "x0", "x0": 94},
        "for_kinds": ["leafHurricane", "dynamicEntry"],
        "desc": "凱木葉大旋風衝擊波",
    },
    {
        "cid": "edo_minato",
        "part_id": "edo_minato_ftg_portal",
        "cell": 37,
        "rule": {"mode": "x0", "x0": 92},
        "for_kinds": ["guidingThunder"],
        "desc": "穢土水門導雷金色時空間屏障",
    },
    {
        "cid": "kakashi",
        "part_id": "kakashi_water_arc",
        "cell": 38,
        "rule": {"mode": "x0", "x0": 100},
        "for_kinds": ["mudWallGuard"],
        "desc": "卡卡西查克拉防禦弧波",
    },
]

# Explicit preferred charId:kind -> part_id overrides to ensure every move on multi-move
# characters (especially Deidara, Pain, Hokage Naruto, Ashura, Sai, etc.) gets its OWN
# distinct native sprite instead of multiple moves sharing one sprite.
PREFERRED_CHAR_KIND = {
    # hokage_naruto (each move has its own hokage_naruto.webp sprite!)
    "hokage_naruto:odamaRasengan": "hokage_naruto_rasen_burst",
    "hokage_naruto:hokageRasenFlash": "hokage_naruto_rasen_beam",
    "hokage_naruto:kcmChakraArms": "hokage_naruto_kurama_barrier",
    "hokage_naruto:kuramaTailSweep": "hokage_naruto_kurama_slam",
    "hokage_naruto:hokageKuramaAvatar": "hokage_naruto_kurama_slam",
    "hokage_naruto:rasenshuriken": "hokage_naruto_shuriken",
    "hokage_naruto:hokageAirRasenshuriken": "hokage_naruto_shuriken",
    # pain (each move has its own pain.webp sprite!)
    "pain:universalPull": "pain_universal_pull",
    "pain:almightyPush": "pain_almighty_push",
    "pain:airAlmightyPush": "pain_almighty_ring",
    "pain:asuraMissileSalvo": "pain_asura_missiles",
    "pain:chibakuCore": "pain_chibaku_meteor",
    "pain:blackReceiverRod": "pain_chibaku_core",
    # ashura (each move has its own ashura.webp sprite!)
    "ashura:ashuraWindOrbs": "ashura_amenomihashira",
    "ashura:ashuraAirWindOrbs": "ashura_wind_vortex",
    "ashura:woodDomedWall": "ashura_wood_roots",
    "ashura:woodDragon": "ashura_wood_roots",
    "ashura:ashuraAvatarArms": "ashura_avatar_arms",
    # sai (each move has its own sai.webp sprite!)
    "sai:inkLionRush": "sai_ink_lions",
    "sai:inkBirdStrike": "sai_ink_bird",
    "sai:inkSnakeBind": "sai_ink_snakes",
    "sai:airInkBombBirds": "sai_ink_bomb_birds",
    "sai:inkTigerSeal": "sai_ink_tiger",
    "sai:inkGodsScroll": "sai_seal_scroll",
    # deidara (each move has its own distinct deidara.webp sprite!)
    "deidara:clayBird": "deidara_clay_birds",
    "deidara:deidaraAirClayBombing": "deidara_c2_missile",
    "deidara:claySpider": "deidara_clay_spiders",
    "deidara:c2ClayDragon": "deidara_c2_dragon_fire",
    "deidara:c3Dragon": "deidara_c3_golem",
    "deidara:c4Karura": "deidara_mushroom_cloud",
    # Additional clean per-move disambiguation for remaining uncovered or dual-part chars
    "rinne_sasuke:chidoriSpear": "rinne_sasuke_kagutsuchi",
    "rinne_sasuke:planetaryChibaku": "rinne_sasuke_susanoo_wings",
    "rocklee:hiddenLotus": "rocklee_gate_aura",
    "rocklee:primaryLotus": "rocklee_hurricane_arc",
    "rocklee_kid:dynamicEntry": "rocklee_kid_hurricane",
    "gaara_kid:sandShieldRing": "gaara_kid_sand_tsunami",
    "suigetsu:waterArmCrush": "suigetsu_water_wave",
    "edo_minato:guidingThunder": "edo_minato_ftg_portal",
    "edo_minato:kcmMinatoBijuudama": "edo_minato_bijuudama",
    "edo_minato:raijinFlash": "edo_minato_ftg_flash",
    "edo_minato:raijinRasengan": "edo_minato_gold_nova",
    "kurama_naruto:kyuubiClawSlash": "kurama_naruto_fox_roar",
    "kurama_naruto:kyuubiRoarWave": "kurama_naruto_fox_roar",
    "kurama_naruto:vermilionRasengan": "kurama_naruto_bijuudama",
    "sakura_kid:cherryBlossomPunch": "sakura_kid_blossom_crest",
    "sakura_kid:kunaiTrapWire": "sakura_kid_bomb_exp",
    "tsunade:katsuyuSummonUlt": "tsunade_katsuyu",
    "tsunade:katsuyuAcid": "tsunade_katsuyu",
    "tsunade:heavenlyKick": "tsunade_heavenly_kick",
    "tsunade:mitoticRegen": "tsunade_mitotic_regen",
    "tsunade:nerveScramble": "tsunade_nerve_scramble",
}


def load_cell(sheet_cache: dict, cid: str, cell: int) -> Image.Image:
    im = sheet_cache.get(cid)
    if im is None:
        p = ATLAS_DIR / f"{cid}.webp"
        if not p.exists():
            raise FileNotFoundError(f"Missing atlas48 sheet: {p}")
        im = Image.open(p).convert("RGBA")
        sheet_cache[cid] = im
    r, c = divmod(cell, 8)
    return im.crop((c * CELL_W, r * CELL_H, (c + 1) * CELL_W, (r + 1) * CELL_H))


def clean_enclosed_white_holes(im: Image.Image, thresh: int = 232, sat_max: float = 0.14) -> Image.Image:
    """Remove trapped near-white background pockets inside dark-outlined branches/nets."""
    w, h = im.size
    buf = bytearray(im.tobytes())
    is_white = [False] * (w * h)
    for idx in range(w * h):
        o = idx * 4
        a = buf[o + 3]
        if a > 10:
            r, g, b = buf[o], buf[o + 1], buf[o + 2]
            mx = r if r >= g and r >= b else (g if g >= b else b)
            mn = r if r <= g and r <= b else (g if g <= b else b)
            if mn >= thresh and mx > 0 and (mx - mn) / mx <= sat_max:
                is_white[idx] = True

    visited = [False] * (w * h)
    for y in range(h):
        for x in range(w):
            start = y * w + x
            if is_white[start] and not visited[start]:
                q = deque([start])
                visited[start] = True
                comp = []
                while q:
                    cur = q.popleft()
                    comp.append(cur)
                    cy, cx = divmod(cur, w)
                    if cy > 0:
                        nb = cur - w
                        if is_white[nb] and not visited[nb]:
                            visited[nb] = True
                            q.append(nb)
                    if cy + 1 < h:
                        nb = cur + w
                        if is_white[nb] and not visited[nb]:
                            visited[nb] = True
                            q.append(nb)
                    if cx > 0:
                        nb = cur - 1
                        if is_white[nb] and not visited[nb]:
                            visited[nb] = True
                            q.append(nb)
                    if cx + 1 < w:
                        nb = cur + 1
                        if is_white[nb] and not visited[nb]:
                            visited[nb] = True
                            q.append(nb)
                if 3 <= len(comp) <= 600:
                    for cur in comp:
                        buf[cur * 4 + 3] = 0
                    for cur in comp:
                        cy, cx = divmod(cur, w)
                        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                            if 0 <= ny < h and 0 <= nx < w:
                                no = (ny * w + nx) * 4
                                if buf[no + 3] > 0:
                                    r_, g_, b_ = buf[no], buf[no + 1], buf[no + 2]
                                    mn_ = min(r_, g_, b_)
                                    mx_ = max(r_, g_, b_)
                                    if mn_ > 185 and (mx_ - mn_) < 40:
                                        buf[no + 3] = int(buf[no + 3] * 0.25)
    return Image.frombytes("RGBA", (w, h), bytes(buf))


def defringe_white_halo(im: Image.Image) -> Image.Image:
    """Attenuate faint desaturated white halo pixels on alpha boundaries without harming bright cores."""
    w, h = im.size
    buf = bytearray(im.tobytes())
    trans = [buf[i * 4 + 3] <= 8 for i in range(w * h)]
    out = bytearray(buf)

    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            o = idx * 4
            a = buf[o + 3]
            if a == 0 or a >= 180:
                continue
            adj = (
                (y > 0 and trans[idx - w])
                or (y + 1 < h and trans[idx + w])
                or (x > 0 and trans[idx - 1])
                or (x + 1 < w and trans[idx + 1])
            )
            if not adj:
                continue
            r, g, b = buf[o], buf[o + 1], buf[o + 2]
            mx = max(r, g, b)
            mn = min(r, g, b)
            sat = (mx - mn) / mx if mx > 0 else 0.0
            if mn > 212 and sat < 0.12:
                out[o + 3] = int(a * 0.30)
            elif a < 90 and mn > 225 and sat < 0.15:
                out[o + 3] = int(a * 0.20)
    return Image.frombytes("RGBA", (w, h), bytes(out))


def remove_border_fragments(im: Image.Image, cut_edge: str = None, max_frag_area: int = 135) -> Image.Image:
    """Remove tiny disconnected dust specs and small severed limb/cloth fragments touching the crop cut edge."""
    w, h = im.size
    buf = bytearray(im.tobytes())
    solid = [buf[i * 4 + 3] > 14 for i in range(w * h)]
    visited = [False] * (w * h)
    comps = []

    for y in range(h):
        for x in range(w):
            start = y * w + x
            if solid[start] and not visited[start]:
                q = deque([start])
                visited[start] = True
                comp = []
                touches_cut = False
                min_x = max_x = x
                min_y = max_y = y
                while q:
                    cur = q.popleft()
                    comp.append(cur)
                    cy, cx = divmod(cur, w)
                    if cx < min_x:
                        min_x = cx
                    if cx > max_x:
                        max_x = cx
                    if cy < min_y:
                        min_y = cy
                    if cy > max_y:
                        max_y = cy
                    if cut_edge == "left" and cx <= 1:
                        touches_cut = True
                    elif cut_edge == "bottom" and cy >= h - 2:
                        touches_cut = True
                    elif cut_edge == "top" and cy <= 1:
                        touches_cut = True
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w:
                            nb = ny * w + nx
                            if solid[nb] and not visited[nb]:
                                visited[nb] = True
                                q.append(nb)
                comps.append((comp, touches_cut, min_x, max_x, min_y, max_y))

    if not comps:
        return im
    max_area = max(len(c[0]) for c in comps)

    for comp, touches_cut, min_x, max_x, min_y, max_y in comps:
        area = len(comp)
        drop = False
        # Always drop tiny stray 1..6 px specs if main component is substantial
        if area <= 6 and max_area >= 120:
            drop = True
        # Drop small disconnected remnants hugging the crop cut edge (e.g. a sliced fingertip/boot)
        if touches_cut and area < max_frag_area and area < max_area * 0.25:
            # Make sure it's actually hugging the cut edge (thin sliver)
            if cut_edge == "left" and max_x <= 18:
                drop = True
            elif cut_edge == "bottom" and min_y >= h - 18:
                drop = True
            elif cut_edge == "top" and max_y <= 18:
                drop = True
        if drop:
            for cur in comp:
                buf[cur * 4 + 3] = 0

    return Image.frombytes("RGBA", (w, h), bytes(buf))


def extract_paper_only(tile: Image.Image) -> Image.Image:
    """Extract pure white paper sheets from konan:46, removing Konan's dark silhouette."""
    w, h = tile.size
    buf = bytearray(tile.tobytes())
    is_paper = [False] * (w * h)
    for idx in range(w * h):
        o = idx * 4
        a = buf[o + 3]
        if a > 20:
            r, g, b = buf[o], buf[o + 1], buf[o + 2]
            mn = min(r, g, b)
            mx = max(r, g, b)
            if mn >= 155 and (mx - mn) <= 45:
                is_paper[idx] = True

    keep = list(is_paper)
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if is_paper[idx]:
                if y > 0:
                    keep[idx - w] = True
                if y + 1 < h:
                    keep[idx + w] = True
                if x > 0:
                    keep[idx - 1] = True
                if x + 1 < w:
                    keep[idx + 1] = True

    for idx in range(w * h):
        if not keep[idx]:
            buf[idx * 4 + 3] = 0
    return Image.frombytes("RGBA", (w, h), bytes(buf))


def extract_red_only(tile: Image.Image) -> Image.Image:
    """Extract pure crimson blood-aura spikes from hidan:44, removing Hidan's dark/grey body."""
    w, h = tile.size
    buf = bytearray(tile.tobytes())
    is_red = [False] * (w * h)
    for idx in range(w * h):
        o = idx * 4
        a = buf[o + 3]
        if a > 20:
            r, g, b = buf[o], buf[o + 1], buf[o + 2]
            if r >= 95 and (r - g) >= 32 and (r - b) >= 22:
                is_red[idx] = True

    keep = list(is_red)
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if is_red[idx]:
                if y > 0:
                    keep[idx - w] = True
                if y + 1 < h:
                    keep[idx + w] = True
                if x > 0:
                    keep[idx - 1] = True
                if x + 1 < w:
                    keep[idx + 1] = True

    for idx in range(w * h):
        if not keep[idx]:
            buf[idx * 4 + 3] = 0
    return Image.frombytes("RGBA", (w, h), bytes(buf))


def extract_cyan_only(tile: Image.Image) -> Image.Image:
    """Extract pure glowing cyan/white chakra blade arcs (e.g. asuma:31), removing dark/warm character pixels."""
    w, h = tile.size
    buf = bytearray(tile.tobytes())
    is_cyan = [False] * (w * h)
    for idx in range(w * h):
        o = idx * 4
        a = buf[o + 3]
        if a > 20:
            r, g, b = buf[o], buf[o + 1], buf[o + 2]
            # Bright cyan/ice-blue or bright cool-white blade core
            if (b >= 145 and g >= 145 and (b - r) >= 18) or (r >= 210 and g >= 225 and b >= 225):
                is_cyan[idx] = True

    keep = list(is_cyan)
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if is_cyan[idx]:
                if y > 0:
                    keep[idx - w] = True
                if y + 1 < h:
                    keep[idx + w] = True
                if x > 0:
                    keep[idx - 1] = True
                if x + 1 < w:
                    keep[idx + 1] = True

    for idx in range(w * h):
        if not keep[idx]:
            buf[idx * 4 + 3] = 0
    return Image.frombytes("RGBA", (w, h), bytes(buf))


def extract_pink_petal_only(tile: Image.Image) -> Image.Image:
    """Extract pure swirling pink flower petals & ribbons (e.g. ino:45), removing Ino's skin/blonde/purple body."""
    w, h = tile.size
    buf = bytearray(tile.tobytes())
    is_petal = [False] * (w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            o = idx * 4
            a = buf[o + 3]
            if a > 20:
                r, g, b = buf[o], buf[o + 1], buf[o + 2]
                # Exclude warm skin/blonde pixels (where g > b)
                if g >= b + 4:
                    continue
                # Strictly pink/magenta petals and cool pink-white highlights (b > g)
                if r >= 165 and b >= 125 and (r - g) >= 28 and (b - g) >= 10:
                    is_petal[idx] = True

    keep = list(is_petal)
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if is_petal[idx]:
                if y > 0:
                    keep[idx - w] = True
                if y + 1 < h:
                    keep[idx + w] = True
                if x > 0:
                    keep[idx - 1] = True
                if x + 1 < w:
                    keep[idx + 1] = True

    for idx in range(w * h):
        if not keep[idx]:
            buf[idx * 4 + 3] = 0
    return Image.frombytes("RGBA", (w, h), bytes(buf))


def extract_katsuyu_clean(tile: Image.Image) -> Image.Image:
    """Extract Katsuyu cleanly from tsunade:41 with Tsunade removed and base smoke puff."""
    w, h = tile.size
    buf = bytearray(tile.tobytes())
    for y in range(h):
        for x in range(w):
            o = (y * w + x) * 4
            if x < 76:
                buf[o + 3] = 0
            elif y >= 58 and x < 104:
                a_ = buf[o + 3]
                if a_ == 0:
                    continue
                r_, g_, b_ = buf[o], buf[o + 1], buf[o + 2]
                is_warm = (r_ - b_) > 10
                is_green = (g_ - b_) > 12 and (g_ - r_) > 6
                is_dark = max(r_, g_, b_) < 95 and x < 103 and y >= 76
                if is_warm or is_green or is_dark or (y >= 62 and x < 102):
                    buf[o + 3] = 0
    im = Image.frombytes("RGBA", (w, h), bytes(buf))
    im = remove_border_fragments(im, cut_edge="left", max_frag_area=80)
    smoke_path = HD_DIR / "smoke_hd.webp"
    if smoke_path.exists():
        smoke = Image.open(smoke_path).convert("RGBA").resize((96, 50), Image.LANCZOS)
        base = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        base.alpha_composite(im, (0, 0))
        base.alpha_composite(smoke, (64, 86))
        im = base
    return im


def crop_and_center(im: Image.Image, pad: int = 4, min_alpha: int = 12, max_dim: int = MAX_DIM) -> Image.Image:
    """Tightly crop to visible content, cap max dimension, and center on even RGBA canvas."""
    w, h = im.size
    buf = im.tobytes()
    x0, y0, x1, y1 = w, h, 0, 0
    for y in range(h):
        row = y * w
        for x in range(w):
            if buf[(row + x) * 4 + 3] >= min_alpha:
                if x < x0:
                    x0 = x
                if x + 1 > x1:
                    x1 = x + 1
                if y < y0:
                    y0 = y
                if y + 1 > y1:
                    y1 = y + 1
    if x1 <= x0 or y1 <= y0:
        return im
    cropped = im.crop((x0, y0, x1, y1))
    cw, ch = cropped.size
    if max(cw, ch) > max_dim - pad * 2:
        scale = (max_dim - pad * 2) / max(cw, ch)
        cw = max(2, int(round(cw * scale)))
        ch = max(2, int(round(ch * scale)))
        cropped = cropped.resize((cw, ch), Image.LANCZOS)
    tw = cw + pad * 2
    th = ch + pad * 2
    if tw % 2 == 1:
        tw += 1
    if th % 2 == 1:
        th += 1
    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    canvas.alpha_composite(cropped, ((tw - cw) // 2, (th - ch) // 2))
    return canvas


def extract_one(sheet_cache: dict, cid: str, default_cell: int, default_mode: str, rule: dict):
    mode = rule.get("mode")
    if mode is None:
        mode = "full" if default_mode == "full_cell" else "x0"
    if mode == "skip":
        return None, None
    cell = rule.get("cell", default_cell)
    tile = load_cell(sheet_cache, cid, cell)
    cut_edge = None

    if mode == "full":
        im = tile
        src_desc = f"{cid}:{cell}"
    elif mode == "x0":
        x0 = rule.get("x0", 88)
        im = tile.crop((x0, 0, CELL_W, CELL_H))
        cut_edge = "left"
        src_desc = f"{cid}:{cell}[x>={x0}]"
    elif mode == "box":
        bx0, by0, bx1, by1 = rule["box"]
        im = tile.crop((bx0, by0, bx1, by1))
        if bx0 > 0 and by0 == 0 and by1 == CELL_H:
            cut_edge = "left"
        elif by1 < CELL_H and by0 == 0:
            cut_edge = "bottom"
        elif by0 > 0 and by1 == CELL_H:
            cut_edge = "top"
        src_desc = f"{cid}:{cell}[{bx0},{by0},{bx1},{by1}]"
    elif mode == "cyan_box":
        bx0, by0, bx1, by1 = rule["box"]
        im = extract_cyan_only(tile.crop((bx0, by0, bx1, by1)))
        src_desc = f"{cid}:{cell}[cyan,{bx0},{by0},{bx1},{by1}]"
    elif mode == "paper_only":
        im = extract_paper_only(tile)
        src_desc = f"{cid}:{cell}[paper_only]"
    elif mode == "red_only":
        im = extract_red_only(tile)
        src_desc = f"{cid}:{cell}[red_only]"
    elif mode == "cyan_only":
        im = extract_cyan_only(tile)
        src_desc = f"{cid}:{cell}[cyan_only]"
    elif mode == "pink_petal_only":
        im = extract_pink_petal_only(tile)
        src_desc = f"{cid}:{cell}[pink_petal_only]"
    elif mode == "katsuyu":
        im = extract_katsuyu_clean(tile)
        src_desc = f"{cid}:{cell}[katsuyu]"
    else:
        raise ValueError(f"Unknown mode: {mode}")

    if rule.get("holes"):
        im = clean_enclosed_white_holes(im)
    if cut_edge is not None or mode in ("paper_only", "red_only", "cyan_only", "cyan_box", "pink_petal_only"):
        im = remove_border_fragments(im, cut_edge=cut_edge, max_frag_area=rule.get("min_frag", 135))
    im = defringe_white_halo(im)
    im = crop_and_center(im, pad=4, min_alpha=12, max_dim=MAX_DIM)
    return im, src_desc


def render_contact_sheets(part_records: list[dict], out_prefix: str = "/tmp/vfx_hd_v132_contact", per_sheet: int = 64, cols: int = 8) -> list[str]:
    paths = []
    for si in range(0, len(part_records), per_sheet):
        chunk = part_records[si:si + per_sheet]
        rows = (len(chunk) + cols - 1) // cols
        cw, ch = 168, 178
        canvas = Image.new("RGBA", (cols * cw, rows * ch), (18, 22, 32, 255))
        draw = ImageDraw.Draw(canvas)
        for i, rec in enumerate(chunk):
            r, c = divmod(i, cols)
            x0, y0 = c * cw, r * ch
            draw.rectangle([x0 + 1, y0 + 1, x0 + cw - 2, y0 + ch - 2], outline=(52, 62, 82, 255))
            im = Image.open(HD_DIR / rec["filename"]).convert("RGBA")
            scale = min(152 / im.width, 132 / im.height, 1.25)
            nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
            im_r = im.resize((nw, nh), Image.LANCZOS)
            canvas.alpha_composite(im_r, (x0 + (cw - nw) // 2, y0 + 6 + (132 - nh) // 2))
            idx = si + i
            sz_kb = rec["bytes"] / 1024.0
            draw.text((x0 + 4, y0 + 142), f"#{idx} {rec['key'][:23]}", fill=(255, 225, 130, 255))
            draw.text((x0 + 4, y0 + 154), f"{rec['source'][:25]}", fill=(165, 215, 255, 255))
            draw.text((x0 + 4, y0 + 165), f"{im.width}x{im.height} ({sz_kb:.1f}K)", fill=(180, 235, 195, 255))
        out_path = f"{out_prefix}_{si // per_sheet + 1}.png"
        canvas.save(out_path)
        paths.append(out_path)
    return paths


def main():
    t0 = time.time()
    HD_DIR.mkdir(parents=True, exist_ok=True)
    all94 = json.loads(ALL94_PATH.read_text(encoding="utf-8"))
    v12_txt = V12_DATA_PATH.read_text(encoding="utf-8")
    v12_moves = json.loads(re.search(r"Object\.assign\(V12_MOVES,\s*(\{.*\})\);", v12_txt, re.S).group(1))

    # Load existing v13.1 manifest to preserve metadata for the 55 existing HD parts
    old_manifest = {}
    if MANIFEST_PATH.exists():
        old_doc = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        old_manifest = old_doc.get("parts", {})

    manifest = {}
    kept_55_bytes = 0
    for key in sorted(EXISTING_55_KEYS):
        fname = f"{key}.webp"
        p = HD_DIR / fname
        if not p.exists():
            raise FileNotFoundError(f"Missing preserved v13.1 HD part: {p}")
        im = Image.open(p)
        sz = p.stat().st_size
        kept_55_bytes += sz
        prev = old_manifest.get(fname, {})
        manifest[fname] = {
            "filename": fname,
            "key": key,
            "width": im.width,
            "height": im.height,
            "bytes": sz,
            "category": prev.get("category", "legacy_hd"),
            "orientation": prev.get("orientation", "radial"),
            "source": prev.get("source", f"v13.1:{key}"),
            "v131_preserved": True,
        }

    # Build list of all character-specific extraction jobs (all94.json + EXTRA_PARTS)
    jobs = []
    seen_pids = set()
    for cid, info in sorted(all94.items()):
        for item in info.get("vfx_cells", []):
            pid = item["part_id"]
            if pid in EXISTING_55_KEYS:
                raise ValueError(f"Part ID collision with existing v13.1 key: {pid}")
            seen_pids.add(pid)
            jobs.append({
                "cid": cid,
                "part_id": pid,
                "cell": item["cell"],
                "crop_mode": item["crop_mode"],
                "for_kinds": list(item.get("for_kinds", [])),
                "desc": item.get("desc", ""),
                "rule": PART_RULES.get(pid, {}),
            })

    for extra in EXTRA_PARTS:
        pid = extra["part_id"]
        if pid in seen_pids or pid in EXISTING_55_KEYS:
            raise ValueError(f"Duplicate extra part_id: {pid}")
        seen_pids.add(pid)
        jobs.append({
            "cid": extra["cid"],
            "part_id": pid,
            "cell": extra["cell"],
            "crop_mode": "extra",
            "for_kinds": list(extra["for_kinds"]),
            "desc": extra["desc"],
            "rule": extra["rule"],
        })

    # Clean up any stale non-55 webp files from previous runs before writing fresh set
    expected_new_files = {f"{j['part_id']}.webp" for j in jobs if j["rule"].get("mode") != "skip"}
    for p in list(HD_DIR.glob("*.webp")):
        if p.stem not in EXISTING_55_KEYS and p.name not in expected_new_files:
            p.unlink()

    sheet_cache = {}
    new_records = []
    skipped = []
    extracted_by_pid = {}
    new_bytes = 0

    for j in jobs:
        pid = j["part_id"]
        cid = j["cid"]
        im, src_desc = extract_one(sheet_cache, cid, j["cell"], j["crop_mode"], j["rule"])
        if im is None:
            skipped.append(pid)
            continue
        # Verify non-empty alpha content
        buf = im.tobytes()
        nz = sum(1 for i in range(3, len(buf), 4) if buf[i] >= 16)
        if nz < 40:
            print(f"WARNING: near-empty extraction {pid} ({src_desc}): nz={nz}, skipping")
            skipped.append(pid)
            continue
        fname = f"{pid}.webp"
        out_path = HD_DIR / fname
        im.save(out_path, "WEBP", quality=WEBP_QUALITY, method=4)
        sz = out_path.stat().st_size
        new_bytes += sz
        rec = {
            "filename": fname,
            "key": pid,
            "char": cid,
            "width": im.width,
            "height": im.height,
            "bytes": sz,
            "source": src_desc,
            "for_kinds": j["for_kinds"],
            "desc": j["desc"],
        }
        manifest[fname] = rec
        new_records.append(rec)
        extracted_by_pid[pid] = rec

    # Build char_vfx_hd mapping (strictly zero cross-character borrowing!)
    # 1. Start from all94.json + EXTRA_PARTS for_kinds
    char_vfx_hd = {}
    char_parts = {}  # cid -> list of extracted part_ids
    for rec in new_records:
        cid = rec["char"]
        pid = rec["key"]
        char_parts.setdefault(cid, []).append(pid)
        for k in rec["for_kinds"]:
            ck = f"{cid}:{k}"
            if ck not in char_vfx_hd:
                char_vfx_hd[ck] = pid

    # 2. Apply explicit per-move disambiguation preferences (verify ownership!)
    for ck, pid in PREFERRED_CHAR_KIND.items():
        cid, _ = ck.split(":", 1)
        if pid not in extracted_by_pid:
            raise ValueError(f"Preferred part missing: {ck} -> {pid}")
        if extracted_by_pid[pid]["char"] != cid:
            raise ValueError(f"Cross-character violation in PREFERRED_CHAR_KIND: {ck} -> {pid} (owned by {extracted_by_pid[pid]['char']})")
        char_vfx_hd[ck] = pid

    # 3. Ensure every AI (airSuper) kind in all94.json has a char-native part
    for cid, info in sorted(all94.items()):
        ai_kind = info.get("moves_physics", {}).get("AI", {}).get("kind")
        if ai_kind and f"{cid}:{ai_kind}" not in char_vfx_hd:
            if char_parts.get(cid):
                char_vfx_hd[f"{cid}:{ai_kind}"] = char_parts[cid][-1]

    # 4. Ensure every move kind in V12_MOVES for all 94 characters maps to one of THAT character's own parts
    #    (never falls through to another character's SIGNATURE_HD entry!)
    for cid in sorted(all94.keys()):
        # Check direct V12_MOVES entry
        mv = v12_moves.get(cid)
        if not mv and cid in AWAKEN_STAR_ALIAS:
            mv = v12_moves.get(AWAKEN_STAR_ALIAS[cid])
        if not mv or not char_parts.get(cid):
            continue
        for slot, spec in mv.items():
            k = spec[0]
            ck = f"{cid}:{k}"
            if ck not in char_vfx_hd:
                # Pick first part of this character that shares a keyword, else deterministic slot match
                kl = k.lower()
                picked = None
                for pid in char_parts[cid]:
                    pl = pid.lower()
                    if any(tok in pl and tok in kl for tok in (
                        "fire", "flame", "rasen", "shuriken", "chidori", "raikiri", "lightning",
                        "water", "shark", "sand", "wood", "wind", "ice", "snake", "dragon",
                        "meteor", "chibaku", "amaterasu", "kagutsuchi", "susanoo", "kamui",
                        "paper", "bomb", "clay", "ink", "bird", "lion", "tiger", "shadow",
                        "bug", "beetle", "swarm", "bone", "boulder", "crater", "slam", "beam",
                        "orb", "bijuudama", "tso", "dust", "lava", "boil", "poison", "kunai",
                        "shuriken", "weapon", "scroll", "slash", "sword", "palm", "kaiten",
                        "peacock", "lotus", "hurricane", "tiger", "flower", "mind", "cube", "rod",
                    )):
                        picked = pid
                        break
                if picked is None:
                    slot_idx = {"U": 0, "WU": 0, "SU": 1, "I": 1, "WI": 2, "SI": -1}.get(slot, 0)
                    parts_c = char_parts[cid]
                    picked = parts_c[min(slot_idx, len(parts_c) - 1)] if slot_idx >= 0 else parts_c[-1]
                char_vfx_hd[ck] = picked

    # 5. Also emit '*' awakened form aliases (e.g. 'guy*:nightGuyDragon' -> 'guy_gate8_night_dragon')
    star_additions = {}
    for sheet_id, star_id in AWAKEN_STAR_ALIAS.items():
        prefix = sheet_id + ":"
        for ck, pid in char_vfx_hd.items():
            if ck.startswith(prefix):
                k = ck[len(prefix):]
                star_additions[f"{star_id}:{k}"] = pid
    char_vfx_hd.update(star_additions)

    # 6. Build strictly clean `signature_hd_clean`:
    #    - Include generic impact/utility kinds
    #    - Include single-character kinds mapped strictly to THAT character's own extracted part!
    kind_owners = {}
    for ck, pid in char_vfx_hd.items():
        cid, k = ck.split(":", 1)
        if cid.endswith("*"):
            continue
        kind_owners.setdefault(k, set()).add(cid)

    # Also check yamato/zabuza so we never give a shared kind a wrong character's part
    for legacy_cid in ("yamato", "zabuza"):
        if legacy_cid in v12_moves:
            for spec in v12_moves[legacy_cid].values():
                kind_owners.setdefault(spec[0], set()).add(legacy_cid)

    signature_hd_clean = dict(GENERIC_SIGNATURE_HD)
    for k, owners in sorted(kind_owners.items()):
        if len(owners) == 1:
            sole_owner = next(iter(owners))
            if f"{sole_owner}:{k}" in char_vfx_hd:
                signature_hd_clean[k] = char_vfx_hd[f"{sole_owner}:{k}"]

    # Verify ZERO cross-character borrowing in char_vfx_hd and signature_hd_clean!
    for ck, pid in char_vfx_hd.items():
        cid, _ = ck.split(":", 1)
        expected_sheet = cid
        if cid.endswith("*"):
            rev = {v: k for k, v in AWAKEN_STAR_ALIAS.items()}
            expected_sheet = rev.get(cid, cid[:-1])
        owner = extracted_by_pid[pid]["char"]
        assert owner == expected_sheet, f"Cross-char leak in char_vfx_hd: {ck} -> {pid} (owner={owner})"

    for k, pid in signature_hd_clean.items():
        if k in GENERIC_SIGNATURE_HD:
            continue
        owner = extracted_by_pid[pid]["char"]
        assert kind_owners[k] == {owner}, f"Cross-char leak in signature_hd_clean: {k} -> {pid} (owners={kind_owners[k]}, owner={owner})"

    # Write manifest_hd.json
    sorted_manifest = {k: manifest[k] for k in sorted(manifest.keys())}
    total_bytes = sum(v["bytes"] for v in sorted_manifest.values())
    manifest_doc = {
        "version": "13.2",
        "count": len(sorted_manifest),
        "v131_preserved_count": len(EXISTING_55_KEYS),
        "v132_new_count": len(new_records),
        "total_bytes": total_bytes,
        "total_kb": round(total_bytes / 1024.0, 1),
        "v131_kb": round(kept_55_bytes / 1024.0, 1),
        "v132_new_kb": round(new_bytes / 1024.0, 1),
        "parts": sorted_manifest,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Write char_vfx_hd_map.json
    hd_part_keys = sorted(v["key"] for v in sorted_manifest.values())
    map_doc = {
        "version": "13.2",
        "hd_part_keys": hd_part_keys,
        "signature_hd_clean": dict(sorted(signature_hd_clean.items())),
        "char_vfx_hd": dict(sorted(char_vfx_hd.items())),
    }
    MAP_OUT_PATH.write_text(json.dumps(map_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Render QA contact sheets for ALL newly extracted v13.2 parts
    contact_paths = render_contact_sheets(new_records)

    elapsed = time.time() - t0
    print(f"Done in {elapsed:.1f}s")
    print(f"Preserved v13.1 parts: {len(EXISTING_55_KEYS)} ({kept_55_bytes/1024:.1f} KB)")
    print(f"Extracted v13.2 new parts: {len(new_records)} ({new_bytes/1024:.1f} KB), skipped: {skipped}")
    print(f"Total hd_parts: {len(sorted_manifest)} ({total_bytes/1024:.1f} KB = {total_bytes/1024/1024:.2f} MB)")
    print(f"char_vfx_hd entries: {len(char_vfx_hd)}, signature_hd_clean entries: {len(signature_hd_clean)}")
    print(f"Characters covered: {len(char_parts)} / {len(all94)}")
    print(f"Contact sheets ({len(contact_paths)}): {contact_paths}")


if __name__ == "__main__":
    main()
