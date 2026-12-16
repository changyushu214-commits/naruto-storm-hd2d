/* ============================================================================
 * NARUTO STORM HD-2D — 3v3 Leader Switch & Classic Team Bond Synergy (#18)
 * Features:
 *   - Instant Leader Switch in 3v3 mode (1P: Q/E, 2P: 7/9 or [/], Gamepad RS L/R)
 *   - Independent per-teammate HP / maxHp / redHp + slow background red-HP regen
 *   - Mid-combo Tag-In Strike (keeps combo count alive!)
 *   - 3v3 Assist summons next alive benched teammate
 *   - 13 Classic Team Bond Synergies (-25% switch/assist CD + S+I Team Bond Ultimate!)
 *   - Online 3v3 state serialization (activeIdx, teamHp, switchCd)
 * Strict Rule: ZERO Chinese text on combat Canvas!
 * ============================================================================ */

const TEAM_BOND_DEFS = [
  { id: 'team7_kid',    label: '⚡ 少年第七班羈絆', check: (ids) => hasAll(ids, ['naruto_kid', 'sasuke_kid', 'sakura_kid']) },
  { id: 'team7',        label: '⚡ 第七班羈絆',     check: (ids) => hasGroupAny(ids, [['naruto','sage_naruto','sixpaths_naruto','hokage_naruto','naruto_kid'], ['sasuke','rinne_sasuke','adult_sasuke','sasuke_kid'], ['sakura','sakura_kid']]) },
  { id: 'team8',        label: '⚡ 第八班羈絆',     check: (ids) => hasGroupAny(ids, [['hinata','hinata_kid'], ['kiba','kiba_kid'], ['shino','shino_kid']]) },
  { id: 'inoshikacho',  label: '⚡ 豬鹿蝶羈絆',     check: (ids) => hasGroupAny(ids, [['shikamaru','shikamaru_kid'], ['choji','choji_kid'], ['ino','ino_kid']]) },
  { id: 'team_guy',     label: '⚡ 凱班青春羈絆',   check: (ids) => countIn(ids, ['rocklee','rocklee_kid','neji','neji_kid','tenten','tenten_kid','guy']) >= 3 && hasDistinctFamilies(ids, [['rocklee','rocklee_kid'],['neji','neji_kid'],['tenten','tenten_kid'],['guy']], 3) },
  { id: 'team_minato',  label: '⚡ 水門班羈絆',     check: (ids) => hasGroupAny(ids, [['minato'], ['kakashi_kid','kakashi','anbu_kakashi'], ['obito_kid','obito','juubito']]) },
  { id: 'sannin',       label: '⚡ 傳說三忍羈絆',   check: (ids) => hasAll(ids, ['jiraiya', 'tsunade', 'orochimaru']) },
  { id: 'sand_siblings',label: '⚡ 砂隱三姊弟羈絆', check: (ids) => hasGroupAny(ids, [['gaara','gaara_kid'], ['temari'], ['kankuro']]) },
  { id: 'new_team7',    label: '⚡ 新第七班羈絆',   check: (ids) => hasAll(ids, ['boruto', 'sarada', 'mitsuki']) },
  { id: 'hokages',      label: '⚡ 歷代火影羈絆',   check: (ids) => countIn(ids, ['hashirama','tobirama','hiruzen','minato','tsunade','kakashi','hokage_naruto']) >= 3 },
  { id: 'uchiha',       label: '⚡ 宇智波一族羈絆', check: (ids) => countIn(ids, ['sasuke_kid','sasuke','rinne_sasuke','adult_sasuke','itachi','shisui','madara','juubidara','obito_kid','obito','juubito','sarada','indra']) >= 3 },
  { id: 'akatsuki',     label: '⚡ 曉組織羈絆',     check: (ids) => countIn(ids, ['itachi','pain','konan','deidara','kisame','obito','hidan','kakuzu','sasori']) >= 3 },
  { id: 'otsutsuki',    label: '⚡ 大筒木一族羈絆', check: (ids) => countIn(ids, ['kaguya','toneri','indra','ashura','momoshiki','isshiki']) >= 3 },
];

function hasAll(ids, req) {
  return req.every((r) => ids.includes(r));
}
function hasGroupAny(ids, groups) {
  return groups.every((g) => g.some((id) => ids.includes(id)));
}
function countIn(ids, pool) {
  const s = new Set(pool);
  return ids.filter((id) => s.has(id)).length;
}
function hasDistinctFamilies(ids, families, minCount) {
  let matched = 0;
  for (const fam of families) {
    if (fam.some((id) => ids.includes(id))) matched++;
  }
  return matched >= minCount;
}

function detectTeamBond(charDefsOrIds) {
  if (!Array.isArray(charDefsOrIds) || charDefsOrIds.length < 3) return null;
  const ids = charDefsOrIds.map((x) => (typeof x === 'string' ? x : (x && x.id) || ''));
  for (const bond of TEAM_BOND_DEFS) {
    if (bond.check(ids)) return bond;
  }
  return null;
}

function initTeam3v3State(slot, teamIndices, characters) {
  const members = teamIndices.slice(0, 3).map((ci) => {
    const def = characters[ci] || characters[0];
    return {
      charIdx: ci,
      def,
      hp: def.maxHp,
      redHp: def.maxHp,
      displayHp: def.maxHp,
      maxHp: def.maxHp,
      awakened: false,
      awakenTimer: 0,
    };
  });
  const bond = detectTeamBond(members.map((m) => m.def));
  const maxCd = bond ? 112 : 150; // 2.5s base, -25% with Team Bond Synergy!
  return {
    slot,
    members,
    activeIdx: 0,
    switchCd: 0,
    switchMaxCd: maxCd,
    bond,
  };
}

function syncActiveFighterToTeam(battle, slot) {
  if (!battle || !battle.isTurns || !battle.teams) return;
  const team = battle.teams[slot];
  const f = slot === 1 ? battle.p1 : battle.p2;
  if (!team || !f) return;
  const m = team.members[team.activeIdx];
  if (!m) return;
  if (f.hp < m.hp) {
    const lost = m.hp - f.hp;
    m.redHp = Math.max(f.hp, m.redHp - lost * 0.42);
  } else if (f.hp > m.hp) {
    m.redHp = Math.max(m.redHp, f.hp);
  }
  m.hp = f.hp;
  m.displayHp = f.displayHp;
  m.awakened = f.awakened;
  m.awakenTimer = f.awakenTimer;
}

function updateTeam3v3Tick(battle) {
  if (!battle || !battle.isTurns || !battle.teams || battle.phase !== 'fight') return;
  [1, 2].forEach((slot) => {
    const team = battle.teams[slot];
    if (!team) return;
    syncActiveFighterToTeam(battle, slot);
    if (team.switchCd > 0) team.switchCd--;
    // Background red-health recovery for alive benched teammates
    for (let i = 0; i < team.members.length; i++) {
      if (i === team.activeIdx) continue;
      const m = team.members[i];
      if (m.hp > 0 && m.hp < m.redHp) {
        m.hp = Math.min(m.redHp, m.hp + 0.16);
        m.displayHp = m.hp;
      }
    }
  });
}

function findNextAliveTeammate(team, dir) {
  if (!team) return -1;
  const n = team.members.length;
  for (let step = 1; step < n; step++) {
    const idx = (team.activeIdx + dir * step + n) % n;
    if (team.members[idx] && team.members[idx].hp > 0) return idx;
  }
  return -1;
}

function getNextAliveBenchedMember(battle, slot) {
  if (!battle || !battle.isTurns || !battle.teams) return null;
  const team = battle.teams[slot];
  const idx = findNextAliveTeammate(team, 1);
  return idx >= 0 ? team.members[idx] : null;
}

function performLeaderSwitch(battle, slot, dir, opp, helpers, forceOnKO = false) {
  if (!battle || !battle.isTurns || !battle.teams) return false;
  const team = battle.teams[slot];
  const f = slot === 1 ? battle.p1 : battle.p2;
  if (!team || !f) return false;
  if (!forceOnKO && (team.switchCd > 0 || f.state === 'hurt' || f.state === 'knockdown' || f.state === 'tired')) return false;

  const nextIdx = findNextAliveTeammate(team, dir >= 0 ? 1 : -1);
  if (nextIdx < 0 || nextIdx === team.activeIdx) return false;

  syncActiveFighterToTeam(battle, slot);
  const oldX = f.x, oldY = f.y, oldFacing = f.facing;
  const wasMidCombo = !forceOnKO && (
    f.hitConnected ||
    ['atk1','atk2','atk3','atk4','fwdAtk','upAtk','upAtk2','upAtk3','downAtk','downAtk2','downAtk3','airAtk','airAtk2','airAtk3','spec','upSpec','subSpec','airSpec'].includes(f.state)
  );

  // Smoke out old leader
  helpers.sfx.play('sub_wood');
  helpers.spawnVfxBurst('impact_storm', 7, oldX, oldY - 44, 118, 13);
  helpers.spawnParticles(oldX, oldY - 44, 14, '#e2e8f0', 5.5, 5, -0.03, 20);
  helpers.spawnMangaSfx(oldX, oldY - 90, 'シュン!!', '#fde047', 24);

  team.activeIdx = nextIdx;
  if (slot === 1) battle.p1TeamIdx = nextIdx; else battle.p2TeamIdx = nextIdx;
  team.switchCd = forceOnKO ? 45 : team.switchMaxCd;

  const nm = team.members[nextIdx];
  f.def = nm.def;
  f.hp = nm.hp;
  f.displayHp = nm.hp;
  f.maxHp = nm.maxHp;
  f.awakened = nm.awakened && nm.awakenTimer > 0;
  f.awakenTimer = nm.awakenTimer || 0;
  f.facing = opp ? (opp.x >= oldX ? 1 : -1) : oldFacing;
  f.hitstun = 0; f.freezeTimer = 0; f.burnTimer = 0;
  f.invuln = forceOnKO ? 36 : 16;
  f.lastPose = 0; f.ghostAlpha = 0;

  if (wasMidCombo && opp && opp.hp > 0) {
    // Tag-In Strike: rush in behind/flank and strike immediately, preserving combo!
    const spawnX = Math.max(54, Math.min(helpers.WORLD_W - 54, oldX - f.facing * 42));
    f.x = spawnX;
    f.y = Math.min(helpers.GROUND_Y, oldY);
    f.vx = f.facing * 18.5;
    f.vy = Math.min(0, f.vy);
    f.state = 'fwdAtk';
    f.stateTimer = 17;
    f.stateDur = 17;
    f.hitChecked = false;
    f.hitConnected = false;
    f.comboDisplayTimer = Math.max(f.comboDisplayTimer, 120);
    f.visSx = 1.28; f.visSy = 0.8;
    helpers.spawnVfxBurst('impact_storm', 2, f.x, f.y - 44, 124, 12, { flipX: f.facing < 0 });
  } else {
    f.x = Math.max(54, Math.min(helpers.WORLD_W - 54, oldX));
    f.y = forceOnKO ? helpers.GROUND_Y : oldY;
    f.vx = f.facing * (forceOnKO ? 10 : 7);
    f.vy = 0;
    f.state = 'idle';
    f.stateTimer = 0;
    f.visSx = 0.84; f.visSy = 1.2;
    helpers.spawnParticles(f.x, f.y - 44, 16, nm.def.themeColor, 6.5, 4.5, 0, 18);
  }
  return true;
}

/**
 * When Team Bond Synergy is active in 3v3 and leader uses S+I (downSuper),
 * summon both alive teammates to flank and fire a synchronized Team Bond Ultimate!
 */
function triggerTeamBondUltimateAssist(battle, f, opp, helpers) {
  if (!battle || !battle.isTurns || !battle.teams) return false;
  const team = battle.teams[f.slot];
  if (!team || !team.bond) return false;
  const allies = team.members.filter((m, idx) => idx !== team.activeIdx && m.hp > 0);
  if (!allies.length) return false;

  helpers.sfx.play('awaken');
  helpers.spawnMangaSfx(f.x, f.y - 122, 'ドォォン!!', '#fde047', 34);
  battle.camPunch = Math.max(battle.camPunch, 0.16);
  battle.skyDarken = Math.max(battle.skyDarken, 54);

  allies.forEach((ally, idx) => {
    const sideOffset = (idx === 0 ? -74 : 74) * f.facing;
    const ax = Math.max(58, Math.min(helpers.WORLD_W - 58, f.x + sideOffset));
    const ay = Math.min(helpers.GROUND_Y, f.y - idx * 24);
    helpers.spawnVfxBurst('impact_storm', 7, ax, ay - 44, 96, 11);
    battle.assists.push({
      owner: f.slot,
      def: { id: ally.def.id, name: ally.def.name, color: ally.def.themeColor },
      x: ax,
      y: ay,
      facing: opp.x >= ax ? 1 : -1,
      timer: 44,
      maxTimer: 44,
      fired: false,
      isBondUlt: true,
      bondCharDef: ally.def,
    });
  });
  return true;
}

function drawTeam3v3BenchHUD(c, battle, slot, x, y, alignRight, IMG_PORTRAITS) {
  if (!battle || !battle.isTurns || !battle.teams) return;
  const team = battle.teams[slot];
  if (!team) return;
  const benches = [];
  for (let i = 0; i < team.members.length; i++) {
    if (i !== team.activeIdx) benches.push({ idx: i, m: team.members[i] });
  }
  const sz = 28, gap = 36;
  benches.forEach((entry, k) => {
    const bx = alignRight ? (x - k * gap - sz) : (x + k * gap);
    const by = y;
    const m = entry.m;
    const alive = m.hp > 0;
    c.save();
    c.fillStyle = '#070a14';
    c.fillRect(bx, by, sz, sz);
    const activePid = (m.awakened && m.def && m.def.awakenSpriteId && IMG_PORTRAITS[m.def.awakenSpriteId]) ? m.def.awakenSpriteId : m.def.id;
    const port = IMG_PORTRAITS[activePid] || IMG_PORTRAITS[m.def.id];
    if (port && port.complete) {
      c.save();
      if (!alive) c.globalAlpha = 0.28;
      c.imageSmoothingEnabled = false;
      c.beginPath(); c.rect(bx + 1, by + 1, sz - 2, sz - 2); c.clip();
      if (slot === 2) {
        c.translate(bx + sz, by); c.scale(-1, 1);
        c.drawImage(port, 0, 0, sz, sz);
      } else {
        c.drawImage(port, bx, by, sz, sz);
      }
      c.restore();
    }
    c.strokeStyle = !alive ? '#475569' : (m.awakened ? '#fde047' : (team.switchCd <= 0 ? '#facc15' : '#64748b'));
    c.lineWidth = team.switchCd <= 0 && alive ? 2 : 1.5;
    c.strokeRect(bx, by, sz, sz);

    // Cooldown veil
    if (alive && team.switchCd > 0) {
      const r = team.switchCd / team.switchMaxCd;
      c.fillStyle = 'rgba(2,6,23,0.62)';
      c.fillRect(bx + 1, by + 1, sz - 2, (sz - 2) * r);
    }

    // Mini HP + RedHP bar below portrait
    const barY = by + sz + 2;
    c.fillStyle = 'rgba(15,23,42,0.92)';
    c.fillRect(bx, barY, sz, 4);
    if (alive) {
      c.fillStyle = '#dc2626';
      c.fillRect(bx, barY, sz * Math.max(0, Math.min(1, m.redHp / m.maxHp)), 4);
      c.fillStyle = '#4ade80';
      c.fillRect(bx, barY, sz * Math.max(0, Math.min(1, m.hp / m.maxHp)), 4);
    }

    // Tiny key hint on 1P side (ASCII Q / E — zero Chinese!)
    if (slot === 1 && alive) {
      c.font = '900 8px ui-monospace, monospace';
      c.fillStyle = team.switchCd <= 0 ? '#fef08a' : '#94a3b8';
      c.textAlign = 'center';
      c.fillText(k === 0 ? 'Q' : 'E', bx + sz * 0.5, by + sz - 2);
    }
    c.restore();
  });

  // Gold synergy indicator icon (pure symbol ⚡, zero Chinese on battle canvas!)
  if (team.bond) {
    c.save();
    const sx = alignRight ? (x - benches.length * gap - 12) : (x + benches.length * gap + 4);
    c.fillStyle = '#facc15';
    c.font = '900 13px sans-serif';
    c.textAlign = 'center';
    c.fillText('⚡', sx, y + 19);
    c.restore();
  }
}

function serializeTeam3v3State(battle) {
  if (!battle || !battle.isTurns || !battle.teams) return null;
  const pack = (t) => ({
    a: t.activeIdx,
    cd: Math.round(t.switchCd),
    hp: t.members.map((m) => Math.round(m.hp)),
    rh: t.members.map((m) => Math.round(m.redHp)),
  });
  return { t1: pack(battle.teams[1]), t2: pack(battle.teams[2]) };
}

function applyTeam3v3State(battle, ts, characters) {
  if (!battle || !battle.isTurns || !battle.teams || !ts) return;
  [[1, ts.t1, battle.p1], [2, ts.t2, battle.p2]].forEach(([slot, d, f]) => {
    const t = battle.teams[slot];
    if (!t || !d) return;
    t.switchCd = d.cd || 0;
    if (Array.isArray(d.hp)) {
      for (let i = 0; i < t.members.length && i < d.hp.length; i++) {
        t.members[i].hp = d.hp[i];
        t.members[i].redHp = (d.rh && d.rh[i] !== undefined) ? d.rh[i] : d.hp[i];
      }
    }
    if (d.a !== undefined && d.a !== t.activeIdx && t.members[d.a]) {
      t.activeIdx = d.a;
      if (slot === 1) battle.p1TeamIdx = d.a; else battle.p2TeamIdx = d.a;
      if (f) {
        f.def = t.members[d.a].def;
        f.maxHp = t.members[d.a].maxHp;
      }
    }
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    TEAM_BOND_DEFS,
    detectTeamBond,
    initTeam3v3State,
    syncActiveFighterToTeam,
    updateTeam3v3Tick,
    findNextAliveTeammate,
    getNextAliveBenchedMember,
    performLeaderSwitch,
    triggerTeamBondUltimateAssist,
    drawTeam3v3BenchHUD,
    serializeTeam3v3State,
    applyTeam3v3State,
  };
}
