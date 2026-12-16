/* ============================================================================
 * STAGES_V12 — HD-2D 5-layer parallax stage runtime (team10_stages / @stages-art)
 *
 * World coordinate system is UNCHANGED (WORLD_W=1280, GROUND_Y=472, canvas 960x540).
 * Platform & floor collision lives in game code and is untouched; the painted floor
 * plane is anchored to world y = GROUND_Y (472).
 *
 * Public API:
 *   STAGES_V12.draw(ctx, stageId, camX, camY, t [, oldDraw]) -> boolean
 *     Draws layers 0-4 in world space. Returns false (and invokes oldDraw if given)
 *     when the HD asset is not yet decoded -> progressive fallback.
 *   STAGES_V12.drawFore(ctx, stageId, camX, camY, t) -> boolean
 *     Draws layer 5 (foreground parallax bokeh silhouettes + ground mist) in front
 *     of fighters in world space.
 *   STAGES_V12.setBase(path, ext?) / .setSources(map, quality?) / .preload(ids?)
 *   STAGES_V12.ready(id) / .has(id) / .ids / .perf (last draw ms)
 *
 * Layers (back -> front):
 *   0: Sky band        (0%..48%, parallax 0.16 + slow drift, overscanned)
 *   1: Far scenery     (34%..horizon+4%, parallax 0.08, soft top feather)
 *   2: Mid & Ground    (horizon-6%..100%, parallax 0.00, locked to GROUND_Y=472)
 *   3: Dynamic Light   (time-of-day tint, additive light shafts, bloom, lightning, mist)
 *   4: Ambient FX      (deterministic pooled particles per stage)
 *   5: Foreground      (drawFore: parallax 1.22 soft silhouettes + sweeping fog)
 *
 * Integrates automatically with window.V12.image('stages/' + id + '.webp') when present.
 * Strictly zero Chinese text drawn on canvas.
 * ========================================================================== */
(function (root) {
  'use strict';
  const W = 1340, H = 660, X0 = -30, GROUND = 472, GFRAC = 0.84, Y0 = GROUND - GFRAC * H;

  const CFG = {
    forest_death: { horizon: .75, light: [.65, 0],   lc: '200,255,170', shaft: .20, ang: .55,  tod: [[30,80,50,.10],[10,40,70,.15],[70,90,30,.08]],   pt: 'spore',   n: 42, fg: 'grass',  fgc: '6,16,10',  mist: '150,200,170' },
    hokage_rock:  { horizon: .77, light: [.70, .40], lc: '255,200,120', shaft: .22, ang: 2.35, tod: [[255,150,60,.10],[255,90,60,.14],[110,60,130,.14]], pt: 'leaf',    n: 28, fg: 'rocks',  fgc: '22,10,6',  mist: '255,210,160' },
    myoboku:      { horizon: .70, light: [.50, 0],   lc: '200,255,230', shaft: .22, ang: 1.57, tod: [[80,255,180,.08],[60,200,255,.10],[200,255,120,.08]], pt: 'firefly', n: 40, fg: 'grass',  fgc: '4,22,16',  mist: '190,255,235' },
    uchiha_shrine:{ horizon: .77, light: [.50, 0],   lc: '150,170,255', shaft: .07, ang: 1.57, tod: [[30,30,90,.14],[60,40,110,.12],[20,30,70,.16]],  pt: 'rain',    n: 68, fg: 'rocks',  fgc: '6,6,16',   mist: '120,130,200', flash: 1 },
    naruto_bridge:{ horizon: .75, light: [.52, 0],   lc: '220,235,255', shaft: .18, ang: 1.57, tod: [[150,190,230,.10],[100,130,180,.14],[200,210,230,.08]], pt: 'mote', n: 28, fg: 'rail',   fgc: '8,12,18',  mist: '200,220,235' },
    suna_arena:   { horizon: .76, light: [.35, 0],   lc: '255,220,150', shaft: .20, ang: 1.00, tod: [[255,190,90,.10],[255,140,60,.14],[200,120,70,.10]], pt: 'sand',    n: 52, fg: 'rocks',  fgc: '36,20,8',  mist: '255,220,160' },
    otsutsuki:    { horizon: .75, light: [.45, .20], lc: '255,120,200', shaft: .20, ang: 1.45, tod: [[200,60,200,.10],[120,60,220,.12],[255,90,170,.10]], pt: 'cube',    n: 26, fg: 'rocks',  fgc: '16,6,22',  mist: '210,130,230' },
    moon:         { horizon: .76, light: [.50, .10], lc: '160,255,240', shaft: .10, ang: 1.57, tod: [[80,200,220,.08],[60,120,220,.10],[120,230,200,.08]], pt: 'spark',   n: 32, fg: 'rocks',  fgc: '6,10,14',  mist: '140,230,220' },
    godtree:      { horizon: .76, light: [.67, .20], lc: '255,90,90',   shaft: .22, ang: 2.10, tod: [[255,60,60,.12],[160,30,110,.14],[255,100,60,.10]], pt: 'petal',   n: 36, fg: 'rocks',  fgc: '18,4,10',  mist: '255,120,130' },
    cloud:        { horizon: .78, light: [.72, 0],   lc: '255,235,170', shaft: .24, ang: 2.00, tod: [[255,220,130,.08],[110,130,190,.14],[255,200,100,.08]], pt: 'mote', n: 28, fg: 'rail',   fgc: '16,14,10', mist: '240,240,235', flash: .6 },
    bridge:       { horizon: .77, light: [.37, .05], lc: '255,225,170', shaft: .20, ang: 1.20, tod: [[200,220,255,.10],[255,190,130,.10],[100,130,190,.14]], pt: 'snow', n: 58, fg: 'rail',   fgc: '10,14,22', mist: '225,238,250' },
    war:          { horizon: .76, light: [.45, .45], lc: '255,150,60',  shaft: .22, ang: 1.57, tod: [[255,110,30,.12],[255,60,30,.14],[160,50,30,.14]],  pt: 'ember',   n: 48, fg: 'rocks',  fgc: '24,8,4',   mist: '255,160,100', flick: 1 },
    chunin:       { horizon: .79, light: [.30, 0],   lc: '255,240,190', shaft: .20, ang: 1.10, tod: [[255,235,170,.08],[255,200,130,.10],[200,220,255,.08]], pt: 'leaf', n: 20, fg: 'grass',  fgc: '28,22,8',  mist: '255,245,215' },
    ice:          { horizon: .72, light: [.50, 0],   lc: '120,255,220', shaft: .18, ang: 1.57, tod: [[80,255,210,.10],[120,160,255,.12],[210,110,255,.10]], pt: 'snow',  n: 52, fg: 'shards', fgc: '4,16,30',  mist: '200,240,255' },
    rain:         { horizon: .78, light: [.20, .25], lc: '200,240,255', shaft: .16, ang: 0.95, tod: [[40,90,130,.12],[30,60,110,.14],[60,120,140,.10]],  pt: 'rain',    n: 74, fg: 'rail',   fgc: '4,8,12',   mist: '150,190,210', flash: .35 },
    konoha:       { horizon: .77, light: [.78, .33], lc: '255,190,110', shaft: .22, ang: 2.40, tod: [[255,170,90,.10],[255,110,90,.14],[90,60,140,.15]], pt: 'leaf',    n: 26, fg: 'rail',   fgc: '24,10,6',  mist: '255,215,170' },
    valley:       { horizon: .78, light: [.62, .05], lc: '255,230,180', shaft: .24, ang: 1.75, tod: [[255,220,150,.08],[120,210,230,.10],[255,160,110,.10]], pt: 'mist', n: 28, fg: 'rocks',  fgc: '6,18,14',  mist: '225,245,250' },
    hideout:      { horizon: .77, light: [.50, .30], lc: '255,80,60',   shaft: .14, ang: 1.57, tod: [[255,50,30,.12],[160,30,40,.15],[255,90,40,.10]],   pt: 'ember',   n: 36, fg: 'rocks',  fgc: '12,2,2',   mist: '255,100,90', flick: 1 }
  };
  const IDS = Object.keys(CFG);

  const S = { base: '', ext: '.webp', src: {}, img: {}, bands: {}, bandOrder: [], perf: 0, sprites: {} };

  function v12Key(id) { return 'stages/' + id + '.webp'; }
  function url(id) { return S.src[id] || (S.base ? S.base + id + S.ext : null); }

  function getImage(id) {
    if (!CFG[id]) return null;
    if (root.V12 && typeof root.V12.has === 'function' && root.V12.has(v12Key(id))) {
      const im = root.V12.image(v12Key(id));
      if (im && im.complete && im.naturalWidth > 0) return im;
      return null;
    }
    let rec = S.img[id];
    if (!rec) {
      const u = url(id); if (!u) return null;
      const im = new Image(); im.decoding = 'async';
      rec = { im: im, ok: false };
      im.onload = function () { rec.ok = true; delete S.bands[id]; };
      im.src = u; S.img[id] = rec;
    }
    return rec.ok ? rec.im : null;
  }

  function ready(id) { return !!getImage(id); }

  // Build cropped parallax slices (zero ghosting, low fillrate).
  // Each slice covers only its vertical range [y0..y1] of the source image, with a
  // feathered top edge so it composites seamlessly over the deeper slice behind it.
  function mkSlice(im, y0, y1, fadeTopFrac, bw) {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    const sy = Math.max(0, Math.floor(y0 * ih));
    const sy2 = Math.min(ih, Math.ceil(y1 * ih));
    const sh = Math.max(1, sy2 - sy);
    const bh = Math.max(1, Math.round(bw * (sh / iw)));
    const c = document.createElement('canvas'); c.width = bw; c.height = bh;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, sy, iw, sh, 0, 0, bw, bh);
    if (fadeTopFrac > 0) {
      g.globalCompositeOperation = 'destination-in';
      const gr = g.createLinearGradient(0, 0, 0, bh);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(Math.min(0.95, fadeTopFrac), 'rgba(0,0,0,1)');
      gr.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = gr; g.fillRect(0, 0, bw, bh);
    }
    return { c: c, y0: sy / ih, h: sh / ih };
  }

  function getBands(id, im) {
    if (S.bands[id] && S.bands[id].im === im) return S.bands[id];
    const c = CFG[id], hor = c.horizon, bw = 1280;
    const sky = mkSlice(im, 0.00, 0.50, 0.0, bw);
    const far = mkSlice(im, 0.34, Math.min(0.95, hor + 0.05), 0.28, bw);
    const mid = mkSlice(im, Math.max(0.45, hor - 0.07), 1.00, 0.24, bw);
    const entry = { im: im, sky: sky, far: far, mid: mid };
    S.bands[id] = entry;
    S.bandOrder.push(id);
    // Keep at most 2 stages' offscreen slices in RAM during gameplay
    while (S.bandOrder.length > 2) {
      const old = S.bandOrder.shift();
      if (old !== id) delete S.bands[old];
    }
    return entry;
  }

  function glow(rgb) {
    if (S.sprites[rgb]) return S.sprites[rgb];
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(' + rgb + ',.85)');
    r.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    return (S.sprites[rgb] = c);
  }
  const PCOL = { spore: '190,255,150', leaf: '255,170,70', petal: '255,90,110', snow: '240,250,255', ember: '255,150,50', mote: '255,240,200', spark: '120,255,240', sand: '255,220,150', cube: '255,120,220', firefly: '210,255,120', mist: '235,248,255', rain: '190,215,255' };
  function hash(i, k) { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }
  function mix(a, b, u) { return a + (b - a) * u; }
  function todColor(c, sec) {
    const k = c.tod, n = k.length, p = (sec / 40) % n, i = Math.floor(p), u = p - i, s = u * u * (3 - 2 * u);
    const A = k[i % n], B = k[(i + 1) % n];
    return 'rgba(' + (mix(A[0], B[0], s) | 0) + ',' + (mix(A[1], B[1], s) | 0) + ',' + (mix(A[2], B[2], s) | 0) + ',' + mix(A[3], B[3], s).toFixed(3) + ')';
  }
  function flashAmt(c, sec, id) {
    if (!c.flash) return 0;
    const ph = (sec + hash(id.length, 3) * 5) % 5.4;
    let f = 0; if (ph < .14) f = 1 - ph / .14; else if (ph > .2 && ph < .34) f = .7 * (1 - (ph - .2) / .14);
    return f * c.flash;
  }

  function draw(ctx, id, camX, camY, t, oldDraw) {
    const c = CFG[id], im = getImage(id);
    if (!c || !im) { if (typeof oldDraw === 'function') oldDraw(); return false; }
    const p0 = (typeof performance !== 'undefined') ? performance.now() : 0;
    const B = getBands(id, im);
    const sec = t / 60, dx = (camX || 640) - 640, dy = (camY == null ? 300 : camY) - 300;
    ctx.save();
    ctx.fillStyle = '#05060a'; ctx.fillRect(-200, -200, 1700, 900);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';

    // Layer 0: Sky band (parallax 0.16 + slow drift, 10% horizontal overscan so edges stay covered)
    const skyW = W * 1.12, skyX = X0 - (skyW - W) * 0.5 + dx * 0.16 + Math.sin(sec * 0.12) * 8;
    ctx.drawImage(B.sky.c, skyX, Y0 + B.sky.y0 * H + dy * 0.04, skyW, B.sky.h * H);

    // Layer 1: Far scenery (parallax 0.08, 6% horizontal overscan)
    const farW = W * 1.06, farX = X0 - (farW - W) * 0.5 + dx * 0.08;
    ctx.drawImage(B.far.c, farX, Y0 + B.far.y0 * H + dy * 0.02, farW, B.far.h * H);

    // Layer 2: Mid & Ground plane (locked to world GROUND_Y = 472, zero horizontal drift)
    ctx.drawImage(B.mid.c, X0, Y0 + B.mid.y0 * H, W, B.mid.h * H);

    // Layer 3: Dynamic lighting — time-of-day tint + vertical depth shading
    ctx.fillStyle = todColor(c, sec); ctx.fillRect(-60, -60, 1400, 640);
    const g = ctx.createLinearGradient(0, -60, 0, 560);
    g.addColorStop(0, 'rgba(0,0,0,.18)'); g.addColorStop(.35, 'rgba(0,0,0,0)');
    g.addColorStop(.86, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.20)');
    ctx.fillStyle = g; ctx.fillRect(-60, -60, 1400, 640);

    // Light shafts (additive) + light-source bloom
    ctx.globalCompositeOperation = 'lighter';
    const ox = X0 + c.light[0] * W + dx * 0.10, oy = Y0 + c.light[1] * H + dy * 0.03;
    const fl = c.flick ? .75 + .25 * Math.sin(sec * 9) * Math.sin(sec * 3.3) : 1;
    for (let k = 0; k < 5; k++) {
      const a = c.ang + (k - 2) * .21 + Math.sin(sec * .3 + k * 1.7) * .035, hw = .035 + hash(k, 7) * .035, L = 980;
      const ex = ox + Math.cos(a) * L, ey = oy + Math.sin(a) * L;
      const lg = ctx.createLinearGradient(ox, oy, ex, ey);
      const al = c.shaft * fl * (.55 + .45 * Math.sin(sec * .7 + k * 2.1));
      lg.addColorStop(0, 'rgba(' + c.lc + ',' + al.toFixed(3) + ')'); lg.addColorStop(1, 'rgba(' + c.lc + ',0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(a - hw) * L * 1.05, oy + Math.sin(a - hw) * L * 1.05);
      ctx.lineTo(ox + Math.cos(a + hw) * L * 1.05, oy + Math.sin(a + hw) * L * 1.05); ctx.closePath(); ctx.fill();
    }
    const bl = glow(c.lc); ctx.globalAlpha = .34 * fl; ctx.drawImage(bl, ox - 150, oy - 150, 300, 300); ctx.globalAlpha = 1;

    // Layer 4: Ambient particles
    const pc = PCOL[c.pt], sp = glow(pc);
    ctx.fillStyle = 'rgba(' + pc + ',.55)'; ctx.strokeStyle = 'rgba(' + pc + ',.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < c.n; i++) {
      const r1 = hash(i, 1), r2 = hash(i, 2), r3 = hash(i, 3), r4 = hash(i, 4), ty = c.pt;
      let x, y, s = 3 + r3 * 5, a = .35 + r4 * .45;
      if (ty === 'snow') { x = ((r1 * 1500 + sec * (14 + r3 * 18) + Math.sin(sec * .9 + i) * 20) % 1500) - 110; y = ((r2 * 640 + sec * (26 + r4 * 34)) % 640) - 40; s = 2 + r3 * 3; }
      else if (ty === 'rain') { x = ((r1 * 1500 + sec * 120) % 1500) - 110; y = ((r2 * 640 + sec * (520 + r4 * 200)) % 640) - 40; ctx.globalAlpha = .3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 18 + r3 * 10); ctx.stroke(); ctx.globalAlpha = 1; continue; }
      else if (ty === 'leaf' || ty === 'petal') { x = ((r1 * 1500 + sec * (28 + r3 * 26) + Math.sin(sec * 1.1 + i) * 30) % 1500) - 110; y = ((r2 * 600 + sec * (22 + r4 * 22)) % 600) - 40; s = 4 + r3 * 4; }
      else if (ty === 'ember' || ty === 'spore') { x = r1 * 1340 - 30 + Math.sin(sec * .5 + i * 3) * 30; y = 560 - ((r2 * 560 + sec * (18 + r4 * 38)) % 560); a *= .6 + .4 * Math.sin(sec * 3 + i); }
      else if (ty === 'sand') { x = ((r1 * 1500 + sec * (260 + r3 * 220)) % 1500) - 110; y = 300 + r2 * 250 + Math.sin(sec * 2 + i) * 14; ctx.globalAlpha = .35; ctx.fillRect(x, y, 22 + r3 * 24, 1.6); ctx.globalAlpha = 1; continue; }
      else if (ty === 'cube') { x = r1 * 1340 - 30 + Math.sin(sec * .3 + i) * 40; y = 520 - ((r2 * 520 + sec * (10 + r4 * 16)) % 520); s = 5 + r3 * 7; a *= .5; }
      else if (ty === 'mist') { x = ((r1 * 1500 + sec * (8 + r3 * 8)) % 1500) - 110; y = 380 + r2 * 140; s = 30 + r3 * 40; a = .05 + r4 * .07; }
      else { x = r1 * 1340 - 30 + Math.sin(sec * .35 + i * 2) * 36; y = r2 * 520 + Math.cos(sec * .3 + i) * 26; a *= .55 + .45 * Math.sin(sec * 1.8 + i * 5); }
      ctx.globalAlpha = Math.max(0, a); ctx.drawImage(sp, x - s * 2, y - s * 2, s * 4, s * 4);
    }
    ctx.globalAlpha = 1;

    // Low atmospheric mist near floor
    const mc = glow(c.mist);
    for (let k = 0; k < 4; k++) {
      const mx = ((k * 410 + sec * (6 + k * 2)) % 1700) - 260; ctx.globalAlpha = .12;
      ctx.drawImage(mc, mx, GROUND - 74 + Math.sin(sec * .4 + k) * 6, 520, 120);
    }
    ctx.globalAlpha = 1;

    // Lightning flash wash
    const f = flashAmt(c, sec, id);
    if (f > 0) { ctx.globalAlpha = f * .30; ctx.fillStyle = 'rgb(' + c.lc + ')'; ctx.fillRect(-60, -60, 1400, 640); ctx.globalAlpha = 1; }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    S.perf = ((typeof performance !== 'undefined') ? performance.now() : 0) - p0;
    return true;
  }

  // Layer 5: Foreground parallax bokeh silhouettes + sweeping ground mist (in front of fighters)
  function drawFore(ctx, id, camX, camY, t) {
    const c = CFG[id]; if (!c || !ready(id)) return false;
    const sec = t / 60, dx = ((camX || 640) - 640) * .22;
    ctx.save();
    // Subtle organic edge framing (stays strictly below y=535 so fighters/feet stay clear)
    ctx.fillStyle = 'rgba(' + c.fgc + ',.58)';
    const n = 28, BY = 582;
    for (let i = 0; i < n; i++) {
      const x = -140 + (i / n) * 1560 + hash(i, 9) * 34 - dx;
      const h = 10 + hash(i, 5) * 24, w = 14 + hash(i, 6) * 26, sw = Math.sin(sec * 1.4 + i) * 2.5;
      ctx.beginPath();
      if (c.fg === 'grass') {
        ctx.moveTo(x - w * .35, BY);
        ctx.quadraticCurveTo(x + sw * .4, BY - h * .65, x + sw + (hash(i, 8) - .5) * 10, BY - h * 1.25);
        ctx.quadraticCurveTo(x + w * .2, BY - h * .55, x + w * .35, BY);
      } else if (c.fg === 'shards') {
        ctx.moveTo(x - w * .7, BY); ctx.lineTo(x - w * .15, BY - h * 1.15);
        ctx.lineTo(x + w * .3, BY - h * .6); ctx.lineTo(x + w * .7, BY);
      } else if (c.fg === 'rail') {
        if (i % 2) continue;
        ctx.rect(x - 2, BY - 14 - h * .25, 4, 34);
      } else {
        // Soft rounded rock mounds instead of spiky teeth
        ctx.ellipse(x, BY - 4, w * 1.1, h * .72, 0, Math.PI, Math.PI * 2);
      }
      ctx.closePath(); ctx.fill();
    }
    if (c.fg === 'rail') { ctx.fillRect(-200, BY - 10, 1700, 3); }
    // Soft cinematic corner vignette
    const vg = ctx.createRadialGradient(640, 300, 350, 640, 300, 780);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(' + c.fgc + ',.38)');
    ctx.fillStyle = vg; ctx.fillRect(-60, -60, 1400, 640);
    // Sweeping foreground ground mist
    ctx.globalCompositeOperation = 'lighter'; const mc = glow(c.mist);
    for (let k = 0; k < 3; k++) {
      const mx = ((k * 620 - sec * (14 + k * 5) - dx * 2) % 1900 + 1900) % 1900 - 400;
      ctx.globalAlpha = .08; ctx.drawImage(mc, mx, GROUND - 10, 640, 90);
    }
    ctx.restore();
    return true;
  }

  // Fast single-image thumbnail helper (used by preview grids without thrashing band cache)
  function drawThumb(ctx, id, w, h) {
    const im = getImage(id); if (!im) return false;
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, 0, 0, w, h);
    ctx.restore();
    return true;
  }

  const API = {
    ids: IDS, cfg: CFG, ready: ready, has: function (id) { return !!CFG[id]; },
    draw: draw, drawFore: drawFore, drawThumb: drawThumb,
    setBase: function (b, ext) { S.base = b; if (ext) S.ext = ext; },
    setSources: function (m, q) {
      for (const k in m) { S.src[k] = m[k]; if (S.img[k] && q === 'upgrade') { S.img[k] = null; delete S.bands[k]; } }
    },
    preload: function (ids) { (ids || IDS).forEach(getImage); },
    load: getImage, constants: { W: W, H: H, X0: X0, Y0: Y0, GROUND: GROUND },
    get perf() { return S.perf; }
  };
  root.STAGES_V12 = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
