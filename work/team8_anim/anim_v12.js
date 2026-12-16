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
 * Asset lookup order: window.V12 (integration loader, keys 'anim/rig.json', 'anim/<id>.webp'),
 * then ANIM_V12.base (default './atlas/') for the standalone preview.
 */
(function () {
  'use strict';
  if (window.ANIM_V12 && window.ANIM_V12.__v) return;
  const D2R = Math.PI / 180;
  const A = { __v: 12, base: (window.ANIM_V12_BASE || './atlas/'), enabled: true, debug: false };
  let RIG = window.V12_ANIM_RIG || null;
  let rigLoading = false;
  const imgs = {};        // formId -> HTMLImageElement|canvas
  const tintCache = {};   // formId|color -> canvas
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
  A.preload = function (ids) { loadRig(); (ids || []).forEach(formImg); };
  A.ready = function (id) { loadRig(); return !!(RIG && RIG.forms[id] && formImg(id)); };
  A.formIds = function () { return RIG ? Object.keys(RIG.forms) : []; };
  A.setRig = function (j) { RIG = j; };

  function tinted(id, img, color) {
    const k = id + '|' + color;
    let c = tintCache[k];
    if (c) return c;
    c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    tintCache[k] = c;
    return c;
  }

  // ------------------------------------------------------------- pose library
  // pose fields: c cell(0 idle,1 run,2 strike,3 strike2,4 jump,5 guard/brace,6 jutsu,7 hurt)
  // x,y root offset (logical px, +x = forward), r root rot (deg, + = lean forward),
  // sx,sy squash/stretch at feet, t torso, h head, ab/af back/front arm, lb/lf legs, w weapon (deg)
  // fx flags: s = smear, a = afterimage, k = shake, g = glow pulse
  const Z = { c: 0, x: 0, y: 0, r: 0, sx: 1, sy: 1, t: 0, h: 0, ab: 0, af: 0, lb: 0, lf: 0, w: 0 };
  const POSES = {};
  function P(name, c, o) { const p = Object.assign({}, Z, o || {}); p.c = c; p.n = name; POSES[name] = p; return p; }
  // idle / locomotion
  P('idle_a', 0, {}); P('idle_b', 0, { sy: 0.975, sx: 1.012, t: 2, h: -2, af: -4, ab: 3 }); P('idle_c', 0, { sy: 0.99, t: -1, h: 2, af: 3, ab: -2 });
  P('run_a', 1, { r: 7, lf: -22, lb: 18, af: 20, ab: -22 }); P('run_b', 1, { r: 9, y: -5, sy: 1.04, sx: 0.97 });
  P('run_c', 1, { r: 7, lf: 18, lb: -22, af: -18, ab: 22 }); P('run_d', 1, { r: 9, y: -4, sy: 1.03, sx: 0.98, t: 3 });
  P('dash_in', 1, { r: 14, x: -4, sx: 1.12, sy: 0.9, ab: -20, af: -10 }); P('dash_mid', 1, { r: 18, sx: 1.2, sy: 0.86, ab: -35, af: -25, lb: 20 });
  P('dash_out', 0, { r: 5, x: 3, sx: 0.96, sy: 1.04 });
  P('airdash', 4, { r: 22, sx: 1.22, sy: 0.84, ab: -40, af: -30, lb: 25, lf: 10 });
  P('jump_crouch', 5, { sy: 0.84, sx: 1.1, y: 2 }); P('jump_up', 4, { sy: 1.12, sx: 0.92, lb: -10, lf: -18, af: -10 });
  P('jump_apex', 4, { r: -4, lb: 10, lf: -6, af: -16, ab: -12 }); P('fall', 4, { lf: 14, lb: -6, af: -24, ab: -32, r: 3 });
  P('fastfall', 4, { sy: 1.18, sx: 0.86, af: -60, ab: -64, lf: 4, lb: -4, r: 0, y: 0 });
  P('land', 5, { sy: 0.84, sx: 1.14, y: 1 });
  // defense / damage
  P('guard', 5, { x: -2, t: -6, h: -4, af: -10, sx: 0.98 }); P('guard_hit', 5, { x: -7, t: -12, h: -9, af: -16, sx: 0.95, sy: 0.97 });
  P('hurt_a', 7, { r: -12, x: -7, t: -12, h: -16, af: 18, ab: 22 }); P('hurt_b', 7, { r: -5, x: -2, t: -4, h: -6 });
  P('kd_fly', 7, { r: -42, y: -16, t: -10, h: -14, af: 30, ab: 36, lf: -20 }); P('kd_ground', 7, { r: -86, y: -7, x: -10, sx: 1, sy: 1, h: -6, af: 10 });
  P('kd_rise', 5, { sy: 0.8, sx: 1.1, y: 2, t: 10 });
  P('gb_a', 7, { r: -9, x: -4, h: -18, t: -6, af: 26, ab: 30, sy: 0.96 }); P('gb_b', 7, { r: 7, x: 3, h: 14, t: 6, af: 30, ab: 24, sy: 0.95 });
  P('gb_c', 7, { r: -2, sy: 0.9, sx: 1.05, h: -24, t: 10, af: 34, ab: 36 });
  P('charge_a', 6, { sy: 0.95, sx: 1.04, t: 4, af: -8, ab: -8 }); P('charge_b', 5, { sy: 0.92, sx: 1.06, t: 8, af: -18, ab: -18 });
  P('aw_crouch', 5, { sy: 0.8, sx: 1.12, y: 2, t: 14, h: 8 }); P('aw_burst', 6, { sy: 1.14, sx: 0.9, y: -6, ab: -40, af: -40, h: -10 });
  P('aw_hold', 6, { sy: 1.03, ab: -18, af: -18 });
  // melee strings (windup / charge / strike / recovery)
  P('j1_w', 0, { x: -3, t: -7, af: 16, sx: 0.97 }); P('j1_s', 2, { x: 7, t: 8, af: -12, sx: 1.08, sy: 0.97 }); P('j1_r', 2, { x: 3, t: 2 });
  P('j2_w', 2, { x: -2, t: -10, af: 22 }); P('j2_s', 3, { x: 9, t: 10, lf: -10, sx: 1.08 }); P('j2_r', 1, { x: 3, r: 4 });
  P('j3_w', 1, { x: -5, r: -7, af: 14 }); P('j3_s', 3, { x: 11, r: 10, sx: 1.12, sy: 0.95 }); P('j3_r', 2, { x: 4, r: 3 });
  P('j4_w', 5, { sy: 0.88, sx: 1.08, x: -6, t: -14 }); P('j4_c', 5, { sy: 0.85, sx: 1.1, x: -7, t: -16, af: 10 });
  P('j4_s', 6, { x: 15, sx: 1.16, sy: 0.93, t: 14, af: -10 }); P('j4_r', 2, { x: 6, t: 4 });
  P('fj_w', 1, { x: -8, r: -10, sx: 0.94 }); P('fj_s', 2, { x: 18, r: 16, sx: 1.22, sy: 0.9, af: -14 }); P('fj_r', 1, { x: 6, r: 4 });
  P('wj_w', 5, { sy: 0.85, sx: 1.08, t: 8 }); P('wj_s', 2, { r: -24, y: -10, sy: 1.12, sx: 0.94, af: -46, t: -10 }); P('wj_r', 4, { y: -4, r: -6 });
  P('wj2_w', 4, { r: 6, sy: 0.94 }); P('wj2_s', 3, { r: -30, y: -14, sy: 1.12, af: -40 }); P('wj3_s', 6, { r: -20, y: -16, sy: 1.16, ab: -40, af: -50 });
  P('sj_w', 1, { sy: 0.9, x: -3 }); P('sj_s', 3, { sy: 0.78, sx: 1.18, y: 6, r: 8, lf: -30, af: 12 }); P('sj_r', 5, { sy: 0.9 });
  P('sj2_w', 5, { sy: 0.86, sx: 1.05 }); P('sj2_s', 2, { sy: 0.8, sx: 1.16, y: 6, r: 12, af: 10 }); P('sj3_s', 6, { sy: 0.86, sx: 1.2, y: 4, t: 10 });
  P('air_w', 4, { r: -8, af: 14, sy: 1.04 }); P('air_s', 2, { r: 10, sx: 1.1, af: -10 }); P('air2_s', 3, { r: 16, sx: 1.08, lf: -16 });
  P('air3_w', 4, { r: -14, ab: -20, af: -20 }); P('air3_s', 6, { r: 20, sx: 1.12, sy: 0.95 });
  P('slam_w', 4, { r: -22, y: -6, sy: 1.1, af: -50, ab: -40 }); P('slam_s', 3, { r: 48, sy: 0.9, sx: 1.1, af: 20 });
  // ninjutsu (U) / supers (I)
  P('u_w', 5, { t: -8, sx: 0.96, af: 10 }); P('u_c', 5, { t: -10, sy: 0.94, sx: 1.02, af: 14, ab: -10 });
  P('u_s', 6, { x: 7, t: 9, af: -8, sx: 1.09 }); P('u_throw', 2, { x: 6, t: 10, af: -18, sx: 1.08 }); P('u_r', 0, { x: 2, t: 2 });
  P('wu_s', 6, { r: -14, y: -9, af: -42, sy: 1.08 }); P('su_w', 5, { sy: 0.86, sx: 1.06, t: 10 }); P('su_s', 6, { sy: 0.9, sx: 1.13, y: 3, t: 13 });
  P('airu_s', 6, { r: 8, x: 5, sx: 1.08, lf: -14, lb: 10 });
  P('i_w', 5, { sy: 0.86, sx: 1.1, t: -10, h: -6 }); P('i_c', 6, { sy: 0.96, sx: 1.03, ab: -26, af: -12, h: -4 });
  P('i_s', 6, { x: 11, sx: 1.18, sy: 0.92, t: 12, af: -14 }); P('i_h', 2, { x: 7, t: 6, sx: 1.04 });
  P('wi_s', 6, { r: -18, y: -12, sy: 1.15, sx: 0.92, ab: -50, af: -60 }); P('si_w', 5, { sy: 0.8, sx: 1.14, y: 2 });
  P('si_s', 6, { sy: 0.84, sx: 1.22, y: 5, t: 16 });
  // victory
  P('v_turn', 0, { r: 0, h: 4 }); P('v_crouch', 5, { sy: 0.88, sx: 1.06, h: 6, t: 8 }); P('v_rise', 4, { y: -22, sy: 1.1, sx: 0.94, ab: -30, af: -40 });
  P('v_pose', 6, { sy: 1.05, af: -48, h: -6, t: -4 }); P('v_cool', 0, { t: -3, h: -8, af: 6, ab: -4 }); P('v_strike', 2, { x: 4, t: 6, af: -20, sx: 1.04 });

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
    atk1: [W(0, 'idle_a'), W(0.14, 'j1_w', 'out'), W(0.22, 'j1_w', 'sine', 'k'), W(0.4, 'j1_s', 'back', 's'), W(0.72, 'j1_s', 'lin'), W(1, 'j1_r', 'io')],
    atk2: [W(0, 'j1_r'), W(0.15, 'j2_w', 'out'), W(0.38, 'j2_s', 'back', 's'), W(0.7, 'j2_s', 'lin'), W(1, 'j2_r')],
    atk3: [W(0, 'j2_r'), W(0.16, 'j3_w', 'out'), W(0.4, 'j3_s', 'back', 'sa'), W(0.72, 'j3_s', 'lin'), W(1, 'j3_r')],
    atk4: [W(0, 'j3_r'), W(0.12, 'j4_w', 'out'), W(0.26, 'j4_c', 'sine', 'kg'), W(0.44, 'j4_s', 'expo', 'sa'), W(0.76, 'j4_s', 'lin', 'a'), W(0.9, 'j4_r'), W(1, 'idle_a')],
    fwdAtk: [W(0, 'idle_a'), W(0.18, 'fj_w', 'out'), W(0.42, 'fj_s', 'expo', 'sa'), W(0.78, 'fj_s', 'lin', 'a'), W(1, 'fj_r')],
    upAtk: [W(0, 'idle_a'), W(0.18, 'wj_w', 'out'), W(0.42, 'wj_s', 'back', 's'), W(0.76, 'wj_s', 'lin'), W(1, 'wj_r')],
    upAtk2: [W(0, 'wj_r'), W(0.16, 'wj2_w', 'out'), W(0.4, 'wj2_s', 'back', 's'), W(0.76, 'wj2_s', 'lin'), W(1, 'wj_r')],
    upAtk3: [W(0, 'wj_r'), W(0.18, 'wj2_w', 'out', 'g'), W(0.44, 'wj3_s', 'expo', 'sa'), W(0.8, 'wj3_s', 'lin'), W(1, 'jump_apex')],
    downAtk: [W(0, 'idle_a'), W(0.16, 'sj_w', 'out'), W(0.4, 'sj_s', 'back', 's'), W(0.74, 'sj_s', 'lin'), W(1, 'sj_r')],
    downAtk2: [W(0, 'sj_r'), W(0.16, 'sj2_w', 'out'), W(0.4, 'sj2_s', 'back', 's'), W(0.74, 'sj2_s', 'lin'), W(1, 'run_a')],
    downAtk3: [W(0, 'sj2_w'), W(0.2, 'sj2_w', 'sine', 'kg'), W(0.46, 'sj3_s', 'expo', 'sa'), W(0.82, 'sj3_s', 'lin'), W(1, 'idle_a')],
    airAtk: [W(0, 'jump_apex'), W(0.18, 'air_w', 'out'), W(0.42, 'air_s', 'back', 's'), W(1, 'air_s', 'lin')],
    airAtk2: [W(0, 'air_s'), W(0.16, 'air_w', 'out'), W(0.4, 'air2_s', 'back', 's'), W(1, 'air2_s', 'lin')],
    airAtk3: [W(0, 'air2_s'), W(0.2, 'air3_w', 'out', 'g'), W(0.44, 'air3_s', 'expo', 'sa'), W(1, 'air3_s', 'lin')],
    airDownAtk: [W(0, 'jump_apex'), W(0.22, 'slam_w', 'out', 'k'), W(0.44, 'slam_s', 'expo', 'sa'), W(1, 'slam_s', 'lin', 'a')],
    spec: [W(0, 'idle_a'), W(0.14, 'u_w', 'out'), W(0.3, 'u_c', 'sine', 'kg'), W(0.46, 'u_s', 'expo', 's'), W(0.8, 'u_s', 'lin', 'g'), W(1, 'u_r')],
    specThrow: [W(0, 'idle_a'), W(0.14, 'u_w', 'out'), W(0.24, 'u_c', 'sine'), W(0.4, 'u_throw', 'expo', 's'), W(0.78, 'u_throw', 'lin'), W(1, 'u_r')],
    airSpec: [W(0, 'jump_apex'), W(0.16, 'air_w', 'out'), W(0.3, 'air3_w', 'sine', 'g'), W(0.46, 'airu_s', 'expo', 's'), W(1, 'airu_s', 'lin')],
    upSpec: [W(0, 'idle_a'), W(0.16, 'u_w', 'out'), W(0.3, 'u_c', 'sine', 'kg'), W(0.48, 'wu_s', 'expo', 'sa'), W(0.82, 'wu_s', 'lin'), W(1, 'jump_apex')],
    subSpec: [W(0, 'idle_a'), W(0.16, 'su_w', 'out'), W(0.3, 'su_w', 'sine', 'kg'), W(0.48, 'su_s', 'expo', 's'), W(0.82, 'su_s', 'lin'), W(1, 'idle_a')],
    super: [W(0, 'idle_a'), W(0.1, 'i_w', 'out'), W(0.18, 'i_w', 'sine', 'k'), W(0.4, 'i_c', 'sine', 'kg'), W(0.52, 'i_s', 'expo', 'sag'), W(0.8, 'i_h', 'io', 'g'), W(1, 'idle_a')],
    upSuper: [W(0, 'idle_a'), W(0.1, 'i_w', 'out'), W(0.38, 'i_c', 'sine', 'kg'), W(0.52, 'wi_s', 'expo', 'sag'), W(0.84, 'wi_s', 'lin', 'g'), W(1, 'jump_apex')],
    downSuper: [W(0, 'idle_a'), W(0.12, 'si_w', 'out'), W(0.38, 'si_w', 'sine', 'kg'), W(0.52, 'si_s', 'expo', 'sag'), W(0.84, 'si_s', 'lin', 'g'), W(1, 'idle_a')],
    awaken: [W(0, 'idle_a'), W(0.25, 'aw_crouch', 'out', 'k'), W(0.42, 'aw_crouch', 'sine', 'kg'), W(0.6, 'aw_burst', 'expo', 'ag'), W(1, 'aw_hold', 'io', 'g')],
    hurt: [W(0, 'hurt_a'), W(0.35, 'hurt_a', 'lin', 'k'), W(1, 'hurt_b', 'out')],
    knockdown: [W(0, 'kd_fly'), W(0.3, 'kd_ground', 'in'), W(0.36, 'kd_ground', 'lin', 'k'), W(0.82, 'kd_ground', 'lin'), W(1, 'kd_rise', 'out')],
    dash: [W(0, 'dash_in'), W(0.3, 'dash_mid', 'out', 'a'), W(0.8, 'dash_mid', 'lin', 'a'), W(1, 'dash_out', 'io')],
    airdash: [W(0, 'jump_apex'), W(0.2, 'airdash', 'expo', 'a'), W(0.85, 'airdash', 'lin', 'a'), W(1, 'fall', 'io')],
  };
  const LOOPS = {   // [periodFrames, [pose...]] sampled cyclically with sine easing
    idle: [96, ['idle_a', 'idle_b', 'idle_a', 'idle_c']],
    walk: [26, ['run_a', 'run_b', 'run_c', 'run_d']],
    guard: [40, ['guard', 'guard']],
    charge: [18, ['charge_a', 'charge_b']],
    guardBreak: [34, ['gb_a', 'gb_c', 'gb_b', 'gb_c']],
  };
  window.V12_VICTORY_POSE = window.V12_VICTORY_POSE || {
    // 120f timeline (p 0..1), holds last key while phase 'ko'. Variants picked by form id hash
    variants: {
      hype: [W(0, 'idle_a'), W(0.14, 'v_crouch', 'out'), W(0.32, 'v_rise', 'expo', 'a'), W(0.5, 'v_rise', 'sine'), W(0.66, 'v_crouch', 'in'), W(0.84, 'v_pose', 'back', 'g'), W(1, 'v_pose', 'lin')],
      cool: [W(0, 'idle_a'), W(0.2, 'v_turn', 'io'), W(0.42, 'v_crouch', 'io'), W(0.62, 'v_strike', 'back', 's'), W(0.8, 'v_strike', 'lin'), W(1, 'v_cool', 'io')],
      jutsu: [W(0, 'idle_a'), W(0.18, 'u_w', 'out'), W(0.4, 'charge_a', 'sine', 'g'), W(0.58, 'v_pose', 'expo', 'a'), W(0.8, 'v_pose', 'lin', 'g'), W(1, 'aw_hold', 'io', 'g')],
    },
    byForm: {},  // e.g. { itachi: 'cool' }
  };
  A.POSES = POSES; A.MOVES = MOVES; A.LOOPS = LOOPS;
  const THROW_KINDS = ['kunai3', 'paper', 'clay', 'rod3', 'ashbone', 'arrow'];

  function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function victoryTimeline(id) {
    const V = window.V12_VICTORY_POSE;
    const k = (V.byForm && V.byForm[id]) || ['hype', 'cool', 'jutsu'][hashStr(id) % 3];
    return V.variants[k] || V.variants.hype;
  }

  // ------------------------------------------------------- pose evaluation
  const TMP = { a: null, b: null, k: 0, fx: '', seg: 0 };
  function lerpPose(a, b, k, out) {
    for (const key in Z) out[key] = a[key] + (b[key] - a[key]) * k;
    out.c = a.c; return out;
  }
  // returns {A: pose(cell a), B: pose(cell b)|null, mix, fx, pose(blended transforms)}
  function sampleTimeline(tl, p, segFramesTotal) {
    p = Math.max(0, Math.min(1, p));
    let i = 1; while (i < tl.length - 1 && tl[i][0] < p) i++;
    const k0 = tl[i - 1], k1 = tl[i];
    const span = Math.max(1e-4, k1[0] - k0[0]);
    const lt = Math.max(0, Math.min(1, (p - k0[0]) / span));
    const e = (E[k1[2]] || E.io)(lt);
    const pa = POSES[k0[1]] || POSES.idle_a, pb = POSES[k1[1]] || POSES.idle_a;
    // cell crossfade window: ~5 frames into the segment
    const segFrames = Math.max(1, span * (segFramesTotal || 30));
    const cf = Math.min(1, lt * segFrames / 5);
    return { pa, pb, e, cf: pa.c === pb.c ? 1 : cf, fx: k1[3] || '', lt };
  }
  function sampleLoop(loop, tick) {
    const per = loop[0], arr = loop[1];
    const ph = ((tick % per) + per) % per / per * arr.length;
    const i = Math.floor(ph), lt = ph - i;
    const pa = POSES[arr[i % arr.length]], pb = POSES[arr[(i + 1) % arr.length]];
    return { pa, pb, e: E.sine(lt), cf: pa.c === pb.c ? 1 : Math.min(1, lt * 4), fx: '', lt };
  }

  // Resolve fighter state -> sample
  function fighterSample(f, sub) {
    const st = f.state || 'idle';
    const dur = f.stateDur > 0 ? f.stateDur : 0;
    const p = dur ? Math.max(0, Math.min(1, 1 - (f.stateTimer - sub) / dur)) : 0;
    const tick = (f.animTick || 0) + sub;
    if (st === 'jump' || st === 'fall') {
      if (f.fastFall) return { pa: POSES.fastfall, pb: POSES.fastfall, e: 1, cf: 1, fx: 'a', lt: 1 };
      const vy = f.vy || 0;
      if (vy < -3) { const k = Math.min(1, (-vy - 3) / 8); return { pa: POSES.jump_apex, pb: POSES.jump_up, e: k, cf: 1, fx: '', lt: k }; }
      const k = Math.max(0, Math.min(1, (vy + 3) / 9));
      return { pa: POSES.jump_apex, pb: POSES.fall, e: E.io(k), cf: 1, fx: '', lt: k };
    }
    if (st === 'dash' && f.airDash) return sampleTimeline(MOVES.airdash, p, dur);
    if (st === 'victory') return sampleTimeline(victoryTimeline(f.def ? (f.def.awakenSpriteId && f.awakened ? f.def.awakenSpriteId : f.def.id) : 'x'), dur ? p : 1, dur || 120);
    if (st === 'spec' && f.def && THROW_KINDS.includes(f.def.uKind)) return sampleTimeline(MOVES.specThrow, p, dur);
    if (MOVES[st]) return sampleTimeline(MOVES[st], p, dur || 30);
    if (LOOPS[st]) {
      if (st === 'guard' && f.guardHitT > 0) return { pa: POSES.guard_hit, pb: POSES.guard, e: 1 - f.guardHitT, cf: 1, fx: 'k', lt: 0 };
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
  function drawCell(ctx, img, cell, P, alpha, lag) {
    if (alpha <= 0.003) return;
    const ga = ctx.globalAlpha; ctx.globalAlpha = ga * alpha;
    for (let i = 0; i < ORDER.length; i++) {
      const part = ORDER[i], r = cell.parts[part];
      if (!r) continue;
      const ch = chain(cell, part, P, lag);
      ctx.save(); applyChain(ctx, ch);
      ctx.drawImage(img, r[0], r[1], r[2], r[3], r[4], r[5], r[2], r[3]);
      ctx.restore();
    }
    ctx.globalAlpha = ga;
  }
  const scratch = Object.assign({}, Z);
  function renderSample(ctx, id, form, img, s, P, opts) {
    // P = blended transforms; s.pa/s.pb cells; dominant-cell crossfade
    const ca = form.cells[s.pa.c] || form.cells[0], cb = form.cells[s.pb.c] || form.cells[0];
    const lag = opts.lag || 0;
    if (s.cf >= 1 || ca === cb) drawCell(ctx, img, s.cf >= 1 ? cb : ca, P, 1, lag);
    else if (s.cf < 0.5) { drawCell(ctx, img, ca, P, 1, lag); drawCell(ctx, img, cb, P, s.cf * 2, lag); }
    else { drawCell(ctx, img, cb, P, 1, lag); drawCell(ctx, img, ca, P, (1 - s.cf) * 2, lag); }
  }
  function blended(s, out) {
    lerpPose(s.pa, s.pb, s.e, out); out.c = (s.cf >= 0.5 ? s.pb.c : s.pa.c); return out;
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
      m = f.__v12 = { st: null, timer: -1, tick: -1, tChange: now(), trail: [], lastP: null, land: 0, prevState: '', rim: null, lag: 0, last: null };
    }
    return m;
  }
  function subframe(m, f) {
    const t = now();
    if (f.state !== m.st || f.stateTimer !== m.timer || f.animTick !== m.tick) {
      if (f.state !== m.st) {
        if ((m.st === 'fall' || m.st === 'jump' || m.st === 'airDownAtk') && (f.state === 'idle' || f.state === 'walk')) m.land = 9;
        m.prevState = m.st;
      }
      m.st = f.state; m.timer = f.stateTimer; m.tick = f.animTick; m.tChange = t;
      if (m.land > 0) m.land--;
      if (m.rim && m.rim.frames > 0) m.rim.frames--;
      return 0;
    }
    return Math.max(0, Math.min(0.999, (t - m.tChange) / 16.667));
  }
  function formIdOf(f) {
    const d = f.def || {};
    return (f.awakened && d.awakenSpriteId && RIG && RIG.forms[d.awakenSpriteId]) ? d.awakenSpriteId : d.id;
  }

  A.drawFighter = function (ctx, f, x, y, scale, opts) {
    if (!A.enabled || !f || !f.def) return false;
    loadRig();
    if (!RIG) return false;
    const id = formIdOf(f);
    const form = RIG.forms[id];
    if (!form) return false;
    const img = formImg(id);
    if (!img) return false;
    opts = opts || {};
    scale = scale || 1;
    const m = mem(f);
    const reflect = !!opts.reflect;
    const sub = reflect ? 0 : subframe(m, f);
    const s = fighterSample(f, sub);
    const P = blended(s, m.P || (m.P = Object.assign({}, Z)));
    // procedural layers
    if (m.land > 0 && (f.state === 'idle' || f.state === 'walk')) {
      const k = m.land / 9; P.sy *= 1 - 0.14 * k; P.sx *= 1 + 0.12 * k;
    }
    let shake = 0;
    if (s.fx.indexOf('k') >= 0) shake = Math.sin((f.animTick + sub) * 2.3) * 1.6;
    const facing = f.facing || 1;
    const alpha = opts.alpha == null ? 1 : opts.alpha;
    m.lag += (((-(f.vx || 0) * facing) * 1.6 * D2R) - m.lag) * 0.15;
    const ds = form.ds;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x + shake, y);
    if (reflect) { ctx.scale(1, -0.5); ctx.translate(0, -10); }
    const awk = !!f.awakened;
    const col = (awk && f.def.awakenColor) || (m.rim && m.rim.frames > 0 && m.rim.color) || null;
    const glow = s.fx.indexOf('g') >= 0 || awk;
    // --- afterimage trail (own snapshots)
    if (!reflect && !opts.noTrail) {
      const wantTrail = s.fx.indexOf('a') >= 0 || f.state === 'dash' || (f.fastFall && f.state === 'fall');
      if (wantTrail) {
        m.trail.push({ x, y, P: Object.assign({}, P), pa: s.pa, pb: s.pb, cf: s.cf, e: s.e, facing, life: 1 });
        if (m.trail.length > 6) m.trail.shift();
      }
      const tcol = col || (f.def.color || '#9ad7ff');
      const timg = tinted(id, img, tcol);
      for (let i = 0; i < m.trail.length; i++) {
        const tr = m.trail[i];
        tr.life -= wantTrail ? 0.1 : 0.2;
        if (tr.life <= 0) continue;
        ctx.save();
        ctx.translate(tr.x - x, tr.y - y);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * tr.life * 0.35 * ((i + 1) / m.trail.length);
        rootTransform(ctx, tr.P, ds, scale, tr.facing);
        renderSample(ctx, id, form, timg, tr, tr.P, { lag: 0 });
        ctx.restore();
      }
      m.trail = m.trail.filter(t => t.life > 0);
    }
    // --- smear: re-sample the timeline slightly in the past during fast strike segments
    if (!reflect && s.fx.indexOf('s') >= 0 && s.lt < 0.55 && MOVES[f.state]) {
      const dur = f.stateDur || 30;
      const p = 1 - (f.stateTimer - sub) / dur;
      const simg = tinted(id, img, col || '#ffffff');
      for (let k = 3; k >= 1; k--) {
        const ps = sampleTimeline(MOVES[f.state], p - k * 0.022, dur);
        const PP = blended(ps, Object.assign({}, Z));
        PP.sx *= 1 + 0.05 * k;
        ctx.save();
        ctx.globalAlpha = alpha * (0.32 - k * 0.08) * (1 - s.lt / 0.55);
        rootTransform(ctx, PP, ds, scale, facing);
        drawCell(ctx, simg, form.cells[ps.pb.c] || form.cells[0], PP, 1, 0);
        ctx.restore();
      }
    }
    // --- body
    ctx.save();
    rootTransform(ctx, P, ds, scale, facing);
    if (!reflect && glow && col) {
      // aura: scaled tinted silhouette, additive pulse
      const pulse = 0.5 + 0.5 * Math.sin((f.animTick + sub) * 0.22);
      const gimg = tinted(id, img, col);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= (awk ? 0.22 : 0.3) + 0.18 * pulse;
      for (const [ox, oy] of [[-5, 0], [5, 0], [0, -5], [0, 4]]) {
        ctx.save(); ctx.translate(ox / ds, oy / ds); renderSample(ctx, id, form, gimg, s, P, { lag: m.lag }); ctx.restore();
      }
      ctx.restore();
    }
    // rim light: tinted silhouette offset toward the light, body over it
    if (!reflect) {
      const rc = col || '#fff4dc';
      const rimg = tinted(id, img, rc);
      ctx.save(); ctx.globalAlpha *= col ? 0.85 : 0.35;
      ctx.translate(-2.2 / ds, -1.2 / ds);
      renderSample(ctx, id, form, rimg, s, P, { lag: m.lag });
      ctx.restore();
    }
    renderSample(ctx, id, form, img, s, P, { lag: m.lag });
    // hit flash
    if (!reflect && f.state === 'hurt' && (f.stateTimer % 4) < 2) {
      ctx.save(); ctx.globalAlpha *= 0.65; renderSample(ctx, id, form, tinted(id, img, '#ffffff'), s, P, { lag: m.lag }); ctx.restore();
    }
    ctx.restore();
    ctx.restore();
    if (!reflect) m.last = { id, x: x + shake, y, scale, facing, P: Object.assign({}, P), c: (s.cf >= 0.5 ? s.pb.c : s.pa.c), lag: m.lag, t: now() };
    return true;
  };

  A.ownsAfterimages = function (f) { return !!(f && f.__v12 && f.__v12.last && now() - f.__v12.last.t < 200); };

  A.rim = function (f, color, strength, frames) {
    const m = mem(f); m.rim = { color, a: strength == null ? 1 : strength, frames: frames || 12 };
  };

  // anchors in world space from last drawn state
  const ANCHOR_SRC = { hand_L: 'hand_back', hand_R: 'hand_front', weapon_tip: 'weapon_tip', chest: 'chest', head: 'head', feet: 'feet' };
  const ANCHOR_PART = { hand_L: 'arm_back', hand_R: 'arm_front', weapon_tip: 'weapon', chest: 'torso', head: 'head', feet: null };
  A.getAnchor = function (f, name) {
    if (!f || !RIG) return null;
    const m = f.__v12; if (!m || !m.last) return null;
    const L = m.last, form = RIG.forms[L.id]; if (!form) return null;
    const cell = form.cells[L.c] || form.cells[0];
    let src = ANCHOR_SRC[name] || name, part = ANCHOR_PART[name];
    let pt = cell.j[src];
    if (!pt && name === 'weapon_tip') { pt = cell.j.hand_front; part = 'arm_front'; }
    if (!pt) return null;
    let q = part ? pointThrough(pt, chain(cell, part, L.P, L.lag)) : pt;
    let ang = 0;
    if (name === 'weapon_tip' || name === 'hand_R' || name === 'hand_L') {
      const base = name === 'hand_L' ? cell.j.shoulder_back : (name === 'hand_R' ? cell.j.shoulder_front : (cell.j.weapon_grip || cell.j.hand_front));
      if (base) { const b = pointThrough(base, chain(cell, part, L.P, L.lag)); ang = Math.atan2(q[1] - b[1], q[0] - b[0]); }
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
    loadRig(); if (!RIG || !RIG.forms[id]) return false;
    let ff = fakeFighters[id + '|' + (o.key || '')];
    if (!ff) ff = fakeFighters[id + '|' + (o.key || '')] = { def: { id, color: o.color || '#9ad7ff', awakenColor: o.awakenColor }, __v12: null };
    ff.state = o.state || 'idle';
    ff.stateDur = o.dur || 60;
    ff.stateTimer = ff.stateDur * (1 - (o.p == null ? 0 : o.p));
    ff.animTick = o.tick == null ? Math.floor(now() / 16.667) : o.tick;
    ff.facing = o.facing || 1; ff.vx = 0; ff.vy = o.vy || 0; ff.awakened = !!o.awakened;
    ff.fastFall = !!o.fastFall; ff.airDash = !!o.airDash; ff.def.uKind = o.uKind;
    let scale = o.scale || 1;
    if (o.height) { const d = A.frameDims(id); if (d) scale = o.height / d.h; }
    return A.drawFighter(ctx, ff, x, y, scale, { alpha: o.alpha, noTrail: o.noTrail });
  };
  A.frameDims = function (id) {
    if (!RIG || !RIG.forms[id]) return null;
    const f = RIG.forms[id], c = f.cells[0];
    const top = c.j && c.j._top != null ? -c.j._top : 200;
    let w = 0; for (const k in c.parts) { const r = c.parts[k]; w = Math.max(w, Math.abs(r[4]), Math.abs(r[4] + r[2])); }
    return { w: 2 * w * f.ds, h: top * f.ds };
  };
  A.stats = function (id) {
    // distinct rendered poses reachable for a form: keyframe poses + loop poses + victory
    const names = new Set();
    for (const k in MOVES) MOVES[k].forEach(w => names.add(w[1]));
    for (const k in LOOPS) LOOPS[k][1].forEach(n => names.add(n));
    ['jump_up', 'jump_apex', 'fall', 'fastfall', 'land', 'guard_hit', 'airdash'].forEach(n => names.add(n));
    const V = window.V12_VICTORY_POSE; for (const k in V.variants) V.variants[k].forEach(w => names.add(w[1]));
    return { poses: names.size, moves: Object.keys(MOVES).length + Object.keys(LOOPS).length + 2, cells: RIG && RIG.forms[id] ? RIG.forms[id].cells.length : 0 };
  };
  A.states = function () { return Object.keys(MOVES).concat(Object.keys(LOOPS), ['jump', 'fall', 'victory']); };
  window.ANIM_V12 = A;
  loadRig();
})();
