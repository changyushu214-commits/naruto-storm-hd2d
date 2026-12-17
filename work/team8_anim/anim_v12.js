/* ANIM_V12 — part-split rig + 60fps tween runtime (team8_anim, v12).
 * All character pixels come from the existing sprite sheets (upscaled / part-split
 * offline by tools/build_rig.py); this runtime only re-poses those parts.
 *
 * API
 *   ANIM_V12.drawFighter(ctx, f, x, y, scale[, opts]) -> bool  (true = drawn, skip old draw)
 *        opts: {alpha, reflect:true, noTrail:true}
 *   ANIM_V12.drawForm(ctx, formId, x, y, {state,p,tick,facing,scale,alpha,height}) -> bool
 *        (select screen / assists / previews; same pose library, no fighter object needed)
 *   ANIM_V12.getAnchor(f, name) -> {x,y,angle} | null   names: hand_L hand_R weapon_tip chest head feet
 *   ANIM_V12.rim(f, color, strength, frames)   external rim-light tint request (VFX)
 *   ANIM_V12.frameDims(formId) -> {w,h} logical px of the idle pose (generalized getSpriteFrameDims)
 *   ANIM_V12.preload(ids) / ready(id) / stats(id) / formIds()
 *   ANIM_V12.ownsAfterimages(f) -> bool  (caller may skip its own afterimage ghosts)
 *   window.V12_VICTORY_POSE  victory timelines (data, editable)
 * Asset lookup order: window.V12 (integration loader, keys 'anim48/manifest.json', 'anim48/<id>.webp',
 * 'anim/rig.json', 'anim/<id>.webp'), then ANIM_V12.base48 / ANIM_V12.base for standalone preview.
 */
(function () {
  'use strict';
  if (window.ANIM_V12 && window.ANIM_V12.__v) return;
  const D2R = Math.PI / 180;
  const A = {
    __v: 13,
    base: (window.ANIM_V12_BASE || './atlas/'),
    base48: (window.ANIM_V12_BASE48 || './atlas48/'),
    enabled: true,
    debug: false,
  };
  let RIG = window.V12_ANIM_RIG || null;
  let rigLoading = false;
  const imgs = {};          // formId -> HTMLImageElement|canvas (legacy 8-cell)
  const tintCache = {};     // formId|color -> canvas (legacy 8-cell)
  let MANIFEST48 = window.V12_ANIM48_MANIFEST || null;
  let m48Loading = false;
  let m48Failed = false;
  const imgs48 = {};        // formId -> HTMLImageElement|canvas (48-frame 8x6)
  const tintCache48 = {};   // formId|color -> canvas (48-frame 8x6)
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  // ------------------------------------------------------------------ loading
  function loadRig() {
    if (RIG || rigLoading) return;
    rigLoading = true;
    const done = (j) => { if (j && j.forms) RIG = j; rigLoading = false; };
    const fail = () => { rigLoading = false; setTimeout(() => { }, 0); };
    try {
      if (window.V12 && window.V12.has && window.V12.has('anim/rig.json')) {
        window.V12.json('anim/rig.json').then(done, fail); return;
      }
    } catch (e) { }
    if (typeof fetch === 'function') fetch(A.base + 'rig.json').then(r => r.json()).then(done, fail);
    else rigLoading = false;
  }
  function loadManifest48() {
    if (MANIFEST48 || m48Loading || m48Failed) return;
    m48Loading = true;
    const done = (j) => {
      if (j && j.forms) MANIFEST48 = j;
      else m48Failed = true;
      m48Loading = false;
    };
    const fail = () => { m48Loading = false; m48Failed = true; };
    try {
      if (window.V12 && window.V12.has && window.V12.has('anim48/manifest.json')) {
        window.V12.json('anim48/manifest.json').then(done, fail); return;
      }
    } catch (e) { }
    // If window.V12 is active (bundled build) and does not contain anim48/manifest.json, do not 404 fetch
    if (window.V12 && window.V12.has && !window.V12.has('anim48/manifest.json') && !window.ANIM_V12_BASE48) {
      m48Loading = false; m48Failed = true; return;
    }
    if (typeof fetch === 'function') {
      fetch(A.base48 + 'manifest.json').then(r => (r && r.ok ? r.json() : null)).then(done, fail);
    } else {
      m48Loading = false; m48Failed = true;
    }
  }
  function formImg(id) {
    const cur = imgs[id];
    if (cur && cur !== 'loading') return (cur.complete === false || cur.naturalWidth === 0 && !cur.getContext) ? null : cur;
    if (window.V12 && window.V12.image && window.V12.has && window.V12.has('anim/' + id + '.webp')) {
      const im = window.V12.image('anim/' + id + '.webp');
      if (im) { imgs[id] = im; return im; }
      return null;
    }
    if (cur === 'loading') return null;
    imgs[id] = 'loading';
    const im = new Image();
    im.onload = () => { imgs[id] = im; };
    im.onerror = () => { imgs[id] = 'loading'; };
    im.src = A.base + id + '.webp';
    return null;
  }
  function formImg48(id) {
    if (!MANIFEST48 || !MANIFEST48.forms || !MANIFEST48.forms[id]) return null;
    const cur = imgs48[id];
    if (cur && cur !== 'loading' && cur !== 'err') {
      return (cur.complete === false || (cur.naturalWidth === 0 && !cur.getContext)) ? null : cur;
    }
    if (window.V12 && window.V12.image && window.V12.has && window.V12.has('anim48/' + id + '.webp')) {
      const im = window.V12.image('anim48/' + id + '.webp');
      if (im) { imgs48[id] = im; return im; }
      return null;
    }
    if (cur === 'loading' || cur === 'err') return null;
    imgs48[id] = 'loading';
    const im = new Image();
    im.onload = () => { imgs48[id] = im; };
    im.onerror = () => { imgs48[id] = 'err'; };
    im.src = A.base48 + id + '.webp';
    return null;
  }
  A.preload = function (ids) {
    loadRig(); loadManifest48();
    (ids || []).forEach(id => { formImg(id); formImg48(id); });
  };
  A.ready48 = function (id) {
    loadManifest48();
    return !!(MANIFEST48 && MANIFEST48.forms && MANIFEST48.forms[id] && formImg48(id));
  };
  A.has48 = function (id) {
    loadManifest48();
    return !!(MANIFEST48 && MANIFEST48.forms && MANIFEST48.forms[id]);
  };
  A.ready = function (id) {
    loadRig(); loadManifest48();
    return !!(A.ready48(id) || (RIG && RIG.forms[id] && formImg(id)));
  };
  A.formIds48 = function () { return (MANIFEST48 && MANIFEST48.forms) ? Object.keys(MANIFEST48.forms) : []; };
  A.formIds = function () {
    if (!RIG || !RIG.forms) return [];
    const seen = Object.create(null), out = [];
    for (const k in RIG.forms) { seen[k] = 1; out.push(k); }
    if (MANIFEST48 && MANIFEST48.forms) for (const k in MANIFEST48.forms) { if (!seen[k]) { seen[k] = 1; out.push(k); } }
    return out;
  };
  A.setRig = function (j) { RIG = j; };
  A.setManifest48 = function (j) { MANIFEST48 = j; m48Failed = false; };

  function tintedFrom(cache, id, img, color) {
    const k = id + '|' + color;
    let c = cache[k];
    if (c) return c;
    c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    cache[k] = c;
    return c;
  }
  function tinted(id, img, color) { return tintedFrom(tintCache, id, img, color); }
  function tinted48(id, img, color) { return tintedFrom(tintCache48, id, img, color); }

  // ------------------------------------------------------------- pose library
  // pose fields: c cell(0 idle,1 run,2 strike,3 strike2,4 jump,5 guard/brace,6 jutsu,7 hurt)
  // x,y root offset (logical px, +x = forward), r root rot (deg, + = lean forward),
  // sx,sy squash/stretch at feet, t torso, h head, ab/af back/front arm, lb/lf legs, w weapon (deg)
  // fx flags: s = smear, a = afterimage, k = shake, g = glow pulse
  const Z = { c: 0, x: 0, y: 0, r: 0, sx: 1, sy: 1, t: 0, h: 0, ab: 0, af: 0, lb: 0, lf: 0, w: 0 };
  const POSES = {};
  function P(name, c, o) { const p = Object.assign({}, Z, o || {}); p.c = c; p.n = name; POSES[name] = p; return p; }
  // idle / locomotion (v12.2: crisp, tear-free whole-body rhythm + cohesive bounded limb motion)
  P('idle_a', 0, {}); P('idle_b', 0, { sy: 0.978, sx: 1.014, t: 1.5, h: -1, af: -2, ab: 2 }); P('idle_c', 0, { sy: 0.994, t: -1, h: 1, af: 2, ab: -1 });
  // 8-phase ninja run: crisp forward lean, punchy footfall bounce & squash/stretch, cohesive tight limb bounds
  P('run_1', 1, { r: 10, t: 4, h: -3, y: 1, sx: 1.04, sy: 0.95, lf: -10, lb: 9, af: 8, ab: -10, w: -4 });    // L contact
  P('run_2', 1, { r: 12, t: 5, h: -4, y: 2, sx: 1.06, sy: 0.93, lf: -5, lb: 10, af: 5, ab: -10, w: -5 });    // L down/push
  P('run_3', 1, { r: 10, t: 4, h: -3, y: -3, sx: 0.97, sy: 1.04, lf: 4, lb: -4, af: -3, ab: -7, w: -3 });    // L passing/drive
  P('run_4', 1, { r: 8, t: 3, h: -2, y: -6, sx: 0.95, sy: 1.06, lf: 10, lb: -10, af: -9, ab: 7, w: 3 });     // L flight/high-point
  P('run_5', 1, { r: 10, t: 4, h: -3, y: 1, sx: 1.04, sy: 0.95, lf: 9, lb: -10, af: -10, ab: 8, w: 4 });     // R contact
  P('run_6', 1, { r: 12, t: 5, h: -4, y: 2, sx: 1.06, sy: 0.93, lf: 10, lb: -5, af: -10, ab: 5, w: 5 });     // R down/push
  P('run_7', 1, { r: 10, t: 4, h: -3, y: -3, sx: 0.97, sy: 1.04, lf: -4, lb: 4, af: -7, ab: -3, w: 2 });     // R passing/drive
  P('run_8', 1, { r: 8, t: 3, h: -2, y: -6, sx: 0.95, sy: 1.06, lf: -10, lb: 10, af: 7, ab: -9, w: -3 });    // R flight/high-point
  // legacy aliases
  P('run_a', 1, { r: 10, t: 4, lf: -10, lb: 9, af: 8, ab: -10 }); P('run_b', 1, { r: 8, y: -5, sy: 1.05, sx: 0.96 });
  P('run_c', 1, { r: 10, t: 4, lf: 9, lb: -10, af: -10, ab: 8 }); P('run_d', 1, { r: 8, y: -4, sy: 1.04, sx: 0.96, t: 3 });
  P('dash_in', 1, { r: 13, x: -4, sx: 1.12, sy: 0.9, ab: -8, af: -6 }); P('dash_mid', 1, { r: 18, sx: 1.18, sy: 0.87, ab: -10, af: -8, lb: 8, lf: -6 });
  P('dash_out', 0, { r: 5, x: 4, sx: 0.96, sy: 1.04 });
  P('airdash', 4, { r: 20, sx: 1.18, sy: 0.87, ab: -10, af: -8, lb: 8, lf: 4 });
  P('jump_crouch', 5, { sy: 0.86, sx: 1.1, y: 2 }); P('jump_up', 4, { sy: 1.1, sx: 0.93, lb: -5, lf: -8, af: -5 });
  P('jump_apex', 4, { r: -3, lb: 4, lf: -4, af: -6, ab: -5 }); P('fall', 4, { lf: 6, lb: -4, af: -8, ab: -10, r: 3 });
  P('fastfall', 4, { sy: 1.14, sx: 0.89, af: -10, ab: -10, lf: 2, lb: -2, r: 0, y: 0 });
  P('land', 5, { sy: 0.86, sx: 1.12, y: 2 });
  // defense / damage
  P('guard', 5, { x: -2, t: -3, h: -2, af: -4, sx: 0.98 }); P('guard_hit', 5, { x: -7, t: -5, h: -4, af: -6, sx: 0.95, sy: 0.96 });
  P('hurt_a', 7, { r: -11, x: -8, t: -5, h: -6, af: 7, ab: 8 }); P('hurt_b', 7, { r: -4, x: -2, t: -2, h: -3 });
  P('kd_fly', 7, { r: -40, y: -14, t: -4, h: -5, af: 8, ab: 10, lf: -8 }); P('kd_ground', 7, { r: -84, y: -7, x: -10, sx: 1, sy: 1, h: -3, af: 4 });
  P('kd_rise', 5, { sy: 0.84, sx: 1.08, y: 2, t: 4 });
  P('gb_a', 7, { r: -7, x: -4, h: -6, t: -3, af: 8, ab: 9, sy: 0.96 }); P('gb_b', 7, { r: 6, x: 3, h: 5, t: 3, af: 9, ab: 7, sy: 0.95 });
  P('gb_c', 7, { r: -2, sy: 0.92, sx: 1.05, h: -6, t: 4, af: 10, ab: 10 });
  P('charge_a', 6, { sy: 0.95, sx: 1.04, t: 2, af: -4, ab: -4 }); P('charge_b', 5, { sy: 0.92, sx: 1.06, t: 4, af: -6, ab: -6 });
  P('aw_crouch', 5, { sy: 0.84, sx: 1.1, y: 3, t: 5, h: 4 }); P('aw_burst', 6, { sy: 1.12, sx: 0.91, y: -7, ab: -10, af: -10, h: -5 });
  P('aw_hold', 6, { sy: 1.03, ab: -6, af: -6 });
  // melee strings (v12.2: snappy anticipation windup -> explosive lunge -> impact hold -> follow-through)
  P('j1_w', 0, { x: -5, r: -4, t: -4, af: 8, ab: -4, sx: 0.95, sy: 0.97, w: 6 });
  P('j1_s', 2, { x: 10, r: 6, t: 5, af: -8, ab: -6, sx: 1.1, sy: 0.95, w: -8 });
  P('j1_r', 2, { x: 4, t: 2, af: -3 });
  P('j2_w', 2, { x: -4, r: -4, t: -5, af: 9, lf: 4, sx: 0.96, w: 7 });
  P('j2_s', 3, { x: 12, r: 7, t: 5, af: -8, lf: -6, sx: 1.1, sy: 0.95, w: -9 });
  P('j2_r', 1, { x: 4, r: 4 });
  P('j3_w', 1, { x: -7, r: -8, af: 7, ab: 6, sx: 0.95, sy: 0.96 });
  P('j3_s', 3, { x: 15, r: 11, af: -9, lf: -8, sx: 1.14, sy: 0.93, w: -10 });
  P('j3_r', 2, { x: 5, r: 3 });
  P('j4_w', 5, { sy: 0.87, sx: 1.09, x: -8, r: -6, t: -6, af: 8, w: 9 });
  P('j4_c', 5, { sy: 0.84, sx: 1.11, x: -10, r: -7, t: -6, af: 10, ab: -5, w: 10 });
  P('j4_s', 6, { x: 19, r: 10, sx: 1.18, sy: 0.91, t: 6, af: -9, w: -10 });
  P('j4_r', 2, { x: 7, t: 2 });
  P('fj_w', 1, { x: -10, y: 2, r: -10, sx: 0.94, sy: 0.92, af: 7 });
  P('fj_s', 2, { x: 26, r: 20, sx: 1.24, sy: 0.86, af: -9, ab: -10, lb: 8 });
  P('fj_r', 1, { x: 10, r: 6 });
  P('wj_w', 5, { y: 5, sy: 0.84, sx: 1.14, r: 6, t: 5, af: 6 });
  P('wj_s', 2, { x: 4, y: -22, r: -24, sy: 1.16, sx: 0.9, af: -10, t: -6, w: -9 });
  P('wj_r', 4, { y: -10, r: -8, sy: 1.04 });
  P('wj2_w', 4, { y: -14, r: 10, sy: 0.92, sx: 1.08, af: 6 });
  P('wj2_s', 3, { x: 6, y: -28, r: -30, sy: 1.15, sx: 0.92, af: -10, lf: -10, w: -10 });
  P('wj2_r', 4, { y: -18, r: -10, sy: 1.04 });
  P('wj3_w', 4, { y: -24, r: -18, sy: 1.1, sx: 0.94, ab: -8, af: -8 });
  P('wj3_s', 6, { x: 10, y: -34, r: 18, sy: 1.14, sx: 0.96, ab: -10, af: -10 });
  P('sj_w', 1, { y: 4, sy: 0.88, sx: 1.08, x: -6, r: -4, t: -3 });
  P('sj_s', 3, { x: 10, y: 8, sy: 0.78, sx: 1.22, r: 14, lf: -10, af: 6 });
  P('sj_r', 5, { y: 3, sy: 0.9, sx: 1.04 });
  P('sj2_w', 5, { y: 5, sy: 0.84, sx: 1.1, x: -4, r: -6 });
  P('sj2_s', 2, { x: 14, y: 6, r: 16, sy: 0.82, sx: 1.2, af: 6 });
  P('sj3_w', 4, { x: 4, y: -18, r: -14, sy: 1.1, sx: 0.92, ab: -8, af: -8 });
  P('sj3_s', 6, { x: 10, y: 7, r: 10, sx: 1.28, sy: 0.78, t: 6 });
  // air combo (distinct horizontal -> reverse diagonal -> overhead finisher) vs steep diving slam
  P('air_w', 4, { r: -10, y: -2, af: 7, sy: 1.04 });
  P('air_s', 2, { x: 6, r: 10, sx: 1.1, sy: 0.96, af: -7, w: -7 });
  P('air2_w', 4, { r: 8, y: -4, af: 6, sy: 1.03 });
  P('air2_s', 3, { x: 8, y: -5, r: -12, sx: 1.08, sy: 1.04, lf: -8, af: -6 });
  P('air3_w', 4, { y: -10, r: -20, sy: 1.1, sx: 0.94, ab: -8, af: -8 });
  P('air3_s', 3, { x: 14, y: 4, r: 24, sx: 1.16, sy: 0.9, af: -9 });
  P('slam_w', 4, { y: -8, r: -28, sy: 1.14, sx: 0.9, af: -10, ab: -10 });
  P('slam_s', 6, { x: 14, y: 10, r: 48, sy: 0.88, sx: 1.18, af: 8 });
  // ninjutsu (U) / supers (I) — unmistakably distinct 3-way directional choreography (horizontal lunge / skyward anti-air leap / aerial-hop ground slam)
  // Neutral U / I: crouch gather -> horizontal forward lunge thrust
  P('u_w', 5, { x: -5, y: 3, r: -4, sy: 0.86, sx: 1.09, t: 4, h: 3, af: 6, ab: -5 });
  P('u_c', 6, { x: -2, y: 3, r: 7, sy: 0.88, sx: 1.08, t: 5, h: -2, af: 8, ab: -9 });
  P('u_s', 6, { x: 20, y: 0, r: 16, sx: 1.2, sy: 0.88, t: 5, h: -4, af: -8, ab: -10, lb: 8, lf: -6 });
  P('u_throw', 2, { x: 10, r: 8, t: 5, af: -8, ab: -6, sx: 1.1 });
  P('u_r', 2, { x: 6, r: 5, t: 2, af: -4 });
  // Up W+U / W+I: deep coil -> high skyward anti-air rising leap
  P('wu_w', 5, { y: 5, r: 6, sy: 0.8, sx: 1.14, t: 5, af: 6 });
  P('wu_c', 5, { y: 4, r: -8, sy: 0.84, sx: 1.1, t: -4, af: -8 });
  P('wu_s', 6, { x: 4, y: -28, r: -21, sy: 1.15, sx: 0.9, af: -10, ab: -10 });
  // Down S+U / S+I: brief aerial hop -> heavy downward ground-slam / earth-shatter crouch
  P('su_w', 5, { y: 2, sy: 0.88, sx: 1.08, t: 4, af: 6 });
  P('su_c', 4, { x: 4, y: -18, r: -12, sy: 1.08, sx: 0.94, t: -4, af: -8, ab: -8 });
  P('su_s', 6, { x: 8, y: 5, r: 12, sx: 1.22, sy: 0.82, t: 6, af: -7, ab: -10 });
  P('airu_w', 4, { r: -11, sy: 1.04, af: 6, ab: -6 });
  P('airu_c', 6, { r: -5, sy: 0.96, sx: 1.05, af: 8, ab: -9 });
  P('airu_s', 6, { r: 16, x: 14, sx: 1.18, sy: 0.88, af: -8, ab: -10, lf: -7, lb: 8 });
  // Supers (I / W+I / S+I)
  P('i_w', 5, { x: -6, y: 3, r: -5, sy: 0.84, sx: 1.11, t: 5, h: 3, af: 7, ab: -6 });
  P('i_c', 6, { x: -3, y: 3, r: 8, sy: 0.87, sx: 1.1, t: 6, h: -3, af: 9, ab: -10, lf: -5, lb: 6 });
  P('i_s', 6, { x: 24, y: 0, r: 18, sx: 1.24, sy: 0.86, t: 6, h: -5, af: -10, ab: -10, lb: 10, lf: -7 });
  P('i_h', 2, { x: 12, r: 8, t: 3, af: -6, sx: 1.06 });
  P('wi_w', 5, { y: 6, r: 7, sy: 0.78, sx: 1.16, t: 6, af: 7 });
  P('wi_c', 5, { y: 4, r: -10, sy: 0.82, sx: 1.12, t: -5, af: -9 });
  P('wi_s', 6, { x: 4, y: -34, r: -24, sy: 1.18, sx: 0.88, ab: -10, af: -10 });
  P('si_w', 5, { y: 3, sy: 0.86, sx: 1.1, t: 5, af: 7 });
  P('si_c', 4, { x: 5, y: -22, r: -14, sy: 1.1, sx: 0.92, t: -5, af: -9, ab: -9 });
  P('si_s', 6, { x: 10, y: 6, r: 14, sx: 1.24, sy: 0.8, t: 6, af: -8, ab: -10 });
  // Air Super (air I): aerial gather -> hover charge -> steep dive/bombardment release -> aerial follow-through
  P('ai_w', 4, { x: -4, y: -6, r: -14, sy: 1.08, sx: 0.94, t: -5, h: -3, af: 8, ab: -8 });
  P('ai_c', 6, { x: -2, y: -10, r: -8, sy: 0.96, sx: 1.06, t: -4, h: -2, af: 10, ab: -10 });
  P('ai_s', 6, { x: 18, y: 6, r: 28, sx: 1.24, sy: 0.86, t: 8, h: -4, af: -10, ab: -10, lf: -8, lb: 9 });
  P('ai_h', 4, { x: 10, y: 2, r: 12, sx: 1.08, sy: 0.96, t: 3, af: -6 });
  // victory poses (v12.2: 100% intact full-body cells 0/5/2/4 ONLY, ZERO cell 6 clutter, ZERO limb rotation!)
  P('v_turn', 0, { sy: 0.98, sx: 1.02 });
  P('v_crouch', 5, { sy: 0.91, sx: 1.06, y: 2 });
  P('v_rise', 4, { y: -18, sy: 1.07, sx: 0.95 });
  P('v_pose', 5, { sy: 1.03, sx: 0.99 });
  P('v_cool', 0, { sy: 1.02, sx: 0.99 });
  P('v_strike', 2, { x: 5, sx: 1.05, sy: 0.97 });
  P('v_fold', 0, { sy: 1.03, sx: 0.99 });
  P('v_float', 4, { y: -20, sy: 1.03, sx: 0.98 });
  P('v_float_b', 4, { y: -15, sy: 1.01, sx: 0.99 });
  P('v_bow', 5, { sy: 0.94, sx: 1.04, y: 1 });
  P('v_salute', 0, { sy: 1.03, sx: 0.99 });
  P('v_flex', 5, { sy: 1.04, sx: 1.02 });

  // easing
  const E = {
    lin: t => t, out: t => 1 - (1 - t) * (1 - t), in: t => t * t,
    io: t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
    sine: t => -(Math.cos(Math.PI * t) - 1) / 2,
    expo: t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t),
    back: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  };
  // timeline: [t, poseName, easeInto, fxFlags]
  const W = (t, n, e, fx) => [t, n, e || 'io', fx || ''];
  const MOVES = {
    // melee: crisp windup -> snap strike (with anime crescent smear) -> brief impact hold -> follow-through
    atk1: [W(0, 'idle_a'), W(0.16, 'j1_w', 'out'), W(0.24, 'j1_w', 'sine', 'k'), W(0.38, 'j1_s', 'back', 's'), W(0.68, 'j1_s', 'lin', 's'), W(1, 'j1_r', 'io')],
    atk2: [W(0, 'j1_r'), W(0.16, 'j2_w', 'out'), W(0.24, 'j2_w', 'sine'), W(0.38, 'j2_s', 'back', 's'), W(0.68, 'j2_s', 'lin', 's'), W(1, 'j2_r', 'io')],
    atk3: [W(0, 'j2_r'), W(0.18, 'j3_w', 'out'), W(0.26, 'j3_w', 'sine', 'k'), W(0.42, 'j3_s', 'back', 'sa'), W(0.72, 'j3_s', 'lin', 's'), W(1, 'j3_r', 'io')],
    atk4: [W(0, 'j3_r'), W(0.14, 'j4_w', 'out'), W(0.28, 'j4_c', 'sine', 'kg'), W(0.44, 'j4_s', 'expo', 'sa'), W(0.74, 'j4_s', 'lin', 'sa'), W(0.9, 'j4_r', 'io'), W(1, 'idle_a')],
    fwdAtk: [W(0, 'idle_a'), W(0.18, 'fj_w', 'out'), W(0.26, 'fj_w', 'sine', 'k'), W(0.42, 'fj_s', 'expo', 'sa'), W(0.76, 'fj_s', 'lin', 'sa'), W(1, 'fj_r', 'io')],
    upAtk: [W(0, 'idle_a'), W(0.18, 'wj_w', 'out'), W(0.25, 'wj_w', 'sine'), W(0.4, 'wj_s', 'back', 's'), W(0.74, 'wj_s', 'lin', 's'), W(1, 'wj_r', 'io')],
    upAtk2: [W(0, 'wj_r'), W(0.16, 'wj2_w', 'out'), W(0.36, 'wj2_s', 'back', 's'), W(0.74, 'wj2_s', 'lin', 's'), W(1, 'wj2_r', 'io')],
    upAtk3: [W(0, 'wj2_r'), W(0.2, 'wj3_w', 'out', 'g'), W(0.4, 'wj3_s', 'expo', 'sa'), W(0.78, 'wj3_s', 'lin', 's'), W(1, 'jump_apex', 'io')],
    downAtk: [W(0, 'idle_a'), W(0.16, 'sj_w', 'out'), W(0.36, 'sj_s', 'back', 's'), W(0.74, 'sj_s', 'lin', 's'), W(1, 'sj_r', 'io')],
    downAtk2: [W(0, 'sj_r'), W(0.16, 'sj2_w', 'out'), W(0.36, 'sj2_s', 'back', 's'), W(0.74, 'sj2_s', 'lin', 's'), W(1, 'run_1', 'io')],
    downAtk3: [W(0, 'sj2_w'), W(0.24, 'sj3_w', 'out', 'kg'), W(0.42, 'sj3_s', 'expo', 'sak'), W(0.78, 'sj3_s', 'lin', 's'), W(1, 'idle_a', 'io')],
    airAtk: [W(0, 'jump_apex'), W(0.18, 'air_w', 'out'), W(0.4, 'air_s', 'back', 's'), W(0.82, 'air_s', 'lin', 's'), W(1, 'jump_apex', 'io')],
    airAtk2: [W(0, 'air_s'), W(0.16, 'air2_w', 'out'), W(0.38, 'air2_s', 'back', 's'), W(0.84, 'air2_s', 'lin', 's'), W(1, 'jump_apex', 'io')],
    airAtk3: [W(0, 'air2_s'), W(0.2, 'air3_w', 'out', 'g'), W(0.42, 'air3_s', 'expo', 'sa'), W(0.84, 'air3_s', 'lin', 's'), W(1, 'fall', 'io')],
    airDownAtk: [W(0, 'jump_apex'), W(0.22, 'slam_w', 'out', 'k'), W(0.4, 'slam_s', 'expo', 'sa'), W(0.86, 'slam_s', 'lin', 'sa'), W(1, 'slam_s', 'lin')],
    // 4-phase specials & supers: windup (<0.26) -> charge (0.26..0.50) -> release (0.50..0.80) -> recover (0.80..1.0)
    spec: [W(0, 'idle_a'), W(0.14, 'u_w', 'out'), W(0.26, 'u_w', 'sine', 'k'), W(0.5, 'u_c', 'sine', 'kg'), W(0.62, 'u_s', 'expo', 'sag'), W(0.8, 'u_s', 'lin', 'ag'), W(0.92, 'u_r', 'io'), W(1, 'idle_a')],
    specThrow: [W(0, 'idle_a'), W(0.14, 'u_w', 'out'), W(0.26, 'u_w', 'sine'), W(0.48, 'u_c', 'sine', 'g'), W(0.6, 'u_throw', 'expo', 's'), W(0.8, 'u_throw', 'lin'), W(1, 'u_r')],
    airSpec: [W(0, 'jump_apex'), W(0.14, 'airu_w', 'out'), W(0.26, 'airu_w', 'sine', 'k'), W(0.5, 'airu_c', 'sine', 'kg'), W(0.62, 'airu_s', 'expo', 'sag'), W(0.8, 'airu_s', 'lin', 'ag'), W(1, 'fall', 'io')],
    upSpec: [W(0, 'idle_a'), W(0.14, 'wu_w', 'out'), W(0.26, 'wu_w', 'sine', 'k'), W(0.48, 'wu_c', 'sine', 'kg'), W(0.62, 'wu_s', 'expo', 'sag'), W(0.82, 'wu_s', 'lin', 'sag'), W(1, 'jump_apex', 'io')],
    subSpec: [W(0, 'idle_a'), W(0.14, 'su_w', 'out'), W(0.26, 'su_w', 'sine', 'k'), W(0.48, 'su_c', 'out', 'kg'), W(0.6, 'su_s', 'expo', 'sag'), W(0.82, 'su_s', 'lin', 'ag'), W(1, 'idle_a', 'io')],
    super: [W(0, 'idle_a'), W(0.12, 'i_w', 'out'), W(0.26, 'i_w', 'sine', 'k'), W(0.5, 'i_c', 'sine', 'kg'), W(0.6, 'i_s', 'expo', 'sag'), W(0.8, 'i_s', 'lin', 'ag'), W(0.9, 'i_h', 'io', 'g'), W(1, 'idle_a')],
    upSuper: [W(0, 'idle_a'), W(0.12, 'wi_w', 'out'), W(0.26, 'wi_w', 'sine', 'k'), W(0.48, 'wi_c', 'sine', 'kg'), W(0.6, 'wi_s', 'expo', 'sag'), W(0.82, 'wi_s', 'lin', 'sag'), W(1, 'jump_apex', 'io')],
    downSuper: [W(0, 'idle_a'), W(0.12, 'si_w', 'out'), W(0.26, 'si_w', 'sine', 'k'), W(0.48, 'si_c', 'out', 'kg'), W(0.6, 'si_s', 'expo', 'sag'), W(0.82, 'si_s', 'lin', 'ag'), W(1, 'idle_a', 'io')],
    airSuper: [W(0, 'jump_apex'), W(0.12, 'ai_w', 'out'), W(0.26, 'ai_w', 'sine', 'k'), W(0.48, 'ai_c', 'sine', 'kg'), W(0.6, 'ai_s', 'expo', 'sag'), W(0.84, 'ai_s', 'lin', 'sag'), W(0.93, 'ai_h', 'io', 'g'), W(1, 'fall', 'io')],
    awaken: [W(0, 'idle_a'), W(0.25, 'aw_crouch', 'out', 'k'), W(0.55, 'aw_crouch', 'sine', 'kg'), W(0.7, 'aw_burst', 'expo', 'ag'), W(0.85, 'aw_burst', 'lin', 'g'), W(1, 'aw_hold', 'io', 'g')],
    hurt: [W(0, 'hurt_a'), W(0.35, 'hurt_a', 'lin', 'k'), W(1, 'hurt_b', 'out')],
    knockdown: [W(0, 'kd_fly'), W(0.3, 'kd_ground', 'in'), W(0.36, 'kd_ground', 'lin', 'k'), W(0.82, 'kd_ground', 'lin'), W(1, 'kd_rise', 'out')],
    dash: [W(0, 'dash_in'), W(0.22, 'dash_mid', 'expo', 'a'), W(0.82, 'dash_mid', 'lin', 'a'), W(1, 'dash_out', 'io')],
    airdash: [W(0, 'jump_apex'), W(0.18, 'airdash', 'expo', 'a'), W(0.85, 'airdash', 'lin', 'a'), W(1, 'fall', 'io')],
  };
  const LOOPS = {   // [periodFrames, [pose...]] sampled cyclically with sine easing
    idle: [96, ['idle_a', 'idle_b', 'idle_a', 'idle_c']],
    walk: [28, ['run_1', 'run_2', 'run_3', 'run_4', 'run_5', 'run_6', 'run_7', 'run_8']],
    guard: [40, ['guard', 'guard']],
    charge: [18, ['charge_a', 'charge_b']],
    guardBreak: [34, ['gb_a', 'gb_c', 'gb_b', 'gb_c']],
  };

  // Canon victory pose variants + 96-form profile wiring (v12.2: zero afterimages, zero cell-6 clutter, crisp heroic settle)
  const VIC_VARIANTS = {
    hype: [W(0, 'idle_a'), W(0.14, 'v_crouch', 'out'), W(0.32, 'v_rise', 'expo'), W(0.48, 'v_rise', 'sine'), W(0.64, 'v_crouch', 'in'), W(0.82, 'v_pose', 'back', 'g'), W(1, 'v_pose', 'lin', 'g')],
    blade_cool: [W(0, 'idle_a'), W(0.18, 'v_turn', 'io'), W(0.36, 'v_crouch', 'out'), W(0.56, 'v_strike', 'expo'), W(0.74, 'v_strike', 'lin'), W(0.9, 'v_cool', 'io', 'g'), W(1, 'v_cool', 'lin', 'g')],
    stoic_fold: [W(0, 'idle_a'), W(0.22, 'v_crouch', 'io'), W(0.52, 'v_fold', 'out', 'g'), W(0.8, 'v_fold', 'sine', 'g'), W(1, 'v_fold', 'lin', 'g')],
    celestial_float: [W(0, 'idle_a'), W(0.2, 'v_crouch', 'out'), W(0.46, 'v_float', 'expo', 'g'), W(0.74, 'v_float_b', 'sine', 'g'), W(1, 'v_float', 'sine', 'g')],
    martial_salute: [W(0, 'idle_a'), W(0.2, 'v_bow', 'out'), W(0.46, 'v_bow', 'sine'), W(0.72, 'v_salute', 'back', 'g'), W(1, 'v_salute', 'lin', 'g')],
    casual_rogue: [W(0, 'idle_a'), W(0.18, 'v_turn', 'io'), W(0.42, 'v_crouch', 'out'), W(0.66, 'v_flex', 'back', 'g'), W(0.86, 'v_cool', 'io', 'g'), W(1, 'v_cool', 'lin', 'g')],
    // legacy aliases
    cool: [W(0, 'idle_a'), W(0.2, 'v_turn', 'io'), W(0.42, 'v_crouch', 'io'), W(0.62, 'v_strike', 'back'), W(0.8, 'v_strike', 'lin'), W(1, 'v_cool', 'io', 'g')],
    jutsu: [W(0, 'idle_a'), W(0.18, 'v_crouch', 'out'), W(0.4, 'v_bow', 'sine', 'g'), W(0.58, 'v_pose', 'expo', 'g'), W(0.8, 'v_pose', 'lin', 'g'), W(1, 'v_cool', 'io', 'g')],
  };
  const VIC_CALLOUT_MAP = {
    vic_believe_it: 'hype', vic_youth_burn: 'hype', vic_youth_salute: 'hype', vic_wolf_howl: 'hype',
    vic_feast_time: 'hype', vic_first_laugh: 'hype', vic_fool_ya_fool: 'hype', vic_new_gen: 'hype',
    vic_future_hokage: 'hype', vic_thunder_flex: 'casual_rogue', vic_toad_sage: 'casual_rogue',
    vic_hmph_blade: 'blade_cool', vic_mist_cold: 'blade_cool', vic_shark_grin: 'blade_cool',
    vic_jashin_laugh: 'blade_cool', vic_king_guard: 'blade_cool', vic_bone_stoic: 'blade_cool',
    vic_bullseye: 'blade_cool', vic_wind_smirk: 'blade_cool', vic_third_wise: 'blade_cool',
    vic_yellow_flash: 'blade_cool',
    vic_crow_quiet: 'stoic_fold', vic_dance_more: 'stoic_fold', vic_second_stern: 'stoic_fold',
    vic_sand_still: 'stoic_fold', vic_hokage_smirk: 'stoic_fold', vic_wood_calm: 'stoic_fold',
    vic_calm_logic: 'stoic_fold', vic_bounty_cold: 'stoic_fold', vic_eternal_art: 'stoic_fold',
    vic_kamui_void: 'stoic_fold', vic_karma_cool: 'stoic_fold',
    vic_know_pain: 'celestial_float', vic_celestial: 'celestial_float',
    vic_fence_sitter: 'celestial_float', vic_paper_angel: 'celestial_float',
    vic_gentle_bow: 'martial_salute', vic_shannaro: 'martial_salute', vic_bloom_grace: 'martial_salute',
    vic_ice_serene: 'martial_salute', vic_melt_smile: 'martial_salute', vic_sun_smile: 'martial_salute',
    vic_ink_smile: 'martial_salute',
    vic_copy_casual: 'casual_rogue', vic_what_a_drag: 'casual_rogue', vic_serpent_hiss: 'casual_rogue',
    vic_sage_smirk: 'casual_rogue', vic_art_bang: 'casual_rogue', vic_puppet_bow: 'casual_rogue',
  };
  const VIC_FALLBACK_FORM = {
    naruto_kid: 'hype', kurama_naruto: 'hype', naruto: 'hype', kcm_naruto: 'hype', sage_naruto: 'hype',
    sixtails_naruto: 'hype', sixpaths_naruto: 'hype', hokage_naruto: 'hype', baryon: 'hype',
    guy: 'hype', guy_gate8: 'hype', rocklee: 'hype', gate6_lee: 'hype', rocklee_kid: 'hype',
    kiba: 'hype', kiba_kid: 'hype', choji: 'hype', choji_kid: 'hype', killerbee: 'hype',
    hashirama: 'hype', sage_hashirama: 'hype', ashura: 'hype', boruto: 'hype', karma_boruto: 'hype', sarada: 'hype',
    sasuke_kid: 'blade_cool', cm2_sasuke: 'blade_cool', sasuke: 'blade_cool', taka_sasuke: 'blade_cool',
    rinne_sasuke: 'blade_cool', adult_sasuke: 'blade_cool', indra: 'blade_cool',
    suigetsu: 'blade_cool', zabuza: 'blade_cool', kisame: 'blade_cool', hidan: 'blade_cool',
    asuma: 'blade_cool', kimimaro: 'blade_cool', tenten: 'blade_cool', tenten_kid: 'blade_cool',
    temari: 'blade_cool', hiruzen: 'blade_cool', minato: 'blade_cool', edo_minato: 'blade_cool',
    itachi: 'stoic_fold', edo_itachi: 'stoic_fold', shisui: 'stoic_fold', madara: 'stoic_fold',
    valley_madara: 'stoic_fold', juubidara: 'stoic_fold', tobirama: 'stoic_fold', gaara: 'stoic_fold',
    gaara_kid: 'stoic_fold', tsunade: 'stoic_fold', yamato: 'stoic_fold', shino: 'stoic_fold',
    shino_kid: 'stoic_fold', kakuzu: 'stoic_fold', sasori: 'stoic_fold', obito: 'stoic_fold',
    obito_kid: 'stoic_fold', war_obito: 'stoic_fold', juubito: 'stoic_fold', kawaki: 'stoic_fold',
    pain: 'celestial_float', edo_nagato: 'celestial_float', kaguya: 'celestial_float', toneri: 'celestial_float',
    momoshiki: 'celestial_float', isshiki: 'celestial_float', onoki: 'celestial_float', konan: 'celestial_float',
    hinata: 'martial_salute', hinata_kid: 'martial_salute', neji: 'martial_salute', neji_kid: 'martial_salute',
    sakura: 'martial_salute', sakura_kid: 'martial_salute', ino: 'martial_salute', ino_kid: 'martial_salute',
    haku: 'martial_salute', mei: 'martial_salute', mitsuki: 'martial_salute', sai: 'martial_salute',
    kakashi: 'casual_rogue', dms_kakashi: 'casual_rogue', anbu_kakashi: 'casual_rogue', kakashi_kid: 'casual_rogue',
    shikamaru: 'casual_rogue', shikamaru_kid: 'casual_rogue', jiraiya: 'casual_rogue', orochimaru: 'casual_rogue',
    kabuto: 'casual_rogue', deidara: 'casual_rogue', kankuro: 'casual_rogue', raikage: 'casual_rogue',
  };
  window.V12_VICTORY_POSE = window.V12_VICTORY_POSE || { variants: VIC_VARIANTS, byForm: {} };
  if (!window.V12_VICTORY_POSE.variants) window.V12_VICTORY_POSE.variants = VIC_VARIANTS;
  else Object.assign(window.V12_VICTORY_POSE.variants, VIC_VARIANTS);
  if (!window.V12_VICTORY_POSE.byForm) window.V12_VICTORY_POSE.byForm = {};

  function resolveVictoryVariant(id) {
    const V = window.V12_VICTORY_POSE;
    if (V.byForm && V.byForm[id] && V.variants[V.byForm[id]]) return V.byForm[id];
    const vp = window.V12_VICTORY_PROFILES && window.V12_VICTORY_PROFILES[id];
    if (vp) {
      const baseCallout = String(vp.calloutId || '').replace(/_awk$/, '');
      let v = VIC_CALLOUT_MAP[baseCallout];
      if (!v && vp.pose) {
        const ps = vp.pose.toLowerCase();
        if (ps.indexOf('hover') >= 0 || ps.indexOf('float') >= 0) v = 'celestial_float';
        else if (ps.indexOf('blade') >= 0 || ps.indexOf('kusanagi') >= 0 || ps.indexOf('scythe') >= 0 || ps.indexOf('sword') >= 0 || ps.indexOf('fan') >= 0 || ps.indexOf('staff') >= 0) v = 'blade_cool';
        else if (ps.indexOf('fold') >= 0 || ps.indexOf('stoic') >= 0 || ps.indexOf('arms') >= 0) v = 'stoic_fold';
        else if (ps.indexOf('bow') >= 0 || ps.indexOf('gentle') >= 0 || ps.indexOf('petal') >= 0 || ps.indexOf('smile') >= 0) v = 'martial_salute';
        else if (ps.indexOf('thumbs-up') >= 0 || ps.indexOf('grin') >= 0 || ps.indexOf('fist') >= 0) v = 'hype';
        else v = 'casual_rogue';
      }
      if (v) { V.byForm[id] = v; return v; }
    }
    if (VIC_FALLBACK_FORM[id]) { V.byForm[id] = VIC_FALLBACK_FORM[id]; return VIC_FALLBACK_FORM[id]; }
    return ['hype', 'blade_cool', 'stoic_fold'][hashStr(id) % 3];
  }
  // Eagerly wire any already-loaded V12_VICTORY_PROFILES
  if (window.V12_VICTORY_PROFILES) {
    for (const fid in window.V12_VICTORY_PROFILES) resolveVictoryVariant(fid);
  } else {
    for (const fid in VIC_FALLBACK_FORM) {
      if (!window.V12_VICTORY_POSE.byForm[fid]) window.V12_VICTORY_POSE.byForm[fid] = VIC_FALLBACK_FORM[fid];
    }
  }

  // Per-form anime smear arc style & palette (tailored across all 96 forms)
  // style: 'blade' (sleek wide razor slash), 'taijutsu' (bold punch/kick crescent), 'chakra_palm' (twin energy wave)
  const FORM_STYLE = {};
  function regStyle(ids, style, col, core, ink) {
    for (let i = 0; i < ids.length; i++) FORM_STYLE[ids[i]] = { style, col, core, ink };
  }
  regStyle(['naruto_kid'], 'taijutsu', '#ff7a18', '#fff3c4', '#1e1b2e');
  regStyle(['naruto'], 'taijutsu', '#f97316', '#e0f7ff', '#1e1b2e');
  regStyle(['sage_naruto'], 'taijutsu', '#ea580c', '#fef08a', '#2d1115');
  regStyle(['kcm_naruto', 'kurama_naruto', 'hokage_naruto'], 'taijutsu', '#facc15', '#ffffff', '#7c2d12');
  regStyle(['sixtails_naruto'], 'taijutsu', '#dc2626', '#fed7aa', '#180608');
  regStyle(['sixpaths_naruto'], 'chakra_palm', '#fbbf24', '#ffffff', '#111827');
  regStyle(['baryon'], 'taijutsu', '#ef4444', '#fef08a', '#2a0808');
  regStyle(['sasuke_kid'], 'taijutsu', '#38bdf8', '#f0f9ff', '#0f172a');
  regStyle(['cm2_sasuke'], 'taijutsu', '#7c3aed', '#e9d5ff', '#140826');
  regStyle(['sasuke'], 'blade', '#38bdf8', '#ffffff', '#0c1e3d');
  regStyle(['taka_sasuke'], 'blade', '#a855f7', '#e0f2fe', '#1e0b2e');
  regStyle(['rinne_sasuke', 'adult_sasuke'], 'blade', '#9333ea', '#cffafe', '#120824');
  regStyle(['tobirama'], 'blade', '#0ea5e9', '#fef08a', '#082f49');
  regStyle(['zabuza', 'suigetsu'], 'blade', '#67e8f9', '#f8fafc', '#0f293a');
  regStyle(['kisame'], 'blade', '#0284c7', '#bae6fd', '#082032');
  regStyle(['killerbee'], 'blade', '#eab308', '#fef9c3', '#1c1917');
  regStyle(['itachi', 'edo_itachi'], 'blade', '#ef4444', '#fecaca', '#18080b');
  regStyle(['shisui'], 'blade', '#22c55e', '#dcfce7', '#052e16');
  regStyle(['kakashi', 'anbu_kakashi', 'kakashi_kid'], 'blade', '#38bdf8', '#e0f2fe', '#0f172a');
  regStyle(['dms_kakashi'], 'blade', '#22d3ee', '#ffffff', '#083344');
  regStyle(['minato', 'edo_minato'], 'blade', '#facc15', '#ffffff', '#422006');
  regStyle(['asuma'], 'blade', '#34d399', '#ecfdf5', '#064e3b');
  regStyle(['hidan'], 'blade', '#b91c1c', '#fca5a5', '#1c0505');
  regStyle(['kimimaro'], 'blade', '#e2e8f0', '#ffffff', '#1e293b');
  regStyle(['indra'], 'blade', '#8b5cf6', '#ede9fe', '#1e1b4b');
  regStyle(['tenten', 'tenten_kid'], 'blade', '#f43f5e', '#ffe4e6', '#2d0a16');
  regStyle(['boruto'], 'blade', '#38bdf8', '#f0f9ff', '#0f172a');
  regStyle(['karma_boruto'], 'blade', '#2563eb', '#bae6fd', '#0b1120');
  regStyle(['hiruzen'], 'blade', '#f59e0b', '#fef3c7', '#291506');
  regStyle(['rocklee', 'rocklee_kid', 'guy'], 'taijutsu', '#22c55e', '#dcfce7', '#052e16');
  regStyle(['gate6_lee'], 'taijutsu', '#10b981', '#a7f3d0', '#022c22');
  regStyle(['guy_gate8'], 'taijutsu', '#dc2626', '#fef08a', '#2a0404');
  regStyle(['sakura', 'sakura_kid'], 'taijutsu', '#f472b6', '#fce7f3', '#3b0724');
  regStyle(['tsunade'], 'taijutsu', '#10b981', '#fef08a', '#064e3b');
  regStyle(['raikage'], 'taijutsu', '#38bdf8', '#fef9c3', '#0c2440');
  regStyle(['kiba', 'kiba_kid'], 'taijutsu', '#d97706', '#fef3c7', '#291506');
  regStyle(['choji', 'choji_kid'], 'taijutsu', '#ec4899', '#fce7f3', '#3b0724');
  regStyle(['hashirama', 'sage_hashirama', 'ashura'], 'taijutsu', '#16a34a', '#fef08a', '#142911');
  regStyle(['jiraiya'], 'taijutsu', '#f97316', '#fef08a', '#2d1108');
  regStyle(['sarada'], 'taijutsu', '#ef4444', '#fee2e2', '#2a0808');
  regStyle(['kawaki'], 'taijutsu', '#f43f5e', '#fecdd3', '#1c0710');
  regStyle(['hinata', 'hinata_kid', 'neji', 'neji_kid'], 'chakra_palm', '#60a5fa', '#f0f9ff', '#1e1b4b');
  regStyle(['gaara', 'gaara_kid'], 'chakra_palm', '#d97706', '#fef3c7', '#3b1f06');
  regStyle(['madara', 'valley_madara'], 'chakra_palm', '#6366f1', '#e0e7ff', '#1e1b4b');
  regStyle(['juubidara'], 'chakra_palm', '#a855f7', '#ffffff', '#1a0b2e');
  regStyle(['obito', 'obito_kid', 'war_obito'], 'chakra_palm', '#f97316', '#ffedd5', '#1c0f0a');
  regStyle(['juubito'], 'chakra_palm', '#e2e8f0', '#ffffff', '#18181b');
  regStyle(['pain', 'edo_nagato'], 'chakra_palm', '#a78bfa', '#f5f3ff', '#1e1038');
  regStyle(['kaguya', 'toneri', 'momoshiki', 'isshiki'], 'chakra_palm', '#38bdf8', '#ffffff', '#1e1b4b');
  regStyle(['deidara'], 'chakra_palm', '#fbbf24', '#fef9c3', '#3b1f06');
  regStyle(['konan'], 'chakra_palm', '#f8fafc', '#ffffff', '#334155');
  regStyle(['temari'], 'chakra_palm', '#a3e635', '#ecfccb', '#1a2e05');
  regStyle(['kankuro', 'sasori'], 'chakra_palm', '#c084fc', '#f3e8ff', '#2e1065');
  regStyle(['orochimaru', 'kabuto'], 'chakra_palm', '#a855f7', '#e9d5ff', '#1e0b2e');
  regStyle(['yamato'], 'chakra_palm', '#22c55e', '#dcfce7', '#064e3b');
  regStyle(['haku'], 'chakra_palm', '#67e8f9', '#ffffff', '#083344');
  regStyle(['mei'], 'chakra_palm', '#fb7185', '#ffe4e6', '#3b0724');
  regStyle(['onoki'], 'chakra_palm', '#f8fafc', '#ffffff', '#422006');
  regStyle(['shikamaru', 'shikamaru_kid'], 'chakra_palm', '#475569', '#cbd5e1', '#020617');
  regStyle(['ino', 'ino_kid'], 'chakra_palm', '#e879f9', '#fae8ff', '#3b0764');
  regStyle(['shino', 'shino_kid'], 'chakra_palm', '#64748b', '#e2e8f0', '#0f172a');
  regStyle(['sai'], 'chakra_palm', '#334155', '#f1f5f9', '#020617');
  regStyle(['kakuzu'], 'chakra_palm', '#dc2626', '#fecaca', '#180608');
  regStyle(['mitsuki'], 'chakra_palm', '#2dd4bf', '#ccfbf1', '#042f2e');

  // Melee smear arc descriptors: [startDeg, endDeg, radius, thickness, oy, ox, dir]
  const MELEE_ARCS = {
    atk1: [-72, 54, 46, 14, -52, 8, 1],
    atk2: [68, -60, 48, 15, -54, 10, -1],
    atk3: [-96, 70, 54, 17, -52, 12, 1],
    atk4: [-122, 86, 64, 21, -56, 14, 1],
    fwdAtk: [-52, 48, 60, 19, -48, 22, 1],
    upAtk: [82, -118, 56, 17, -70, 10, -1],
    upAtk2: [90, -135, 60, 18, -80, 10, -1],
    upAtk3: [-115, 78, 66, 21, -86, 14, 1],
    downAtk: [-12, 82, 54, 15, -18, 16, 1],
    downAtk2: [76, -24, 54, 16, -26, 16, -1],
    downAtk3: [-128, 88, 64, 20, -24, 16, 1],
    airAtk: [-72, 56, 48, 14, -52, 10, 1],
    airAtk2: [74, -76, 52, 15, -58, 10, -1],
    airAtk3: [-128, 92, 62, 20, -54, 14, 1],
    airDownAtk: [-148, 104, 68, 22, -40, 14, 1],
  };
  // Directional special/super crescent smear arcs (active during release phase p: 0.48..0.86)
  const SPECIAL_ARCS = {
    upSpec: [70, -118, 60, 18, -76, 8, -1],
    upSuper: [74, -126, 70, 22, -84, 10, -1],
    subSpec: [-120, 88, 56, 18, -32, 12, 1],
    downSuper: [-132, 96, 66, 22, -34, 14, 1],
    airSuper: [-144, 102, 72, 24, -44, 14, 1],
  };

  // Clone / summon super users (trigger anime smoke puff on super/subSpec entry)
  const SMOKE_SUPER_FORMS = {
    naruto_kid: 1, naruto: 1, sage_naruto: 1, kcm_naruto: 1, kurama_naruto: 1, sixtails_naruto: 1,
    sixpaths_naruto: 1, hokage_naruto: 1, baryon: 1, boruto: 1, karma_boruto: 1,
    jiraiya: 1, tsunade: 1, orochimaru: 1, kakashi: 1, anbu_kakashi: 1, dms_kakashi: 1,
    itachi: 1, edo_itachi: 1, shisui: 1, kiba: 1, kiba_kid: 1, kankuro: 1, sasori: 1,
    hashirama: 1, sage_hashirama: 1, tobirama: 1, hiruzen: 1, pain: 1, edo_nagato: 1,
    minato: 1, edo_minato: 1, konan: 1, obito: 1, war_obito: 1,
  };
  const SMOKE_KIND_RE = /clone|summon|shadow|toad|snake|slug|puppet|crow|kage|wood|dog|beast|reaper|kamui|ftg|raijin/i;

  // Canon age & stature visual scale table (v12.4: visual-only around feet origin, zero hitbox impact)
  // Covers all 96 rig forms + danzo / danzo_izanagi
  const FORM_SCALE = {
    // Part-1 Kids (0.81 - 0.85)
    naruto_kid: 0.82, sasuke_kid: 0.83, sakura_kid: 0.81, kakashi_kid: 0.82, obito_kid: 0.82,
    hinata_kid: 0.81, ino_kid: 0.82, kiba_kid: 0.83, shino_kid: 0.84, shikamaru_kid: 0.83,
    choji_kid: 0.85, rocklee_kid: 0.82, neji_kid: 0.84, tenten_kid: 0.82, gaara_kid: 0.82,
    // New Gen / Young Teens (0.86 - 0.88)
    boruto: 0.86, karma_boruto: 0.87, sarada: 0.86, mitsuki: 0.87, kawaki: 0.88,
    // Shippuden Teens (0.95 - 0.98, choji 1.04)
    naruto: 0.96, sage_naruto: 0.96, kcm_naruto: 0.97, sixpaths_naruto: 0.98,
    sasuke: 0.96, taka_sasuke: 0.97, cm2_sasuke: 0.98,
    sakura: 0.95, hinata: 0.95, ino: 0.95, tenten: 0.95, kiba: 0.96, shino: 0.98,
    shikamaru: 0.97, choji: 1.04, rocklee: 0.97, gate6_lee: 0.98, neji: 0.97, sai: 0.97,
    gaara: 0.96, temari: 0.96, kankuro: 0.97, suigetsu: 0.98, haku: 0.95, kimimaro: 0.97,
    // Standard Adults & Short Elders (1.00 - 1.03; onoki 0.78, hiruzen 0.94)
    onoki: 0.78, hiruzen: 0.94,
    hokage_naruto: 1.02, adult_sasuke: 1.02, rinne_sasuke: 1.01,
    kakashi: 1.01, anbu_kakashi: 1.00, dms_kakashi: 1.02,
    guy: 1.03, guy_gate8: 1.03, asuma: 1.03, yamato: 1.01, tsunade: 1.00,
    minato: 1.01, edo_minato: 1.01, itachi: 1.01, edo_itachi: 1.01, shisui: 1.00,
    kabuto: 1.00, mei: 1.00, konan: 1.00, deidara: 1.00, hidan: 1.02, sasori: 1.00,
    obito: 1.01, war_obito: 1.02, pain: 1.02, edo_nagato: 1.02, toneri: 1.01,
    danzo: 1.00, danzo_izanagi: 1.02,
    // Tall / Imposing Adults, Bosses & Tailed-Beast Forms (1.06 - 1.12)
    kurama_naruto: 1.06, sixtails_naruto: 1.06, baryon: 1.06,
    orochimaru: 1.06, tobirama: 1.07, hashirama: 1.08, sage_hashirama: 1.09,
    jiraiya: 1.08, zabuza: 1.08, kakuzu: 1.08, killerbee: 1.09,
    madara: 1.07, valley_madara: 1.08, juubidara: 1.09, juubito: 1.08,
    kaguya: 1.08, indra: 1.07, ashura: 1.07, momoshiki: 1.08,
    isshiki: 1.10, kisame: 1.10, raikage: 1.12,
  };
  const BASE_FORM_H = 114;
  function formScaleOf(id, form) {
    const target = FORM_SCALE[id] || 1;
    if (!form || !form.cells || !form.cells[0]) return target;
    const c0 = form.cells[0];
    const top = c0.j && c0.j._top != null ? -c0.j._top : 0;
    if (top <= 0) return target;
    const rawH = top * form.ds;
    const norm = Math.max(0.92, Math.min(1.08, BASE_FORM_H / rawH));
    return target * norm;
  }

  A.POSES = POSES; A.MOVES = MOVES; A.LOOPS = LOOPS; A.FORM_STYLE = FORM_STYLE; A.FORM_SCALE = FORM_SCALE;
  A.getFormScale = function (id) { return formScaleOf(id, RIG && RIG.forms && RIG.forms[id]); };
  const THROW_KINDS = ['kunai3', 'paper', 'clay', 'rod3', 'ashbone', 'arrow'];

  function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function victoryTimeline(id) {
    const V = window.V12_VICTORY_POSE;
    const k = resolveVictoryVariant(id);
    return (V.variants && V.variants[k]) || VIC_VARIANTS.hype;
  }

  // ------------------------------------------------------- pose evaluation
  const TMP = { a: null, b: null, k: 0, fx: '', seg: 0 };
  function lerpPose(a, b, k, out) {
    for (const key in Z) out[key] = a[key] + (b[key] - a[key]) * k;
    out.c = a.c; return out;
  }
  // returns {pa, pb, e, cf:1, c(active cell), fx, lt, p} — ZERO cell-to-cell crossfade (no ghosting!)
  function sampleTimeline(tl, p, segFramesTotal) {
    p = Math.max(0, Math.min(1, p));
    let i = 1; while (i < tl.length - 1 && tl[i][0] < p) i++;
    const k0 = tl[i - 1], k1 = tl[i];
    const span = Math.max(1e-4, k1[0] - k0[0]);
    const lt = Math.max(0, Math.min(1, (p - k0[0]) / span));
    const e = (E[k1[2]] || E.io)(lt);
    const pa = POSES[k0[1]] || POSES.idle_a, pb = POSES[k1[1]] || POSES.idle_a;
    // Crisp single-cell snap (classic GBA/DS/BvN fighter feel — NEVER blend two cells semi-transparently)
    const c = (pa.c === pb.c || lt >= 0.25) ? pb.c : pa.c;
    return { pa, pb, e, cf: 1, c, fx: k1[3] || '', lt, p };
  }
  function sampleLoop(loop, tick) {
    const per = loop[0], arr = loop[1];
    const ph = ((tick % per) + per) % per / per * arr.length;
    const i = Math.floor(ph), lt = ph - i;
    const pa = POSES[arr[i % arr.length]], pb = POSES[arr[(i + 1) % arr.length]];
    const c = (pa.c === pb.c || lt >= 0.5) ? pb.c : pa.c;
    return { pa, pb, e: E.sine(lt), cf: 1, c, fx: '', lt, p: (ph / arr.length) };
  }

  // Resolve fighter state -> sample
  function fighterSample(f, sub) {
    const st = f.state || 'idle';
    const dur = f.stateDur > 0 ? f.stateDur : 0;
    const p = dur ? Math.max(0, Math.min(1, 1 - (f.stateTimer - sub) / dur)) : 0;
    const tick = (f.animTick || 0) + sub;
    if (st === 'jump' || st === 'fall') {
      if (f.fastFall) return { pa: POSES.fastfall, pb: POSES.fastfall, e: 1, cf: 1, c: POSES.fastfall.c, fx: 'a', lt: 1, p: 1 };
      const vy = f.vy || 0;
      if (vy < -3) { const k = Math.min(1, (-vy - 3) / 8); return { pa: POSES.jump_apex, pb: POSES.jump_up, e: k, cf: 1, c: POSES.jump_up.c, fx: '', lt: k, p: k }; }
      const k = Math.max(0, Math.min(1, (vy + 3) / 9));
      return { pa: POSES.jump_apex, pb: POSES.fall, e: E.io(k), cf: 1, c: POSES.fall.c, fx: '', lt: k, p: k };
    }
    if (st === 'dash' && f.airDash) return sampleTimeline(MOVES.airdash, p, dur);
    if (st === 'victory') return sampleTimeline(victoryTimeline(f.def ? (f.def.awakenSpriteId && f.awakened ? f.def.awakenSpriteId : f.def.id) : 'x'), dur ? p : 1, dur || 120);
    if (st === 'spec' && f.def && THROW_KINDS.includes(f.def.uKind)) return sampleTimeline(MOVES.specThrow, p, dur);
    if (st === 'knockdown') {
      const kdDur = Math.max(dur || 38, f.stateTimer || 38);
      let kp = Math.max(0, Math.min(1, 1 - ((f.stateTimer || 0) - sub) / kdDur));
      if (f.hp != null && f.hp <= 0) kp = Math.min(kp, 0.78);
      return sampleTimeline(MOVES.knockdown, kp, kdDur);
    }
    if (MOVES[st]) return sampleTimeline(MOVES[st], p, dur || 30);
    if (LOOPS[st]) {
      if (st === 'guard' && f.guardHitT > 0) return { pa: POSES.guard_hit, pb: POSES.guard, e: 1 - f.guardHitT, cf: 1, c: POSES.guard_hit.c, fx: 'k', lt: 0, p: 0 };
      return sampleLoop(LOOPS[st], tick);
    }
    return sampleLoop(LOOPS.idle, tick);
  }

  // ------------------------------------------------------------- rendering
  const ORDER = ['arm_back', 'leg_back', 'acc', 'leg_front', 'torso', 'head', 'weapon', 'arm_front'];
  function rot(px, py, cx, cy, a) { // rotate point around pivot
    if (!a) return [px, py];
    const s = Math.sin(a), c = Math.cos(a), dx = px - cx, dy = py - cy;
    return [cx + dx * c - dy * s, cy + dx * s + dy * c];
  }
  function J(cell, name, fb) { const v = cell.j[name]; return v || fb || [0, -60]; }
  // build transform chain for a part as list of [pivotX,pivotY,angleRad]
  function chain(cell, part, P, lag) {
    const hip = J(cell, 'hip');
    const T = [hip[0], hip[1], P.t * D2R];
    switch (part) {
      case 'leg_back': { const h = J(cell, 'hip_back', hip); return [[h[0], h[1], P.lb * D2R]]; }
      case 'leg_front': { const h = J(cell, 'hip_front', hip); return [[h[0], h[1], P.lf * D2R]]; }
      case 'torso': return [T];
      case 'head': { const n = J(cell, 'neck'); return [T, [n[0], n[1], P.h * D2R]]; }
      case 'arm_back': { const s = J(cell, 'shoulder_back'); return [T, [s[0], s[1], P.ab * D2R]]; }
      case 'arm_front': { const s = J(cell, 'shoulder_front'); return [T, [s[0], s[1], P.af * D2R]]; }
      case 'weapon': { const s = J(cell, 'shoulder_front'), hd = J(cell, 'hand_front', s); return [T, [s[0], s[1], P.af * D2R], [hd[0], hd[1], P.w * D2R]]; }
      case 'acc': { const n = J(cell, 'neck'); return [T, [n[0], n[1], lag || 0]]; }
    }
    return [T];
  }
  function applyChain(ctx, ch) {
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i]; if (!c[2]) continue;
      ctx.translate(c[0], c[1]); ctx.rotate(c[2]); ctx.translate(-c[0], -c[1]);
    }
  }
  function pointThrough(pt, ch) { // apply chain to point (inner-most first)
    let p = pt;
    for (let i = ch.length - 1; i >= 0; i--) p = rot(p[0], p[1], ch[i][0], ch[i][1], ch[i][2]);
    return p;
  }
  const ZERO_PARTS = { c: 0, x: 0, y: 0, r: 0, sx: 1, sy: 1, t: 0, h: 0, ab: 0, af: 0, lb: 0, lf: 0, w: 0 };
  function drawCell(ctx, img, cell, P, alpha, lag, intact) {
    if (alpha <= 0.003) return;
    const ga = ctx.globalAlpha; ctx.globalAlpha = ga * alpha;
    // Prefer intact full-body cell (100% tear-free, 0 limb seams, 1 drawImage call!)
    if (cell.full) {
      const f = cell.full;
      ctx.drawImage(img, f[0], f[1], f[2], f[3], f[4], f[5], f[2], f[3]);
      ctx.globalAlpha = ga;
      return;
    }
    const useP = intact ? ZERO_PARTS : P;
    const useLag = intact ? 0 : lag;
    for (let i = 0; i < ORDER.length; i++) {
      const part = ORDER[i], r = cell.parts[part];
      if (!r) continue;
      const ch = chain(cell, part, useP, useLag);
      ctx.save(); applyChain(ctx, ch);
      ctx.drawImage(img, r[0], r[1], r[2], r[3], r[4], r[5], r[2], r[3]);
      ctx.restore();
    }
    ctx.globalAlpha = ga;
  }
  function activeCellIndex(s) {
    return s.c != null ? s.c : (s.cf >= 0.5 ? s.pb.c : s.pa.c);
  }
  function renderSample(ctx, id, form, img, s, P, opts) {
    // Draw ONLY the single active cell cleanly — ZERO double-image crossfading!
    const cell = form.cells[activeCellIndex(s)] || form.cells[0];
    drawCell(ctx, img, cell, P, 1, (opts && opts.lag) || 0, !!(opts && opts.intact));
  }
  function blended(s, out) {
    lerpPose(s.pa, s.pb, s.e, out); out.c = activeCellIndex(s); return out;
  }
  function rootTransform(ctx, P, ds, scale, facing, extraRot) {
    ctx.scale(facing, 1);
    ctx.translate(P.x * scale, P.y * scale);
    ctx.rotate((P.r + (extraRot || 0)) * D2R);
    ctx.scale(P.sx * ds * scale, P.sy * ds * scale);
  }

  // per-fighter memory
  function mem(f) {
    let m = f.__v12;
    if (!m) {
      m = f.__v12 = { st: null, timer: -1, tick: -1, lastDur: -1, maxP: 0, tChange: now(), trail: [], lastP: null, land: 0, holdFrames: 0, holdCell: -1, prevState: '', rim: null, lag: 0, last: null, entered: false };
    }
    return m;
  }
  function subframe(m, f) {
    const t = now();
    m.entered = false;
    if (f.state !== m.st || f.stateTimer !== m.timer || f.animTick !== m.tick) {
      const curDur = f.stateDur > 0 ? f.stateDur : 0;
      if (f.state !== m.st) {
        if ((m.st === 'fall' || m.st === 'jump' || m.st === 'airDownAtk' || m.st === 'airSpec' || m.st === 'airSuper') && (f.state === 'idle' || f.state === 'walk')) m.land = 9;
        // Brief visual follow-through hold (~7f) when returning cleanly to idle after a 48f special/super
        if (SPECIAL_STATES[m.st] && f.state === 'idle' && m.last && m.last.is48 && m.last.c >= 24 && Math.abs(f.vx || 0) < 0.25 && Math.abs(f.vy || 0) < 0.25) {
          m.holdFrames = 7;
          m.holdCell = m.last.c;
        } else if (f.state !== 'idle') {
          m.holdFrames = 0;
        }
        m.prevState = m.st;
        m.maxP = 0;
        m.entered = true;
      } else if (f.stateTimer > m.timer + 1 && curDur > 0 && curDur <= m.lastDur) {
        // Fresh recast of the same attack state (not a whiff-recovery stateDur += 5 extension)
        m.maxP = 0;
        m.entered = true;
      }
      if (f.state !== 'idle' || Math.abs(f.vx || 0) >= 0.25 || Math.abs(f.vy || 0) >= 0.25) m.holdFrames = 0;
      else if (m.holdFrames > 0 && !m.entered) m.holdFrames--;
      m.st = f.state; m.timer = f.stateTimer; m.tick = f.animTick; m.lastDur = curDur; m.tChange = t;
      if (m.land > 0) m.land--;
      if (m.rim && m.rim.frames > 0) m.rim.frames--;
      return 0;
    }
    return Math.max(0, Math.min(0.999, (t - m.tChange) / 16.667));
  }
  function formIdOf(f) {
    const d = f.def || {};
    if (f.awakened && d.awakenSpriteId) {
      if ((MANIFEST48 && MANIFEST48.forms && MANIFEST48.forms[d.awakenSpriteId]) || (RIG && RIG.forms && RIG.forms[d.awakenSpriteId])) {
        return d.awakenSpriteId;
      }
    }
    return d.id;
  }

  // Crisp razor-tapered anime crescent smear arc (parametric zero-cap tips, tailored per fighter archetype)
  function taperedCrescent(ctx, cx, cy, R, maxThk, aTail, aHead, skew) {
    const N = 12;
    const da = aHead - aTail;
    ctx.beginPath();
    // Outer leading edge: tail -> head
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const ang = aTail + da * u;
      const x = cx + Math.cos(ang) * R;
      const y = cy + Math.sin(ang) * R;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    // Inner trailing edge: head -> tail (tapers cleanly to 0 at both u=0 and u=1, thicker near leading head)
    for (let i = N; i >= 0; i--) {
      const u = i / N;
      const ang = aTail + da * u;
      // Skew peak thickness slightly toward the leading edge (u ~ 0.65) like real anime swipe frames
      const env = Math.pow(Math.sin(Math.PI * u), 0.78) * (0.55 + skew * u);
      const rIn = Math.max(4, R - maxThk * env);
      ctx.lineTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
    }
    ctx.closePath();
  }
  function drawCrescentSmear(ctx, id, f, form, cell, P, s, scale, alpha, col) {
    const isSpec = !MELEE_ARCS[f.state] && !!SPECIAL_ARCS[f.state];
    const spec = MELEE_ARCS[f.state] || SPECIAL_ARCS[f.state];
    if (!spec) return;
    const p = s.p != null ? s.p : 0.5;
    // active strike window (melee: 0.24..0.84, directional special/super: 0.48..0.86)
    const p0 = isSpec ? 0.48 : 0.24, p1 = isSpec ? 0.86 : 0.84;
    if (p < p0 || p > p1) return;
    const t = Math.max(0, Math.min(1, (p - p0) / (p1 - p0)));
    const fade = t < 0.16 ? (t / 0.16) : (1 - Math.pow((t - 0.16) / 0.84, 1.35));
    if (fade <= 0.03) return;

    const fs = FORM_STYLE[id] || { style: 'taijutsu', col: (f.def && f.def.color) || '#f97316', core: '#ffffff', ink: '#1e1b2e' };
    const mainCol = (f.awakened && f.def && f.def.awakenColor) || col || fs.col;
    const coreCol = fs.core || '#ffffff';
    const inkCol = fs.ink || '#111827';

    // Anchor pivot near torso/limb midpoint in facing-aligned logical px
    const isLow = f.state === 'downAtk' || f.state === 'downAtk2' || f.state === 'downAtk3';
    let cx = spec[5] * scale, cy = spec[4] * scale;
    if (form && cell && cell.j) {
      const pt = isLow ? (cell.j.foot_front || cell.j.hip) : (cell.j.weapon_tip || cell.j.hand_front || cell.j.chest);
      const part = isLow ? 'leg_front' : (cell.j.weapon_tip ? 'weapon' : 'arm_front');
      if (pt) {
        const q = cell.full ? pt : pointThrough(pt, chain(cell, part, P, 0));
        const k = form.ds * scale;
        const px = q[0] * P.sx * k, py = q[1] * P.sy * k;
        const rr = P.r * D2R, cs = Math.cos(rr), sn = Math.sin(rr);
        const ax = px * cs - py * sn + P.x * scale;
        const ay = px * sn + py * cs + P.y * scale;
        cx = ax * 0.42 + spec[5] * scale * 0.58;
        cy = ay * 0.58 + spec[4] * scale * 0.42;
      }
    } else if (P) {
      cx += (P.x || 0) * scale * 0.5;
      cy += (P.y || 0) * scale * 0.5;
    }

    const styleRad = fs.style === 'blade' ? 1.14 : (fs.style === 'chakra_palm' ? 1.05 : 0.96);
    const styleThk = fs.style === 'blade' ? 0.82 : (fs.style === 'chakra_palm' ? 0.96 : 1.18);
    const R = spec[2] * styleRad * scale;
    const thk = spec[3] * styleThk * scale * (0.62 + 0.52 * fade);
    const ccw = spec[6] < 0;
    const startFull = spec[0] * D2R, endFull = spec[1] * D2R;
    // Leading head snaps quickly, trailing tail catches up (authentic anime smear)
    const headK = E.expo(Math.min(1, t * 2.2));
    const tailK = E.in(Math.max(0, (t - 0.14) / 0.86));
    const aTail = startFull + (endFull - startFull) * tailK;
    const aHead = startFull + (endFull - startFull) * headK;
    if (Math.abs(aHead - aTail) < 0.08) return;

    ctx.save();
    // 1. Crisp dark-ink anime contour (like reference GBA/DS swipe borders)
    ctx.globalAlpha = alpha * fade * 0.88;
    ctx.fillStyle = inkCol;
    taperedCrescent(ctx, cx, cy, R + 2.4 * scale, thk + 4.2 * scale, aTail, aHead, 0.55);
    ctx.fill();

    // 2. Vibrant archetype/element body fill
    ctx.globalAlpha = alpha * fade * 0.92;
    ctx.fillStyle = mainCol;
    taperedCrescent(ctx, cx, cy, R, thk, aTail, aHead, 0.55);
    ctx.fill();

    // 3. Hot bright leading-edge highlight rim (razor-tapered along outer leading edge)
    ctx.globalAlpha = alpha * fade * 0.96;
    ctx.fillStyle = coreCol;
    taperedCrescent(ctx, cx, cy, R - 0.5 * scale, thk * 0.44, aTail + (aHead - aTail) * 0.22, aHead, 0.65);
    ctx.fill();

    // Style-specific anime detail:
    if (fs.style === 'chakra_palm') {
      // Twin nested energy wave crescent
      ctx.globalAlpha = alpha * fade * 0.7;
      ctx.fillStyle = coreCol;
      taperedCrescent(ctx, cx, cy, R * 0.72, thk * 0.28, aTail + (aHead - aTail) * 0.14, aHead, 0.5);
      ctx.fill();
    } else if (fs.style === 'blade') {
      // Sleek razor slash speedline along outer edge
      ctx.globalAlpha = alpha * fade * 0.85;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6 * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 1.4 * scale, aTail + (aHead - aTail) * 0.3, aHead, ccw);
      ctx.stroke();
    } else if (f.state === 'atk4' || f.state === 'fwdAtk' || f.state === 'airDownAtk') {
      // Punchy 4-point anime impact glint at leading strike tip on heavy taijutsu finishers
      const tx = cx + Math.cos(aHead) * (R - thk * 0.12);
      const ty = cy + Math.sin(aHead) * (R - thk * 0.12);
      const sr = 10 * scale * fade;
      ctx.globalAlpha = alpha * fade * 0.94;
      ctx.fillStyle = coreCol;
      ctx.beginPath();
      ctx.moveTo(tx, ty - sr); ctx.lineTo(tx + sr * 0.24, ty - sr * 0.24);
      ctx.lineTo(tx + sr, ty); ctx.lineTo(tx + sr * 0.24, ty + sr * 0.24);
      ctx.lineTo(tx, ty + sr); ctx.lineTo(tx - sr * 0.24, ty + sr * 0.24);
      ctx.lineTo(tx - sr, ty); ctx.lineTo(tx - sr * 0.24, ty - sr * 0.24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function maybeSpawnSmoke(f, id, x, y, facing) {
    if (!window.VFX_V12 || typeof window.VFX_V12.spawn !== 'function') return;
    const st = f.state;
    let sc = 0;
    if (st === 'dash') sc = 0.95;
    else if (st === 'awaken') sc = 1.25;
    else if (st === 'super' || st === 'upSuper' || st === 'downSuper' || st === 'airSuper' || st === 'subSpec') {
      const kinds = ((f.def && f.def.iKind) || '') + ' ' + ((f.def && f.def.uKind) || '');
      if (SMOKE_SUPER_FORMS[id] || SMOKE_KIND_RE.test(kinds)) sc = 1.15;
    }
    if (sc > 0) {
      try { window.VFX_V12.spawn('smoke_puff_anime', { x, y: y - 35, facing, scale: sc }); } catch (e) { }
    }
  }

  // Crisp non-overlapping ground aura ring + rising 4-point anime sparkles (never ghosts or blurs the sprite!)
  function drawAuraAndSparkles(ctx, tick, scale, color, isVictory) {
    const pulse = 0.5 + 0.5 * Math.sin(tick * 0.16);
    ctx.save();
    // Subtle crisp ground chakra ring
    ctx.globalAlpha *= (isVictory ? 0.42 : 0.32) + 0.16 * pulse;
    ctx.strokeStyle = color;
    ctx.lineWidth = (isVictory ? 2.4 : 2.0) * scale;
    const rx = (34 + 5 * pulse) * scale;
    const ry = (8 + 1.5 * pulse) * scale;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Rising crisp 4-point sparkles around the periphery (outside sprite core)
    const count = isVictory ? 5 : 3;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < count; i++) {
      const ph = ((tick * 0.025 + i / count) % 1);
      const ang = i * 2.1 + tick * 0.02;
      const sx = Math.cos(ang) * (32 + 12 * Math.sin(i * 1.7)) * scale;
      const sy = (-12 - ph * 95) * scale;
      const r = (4.5 * Math.sin(Math.PI * ph)) * scale;
      if (r < 0.6) continue;
      ctx.globalAlpha = 0.85 * Math.sin(Math.PI * ph);
      ctx.beginPath();
      ctx.moveTo(sx, sy - r); ctx.lineTo(sx + r * 0.28, sy - r * 0.28);
      ctx.lineTo(sx + r, sy); ctx.lineTo(sx + r * 0.28, sy + r * 0.28);
      ctx.lineTo(sx, sy + r); ctx.lineTo(sx - r * 0.28, sy + r * 0.28);
      ctx.lineTo(sx - r, sy); ctx.lineTo(sx - r * 0.28, sy - r * 0.28);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Crisp anime directional melee FX (v12.5: zero sprite blur/ghosting, high-readability silhouettes)
  function drawDirectionalMeleeFX(ctx, st, sp, scale, facing, alpha, fxCol, fxCore, fxInk) {
    if (st === 'upAtk' && sp >= 0.32 && sp <= 0.84) {
      // Ascending spiral wind-vortex + tall vertical slash pillar + ground launch dust
      const t = (sp - 0.32) / 0.52;
      const fade = t < 0.18 ? t / 0.18 : Math.max(0, 1 - (t - 0.18) / 0.82);
      ctx.save();
      ctx.scale(facing, 1);
      // Tall vertical slash pillar
      const pw = 24 * scale * (0.75 + 0.35 * fade);
      const ph = 148 * scale * Math.min(1, t * 2.5);
      ctx.globalAlpha = alpha * fade * 0.38;
      ctx.fillStyle = fxCol;
      ctx.fillRect(6 * scale - pw * 0.5, -ph, pw, ph + 4 * scale);
      ctx.globalAlpha = alpha * fade * 0.78;
      ctx.fillStyle = fxCore;
      ctx.fillRect(6 * scale - pw * 0.18, -ph * 0.96, pw * 0.36, ph * 0.96);
      // Ascending spiral wind-vortex (3 helical rings)
      for (let i = 0; i < 3; i++) {
        const yOff = (-18 - i * 32 - t * 34) * scale;
        const rx = (28 - i * 4 + t * 10) * scale;
        const ry = (7 + i * 1.2) * scale;
        ctx.strokeStyle = fxInk; ctx.lineWidth = 4 * scale; ctx.globalAlpha = alpha * fade * 0.65;
        ctx.beginPath(); ctx.ellipse(4 * scale, yOff, rx, ry, -0.18, 0.15 * Math.PI, 1.35 * Math.PI); ctx.stroke();
        ctx.strokeStyle = i === 1 ? fxCore : fxCol; ctx.lineWidth = 2.4 * scale; ctx.globalAlpha = alpha * fade * 0.92;
        ctx.beginPath(); ctx.ellipse(4 * scale, yOff, rx, ry, -0.18, 0.15 * Math.PI, 1.35 * Math.PI); ctx.stroke();
      }
      // Ground launch dust puffs left & right
      ctx.fillStyle = '#e2e8f0';
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const dx = sgn * (16 + t * 28) * scale;
        const r = (9 + t * 6) * scale * fade;
        ctx.globalAlpha = alpha * fade * 0.55;
        ctx.beginPath(); ctx.arc(dx, -r * 0.45, r, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(dx * 0.65, -r * 0.8, r * 0.68, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (st === 'upAtk2' && sp >= 0.30 && sp <= 0.84) {
      // 360-degree kinetic flash spin arc + double ribbon trail
      const t = (sp - 0.30) / 0.54;
      const fade = t < 0.16 ? t / 0.16 : Math.max(0, 1 - (t - 0.16) / 0.84);
      const cy = -82 * scale;
      const a0 = -Math.PI * 0.85 + t * Math.PI * 2.1;
      ctx.save();
      ctx.scale(facing, 1);
      // 360° kinetic flash spin ring
      ctx.strokeStyle = fxInk; ctx.lineWidth = 7 * scale; ctx.globalAlpha = alpha * fade * 0.68;
      ctx.beginPath(); ctx.ellipse(6 * scale, cy, 48 * scale, 34 * scale, -0.22, a0, a0 + Math.PI * 1.85); ctx.stroke();
      ctx.strokeStyle = fxCol; ctx.lineWidth = 4.5 * scale; ctx.globalAlpha = alpha * fade * 0.92;
      ctx.beginPath(); ctx.ellipse(6 * scale, cy, 48 * scale, 34 * scale, -0.22, a0, a0 + Math.PI * 1.85); ctx.stroke();
      ctx.strokeStyle = fxCore; ctx.lineWidth = 2.2 * scale; ctx.globalAlpha = alpha * fade * 0.95;
      ctx.beginPath(); ctx.ellipse(6 * scale, cy, 48 * scale, 34 * scale, -0.22, a0 + Math.PI * 0.65, a0 + Math.PI * 1.85); ctx.stroke();
      // Double ribbon trail
      for (let k = 0; k < 2; k++) {
        const rr = (36 + k * 20) * scale;
        ctx.strokeStyle = k === 0 ? fxCore : fxCol;
        ctx.lineWidth = (2.6 - k * 0.6) * scale;
        ctx.globalAlpha = alpha * fade * (0.85 - k * 0.18);
        ctx.beginPath();
        ctx.ellipse(6 * scale, cy + (k ? -6 : 6) * scale, rr, rr * 0.62, 0.28 - k * 0.5, a0 - 0.5, a0 + Math.PI * 1.25);
        ctx.stroke();
      }
      ctx.restore();
    } else if (st === 'upAtk3' && sp >= 0.34 && sp <= 0.86) {
      // High-altitude starburst impact ring
      const t = (sp - 0.34) / 0.52;
      const fade = t < 0.16 ? t / 0.16 : Math.max(0, 1 - (t - 0.16) / 0.84);
      const cx = 16 * scale, cy = -90 * scale;
      const R = (22 + t * 44) * scale;
      ctx.save();
      ctx.scale(facing, 1);
      // Expanding kinetic shock ring
      ctx.strokeStyle = fxInk; ctx.lineWidth = 6 * scale; ctx.globalAlpha = alpha * fade * 0.68;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = fxCol; ctx.lineWidth = 3.5 * scale; ctx.globalAlpha = alpha * fade * 0.94;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = fxCore; ctx.lineWidth = 1.8 * scale;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.72, 0, Math.PI * 2); ctx.stroke();
      // 8-point starburst rays
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + t * 0.35;
        const r0 = R * 0.45;
        const r1 = R * (i % 2 === 0 ? 1.55 : 1.18);
        ctx.strokeStyle = i % 2 === 0 ? fxCore : fxCol;
        ctx.lineWidth = (i % 2 === 0 ? 3 : 2) * scale;
        ctx.globalAlpha = alpha * fade * 0.92;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.stroke();
      }
      ctx.restore();
    } else if (st === 'downAtk' && sp >= 0.30 && sp <= 0.82) {
      // Kicking dust plumes + razor low-angle ground arc
      const t = (sp - 0.30) / 0.52;
      const fade = t < 0.16 ? t / 0.16 : Math.max(0, 1 - (t - 0.16) / 0.84);
      ctx.save();
      ctx.scale(facing, 1);
      // Kicking dust plumes behind sliding heel
      ctx.fillStyle = '#e2e8f0';
      for (let i = 0; i < 4; i++) {
        const dx = (-10 - i * 13 - t * 18) * scale;
        const dy = (-4 - (i % 2) * 6 - t * 6) * scale;
        const r = (10 - i * 1.4 + t * 4) * scale * fade;
        if (r > 0.8) {
          ctx.globalAlpha = alpha * fade * (0.58 - i * 0.1);
          ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
        }
      }
      // Razor low-angle ground arc skimming floor
      const rx = (46 + t * 24) * scale, ry = 13 * scale;
      ctx.strokeStyle = fxInk; ctx.lineWidth = 7 * scale; ctx.globalAlpha = alpha * fade * 0.72;
      ctx.beginPath(); ctx.ellipse(16 * scale, -10 * scale, rx, ry, -0.05, -0.25 * Math.PI, 0.32 * Math.PI); ctx.stroke();
      ctx.strokeStyle = fxCol; ctx.lineWidth = 4.4 * scale; ctx.globalAlpha = alpha * fade * 0.94;
      ctx.beginPath(); ctx.ellipse(16 * scale, -10 * scale, rx, ry, -0.05, -0.25 * Math.PI, 0.32 * Math.PI); ctx.stroke();
      ctx.strokeStyle = fxCore; ctx.lineWidth = 2.0 * scale;
      ctx.beginPath(); ctx.ellipse(18 * scale, -10 * scale, rx * 0.96, ry * 0.82, -0.05, -0.18 * Math.PI, 0.26 * Math.PI); ctx.stroke();
      ctx.restore();
    } else if (st === 'downAtk2' && sp >= 0.30 && sp <= 0.82) {
      // Low horizontal shock-cone
      const t = (sp - 0.30) / 0.52;
      const fade = t < 0.16 ? t / 0.16 : Math.max(0, 1 - (t - 0.16) / 0.84);
      const cy = -24 * scale;
      const tipX = (54 + t * 26) * scale;
      const baseX = (-14 + t * 10) * scale;
      ctx.save();
      ctx.scale(facing, 1);
      // Translucent cone body
      ctx.fillStyle = fxCol; ctx.globalAlpha = alpha * fade * 0.32;
      ctx.beginPath(); ctx.moveTo(tipX, cy); ctx.lineTo(baseX, cy - 22 * scale); ctx.lineTo(baseX, cy + 20 * scale); ctx.closePath(); ctx.fill();
      // Crisp cone edges
      ctx.strokeStyle = fxCore; ctx.lineWidth = 2.6 * scale; ctx.globalAlpha = alpha * fade * 0.92;
      ctx.beginPath(); ctx.moveTo(baseX, cy - 22 * scale); ctx.lineTo(tipX, cy); ctx.lineTo(baseX, cy + 20 * scale); ctx.stroke();
      // Nested pressure rings
      for (let i = 0; i < 2; i++) {
        const rx = (6 + i * 3) * scale, ry = (14 + i * 8) * scale;
        const px = (24 - i * 16 + t * 14) * scale;
        ctx.strokeStyle = i === 0 ? fxCore : fxCol; ctx.lineWidth = 2.2 * scale; ctx.globalAlpha = alpha * fade * 0.88;
        ctx.beginPath(); ctx.ellipse(px, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    } else if (st === 'downAtk3' && sp >= 0.38 && sp <= 0.88) {
      // Heavy ground-breaker stomp: radiating double floor shockwave ring + debris sparks
      const t = (sp - 0.38) / 0.50;
      const fade = t < 0.14 ? t / 0.14 : Math.max(0, 1 - (t - 0.14) / 0.86);
      const rx1 = (28 + t * 68) * scale, ry1 = (8 + t * 15) * scale;
      const rx2 = (16 + t * 44) * scale, ry2 = (5 + t * 10) * scale;
      ctx.save();
      // Outer shockwave ring
      ctx.strokeStyle = fxInk; ctx.lineWidth = 6 * scale; ctx.globalAlpha = alpha * fade * 0.72;
      ctx.beginPath(); ctx.ellipse(4 * scale, 2 * scale, rx1, ry1, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = fxCol; ctx.lineWidth = 3.6 * scale; ctx.globalAlpha = alpha * fade * 0.94;
      ctx.beginPath(); ctx.ellipse(4 * scale, 2 * scale, rx1, ry1, 0, 0, Math.PI * 2); ctx.stroke();
      // Inner shockwave ring
      ctx.strokeStyle = fxCore; ctx.lineWidth = 2.2 * scale; ctx.globalAlpha = alpha * fade * 0.92;
      ctx.beginPath(); ctx.ellipse(4 * scale, 2 * scale, rx2, ry2, 0, 0, Math.PI * 2); ctx.stroke();
      // Radiating debris sparks / shards
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const sx = (i * 12 + i * t * 14) * scale;
        const sy = (-4 - (4 - Math.abs(i)) * 8 * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.85)) * scale;
        const sz = (3.5 + (Math.abs(i) % 2) * 1.8) * scale * fade;
        ctx.fillStyle = Math.abs(i) % 2 === 1 ? fxCore : fxCol;
        ctx.globalAlpha = alpha * fade * 0.92;
        ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz * 1.4);
      }
      ctx.restore();
    } else if (st === 'fwdAtk' && sp >= 0.34 && sp <= 0.82) {
      // Conical Mach wind-cone + sonic boom rings
      const t = (sp - 0.34) / 0.48;
      const fade = t < 0.16 ? t / 0.16 : Math.max(0, 1 - (t - 0.16) / 0.84);
      const cy = -48 * scale;
      const tipX = (66 + t * 22) * scale;
      const backX = (-34 + t * 14) * scale;
      ctx.save();
      ctx.scale(facing, 1);
      // Translucent Mach cone
      ctx.fillStyle = fxCol; ctx.globalAlpha = alpha * fade * 0.28;
      ctx.beginPath(); ctx.moveTo(tipX, cy); ctx.lineTo(backX, cy - 34 * scale); ctx.lineTo(backX, cy + 32 * scale); ctx.closePath(); ctx.fill();
      // Sharp outer Mach lines
      ctx.strokeStyle = fxInk; ctx.lineWidth = 4.5 * scale; ctx.globalAlpha = alpha * fade * 0.65;
      ctx.beginPath(); ctx.moveTo(backX, cy - 34 * scale); ctx.lineTo(tipX, cy); ctx.lineTo(backX, cy + 32 * scale); ctx.stroke();
      ctx.strokeStyle = fxCore; ctx.lineWidth = 2.4 * scale; ctx.globalAlpha = alpha * fade * 0.95;
      ctx.beginPath(); ctx.moveTo(backX, cy - 34 * scale); ctx.lineTo(tipX, cy); ctx.lineTo(backX, cy + 32 * scale); ctx.stroke();
      // 2 sonic-boom oval rings
      for (let i = 0; i < 2; i++) {
        const px = (34 - i * 24 + t * 12) * scale;
        ctx.strokeStyle = i === 0 ? fxCore : fxCol; ctx.lineWidth = 2.4 * scale; ctx.globalAlpha = alpha * fade * 0.88;
        ctx.beginPath(); ctx.ellipse(px, cy, (7 + i * 4) * scale, (20 + i * 10) * scale, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    } else if (st === 'airDownAtk' && sp >= 0.34 && sp <= 0.94) {
      // Meteoric diagonal dive: blazing speed-lines + landing crater shockwave ring
      const t = (sp - 0.34) / 0.60;
      const fade = t < 0.14 ? t / 0.14 : Math.max(0, 1 - (t - 0.14) / 0.86);
      ctx.save();
      ctx.scale(facing, 1);
      // Blazing diagonal dive speed-lines (5 streaks along 48° dive vector)
      for (let i = -2; i <= 2; i++) {
        const ox = i * 13 * scale;
        ctx.strokeStyle = i % 2 === 0 ? fxCore : fxCol;
        ctx.lineWidth = (i === 0 ? 3.2 : 2.2) * scale;
        ctx.globalAlpha = alpha * fade * (i === 0 ? 0.95 : 0.78);
        ctx.beginPath();
        ctx.moveTo(ox - 34 * scale, -124 * scale);
        ctx.lineTo(ox + 26 * scale, -10 * scale);
        ctx.stroke();
      }
      // Landing crater shockwave ring (activates on impact half of dive)
      if (sp >= 0.56) {
        const ct = Math.min(1, (sp - 0.56) / 0.38);
        const cf = 1 - ct * 0.72;
        const rx = (22 + ct * 56) * scale, ry = (7 + ct * 13) * scale;
        ctx.strokeStyle = fxInk; ctx.lineWidth = 5.5 * scale; ctx.globalAlpha = alpha * cf * 0.7;
        ctx.beginPath(); ctx.ellipse(12 * scale, 2 * scale, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = fxCol; ctx.lineWidth = 3.2 * scale; ctx.globalAlpha = alpha * cf * 0.92;
        ctx.beginPath(); ctx.ellipse(12 * scale, 2 * scale, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = fxCore; ctx.lineWidth = 1.8 * scale;
        ctx.beginPath(); ctx.ellipse(12 * scale, 2 * scale, rx * 0.68, ry * 0.68, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
  }

  const INTACT_STATES = { victory: 1, idle: 1, guard: 1, charge: 1, hurt: 1, guardBreak: 1, knockdown: 1, awaken: 1 };

  // Shared directional special/super/melee FX behind fighter (used by both 48f HD and 8f legacy paths)
  function drawBehindFighterFX(ctx, id, st, sp, scale, facing, alpha, col, styleCol) {
    const fs = FORM_STYLE[id] || { col: styleCol, core: '#ffffff', ink: '#111827' };
    const fxCol = col || fs.col || styleCol;
    const fxCore = fs.core || '#ffffff';
    if ((st === 'upSuper' || st === 'upSpec') && sp >= 0.46 && sp <= 0.88) {
      const t = (sp - 0.46) / 0.42;
      const fade = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
      const isSup = st === 'upSuper';
      const pw = (isSup ? 42 : 30) * scale * (0.7 + 0.4 * fade);
      const ph = (isSup ? 175 : 140) * scale * Math.min(1, t * 2.4);
      ctx.save();
      ctx.globalAlpha = alpha * fade * 0.42;
      ctx.fillStyle = fxCol;
      ctx.fillRect(-pw * 0.5, -ph, pw, ph + 6 * scale);
      ctx.globalAlpha = alpha * fade * 0.7;
      ctx.fillStyle = fxCore;
      ctx.fillRect(-pw * 0.2, -ph * 0.95, pw * 0.4, ph * 0.95);
      ctx.strokeStyle = fxCore;
      ctx.lineWidth = 2 * scale;
      ctx.globalAlpha = alpha * fade * 0.85;
      for (let i = -2; i <= 2; i++) {
        const lx = i * (isSup ? 16 : 12) * scale;
        const ly = (-20 - ((i * 29 + sp * 180) % 95)) * scale;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 32 * scale); ctx.stroke();
      }
      ctx.restore();
    } else if ((st === 'downSuper' || st === 'subSpec') && sp >= 0.50 && sp <= 0.90) {
      const t = (sp - 0.50) / 0.40;
      const fade = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.85);
      const isSup = st === 'downSuper';
      const rx = ((isSup ? 34 : 26) + t * (isSup ? 76 : 56)) * scale;
      const ry = ((isSup ? 9 : 7) + t * (isSup ? 16 : 12)) * scale;
      ctx.save();
      ctx.strokeStyle = fs.ink || '#111827';
      ctx.lineWidth = (isSup ? 6.5 : 5) * scale;
      ctx.globalAlpha = alpha * fade * 0.7;
      ctx.beginPath(); ctx.ellipse(0, 2 * scale, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = fxCol;
      ctx.lineWidth = (isSup ? 4 : 3) * scale;
      ctx.globalAlpha = alpha * fade * 0.92;
      ctx.beginPath(); ctx.ellipse(0, 2 * scale, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = fxCore;
      ctx.lineWidth = 1.8 * scale;
      ctx.beginPath(); ctx.ellipse(0, 2 * scale, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = fxCore;
      ctx.lineWidth = 2.2 * scale;
      for (let i = -2; i <= 2; i++) {
        const sx = i * (isSup ? 18 : 13) * scale;
        const sh = (18 + (2 - Math.abs(i)) * 10) * scale * fade;
        ctx.beginPath(); ctx.moveTo(sx, 2 * scale); ctx.lineTo(sx + i * 7 * scale, -sh); ctx.stroke();
      }
      ctx.restore();
    } else if ((st === 'super' || st === 'spec') && sp >= 0.50 && sp <= 0.84) {
      const t = (sp - 0.50) / 0.34;
      const fade = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
      const isSup = st === 'super';
      ctx.save();
      ctx.scale(facing, 1);
      ctx.strokeStyle = fxCol;
      ctx.lineWidth = (isSup ? 3.2 : 2.4) * scale;
      ctx.globalAlpha = alpha * fade * 0.85;
      for (let i = 0; i < 4; i++) {
        const ly = (-24 - i * 16) * scale;
        const x0 = (-48 - i * 8) * scale;
        const x1 = (38 + (isSup ? 22 : 10)) * scale;
        ctx.beginPath(); ctx.moveTo(x0, ly); ctx.lineTo(x1, ly); ctx.stroke();
      }
      ctx.restore();
    } else if (st === 'airSuper' && sp >= 0.48 && sp <= 0.90) {
      const t = (sp - 0.48) / 0.42;
      const fade = t < 0.16 ? t / 0.16 : Math.max(0, 1 - (t - 0.16) / 0.84);
      ctx.save();
      ctx.scale(facing, 1);
      // Aerial super downward-diagonal speedlines + shockwave ring
      for (let i = -2; i <= 2; i++) {
        const ox = i * 15 * scale;
        ctx.strokeStyle = i === 0 ? fxCore : fxCol;
        ctx.lineWidth = (i === 0 ? 3.8 : 2.5) * scale;
        ctx.globalAlpha = alpha * fade * (i === 0 ? 0.95 : 0.8);
        ctx.beginPath();
        ctx.moveTo(ox - 40 * scale, -138 * scale);
        ctx.lineTo(ox + 34 * scale, -8 * scale);
        ctx.stroke();
      }
      const rx = (28 + t * 52) * scale, ry = (12 + t * 18) * scale;
      ctx.strokeStyle = fxCore;
      ctx.lineWidth = 2.4 * scale;
      ctx.globalAlpha = alpha * fade * 0.88;
      ctx.beginPath();
      ctx.ellipse(8 * scale, -44 * scale, rx, ry, 0.38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      drawDirectionalMeleeFX(ctx, st, sp, scale, facing, alpha, fxCol, fxCore, fs.ink || '#111827');
    }
  }

  // ------------------------------------------------ Native 48-Frame HD-2D Engine (v13)
  const SEQ48_IDLE = [0, 1, 2, 1];
  const SEQ48_RUN = [3, 4, 5, 6, 7];
  const SEQ48_DASH = [4, 5, 6, 7];
  const SEQ48_ROW3_7 = [24, 25, 26, 27, 28, 29, 30];
  const SEQ48_ROW3_8 = [24, 25, 26, 27, 28, 29, 30, 31];
  const SEQ48_ROW4 = [32, 33, 34, 35, 36, 37, 38, 39];
  const SEQ48_ROW5 = [40, 41, 42, 43, 44];
  const SEQ48_AWAKEN = [40, 41, 44, 45];
  const SEQ48_CHARGE = [40, 41];
  const SEQ48_DOWN3 = [28, 29, 30];

  function pickSeq(arr, p) {
    const idx = Math.min(arr.length - 1, Math.max(0, Math.floor(p * arr.length)));
    return arr[idx];
  }
  // Release-weighted pacing: plays every frame in sequence without skipping,
  // zips briskly through early windup frames (1.0x) and lingers ~1.8x-2.2x on
  // the peak release/climax frames (the last 2-3 frames of the move).
  function pickSeqWeighted(arr, p) {
    const n = arr ? arr.length : 0;
    if (n <= 1) return n === 1 ? arr[0] : 0;
    const clamped = p <= 0 ? 0 : (p >= 1 ? 1 : p);
    if (clamped >= 1) return arr[n - 1];
    let total = 0;
    for (let i = 0; i < n; i++) {
      let w = 1.0;
      if (n === 2) w = i === 1 ? 2.0 : 1.0;
      else if (n === 3) w = i === 2 ? 2.1 : (i === 1 ? 1.45 : 1.0);
      else if (n >= 6) {
        if (i === n - 1) w = 2.2;
        else if (i === n - 2) w = 1.9;
        else if (i === n - 3) w = 1.55;
      } else {
        if (i === n - 1) w = 2.15;
        else if (i === n - 2) w = 1.85;
      }
      total += w;
    }
    const target = clamped * total;
    let acc = 0;
    for (let i = 0; i < n; i++) {
      let w = 1.0;
      if (n === 2) w = i === 1 ? 2.0 : 1.0;
      else if (n === 3) w = i === 2 ? 2.1 : (i === 1 ? 1.45 : 1.0);
      else if (n >= 6) {
        if (i === n - 1) w = 2.2;
        else if (i === n - 2) w = 1.9;
        else if (i === n - 3) w = 1.55;
      } else {
        if (i === n - 1) w = 2.15;
        else if (i === n - 2) w = 1.85;
      }
      acc += w;
      if (target < acc) return arr[i];
    }
    return arr[n - 1];
  }
  function pickLoop(arr, tick, stepFrames) {
    const n = arr.length;
    const idx = ((Math.floor(tick / stepFrames) % n) + n) % n;
    return arr[idx];
  }
  function meleeMicro(p, lungeX, liftY, windupX, heavy) {
    // Crisp windup -> explosive strike -> follow-through micro-motion
    if (p < 0.22) {
      const k = E.out(p / 0.22);
      return { x: windupX * k, y: 0, r: -3 * k, sx: 1 - 0.04 * k, sy: 1 - 0.03 * k, fx: heavy ? 'k' : '' };
    }
    if (p < 0.72) {
      const k = E.expo(Math.min(1, (p - 0.22) / 0.22));
      return {
        x: windupX + (lungeX - windupX) * k,
        y: liftY * k,
        r: (heavy ? 7 : 4) * k,
        sx: 1 + (heavy ? 0.09 : 0.05) * k,
        sy: 1 - (heavy ? 0.05 : 0.03) * k,
        fx: heavy ? 'sa' : 's',
      };
    }
    const k = E.io((p - 0.72) / 0.28);
    return {
      x: lungeX * (1 - 0.65 * k),
      y: liftY * (1 - 0.7 * k),
      r: (heavy ? 7 : 4) * (1 - k),
      sx: 1 + (heavy ? 0.04 : 0.02) * (1 - k),
      sy: 1,
      fx: '',
    };
  }
  const SEQ48_ATK1 = [0, 16, 17];
  const SEQ48_ATK2 = [16, 17, 18];
  const SEQ48_ATK3 = [17, 18, 19];
  const SEQ48_ATK4 = [18, 19, 23];
  const SEQ48_FWDATK = [16, 17, 23];
  const SEQ48_UPATK1 = [12, 20, 21];
  const SEQ48_UPATK2 = [20, 21, 22];
  const SEQ48_UPATK3 = [21, 22, 23];
  const SEQ48_DOWNATK1 = [12, 18, 19];
  const SEQ48_DOWNATK2 = [18, 19, 23];
  const SEQ48_DOWNATK3 = [20, 22, 23];
  const SEQ48_AIRATK1 = [10, 20, 21];
  const SEQ48_AIRATK2 = [20, 21, 22];
  const SEQ48_AIRATK3 = [21, 22, 23];
  const SEQ48_AIRDOWN = [10, 22, 12];

  function sample48(f, f48, sub, m) {
    const st = f.state || 'idle';
    const dur = f.stateDur > 0 ? f.stateDur : 0;
    const rawP = dur ? Math.max(0, Math.min(1, 1 - ((f.stateTimer || 0) - sub) / dur)) : 0;
    // Monotonic progress per state: prevents whiff-recovery (+5f stateDur extension) from jumping p backward
    const p = (m && dur > 0) ? (m.maxP = Math.max(m.maxP || 0, rawP)) : rawP;
    const tick = (f.animTick || 0) + sub;
    let frame = 0, x = 0, y = 0, r = 0, sx = 1, sy = 1, fx = '';

    if (st === 'idle') {
      if (m && m.land > 4) {
        const k = (m.land - 4) / 5;
        frame = 12; sx = 1 + 0.08 * k; sy = 1 - 0.1 * k; y = 2 * k;
      } else if (m && m.holdFrames > 0 && m.holdCell >= 0 && Math.abs(f.vx || 0) < 0.25 && Math.abs(f.vy || 0) < 0.25) {
        // Post-move visual follow-through hold: lingers cleanly on the final jutsu release pose
        frame = m.holdCell;
        const hk = m.holdFrames / 7;
        sx = 1 + 0.015 * hk; sy = 1 - 0.01 * hk;
      } else {
        frame = pickLoop(SEQ48_IDLE, tick, 10);
        const br = Math.sin(tick * 0.12) * 0.012;
        sy = 1 - br; sx = 1 + br * 0.5;
      }
    } else if (st === 'walk') {
      if (m && m.land > 6) {
        frame = 12; sx = 1.06; sy = 0.92; y = 1;
      } else {
        frame = pickLoop(SEQ48_RUN, tick, 4);
        r = 3.5;
        y = -1.5 * Math.abs(Math.sin(tick * 0.42));
      }
    } else if ((st === 'dash' && f.airDash) || st === 'airdash') {
      frame = 10; r = 12; sx = 1.08; sy = 0.93; fx = 'a';
    } else if (st === 'dash') {
      frame = pickLoop(SEQ48_DASH, tick, 3);
      r = 10; sx = 1.1; sy = 0.92; fx = 'a';
    } else if (st === 'jump') {
      const vy = f.vy || 0;
      frame = vy < -8 ? 8 : (vy < -2 ? 9 : 10);
      if (vy < -2) { sy = 1.05; sx = 0.96; }
    } else if (st === 'fall') {
      if (f.fastFall) {
        frame = 10; sy = 1.08; sx = 0.93; fx = 'a';
      } else {
        frame = 11;
      }
    } else if (st === 'guard') {
      frame = 13;
      if (f.guardHitT > 0) { x = -4 * f.guardHitT; sx = 0.97; fx = 'k'; }
    } else if (st === 'hurt') {
      frame = 14;
      x = -6 * (1 - p); r = -5 * (1 - p);
      fx = p < 0.35 ? 'k' : '';
    } else if (st === 'guardBreak') {
      frame = 14;
      const sw = Math.sin(tick * 0.28);
      x = sw * 3; r = sw * 4; fx = 'k';
    } else if (st === 'knockdown') {
      const kdDur = Math.max(dur || 38, f.stateTimer || 38);
      let kp = Math.max(0, Math.min(1, 1 - ((f.stateTimer || 0) - sub) / kdDur));
      const dead = f.hp != null && f.hp <= 0;
      if (dead) kp = Math.min(kp, 0.78);
      if (kp < 0.26) {
        frame = 14;
        y = -8 * (1 - kp / 0.26);
        x = -4 * (kp / 0.26);
      } else if (dead || kp < 0.84) {
        frame = 15;
        if (kp < 0.34) fx = 'k';
      } else {
        frame = 12;
        const rk = (kp - 0.84) / 0.16;
        sy = 0.9 + 0.1 * rk; sx = 1.08 - 0.08 * rk;
      }
    } else if (st === 'atk1') {
      frame = pickSeqWeighted(SEQ48_ATK1, p);
      const mm = meleeMicro(p, 8, 0, -4, false);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'atk2') {
      frame = pickSeqWeighted(SEQ48_ATK2, p);
      const mm = meleeMicro(p, 10, 0, -4, false);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'atk3') {
      frame = pickSeqWeighted(SEQ48_ATK3, p);
      const mm = meleeMicro(p, 12, 0, -6, true);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'atk4') {
      frame = pickSeqWeighted(SEQ48_ATK4, p);
      const mm = meleeMicro(p, 15, 0, -7, true);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'fwdAtk') {
      frame = pickSeqWeighted(SEQ48_FWDATK, p);
      const mm = meleeMicro(p, 18, 0, -8, true);
      x = mm.x; y = mm.y; r = mm.r + (p >= 0.26 ? 4 : 0); sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'upAtk') {
      frame = pickSeqWeighted(SEQ48_UPATK1, p);
      const mm = meleeMicro(p, 4, -14, -3, false);
      x = mm.x; y = mm.y; r = -mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'upAtk2') {
      frame = pickSeqWeighted(SEQ48_UPATK2, p);
      const mm = meleeMicro(p, 6, -18, -3, false);
      x = mm.x; y = mm.y; r = -mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'upAtk3') {
      frame = pickSeqWeighted(SEQ48_UPATK3, p);
      const mm = meleeMicro(p, 8, -22, -4, true);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'downAtk') {
      frame = pickSeqWeighted(SEQ48_DOWNATK1, p);
      const mm = meleeMicro(p, 9, 3, -4, false);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'downAtk2') {
      frame = pickSeqWeighted(SEQ48_DOWNATK2, p);
      const mm = meleeMicro(p, 11, 2, -4, false);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'downAtk3') {
      frame = pickSeqWeighted(SEQ48_DOWNATK3, p);
      const mm = meleeMicro(p, 10, 4, -4, true);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = p >= 0.36 && p <= 0.78 ? 'sak' : mm.fx;
    } else if (st === 'airAtk') {
      frame = pickSeqWeighted(SEQ48_AIRATK1, p);
      const mm = meleeMicro(p, 6, 0, -3, false);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'airAtk2') {
      frame = pickSeqWeighted(SEQ48_AIRATK2, p);
      const mm = meleeMicro(p, 8, -3, -3, false);
      x = mm.x; y = mm.y; r = -mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'airAtk3') {
      frame = pickSeqWeighted(SEQ48_AIRATK3, p);
      const mm = meleeMicro(p, 12, 2, -4, true);
      x = mm.x; y = mm.y; r = mm.r; sx = mm.sx; sy = mm.sy; fx = mm.fx;
    } else if (st === 'airDownAtk') {
      frame = pickSeqWeighted(SEQ48_AIRDOWN, p);
      if (p < 0.28) { r = -12; y = -5; fx = 'k'; }
      else { r = 24; x = 10; y = 6; sx = 1.08; sy = 0.94; fx = 'sa'; }
    } else if (st === 'spec' || st === 'airSpec') {
      const mv = f48 && f48.moves;
      const row3 = (f48 && f48.hasVfx31 === false) ? SEQ48_ROW3_8 : SEQ48_ROW3_7;
      const seq = (mv && ((st === 'airSpec' && mv.airSpec) || mv.U)) || row3;
      frame = pickSeqWeighted(seq, p);
      if (p >= 0.5 && p <= 0.82) x = 10 * Math.sin(Math.min(1, (p - 0.5) / 0.32) * Math.PI);
      fx = p < 0.26 ? 'k' : (p < 0.5 ? 'kg' : (p < 0.8 ? 'ag' : ''));
    } else if (st === 'upSpec' || st === 'subSpec') {
      const mv = f48 && f48.moves;
      const seq = (mv && (st === 'upSpec' ? mv.WU : mv.SU)) || SEQ48_ROW4;
      frame = pickSeqWeighted(seq, p);
      if (st === 'upSpec' && p >= 0.5 && p <= 0.84) y = -18 * Math.sin(((p - 0.5) / 0.34) * Math.PI);
      fx = p < 0.26 ? 'k' : (p < 0.5 ? 'kg' : (p < 0.82 ? 'sag' : ''));
    } else if (st === 'super') {
      const mv = f48 && f48.moves;
      const row3 = (f48 && f48.hasVfx31 === false) ? SEQ48_ROW3_8 : SEQ48_ROW3_7;
      const seq = (mv && mv.I) || row3;
      frame = pickSeqWeighted(seq, p);
      if (p >= 0.5 && p <= 0.82) x = 14 * Math.sin(Math.min(1, (p - 0.5) / 0.32) * Math.PI);
      fx = p < 0.26 ? 'k' : (p < 0.5 ? 'kg' : (p < 0.82 ? 'ag' : 'g'));
    } else if (st === 'upSuper') {
      const mv = f48 && f48.moves;
      const seq = (mv && mv.WI) || SEQ48_ROW4;
      frame = pickSeqWeighted(seq, p);
      if (p >= 0.5 && p <= 0.84) y = -22 * Math.sin(((p - 0.5) / 0.34) * Math.PI);
      fx = p < 0.26 ? 'k' : (p < 0.5 ? 'kg' : (p < 0.84 ? 'sag' : 'g'));
    } else if (st === 'downSuper') {
      const mv = f48 && f48.moves;
      const seq = (mv && mv.SI) || SEQ48_ROW5;
      frame = pickSeqWeighted(seq, p);
      if (p >= 0.5 && p <= 0.84) y = 3;
      fx = p < 0.26 ? 'k' : (p < 0.5 ? 'kg' : (p < 0.84 ? 'sag' : 'g'));
    } else if (st === 'airSuper') {
      const mv = f48 && f48.moves;
      const seq = (mv && (mv.AI || mv.I || mv.WI)) || SEQ48_ROW4;
      frame = pickSeqWeighted(seq, p);
      if (p < 0.26) {
        const k = E.out(p / 0.26);
        y = -6 * k; r = -8 * k; fx = 'k';
      } else if (p < 0.48) {
        const k = Math.sin(((p - 0.26) / 0.22) * Math.PI);
        y = -6 - 4 * k; r = -5; sx = 1.03; sy = 0.97; fx = 'kg';
      } else if (p <= 0.86) {
        const k = Math.sin(Math.min(1, (p - 0.48) / 0.38) * Math.PI);
        x = 14 * k; y = 6 * k; r = 12 * k; sx = 1 + 0.08 * k; sy = 1 - 0.05 * k; fx = 'sag';
      } else {
        const k = 1 - (p - 0.86) / 0.14;
        x = 4 * k; r = 4 * k; fx = 'g';
      }
    } else if (st === 'awaken') {
      const mv = f48 && f48.moves;
      const seq = (mv && mv.awaken) || SEQ48_AWAKEN;
      frame = pickSeqWeighted(seq, p);
      fx = p < 0.55 ? 'kg' : 'ag';
    } else if (st === 'charge') {
      frame = pickLoop(SEQ48_CHARGE, tick, 10);
      const pulse = Math.sin(tick * 0.25) * 0.025;
      sx = 1 + pulse; sy = 1 - pulse; fx = 'g';
    } else if (st === 'victory') {
      const vicCell = (f48 && f48.vicCell != null) ? f48.vicCell : 45;
      const vp = dur ? p : 1;
      frame = vp < 0.35 ? 40 : vicCell;
      if (vp >= 0.55) {
        const br = Math.sin(tick * 0.1) * 0.015;
        sy = 1 + br; sx = 1 - br * 0.5;
      }
      fx = 'g';
    } else {
      frame = pickLoop(SEQ48_IDLE, tick, 10);
    }
    return { frame, x, y, r, sx, sy, fx, p };
  }

  function drawCell48(ctx, img, m48, frameIdx) {
    const cols = m48.cols || 8;
    const cw = (m48.cell && m48.cell[0]) || 160;
    const ch = (m48.cell && m48.cell[1]) || 144;
    const base = m48.baseline != null ? m48.baseline : Math.round(ch * 0.94);
    const col = frameIdx % cols;
    const row = (frameIdx / cols) | 0;
    ctx.drawImage(img, col * cw, row * ch, cw, ch, -cw * 0.5, -base, cw, ch);
  }

  function ds48Of(m48, f48) {
    const ch = (m48.cell && m48.cell[1]) || 144;
    const bodyH = (f48 && f48.bodyH > 10) ? f48.bodyH : (ch * 0.67);
    return Math.max(0.45, Math.min(2.6, BASE_FORM_H / bodyH));
  }

  function drawFighter48(ctx, f, id, f48, img, x, y, rawScale, opts) {
    opts = opts || {};
    const fs = FORM_SCALE[id] || 1;
    const scale = (rawScale || 1) * fs;
    const ds48 = ds48Of(MANIFEST48, f48);
    const m = mem(f);
    const reflect = !!opts.reflect;
    const sub = reflect ? 0 : subframe(m, f);
    const facing = f.facing || 1;
    if (!reflect && !opts.noTrail && m.entered) maybeSpawnSmoke(f, id, x, y, facing);

    const s48 = sample48(f, f48, sub, m);
    const P = m.P || (m.P = Object.assign({}, Z));
    P.c = s48.frame; P.x = s48.x; P.y = s48.y; P.r = s48.r; P.sx = s48.sx; P.sy = s48.sy;
    const isVictory = f.state === 'victory';
    const intact = !!INTACT_STATES[f.state];
    let shake = 0;
    if (!isVictory && s48.fx.indexOf('k') >= 0) shake = Math.sin(((f.animTick || 0) + sub) * 2.8) * 1.9;
    const alpha = opts.alpha == null ? 1 : opts.alpha;

    ctx.save();
    // High-quality downscaling when shrinking large HD48 cells (160x144 -> ~114px); pixel-crisp when upscaling compact cells
    const effScale = ds48 * scale;
    if (effScale < 1.08) {
      ctx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    } else {
      ctx.imageSmoothingEnabled = false;
    }
    ctx.globalAlpha *= alpha;
    ctx.translate(x + shake, y);
    if (reflect) { ctx.scale(1, -0.5); ctx.translate(0, -10); }

    const awk = !!f.awakened;
    const extRim = !isVictory && m.rim && m.rim.frames > 0 ? m.rim.color : null;
    const col = (awk && f.def.awakenColor) || extRim || null;
    const styleCol = (FORM_STYLE[id] && FORM_STYLE[id].col) || f.def.color || '#facc15';
    const glow = s48.fx.indexOf('g') >= 0 || awk;

    // --- discrete afterimage trail (ONLY on dash / airDash / fastFall / heavy lunge; NEVER on victory/idle/guard!)
    if (intact) {
      m.trail.length = 0;
    } else if (!reflect && !opts.noTrail) {
      const wantTrail = s48.fx.indexOf('a') >= 0 || f.state === 'dash' || (f.fastFall && f.state === 'fall');
      if (wantTrail) {
        const prev = m.trail.length ? m.trail[m.trail.length - 1] : null;
        if (!prev || Math.hypot(x - prev.x, y - prev.y) >= 10) {
          m.trail.push({ x, y, P: Object.assign({}, P), frame: s48.frame, is48: true, facing, life: 1 });
          if (m.trail.length > 4) m.trail.shift();
        }
      }
      if (m.trail.length) {
        const tcol = col || styleCol;
        const timg = tinted48(id, img, tcol);
        for (let i = 0; i < m.trail.length; i++) {
          const tr = m.trail[i];
          tr.life -= wantTrail ? 0.14 : 0.24;
          if (tr.life <= 0 || !tr.is48) continue;
          ctx.save();
          ctx.translate(tr.x - x, tr.y - y);
          ctx.globalAlpha = alpha * tr.life * 0.28 * ((i + 1) / m.trail.length);
          rootTransform(ctx, tr.P, ds48, scale, tr.facing);
          drawCell48(ctx, timg, MANIFEST48, tr.frame);
          ctx.restore();
        }
        m.trail = m.trail.filter(t => t.life > 0 && t.is48);
      }
    }

    // --- crisp non-overlapping aura ring + sparkles behind fighter (victory or awakened/chakra glow)
    if (!reflect && (isVictory || (glow && (awk || col)))) {
      drawAuraAndSparkles(ctx, (f.animTick || 0) + sub, scale, col || styleCol, isVictory);
    }

    // --- directional melee FX behind fighter (skip heavy geometric pillars/rings on 48f specials/supers so hand-drawn Row 3/4/5 art stays 100% crisp & unobstructed!)
    if (!reflect && !SPECIAL_STATES[f.state]) {
      drawBehindFighterFX(ctx, id, f.state, s48.p, scale, facing, alpha, col, styleCol);
    }

    // --- body (100% single HD-48 cell, ZERO crossfade ghosting, ZERO body splitting!)
    ctx.save();
    rootTransform(ctx, P, ds48, scale, facing);
    if (!reflect && extRim) {
      const rimg = tinted48(id, img, extRim);
      ctx.save(); ctx.globalAlpha *= 0.45;
      ctx.translate(-1.2 / ds48, -0.6 / ds48);
      drawCell48(ctx, rimg, MANIFEST48, s48.frame);
      ctx.restore();
    }
    drawCell48(ctx, img, MANIFEST48, s48.frame);
    // crisp white hit flash
    if (!reflect && f.state === 'hurt' && (f.stateTimer % 4) < 2) {
      ctx.save(); ctx.globalAlpha *= 0.65;
      drawCell48(ctx, tinted48(id, img, '#ffffff'), MANIFEST48, s48.frame);
      ctx.restore();
    }
    ctx.restore();

    // --- crisp anime crescent smear arc overlaid on active melee strikes (leave hand-drawn Row 3/4/5 jutsu art unobstructed!)
    if (!reflect && MELEE_ARCS[f.state] && s48.fx.indexOf('s') >= 0) {
      ctx.save();
      ctx.scale(facing, 1);
      drawCrescentSmear(ctx, id, f, null, null, P, s48, scale, alpha, col);
      ctx.restore();
    }
    ctx.restore();

    if (!reflect) {
      m.last = {
        id, x: x + shake, y, scale, facing, P: Object.assign({}, P),
        c: s48.frame, lag: 0, intact: true, is48: true,
        state: f.state || 'idle', t: now(),
      };
    }
    return true;
  }

  A.drawFighter = function (ctx, f, x, y, scale, opts) {
    if (!A.enabled || !f || !f.def) return false;
    loadManifest48();
    loadRig();
    const id = formIdOf(f);
    // Prefer native 48-frame HD-2D sprite sheet whenever present & loaded (progressive fallback to 8-cell while loading)
    if (MANIFEST48 && MANIFEST48.forms && MANIFEST48.forms[id]) {
      const img48 = formImg48(id);
      if (img48) return drawFighter48(ctx, f, id, MANIFEST48.forms[id], img48, x, y, scale, opts);
    }
    if (!RIG) return false;
    const form = RIG.forms[id];
    if (!form) return false;
    const img = formImg(id);
    if (!img) return false;
    opts = opts || {};
    scale = (scale || 1) * formScaleOf(id, form);
    const m = mem(f);
    const reflect = !!opts.reflect;
    const sub = reflect ? 0 : subframe(m, f);
    const facing = f.facing || 1;
    if (!reflect && !opts.noTrail && m.entered) maybeSpawnSmoke(f, id, x, y, facing);
    const s = fighterSample(f, sub);
    const P = blended(s, m.P || (m.P = Object.assign({}, Z)));
    const isVictory = f.state === 'victory';
    const intact = !!INTACT_STATES[f.state];
    // procedural layers
    if (m.land > 0 && (f.state === 'idle' || f.state === 'walk')) {
      const k = m.land / 9; P.sy *= 1 - 0.12 * k; P.sx *= 1 + 0.1 * k;
    }
    // subtle celebratory breath on victory settle
    if (isVictory && s.p >= 0.78) {
      const br = Math.sin((f.animTick + sub) * 0.1) * 0.015;
      P.sy += br; P.sx -= br * 0.5;
    }
    let shake = 0;
    if (!isVictory && s.fx.indexOf('k') >= 0) shake = Math.sin((f.animTick + sub) * 2.8) * 1.9;
    const alpha = opts.alpha == null ? 1 : opts.alpha;
    // Cloth / headband ribbon whip lag (tightened for fallback parts)
    let spd = (f.vx || 0) * facing;
    if (f.state === 'walk' && Math.abs(spd) < 1) spd = 4.5;
    else if (f.state === 'dash' && Math.abs(spd) < 1) spd = 9.5;
    const flutter = (f.state === 'walk' || f.state === 'dash') ? Math.sin((f.animTick + sub) * 0.68) * (f.state === 'dash' ? 5 : 4) : 0;
    const targetLag = Math.max(-14, Math.min(16, -spd * 1.4 + flutter)) * D2R;
    m.lag += (targetLag - m.lag) * 0.24;
    const ds = form.ds;
    const activeC = activeCellIndex(s);
    const activeCell = form.cells[activeC] || form.cells[0];
    ctx.save();
    // Keep pixel-crisp sprites razor-sharp at ALL zooms (battle, victory zoom, preview)
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha *= alpha;
    ctx.translate(x + shake, y);
    if (reflect) { ctx.scale(1, -0.5); ctx.translate(0, -10); }
    const awk = !!f.awakened;
    const extRim = !isVictory && m.rim && m.rim.frames > 0 ? m.rim.color : null;
    const col = (awk && f.def.awakenColor) || extRim || null;
    const styleCol = (FORM_STYLE[id] && FORM_STYLE[id].col) || f.def.color || '#facc15';
    const glow = s.fx.indexOf('g') >= 0 || awk;
    // --- discrete afterimage trail (ONLY on dash / fastfall / heavy lunge with real movement; NEVER on victory/idle/guard!)
    if (intact) {
      m.trail.length = 0;
    } else if (!reflect && !opts.noTrail) {
      const wantTrail = s.fx.indexOf('a') >= 0 || f.state === 'dash' || (f.fastFall && f.state === 'fall');
      if (wantTrail) {
        const prev = m.trail.length ? m.trail[m.trail.length - 1] : null;
        if (!prev || Math.hypot(x - prev.x, y - prev.y) >= 10) {
          m.trail.push({ x, y, P: Object.assign({}, P), pa: s.pa, pb: s.pb, cf: 1, c: activeC, e: s.e, facing, life: 1 });
          if (m.trail.length > 4) m.trail.shift();
        }
      }
      if (m.trail.length) {
        const tcol = col || styleCol;
        const timg = tinted(id, img, tcol);
        for (let i = 0; i < m.trail.length; i++) {
          const tr = m.trail[i];
          tr.life -= wantTrail ? 0.14 : 0.24;
          if (tr.life <= 0 || tr.is48) continue;
          ctx.save();
          ctx.translate(tr.x - x, tr.y - y);
          ctx.globalAlpha = alpha * tr.life * 0.28 * ((i + 1) / m.trail.length);
          rootTransform(ctx, tr.P, ds, scale, tr.facing);
          renderSample(ctx, id, form, timg, tr, tr.P, { lag: 0, intact: true });
          ctx.restore();
        }
        m.trail = m.trail.filter(t => t.life > 0 && !t.is48);
      }
    }
    // --- crisp non-overlapping aura ring + sparkles behind fighter (victory or awakened/chakra glow)
    if (!reflect && (isVictory || (glow && (awk || col)))) {
      drawAuraAndSparkles(ctx, (f.animTick || 0) + sub, scale, col || styleCol, isVictory);
    }
    // --- directional special/super/dive choreography FX behind fighter (zero sprite blur/ghosting!)
    if (!reflect) {
      drawBehindFighterFX(ctx, id, f.state, s.p != null ? s.p : 0, scale, facing, alpha, col, styleCol);
    }
    // --- body (100% single-cell, pixel-crisp, zero crossfade, zero blurry offset halo)
    ctx.save();
    rootTransform(ctx, P, ds, scale, facing);
    // Tight 1px rim ONLY when explicitly requested by VFX (never on victory or normal idle)
    if (!reflect && extRim) {
      const rimg = tinted(id, img, extRim);
      ctx.save(); ctx.globalAlpha *= 0.45;
      ctx.translate(-1.2 / ds, -0.6 / ds);
      renderSample(ctx, id, form, rimg, s, P, { lag: m.lag, intact });
      ctx.restore();
    }
    renderSample(ctx, id, form, img, s, P, { lag: m.lag, intact });
    // crisp white hit flash
    if (!reflect && f.state === 'hurt' && (f.stateTimer % 4) < 2) {
      ctx.save(); ctx.globalAlpha *= 0.65; renderSample(ctx, id, form, tinted(id, img, '#ffffff'), s, P, { lag: m.lag, intact: true }); ctx.restore();
    }
    ctx.restore();
    // --- crisp anime crescent smear arc overlaid on active melee strikes & directional specials/supers
    if (!reflect && (MELEE_ARCS[f.state] || SPECIAL_ARCS[f.state]) && s.fx.indexOf('s') >= 0) {
      ctx.save();
      ctx.scale(facing, 1);
      drawCrescentSmear(ctx, id, f, form, activeCell, P, s, scale, alpha, col);
      ctx.restore();
    }
    ctx.restore();
    if (!reflect) m.last = { id, x: x + shake, y, scale, facing, P: Object.assign({}, P), c: activeC, lag: m.lag, intact: !!(activeCell.full || intact), t: now() };
    return true;
  };

  A.ownsAfterimages = function (f) { return !!(f && f.__v12 && f.__v12.last && now() - f.__v12.last.t < 200); };

  A.rim = function (f, color, strength, frames) {
    const m = mem(f); m.rim = { color, a: strength == null ? 1 : strength, frames: frames || 12 };
  };

  // Expose choreography phase for VFX_V12 hand-anchored charge / lunge-wrap syncing
  const SPECIAL_STATES = { spec: 1, upSpec: 1, subSpec: 1, airSpec: 1, super: 1, upSuper: 1, downSuper: 1, airSuper: 1 };
  A.getPhase = function (f) {
    if (!f) return null;
    const st = f.state || 'idle';
    const dur = f.stateDur > 0 ? f.stateDur : 0;
    const m = f.__v12;
    const sub = m ? Math.max(0, Math.min(0.999, (now() - m.tChange) / 16.667)) : 0;
    const p = dur ? Math.max(0, Math.min(1, 1 - (f.stateTimer - sub) / dur)) : 0;
    let phase = 'idle';
    if (SPECIAL_STATES[st]) {
      phase = p < 0.26 ? 'windup' : (p < 0.5 ? 'charge' : (p < 0.8 ? 'release' : 'recover'));
    } else if (st === 'dash' || st === 'airdash') {
      phase = p < 0.15 ? 'windup' : (p < 0.85 ? 'release' : 'recover');
    } else if (st === 'awaken') {
      phase = p < 0.25 ? 'windup' : (p < 0.55 ? 'charge' : (p < 0.85 ? 'release' : 'recover'));
    } else if (MELEE_ARCS[st]) {
      phase = p < 0.24 ? 'windup' : (p < 0.74 ? 'release' : 'recover');
    }
    return { phase, p, state: st };
  };

  // anchors in world space from last drawn state (supports both 48-frame HD and 8-cell legacy forms)
  const ANCHOR_SRC = { hand_L: 'hand_back', hand_R: 'hand_front', weapon_tip: 'weapon_tip', chest: 'chest', head: 'head', feet: 'feet' };
  const ANCHOR_PART = { hand_L: 'arm_back', hand_R: 'arm_front', weapon_tip: 'weapon', chest: 'torso', head: 'head', feet: null };
  const ANCHOR48_RATIOS = {
    feet: [0, 0, 0],
    chest: [0.04, -0.58, 0],
    head: [0.03, -0.84, 0],
    hand_R: [0.26, -0.55, 0],
    hand_L: [-0.14, -0.54, Math.PI * 0.85],
    weapon_tip: [0.44, -0.58, -0.12],
  };
  A.getAnchor = function (f, name) {
    if (!f) return null;
    const m = f.__v12; if (!m || !m.last) return null;
    const L = m.last;
    if (L.is48) {
      const spec = ANCHOR48_RATIOS[name];
      if (!spec) return null;
      const H = BASE_FORM_H * L.scale;
      const P = L.P;
      const ext = (SPECIAL_STATES[L.state] || MELEE_ARCS[L.state]) && (name === 'hand_R' || name === 'weapon_tip') ? 0.1 : 0;
      const px = (spec[0] + ext) * H * P.sx;
      const py = spec[1] * H * P.sy;
      const r = P.r * D2R, c = Math.cos(r), s = Math.sin(r);
      let rx = px * c - py * s + P.x * L.scale;
      const ry = px * s + py * c + P.y * L.scale;
      rx *= L.facing;
      let a2 = spec[2] + r;
      if (L.facing < 0) a2 = Math.PI - a2;
      return { x: L.x + rx, y: L.y + ry, angle: a2 };
    }
    if (!RIG) return null;
    const form = RIG.forms[L.id]; if (!form) return null;
    const cell = form.cells[L.c] || form.cells[0];
    let src = ANCHOR_SRC[name] || name, part = ANCHOR_PART[name];
    let pt = cell.j[src];
    if (!pt && name === 'weapon_tip') { pt = cell.j.hand_front; part = 'arm_front'; }
    if (!pt) return null;
    const useIntact = !!(L.intact || cell.full);
    let q = (!useIntact && part) ? pointThrough(pt, chain(cell, part, L.P, L.lag)) : pt;
    let ang = 0;
    if (name === 'weapon_tip' || name === 'hand_R' || name === 'hand_L') {
      const base = name === 'hand_L' ? cell.j.shoulder_back : (name === 'hand_R' ? cell.j.shoulder_front : (cell.j.weapon_grip || cell.j.hand_front));
      if (base) {
        const b = (!useIntact && part) ? pointThrough(base, chain(cell, part, L.P, L.lag)) : base;
        ang = Math.atan2(q[1] - b[1], q[0] - b[0]);
      }
    }
    // root: scale (sx,sy,ds,scale) -> rotate r -> translate P.x,P.y -> facing
    const P = L.P, k = form.ds * L.scale;
    let px = q[0] * P.sx * k, py = q[1] * P.sy * k;
    const r = P.r * D2R, c = Math.cos(r), s = Math.sin(r);
    let rx = px * c - py * s + P.x * L.scale, ry = px * s + py * c + P.y * L.scale;
    rx *= L.facing;
    let a2 = ang + r; if (L.facing < 0) a2 = Math.PI - a2;
    return { x: L.x + rx, y: L.y + ry, angle: a2 };
  };

  // ------------------------------------------------- generic form drawing
  const fakeFighters = {};
  A.drawForm = function (ctx, id, x, y, o) {
    o = o || {};
    loadManifest48();
    loadRig();
    const has48 = !!(MANIFEST48 && MANIFEST48.forms && MANIFEST48.forms[id]);
    const has8 = !!(RIG && RIG.forms && RIG.forms[id]);
    if (!has48 && !has8) return false;
    let ff = fakeFighters[id + '|' + (o.key || '')];
    if (!ff) ff = fakeFighters[id + '|' + (o.key || '')] = { def: { id, color: o.color || '#9ad7ff', awakenColor: o.awakenColor }, __v12: null };
    ff.state = o.state || 'idle';
    ff.stateDur = o.dur || 60;
    ff.stateTimer = ff.stateDur * (1 - (o.p == null ? 0 : o.p));
    ff.animTick = o.tick == null ? Math.floor(now() / 16.667) : o.tick;
    ff.facing = o.facing || 1;
    ff.vx = o.vx != null ? o.vx : ((ff.state === 'walk' ? 4.5 : (ff.state === 'dash' ? 9.5 : 0)) * ff.facing);
    ff.vy = o.vy || 0; ff.awakened = !!o.awakened;
    ff.fastFall = !!o.fastFall; ff.airDash = !!o.airDash; ff.def.uKind = o.uKind;
    let scale = o.scale || 1;
    if (o.height) { const d = A.frameDims(id); if (d) scale = o.height / d.h; }
    return A.drawFighter(ctx, ff, x, y, scale, { alpha: o.alpha, noTrail: o.noTrail });
  };
  A.frameDims = function (id) {
    if (MANIFEST48 && MANIFEST48.forms && MANIFEST48.forms[id]) {
      const fs = FORM_SCALE[id] || 1;
      const h = BASE_FORM_H * fs;
      return { w: h * 0.72, h };
    }
    if (!RIG || !RIG.forms[id]) return null;
    const f = RIG.forms[id], c = f.cells[0];
    const top = c.j && c.j._top != null ? -c.j._top : 200;
    let w = 0; for (const k in c.parts) { const r = c.parts[k]; w = Math.max(w, Math.abs(r[4]), Math.abs(r[4] + r[2])); }
    const fs = formScaleOf(id, f);
    return { w: 2 * w * f.ds * fs, h: top * f.ds * fs };
  };
  A.stats = function (id) {
    // distinct rendered poses reachable for a form: keyframe poses + loop poses + victory
    const names = new Set();
    for (const k in MOVES) MOVES[k].forEach(w => names.add(w[1]));
    for (const k in LOOPS) LOOPS[k][1].forEach(n => names.add(n));
    ['jump_up', 'jump_apex', 'fall', 'fastfall', 'land', 'guard_hit', 'airdash'].forEach(n => names.add(n));
    const V = window.V12_VICTORY_POSE; for (const k in V.variants) V.variants[k].forEach(w => names.add(w[1]));
    const is48 = !!(MANIFEST48 && MANIFEST48.forms && MANIFEST48.forms[id]);
    const cells48 = is48 ? ((MANIFEST48.cols || 8) * (MANIFEST48.rows || 6)) : 0;
    return {
      poses: names.size,
      moves: Object.keys(MOVES).length + Object.keys(LOOPS).length + 2,
      cells: is48 ? cells48 : (RIG && RIG.forms[id] ? RIG.forms[id].cells.length : 0),
      is48,
      cells48,
    };
  };
  A.states = function () { return Object.keys(MOVES).concat(Object.keys(LOOPS), ['jump', 'fall', 'victory']); };
  window.ANIM_V12 = A;
  loadManifest48();
  loadRig();
})();
