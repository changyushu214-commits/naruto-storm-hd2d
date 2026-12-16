/* VFX_V12 — procedural multi-frame animated VFX (original designs, no external assets).
 * API: VFX_V12.spawn(kind,{x,y,facing,owner,anchor,scale,dur,loop}) / update() / draw(ctx)
 *      VFX_V12.drawProjectile(ctx,p,tk) -> true if kind mapped (use inside drawCustomProjectiles)
 *      VFX_V12.has(kind), VFX_V12.kinds(), VFX_V12.fighters = () => [p1,p2] (for rim light)
 * Every effect: birth -> peak -> dissipate, additive glow, rim-light on nearby fighters.
 * No text is drawn. Pools + caps keep 60fps. */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2, MAX_FX = 56, MAX_PART = 420;

  // ---------- v13 HD VFX sprite parts (V12 asset bundle + preview fallback) ----------
  var HD_NAMES = [
    'smoke_hd', 'log_hd', 'rasengan_hd', 'rasenshuriken_hd', 'fireball_hd',
    'lightning_hd', 'water_hd', 'wind_hd', 'kamui_hd', 'bijuudama_hd',
    'slash_blue_hd', 'slash_cyan_hd', 'slash_violet_hd',
    'beam_fire_hd', 'beam_lightning_hd', 'burst_chakra_hd', 'burst_crimson_hd',
    'dragon_water_hd', 'shark_hd', 'sand_wave_hd', 'toad_hd', 'buddha_hd'
  ];
  var hdFallback = {}, hdPreloaded = false;
  function hdImg(name) {
    if (!name) return null;
    var key = 'vfx_hd/' + name + '.webp';
    var V12 = root.V12;
    if (V12 && typeof V12.image === 'function') {
      if (!hdPreloaded && typeof V12.preload === 'function') {
        hdPreloaded = true;
        try { V12.preload('vfx_hd/'); } catch (e) {}
      }
      if (!V12.has || V12.has(key)) {
        var im = V12.image(key);
        if (im && im.complete && im.naturalWidth > 0) return im;
        return null;
      }
    }
    var fb = hdFallback[name];
    if (fb === undefined && typeof Image !== 'undefined') {
      fb = new Image();
      fb.decoding = 'async';
      fb.onerror = function () { hdFallback[name] = false; };
      fb.src = 'hd_parts/' + name + '.webp';
      hdFallback[name] = fb;
    }
    return (fb && fb.complete && fb.naturalWidth > 0) ? fb : null;
  }
  function drawHdSprite(c, name, x, y, w, h, rot, alpha, comp) {
    var im = hdImg(name);
    if (!im) return false;
    c.save();
    if (comp) c.globalCompositeOperation = comp;
    c.globalAlpha = clamp(alpha === undefined ? 1 : alpha, 0, 1);
    c.translate(x, y);
    if (rot) c.rotate(rot);
    c.imageSmoothingEnabled = true;
    if (c.imageSmoothingQuality) c.imageSmoothingQuality = 'high';
    c.drawImage(im, -w * .5, -h * .5, w, h);
    c.restore();
    return true;
  }
  function orbHdName(d) {
    if (d.hd) return d.hd;
    if (d.el === 'chakra' || d.el === 'holy') return 'rasengan_hd';
    if (d.el === 'wind') return 'rasenshuriken_hd';
    if (d.el === 'fire' || d.el === 'lava') return 'fireball_hd';
    if (d.el === 'lightning') return 'lightning_hd';
    if (d.el === 'water') return 'water_hd';
    if (d.el === 'dark' || d.el === 'ink' || d.el === 'chakraP' || d.el === 'chakraR') return 'bijuudama_hd';
    return null;
  }

  // element palettes: [core, mid, edge, rim]
  var PAL = {
    fire: ['#fff7c2', '#ffb02e', '#e8431a', '#ff8a3c'],
    water: ['#e6fbff', '#58c8ff', '#1f6fe0', '#5fd0ff'],
    wind: ['#f4fff4', '#a8f0c8', '#4fbf9a', '#9bf0c8'],
    lightning: ['#ffffff', '#c9d8ff', '#6f7dff', '#9fb0ff'],
    earth: ['#f1e2bd', '#b98b4e', '#6b4a28', '#d9a85e'],
    sand: ['#fff2c8', '#e8c26a', '#a9803a', '#f0cf7a'],
    lava: ['#fff0a0', '#ff7a1a', '#a31d0c', '#ff6a2a'],
    ink: ['#9aa0b8', '#2a2e44', '#07080f', '#8a90d8'],
    chakra: ['#ffffff', '#7fe3ff', '#2d7bff', '#7fd8ff'],
    chakraR: ['#fff0f0', '#ff8aa0', '#d01848', '#ff7090'],
    chakraP: ['#fff0ff', '#d78bff', '#7a2ad8', '#c890ff'],
    chakraG: ['#f6ffe8', '#b8f060', '#3c9a2a', '#a8e060'],
    dark: ['#d8c0ff', '#6a2aa8', '#14061f', '#a060e0'],
    holy: ['#ffffff', '#ffe27a', '#ff9a2a', '#ffe27a'],
    steel: ['#ffffff', '#cfd8e8', '#6b7894', '#dbe4f4'],
    wood: ['#eaffd0', '#7cc65a', '#3a7a2a', '#8fd070'],
    bug: ['#e0e0c0', '#6a7a3a', '#20280c', '#9aaa50']
  };

  function mul(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function env(t) { // birth(0-.18) peak(.18-.62) dissipate
    if (t < .18) { var u = t / .18; return 1 - (1 - u) * (1 - u); }
    if (t < .62) return 1;
    var d = (t - .62) / .38; return clamp(1 - d * d, 0, 1);
  }
  function glow(c, x, y, r, col, a) {
    if (a <= 0.01 || r < 1) return;
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }

  // ---------- particle pool ----------
  var parts = []; for (var i = 0; i < MAX_PART; i++) parts.push({ on: 0 });
  var pIdx = 0;
  function emit(x, y, vx, vy, life, size, col, kind, grav, add) {
    var p = parts[pIdx]; pIdx = (pIdx + 1) % MAX_PART;
    p.on = 1; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.max = life; p.size = size; p.col = col; p.kind = kind || 0; p.grav = grav || 0; p.add = add !== false; p.rot = Math.random() * TAU;
  }
  function updateParts() {
    for (var i = 0; i < MAX_PART; i++) { var p = parts[i]; if (!p.on) continue; p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.vx *= .97; p.rot += .15; if (--p.life <= 0) p.on = 0; }
  }
  function drawParts(c) {
    for (var i = 0; i < MAX_PART; i++) {
      var p = parts[i]; if (!p.on) continue;
      var k = p.life / p.max, a = k < .5 ? k * 2 : 1; c.globalAlpha = a;
      c.globalCompositeOperation = p.add ? 'lighter' : 'source-over'; c.fillStyle = c.strokeStyle = p.col;
      var s = p.size * (p.kind === 2 ? k : .6 + .4 * k);
      if (p.kind === 1) { // streak
        c.lineWidth = Math.max(1, s * .5); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 3, p.y - p.vy * 3); c.stroke();
      } else if (p.kind === 3) { // shard
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.beginPath(); c.moveTo(s, 0); c.lineTo(-s * .6, s * .5); c.lineTo(-s * .3, -s * .7); c.fill(); c.restore();
      } else { c.beginPath(); c.arc(p.x, p.y, s, 0, TAU); c.fill(); }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  // ---------- element decor: orbiting/rising elemental texture around radius r ----------
  function decor(c, el, r, age, rnd, E, n) {
    var P = PAL[el] || PAL.chakra; n = n || 7;
    for (var i = 0; i < n; i++) {
      var a0 = rnd() * TAU, sp = .06 + rnd() * .08, rr = r * (.35 + rnd() * .75), ang = a0 + age * sp * (i % 2 ? -1 : 1), s = r * (.12 + rnd() * .16);
      var x = Math.cos(ang) * rr, y = Math.sin(ang) * rr * .85;
      c.globalAlpha = E * (.55 + .4 * Math.sin(age * .3 + i));
      switch (el) {
        case 'fire': case 'lava': case 'holy':
          c.fillStyle = P[i % 2 ? 1 : 2]; c.beginPath(); c.moveTo(x, y - s * 1.8 - Math.sin(age * .5 + i) * s * .5); c.quadraticCurveTo(x + s, y, x, y + s * .6); c.quadraticCurveTo(x - s, y, x, y - s * 1.8); c.fill(); break;
        case 'water':
          c.strokeStyle = P[i % 2 ? 0 : 1]; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, s * 1.6, s * .6, ang, 0, TAU); c.stroke();
          c.fillStyle = P[0]; c.beginPath(); c.arc(x * 1.1, y - s, s * .3, 0, TAU); c.fill(); break;
        case 'wind': case 'wood':
          c.strokeStyle = P[i % 2]; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, rr, ang, ang + .9); c.stroke(); break;
        case 'lightning':
          c.strokeStyle = P[i % 2 ? 0 : 1]; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0);
          var bx = 0, by = 0, ba = rnd() * TAU + Math.floor(age / 3) * 1.7 + i; for (var k = 0; k < 4; k++) { bx += Math.cos(ba) * r * .3; by += Math.sin(ba) * r * .3; ba += (rnd() - .5) * 1.6; c.lineTo(bx, by); } c.stroke(); break;
        case 'earth': case 'sand': case 'bug':
          c.fillStyle = P[i % 3]; c.save(); c.translate(x, y); c.rotate(ang * 2); c.beginPath(); c.moveTo(s, 0); c.lineTo(s * .2, s * .9); c.lineTo(-s, s * .3); c.lineTo(-s * .5, -s * .8); c.closePath(); c.fill(); c.restore(); break;
        case 'ink': case 'dark':
          c.fillStyle = P[2]; c.beginPath(); c.arc(x, y, s * 1.1, 0, TAU); c.fill(); c.strokeStyle = P[1]; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x * .5, y * 1.4, 0, 0); c.stroke(); break;
        default: // chakra variants: spiral swirl
          c.strokeStyle = P[i % 2]; c.lineWidth = 2; c.beginPath();
          for (var q = 0; q < 10; q++) { var aa = ang + q * .22, rq = rr * (1 - q * .05); c.lineTo(Math.cos(aa) * rq, Math.sin(aa) * rq); } c.stroke();
      }
    }
  }

  // ---------- shapes ----------
  var S = {};
  S.orb = function (c, d, o) { // charged sphere / projectile body (v13 HD sprite + ink-edged fallback)
    var baseR = Math.max(11, d.r * o.scale);
    var r = baseR * (0.88 + .12 * Math.sin(o.age * .5)) * (.58 + .42 * o.E), P = PAL[d.el] || PAL.chakra;
    var isDark = (d.el === 'ink' || d.el === 'dark');
    glow(c, 0, 0, r * 2.3, isDark ? P[3] : P[2], (isDark ? .48 : .55) * o.E);
    glow(c, 0, 0, r * 1.45, P[1], (isDark ? .65 : .82) * o.E);
    // trail
    if (d.trail) {
      c.globalAlpha = (isDark ? .68 : .55) * o.E;
      var g = c.createLinearGradient(-r * 4.2, 0, 0, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, isDark ? P[3] : P[1]);
      c.fillStyle = g;
      c.beginPath(); c.moveTo(0, -r * .82); c.lineTo(-r * 4.2, 0); c.lineTo(0, r * .82); c.fill();
    }
    var hdName = orbHdName(d);
    if (hdName && hdImg(hdName)) {
      var sz = r * (hdName === 'rasenshuriken_hd' ? 2.85 : (hdName === 'bijuudama_hd' ? 2.75 : 2.55));
      var rot = hdName === 'rasenshuriken_hd' ? o.age * .34
        : (hdName === 'lightning_hd' ? Math.floor(o.age / 2) * 1.15
          : (hdName === 'water_hd' ? Math.sin(o.age * .25) * .18
            : (hdName === 'fireball_hd' ? o.age * .14 : o.age * .22)));
      drawHdSprite(c, hdName, 0, 0, sz, sz, rot, o.E * .98, 'source-over');
      if (!isDark) {
        drawHdSprite(c, hdName, 0, 0, sz * 1.06, sz * 1.06, -rot * .45, o.E * .32, 'lighter');
      }
      if (o.looping && o.age % 3 === 0) emit(o.wx - o.dir * r, o.wy + (Math.random() - .5) * r, -o.dir * 1.5, (Math.random() - .5) * 1.5, 16, 2 + Math.random() * 3, isDark ? P[3] : P[1], 2);
      return;
    }
    decor(c, d.el, r * 1.25, o.age, mul(o.seed), o.E, 8);
    // dark anime outer contour (source-over so it always pops over bright HD-2D stages)
    var prevOp = c.globalCompositeOperation;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = o.E * .92;
    c.strokeStyle = '#121521';
    c.lineWidth = Math.max(2.2, r * .13);
    c.beginPath(); c.arc(0, 0, r * .98, 0, TAU); c.stroke();
    // body fill
    c.fillStyle = isDark ? '#0b0d17' : P[1];
    c.beginPath(); c.arc(0, 0, r * .92, 0, TAU); c.fill();
    // crisp luminous rim ring (especially vivid for ink/dark & small-scale orbs)
    c.globalCompositeOperation = isDark ? 'source-over' : prevOp;
    c.globalAlpha = o.E;
    c.strokeStyle = isDark ? P[3] : P[0];
    c.lineWidth = Math.max(2, r * (isDark ? .15 : .1));
    c.beginPath(); c.arc(0, 0, r * .9, 0, TAU); c.stroke();
    if (isDark) {
      // inner bright specular rim arc + pale violet/silver core gleam
      c.strokeStyle = P[0]; c.lineWidth = Math.max(1.4, r * .07);
      c.beginPath(); c.arc(0, 0, r * .72, -2.3 + o.age * .08, -0.7 + o.age * .08); c.stroke();
      glow(c, 0, 0, r * .55, P[3], .7 * o.E);
    } else {
      // concentric spinning chakra/Rasengan inner ring + bright core
      c.globalAlpha = o.E * .85;
      c.strokeStyle = P[0]; c.lineWidth = Math.max(1.5, r * .08);
      c.beginPath(); c.arc(0, 0, r * .64, o.age * .18, o.age * .18 + TAU * .72); c.stroke();
      glow(c, 0, 0, r * .82, P[0], .95 * o.E);
      c.fillStyle = P[0]; c.globalAlpha = o.E * .95;
      c.beginPath(); c.arc(0, 0, r * .4, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = prevOp;
    if (o.looping && o.age % 3 === 0) emit(o.wx - o.dir * r, o.wy + (Math.random() - .5) * r, -o.dir * 1.5, (Math.random() - .5) * 1.5, 16, 2 + Math.random() * 3, isDark ? P[3] : P[1], 2);
  };
  S.burst = function (c, d, o) { // explosion (v13 HD burst sprites + shockwave)
    var P = PAL[d.el], R = d.r * o.scale, t = o.t, rnd = mul(o.seed);
    var rr = R * (1 - Math.pow(1 - clamp(t * 2.2, 0, 1), 3));
    if (t < .18) glow(c, 0, 0, R * 1.6, P[0], 1 - t / .18);
    glow(c, 0, 0, rr * 1.3, P[2], .6 * o.E); glow(c, 0, 0, rr * .9, P[1], .8 * o.E);
    var bHd = d.hd || (d.el === 'fire' || d.el === 'lava' || d.el === 'holy' ? 'fireball_hd'
      : (d.el === 'lightning' ? 'lightning_hd'
        : (d.el === 'water' ? 'water_hd'
          : (d.el === 'chakra' ? 'burst_chakra_hd'
            : ((d.el === 'chakraR' || d.el === 'chakraP' || d.el === 'dark' || d.el === 'ink') ? 'burst_crimson_hd' : null)))));
    if (bHd && hdImg(bHd)) {
      var isWide = (bHd === 'burst_chakra_hd' || bHd === 'burst_crimson_hd');
      var bw = rr * (isWide ? 2.45 : 2.15), bh = rr * (isWide ? 1.95 : 2.15);
      var rot = isWide ? 0 : ((rnd() - .5) * 1.2 + t * .5);
      drawHdSprite(c, bHd, 0, isWide ? -rr * .12 : 0, bw, bh, rot, o.E * .96, 'source-over');
      drawHdSprite(c, bHd, 0, isWide ? -rr * .12 : 0, bw * 1.08, bh * 1.08, isWide ? 0 : t * -.4, o.E * .32, 'lighter');
    }
    c.globalAlpha = o.E; c.strokeStyle = P[0]; c.lineWidth = Math.max(1, 8 * (1 - t)); c.beginPath(); c.arc(0, 0, rr * 1.05, 0, TAU); c.stroke();
    for (var i = 0; i < 12; i++) { var a = i / 12 * TAU + rnd() * .3, l = rr * (.7 + rnd() * .6); c.lineWidth = 3 * (1 - t) + 1; c.strokeStyle = P[i % 2]; c.beginPath(); c.moveTo(Math.cos(a) * rr * .5, Math.sin(a) * rr * .5); c.lineTo(Math.cos(a) * l, Math.sin(a) * l); c.stroke(); }
    if (!bHd || !hdImg(bHd)) decor(c, d.el, rr, o.age, rnd, o.E, 12);
    if (o.age === 1) for (var j = 0; j < 14; j++) { var aa = rnd() * TAU, v = 2 + rnd() * 5; emit(o.wx, o.wy, Math.cos(aa) * v, Math.sin(aa) * v - 1, 22 + rnd() * 20, 2 + rnd() * 3, P[j % 3], j % 3 ? 2 : 3, .12); }
  };
  S.slash = function (c, d, o) { // crescent sword/blade energy arc (v13 HD 劍氣 + ink-edged fallback)
    var P = PAL[d.el] || PAL.steel, R = d.r * o.scale, t = o.t, sw = clamp(t * 3.2, 0, 1), a0 = -1.25, a1 = a0 + 2.5 * sw, a2 = Math.max(a0, a1 - 1.85);
    c.rotate(d.tilt || 0);
    var sHd = d.hd || ((d.el === 'ink' || d.el === 'dark' || d.el === 'chakraP' || d.el === 'chakraR') ? 'slash_violet_hd'
      : ((d.el === 'water' || d.el === 'steel' || d.el === 'wind') ? 'slash_blue_hd' : 'slash_cyan_hd'));
    if (hdImg(sHd)) {
      var pop = .68 + .46 * sw;
      var sx = R * (.1 + sw * .28), swW = R * 1.48 * pop, swH = R * 1.98 * pop;
      var sRot = -.22 + sw * .34;
      drawHdSprite(c, sHd, sx, 0, swW, swH, sRot, o.E * .98, 'source-over');
      if (d.el !== 'ink' && d.el !== 'dark') {
        drawHdSprite(c, sHd, sx + 2, 0, swW * 1.06, swH * 1.06, sRot, o.E * .38, 'lighter');
      }
      var txHd = sx + swW * .25, tyHd = Math.sin(sRot) * R * .6;
      glow(c, txHd, tyHd, R * .35, P[0], o.E * .75);
      if (o.age % 2 === 0 && sw < 1) emit(o.wx + o.dir * txHd, o.wy + tyHd, o.dir * 1.8, (Math.random() - .5) * 1.5, 14, 2.5, P[0], 2, .05);
      return;
    }
    var prevOp = c.globalCompositeOperation;
    // crisp dark-ink outer edge under the luminous sweep
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = o.E * .88;
    c.strokeStyle = '#121520';
    c.lineWidth = Math.max(4, 15 * o.scale * (1 - t * .38));
    c.lineCap = 'round';
    c.beginPath(); c.arc(-R * .5, 0, R * 1.02, a2, a1); c.stroke();
    c.globalCompositeOperation = (d.el === 'ink' || d.el === 'dark') ? 'source-over' : prevOp;
    for (var k = 0; k < 3; k++) {
      c.globalAlpha = o.E * (k === 0 ? .42 : k === 1 ? .82 : 1);
      c.strokeStyle = (d.el === 'ink' && k === 2) ? P[3] : P[2 - k];
      c.lineWidth = (k === 0 ? 19 : k === 1 ? 10.5 : 3.8) * o.scale * (1 - t * .38);
      c.lineCap = 'round';
      c.beginPath(); c.arc(-R * .5, 0, R, a2, a1); c.stroke();
    }
    // razor-sharp bright leading edge highlight
    c.globalAlpha = o.E * .95;
    c.strokeStyle = '#ffffff';
    c.lineWidth = Math.max(1.6, 2.4 * o.scale * (1 - t * .3));
    c.beginPath(); c.arc(-R * .5, 0, R * 1.01, Math.max(a2, a1 - 1.15), a1); c.stroke();
    c.globalCompositeOperation = prevOp;
    var tx = -R * .5 + Math.cos(a1) * R, ty = Math.sin(a1) * R; glow(c, tx, ty, R * .38, P[0], o.E);
    if (o.age % 2 === 0 && sw < 1) emit(o.wx + o.dir * tx, o.wy + ty, o.dir * 1.5, 1, 14, 2.5, P[0], 2, .05);
  };
  // Substitution spinning wood log (v13 HD log_hd.webp + physics arc & bounce)
  S.log = function (c, d, o) {
    var R = d.r * o.scale, t = clamp(o.t, 0, 1), rnd = mul(o.seed);
    var vx = (rnd() - .5) * 3.4, vy0 = -5.8, g = 0.44, spin = (rnd() > .5 ? 1 : -1) * .25;
    var age = o.age;
    var dx = vx * age, dy = vy0 * age + 0.5 * g * age * age;
    // gentle single bounce at ground offset (~36px below spawn)
    if (dy > 36) {
      var over = dy - 36;
      dy = 36 - Math.min(18, over * .35) * Math.max(0, 1 - (t - .55) * 2.2);
      if (dy > 36) dy = 36;
    }
    var alpha = t < .75 ? 1 : clamp(1 - (t - .75) / .25, 0, 1);
    if (alpha <= .02) return;
    var rot = age * spin;
    if (drawHdSprite(c, 'log_hd', dx, dy, R * 1.95, R * 1.95, rot, alpha, 'source-over')) return;
    // Procedural fallback while loading
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = alpha;
    c.translate(dx, dy); c.rotate(rot);
    c.fillStyle = '#8b5a2b'; c.strokeStyle = '#1e140c'; c.lineWidth = 2;
    c.fillRect(-R * .35, -R * .65, R * .7, R * 1.3);
    c.strokeRect(-R * .35, -R * .65, R * .7, R * 1.3);
    c.restore();
  };
  // 6-frame anime billowy ninja smoke puff (v13 HD smoke_hd.webp + procedural fallback)
  S.smoke = function (c, d, o) {
    var R = d.r * o.scale, t = clamp(o.t, 0, 1), rnd = mul(o.seed);
    if (hdImg('smoke_hd')) {
      var pop = t < .16 ? (.42 + .68 * Math.sin((t / .16) * Math.PI * .5))
        : (t < .32 ? (1.10 - .05 * ((t - .16) / .16)) : (1.05 + .42 * ((t - .32) / .68)));
      var alpha = t < .62 ? .98 : clamp(1 - (t - .62) / .38, 0, 1);
      if (alpha <= .02) return;
      var driftY = t < .22 ? 0 : -(t - .22) * R * .48;
      var baseSz = R * 2.35 * pop;
      var baseRot = (rnd() - .5) * .6 + (t * .35 * (rnd() > .5 ? 1 : -1));
      // Secondary outer billowing puffs for multi-frame volumetric anime motion
      if (t > .12 && t < .92) {
        var subT = clamp((t - .12) / .80, 0, 1);
        var spread = R * (.38 + .58 * subT);
        var subSz = R * 1.18 * (1 - subT * .32);
        var subA = alpha * .72 * (1 - subT * .35);
        for (var k = 0; k < 2; k++) {
          var ang = (k === 0 ? -2.35 : -0.78) + (rnd() - .5) * .4;
          drawHdSprite(c, 'smoke_hd', Math.cos(ang) * spread, Math.sin(ang) * spread * .75 + driftY * 1.2, subSz, subSz, baseRot + k * 1.9 + subT * .7, subA, 'source-over');
        }
      }
      // Hero center billowy anime smoke puff
      drawHdSprite(c, 'smoke_hd', 0, driftY, baseSz, baseSz, baseRot, alpha, 'source-over');
      return;
    }
    var outW = Math.max(1.8, R * .065);
    c.globalCompositeOperation = 'source-over';
    // Frame 0 (0..0.14): compact ground/center poof burst
    if (t < .14) {
      var u0 = t / .14, br = R * (.22 + .35 * u0);
      c.globalAlpha = .95;
      // radial poof ticks
      c.strokeStyle = '#1e2230'; c.lineWidth = Math.max(1.5, outW * .85);
      for (var q = 0; q < 5; q++) {
        var qa = -Math.PI + (q + .5) / 5 * Math.PI;
        c.beginPath(); c.moveTo(Math.cos(qa) * br * .9, Math.sin(qa) * br * .75);
        c.lineTo(Math.cos(qa) * br * 1.45, Math.sin(qa) * br * 1.25); c.stroke();
      }
      var bLobes = [[-br * .42, br * .06, br * .46], [br * .42, br * .06, br * .46], [0, -br * .18, br * .56]];
      c.fillStyle = '#1e2230';
      for (q = 0; q < bLobes.length; q++) { c.beginPath(); c.arc(bLobes[q][0], bLobes[q][1], bLobes[q][2] + outW, 0, TAU); c.fill(); }
      c.fillStyle = '#d4dce8';
      for (q = 0; q < bLobes.length; q++) { c.beginPath(); c.arc(bLobes[q][0], bLobes[q][1], bLobes[q][2], 0, TAU); c.fill(); }
      c.fillStyle = '#f8faff';
      for (q = 0; q < bLobes.length; q++) { c.beginPath(); c.arc(bLobes[q][0] - br * .06, bLobes[q][1] - br * .08, bLobes[q][2] * .78, 0, TAU); c.fill(); }
      return;
    }
    // Frames 1..5: multi-lobe volumetric cauliflower cloud -> billows outward -> breaks into drifting curls & fades
    var stage = t < .30 ? 1 : (t < .52 ? 2 : (t < .72 ? 3 : (t < .88 ? 4 : 5)));
    var grow = t < .30 ? (.55 + .45 * ((t - .14) / .16)) : (t < .72 ? (1 + .22 * ((t - .30) / .42)) : (1.22 + .18 * ((t - .72) / .28)));
    var alpha = t < .68 ? .97 : clamp(1 - (t - .68) / .32, 0, 1);
    if (alpha <= .02) return;
    var spread = stage <= 2 ? 1.0 : (stage === 3 ? 1.18 : (stage === 4 ? 1.42 : 1.65));
    var shrink = stage <= 3 ? 1.0 : (stage === 4 ? .72 : .46);
    var driftY = stage <= 2 ? 0 : -(t - .50) * R * .55;
    // deterministic 9-lobe cauliflower cloud layout (center + 8 perimeter billows)
    var lobes = [];
    if (stage <= 3) {
      lobes.push([0, -R * .04 * grow, R * .46 * grow, 0]);
    } else {
      // keep 2 smaller drifting inner wisps so stages 4-5 break up organically instead of forming a hollow ring
      lobes.push([(rnd() - .5) * R * .45, -R * .12 + driftY * 1.15, R * (stage === 4 ? .28 : .16) * grow, 1.2]);
      lobes.push([(rnd() - .5) * R * .55, R * .18 + driftY * .8, R * (stage === 4 ? .22 : .13) * grow, 3.8]);
    }
    var nL = 8;
    for (var i = 0; i < nL; i++) {
      var ang = (i / nL) * TAU - Math.PI * .5 + (rnd() - .5) * (stage >= 4 ? .65 : .32);
      var distVar = (stage >= 4) ? (.26 + rnd() * .42) : (.38 + rnd() * .16);
      var dist = R * distVar * grow * spread;
      var sizeVar = (stage >= 4) ? (.18 + rnd() * .24) : (.28 + rnd() * .13);
      var lr = R * sizeVar * grow * shrink;
      var lx = Math.cos(ang) * dist;
      var ly = Math.sin(ang) * dist * .9 + driftY * (.75 + rnd() * .5);
      // in stage 1 (rising dome), flatten bottom slightly
      if (stage === 1 && ly > R * .16) ly = R * .16;
      lobes.push([lx, ly, lr, ang]);
    }
    c.globalAlpha = alpha;
    // Pass 1: crisp dark-ink anime outer contour (expanded silhouette under-fill)
    c.fillStyle = '#1d2130';
    for (i = 0; i < lobes.length; i++) {
      c.beginPath(); c.arc(lobes[i][0], lobes[i][1], lobes[i][2] + outW, 0, TAU); c.fill();
    }
    // Pass 2: silver-grey volumetric base shading
    c.fillStyle = '#bcc6d6';
    for (i = 0; i < lobes.length; i++) {
      c.beginPath(); c.arc(lobes[i][0], lobes[i][1], lobes[i][2], 0, TAU); c.fill();
    }
    // Pass 3: crisp anime white upper-lit cloud puffs
    c.fillStyle = '#f8faff';
    for (i = 0; i < lobes.length; i++) {
      var off = lobes[i][2] * .16;
      c.beginPath(); c.arc(lobes[i][0] - off * .6, lobes[i][1] - off, lobes[i][2] * .84, 0, TAU); c.fill();
    }
    // Pass 4: inner anime billow curl arcs (gives the classic hand-drawn manga/GBA cloud swirl detail)
    c.strokeStyle = '#6e7a90';
    c.lineWidth = Math.max(1.2, outW * .72);
    c.lineCap = 'round';
    var curlStart = (stage <= 3) ? 1 : 0;
    for (i = curlStart; i < lobes.length; i += (stage >= 4 ? 1 : 2)) {
      var lb = lobes[i], cr = lb[2] * .55, ca = (lb[3] || 0) + .5 + t * .6;
      if (cr < 3) continue;
      c.beginPath();
      c.arc(lb[0], lb[1], cr, ca, ca + 2.1);
      c.stroke();
    }
  };
  S.beam = function (c, d, o) {
    var P = PAL[d.el], L = d.r * o.scale * 3.2 * clamp(o.t * 6 + .15, 0, 1), W = d.r * .55 * o.scale * o.E, rnd = mul(o.seed + Math.floor(o.age / 2));
    glow(c, 0, 0, W * 2.2, P[1], .8 * o.E);
    var bmHd = d.hd || ((d.el === 'fire' || d.el === 'lava' || d.el === 'chakraR') ? 'beam_fire_hd'
      : ((d.el === 'lightning' || d.el === 'holy' || d.el === 'steel' || d.el === 'chakra') ? 'beam_lightning_hd' : null));
    if (bmHd && hdImg(bmHd)) {
      var bh = Math.max(W * 2.8, d.r * o.scale * 1.45);
      drawHdSprite(c, bmHd, L * .5, 0, Math.max(L, bh * 1.15), bh, 0, o.E * .98, 'source-over');
      drawHdSprite(c, bmHd, L * .5, 0, Math.max(L, bh * 1.15) * 1.04, bh * 1.08, 0, o.E * .35, 'lighter');
      glow(c, L, 0, W * 1.6, P[0], o.E * .8);
      return;
    }
    var g = c.createLinearGradient(0, -W, 0, W); g.addColorStop(0, P[2]); g.addColorStop(.5, P[0]); g.addColorStop(1, P[2]);
    c.globalAlpha = o.E; c.fillStyle = g; c.beginPath(); c.moveTo(0, -W * .4); c.lineTo(L, -W); c.lineTo(L, W); c.lineTo(0, W * .4); c.fill();
    if (d.el === 'lightning') { c.strokeStyle = P[0]; c.lineWidth = 2; for (var b = 0; b < 3; b++) { c.beginPath(); c.moveTo(0, 0); for (var x = 12; x < L; x += 18) c.lineTo(x, (rnd() - .5) * W * 2.2); c.stroke(); } }
    else decor(c, d.el, W * 1.5, o.age, rnd, o.E, 6);
    glow(c, L, 0, W * 1.6, P[0], o.E * .8);
  };
  S.wave = function (c, d, o) { // ground crest sweeping forward
    var P = PAL[d.el], R = d.r * o.scale, t = o.t, rnd = mul(o.seed);
    var wHd = (d.el === 'water') ? 'water_hd' : ((d.el === 'sand' || d.el === 'earth') ? 'sand_wave_hd' : null);
    if (wHd && hdImg(wHd)) {
      var wx = R * (.45 + t * .9), wz = R * (1.85 + .25 * Math.sin(o.age * .25));
      drawHdSprite(c, wHd, wx, -wz * .38, wz * 1.25, wz * .95, 0, o.E * .96, 'source-over');
      if (wHd === 'water_hd') drawHdSprite(c, wHd, wx * .45, -wz * .26, wz * .82, wz * .72, 0, o.E * .72, 'source-over');
      glow(c, wx, -R * .2, R, P[1], .32 * o.E);
      if (o.age % 2 === 0) emit(o.wx + o.dir * rnd() * R * 1.2, o.wy - rnd() * R * .4, o.dir * 1.2, -1.5 - rnd() * 1.5, 18, 2 + rnd() * 2, P[1], 2, .05);
      return;
    }
    c.globalAlpha = o.E;
    for (var i = 0; i < 9; i++) {
      var x = i * R * .28 * (.4 + t), h = R * (.5 + .5 * Math.sin(i * .9 + o.age * .25)) * (1 - i * .07) * o.E, w = R * .2;
      var g = c.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, P[0]); g.addColorStop(.5, P[1]); g.addColorStop(1, P[2]);
      c.fillStyle = g; c.beginPath(); c.moveTo(x - w, 0); c.quadraticCurveTo(x - w * .2, -h * 1.1, x + w * .6, -h); c.quadraticCurveTo(x + w * .2, -h * .3, x + w, 0); c.fill();
    }
    glow(c, R * .5, -R * .2, R, P[1], .35 * o.E);
    if (o.age % 2 === 0) emit(o.wx + o.dir * rnd() * R * 1.2, o.wy - rnd() * R * .4, o.dir * 1.2, -1.5 - rnd() * 1.5, 18, 2 + rnd() * 2, P[1], 2, .05);
  };
  S.column = function (c, d, o) {
    var P = PAL[d.el], R = d.r * o.scale, h = R * 2.6 * clamp(o.t * 5, 0, 1), w = R * .55 * o.E, rnd = mul(o.seed);
    if (d.el === 'wind' && hdImg('wind_hd')) {
      var tw = R * 2.35 * (.88 + .12 * Math.sin(o.age * .35)), th = Math.max(R * 1.8, h * 1.05);
      glow(c, 0, -th * .35, R * 1.15, P[1], .45 * o.E);
      drawHdSprite(c, 'wind_hd', 0, -th * .44, tw, th, Math.sin(o.age * .22) * .06, o.E * .96, 'source-over');
      return;
    }
    var g = c.createLinearGradient(0, 0, 0, -h); g.addColorStop(0, P[2]); g.addColorStop(.5, P[1]); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = o.E; c.fillStyle = g; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(-w * .4, -h * .5, -w * .2, -h); c.lineTo(w * .2, -h); c.quadraticCurveTo(w * .4, -h * .5, w, 0); c.fill();
    glow(c, 0, 0, R, P[0], .7 * o.E); c.save(); c.translate(0, -h * .45); decor(c, d.el, w * 1.6, o.age, rnd, o.E, 9); c.restore();
  };
  S.ring = function (c, d, o) { // dome / array
    var P = PAL[d.el], R = d.r * o.scale * (.6 + .4 * Math.min(1, o.t * 5)), rnd = mul(o.seed);
    c.save(); if (d.flat) c.scale(1, .35);
    glow(c, 0, 0, R * 1.2, P[2], .4 * o.E);
    c.globalAlpha = o.E; for (var k = 0; k < 3; k++) { c.strokeStyle = P[k]; c.lineWidth = 6 - k * 2; c.beginPath(); c.arc(0, 0, R * (1 - k * .06), o.age * .05 * (k % 2 ? -1 : 1), o.age * .05 * (k % 2 ? -1 : 1) + TAU * .8); c.stroke(); }
    decor(c, d.el, R * .8, o.age, rnd, o.E, 10); c.restore();
  };
  S.shatter = function (c, d, o) { // guard shield break
    var P = PAL[d.el], R = d.r * o.scale, t = o.t;
    if (o.age === 1) for (var i = 0; i < 16; i++) { var a = i / 16 * TAU, v = 3 + Math.random() * 4; emit(o.wx + Math.cos(a) * R * .7, o.wy + Math.sin(a) * R * .8, Math.cos(a) * v, Math.sin(a) * v - 1, 34, 5 + Math.random() * 5, P[i % 3], 3, .2); }
    c.globalAlpha = o.E * (1 - t); c.strokeStyle = P[0]; c.lineWidth = 3;
    var rr = R * (1 + t * .5), rnd = mul(o.seed); c.beginPath();
    for (var j = 0; j < 12; j++) { var aa = j / 12 * TAU, rj = rr * (.9 + rnd() * .15); c.lineTo(Math.cos(aa) * rj, Math.sin(aa) * rj * 1.15); } c.closePath(); c.stroke();
    for (var k = 0; k < 6; k++) { var ak = k / 6 * TAU + rnd(); c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(ak) * rr * t * 3, Math.sin(ak) * rr * t * 3); c.stroke(); }
    if (t < .15) glow(c, 0, 0, R * 1.5, P[0], 1 - t / .15);
  };
  S.spark = function (c, d, o) {
    var P = PAL[d.el], R = d.r * o.scale, t = o.t, rnd = mul(o.seed);
    if (d.hd && hdImg(d.hd)) {
      glow(c, 0, 0, R * 1.85, P[1], o.E * .65);
      var ssz = R * 2.85;
      drawHdSprite(c, d.hd, 0, 0, ssz, ssz, o.age * .34, o.E * .98, 'source-over');
      drawHdSprite(c, d.hd, 0, 0, ssz * 1.08, ssz * 1.08, -o.age * .15, o.E * .35, 'lighter');
      return;
    }
    glow(c, 0, 0, R * (.8 + t), P[1], o.E * .8); c.globalAlpha = o.E; c.fillStyle = P[0];
    var n = d.n || 4, rot = rnd() * TAU; c.save(); c.rotate(rot); c.beginPath();
    for (var i = 0; i < n * 2; i++) { var a = i / (n * 2) * TAU, rr = i % 2 ? R * .12 : R * (.9 + t * .5) * (i % 4 === 0 ? 1 : .6); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.fill(); c.restore();
    if (o.age === 1) for (var j = 0; j < (d.sparks || 7); j++) { var aa = rnd() * TAU, v = 3 + rnd() * 5; emit(o.wx, o.wy, Math.cos(aa) * v, Math.sin(aa) * v, 12 + rnd() * 8, 2, P[j % 2], 1, .1); }
  };
  S.dust = function (c, d, o) {
    if (o.age === 1) for (var i = 0; i < (d.n || 9); i++) emit(o.wx + (Math.random() - .5) * 24, o.wy, (Math.random() - .5) * 3 * (d.spread || 1), -Math.random() * 1.8, 30 + Math.random() * 20, 6 + Math.random() * 8, d.col || '#cbb797', 0, -.02, false);
  };
  S.speed = function (c, d, o) {
    var P = PAL[d.el], R = d.r * o.scale, rnd = mul(o.seed); c.globalAlpha = o.E * .8;
    for (var i = 0; i < 14; i++) { var y = (rnd() - .5) * R * 1.4, l = R * (.6 + rnd()), x0 = -R * .3 + (rnd() * R) - o.age * (6 + rnd() * 4); x0 = ((x0 % (R * 2)) + R * 2) % (R * 2) - R; c.strokeStyle = P[i % 2]; c.lineWidth = 1 + rnd() * 2; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 - l * .5, y); c.stroke(); }
  };
  S.summon = function (c, d, o) { // stylized silhouette rising/lunging (v13 HD summons!)
    var P = PAL[d.el], R = d.r * o.scale, t = o.t, rise = clamp(t * 4, 0, 1), an = d.animal;
    var lunge = Math.sin(clamp((t - .15) / .5, 0, 1) * Math.PI) * R * .4;
    var sumHd = (an === 'shark') ? 'shark_hd'
      : (an === 'toad' ? 'toad_hd'
        : (an === 'hands' ? 'buddha_hd'
          : ((an === 'dragon' && (d.el === 'water' || d.el === 'wind' || d.el === 'chakra')) ? 'dragon_water_hd' : null)));
    if (sumHd && hdImg(sumHd)) {
      c.save(); c.translate(lunge, (1 - rise) * R * .55);
      glow(c, 0, -R * .38, R * 1.15, P[2], .42 * o.E);
      var sw = R * 2.25, sh = R * (sumHd === 'toad_hd' || sumHd === 'buddha_hd' ? 2.05 : 1.8);
      drawHdSprite(c, sumHd, 0, -sh * .38, sw, sh, Math.sin(o.age * .18) * .04, o.E * .98, 'source-over');
      c.restore();
      return;
    }
    c.save(); c.translate(lunge, (1 - rise) * R * .6);
    glow(c, 0, -R * .3, R * 1.1, P[2], .45 * o.E);
    var body = rgba(P[2], .85 * o.E), lit = P[1];
    c.globalAlpha = 1; c.fillStyle = body; c.strokeStyle = lit; c.lineWidth = 2.5;
    var wob = Math.sin(o.age * .3);
    c.beginPath();
    if (an === 'snake' || an === 'dragon') {
      var segs = 18, pts = [];
      for (var i = 0; i <= segs; i++) { var u = i / segs; pts.push([-R * 1.3 + u * R * 2.2, -R * .35 - Math.sin(u * 7 - o.age * .2) * R * .22 * (1 - u * .3) - u * R * .25]); }
      for (i = 0; i <= segs; i++) { var w = (an === 'dragon' ? 7 : 5) * o.scale * (.4 + (i / segs) * 1.2); if (i === 0) c.moveTo(pts[i][0], pts[i][1] - w); else c.lineTo(pts[i][0], pts[i][1] - w); }
      for (i = segs; i >= 0; i--) c.lineTo(pts[i][0], pts[i][1] + (an === 'dragon' ? 7 : 5) * o.scale * (.4 + (i / segs) * 1.2));
      c.closePath(); c.fill(); c.stroke();
      var hp = pts[segs], hs = R * .2; c.beginPath(); c.moveTo(hp[0] - hs * .3, hp[1] - hs * .8); c.lineTo(hp[0] + hs * 1.4, hp[1] - hs * .1); c.lineTo(hp[0] - hs * .3, hp[1] + hs * .8); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = PAL.holy[0]; c.beginPath(); c.arc(hp[0] + hs * .3, hp[1] - hs * .25, 2.5, 0, TAU); c.fill();
    } else if (an === 'shark') {
      c.moveTo(-R, -R * .2); c.quadraticCurveTo(-R * .2, -R * .75 - wob * 4, R * .9, -R * .25); c.lineTo(R * 1.1, -R * .15); c.quadraticCurveTo(R * .3, R * .1, -R * .2, 0); c.quadraticCurveTo(-R * .6, 0, -R, -R * .2); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-R * .1, -R * .55); c.lineTo(-R * .35, -R * 1.05); c.lineTo(R * .2, -R * .6); c.fill(); c.stroke();
      c.fillStyle = P[0]; c.beginPath(); for (i = 0; i < 5; i++) { c.moveTo(R * (.55 + i * .1), -R * .2); c.lineTo(R * (.6 + i * .1), -R * .05); c.lineTo(R * (.65 + i * .1), -R * .2); } c.fill();
      c.beginPath(); c.arc(R * .6, -R * .38, 3, 0, TAU); c.fill();
    } else if (an === 'toad') {
      c.ellipse(0, -R * .5, R * .75, R * .5, 0, 0, TAU); c.fill(); c.stroke();
      c.beginPath(); c.arc(R * .45, -R * .95, R * .16, 0, TAU); c.arc(R * .15, -R * .98, R * .16, 0, TAU); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-R * .6, -R * .15); c.lineTo(-R * .95, 0); c.lineTo(-R * .2, 0); c.fill(); c.beginPath(); c.moveTo(R * .5, -R * .15); c.lineTo(R * .95, 0); c.lineTo(R * .2, 0); c.fill();
      c.fillStyle = PAL.holy[0]; c.beginPath(); c.arc(R * .45, -R * .97, 3, 0, TAU); c.arc(R * .15, -R * 1, 3, 0, TAU); c.fill();
    } else if (an === 'slug') {
      for (i = 0; i < 6; i++) { var u2 = i / 5; c.beginPath(); c.ellipse(-R * .9 + u2 * R * 1.5, -R * (.28 + .22 * Math.sin(u2 * 3.1 + o.age * .15)), R * (.34 - u2 * .06), R * (.26 - u2 * .03), 0, 0, TAU); c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(R * .5, -R * .55); c.lineTo(R * .68, -R * .9); c.moveTo(R * .62, -R * .5); c.lineTo(R * .88, -R * .78); c.stroke();
      c.fillStyle = P[0]; c.beginPath(); c.arc(R * .68, -R * .9, 3, 0, TAU); c.arc(R * .88, -R * .78, 3, 0, TAU); c.fill();
    } else if (an === 'bird') {
      c.moveTo(-R * .9, -R * .45 + wob * 8); c.quadraticCurveTo(-R * .2, -R * .95 - wob * 10, R * .35, -R * .5);
      c.lineTo(R * .95, -R * .42); c.lineTo(R * .45, -R * .22); c.quadraticCurveTo(-R * .1, -R * .05 + wob * 6, -R * .85, -R * .25); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-R * .15, -R * .5); c.quadraticCurveTo(-R * .45, -R * 1.15 - wob * 12, R * .15, -R * .85); c.stroke();
      c.fillStyle = P[0]; c.beginPath(); c.arc(R * .58, -R * .44, 2.5, 0, TAU); c.fill();
    } else if (an === 'wolf') {
      c.moveTo(-R * .8, -R * .3); c.quadraticCurveTo(-R * .2, -R * .9, R * .5, -R * .55); c.lineTo(R * .95, -R * .5); c.lineTo(R * .6, -R * .3); c.lineTo(R * .5, 0); c.lineTo(R * .3, -R * .2); c.lineTo(-R * .4, -R * .15); c.lineTo(-R * .5, 0); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(R * .45, -R * .55); c.lineTo(R * .5, -R * .85); c.lineTo(R * .65, -R * .55); c.fill();
    } else if (an === 'hands') {
      for (i = -2; i <= 2; i++) { c.save(); c.rotate(i * .22); c.beginPath(); c.moveTo(-R * .08, 0); c.lineTo(-R * .1, -R * (.6 + .15 * Math.cos(i))); c.lineTo(R * .1, -R * (.6 + .15 * Math.cos(i))); c.lineTo(R * .08, 0); c.fill(); c.stroke(); c.restore(); }
    } else { // bug swarm
      var rr = mul(o.seed); c.fillStyle = P[1]; for (i = 0; i < 40; i++) { var ax = (rr() - .5) * R * 2, ay = -rr() * R * .9 + Math.sin(o.age * .4 + i) * 4; c.fillRect(ax, ay, 3, 2); }
    }
    c.restore();
    decor(c, d.el, R * .9, o.age, mul(o.seed), o.E * .6, 6);
  };
  S.eyes = function (c, d, o) { // kamui / sharingan-like swirl vortex (v13 HD kamui_hd / wind_hd)
    var P = PAL[d.el], R = d.r * o.scale;
    var vHd = d.el === 'wind' ? 'wind_hd' : ((d.el === 'dark' || d.el === 'ink' || d.el === 'chakraP' || d.el === 'chakraR') ? 'kamui_hd' : null);
    if (vHd && hdImg(vHd)) {
      glow(c, 0, 0, R * 1.35, P[2], .6 * o.E);
      drawHdSprite(c, vHd, 0, 0, R * 2.25, R * 2.25, o.age * (vHd === 'kamui_hd' ? .18 : .08), o.E * .98, 'source-over');
      glow(c, 0, 0, R * .35, P[0], o.E * .65);
      return;
    }
    glow(c, 0, 0, R * 1.3, P[2], .7 * o.E); c.globalAlpha = o.E; c.strokeStyle = P[1]; c.lineWidth = 3;
    for (var k = 0; k < 3; k++) { c.beginPath(); for (var q = 0; q < 28; q++) { var a = q * .28 + k * TAU / 3 + o.age * .12, r = R * q / 28 * .95; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); }
    glow(c, 0, 0, R * .3, P[0], o.E);
  };

  // ---------- effect definitions ----------
  var D = {};
  function def(id, shape, el, r, dur, extra) { var o = extra || {}; o.shape = shape; o.el = el; o.r = r; o.dur = dur; D[id] = o; }
  // generic library
  ['fire', 'water', 'wind', 'lightning', 'earth', 'sand', 'lava', 'ink', 'chakra', 'wood', 'dark', 'holy'].forEach(function (e) {
    def('orb_' + e, 'orb', e, 32, 50, { trail: 1, rim: 1 });
    def('burst_' + e, 'burst', e, 70, 36, { rim: 1 });
    def('slash_' + e, 'slash', e, 70, 20, { rim: 1 });
    def('beam_' + e, 'beam', e, 40, 40, { rim: 1 });
    def('wave_' + e, 'wave', e, 60, 46, { rim: 1 });
    def('column_' + e, 'column', e, 50, 44, { rim: 1 });
    def('dome_' + e, 'ring', e, 70, 50, { rim: 1 });
  });
  def('slash_steel', 'slash', 'steel', 64, 18, { rim: 1 }); def('slash_chakra', 'slash', 'chakra', 70, 20, { rim: 1 });
  def('sphere_blue', 'orb', 'chakra', 26, 50, { trail: 1, hd: 'rasengan_hd' }); def('sphere_red', 'orb', 'chakraR', 26, 50, { trail: 1, hd: 'bijuudama_hd' });
  def('sphere_purple', 'orb', 'chakraP', 26, 50, { trail: 1, hd: 'bijuudama_hd' }); def('sphere_green', 'orb', 'chakraG', 26, 50, { trail: 1, hd: 'rasenshuriken_hd' });
  def('summon_slug', 'summon', 'chakra', 64, 56, { animal: 'slug' }); def('summon_toad', 'summon', 'earth', 68, 56, { animal: 'toad' });
  def('summon_snake', 'summon', 'dark', 72, 56, { animal: 'snake' }); def('summon_shark', 'summon', 'water', 70, 50, { animal: 'shark' });
  def('summon_wolf', 'summon', 'wind', 60, 50, { animal: 'wolf' }); def('summon_dragon_fire', 'summon', 'fire', 78, 56, { animal: 'dragon' });
  def('summon_dragon_water', 'summon', 'water', 78, 56, { animal: 'dragon' }); def('summon_hands', 'summon', 'holy', 70, 56, { animal: 'hands' });
  def('summon_bugs', 'summon', 'bug', 70, 56, { animal: 'bugs' });
  def('guard_shatter', 'shatter', 'chakra', 52, 38, { rim: 1 });
  def('hit_light', 'spark', 'steel', 30, 16, { n: 4, sparks: 5 }); def('hit_heavy', 'spark', 'fire', 52, 22, { n: 5, sparks: 10, rim: 1 });
  def('hit_counter', 'spark', 'chakra', 56, 24, { n: 6, sparks: 12, rim: 1 }); def('hit_lightning', 'spark', 'lightning', 46, 20, { n: 8, sparks: 10, rim: 1 });
  def('dust_land', 'dust', 'earth', 20, 40, { n: 9, spread: 1.4 }); def('dust_dash', 'dust', 'earth', 16, 36, { n: 6, spread: .8 });
  def('dust_big', 'dust', 'earth', 24, 50, { n: 16, spread: 2.2 });
  def('speed_lines', 'speed', 'steel', 90, 24, {}); def('speed_wind', 'speed', 'wind', 90, 26, {});
  def('vortex_kamui', 'eyes', 'dark', 54, 50, { rim: 1 });
  def('smoke_puff_anime', 'smoke', 'steel', 46, 26, { opaque: 1 });
  def('sub_log_hd', 'log', 'wood', 30, 46, { opaque: 1 });

  // existing projectile kinds -> animation (shape defs with overrides)
  var REG = {
    amaterasu: 'orb_ink', bagua64Array: 'dome_chakra', beastClaw: 'slash_chakra', buddhaHands: 'summon_hands', bugSphere: 'orb_wood', bugSwarm: 'summon_bugs',
    chidori: 'orb_lightning', cube: 'dome_earth', fangDrill: 'orb_wind', fireball: 'orb_fire', fireDragon: 'summon_dragon_fire', gateSteamBurst: 'burst_water',
    groundSlamWave: 'wave_earth', humanBoulder: 'orb_earth', indrasBow: 'beam_lightning', kaitenDome: 'dome_chakra', kirinArc: 'column_lightning',
    kunaiFanRain: 'slash_steel', leafWhirlwind: 'orb_wind', lotusCyclone: 'column_wind', mindTransferWave: 'wave_dark', morningPeacock: 'beam_fire',
    nightDragonCrimson: 'beam_holy', paperBombTag: 'burst_fire', rasengan: 'sphere_blue', sakuraBurst: 'burst_chakra', sakuraStormUlt: 'column_wind',
    sandClawGrab: 'wave_sand', sandShieldRing: 'dome_sand', sandWave: 'wave_sand', shadowStitch: 'wave_ink', shadowStrangle: 'orb_ink', shuriken: 'slash_steel',
    sixTailsBijuudamaUlt: 'sphere_purple', sixTailsClaw: 'slash_chakra', sixTailsOrb: 'sphere_purple', summonBlastUlt: 'burst_chakra', twinDragonScrolls: 'summon_dragon_water',
    twinLions: 'slash_chakra', airPalm: 'wave_chakra', waterDragonV2: 'summon_dragon_water', wolfWhirlwind: 'summon_wolf',
    // extra aliases for upcoming moves (summons, elements, smoke, substitution log)
    smoke_puff: 'smoke_puff_anime', sub_log: 'sub_log_hd',
    slug: 'summon_slug', toad: 'summon_toad', snake: 'summon_snake', shark: 'summon_shark', lava: 'wave_lava', sand: 'wave_sand', ink: 'orb_ink',
    rasenshuriken: 'orb_wind', susanoo: 'dome_chakra', explosion: 'burst_fire', kamui: 'vortex_kamui', lightning: 'beam_lightning', water: 'wave_water', fire: 'orb_fire'
  };
  // kinds that should be drawn translucent-flat or w/ custom scale
  var SCALE = { fireDragon: 1.3, waterDragonV2: 1.3, sixTailsBijuudamaUlt: 2.2, rasengan: 1, kirinArc: 1.4, sakuraStormUlt: 1.6, buddhaHands: 1.3, summonBlastUlt: 1.6 };

  // __V12_KINDS_BEGIN__
  var V12_KINDS = {"acrobatSevenBlades":["slash","lightning",66,22],"adultFlameSword":["slash","ink",66,22],"adultSusanooCleaver":["slash","chakraP",66,22],"adultSwordWave":["slash","chakraP",66,22],"airPalmWave":["ring","chakra",66,50],"allKillingAshBones":["slash","steel",66,22],"almightyPush":["ring","chakra",66,50],"amaterasuFlames":["orb","ink",32,50],"amenotejikaraSlash":["slash","chakraP",66,22],"anbuSilentFlash":["slash","steel",66,22],"ashuraAvatarArms":["summon","holy",68,52,"hands"],"ashuraWindOrbs":["orb","chakra",32,50],"asuraMissileSalvo":["slash","fire",66,22],"baryonFinalFlare":["column","chakraR",48,50],"baryonJab":["burst","chakraR",66,40],"baryonRasenBurst":["burst","chakraR",66,40],"baryonTailWhip":["summon","chakraR",68,52,"snake"],"bashosenElemental":["orb","fire",32,50],"beastMarkingSpray":["ring","chakraP",66,50],"beetleSphere":["orb","dark",32,50],"blackReceiverRod":["slash","ink",66,22],"blackSecretMachine":["column","chakraP",48,50],"bloodScythe":["slash","chakraR",66,22],"bodyFlickerMirage":["slash","fire",66,22],"boilAcidVapor":["ring","lava",66,50],"boilMistCloud":["ring","lava",66,50],"bombBlastDance":["eyes","fire",48,50],"borutoStream":["beam","lightning",48,40],"brackenBoneForest":["column","steel",48,50],"buddhaHands":["summon","holy",68,52,"hands"],"burningAshCloud":["ring","fire",66,50],"butterflyBombFist":["burst","chakraR",66,40],"c2ClayDragon":["summon","holy",68,52,"dragon"],"c3Dragon":["orb","holy",32,50],"c4Karura":["burst","holy",66,40],"camelliaBoneSword":["slash","steel",66,22],"chainSickleSpin":["eyes","steel",48,50],"chakraScalpel":["slash","chakra",66,22],"chakraTrenchSlash":["slash","wind",66,22],"cherryBlossomImpactUlt":["column","chakraR",48,50],"cherryBlossomPunch":["burst","chakraR",66,40],"cherryGroundShatter":["wave","chakraR",66,50],"chibakuCore":["orb","earth",32,50],"chidoriSpear":["beam","lightning",48,40],"chidoriStream":["ring","lightning",66,50],"chidoriThrust":["beam","lightning",48,40],"clayBird":["summon","holy",68,52,"bird"],"claySpider":["burst","holy",66,40],"clematisBoneDrill":["beam","steel",48,40],"cloneRush":["burst","holy",66,40],"cm2BlackChidori":["beam","dark",48,40],"cm2OnyxBlast":["orb","dark",32,50],"cm2WingRush":["slash","dark",66,22],"crowCloneFeint":["summon","ink",68,52,"bird"],"crystalIceMirrorsUlt":["column","water",48,50],"daikokutenStorm":["column","ink",48,50],"deepForestBloom":["wave","wood",66,50],"deityGates":["column","chakraR",48,50],"demonMistExecution":["slash","chakraR",66,22],"dharmaRing":["ring","holy",66,50],"dmsSusanooSlash":["slash","chakra",66,22],"dragonFlameJutsu":["summon","fire",68,52,"dragon"],"drunkenFistFlurry":["burst","holy",66,40],"dustBeam":["beam","steel",48,40],"dustCubeTrap":["ring","steel",66,50],"dustDetachmentCube":["column","steel",48,50],"dynamicEntry":["burst","chakraG",66,40],"earthSpearFist":["burst","earth",66,40],"eightBranchesHydra":["summon","steel",68,52,"snake"],"eightTailsTwister":["eyes","chakraR",48,50],"eightTrigrams128":["ring","steel",66,50],"eightTrigrams64":["ring","chakra",66,50],"eightyGodsVacuum":["burst","steel",66,40],"enmaStaffStrike":["slash","holy",66,22],"executionerCleave":["slash","steel",66,22],"expansiveTruthOrb":["orb","ink",32,50],"falseDarkness":["beam","lightning",48,40],"fangOverFang":["eyes","sand",48,50],"fingerBoneBullets":["slash","steel",66,22],"fiveElementsCombo":["beam","holy",48,40],"fiveFeedingSharks":["summon","water",68,52,"shark"],"flowerPetalShuriken":["wave","chakraR",66,50],"fourCrimsonBarrier":["column","chakraR",48,50],"frogKataPalm":["burst","holy",66,40],"ftgKunaiThrow":["slash","holy",66,22],"ftgMutualSlash":["beam","chakra",48,40],"ftgSlice":["slash","steel",66,22],"gamabuntaOilFlame":["orb","fire",32,50],"gate6PeacockRush":["orb","chakraG",32,50],"gateSteamAura":["burst","chakraG",66,40],"gedoChainBind":["summon","chakraP",68,52,"snake"],"gentleFistStep":["summon","chakraP",68,52,"hands"],"goemonOilFire":["beam","fire",48,40],"goldenWheelSlice":["beam","holy",48,40],"grandFireball":["orb","fire",32,50],"guidingThunder":["ring","holy",66,50],"guillotineDrop":["wave","lightning",66,50],"gunbaiReflect":["ring","chakraP",66,50],"gyukiBijuudama":["beam","chakraP",48,40],"gyukiTentacleSlam":["summon","chakraP",68,52,"snake"],"haloDanceFlame":["orb","fire",32,50],"heavenlyKick":["column","holy",48,50],"hiddenLotus":["burst","chakraG",66,40],"hiddenMistShroud":["ring","water",66,50],"hiddenShadowSnakes":["summon","chakraP",68,52,"hands"],"highCompressionRasen":["orb","steel",32,50],"hirudoraTiger":["summon","water",68,52,"wolf"],"hirukoTailWhip":["summon","chakraP",68,52,"snake"],"hokageKuramaAvatar":["summon","chakraR",68,52,"wolf"],"hokageRasenFlash":["orb","holy",32,50],"humanBoulder":["orb","earth",32,50],"hundredHealingsBurst":["ring","chakraR",66,50],"hundredPuppetsUlt":["summon","chakraR",68,52,"bugs"],"hydrificationDash":["wave","water",66,50],"iceDomeShield":["ring","water",66,50],"iceMirrorDash":["slash","water",66,22],"iceSenbonRain":["slash","water",66,22],"indraLightningRain":["slash","chakraP",66,22],"indraSusanooArrow":["beam","chakraP",48,40],"indrasArrow":["beam","lightning",48,40],"infiniteTsukuyomi":["ring","chakraR",66,50],"inkBirdStrike":["summon","ink",68,52,"bird"],"inkGodsScroll":["column","ink",48,50],"inkLionRush":["summon","ink",68,52,"wolf"],"inkOctopusClone":["ring","ink",66,50],"inkSnakeBind":["summon","ink",68,52,"snake"],"inkTigerSeal":["summon","ink",68,52,"wolf"],"innerSakuraBarrageUlt":["burst","chakraR",66,40],"innerSakuraUpper":["burst","chakraR",66,40],"inorganicReanimation":["column","earth",48,50],"insectJamming":["ring","dark",66,50],"ironPyramid":["column","ink",48,50],"ironSandDrizzle":["slash","ink",66,22],"isshikiBlackRods":["slash","ink",66,22],"izanamiLoop":["eyes","chakraP",48,50],"jashinBloodCircle":["ring","chakraR",66,50],"juubitoTruthShield":["column","ink",48,50],"kagutsuchiSpikes":["slash","ink",66,22],"kaitenSpin":["eyes","chakra",48,50],"kamuiPhaseStrike":["eyes","dark",48,50],"kamuiRaikiri":["beam","dark",48,40],"kamuiShuriken":["spark","dark",32,22],"kamuiWarp":["eyes","dark",48,50],"karmaRasen":["orb","chakra",32,50],"karmaRasenDan":["beam","chakraP",48,40],"katsuyuAcid":["ring","chakraG",66,50],"katsuyuSummonUlt":["summon","chakraG",68,52,"slug"],"kawakiArmBlade":["slash","chakraR",66,22],"kawakiCubeDrop":["column","ink",48,50],"kawakiKarmaBlast":["beam","chakraR",48,40],"kcmChakraArms":["summon","chakraR",68,52,"hands"],"kcmKuramaBeam":["beam","chakraR",48,40],"kcmMinatoBijuudama":["orb","chakraR",32,50],"kcmMiniBijuudama":["orb","chakraR",32,50],"kcmPlanetaryRasen":["ring","chakraR",66,50],"kidRasengan":["orb","chakra",32,50],"kikaichuSwarm":["summon","dark",68,52,"hands"],"kirinStrike":["column","lightning",48,50],"kotoamatsukamiRing":["ring","chakraR",66,50],"kunaiBarrage":["slash","steel",66,22],"kunaiFanRain":["slash","steel",66,22],"kunaiTrapWire":["slash","steel",66,22],"kuramaTailSweep":["slash","chakraR",66,22],"kuroariTrap":["ring","dark",66,50],"kusanagiExtend":["slash","steel",66,22],"kyuubiClawSlash":["slash","chakraR",66,22],"kyuubiRoarWave":["ring","chakraR",66,50],"larchBoneBurst":["burst","steel",66,40],"lavaBoilCataclysm":["column","lava",48,50],"lavaCorrosiveWave":["wave","lava",66,50],"lavaMonsterGlob":["ring","lava",66,50],"lavaRasenShuriken":["spark","lava",32,22],"leafHurricane":["eyes","wind",48,50],"leafRisingWind":["slash","wind",66,22],"ligerBomb":["column","lightning",48,50],"lightBoulderFist":["burst","earth",66,40],"lightningElbow":["burst","lightning",66,40],"lightningHound":["summon","lightning",68,52,"wolf"],"lightningLariat":["burst","lightning",66,40],"limboBorderJail":["summon","chakraP",68,52,"hands"],"lionBarrage":["burst","steel",66,40],"logDecoyExplosion":["burst","fire",66,40],"magnetRasen":["orb","sand",32,50],"majesticAttireKurama":["summon","chakraP",68,52,"hands"],"majesticDestroyerFlame":["orb","fire",32,50],"mandaStrike":["summon","chakraP",68,52,"snake"],"maskBeam":["beam","fire",48,40],"massiveRasengan":["orb","chakra",32,50],"megaShark":["summon","water",68,52,"shark"],"mindDestructionPulse":["burst","chakraP",66,40],"mindTransferWave":["ring","chakraR",66,50],"mitoticRegen":["ring","chakraG",66,50],"mitsukiSnakeLightning":["beam","chakraG",48,40],"mitsukiWindScythe":["slash","wind",66,22],"momoInukaiTakeru":["summon","fire",68,52,"snake"],"momoPhoenix":["summon","fire",68,52,"bird"],"momoTakamimusubi":["orb","chakraR",32,50],"morningPeacock":["orb","fire",32,50],"mountainCrusher":["summon","chakra",68,52,"hands"],"mudDragonFlame":["orb","fire",32,50],"mudWallGuard":["column","earth",48,50],"nagatoLaserCannon":["beam","holy",48,40],"nagatoSoulDragon":["summon","chakraP",68,52,"dragon"],"needleJizo":["slash","steel",66,22],"nerveScrambleStrike":["beam","chakraG",48,40],"nightGuyDragon":["summon","chakraR",68,52,"dragon"],"nunobokoSword":["slash","ink",66,22],"odamaRasengan":["orb","chakra",32,50],"paperBombTrap":["burst","fire",66,40],"paperLance":["beam","steel",48,40],"paperOceanUlt":["column","steel",48,50],"paperShuriken":["spark","steel",32,22],"paperWingDive":["summon","steel",68,52,"bird"],"parasiteSpindle":["eyes","dark",48,50],"partialExpansionPalm":["summon","earth",68,52,"hands"],"passingFang":["slash","sand",66,22],"phoenixFlowerShuriken":["orb","fire",32,50],"planetaryChibaku":["orb","dark",32,50],"poisonFlowerMist":["ring","chakraR",66,50],"primaryLotus":["eyes","wind",48,50],"protective64Palms":["eyes","chakraP",48,50],"puppetPoisonDarts":["slash","chakraP",66,22],"raijinFlash":["beam","holy",48,40],"raijinRasengan":["orb","holy",32,50],"raikiriDash":["beam","lightning",48,40],"rasenBarrage":["orb","chakra",32,50],"rasenshuriken":["spark","chakra",32,22],"rashomonGate":["column","steel",48,50],"reaperDeathSeal":["burst","chakraP",66,40],"sageDoubleRasen":["orb","holy",32,50],"sageRasenShuriken":["spark","holy",32,22],"sageSnakeDragonUlt":["summon","steel",68,52,"dragon"],"sageSnakeLightningUlt":["summon","chakraG",68,52,"bird"],"sageTayuyaFlute":["eyes","chakraP",48,50],"sageWhiteRage":["ring","steel",66,50],"samehadaDrain":["slash","water",66,22],"sandCoffin":["summon","sand",68,52,"hands"],"sandMausoleum":["column","sand",48,50],"sandShieldRing":["ring","sand",66,50],"sandShuriken":["slash","sand",66,22],"sandTsunami":["wave","sand",66,50],"sandWave":["wave","sand",66,50],"sanshouoShield":["column","earth",48,50],"saradaChidoriBurst":["beam","lightning",48,40],"saradaFireball":["orb","fire",32,50],"saradaShannaroSlam":["wave","chakraR",66,50],"searingMigraine":["orb","fire",32,50],"sekizoCannon":["burst","chakraR",66,40],"shadowPitfallUlt":["column","ink",48,50],"shadowPossession":["wave","ink",66,50],"shadowSewing":["slash","ink",66,22],"shadowStrangle":["summon","ink",68,52,"hands"],"shisuiSusanooDrill":["eyes","chakraG",48,50],"shukakuSandSpear":["beam","sand",48,40],"shurikenShadowClone":["spark","steel",32,22],"silentMistBlade":["slash","water",66,22],"silverWheelRebirth":["eyes","chakraG",48,50],"sixPathsUltraShuriken":["spark","chakraR",32,22],"sixTailsBijuudamaUlt":["beam","chakraR",48,40],"sixTailsBoneSlam":["wave","chakraR",66,50],"sixTailsClaw":["slash","chakraR",66,22],"sixTailsOrb":["orb","chakraR",32,50],"spikyBoulder":["orb","steel",32,50],"stormReleaseFang":["beam","chakraP",48,40],"superExpansionSlam":["column","chakraR",48,50],"susanooFlameArrow":["beam","chakraP",48,40],"susanooRibSlash":["slash","chakraP",66,22],"susanooTwinSlash":["slash","chakra",66,22],"swampUnderworld":["wave","earth",66,50],"tandemPaperBombs":["burst","fire",66,40],"tenTailsCataclysm":["column","chakraR",48,50],"tenseiganOrbs":["orb","chakraG",32,50],"threeHeadedWolf":["summon","chakraR",68,52,"wolf"],"toadFlameBullet":["orb","fire",32,50],"totsukaBlade":["slash","chakraR",66,22],"tripleScytheThrow":["slash","chakraR",66,22],"truthSeekerOrb":["orb","ink",32,50],"tsukuyomiMoon":["ring","chakraR",66,50],"twinDragonScrolls":["summon","holy",68,52,"dragon"],"twinLionsFist":["summon","chakraP",68,52,"bird"],"twinMeteors":["orb","fire",32,50],"twoHeadedWolf":["summon","chakraR",68,52,"wolf"],"universalPull":["eyes","dark",48,50],"upRasengan":["orb","chakra",32,50],"uzumakiBarrage":["burst","holy",66,40],"vanishingRasengan":["orb","chakra",32,50],"vermilionRasengan":["orb","chakraR",32,50],"waterArmCrush":["burst","water",66,40],"waterBlobGuard":["ring","water",66,50],"waterDemonWave":["summon","water",68,52,"wolf"],"waterDragonBullet":["summon","water",68,52,"dragon"],"waterDragonFang":["summon","water",68,52,"dragon"],"waterDragonWall":["column","water",48,50],"waterGreatSword":["slash","water",66,22],"waterGunShot":["orb","water",32,50],"waterPillarWall":["column","water",48,50],"waterPrisonOrb":["orb","water",32,50],"waterPrisonSharkDome":["ring","water",66,50],"waterSeveringWave":["beam","water",48,40],"waterSharkBullet":["summon","water",68,52,"shark"],"weaselKamaitachi":["summon","wind",68,52,"wolf"],"welcomingApproach":["summon","holy",68,52,"hands"],"whiteLightBlade":["slash","steel",66,22],"windNetGust":["eyes","wind",48,50],"windScytheFan":["slash","wind",66,22],"windSeaDragon":["summon","wind",68,52,"dragon"],"woodBeamSnare":["summon","wood",68,52,"snake"],"woodCuttingSprigs":["slash","wood",66,22],"woodDomedWall":["column","wood",48,50],"woodDragon":["summon","wood",68,52,"dragon"],"woodFourPillar":["column","wood",48,50],"woodGolemPunch":["burst","wood",66,40],"woodHokageSeal":["ring","wood",66,50],"yasakaMagatama":["spark","chakraR",32,22]};
  Object.keys(V12_KINDS).forEach(function (k) {
    if (D[k]) return;
    var v = V12_KINDS[k], ex = { rim: 1, trail: v[0] === "orb" ? 1 : 0 };
    if (v[4]) ex.animal = v[4];
    def(k, v[0], v[1], v[2], v[3], ex);
  });
  // __V12_KINDS_END__
  ['rasenshuriken', 'lavaRasenShuriken', 'sageRasenShuriken', 'sixPathsUltraShuriken'].forEach(function (k) {
    if (D[k]) D[k].hd = 'rasenshuriken_hd';
  });

  function resolve(kind) { return D[kind] ? kind : REG[kind]; }

  // ---------- v12.1 96-form canonical Charge & Lunge-Wrap VFX profiles ----------
  // formId -> [archetype, primaryEl, secondaryEl, anchor]
  // archetypes: 'rasengan' | 'chidori' | 'fist' | 'palm' | 'flame' | 'water' | 'sand' | 'ink'
  var CHAR_STYLE = {
    // Naruto eras & Rasengan/Sage/KCM/Baryon users
    naruto_kid: ['rasengan', 'chakra', 'wind'],
    naruto: ['rasengan', 'chakra', 'wind'],
    sage_naruto: ['rasengan', 'chakra', 'holy'],
    kcm_naruto: ['rasengan', 'holy', 'chakra'],
    hokage_naruto: ['rasengan', 'holy', 'fire'],
    sixpaths_naruto: ['rasengan', 'holy', 'chakra'],
    kurama_naruto: ['fist', 'chakraR', 'fire'],
    sixtails_naruto: ['fist', 'chakraR', 'dark'],
    baryon: ['fist', 'chakraR', 'holy'],
    minato: ['rasengan', 'holy', 'chakra'],
    edo_minato: ['rasengan', 'holy', 'fire'],
    jiraiya: ['rasengan', 'chakra', 'fire'],
    boruto: ['rasengan', 'chakra', 'lightning'],
    karma_boruto: ['rasengan', 'chakra', 'chakraP'],
    ashura: ['rasengan', 'holy', 'wind'],
    toneri: ['rasengan', 'chakraG', 'wind'],
    // Sasuke eras & Lightning/Chidori/Susanoo users
    sasuke_kid: ['chidori', 'lightning', 'chakra'],
    sasuke: ['chidori', 'lightning', 'chakra'],
    cm2_sasuke: ['chidori', 'dark', 'chakraP'],
    taka_sasuke: ['chidori', 'lightning', 'chakraP'],
    rinne_sasuke: ['chidori', 'chakraP', 'lightning'],
    adult_sasuke: ['chidori', 'chakraP', 'lightning'],
    kakashi_kid: ['chidori', 'lightning', 'steel'],
    kakashi: ['chidori', 'lightning', 'chakra'],
    anbu_kakashi: ['chidori', 'lightning', 'steel'],
    dms_kakashi: ['chidori', 'chakra', 'dark'],
    raikage: ['chidori', 'lightning', 'holy'],
    killerbee: ['chidori', 'lightning', 'chakraR'],
    sarada: ['chidori', 'lightning', 'fire'],
    indra: ['chidori', 'chakraP', 'lightning'],
    mitsuki: ['chidori', 'chakraG', 'wind'],
    // Taijutsu / Chakra-Fist / Strength / Karma users
    tsunade: ['fist', 'chakraG', 'chakraR'],
    sakura: ['fist', 'chakraR', 'chakra'],
    sakura_kid: ['fist', 'chakraR', 'steel'],
    rocklee: ['fist', 'chakraG', 'wind'],
    rocklee_kid: ['fist', 'chakraG', 'wind'],
    gate6_lee: ['fist', 'chakraG', 'fire'],
    guy: ['fist', 'chakraG', 'wind'],
    guy_gate8: ['fist', 'chakraR', 'fire'],
    choji: ['fist', 'chakraR', 'earth'],
    choji_kid: ['fist', 'earth', 'chakraR'],
    kiba: ['fist', 'sand', 'wind'],
    kiba_kid: ['fist', 'sand', 'wind'],
    kawaki: ['fist', 'chakraR', 'ink'],
    momoshiki: ['fist', 'chakraR', 'holy'],
    // Byakugan / Rinnegan / Dust / Mind Palm users
    neji: ['palm', 'chakra', 'steel'],
    neji_kid: ['palm', 'chakra', 'steel'],
    hinata: ['palm', 'chakraP', 'chakra'],
    hinata_kid: ['palm', 'chakra', 'chakraP'],
    pain: ['palm', 'chakraP', 'dark'],
    edo_nagato: ['palm', 'chakraP', 'chakraR'],
    kaguya: ['palm', 'steel', 'chakraP'],
    onoki: ['palm', 'steel', 'earth'],
    ino: ['palm', 'chakraP', 'chakraR'],
    ino_kid: ['palm', 'chakraP', 'chakraR'],
    // Fire / Amaterasu / Lava / Clay / Blood users
    itachi: ['flame', 'fire', 'ink'],
    edo_itachi: ['flame', 'fire', 'ink'],
    shisui: ['flame', 'fire', 'chakraG'],
    madara: ['flame', 'fire', 'chakraP'],
    valley_madara: ['flame', 'fire', 'chakraP'],
    obito: ['flame', 'fire', 'dark'],
    obito_kid: ['flame', 'fire', 'chakraR'],
    war_obito: ['flame', 'dark', 'chakraP'],
    hiruzen: ['flame', 'fire', 'holy'],
    asuma: ['flame', 'wind', 'fire'],
    mei: ['flame', 'lava', 'water'],
    deidara: ['flame', 'holy', 'fire'],
    kakuzu: ['flame', 'fire', 'lightning'],
    hidan: ['flame', 'chakraR', 'dark'],
    // Water / Ice / FTG-Water blade users
    tobirama: ['water', 'water', 'holy'],
    kisame: ['water', 'water', 'chakra'],
    zabuza: ['water', 'water', 'steel', 'weapon_tip'],
    suigetsu: ['water', 'water', 'steel', 'weapon_tip'],
    haku: ['water', 'water', 'steel'],
    // Sand / Wood / Wind / Paper / Bone / Bug / Puppet / Weapon users
    gaara: ['sand', 'sand', 'earth'],
    gaara_kid: ['sand', 'sand', 'earth'],
    hashirama: ['sand', 'wood', 'holy'],
    sage_hashirama: ['sand', 'wood', 'holy'],
    yamato: ['sand', 'wood', 'earth'],
    temari: ['sand', 'wind', 'steel', 'weapon_tip'],
    konan: ['sand', 'steel', 'chakra'],
    kimimaro: ['sand', 'steel', 'earth'],
    shino: ['sand', 'bug', 'dark'],
    shino_kid: ['sand', 'bug', 'dark'],
    sasori: ['sand', 'chakraR', 'ink'],
    kankuro: ['sand', 'chakraP', 'dark'],
    tenten: ['sand', 'steel', 'holy'],
    tenten_kid: ['sand', 'steel', 'holy'],
    // Ink / Shadow / Truth-Seeker / Snake users
    sai: ['ink', 'ink', 'steel'],
    shikamaru: ['ink', 'ink', 'dark'],
    shikamaru_kid: ['ink', 'ink', 'dark'],
    juubito: ['ink', 'ink', 'chakraR'],
    juubidara: ['ink', 'ink', 'chakraP'],
    isshiki: ['ink', 'ink', 'chakraR'],
    orochimaru: ['ink', 'dark', 'chakraP'],
    kabuto: ['ink', 'steel', 'chakraG']
  };

  function fighterFormId(f) {
    if (!f) return '';
    var d = f.def || {};
    if (f.awakened && d.awakenSpriteId) return d.awakenSpriteId;
    if (f.formId) return f.formId;
    return d.id || '';
  }
  function getCharStyle(f) {
    var fid = fighterFormId(f);
    var entry = CHAR_STYLE[fid] || (f && f.def && CHAR_STYLE[f.def.id]);
    if (entry) {
      return {
        arch: entry[0],
        el: entry[1],
        el2: entry[2] || entry[1],
        anchor: entry[3] || 'hand_R',
        pal: PAL[entry[1]] || PAL.chakra,
        pal2: PAL[entry[2] || entry[1]] || PAL.chakra
      };
    }
    return { arch: 'rasengan', el: 'chakra', el2: 'wind', anchor: 'hand_R', pal: PAL.chakra, pal2: PAL.wind };
  }

  // Hand-anchored Charge VFX (synced to ANIM_V12.getPhase === 'charge')
  function drawChargeFX(c, x, y, dir, st, cp, isSuper, isAwaken, seed) {
    var P = st.pal, P2 = st.pal2, arch = st.arch;
    var r = (isAwaken ? 30 : (isSuper ? 22 : 16)) * (.55 + .55 * cp) * (.92 + .1 * Math.sin(tick * .55));
    var rnd = mul((seed ^ (tick >> 1) * 131) >>> 0);
    var isDark = (st.el === 'ink' || st.el === 'dark');
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);

    // Outer ambient gather glow
    c.globalCompositeOperation = 'lighter';
    glow(c, 0, 0, r * 2.1, isDark ? P[3] : P[2], .45 * (.4 + .6 * cp));
    glow(c, 0, 0, r * 1.25, P[1], .7 * (.4 + .6 * cp));

    if (arch === 'rasengan') {
      if (hdImg('rasengan_hd')) {
        var rsz = r * 2.7;
        drawHdSprite(c, 'rasengan_hd', 0, 0, rsz, rsz, tick * .22, .96, 'source-over');
        drawHdSprite(c, 'rasengan_hd', 0, 0, rsz * 1.12, rsz * 1.12, -tick * .12, .38, 'lighter');
      } else {
        // Concentric glowing Rasengan sphere (fallback while loading)
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = .9; c.strokeStyle = '#121828'; c.lineWidth = 2.2;
        c.beginPath(); c.arc(0, 0, r * 1.02, 0, TAU); c.stroke();
        c.fillStyle = P[1]; c.beginPath(); c.arc(0, 0, r * .94, 0, TAU); c.fill();
        c.globalCompositeOperation = 'lighter';
        // spinning inner wind/chakra swirls
        c.strokeStyle = P[0]; c.lineWidth = 2; c.globalAlpha = .9;
        for (var k = 0; k < 3; k++) {
          var a0 = tick * .22 + k * TAU / 3;
          c.beginPath(); c.arc(0, 0, r * (.55 + k * .12), a0, a0 + 2.1); c.stroke();
        }
        // outer pulsing energy ring + radial aura ticks
        var pr = r * (1.28 + .18 * Math.sin(tick * .4));
        c.strokeStyle = P2[1]; c.lineWidth = 1.8; c.globalAlpha = .78;
        c.beginPath(); c.arc(0, 0, pr, 0, TAU); c.stroke();
        c.strokeStyle = P[0]; c.lineWidth = 1.4;
        for (var q = 0; q < 8; q++) {
          var qa = q / 8 * TAU + tick * .08;
          c.beginPath(); c.moveTo(Math.cos(qa) * r * 1.02, Math.sin(qa) * r * 1.02);
          c.lineTo(Math.cos(qa) * pr * 1.15, Math.sin(qa) * pr * 1.15); c.stroke();
        }
        // pure white inner core
        c.fillStyle = P[0]; c.globalAlpha = .98;
        c.beginPath(); c.arc(0, 0, r * .46, 0, TAU); c.fill();
      }
    } else if (arch === 'chidori') {
      // Crackling jagged Chidori lightning wrapping hand & forearm (v13 HD lightning_hd + arcs)
      if (hdImg('lightning_hd')) {
        var lsz = r * 2.55;
        drawHdSprite(c, 'lightning_hd', 0, 0, lsz, lsz, Math.floor(tick / 2) * 1.1, .95, 'source-over');
        drawHdSprite(c, 'lightning_hd', 0, 0, lsz * 1.1, lsz * 1.1, Math.floor(tick / 3) * -.9, .4, 'lighter');
      } else {
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = .85; c.fillStyle = '#101b36';
        c.beginPath(); c.arc(0, 0, r * .72, 0, TAU); c.fill();
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = P[1]; c.globalAlpha = .92;
        c.beginPath(); c.arc(0, 0, r * .55, 0, TAU); c.fill();
        c.fillStyle = P[0]; c.globalAlpha = 1;
        c.beginPath(); c.arc(0, 0, r * .32, 0, TAU); c.fill();
      }
      c.globalCompositeOperation = 'lighter';
      // jagged crackling lightning arcs (wrapping back along forearm)
      var nArcs = hdImg('lightning_hd') ? (isSuper ? 5 : 4) : (isSuper ? 8 : 6);
      for (var i = 0; i < nArcs; i++) {
        var baseA = (i < 2) ? (Math.PI + (rnd() - .5) * .9) : (i / nArcs * TAU + rnd() * .6);
        var len = r * (1.25 + rnd() * 1.15);
        // dark blue outer bolt + crisp white-cyan inner bolt
        var pts = [[0, 0]], bx = 0, by = 0, ba = baseA;
        for (var s = 0; s < 4; s++) {
          bx += Math.cos(ba) * (len * .28); by += Math.sin(ba) * (len * .28);
          ba += (rnd() - .5) * 1.5; pts.push([bx, by]);
        }
        c.strokeStyle = P[2]; c.lineWidth = 3.2; c.globalAlpha = .75;
        c.beginPath(); c.moveTo(0, 0); for (s = 1; s < pts.length; s++) c.lineTo(pts[s][0], pts[s][1]); c.stroke();
        c.strokeStyle = P[0]; c.lineWidth = 1.5; c.globalAlpha = .98;
        c.beginPath(); c.moveTo(0, 0); for (s = 1; s < pts.length; s++) c.lineTo(pts[s][0], pts[s][1]); c.stroke();
      }
      // crisp electric micro-sparks
      c.fillStyle = P[0]; c.globalAlpha = .9;
      for (i = 0; i < 5; i++) {
        var sa = rnd() * TAU, sd = r * (.9 + rnd() * 1.1);
        c.fillRect(Math.cos(sa) * sd - 1.5, Math.sin(sa) * sd - 1.5, 3, 3);
      }
    } else if (arch === 'fist') {
      // Condensed chakra-impact fist sheath + 4-point anime flare + rising sparks
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = '#161220'; c.lineWidth = 2.4; c.globalAlpha = .88;
      c.beginPath(); c.arc(0, 0, r * .92, 0, TAU); c.stroke();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = P[1]; c.lineWidth = 3; c.globalAlpha = .9;
      c.beginPath(); c.arc(0, 0, r * .86, 0, TAU); c.stroke();
      // anime 4-point impact star
      c.fillStyle = P[0]; c.globalAlpha = .95;
      c.beginPath();
      for (var p = 0; p < 8; p++) {
        var pa = p * Math.PI / 4 + tick * .08, pr2 = (p % 2 === 0) ? r * 1.45 : r * .34;
        if (p === 0) c.moveTo(Math.cos(pa) * pr2, Math.sin(pa) * pr2); else c.lineTo(Math.cos(pa) * pr2, Math.sin(pa) * pr2);
      }
      c.closePath(); c.fill();
      // secondary pulsing ring
      c.strokeStyle = P2[1]; c.lineWidth = 2; c.globalAlpha = .72;
      c.beginPath(); c.arc(0, 0, r * (1.1 + .25 * ((tick % 12) / 12)), 0, TAU); c.stroke();
    } else if (arch === 'palm') {
      // Twin rotating gentle-fist / Rinnegan trigrams rings
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = '#141828'; c.lineWidth = 2.4; c.globalAlpha = .82;
      c.beginPath(); c.arc(0, 0, r * 1.05, 0, TAU); c.stroke();
      c.globalCompositeOperation = 'lighter';
      for (var g2 = 0; g2 < 2; g2++) {
        var rr2 = r * (g2 === 0 ? 1.0 : .68), dir2 = g2 === 0 ? 1 : -1;
        c.strokeStyle = g2 === 0 ? P[1] : P2[0]; c.lineWidth = 2.2; c.globalAlpha = .9;
        c.beginPath(); c.arc(0, 0, rr2, tick * .15 * dir2, tick * .15 * dir2 + TAU * .75); c.stroke();
      }
      c.fillStyle = P[0]; c.globalAlpha = .92;
      c.beginPath(); c.arc(0, 0, r * .34, 0, TAU); c.fill();
    } else if (arch === 'flame') {
      // Swirling flame / Amaterasu tongues circling hand (v13 HD fireball_hd)
      var darkCore = (st.el2 === 'ink' || st.el === 'dark');
      if (!darkCore && hdImg('fireball_hd')) {
        var fsz = r * 2.5;
        drawHdSprite(c, 'fireball_hd', 0, 0, fsz, fsz, tick * .12, .94, 'source-over');
        drawHdSprite(c, 'fireball_hd', 0, 0, fsz * 1.1, fsz * 1.1, -tick * .08, .35, 'lighter');
      } else {
        for (var f = 0; f < 6; f++) {
          var fa = f / 6 * TAU + tick * .14, fd = r * (.62 + .22 * Math.sin(tick * .3 + f));
          var fx2 = Math.cos(fa) * fd, fy2 = Math.sin(fa) * fd, fs = r * .48;
          c.globalCompositeOperation = darkCore ? 'source-over' : 'lighter';
          c.fillStyle = darkCore ? '#100c18' : P[f % 2 ? 1 : 2];
          c.strokeStyle = darkCore ? P[1] : P[0]; c.lineWidth = 1.6; c.globalAlpha = .9;
          c.beginPath(); c.moveTo(fx2, fy2 - fs * 1.4); c.quadraticCurveTo(fx2 + fs * .75, fy2, fx2, fy2 + fs * .5); c.quadraticCurveTo(fx2 - fs * .75, fy2, fx2, fy2 - fs * 1.4); c.fill(); c.stroke();
        }
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = P[0]; c.globalAlpha = .9; c.beginPath(); c.arc(0, 0, r * .38, 0, TAU); c.fill();
      }
    } else if (arch === 'water') {
      // Orbiting hydro ribbons + foam highlights + golden FTG glint if secondary is holy
      for (var w = 0; w < 3; w++) {
        var wa = tick * .18 + w * TAU / 3;
        c.globalCompositeOperation = 'source-over';
        c.strokeStyle = '#0e2038'; c.lineWidth = 4.2; c.globalAlpha = .7;
        c.beginPath(); c.arc(0, 0, r * (.75 + w * .18), wa, wa + 1.8); c.stroke();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = (w === 2 && st.el2 === 'holy') ? P2[1] : P[w % 2]; c.lineWidth = 2.4; c.globalAlpha = .92;
        c.beginPath(); c.arc(0, 0, r * (.75 + w * .18), wa, wa + 1.8); c.stroke();
      }
      c.fillStyle = P[0]; c.globalAlpha = .9; c.beginPath(); c.arc(0, 0, r * .36, 0, TAU); c.fill();
    } else if (arch === 'sand') {
      // Orbiting sand / wood / petal / bone shards with crisp ink edges
      c.globalCompositeOperation = 'source-over';
      for (var sd2 = 0; sd2 < 7; sd2++) {
        var sa2 = sd2 / 7 * TAU + tick * .16, sdist = r * (.7 + .35 * Math.sin(tick * .2 + sd2));
        var sx2 = Math.cos(sa2) * sdist, sy2 = Math.sin(sa2) * sdist * .85, ss2 = r * .28;
        c.save(); c.translate(sx2, sy2); c.rotate(sa2 * 1.6);
        c.fillStyle = P[sd2 % 2 ? 1 : 2]; c.strokeStyle = '#1c1814'; c.lineWidth = 1.4; c.globalAlpha = .92;
        c.beginPath(); c.moveTo(ss2, 0); c.lineTo(0, ss2 * .7); c.lineTo(-ss2, 0); c.lineTo(0, -ss2 * .7); c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = P[0]; c.lineWidth = 1.8; c.globalAlpha = .8;
      c.beginPath(); c.arc(0, 0, r * .62, tick * .2, tick * .2 + TAU * .7); c.stroke();
    } else {
      // 'ink': high-contrast black-ink sphere with bright luminous rim + swirling brush tendrils
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#090b14'; c.strokeStyle = P2[3] || P[3]; c.lineWidth = 2.6; c.globalAlpha = .96;
      c.beginPath(); c.arc(0, 0, r * .88, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = P[0]; c.lineWidth = 1.5;
      for (var ik = 0; ik < 3; ik++) {
        var ia = tick * .2 + ik * TAU / 3;
        c.beginPath(); c.arc(0, 0, r * (1.1 + ik * .12), ia, ia + 1.5); c.stroke();
      }
    }
    c.restore();
  }

  // Directional anime speed/element Lunge-Wrap VFX (synced to ANIM_V12.getPhase === 'release')
  function drawLungeWrapFX(c, cx, cy, hx, hy, dir, st, rp, isSuper, isDash, seed) {
    var P = st.pal, P2 = st.pal2, arch = st.arch;
    var envR = Math.sin(clamp(rp, 0, 1) * Math.PI);
    if (envR <= .04) return;
    var rnd = mul((seed ^ (tick >> 1) * 257) >>> 0);
    var len = (isDash ? 58 : (isSuper ? 128 : 94)) * (.75 + .35 * envR);
    var spreadY = isDash ? 26 : (isSuper ? 44 : 34);
    var isDark = (st.el === 'ink' || st.el === 'dark');

    c.save();
    c.translate(cx, cy);
    c.scale(dir, 1);

    // 1) Razor-sharp tapered anime speed/element wedges trailing behind the body
    var nLines = isDash ? 4 : (isSuper ? 8 : 6);
    for (var i = 0; i < nLines; i++) {
      var ly = ((i / (nLines - 1 || 1)) - .5) * 2 * spreadY + (rnd() - .5) * 6;
      var xLead = 20 - Math.abs(ly) * .32;
      var xTail = xLead - len * (.5 + rnd() * .55);
      var hw = (i % 3 === 0 ? 2.4 : 1.5) * (isSuper ? 1.2 : 1);
      // dark-ink backing wedge for anime crispness
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = envR * (isDash ? .42 : .68);
      c.fillStyle = '#121624';
      c.beginPath();
      c.moveTo(xLead + 7, ly);
      c.lineTo(xLead - 4, ly - hw - 1.3);
      c.lineTo(xTail, ly);
      c.lineTo(xLead - 4, ly + hw + 1.3);
      c.closePath(); c.fill();
      // vivid tapered element wedge
      c.globalCompositeOperation = isDark ? 'source-over' : 'lighter';
      c.globalAlpha = envR * (isDash ? .78 : .94);
      c.fillStyle = (i % 3 === 0) ? P[0] : (i % 2 ? P[1] : P2[1]);
      c.beginPath();
      c.moveTo(xLead + 5, ly);
      c.lineTo(xLead - 4, ly - hw);
      c.lineTo(xTail, ly);
      c.lineTo(xLead - 4, ly + hw);
      c.closePath(); c.fill();
    }

    // 2) Archetype-specific body-wrap sheath (e.g. Sasuke horizontal Chidori lightning wrap!)
    if (!isDash) {
      if (arch === 'chidori') {
        c.globalCompositeOperation = 'lighter';
        var bolts = isSuper ? 5 : 4;
        for (var b = 0; b < bolts; b++) {
          var by0 = (b - (bolts - 1) * .5) * 14;
          var pts = [[24, by0 * .5]];
          var bx = 24, by = by0 * .5;
          for (var seg = 0; seg < 5; seg++) {
            bx -= len * .18;
            by = by0 + (rnd() - .5) * 18;
            pts.push([bx, by]);
          }
          c.strokeStyle = P[2]; c.lineWidth = 3.8; c.globalAlpha = envR * .75;
          c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (seg = 1; seg < pts.length; seg++) c.lineTo(pts[seg][0], pts[seg][1]); c.stroke();
          c.strokeStyle = P[0]; c.lineWidth = 1.7; c.globalAlpha = envR * .98;
          c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (seg = 1; seg < pts.length; seg++) c.lineTo(pts[seg][0], pts[seg][1]); c.stroke();
        }
      } else if (arch === 'rasengan' || arch === 'palm') {
        // forward wind-chakra cone + concentric shockwave rings
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = P[0]; c.lineWidth = 2.4; c.globalAlpha = envR * .85;
        c.beginPath(); c.moveTo(32, 0); c.lineTo(-len * .45, -spreadY * .78); c.moveTo(32, 0); c.lineTo(-len * .45, spreadY * .78); c.stroke();
        for (var rg = 0; rg < 2; rg++) {
          var rx = 10 - rg * 28 - rp * 18;
          c.strokeStyle = rg === 0 ? P[0] : P[1]; c.lineWidth = 2.2; c.globalAlpha = envR * .78;
          c.beginPath(); c.ellipse(rx, 0, 8, spreadY * (.45 + rg * .22), 0, 0, TAU); c.stroke();
        }
      } else if (arch === 'fist') {
        // kinetic thrust shockwave cone + twin power rings
        c.globalCompositeOperation = 'lighter';
        for (var fr = 0; fr < 2; fr++) {
          var frx = 16 - fr * 26;
          c.strokeStyle = fr === 0 ? P[0] : P2[1]; c.lineWidth = 3.2 - fr; c.globalAlpha = envR * .88;
          c.beginPath(); c.ellipse(frx, 0, 9, spreadY * (.52 + fr * .22), 0, 0, TAU); c.stroke();
        }
      } else if (arch === 'flame' || arch === 'water' || arch === 'sand' || arch === 'ink') {
        // sweeping curved elemental wake ribbons hugging the body
        c.globalCompositeOperation = isDark ? 'source-over' : 'lighter';
        for (var rb = 0; rb < 3; rb++) {
          var rby = (rb - 1) * 18;
          c.strokeStyle = isDark ? (rb === 1 ? P2[3] || P[3] : '#0b0e18') : (rb === 1 ? P[0] : P[1]);
          c.lineWidth = rb === 1 ? 3.2 : 2.2; c.globalAlpha = envR * .88;
          c.beginPath();
          c.moveTo(22, rby * .5);
          c.quadraticCurveTo(-len * .35, rby + Math.sin(tick * .4 + rb) * 14, -len * .85, rby * 1.15);
          c.stroke();
        }
      }
    }
    c.restore();

    // 3) Carry a vivid hand-anchored impact glow on hand_R during early-to-mid release of skill/super
    if (!isDash && rp < .72 && (arch === 'rasengan' || arch === 'chidori' || arch === 'fist' || arch === 'palm')) {
      drawChargeFX(c, hx, hy, dir, st, 1.0 - rp * .35, isSuper, false, seed + 19);
    }
  }

  function drawFighterSync(c, fs) {
    if (!fs || !fs.length) return;
    var A = root.ANIM_V12;
    for (var j = 0; j < fs.length; j++) {
      var f = fs[j];
      if (!f) continue;
      var ph = null;
      try { if (A && A.getPhase) ph = A.getPhase(f); } catch (e) { }
      if (!ph && f.__phase) ph = f.__phase;
      if (!ph || !ph.phase || ph.phase === 'idle' || ph.phase === 'windup' || ph.phase === 'recover') continue;
      var stName = ph.state || f.state || '';
      var isSkill = /^(spec|upSpec|subSpec|airSpec|super|upSuper|downSuper)$/.test(stName);
      var isSuper = /^(super|upSuper|downSuper)$/.test(stName);
      var isAwaken = stName === 'awaken';
      var isDash = stName === 'dash' || stName === 'airdash';
      if (!isSkill && !isAwaken && !isDash) continue;
      var style = getCharStyle(f);
      var dir = f.facing < 0 ? -1 : 1;
      var seed = (j + 1) * 4099;
      if (ph.phase === 'charge' && (isSkill || isAwaken)) {
        var anc = anchorPos(f, isAwaken ? 'chest' : style.anchor);
        var cp = isAwaken ? clamp((ph.p - .25) / .30, 0, 1) : clamp((ph.p - .26) / .24, 0, 1);
        if (anc) drawChargeFX(c, anc.x, anc.y, dir, style, cp, isSuper, isAwaken, seed);
      } else if (ph.phase === 'release') {
        var chest = anchorPos(f, 'chest');
        var hand = anchorPos(f, style.anchor);
        var rp = isDash ? clamp((ph.p - .15) / .70, 0, 1) : clamp((ph.p - .50) / .30, 0, 1);
        if (chest && hand) drawLungeWrapFX(c, chest.x, chest.y, hand.x, hand.y, dir, style, rp, isSuper, isDash, seed);
      }
    }
  }

  // ---------- instances ----------
  var fx = []; for (i = 0; i < MAX_FX; i++) fx.push({ on: 0 });
  var fxIdx = 0, tick = 0, i;
  var FALLBACK = {
    hand_R: [28, -58], hand_L: [-6, -58], weapon_tip: [46, -54], mouth: [14, -72], chest: [6, -62], head: [4, -88], feet: [0, 0], back: [-18, -60], foot_R: [14, -6]
  };
  function anchorPos(owner, name) {
    if (!owner) return null;
    try {
      var A = root.ANIM_V12;
      if (A && A.getAnchor) { var r = A.getAnchor(owner, name); if (r) { if (typeof r.x === 'number') return { x: r.x, y: r.y }; if (r.length) return { x: r[0], y: r[1] }; } }
    } catch (e) { }
    var f = FALLBACK[name] || FALLBACK.chest, fc = owner.facing || 1;
    return { x: owner.x + f[0] * fc, y: owner.y + f[1] };
  }

  function spawn(kind, o) {
    o = o || {}; var id = resolve(kind); if (!id) return null; var d = D[id];
    var e = null; for (var k = 0; k < MAX_FX; k++) { var c = fx[(fxIdx + k) % MAX_FX]; if (!c.on) { e = c; break; } }
    if (!e) e = fx[fxIdx]; fxIdx = (fxIdx + 1) % MAX_FX; // overwrite oldest-ish when capped
    e.on = 1; e.id = id; e.d = d; e.x = o.x || 0; e.y = o.y || 0; e.dir = (o.facing < 0) ? -1 : 1; e.owner = o.owner || null; e.anchor = o.anchor || null;
    e.scale = (o.scale || 1) * (SCALE[kind] || 1); e.age = 0; e.dur = o.dur || d.dur; e.loop = !!o.loop; e.seed = (Math.random() * 1e9) | 0; e.rot = o.rot || 0;
    return e;
  }
  function update() {
    tick++;
    for (var k = 0; k < MAX_FX; k++) {
      var e = fx[k]; if (!e.on) continue; e.age++;
      if (e.anchor && e.owner) { var p = anchorPos(e.owner, e.anchor); if (p) { e.x = p.x; e.y = p.y; e.dir = e.owner.facing < 0 ? -1 : 1; } }
      if (!e.loop && e.age > e.dur) e.on = 0;
    }
    updateParts();
  }
  function renderOne(c, d, x, y, dir, scale, age, dur, seed, loop, rot) {
    var t = loop ? Math.min(.5, age / 30) : clamp(age / dur, 0, 1), E = loop ? Math.min(1, .25 + age / 10) : env(t);
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(dir, 1); c.globalCompositeOperation = (d.el === 'ink' || d.opaque) ? 'source-over' : 'lighter';
    // ink/dark/smoke use normal compositing for body so they read crisply
    var o = { t: t, E: E, age: age, scale: scale, seed: seed, dir: dir, wx: x, wy: y, looping: loop };
    S[d.shape](c, d, o);
    c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  var _fighters = function () { return root.__fighters ? root.__fighters() : []; };
  function rim(c, e, f) {
    var dx = e.x - f.x, dy = e.y - (f.y - 45), dist = Math.sqrt(dx * dx + dy * dy), reach = 190 * e.scale + 60;
    if (dist > reach || f === e.owner && e.anchor) return;
    var P = PAL[e.d.el][3], k = (1 - dist / reach) * env(clamp(e.age / e.dur, 0, 1)), side = dx >= 0 ? 1 : -1;
    c.save(); c.beginPath(); c.ellipse(f.x, f.y - 46, 26, 48, 0, 0, TAU); c.clip();
    c.globalCompositeOperation = 'lighter'; glow(c, e.x, e.y, reach, P, .5 * k);
    c.globalAlpha = .9 * k; c.strokeStyle = P; c.lineWidth = 3; c.beginPath(); c.ellipse(f.x, f.y - 46, 25, 47, 0, side > 0 ? -1.2 : Math.PI - 1.2 + 0, side > 0 ? 1.2 : Math.PI + 1.2); c.stroke();
    c.restore();
  }
  function draw(c) {
    var fs = _fighters(), k;
    c.save();
    drawFighterSync(c, fs);
    for (k = 0; k < MAX_FX; k++) { var e = fx[k]; if (!e.on) continue; renderOne(c, e.d, e.x, e.y, e.dir, e.scale, e.age, e.dur, e.seed, e.loop, e.rot); }
    drawParts(c);
    for (k = 0; k < MAX_FX; k++) { e = fx[k]; if (!e.on || !e.d.rim) continue; for (var j = 0; j < fs.length; j++) if (fs[j]) rim(c, e, fs[j]); }
    c.restore();
  }
  // Existing projectiles: draws with p.kind via registry. Returns true when drawn.
  function drawProjectile(c, p, tk) {
    var id = resolve(p.kind); if (!id) return false; var d = D[id];
    var dir = p.vx < 0 ? -1 : (p.vx > 0 ? 1 : (p.followOwner ? p.followOwner.facing : 1));
    var sc = ((p.w || 50) / (d.r * 1.6)) * (SCALE[p.kind] ? 1 : 1); sc = clamp(sc, .6, 2.6);
    var age = (p.age !== undefined ? p.age : tk) | 0;
    c.save(); c.globalCompositeOperation = (d.el === 'ink' || d.opaque) ? 'source-over' : 'lighter';
    var t = Math.min(.5, age / 30), o = { t: t, E: Math.min(1, .3 + age / 8), age: age, scale: sc, seed: (p.id || 7) * 977 | 0, dir: dir, wx: p.x, wy: p.y, looping: true };
    c.translate(p.x, p.y); c.scale(dir, 1); S[d.shape](c, d, o); c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (d.rim) { var fs = _fighters(), pe = { x: p.x, y: p.y, scale: sc, age: Math.min(age, 12), dur: 40, d: d, owner: p.owner || p.followOwner, anchor: null }; for (var j = 0; j < fs.length; j++) if (fs[j]) rim(c, pe, fs[j]); }
    return true;
  }
  function clear() { for (var k = 0; k < MAX_FX; k++) fx[k].on = 0; for (k = 0; k < MAX_PART; k++) parts[k].on = 0; }

  root.VFX_V12 = {
    spawn: spawn, update: update, draw: draw, drawProjectile: drawProjectile, clear: clear,
    has: function (k) { return !!resolve(k); }, kinds: function () { return Object.keys(D); }, aliases: function () { return Object.keys(REG); },
    register: function (alias, id) { if (D[id]) REG[alias] = id; },
    fighters: function (fn) { root.__fighters = fn; }, palette: PAL, charStyle: getCharStyle,
    hasHdPart: function (name) { return !!hdImg(name); },
    hdParts: function () { return HD_NAMES.slice(); },
    preloadHd: function () { for (var j = 0; j < HD_NAMES.length; j++) hdImg(HD_NAMES[j]); },
    activeCount: function () { var n = 0; for (var k = 0; k < MAX_FX; k++) n += fx[k].on; return n; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
