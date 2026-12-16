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
  // idle / locomotion (v12.1: crisp 8-frame ninja run cycle)
  P('idle_a', 0, {}); P('idle_b', 0, { sy: 0.972, sx: 1.015, t: 2.5, h: -2, af: -4, ab: 3 }); P('idle_c', 0, { sy: 0.992, t: -1.5, h: 2, af: 3, ab: -2 });
  // 8-phase ninja run: strong forward lean, wide alternating knee-drive/back-kick, opposite arm swing, footfall bounce
  P('run_1', 1, { r: 15, t: 7, h: -6, y: 1, sx: 1.04, sy: 0.95, lf: -34, lb: 28, af: 24, ab: -34, w: -10 });   // L contact
  P('run_2', 1, { r: 17, t: 9, h: -7, y: 2, sx: 1.06, sy: 0.93, lf: -14, lb: 34, af: 14, ab: -38, w: -14 });   // L down/push
  P('run_3', 1, { r: 16, t: 8, h: -6, y: -3, sx: 0.96, sy: 1.05, lf: 10, lb: -8, af: -6, ab: -22, w: -8 });    // L passing/drive
  P('run_4', 1, { r: 14, t: 6, h: -5, y: -7, sx: 0.94, sy: 1.07, lf: 30, lb: -32, af: -28, ab: 18, w: 6 });    // L flight/high-point
  P('run_5', 1, { r: 15, t: 7, h: -6, y: 1, sx: 1.04, sy: 0.95, lf: 28, lb: -34, af: -32, ab: 24, w: 8 });     // R contact
  P('run_6', 1, { r: 17, t: 9, h: -7, y: 2, sx: 1.06, sy: 0.93, lf: 34, lb: -14, af: -36, ab: 14, w: 12 });    // R down/push
  P('run_7', 1, { r: 16, t: 8, h: -6, y: -3, sx: 0.96, sy: 1.05, lf: -8, lb: 10, af: -20, ab: -6, w: 4 });     // R passing/drive
  P('run_8', 1, { r: 14, t: 6, h: -5, y: -7, sx: 0.94, sy: 1.07, lf: -32, lb: 30, af: 18, ab: -28, w: -8 });   // R flight/high-point
  // legacy aliases
  P('run_a', 1, { r: 15, t: 7, lf: -32, lb: 26, af: 22, ab: -32 }); P('run_b', 1, { r: 14, y: -6, sy: 1.06, sx: 0.95 });
  P('run_c', 1, { r: 15, t: 7, lf: 26, lb: -32, af: -30, ab: 22 }); P('run_d', 1, { r: 14, y: -5, sy: 1.05, sx: 0.96, t: 6 });
  P('dash_in', 1, { r: 18, x: -5, sx: 1.15, sy: 0.87, ab: -28, af: -16 }); P('dash_mid', 1, { r: 24, sx: 1.25, sy: 0.83, ab: -44, af: -30, lb: 28, lf: -14 });
  P('dash_out', 0, { r: 6, x: 4, sx: 0.95, sy: 1.05 });
  P('airdash', 4, { r: 28, sx: 1.26, sy: 0.82, ab: -46, af: -34, lb: 30, lf: 12 });
  P('jump_crouch', 5, { sy: 0.82, sx: 1.12, y: 2 }); P('jump_up', 4, { sy: 1.14, sx: 0.91, lb: -12, lf: -22, af: -12 });
  P('jump_apex', 4, { r: -4, lb: 12, lf: -8, af: -18, ab: -14 }); P('fall', 4, { lf: 16, lb: -8, af: -26, ab: -34, r: 4 });
  P('fastfall', 4, { sy: 1.2, sx: 0.85, af: -62, ab: -66, lf: 4, lb: -4, r: 0, y: 0 });
  P('land', 5, { sy: 0.82, sx: 1.16, y: 2 });
  // defense / damage
  P('guard', 5, { x: -2, t: -6, h: -4, af: -10, sx: 0.98 }); P('guard_hit', 5, { x: -8, t: -13, h: -10, af: -18, sx: 0.94, sy: 0.96 });
  P('hurt_a', 7, { r: -14, x: -8, t: -14, h: -18, af: 20, ab: 24 }); P('hurt_b', 7, { r: -5, x: -2, t: -4, h: -6 });
  P('kd_fly', 7, { r: -44, y: -16, t: -10, h: -14, af: 32, ab: 38, lf: -22 }); P('kd_ground', 7, { r: -86, y: -7, x: -10, sx: 1, sy: 1, h: -6, af: 10 });
  P('kd_rise', 5, { sy: 0.8, sx: 1.1, y: 2, t: 10 });
  P('gb_a', 7, { r: -9, x: -4, h: -18, t: -6, af: 26, ab: 30, sy: 0.96 }); P('gb_b', 7, { r: 7, x: 3, h: 14, t: 6, af: 30, ab: 24, sy: 0.95 });
  P('gb_c', 7, { r: -2, sy: 0.9, sx: 1.05, h: -24, t: 10, af: 34, ab: 36 });
  P('charge_a', 6, { sy: 0.94, sx: 1.05, t: 5, af: -8, ab: -8 }); P('charge_b', 5, { sy: 0.9, sx: 1.08, t: 9, af: -18, ab: -18 });
  P('aw_crouch', 5, { sy: 0.78, sx: 1.14, y: 3, t: 15, h: 9 }); P('aw_burst', 6, { sy: 1.16, sx: 0.88, y: -8, ab: -44, af: -44, h: -12 });
  P('aw_hold', 6, { sy: 1.04, ab: -18, af: -18 });
  // melee strings (v12.1: snappy anticipation windup -> explosive snap strike -> impact hold -> follow-through)
  P('j1_w', 0, { x: -5, t: -11, af: 24, ab: -12, sx: 0.94, sy: 0.96, w: 18 });
  P('j1_s', 2, { x: 10, t: 12, af: -20, ab: -16, sx: 1.12, sy: 0.95, w: -24 });
  P('j1_r', 2, { x: 4, t: 3, af: -6 });
  P('j2_w', 2, { x: -4, t: -13, af: 28, lf: 10, sx: 0.95, w: 22 });
  P('j2_s', 3, { x: 12, t: 13, af: -22, lf: -16, sx: 1.12, sy: 0.95, w: -26 });
  P('j2_r', 1, { x: 4, r: 5 });
  P('j3_w', 1, { x: -7, r: -10, af: 20, ab: 16, sx: 0.94, sy: 0.95 });
  P('j3_s', 3, { x: 15, r: 14, af: -24, lf: -22, sx: 1.16, sy: 0.92, w: -28 });
  P('j3_r', 2, { x: 5, r: 4 });
  P('j4_w', 5, { sy: 0.84, sx: 1.11, x: -8, t: -18, af: 22, w: 28 });
  P('j4_c', 5, { sy: 0.81, sx: 1.13, x: -10, t: -20, af: 28, ab: -14, w: 32 });
  P('j4_s', 6, { x: 20, r: 12, sx: 1.22, sy: 0.9, t: 18, af: -24, w: -34 });
  P('j4_r', 2, { x: 7, t: 5 });
  P('fj_w', 1, { x: -10, r: -12, sx: 0.92, sy: 0.94, af: 20 });
  P('fj_s', 2, { x: 22, r: 20, sx: 1.26, sy: 0.86, af: -22, ab: -30, lb: 22 });
  P('fj_r', 1, { x: 7, r: 5 });
  P('wj_w', 5, { sy: 0.82, sx: 1.12, t: 10, af: 18 });
  P('wj_s', 2, { r: -26, y: -12, sy: 1.16, sx: 0.92, af: -54, t: -12, w: -24 });
  P('wj_r', 4, { y: -5, r: -7 });
  P('wj2_w', 4, { r: 8, sy: 0.92, af: 16 });
  P('wj2_s', 3, { r: -32, y: -16, sy: 1.16, af: -48, w: -28 });
  P('wj3_s', 6, { r: -22, y: -18, sy: 1.2, ab: -44, af: -58 });
  P('sj_w', 1, { sy: 0.88, x: -5, t: -8 });
  P('sj_s', 3, { sy: 0.76, sx: 1.22, y: 7, r: 11, lf: -34, af: 16 });
  P('sj_r', 5, { sy: 0.9 });
  P('sj2_w', 5, { sy: 0.84, sx: 1.08 });
  P('sj2_s', 2, { sy: 0.78, sx: 1.2, y: 7, r: 15, af: 14 });
  P('sj3_s', 6, { sy: 0.84, sx: 1.24, y: 5, t: 14 });
  P('air_w', 4, { r: -12, af: 20, sy: 1.05 });
  P('air_s', 2, { r: 14, sx: 1.14, af: -18, w: -20 });
  P('air2_s', 3, { r: 20, sx: 1.12, lf: -22, af: -14 });
  P('air3_w', 4, { r: -16, ab: -24, af: -24 });
  P('air3_s', 6, { r: 24, sx: 1.16, sy: 0.92, af: -26 });
  P('slam_w', 4, { r: -26, y: -8, sy: 1.14, af: -56, ab: -46 });
  P('slam_s', 3, { r: 52, sy: 0.88, sx: 1.15, af: 26 });
  // ninjutsu (U) / supers (I) — v12.1 4-phase Chidori/Rasengan choreography:
  // (a) crouch/hand-seal windup -> (b) vibrating low-hand chakra gather -> (c) extreme horizontal forward lunge -> (d) dramatic follow-through
  P('u_w', 5, { sy: 0.84, sx: 1.1, y: 2, t: 10, h: 6, af: 18, ab: -14 });
  P('u_c', 6, { sy: 0.87, sx: 1.08, y: 2, r: 6, t: 12, h: -4, af: 22, ab: -28 });
  P('u_s', 6, { x: 18, r: 20, sx: 1.22, sy: 0.88, t: 12, h: -8, af: -22, ab: -38, lb: 24, lf: -14 });
  P('u_throw', 2, { x: 10, r: 10, t: 12, af: -24, ab: -16, sx: 1.12 });
  P('u_r', 2, { x: 6, r: 6, t: 4, af: -10 });
  P('wu_s', 6, { r: -20, y: -14, af: -56, ab: -42, sy: 1.16, sx: 0.92 });
  P('su_w', 5, { sy: 0.82, sx: 1.12, y: 3, t: 12, af: 16 });
  P('su_c', 6, { sy: 0.8, sx: 1.14, y: 4, t: 15, af: 24, ab: -24 });
  P('su_s', 6, { x: 12, sy: 0.84, sx: 1.22, y: 5, r: 16, t: 18, af: -18, ab: -34 });
  P('airu_w', 4, { r: -14, sy: 1.04, af: 18, ab: -18 });
  P('airu_c', 6, { r: -6, sy: 0.96, sx: 1.06, af: 22, ab: -26 });
  P('airu_s', 6, { r: 22, x: 16, sx: 1.22, sy: 0.86, af: -24, ab: -38, lf: -18, lb: 22 });
  P('i_w', 5, { sy: 0.8, sx: 1.14, y: 3, t: 12, h: 8, af: 20, ab: -16 });
  P('i_c', 6, { sy: 0.84, sx: 1.12, y: 3, r: 9, t: 14, h: -5, af: 28, ab: -34, lf: -12, lb: 16 });
  P('i_s', 6, { x: 24, r: 26, sx: 1.28, sy: 0.84, t: 14, h: -12, af: -28, ab: -46, lb: 30, lf: -18 });
  P('i_h', 2, { x: 12, r: 10, t: 8, af: -18, sx: 1.06 });
  P('wi_s', 6, { r: -24, y: -18, sy: 1.22, sx: 0.88, ab: -56, af: -66 });
  P('si_w', 5, { sy: 0.78, sx: 1.16, y: 4, t: 14, af: 20 });
  P('si_c', 6, { sy: 0.76, sx: 1.18, y: 5, t: 18, af: 26, ab: -28 });
  P('si_s', 6, { x: 14, sy: 0.8, sx: 1.28, y: 6, r: 22, t: 20, af: -22, ab: -38 });
  // victory poses (v12.1: 6 canon archetype timelines)
  P('v_turn', 0, { r: 0, h: 5, t: -2 });
  P('v_crouch', 5, { sy: 0.86, sx: 1.08, y: 2, h: 6, t: 9 });
  P('v_rise', 4, { y: -24, sy: 1.12, sx: 0.93, ab: -32, af: -44 });
  P('v_pose', 6, { sy: 1.06, af: -52, ab: -12, h: -6, t: -4 });
  P('v_cool', 0, { t: -4, h: -9, af: 8, ab: -6, sx: 0.99 });
  P('v_strike', 2, { x: 6, t: 8, af: -26, w: -22, sx: 1.06 });
  P('v_fold', 0, { t: -3, h: -7, af: 14, ab: 12, sy: 1.02 });
  P('v_float', 6, { y: -26, sy: 1.05, sx: 0.97, af: -38, ab: -38, h: -8, lf: 8, lb: -6 });
  P('v_float_b', 6, { y: -22, sy: 1.04, sx: 0.98, af: -34, ab: -34, h: -6, lf: 6, lb: -4 });
  P('v_bow', 5, { sy: 0.94, sx: 1.03, t: 14, h: 12, af: 10, ab: -8 });
  P('v_salute', 6, { sy: 1.03, t: -3, h: -4, af: -36, ab: 10 });
  P('v_flex', 6, { sy: 1.08, sx: 1.06, t: -6, h: -10, af: -48, ab: -46 });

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
    upAtk2: [W(0, 'wj_r'), W(0.16, 'wj2_w', 'out'), W(0.38, 'wj2_s', 'back', 's'), W(0.74, 'wj2_s', 'lin', 's'), W(1, 'wj_r', 'io')],
    upAtk3: [W(0, 'wj_r'), W(0.2, 'wj2_w', 'out', 'g'), W(0.42, 'wj3_s', 'expo', 'sa'), W(0.78, 'wj3_s', 'lin', 's'), W(1, 'jump_apex', 'io')],
    downAtk: [W(0, 'idle_a'), W(0.16, 'sj_w', 'out'), W(0.38, 'sj_s', 'back', 's'), W(0.72, 'sj_s', 'lin', 's'), W(1, 'sj_r', 'io')],
    downAtk2: [W(0, 'sj_r'), W(0.16, 'sj2_w', 'out'), W(0.38, 'sj2_s', 'back', 's'), W(0.72, 'sj2_s', 'lin', 's'), W(1, 'run_1', 'io')],
    downAtk3: [W(0, 'sj2_w'), W(0.22, 'sj2_w', 'sine', 'kg'), W(0.44, 'sj3_s', 'expo', 'sa'), W(0.78, 'sj3_s', 'lin', 's'), W(1, 'idle_a', 'io')],
    airAtk: [W(0, 'jump_apex'), W(0.18, 'air_w', 'out'), W(0.4, 'air_s', 'back', 's'), W(0.82, 'air_s', 'lin', 's'), W(1, 'jump_apex', 'io')],
    airAtk2: [W(0, 'air_s'), W(0.16, 'air_w', 'out'), W(0.38, 'air2_s', 'back', 's'), W(0.84, 'air2_s', 'lin', 's'), W(1, 'jump_apex', 'io')],
    airAtk3: [W(0, 'air2_s'), W(0.2, 'air3_w', 'out', 'g'), W(0.42, 'air3_s', 'expo', 'sa'), W(0.84, 'air3_s', 'lin', 's'), W(1, 'fall', 'io')],
    airDownAtk: [W(0, 'jump_apex'), W(0.22, 'slam_w', 'out', 'k'), W(0.42, 'slam_s', 'expo', 'sa'), W(0.85, 'slam_s', 'lin', 'sa'), W(1, 'slam_s', 'lin')],
    // 4-phase specials & supers: windup (<0.26) -> charge (0.26..0.50) -> release (0.50..0.80) -> recover (0.80..1.0)
    spec: [W(0, 'idle_a'), W(0.14, 'u_w', 'out'), W(0.26, 'u_w', 'sine', 'k'), W(0.5, 'u_c', 'sine', 'kg'), W(0.62, 'u_s', 'expo', 'sag'), W(0.8, 'u_s', 'lin', 'ag'), W(0.92, 'u_r', 'io'), W(1, 'idle_a')],
    specThrow: [W(0, 'idle_a'), W(0.14, 'u_w', 'out'), W(0.26, 'u_w', 'sine'), W(0.48, 'u_c', 'sine', 'g'), W(0.6, 'u_throw', 'expo', 's'), W(0.8, 'u_throw', 'lin'), W(1, 'u_r')],
    airSpec: [W(0, 'jump_apex'), W(0.14, 'airu_w', 'out'), W(0.26, 'airu_w', 'sine', 'k'), W(0.5, 'airu_c', 'sine', 'kg'), W(0.62, 'airu_s', 'expo', 'sag'), W(0.8, 'airu_s', 'lin', 'ag'), W(1, 'fall', 'io')],
    upSpec: [W(0, 'idle_a'), W(0.14, 'u_w', 'out'), W(0.26, 'u_w', 'sine', 'k'), W(0.5, 'u_c', 'sine', 'kg'), W(0.62, 'wu_s', 'expo', 'sag'), W(0.8, 'wu_s', 'lin', 'ag'), W(1, 'jump_apex', 'io')],
    subSpec: [W(0, 'idle_a'), W(0.14, 'su_w', 'out'), W(0.26, 'su_w', 'sine', 'k'), W(0.5, 'su_c', 'sine', 'kg'), W(0.62, 'su_s', 'expo', 'sag'), W(0.8, 'su_s', 'lin', 'ag'), W(1, 'idle_a', 'io')],
    super: [W(0, 'idle_a'), W(0.12, 'i_w', 'out'), W(0.26, 'i_w', 'sine', 'k'), W(0.5, 'i_c', 'sine', 'kg'), W(0.6, 'i_s', 'expo', 'sag'), W(0.8, 'i_s', 'lin', 'ag'), W(0.9, 'i_h', 'io', 'g'), W(1, 'idle_a')],
    upSuper: [W(0, 'idle_a'), W(0.12, 'i_w', 'out'), W(0.26, 'i_w', 'sine', 'k'), W(0.5, 'i_c', 'sine', 'kg'), W(0.6, 'wi_s', 'expo', 'sag'), W(0.8, 'wi_s', 'lin', 'ag'), W(1, 'jump_apex', 'io')],
    downSuper: [W(0, 'idle_a'), W(0.12, 'si_w', 'out'), W(0.26, 'si_w', 'sine', 'k'), W(0.5, 'si_c', 'sine', 'kg'), W(0.6, 'si_s', 'expo', 'sag'), W(0.8, 'si_s', 'lin', 'ag'), W(1, 'idle_a', 'io')],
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

  // Canon victory pose variants + 96-form profile wiring
  const VIC_VARIANTS = {
    hype: [W(0, 'idle_a'), W(0.14, 'v_crouch', 'out'), W(0.32, 'v_rise', 'expo', 'a'), W(0.48, 'v_rise', 'sine'), W(0.64, 'v_crouch', 'in'), W(0.82, 'v_pose', 'back', 'g'), W(1, 'v_pose', 'lin', 'g')],
    blade_cool: [W(0, 'idle_a'), W(0.18, 'v_turn', 'io'), W(0.36, 'v_crouch', 'out'), W(0.56, 'v_strike', 'expo', 's'), W(0.74, 'v_strike', 'lin'), W(0.9, 'v_cool', 'io'), W(1, 'v_cool', 'lin')],
    stoic_fold: [W(0, 'idle_a'), W(0.22, 'v_turn', 'io'), W(0.52, 'v_fold', 'out', 'g'), W(0.8, 'v_fold', 'sine', 'g'), W(1, 'v_fold', 'lin')],
    celestial_float: [W(0, 'idle_a'), W(0.2, 'u_w', 'out'), W(0.46, 'v_float', 'expo', 'ag'), W(0.74, 'v_float_b', 'sine', 'g'), W(1, 'v_float', 'sine', 'g')],
    martial_salute: [W(0, 'idle_a'), W(0.2, 'v_bow', 'out'), W(0.46, 'v_bow', 'sine'), W(0.72, 'v_salute', 'back', 'g'), W(1, 'v_salute', 'lin')],
    casual_rogue: [W(0, 'idle_a'), W(0.18, 'v_turn', 'io'), W(0.42, 'v_crouch', 'out'), W(0.66, 'v_flex', 'back', 'g'), W(0.86, 'v_cool', 'io'), W(1, 'v_cool', 'lin')],
    // legacy aliases
    cool: [W(0, 'idle_a'), W(0.2, 'v_turn', 'io'), W(0.42, 'v_crouch', 'io'), W(0.62, 'v_strike', 'back', 's'), W(0.8, 'v_strike', 'lin'), W(1, 'v_cool', 'io')],
    jutsu: [W(0, 'idle_a'), W(0.18, 'u_w', 'out'), W(0.4, 'charge_a', 'sine', 'g'), W(0.58, 'v_pose', 'expo', 'a'), W(0.8, 'v_pose', 'lin', 'g'), W(1, 'aw_hold', 'io', 'g')],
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
    fwdAtk: [-62, 52, 56, 18, -50, 18, 1],
    upAtk: [76, -112, 52, 16, -58, 10, -1],
    upAtk2: [82, -120, 56, 17, -64, 10, -1],
    upAtk3: [92, -130, 64, 20, -70, 12, -1],
    downAtk: [-22, 92, 48, 15, -28, 12, 1],
    downAtk2: [88, -28, 52, 16, -30, 12, -1],
    downAtk3: [-34, 100, 60, 19, -32, 16, 1],
    airAtk: [-78, 60, 48, 14, -54, 10, 1],
    airAtk2: [70, -70, 52, 15, -56, 10, -1],
    airAtk3: [-102, 78, 60, 18, -56, 14, 1],
    airDownAtk: [-132, 92, 64, 21, -48, 12, 1],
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

  A.POSES = POSES; A.MOVES = MOVES; A.LOOPS = LOOPS; A.FORM_STYLE = FORM_STYLE;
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
  // returns {A: pose(cell a), B: pose(cell b)|null, mix, fx, pose(blended transforms)}
  function sampleTimeline(tl, p, segFramesTotal) {
    p = Math.max(0, Math.min(1, p));
    let i = 1; while (i < tl.length - 1 && tl[i][0] < p) i++;
    const k0 = tl[i - 1], k1 = tl[i];
    const span = Math.max(1e-4, k1[0] - k0[0]);
    const lt = Math.max(0, Math.min(1, (p - k0[0]) / span));
    const e = (E[k1[2]] || E.io)(lt);
    const pa = POSES[k0[1]] || POSES.idle_a, pb = POSES[k1[1]] || POSES.idle_a;
    // cell crossfade window: ~4 frames into the segment for crisp GBA/DS snap
    const segFrames = Math.max(1, span * (segFramesTotal || 30));
    const cf = Math.min(1, lt * segFrames / 4);
    return { pa, pb, e, cf: pa.c === pb.c ? 1 : cf, fx: k1[3] || '', lt, p };
  }
  function sampleLoop(loop, tick) {
    const per = loop[0], arr = loop[1];
    const ph = ((tick % per) + per) % per / per * arr.length;
    const i = Math.floor(ph), lt = ph - i;
    const pa = POSES[arr[i % arr.length]], pb = POSES[arr[(i + 1) % arr.length]];
    return { pa, pb, e: E.sine(lt), cf: pa.c === pb.c ? 1 : Math.min(1, lt * 4), fx: '', lt, p: (ph / arr.length) };
  }

  // Resolve fighter state -> sample
  function fighterSample(f, sub) {
    const st = f.state || 'idle';
    const dur = f.stateDur > 0 ? f.stateDur : 0;
    const p = dur ? Math.max(0, Math.min(1, 1 - (f.stateTimer - sub) / dur)) : 0;
    const tick = (f.animTick || 0) + sub;
    if (st === 'jump' || st === 'fall') {
      if (f.fastFall) return { pa: POSES.fastfall, pb: POSES.fastfall, e: 1, cf: 1, fx: 'a', lt: 1, p: 1 };
      const vy = f.vy || 0;
      if (vy < -3) { const k = Math.min(1, (-vy - 3) / 8); return { pa: POSES.jump_apex, pb: POSES.jump_up, e: k, cf: 1, fx: '', lt: k, p: k }; }
      const k = Math.max(0, Math.min(1, (vy + 3) / 9));
      return { pa: POSES.jump_apex, pb: POSES.fall, e: E.io(k), cf: 1, fx: '', lt: k, p: k };
    }
    if (st === 'dash' && f.airDash) return sampleTimeline(MOVES.airdash, p, dur);
    if (st === 'victory') return sampleTimeline(victoryTimeline(f.def ? (f.def.awakenSpriteId && f.awakened ? f.def.awakenSpriteId : f.def.id) : 'x'), dur ? p : 1, dur || 120);
    if (st === 'spec' && f.def && THROW_KINDS.includes(f.def.uKind)) return sampleTimeline(MOVES.specThrow, p, dur);
    if (MOVES[st]) return sampleTimeline(MOVES[st], p, dur || 30);
    if (LOOPS[st]) {
      if (st === 'guard' && f.guardHitT > 0) return { pa: POSES.guard_hit, pb: POSES.guard, e: 1 - f.guardHitT, cf: 1, fx: 'k', lt: 0, p: 0 };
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
      m = f.__v12 = { st: null, timer: -1, tick: -1, tChange: now(), trail: [], lastP: null, land: 0, prevState: '', rim: null, lag: 0, last: null, entered: false };
    }
    return m;
  }
  function subframe(m, f) {
    const t = now();
    m.entered = false;
    if (f.state !== m.st || f.stateTimer !== m.timer || f.animTick !== m.tick) {
      if (f.state !== m.st) {
        if ((m.st === 'fall' || m.st === 'jump' || m.st === 'airDownAtk') && (f.state === 'idle' || f.state === 'walk')) m.land = 9;
        m.prevState = m.st;
        m.entered = true;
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
    const spec = MELEE_ARCS[f.state];
    if (!spec) return;
    const p = s.p != null ? s.p : 0.5;
    // active strike window
    if (p < 0.24 || p > 0.84) return;
    const t = Math.max(0, Math.min(1, (p - 0.24) / 0.56));
    const fade = t < 0.16 ? (t / 0.16) : (1 - Math.pow((t - 0.16) / 0.84, 1.35));
    if (fade <= 0.03) return;

    const fs = FORM_STYLE[id] || { style: 'taijutsu', col: (f.def && f.def.color) || '#f97316', core: '#ffffff', ink: '#1e1b2e' };
    const mainCol = (f.awakened && f.def && f.def.awakenColor) || col || fs.col;
    const coreCol = fs.core || '#ffffff';
    const inkCol = fs.ink || '#111827';

    // Anchor pivot near torso/limb midpoint in facing-aligned logical px
    const isLow = f.state === 'downAtk' || f.state === 'downAtk2' || f.state === 'downAtk3';
    const pt = isLow ? (cell.j.foot_front || cell.j.hip) : (cell.j.weapon_tip || cell.j.hand_front || cell.j.chest);
    const part = isLow ? 'leg_front' : (cell.j.weapon_tip ? 'weapon' : 'arm_front');
    let cx = spec[5] * scale, cy = spec[4] * scale;
    if (pt) {
      const q = pointThrough(pt, chain(cell, part, P, 0));
      const k = form.ds * scale;
      const px = q[0] * P.sx * k, py = q[1] * P.sy * k;
      const rr = P.r * D2R, cs = Math.cos(rr), sn = Math.sin(rr);
      const ax = px * cs - py * sn + P.x * scale;
      const ay = px * sn + py * cs + P.y * scale;
      cx = ax * 0.42 + spec[5] * scale * 0.58;
      cy = ay * 0.58 + spec[4] * scale * 0.42;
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
    else if (st === 'super' || st === 'upSuper' || st === 'downSuper' || st === 'subSpec') {
      const kinds = ((f.def && f.def.iKind) || '') + ' ' + ((f.def && f.def.uKind) || '');
      if (SMOKE_SUPER_FORMS[id] || SMOKE_KIND_RE.test(kinds)) sc = 1.15;
    }
    if (sc > 0) {
      try { window.VFX_V12.spawn('smoke_puff_anime', { x, y: y - 35, facing, scale: sc }); } catch (e) { }
    }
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
    const facing = f.facing || 1;
    if (!reflect && !opts.noTrail && m.entered) maybeSpawnSmoke(f, id, x, y, facing);
    const s = fighterSample(f, sub);
    const P = blended(s, m.P || (m.P = Object.assign({}, Z)));
    // procedural layers
    if (m.land > 0 && (f.state === 'idle' || f.state === 'walk')) {
      const k = m.land / 9; P.sy *= 1 - 0.14 * k; P.sx *= 1 + 0.12 * k;
    }
    let shake = 0;
    if (s.fx.indexOf('k') >= 0) shake = Math.sin((f.animTick + sub) * 2.8) * 1.9;
    const alpha = opts.alpha == null ? 1 : opts.alpha;
    // Cloth / headband ribbon whip lag with velocity + run-stride flutter
    let spd = (f.vx || 0) * facing;
    if (f.state === 'walk' && Math.abs(spd) < 1) spd = 4.5;
    else if (f.state === 'dash' && Math.abs(spd) < 1) spd = 9.5;
    const flutter = (f.state === 'walk' || f.state === 'dash') ? Math.sin((f.animTick + sub) * 0.68) * (f.state === 'dash' ? 7 : 5.5) : 0;
    const targetLag = Math.max(-30, Math.min(34, -spd * 2.4 + flutter)) * D2R;
    m.lag += (targetLag - m.lag) * 0.24;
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
      const tcol = col || (FORM_STYLE[id] && FORM_STYLE[id].col) || (f.def.color || '#9ad7ff');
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
    // --- body motion smear ghosts during fast strike segments
    if (!reflect && s.fx.indexOf('s') >= 0 && s.lt < 0.5 && MOVES[f.state]) {
      const dur = f.stateDur || 30;
      const p = 1 - (f.stateTimer - sub) / dur;
      const simg = tinted(id, img, col || (FORM_STYLE[id] && FORM_STYLE[id].col) || '#ffffff');
      for (let k = 2; k >= 1; k--) {
        const ps = sampleTimeline(MOVES[f.state], p - k * 0.025, dur);
        const PP = blended(ps, Object.assign({}, Z));
        PP.sx *= 1 + 0.05 * k;
        ctx.save();
        ctx.globalAlpha = alpha * (0.28 - k * 0.09) * (1 - s.lt / 0.5);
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
    // --- crisp anime crescent smear arc overlaid on active melee strikes
    if (!reflect && MELEE_ARCS[f.state] && s.fx.indexOf('s') >= 0) {
      const domCell = form.cells[(s.cf >= 0.5 ? s.pb.c : s.pa.c)] || form.cells[0];
      ctx.save();
      ctx.scale(facing, 1);
      drawCrescentSmear(ctx, id, f, form, domCell, P, s, scale, alpha, col);
      ctx.restore();
    }
    ctx.restore();
    if (!reflect) m.last = { id, x: x + shake, y, scale, facing, P: Object.assign({}, P), c: (s.cf >= 0.5 ? s.pb.c : s.pa.c), lag: m.lag, t: now() };
    return true;
  };

  A.ownsAfterimages = function (f) { return !!(f && f.__v12 && f.__v12.last && now() - f.__v12.last.t < 200); };

  A.rim = function (f, color, strength, frames) {
    const m = mem(f); m.rim = { color, a: strength == null ? 1 : strength, frames: frames || 12 };
  };

  // Expose choreography phase for VFX_V12 hand-anchored charge / lunge-wrap syncing
  const SPECIAL_STATES = { spec: 1, upSpec: 1, subSpec: 1, airSpec: 1, super: 1, upSuper: 1, downSuper: 1 };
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
    ff.facing = o.facing || 1;
    ff.vx = o.vx != null ? o.vx : ((ff.state === 'walk' ? 4.5 : (ff.state === 'dash' ? 9.5 : 0)) * ff.facing);
    ff.vy = o.vy || 0; ff.awakened = !!o.awakened;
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
