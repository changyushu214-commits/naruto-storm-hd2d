/* ============================================================================
 * NARUTO STORM HD-2D — Core Combat Upgrades (#15)
 *   - Projectile Clash & Melee Blade Clash
 *   - Storm 3 Rhythm: Chakra Chase Dash, Just Guard (Perfect Parry), Sub Window
 *   - Anime B&W Impact Frames (2-3f ultra-lightweight, 60fps safe)
 *   - 5 Classic Rival Matchup Presets (⚡宿命對決)
 *   - Enhanced Smart AI (branch combos, <40% HP comeback awakening, telegraph dodge)
 * Strict Rule: ZERO Chinese text on combat Canvas!
 * ============================================================================ */

const RIVAL_MATCHUPS = [
  { id: 'pain_assault',  label: '培因襲擊', p1: 'sage_naruto', p2: 'pain',       stage: 'konoha' },
  { id: 'final_valley',  label: '終結之谷', p1: 'naruto_kid',  p2: 'sasuke_kid', stage: 'valley' },
  { id: 'chunin_exam',   label: '中忍考試', p1: 'rocklee_kid', p2: 'gaara_kid',  stage: 'chunin' },
  { id: 'shinobi_war',   label: '忍界大戰', p1: 'guy',         p2: 'madara',     stage: 'war' },
  { id: 'kannabi',       label: '神無毘橋', p1: 'kakashi_kid', p2: 'obito_kid',  stage: 'forest_death' },
];

/**
 * Check opposing projectile clashes (beam / rasengan / chidori / fireball / ult clashes).
 * Called once per frame inside updateProjectiles() after positions update.
 */
function resolveProjectileClashes(battle, helpers) {
  const projs = battle.projectiles;
  if (projs.length < 2) return;
  for (let i = 0; i < projs.length; i++) {
    const a = projs[i];
    if (!a || a.life <= 0 || a.telegraph > 0) continue;
    for (let j = i + 1; j < projs.length; j++) {
      const b = projs[j];
      if (!b || b.life <= 0 || b.telegraph > 0 || a.owner === b.owner) continue;
      // Ignore tiny non-clashing ground traps or already clashed pair this tick
      const hitW = (a.w + b.w) * 0.42;
      const hitH = (a.h + b.h) * 0.42;
      if (Math.abs(a.x - b.x) <= hitW && Math.abs(a.y - b.y) <= hitH) {
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const powA = (a.dmg || 40) * (a.isUlt ? 1.6 : 1.0);
        const powB = (b.dmg || 40) * (b.isUlt ? 1.6 : 1.0);
        const ratio = Math.max(powA, powB) / Math.max(1, Math.min(powA, powB));

        battle.hitstop = Math.max(battle.hitstop, 6);
        battle.shake = Math.max(battle.shake, (a.isUlt || b.isUlt) ? 20 : 12);
        battle.flashAlpha = Math.max(battle.flashAlpha, 0.42);
        battle.flashColor = '#ffffff';
        battle.camPunch = Math.max(battle.camPunch, 0.10);
        if (a.isUlt || b.isUlt) battle.impactFrame = Math.max(battle.impactFrame || 0, 2);

        helpers.sfx.play((a.isUlt || b.isUlt) ? 'shinra' : 'explode');
        helpers.spawnVfxBurst('impact_storm', 0, mx, my, (a.isUlt || b.isUlt) ? 210 : 140, 14);
        helpers.spawnVfxBurst('fire', 7, mx, my, (a.isUlt || b.isUlt) ? 240 : 155, 14);
        helpers.spawnParticles(mx, my, 24, '#fef08a', 9.5, 5, 0.04, 24);
        helpers.spawnMangaSfx(mx, my - 34, 'ドォォン!!', '#fef08a', (a.isUlt || b.isUlt) ? 34 : 26);

        if (ratio >= 1.38) {
          // Stronger jutsu breaks through with reduced damage
          if (powA > powB) {
            b.life = 0;
            a.dmg = Math.max(20, Math.round(a.dmg * 0.72));
          } else {
            a.life = 0;
            b.dmg = Math.max(20, Math.round(b.dmg * 0.72));
          }
        } else {
          // Equal power: mutual explosion!
          a.life = 0;
          b.life = 0;
        }
        break;
      }
    }
  }
}

/**
 * Melee Blade / Dash Clash: when both fighters swing simultaneously in close range.
 */
function resolveMeleeClash(battle, helpers) {
  const p1 = battle.p1, p2 = battle.p2;
  if (!p1 || !p2 || battle.phase !== 'fight') return false;
  if (battle.clashCooldown > 0) { battle.clashCooldown--; return false; }
  const clashStates = new Set([
    'atk1','atk2','atk3','atk4','fwdAtk','upAtk','upAtk2','upAtk3',
    'downAtk','downAtk2','downAtk3','airAtk','airAtk2','airAtk3','airDownAtk'
  ]);
  if (!clashStates.has(p1.state) || !clashStates.has(p2.state)) return false;
  if (p1.hitChecked || p2.hitChecked) return false;
  const distX = Math.abs(p1.x - p2.x);
  const distY = Math.abs(p1.y - p2.y);
  if (distX > 118 || distY > 68) return false;
  // Require both near their active frames
  if (p1.stateTimer > p1.stateDur - 2 || p2.stateTimer > p2.stateDur - 2) return false;

  battle.clashCooldown = 28;
  p1.hitChecked = true; p2.hitChecked = true;
  const dir = p2.x >= p1.x ? 1 : -1;
  p1.vx = -dir * 11.5; p2.vx = dir * 11.5;
  p1.vy = Math.min(p1.vy, -3.5); p2.vy = Math.min(p2.vy, -3.5);
  p1.visSx = 0.82; p1.visSy = 1.22; p2.visSx = 0.82; p2.visSy = 1.22;
  const mx = (p1.x + p2.x) * 0.5, my = (p1.y + p2.y) * 0.5 - 48;

  battle.hitstop = Math.max(battle.hitstop, 6);
  battle.shake = Math.max(battle.shake, 11);
  battle.flashAlpha = Math.max(battle.flashAlpha, 0.28);
  battle.flashColor = '#fef08a';
  battle.camPunch = Math.max(battle.camPunch, 0.08);
  helpers.sfx.play('kunai_ring');
  helpers.spawnVfxBurst('impact_storm', 1, mx, my, 150, 12);
  helpers.spawnParticles(mx, my, 20, '#fef08a', 9, 4.5, 0.08, 20);
  helpers.spawnMangaSfx(mx, my - 36, 'ガキィン!!', '#fde047', 28);
  return true;
}

/**
 * Storm 3 Chakra Chase Dash:
 * When opponent is in hurt/knockdown (especially airborne or knocked back),
 * pressing dash (L) with >= 18 energy launches a homing high-speed chase arc!
 */
function tryChakraChaseDash(f, opp, battle, helpers) {
  if (!opp || opp.hp <= 0) return false;
  const oppLaunch = (opp.state === 'hurt' || opp.state === 'knockdown');
  const dist = Math.hypot(opp.x - f.x, opp.y - f.y);
  if (!oppLaunch || dist < 95 || dist > 620 || f.energy < 18) return false;

  f.energy = Math.max(0, f.energy - 18);
  f.facing = opp.x >= f.x ? 1 : -1;
  f.state = 'chaseDash';
  f.stateTimer = 16;
  f.stateDur = 16;
  f.invuln = 10;
  f.chaseTarget = opp;
  const dx = opp.x - f.x;
  const dy = (opp.y - 12) - f.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const spd = f.awakened ? 24 : 21;
  f.vx = (dx / len) * spd;
  f.vy = (dy / len) * spd;
  f.onPlatform = false;
  f.jumpsLeft = Math.max(1, f.jumpsLeft);
  f.visSx = 1.3; f.visSy = 0.76; f.visRot = f.facing * 0.2;

  helpers.sfx.play('dash');
  helpers.spawnVfxBurst('impact_storm', 2, f.x, f.y - 44, 118, 12, { flipX: f.facing < 0 });
  helpers.spawnParticles(f.x, f.y - 40, 14, '#38bdf8', 7, 4.5, 0, 18);
  helpers.spawnMangaSfx(f.x, f.y - 84, 'シュン!!', '#7dd3fc', 22);
  return true;
}

/**
 * Just Guard (Perfect Parry) handler when defender blocks within first 7 frames.
 */
function handleJustGuard(attacker, defender, battle, helpers) {
  defender.energy = Math.min(300, defender.energy + 35);
  if (!defender.awakened) defender.awakenGauge = Math.min(100, defender.awakenGauge + 10);
  defender.invuln = Math.max(defender.invuln, 12);
  defender.visSx = 1.18; defender.visSy = 0.88;

  // Stun & push back attacker if nearby (melee/close parry)
  if (attacker && Math.abs(attacker.x - defender.x) < 220) {
    const pushDir = attacker.x >= defender.x ? 1 : -1;
    attacker.vx = pushDir * 10.5;
    attacker.vy = -4.0;
    attacker.state = 'hurt';
    attacker.stateTimer = 18;
    attacker.hitstun = 18;
    attacker.comboStep = 0;
  }

  battle.hitstop = Math.max(battle.hitstop, 6);
  battle.shake = Math.max(battle.shake, 10);
  battle.flashAlpha = Math.max(battle.flashAlpha, 0.25);
  battle.flashColor = '#fef08a';
  battle.camPunch = Math.max(battle.camPunch, 0.075);

  helpers.sfx.play('kunai_ring');
  helpers.sfx.play('guard_break');
  helpers.spawnVfxBurst('impact_storm', 1, defender.x + defender.facing * 20, defender.y - 46, 155, 13);
  helpers.spawnParticles(defender.x + defender.facing * 20, defender.y - 46, 18, '#facc15', 8.5, 4.5, 0.04, 20);
  helpers.spawnMangaSfx(defender.x, defender.y - 98, 'ガキィン!!', '#fde047', 28);
}

/**
 * Lightweight 2-3 frame Anime B&W Impact Frame overlay (rendered in renderBattle, 60fps safe).
 */
function renderImpactFrameOverlay(c, battle, canvasW, canvasH) {
  if (!battle || !battle.impactFrame || battle.impactFrame <= 0) return;
  const f = battle.impactFrame;
  c.save();
  // Frame 3 or 1: stark white flash with black speed streaks; Frame 2: deep ink contrast inversion
  if (f % 2 === 1) {
    c.globalCompositeOperation = 'difference';
    c.fillStyle = 'rgba(255,255,255,0.86)';
    c.fillRect(0, 0, canvasW, canvasH);
  } else {
    c.fillStyle = 'rgba(255,255,255,0.72)';
    c.fillRect(0, 0, canvasW, canvasH);
    c.strokeStyle = '#050508';
    c.lineWidth = 4;
    c.translate(canvasW * 0.5, canvasH * 0.5);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + f * 0.2;
      c.beginPath();
      c.moveTo(Math.cos(a) * 160, Math.sin(a) * 160);
      c.lineTo(Math.cos(a) * 620, Math.sin(a) * 620);
      c.stroke();
    }
  }
  c.restore();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    RIVAL_MATCHUPS,
    resolveProjectileClashes,
    resolveMeleeClash,
    tryChakraChaseDash,
    handleJustGuard,
    renderImpactFrameOverlay,
  };
}
