// <<V12_MOVES_BEGIN>> (generated block — source: work/team6_audit/v12_engine.js + v12_data.js; spliced by splice_v12.py)
// ---------------------------------------------------------------------------
// V12 CANON MOVE ENGINE: every slot (U, W+U, S+U, I, W+I, S+I) of every form is a
// (kind, template, opts) triple looked up in V12_MOVES. Kinds not drawn elsewhere are
// drawn procedurally by drawV12Styled() from V12_KIND_STYLE (shape + palette) so
// @vfx-art can replace them with multi-frame animations by kind id.
// ---------------------------------------------------------------------------
const V12_PAL = {
  fire: ['#f97316', '#fde047'], water: ['#38bdf8', '#e0f2fe'], wind: ['#6ee7b7', '#ecfeff'],
  lightning: ['#60a5fa', '#fde047'], earth: ['#a16207', '#d6a85f'], wood: ['#22c55e', '#bbf7d0'],
  dark: ['#7c3aed', '#1e1b4b'], blood: ['#dc2626', '#450a0a'], ice: ['#7dd3fc', '#f0f9ff'],
  lava: ['#ea580c', '#7f1d1d'], sand: ['#d97706', '#fde68a'], light: ['#facc15', '#fff7ed'],
  ink: ['#1f2937', '#9ca3af'], chakra: ['#38bdf8', '#ffffff'], pink: ['#f472b6', '#fbcfe8'],
  poison: ['#84cc16', '#3f6212'], steel: ['#94a3b8', '#f1f5f9'], bone: ['#e2e8f0', '#94a3b8'],
  paper: ['#e0f2fe', '#ffffff'], purple: ['#a855f7', '#f5d0fe'], kurama: ['#f59e0b', '#dc2626'],
  mist: ['#cbd5e1', '#64748b'], green: ['#4ade80', '#14532d'], gold: ['#fbbf24', '#fffbeb'],
  steam: ['#bae6fd', '#ffffff'], slime: ['#a3e635', '#ecfccb'], boil: ['#f0abfc', '#be185d'],
  red: ['#ef4444', '#fecaca'], black: ['#0f172a', '#a855f7'], white: ['#ffffff', '#93c5fd']
};
// kind -> [shape, palette]; registered by the data table (V12_KIND_STYLE[kind] = ...)
const V12_KIND_STYLE = {};
const V12_MOVES = {};
const V12_SLOT_TIER = {
  U:  { dmg: 52,  kbX: 7,  kbY: -5,  hs: 24, life: 48 },
  WU: { dmg: 58,  kbX: 4,  kbY: -11, hs: 28, life: 44 },
  SU: { dmg: 56,  kbX: 9,  kbY: -6,  hs: 26, life: 48 },
  I:  { dmg: 168, kbX: 14, kbY: -9,  hs: 44, life: 54 },
  WI: { dmg: 150, kbX: 8,  kbY: -13, hs: 42, life: 52 },
  SI: { dmg: 250, kbX: 19, kbY: -11, hs: 50, life: 60 },
  AI: { dmg: 162, kbX: 12, kbY: 8,   hs: 42, life: 46 }
};
const V12_SLOT_OF_MODE = { U: { neutral: 'U', air: 'U', up: 'WU', down: 'SU' }, I: { neutral: 'I', air: 'AI', up: 'WI', down: 'SI' } };

function v12DefKey(f) {
  const id = f.def.id;
  if (f.awakened && V12_MOVES[id + '*']) return id + '*';
  return V12_MOVES[id] ? id : null;
}

function v12Spec(f, group, mode) {
  const key = v12DefKey(f);
  if (!key) return null;
  let slot = V12_SLOT_OF_MODE[group][mode] || V12_SLOT_OF_MODE[group].neutral;
  let row = V12_MOVES[key];
  let s = row[slot];
  if (!s && key.endsWith('*')) { row = V12_MOVES[f.def.id]; s = row && row[slot]; }
  if (!s && slot === 'AI') {
    slot = 'I';
    row = V12_MOVES[key];
    s = row[slot];
    if (!s && key.endsWith('*')) { row = V12_MOVES[f.def.id]; s = row && row[slot]; }
  }
  return s ? { slot, spec: s } : null;
}

// Returns true when handled. group: 'U' (special) | 'I' (super)
function v12Fire(f, opp, mode, group) {
  const hit = v12Spec(f, group, mode);
  if (!hit) return false;
  const { slot, spec } = hit;
  const kind = spec[0];
  const tmpl = spec[1];
  const o = spec[2] || {};
  const T = V12_SLOT_TIER[slot] || V12_SLOT_TIER.I;
  const awk = !!f.awakened;
  const col = (V12_KIND_STYLE[kind] && V12_PAL[V12_KIND_STYLE[kind][1]]) ? V12_PAL[V12_KIND_STYLE[kind][1]][0] : (awk ? f.def.awakenColor : f.def.themeColor);
  const dir = f.facing;
  const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
  const WW = typeof WORLD_W !== 'undefined' ? WORLD_W : 1280;
  const big = slot === 'SI', sup = group === 'I';
  const dm = (o.dm || 1) * (awk ? 1.16 : 1);
  const w = Math.round((o.w || (sup ? (big ? 200 : 150) : 96)) * (awk ? 1.08 : 1));
  const h = Math.round(o.h || (sup ? (big ? 170 : 125) : 80));
  const base = {
    owner: f.slot, kind, charId: f.def.id, color: o.col || col,
    w, h, dmg: Math.round(T.dmg * dm),
    kbX: o.kbX !== undefined ? o.kbX : T.kbX,
    kbY: o.kbY !== undefined ? o.kbY : T.kbY,
    hitstun: T.hs,
    life: o.life || T.life, heavy: sup || !!o.heavy, pierce: o.pierce !== undefined ? o.pierce : true
  };
  if (awk) base.awakened = true;
  if (o.col) base.awakenTint = true;
  if (sup) { base.isUlt = true; if (big) base.unblockable = true; }
  if (o.ex) base.explodeRadius = o.ex;
  if (o.md) base.multiHitCd = o.md;
  if (o.hom) base.homing = o.hom;
  if (o.fz) base.freeze = o.fz;
  if (o.dc) base.drainChakra = o.dc;
  if (o.gb) base.guardBreak = true;
  if (o.bounce) base.bounce = true;
  if (o.grav) base.grav = o.grav;
  if (o.unb) base.unblockable = true;
  if (o.tel) base.telegraph = o.tel;
  if (o.pull) {
    base.pull = o.pull;
    base.pullForce = (typeof o.pull === 'number' && o.pull > 1) ? o.pull : 10;
    base.pullOwner = f;
  }
  const push = (p) => { battle.projectiles.push(Object.assign({}, base, p)); };
  const air = mode === 'air' || slot === 'AI' || f.y < GY - 24;
  const sfxName = o.sfx || (V12_KIND_STYLE[kind] ? ({ water: 'water', fire: 'fire', lightning: 'chidori', wind: 'swing', blood: 'heavy', sand: 'sand_wave', steam: 'water', ice: 'water' }[V12_KIND_STYLE[kind][1]]) : null) || 'slash';
  try { sfx.play(sfxName); } catch (e) { /* ignore */ }
  spawnMangaSfx(f.x, f.y - 100, o.manga || (big ? MANGA_SFX.boom : (sup ? MANGA_SFX.slash : MANGA_SFX.smash)), base.color, big ? 30 : 22);
  // Gravitational pull impulse (e.g. Bansho Ten'in / Universal Pull)
  if (o.pull && opp) {
    const pullTargetX = Math.max(60, Math.min(WW - 60, f.x + dir * 74));
    const dxPull = pullTargetX - opp.x;
    if (Math.abs(opp.x - f.x) < 540 && (opp.invuln || 0) <= 0) {
      opp.x = Math.max(50, Math.min(WW - 50, opp.x + dxPull * 0.44));
      opp.vx = Math.sign(dxPull || -dir) * Math.min(15, Math.max(8, Math.abs(dxPull) * 0.08));
      opp.vy = Math.min(opp.vy || 0, -7.2);
      if (opp.state !== 'guard') opp.hitstun = Math.max(opp.hitstun || 0, 22);
      spawnParticles(opp.x, opp.y - 48, 18, base.color, 7, 4.5, -0.06, 22);
    }
    base.pullTargetX = pullTargetX;
  }
  const n = o.n || 1, sp = o.sp || 0;
  const spd = Math.max(12.5, o.spd || (sup ? 14.5 : 13));
  switch (tmpl) {
    case 'sh': {
      const shSpd = Math.max(12.5, o.spd || (sup ? 14.5 : 13));
      const shLife = Math.max(52, o.life || base.life || 54);
      let baseVx = dir * shSpd;
      let baseVy = 0;
      if (air) {
        if (opp) {
          const dx = Math.max(68, Math.abs(opp.x - f.x));
          const dy = (opp.y - 46) - (f.y - 56 + (o.oy || 0));
          const ang = Math.atan2(Math.max(-36, Math.min(340, dy)), dx);
          baseVx = dir * Math.max(shSpd * 0.72, Math.cos(ang) * shSpd);
          baseVy = Math.sin(ang) * shSpd;
          if (dy > 14 && baseVy < 2.8) baseVy = Math.min(shSpd * 0.55, Math.max(2.8, dy * 0.045));
        } else {
          baseVx = dir * (shSpd * 0.88);
          baseVy = shSpd * 0.42;
        }
      }
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        push({
          x: f.x + dir * (54 + (o.dx || 0)),
          y: f.y - 56 + (o.oy || 0) + k * (o.sy || 0),
          vx: baseVx,
          vy: baseVy + k * sp,
          dir, dirHint: dir,
          life: shLife
        });
      }
      break;
    }
    case 'bm': {
      const beamMaxW = o.w || (big ? 480 : (sup ? 420 : 320));
      const beamStartW = Math.min(beamMaxW, o.startW || 48);
      const growSpd = o.growSpd || Math.max(44, Math.ceil(beamMaxW / 6));
      const offX = o.dx !== undefined ? o.dx : 34;
      const offY = -(54 - (o.oy || 0));
      const origX = f.x + dir * offX;
      const origY = f.y + offY;
      if (air) f.vy = Math.min(f.vy || 0, 0.5);
      push({
        isBeam: true, beamGrow: true, dir, dirHint: dir,
        originX: origX, originY: origY,
        x: origX + dir * (beamStartW * 0.5), y: origY,
        vx: 0, vy: 0,
        w: beamStartW, h: o.h || (big ? 136 : (sup ? 96 : 62)),
        beamStartW, beamCurW: beamStartW, beamMaxW,
        beamGrowSpd: growSpd, beamGrowSpeed: growSpd,
        followOwner: o.follow !== false ? f : null,
        offsetX: offX, offsetY: offY,
        life: o.life || (big ? 30 : (sup ? 26 : 22)),
        md: o.md || 6, multiHitCd: o.md || 6, pierce: true
      });
      break;
    }
    case 'da': {
      const dashSpd = o.ds || (big ? 23 : (sup ? 20 : 17));
      const dashLife = o.life || (big ? 24 : 20);
      f.vx = dir * dashSpd;
      f.moveDrag = o.drag || 0.96;
      f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, dashLife);
      f.invuln = Math.max(f.invuln || 0, o.inv || 14);
      if (o.bounce) {
        if (f.y >= GY - 10) f.vy = -(o.bvy || 6.4);
        if (typeof battle !== 'undefined') battle.shake = Math.max(battle.shake || 0, 8);
        if (typeof spawnGroundCrack === 'function') spawnGroundCrack(f.x, GY, 110, base.color);
      } else if (air) {
        f.vy = o.vy !== undefined ? o.vy : Math.max(f.vy || 0, 2.5);
      }
      const offX = o.dx !== undefined ? o.dx : (o.bounce ? 12 : 48);
      const offY = -(o.oy || (o.bounce ? 48 : 54));
      push({
        followOwner: f, offsetX: offX, offsetY: offY,
        x: f.x + dir * offX, y: f.y + offY,
        vx: 0, vy: 0, dir, dirHint: dir,
        life: dashLife, multiHitCd: o.md || 8, pierce: true,
        bounce: !!o.bounce
      });
      break;
    }
    case 'ri': {
      const riseLife = o.life || 20;
      f.vy = -(o.rv || (o.pull ? 6.0 : 12.6));
      f.vx = dir * (o.ds || (o.pull ? 3.5 : 6.5));
      f.moveDrag = o.drag || 0.94;
      f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, Math.min(16, riseLife));
      f.invuln = Math.max(f.invuln || 0, 10);
      f.canJumpCancelOnHit = true;
      if (o.pull) {
        const pullX = opp ? Math.max(60, Math.min(WW - 60, f.x + dir * Math.min(200, Math.max(88, Math.abs(opp.x - f.x) * 0.55)))) : (f.x + dir * 110);
        push({
          followOwner: null,
          x: pullX, y: (opp ? opp.y : f.y) - 54,
          vx: -dir * 4.5, vy: 0, dir, dirHint: dir,
          w: Math.max(w, 175), h: Math.max(h, 130),
          kbX: 0, kbY: o.kbY !== undefined ? o.kbY : -9.5,
          life: riseLife, multiHitCd: o.md || 7,
          pull: o.pull, pullForce: base.pullForce || 10
        });
      } else {
        push({
          followOwner: f, offsetX: o.dx || 40, offsetY: -(o.oy || 70),
          x: f.x + dir * (o.dx || 40), y: f.y - (o.oy || 70),
          vx: 0, vy: 0, dir, dirHint: dir,
          kbX: o.kbX !== undefined ? o.kbX : 3.5,
          kbY: o.kbY !== undefined ? o.kbY : -13,
          life: riseLife, multiHitCd: o.md || 7
        });
      }
      break;
    }
    case 'dv': {
      const diveLife = o.life || (sup ? 24 : 20);
      if (air || f.y < GY - 6) {
        f.vy = o.rv || 14;
        f.vx = dir * (o.ds || 11);
        f.moveDrag = o.drag || 0.96;
        f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, Math.min(20, diveLife));
      } else {
        f.vy = -(o.hop || 6.0);
        f.vx = dir * (o.ds || 13);
        f.moveDrag = o.drag || 0.96;
        f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, 18);
      }
      f.invuln = Math.max(f.invuln || 0, o.inv || 10);
      const offX = o.dx !== undefined ? o.dx : 36;
      const offY = -(o.oy || 28);
      push({
        followOwner: f, offsetX: offX, offsetY: offY,
        x: f.x + dir * offX, y: f.y + offY,
        vx: 0, vy: 0, dir, dirHint: dir,
        h: Math.max(h, 112),
        kbX: o.kbX !== undefined ? o.kbX : (sup ? 11 : 8),
        kbY: o.kbY !== undefined ? o.kbY : (air ? 8 : -5),
        life: diveLife,
        multiHitCd: o.md || (o.ex ? 0 : 8),
        explodeRadius: o.ex || (!o.md && sup ? 140 : 0),
        diveSlam: true
      });
      break;
    }
    case 'tg': {
      const tx = Math.max(60, Math.min(WW - 60, opp ? opp.x : (f.x + dir * 180)));
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        push({ x: tx + k * (o.sx || 70), y: (opp ? opp.y : GY) - (o.oy || 60), vx: 0, vy: 0, dir, dirHint: dir, md: o.md || 10, multiHitCd: o.md || 10, telegraph: o.tel || (big ? 10 : 0) });
      }
      break;
    }
    case 'dr': {
      const tx = Math.max(60, Math.min(WW - 60, opp ? opp.x : (f.x + dir * 180)));
      const dropVy = Math.max(13, o.vy || 14.5);
      const dropLife = Math.max(68, o.life || 74);
      const startY = Math.min(60, air ? Math.max(16, f.y - 44) : 48);
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        push({
          x: tx + k * (o.sx || 80), y: startY - i * 28,
          vx: k * 1.2, vy: dropVy, dir, dirHint: dir,
          pierce: false, life: dropLife,
          ex: o.ex || 130, explodeRadius: o.ex || 130,
          telegraph: o.tel || (big ? 8 : 0)
        });
      }
      break;
    }
    case 'gr': {
      const grSpd = Math.max(12, o.spd || spd);
      push({ x: f.x + dir * 56, y: GY - h * 0.5, vx: dir * grSpd, vy: 0, dir, dirHint: dir, life: Math.max(52, o.life || base.life) });
      break;
    }
    case 'bu': {
      f.invuln = Math.max(f.invuln || 0, o.inv || 16);
      push({ followOwner: f, offsetX: 0, offsetY: -(o.oy || 50), x: f.x, y: f.y - (o.oy || 50), vx: 0, vy: 0, dir, dirHint: dir, w: o.w || 176, h: o.h || 140, kbX: o.kbX || 13, kbY: o.kbY || -7, life: o.life || 20, multiHitCd: o.md || 8 });
      break;
    }
    case 'wa': {
      if (opp) {
        f.x = Math.max(60, Math.min(WW - 60, opp.x - dir * (o.back || 84))); f.y = Math.min(f.y, opp.y);
        f.facing = opp.x >= f.x ? 1 : -1;
      }
      f.invuln = Math.max(f.invuln || 0, 12);
      f.moveDrag = 0.92; f.dashMomentumTimer = Math.max(f.dashMomentumTimer || 0, 10);
      spawnParticles(f.x, f.y - 50, 14, base.color, 5, 4, 0, 18);
      push({ followOwner: f, offsetX: 50 * f.facing, offsetY: -56, x: f.x + f.facing * 50, y: f.y - 56, vx: 0, vy: 0, dir: f.facing, dirHint: f.facing, life: o.life || 20, multiHitCd: o.md || 6 });
      break;
    }
    case 'su': {
      push({ x: f.x + dir * (o.dx || 20), y: GY - h * 0.5 - (o.oy || 0), vx: dir * Math.max(8, o.spd || 9.5), vy: 0, dir, dirHint: dir, md: o.md || 10, multiHitCd: o.md || 10, life: Math.max(56, o.life || (big ? 66 : 56)) });
      break;
    }
    case 'tr': {
      const dist = o.dist || 190;
      const tx = Math.max(60, Math.min(WW - 60, f.x + dir * dist));
      push({ x: tx, y: GY - h * 0.5, vx: 0, vy: 0, dir, dirHint: dir, life: o.life || 64, multiHitCd: o.md || 12 });
      break;
    }
    case 'he': {
      const heal = Math.round((f.maxHp || f.def.maxHp || 1000) * (o.heal || 0.12));
      f.hp = Math.min(f.maxHp || f.def.maxHp || 1000, f.hp + heal);
      spawnParticles(f.x, f.y - 48, 20, '#4ade80', 6, 4.5, -0.08, 26);
      f.invuln = Math.max(f.invuln || 0, 12);
      push({ followOwner: f, offsetX: 0, offsetY: -50, x: f.x, y: f.y - 50, vx: 0, vy: 0, dir, dirHint: dir, w: o.w || 160, h: o.h || 130, life: o.life || 22, multiHitCd: 9 });
      break;
    }
    case 'rn': {
      const tx = Math.max(60, Math.min(WW - 60, opp ? opp.x : (f.x + dir * 160)));
      const rainVy = Math.max(13, o.vy || 13.8);
      const rainLife = Math.max(68, o.life || 72);
      const startY = air ? Math.max(18, Math.min(72, f.y - 68)) : 28;
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        push({
          x: tx + k * (o.sx || 56) - dir * 32, y: startY - (i % 3) * 24,
          vx: dir * (o.vx !== undefined ? o.vx : 1.6), vy: rainVy, dir, dirHint: dir,
          w: o.w || 56, h: o.h || 76,
          pierce: false, explodeRadius: o.ex || (sup ? 75 : 0), life: rainLife
        });
      }
      break;
    }
    default:
      push({ x: f.x + dir * 54, y: f.y - 56, vx: dir * spd, vy: 0, dir, dirHint: dir, life: Math.max(52, base.life) });
  }
  return true;
}

// ---------------------------------------------------------------------------
// Procedural styled-projectile renderer (shape families x palettes)
// ---------------------------------------------------------------------------
function drawV12Styled(c, p, tk) {
  const st = V12_KIND_STYLE[p.kind];
  if (!st) return false;
  const shape = st[0];
  const pal = V12_PAL[st[1]] || V12_PAL.chakra;
  const c1 = p.color && p.awakenTint ? p.color : pal[0], c2 = pal[1];
  const dir = p.dir || (p.vx < 0 ? -1 : (p.vx > 0 ? 1 : (p.followOwner ? p.followOwner.facing : (p.dirHint || 1))));
  const w = p.w || 90, h = p.h || 80;
  const t = tk * 0.25;
  const GY = typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472;
  c.save();
  c.translate(Math.round(p.x), Math.round(p.y));
  c.scale(dir, 1);
  const glow = (r, a) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, c2); g.addColorStop(0.45, c1); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
  };
  c.globalCompositeOperation = 'lighter';
  switch (shape) {
    case 'orb': {
      glow(Math.max(w, h) * 0.62, 0.9);
      c.fillStyle = c2; c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.22, 0, 6.3); c.fill();
      c.strokeStyle = c1; c.lineWidth = 3;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, Math.min(w, h) * (0.3 + i * 0.1), t * (i + 1), t * (i + 1) + 2.2); c.stroke(); }
      break;
    }
    case 'beam': {
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.32, c1); g.addColorStop(0.5, c2); g.addColorStop(0.68, c1); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
      // Muzzle charge ring at beam origin (-w / 2) and leading tip (+w / 2)
      c.fillStyle = c2; c.globalAlpha = 0.85;
      c.beginPath(); c.ellipse(-w / 2, 0, Math.min(26, h * 0.34), h * 0.56, 0, 0, 6.3); c.fill();
      c.beginPath(); c.ellipse(w / 2, 0, Math.min(22, h * 0.28), h * 0.42, 0, 0, 6.3); c.fill();
      c.globalAlpha = 0.72;
      for (let i = 0; i < 6; i++) { const xx = -w / 2 + ((i * 61 + tk * 18) % Math.max(24, w)); c.fillRect(xx, -3 + Math.sin(i + t) * h * 0.18, Math.min(30, w * 0.22), 5); }
      break;
    }
    case 'crescent': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 12;
      c.beginPath(); c.moveTo(-w * 0.12, -h / 2); c.quadraticCurveTo(w * 0.62, -h * 0.25, w * 0.34, h / 2); c.quadraticCurveTo(w * 0.1, 0, -w * 0.12, -h / 2); c.fill();
      c.fillStyle = c2; c.beginPath(); c.moveTo(0, -h * 0.4); c.quadraticCurveTo(w * 0.45, -h * 0.18, w * 0.28, h * 0.38); c.quadraticCurveTo(w * 0.12, 0, 0, -h * 0.4); c.fill();
      break;
    }
    case 'gwave': {
      c.fillStyle = c1;
      c.beginPath(); c.moveTo(-w / 2, h / 2);
      for (let i = 0; i <= 8; i++) { const xx = -w / 2 + (w * i) / 8; c.lineTo(xx, h / 2 - h * (0.35 + 0.65 * Math.sin((i / 8) * Math.PI)) * (0.8 + 0.2 * Math.sin(t * 2 + i))); }
      c.lineTo(w / 2, h / 2); c.closePath(); c.fill();
      c.fillStyle = c2; c.globalAlpha = 0.6; c.beginPath(); c.moveTo(w * 0.1, h / 2); c.lineTo(w * 0.32, -h * 0.35); c.lineTo(w * 0.42, h / 2); c.fill();
      break;
    }
    case 'burst': {
      glow(Math.max(w, h) * 0.6, 0.55);
      c.fillStyle = c1;
      const sp = 12;
      c.beginPath();
      for (let i = 0; i < sp * 2; i++) { const a = (i / (sp * 2)) * 6.283 + t * 0.4; const r = (i % 2 ? 0.34 : 0.62) * Math.max(w, h) * 0.5 * (0.9 + 0.1 * Math.sin(t * 3 + i)); c.lineTo(Math.cos(a) * r * (w / Math.max(w, h)), Math.sin(a) * r * (h / Math.max(w, h))); }
      c.closePath(); c.fill();
      c.fillStyle = c2; c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.18, 0, 6.3); c.fill();
      break;
    }
    case 'column': {
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.3, c2); g.addColorStop(0.7, c1); g.addColorStop(1, 'rgba(0,0,0,0.2)');
      c.fillStyle = g; c.beginPath(); c.moveTo(-w * 0.22, -h / 2); c.lineTo(w * 0.22, -h / 2); c.lineTo(w * 0.5, h / 2); c.lineTo(-w * 0.5, h / 2); c.closePath(); c.fill();
      c.strokeStyle = c2; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-w * 0.3 + i * w * 0.2, h / 2); c.lineTo(-w * 0.1 + i * w * 0.07 - 6, -h / 2 + 8 * Math.sin(t + i)); c.stroke(); }
      break;
    }
    case 'rain': {
      c.strokeStyle = c1; c.lineWidth = 5; c.lineCap = 'round';
      for (let i = 0; i < 5; i++) { const xx = (i - 2) * w * 0.2; c.beginPath(); c.moveTo(xx - 6, -h * 0.5 + (i % 2) * 8); c.lineTo(xx + 4, h * 0.45); c.stroke(); }
      c.strokeStyle = c2; c.lineWidth = 2; for (let i = 0; i < 5; i++) { const xx = (i - 2) * w * 0.2; c.beginPath(); c.moveTo(xx - 6, -h * 0.5 + (i % 2) * 8); c.lineTo(xx + 4, h * 0.45); c.stroke(); }
      break;
    }
    case 'serpent': {
      c.strokeStyle = c1; c.lineWidth = Math.max(10, h * 0.3); c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i <= 14; i++) { const xx = -w / 2 + (w * i) / 14; const yy = Math.sin(i * 0.9 - t * 2.2) * h * 0.3; if (i) c.lineTo(xx, yy); else c.moveTo(xx, yy); }
      c.stroke();
      c.strokeStyle = c2; c.lineWidth = Math.max(4, h * 0.1); c.stroke();
      c.fillStyle = c2; c.beginPath(); c.arc(w / 2, Math.sin(14 * 0.9 - t * 2.2) * h * 0.3, h * 0.2, 0, 6.3); c.fill();
      break;
    }
    case 'swarm': {
      c.fillStyle = c1;
      for (let i = 0; i < 26; i++) { const a = i * 2.4 + t * (1 + (i % 3) * 0.3); const r = (0.2 + ((i * 37) % 80) / 100) * Math.max(w, h) * 0.5; c.globalAlpha = 0.85; c.beginPath(); c.arc(Math.cos(a) * r * (w / h > 1 ? 1 : 0.8), Math.sin(a * 1.3) * r * 0.7, 2 + (i % 3), 0, 6.3); c.fill(); }
      c.globalAlpha = 0.35; glow(Math.max(w, h) * 0.5, 0.35);
      break;
    }
    case 'ring': {
      c.strokeStyle = c1; c.lineWidth = 7; c.beginPath(); c.ellipse(0, 0, w * 0.5, h * 0.5, 0, 0, 6.3); c.stroke();
      c.strokeStyle = c2; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, w * 0.4, h * 0.4, 0, t, t + 4.4); c.stroke();
      c.beginPath(); c.ellipse(0, 0, w * 0.3, h * 0.3, 0, -t, -t + 3); c.stroke();
      glow(Math.min(w, h) * 0.35, 0.4);
      break;
    }
    case 'fist': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 14;
      c.beginPath(); c.roundRect ? c.roundRect(-w * 0.36, -h * 0.34, w * 0.62, h * 0.68, 14) : c.rect(-w * 0.36, -h * 0.34, w * 0.62, h * 0.68); c.fill();
      c.fillStyle = c2; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(w * 0.14, -h * 0.22 + i * h * 0.15, h * 0.075, 0, 6.3); c.fill(); }
      c.strokeStyle = c2; c.lineWidth = 3; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(-w * 0.5 - i * 10, -h * 0.2 + i * 9); c.lineTo(-w * 0.2, -h * 0.2 + i * 9); c.stroke(); }
      break;
    }
    case 'hand': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 16;
      c.beginPath(); c.ellipse(0, h * 0.12, w * 0.3, h * 0.28, 0, 0, 6.3); c.fill();
      for (let i = 0; i < 5; i++) { const a = -1.15 + i * 0.5; c.save(); c.translate(Math.cos(a - 1.57) * -w * 0.1, -h * 0.05); c.rotate(a * 0.55); c.beginPath(); c.ellipse(0, -h * 0.3, w * 0.065, h * 0.26, 0, 0, 6.3); c.fill(); c.restore(); }
      c.strokeStyle = c2; c.lineWidth = 2; c.beginPath(); c.ellipse(0, h * 0.12, w * 0.3, h * 0.28, 0, 0, 6.3); c.stroke();
      break;
    }
    case 'sword': {
      c.fillStyle = c1; c.shadowColor = c2; c.shadowBlur = 12;
      c.beginPath(); c.moveTo(-w * 0.5, -h * 0.08); c.lineTo(w * 0.42, -h * 0.14); c.lineTo(w * 0.55, 0); c.lineTo(w * 0.42, h * 0.14); c.lineTo(-w * 0.5, h * 0.08); c.closePath(); c.fill();
      c.fillStyle = c2; c.fillRect(-w * 0.45, -h * 0.025, w * 0.9, h * 0.05);
      c.fillStyle = '#111827'; c.fillRect(-w * 0.58, -h * 0.2, w * 0.08, h * 0.4);
      break;
    }
    case 'vortex': {
      c.strokeStyle = c1; c.lineWidth = 5;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(0, 0, w * (0.18 + i * 0.1), h * (0.14 + i * 0.1), t * (i % 2 ? -1 : 1), 0, 4.4); c.stroke(); }
      glow(Math.min(w, h) * 0.3, 0.7);
      break;
    }
    case 'beast': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 14;
      c.beginPath(); c.ellipse(-w * 0.08, h * 0.08, w * 0.34, h * 0.26, 0, 0, 6.3); c.fill();
      c.beginPath(); c.ellipse(w * 0.3, -h * 0.1, w * 0.17, h * 0.2, 0, 0, 6.3); c.fill();
      c.beginPath(); c.moveTo(w * 0.26, -h * 0.28); c.lineTo(w * 0.31, -h * 0.5); c.lineTo(w * 0.38, -h * 0.26); c.fill();
      c.beginPath(); c.moveTo(-w * 0.4, 0); c.quadraticCurveTo(-w * 0.62, -h * 0.3 + Math.sin(t * 3) * 10, -w * 0.55, h * 0.2); c.lineTo(-w * 0.38, h * 0.1); c.fill();
      c.fillStyle = c2; c.beginPath(); c.arc(w * 0.36, -h * 0.14, h * 0.04, 0, 6.3); c.fill();
      c.beginPath(); c.moveTo(w * 0.42, -h * 0.02); c.lineTo(w * 0.5, 0); c.lineTo(w * 0.42, h * 0.03); c.fill();
      break;
    }
    case 'tag': {
      c.fillStyle = c2; c.strokeStyle = c1; c.lineWidth = 2;
      for (let i = 0; i < 5; i++) { c.save(); c.translate((i - 2) * w * 0.2, Math.sin(t + i) * h * 0.2); c.rotate(Math.sin(t * 1.4 + i) * 0.5); c.fillRect(-7, -16, 14, 32); c.strokeRect(-7, -16, 14, 32); c.fillStyle = c1; c.fillRect(-2, -12, 4, 24); c.fillStyle = c2; c.restore(); }
      break;
    }
    case 'bolt': {
      c.strokeStyle = c2; c.lineWidth = 4; c.shadowColor = c1; c.shadowBlur = 14;
      for (let k = 0; k < 3; k++) {
        c.beginPath(); let yy = (k - 1) * h * 0.16; c.moveTo(-w / 2, yy);
        for (let i = 1; i <= 9; i++) { yy += ((Math.sin(i * 12.9 + k * 7 + Math.floor(tk / 2)) * 43758) % 1) * h * 0.3 - h * 0.15; c.lineTo(-w / 2 + (w * i) / 9, Math.max(-h / 2, Math.min(h / 2, yy))); }
        c.stroke();
      }
      c.strokeStyle = c1; c.lineWidth = 9; c.globalAlpha = 0.28; c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(w / 2, 0); c.stroke();
      break;
    }
    case 'flame': {
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? c2 : c1; c.globalAlpha = 0.8;
        c.beginPath(); c.moveTo(-w * 0.45 + i * 6, h * 0.35);
        c.quadraticCurveTo(-w * 0.1, -h * (0.5 - i * 0.07) + Math.sin(t * 3 + i) * 8, w * 0.5 - i * 12, h * 0.05 * Math.sin(t + i));
        c.quadraticCurveTo(-w * 0.05, h * 0.5 - i * 6, -w * 0.45 + i * 6, h * 0.35); c.fill();
      }
      break;
    }
    case 'shard': {
      c.fillStyle = c1; c.strokeStyle = c2; c.lineWidth = 2;
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; c.save(); c.rotate(a); c.beginPath(); c.moveTo(-w * 0.1, 0); c.lineTo(w * 0.5, -6 - (i % 3) * 3); c.lineTo(w * 0.5 + 12, 0); c.lineTo(w * 0.5, 6 + (i % 3) * 3); c.closePath(); c.fill(); c.stroke(); c.restore(); }
      break;
    }
    case 'leaves': {
      c.fillStyle = c1;
      for (let i = 0; i < 18; i++) { const a = i * 0.9 + t * 1.5; const r = (0.25 + (i % 6) * 0.1) * Math.max(w, h); c.save(); c.translate(Math.cos(a) * r * 0.5, Math.sin(a * 1.2) * r * 0.35); c.rotate(a); c.fillStyle = i % 2 ? c1 : c2; c.beginPath(); c.ellipse(0, 0, 10, 4, 0, 0, 6.3); c.fill(); c.restore(); }
      break;
    }
    case 'wall': {
      c.fillStyle = c1; c.strokeStyle = c2; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-w * 0.5, h / 2); c.lineTo(-w * 0.42, -h * 0.35); c.lineTo(-w * 0.1, -h * 0.5); c.lineTo(w * 0.2, -h * 0.4); c.lineTo(w * 0.5, -h * 0.1); c.lineTo(w * 0.5, h / 2); c.closePath(); c.fill(); c.stroke();
      c.globalAlpha = 0.5; c.fillStyle = c2; for (let i = 0; i < 5; i++) c.fillRect(-w * 0.4 + i * w * 0.18, -h * 0.3 + (i % 2) * 20, 6, h * 0.5);
      break;
    }
    case 'skull': {
      c.fillStyle = c2; c.shadowColor = c1; c.shadowBlur = 12;
      c.beginPath(); c.ellipse(0, -h * 0.05, w * 0.3, h * 0.34, 0, 0, 6.3); c.fill(); c.fillRect(-w * 0.16, h * 0.18, w * 0.32, h * 0.2);
      c.fillStyle = '#0f172a'; c.beginPath(); c.ellipse(-w * 0.12, -h * 0.05, w * 0.08, h * 0.1, 0, 0, 6.3); c.ellipse(w * 0.12, -h * 0.05, w * 0.08, h * 0.1, 0, 0, 6.3); c.fill();
      break;
    }
    case 'bird': {
      c.fillStyle = c1; c.shadowColor = c1; c.shadowBlur = 10;
      const fl = Math.sin(t * 4) * h * 0.25;
      c.beginPath(); c.moveTo(w * 0.45, 0); c.lineTo(w * 0.1, -h * 0.1); c.lineTo(-w * 0.1, -h * 0.5 + fl); c.lineTo(-w * 0.18, -h * 0.05); c.lineTo(-w * 0.1, h * 0.4 - fl); c.lineTo(w * 0.1, h * 0.1); c.closePath(); c.fill();
      c.fillStyle = c2; c.beginPath(); c.arc(w * 0.32, -h * 0.02, h * 0.05, 0, 6.3); c.fill();
      break;
    }
    case 'bubble': {
      c.strokeStyle = c2; c.lineWidth = 2; c.fillStyle = c1; c.globalAlpha = 0.5;
      for (let i = 0; i < 7; i++) { const a = i * 2.1 + t; const r = h * (0.1 + (i % 3) * 0.08); c.beginPath(); c.arc(Math.cos(a) * w * 0.3, Math.sin(a * 1.1) * h * 0.3, r, 0, 6.3); c.fill(); c.stroke(); }
      glow(Math.max(w, h) * 0.45, 0.35);
      break;
    }
    case 'star': {
      c.rotate(t * 2); c.fillStyle = c1; c.strokeStyle = c2; c.lineWidth = 2;
      c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; const r = i % 2 ? 0.14 : 0.5; c.lineTo(Math.cos(a) * r * Math.min(w, h), Math.sin(a) * r * Math.min(w, h)); } c.closePath(); c.fill(); c.stroke();
      break;
    }
    case 'disc': {
      c.rotate(t * 2.5); c.fillStyle = c1; c.beginPath(); c.arc(0, 0, Math.min(w, h) * 0.5, 0, 6.3); c.fill();
      c.strokeStyle = c2; c.lineWidth = 3; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(i * 1.05) * Math.min(w, h) * 0.5, Math.sin(i * 1.05) * Math.min(w, h) * 0.5); c.stroke(); }
      break;
    }
    default:
      glow(Math.max(w, h) * 0.5, 0.8);
  }
  c.restore();
  return true;
}
// <<V12_MOVES_END>>
