#!/usr/bin/env python3
"""work/team13_v124_roster/inject.py — v12.4 Roster & Assist Expansion plugin.

Injects:
  - Playable Character #81: Shimura Danzo (`danzo`) + awakened form (`danzo_izanagi`)
    with 6 distinct canon U/W+U/S+U/I/W+I/S+I moves + Izanagi Wood Release & Sharingan mitigation
  - 16 Brand-New Non-Duplicate Assist Characters (22 total with existing 6)
  - Lossless pixel-art sprites (768x96 RGBA = 8 poses) & 64x64 pixel portraits
  - Clean 5-page 81-char select grid (Page 5 shows 17 chars -> fills 6x3 grid cleanly!)
  - Compact scrollable 22-assist picker with zero screen overflow
  - ANIM_V12 rig registration for all 18 new forms

Plugin API: `inject(html: str, ctx) -> str` (called by `work/team4_integration/build_v12.py`).
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ASSETS_DIR = HERE / 'assets'
SPRITES_DIR = ASSETS_DIR / 'sprites'
PORTRAITS_DIR = ASSETS_DIR / 'portraits'
DATA_JS = HERE / 'v124_roster_data.js'

ALL_18_IDS = [
    'danzo', 'danzo_izanagi',
    'iruka', 'kurenai', 'anko', 'karin', 'jugo', 'darui', 'kurotsuchi', 'chojuro',
    'tayuya', 'zetsu', 'hanzo', 'yugito', 'utakata', 'fu', 'gamabunta', 'ibiki',
]

ASSIST_BAR_CSS = """
<style id="v124-roster-style">
  .assist-bar {
    display: flex; align-items: center; gap: 6px; padding: 3px 7px; min-height: 42px;
    overflow: hidden; max-width: 100%; box-sizing: border-box;
  }
  #assistGrid {
    display: flex; gap: 4px; flex-wrap: nowrap; align-items: center;
    overflow-x: auto; overflow-y: hidden; flex: 1 1 auto; min-width: 0; max-width: 100%;
    padding: 2px 2px 3px 2px;
    scrollbar-width: thin; scrollbar-color: #facc15 rgba(15,23,42,0.75);
  }
  #assistGrid::-webkit-scrollbar { height: 5px; }
  #assistGrid::-webkit-scrollbar-track { background: rgba(15,23,42,0.65); border-radius: 3px; }
  #assistGrid::-webkit-scrollbar-thumb { background: #facc15; border-radius: 3px; }
  #assistGrid .as-chip.as-portrait {
    width: 32px; height: 32px; flex-shrink: 0;
  }
  #assistGrid .as-chip.as-portrait img {
    image-rendering: pixelated;
  }
  #stageGimmickInfo {
    flex-shrink: 0; max-width: 215px; white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis; font-size: 11px;
  }
</style>
"""

TAIL_GLUE_JS = r"""
  (function () {
    const R = window.V124_ROSTER;
    if (!R) return;

    // 1. Register Danzo (#81) into CHARACTERS & global lookup tables
    if (typeof CHARACTERS !== 'undefined' && Array.isArray(CHARACTERS)) {
      if (!CHARACTERS.some(c => c && c.id === 'danzo')) {
        CHARACTERS.push(R.DANZO_CHAR);
      }
    }
    if (window.ERA_MAP) {
      window.ERA_MAP.danzo = '疾風傳';
      window.ERA_MAP.danzo_izanagi = '疾風傳';
    }
    if (window.AWAKEN_SPRITE_MAP) {
      window.AWAKEN_SPRITE_MAP.danzo = 'danzo_izanagi';
    }
    if (window.ROSTER_80_MODULE) {
      if (window.ROSTER_80_MODULE.ERA_MAP) {
        window.ROSTER_80_MODULE.ERA_MAP.danzo = '疾風傳';
        window.ROSTER_80_MODULE.ERA_MAP.danzo_izanagi = '疾風傳';
      }
      if (window.ROSTER_80_MODULE.AWAKEN_SPRITE_MAP) {
        window.ROSTER_80_MODULE.AWAKEN_SPRITE_MAP.danzo = 'danzo_izanagi';
      }
      if (window.ROSTER_80_MODULE.CHAR_ARCHETYPE_MAP) {
        window.ROSTER_80_MODULE.CHAR_ARCHETYPE_MAP.danzo = 'shinobi_ninjutsu';
        window.ROSTER_80_MODULE.CHAR_ARCHETYPE_MAP.danzo_izanagi = 'shinobi_ninjutsu';
      }
      if (window.ROSTER_80_MODULE.CHAR_RANGE_PROFILE) {
        window.ROSTER_80_MODULE.CHAR_RANGE_PROFILE.danzo = R.DANZO_CHAR.rangeProfile;
        window.ROSTER_80_MODULE.CHAR_RANGE_PROFILE.danzo_izanagi = R.DANZO_CHAR.rangeProfile;
      }
    }
    if (window.V12_JP_MOVES) {
      Object.assign(window.V12_JP_MOVES, R.V124_JP_MOVES);
    }
    if (window.V12_MOVES) {
      Object.assign(window.V12_MOVES, R.DANZO_V12_MOVES);
    }
    if (window.V12_KIND_STYLE) {
      Object.assign(window.V12_KIND_STYLE, R.V124_KIND_STYLE);
    }

    // 2. Register 16 brand-new non-duplicate assists (22 total)
    if (typeof ASSISTS !== 'undefined' && Array.isArray(ASSISTS)) {
      const existingIds = new Set(ASSISTS.map(a => a && a.id));
      for (const a of R.NEW_16_ASSISTS) {
        if (!existingIds.has(a.id)) {
          ASSISTS.push(a);
          existingIds.add(a.id);
        }
      }
    }

    // 3. Load sprites (anim/<id>.webp) & portraits (v124/portraits/<id>.webp) via V12 loader
    function buildV124RigForms() {
      const forms = {};
      for (const id of R.ALL_18_IDS) {
        const isToad = (id === 'gamabunta');
        const cells = [];
        for (let i = 0; i < 8; i++) {
          const x0 = i * 96;
          cells.push({
            full: [x0, 0, 96, 96, -48, -92],
            parts: { torso: [x0, 0, 96, 96, -48, -92] },
            j: isToad
              ? { _top: -84, hips: [0, -34], chest: [0, -52], head: [0, -70], hand_L: [-24, -44], hand_R: [26, -44], weapon_tip: [38, -52], feet: [0, -2] }
              : { _top: -88, hips: [0, -38], chest: [0, -56], head: [0, -74], hand_L: [-16, -50], hand_R: [18, -50], weapon_tip: [30, -52], feet: [0, -2] }
          });
        }
        forms[id] = { id, src: 'hd', aw: 768, ah: 96, ds: isToad ? 1.38 : 1.24, cells };
      }
      return forms;
    }

    function loadV124Assets() {
      if (!window.V12) return;
      for (const id of R.ALL_18_IDS) {
        const sKey = 'anim/' + id + '.webp';
        const pKey = 'v124/portraits/' + id + '.webp';
        if (window.V12.has && window.V12.has(pKey)) {
          const u = window.V12.url(pKey);
          if (u) {
            if (typeof PORTRAIT_URLS !== 'undefined') PORTRAIT_URLS[id] = u;
            if (typeof ASSETS !== 'undefined' && ASSETS && ASSETS.portraits) ASSETS.portraits[id] = u;
            const pi = new Image();
            pi.onload = () => {
              document.querySelectorAll('img[data-pid="' + id + '"]').forEach(el => {
                if (!el.src || el.src !== u) el.src = u;
              });
            };
            pi.src = u;
            if (typeof IMG_PORTRAITS !== 'undefined') IMG_PORTRAITS[id] = pi;
          }
          window.V12.imageAsync(pKey).then(im => {
            if (typeof IMG_PORTRAITS !== 'undefined') IMG_PORTRAITS[id] = im;
          }).catch(() => {});
        }
        if (window.V12.has && window.V12.has(sKey)) {
          const su = window.V12.url(sKey);
          if (su) {
            const si = new Image();
            si.src = su;
            if (typeof IMG_SPRITES !== 'undefined') IMG_SPRITES[id] = si;
          }
          window.V12.imageAsync(sKey).then(im => {
            if (typeof IMG_SPRITES !== 'undefined') IMG_SPRITES[id] = im;
          }).catch(() => {});
        }
      }
      // Merge 18 new forms into ANIM_V12 rig once anim/rig.json resolves
      if (window.ANIM_V12 && window.V12.has && window.V12.has('anim/rig.json')) {
        const extraForms = buildV124RigForms();
        window.V12.json('anim/rig.json').then(rig => {
          if (rig && rig.forms) {
            Object.assign(rig.forms, extraForms);
            window.ANIM_V12.setRig(rig);
          }
        }).catch(() => {});
      }
    }
    loadV124Assets();

    // 4. Clean 5-page pagination for 81 characters (Page 5 displays 17 chars -> 1 '?' + 17 = 18 exact 6x3 slots!)
    //    and 22-assist picker tooltips & crisp pixel portraits
    if (typeof renderSelectUI === 'function') {
      const _v124_renderSelectUI = renderSelectUI;
      renderSelectUI = function () {
        const totalPages = 5;
        if (typeof appState !== 'undefined') {
          appState.rosterPage = ((appState.rosterPage % totalPages) + totalPages) % totalPages;
        }
        _v124_renderSelectUI.apply(this, arguments);
        if (typeof appState === 'undefined' || typeof CHARACTERS === 'undefined') return;

        // Fix title to reflect 5 pages cleanly (instead of orphan 6th page)
        const titleEl = document.getElementById('selectTitle');
        if (titleEl && CHARACTERS.length === 81) {
          titleEl.textContent = titleEl.textContent.replace(/第\d+\/6頁/, '第' + (appState.rosterPage + 1) + '/5頁');
        }
        for (let p = 0; p < totalPages; p++) {
          const tb = document.getElementById('pgTab' + p);
          if (tb) tb.classList.toggle('active', appState.rosterPage === p);
        }

        // On Page 5 (rosterPage === 4), render 17th character (idx 80 = Danzo) into the 18th slot!
        if (appState.rosterPage === 4 && CHARACTERS.length > 80) {
          const grid = document.getElementById('rosterGrid');
          if (grid) {
            const emptySlot = grid.querySelector('.p-empty-slot');
            const idx = 80;
            const ch = CHARACTERS[idx];
            if (emptySlot && ch && !grid.querySelector('img[data-pid="' + ch.id + '"]')) {
              const isTurns = appState.mode === 'turns' || (appState.mode === 'online' && !!appState.onlineIsTurns);
              const is1 = isTurns ? appState.p1Team.includes(idx) : appState.p1Team[0] === idx;
              const is2 = isTurns ? appState.p2Team.includes(idx) : appState.p2Team[0] === idx;
              const eraTxt = ch.era || '疾風傳';
              const dotCol = '#fdba74';
              const awkHtml = ch.awakenSpriteId ? '<span class="awk-dot" title="覺醒換圖變身">★</span>' : '';
              const card = document.createElement('div');
              card.className = 'p-slot' + (is1 && is2 ? ' both-pick' : is1 ? ' p1-pick' : is2 ? ' p2-pick' : '');
              card.title = `${ch.name} (${eraTxt}${ch.awakenSpriteId ? '・覺醒變身' : ''})`;
              const pUrl = (typeof PORTRAIT_URLS !== 'undefined' && PORTRAIT_URLS[ch.id]) || '';
              card.innerHTML = `${is1 ? '<span class="p-badge b1">P1</span>' : ''}${is2 ? '<span class="p-badge b2">P2</span>' : ''}<span class="era-badge era-dot" style="background:${dotCol};" title="${eraTxt}"></span>${awkHtml}<div class="p-img-wrap"><img class="hd-portrait" data-pid="${ch.id}" src="${pUrl}" alt="${ch.name}" style="image-rendering:pixelated;" /></div>`;
              card.onmouseenter = () => {
                if (appState.hoverCharIdx !== idx) {
                  appState.hoverCharIdx = idx;
                  if (typeof updateSidePreviewText === 'function') updateSidePreviewText();
                }
              };
              card.onclick = () => {
                try { sfx.play('select'); } catch (e) {}
                appState.hoverCharIdx = -1;
                const slot = isTurns ? appState.activeTeamSlot : 0;
                const isOnlineLive = (appState.mode === 'online' && typeof net !== 'undefined' && net.connected);
                const targetSide = isOnlineLive ? (net.role === 'guest' ? 2 : 1) : appState.pickTarget;
                if (targetSide === 1) {
                  appState.p1Team[slot] = idx;
                  if (typeof selectKb !== 'undefined' && selectKb && selectKb.p1) { selectKb.p1.zone = 'roster'; selectKb.p1.idx = 17; selectKb.p1.moved = false; }
                  if (isOnlineLive) { if (isTurns) appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; appState.pickTarget = 1; }
                  else if (!isTurns) appState.pickTarget = 2;
                  else { appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; if (appState.activeTeamSlot === 0) appState.pickTarget = 2; }
                } else {
                  appState.p2Team[slot] = idx;
                  if (typeof selectKb !== 'undefined' && selectKb && selectKb.p2) { selectKb.p2.zone = 'roster'; selectKb.p2.idx = 17; selectKb.p2.moved = false; }
                  if (isOnlineLive) { if (isTurns) appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; appState.pickTarget = 2; }
                  else if (!isTurns) appState.pickTarget = 1;
                  else { appState.activeTeamSlot = (appState.activeTeamSlot + 1) % 3; if (appState.activeTeamSlot === 0) appState.pickTarget = 1; }
                }
                if (isOnlineLive && typeof netApi !== 'undefined' && netApi) netApi.sendSelectSync();
                renderSelectUI();
              };
              grid.replaceChild(card, emptySlot);
            }
          }
        }

        // Enrich 22-assist chips with Japanese move tooltip + crisp portrait src
        const aGrid = document.getElementById('assistGrid');
        if (aGrid && typeof ASSISTS !== 'undefined') {
          const chips = aGrid.querySelectorAll('.as-chip');
          chips.forEach((chip, i) => {
            const a = ASSISTS[i];
            if (!a) return;
            if (a.desc) chip.title = `援護忍者：${a.name} — ${a.jpMove || ''}（${a.desc}）`;
            const img = chip.querySelector('img');
            if (img && (!img.getAttribute('src') || img.getAttribute('src') === '') && typeof PORTRAIT_URLS !== 'undefined' && PORTRAIT_URLS[a.id]) {
              img.src = PORTRAIT_URLS[a.id];
            }
          });
        }
      };

      // Ensure prev/next page buttons wrap within 5 pages (0..4) cleanly
      const prevBtn = document.getElementById('prevPageBtn');
      const nextBtn = document.getElementById('nextPageBtn');
      if (prevBtn) {
        prevBtn.onclick = () => {
          try { sfx.play('select'); } catch (e) {}
          appState.hoverCharIdx = -1;
          appState.rosterPage = (appState.rosterPage + 4) % 5;
          renderSelectUI();
        };
      }
      if (nextBtn) {
        nextBtn.onclick = () => {
          try { sfx.play('select'); } catch (e) {}
          appState.hoverCharIdx = -1;
          appState.rosterPage = (appState.rosterPage + 1) % 5;
          renderSelectUI();
        };
      }
      // Refresh select UI once after patching so Page 5 & 22 assists are immediately live
      try { if (appState && appState.screen === 'select') renderSelectUI(); } catch (e) {}
    }

    // 5. Danzo Awakening (Izanagi Wood Release burst + Sharingan damage-mitigation charges)
    if (typeof triggerAwakening === 'function') {
      const _v124_awk = triggerAwakening;
      triggerAwakening = function (f) {
        _v124_awk.apply(this, arguments);
        if (f && f.def && f.def.id === 'danzo' && f.awakened && typeof battle !== 'undefined' && battle) {
          f.izanagiCharges = 2;
          // Wood Release burst around Danzo!
          battle.projectiles.push({
            owner: f.slot, kind: 'danzoIzanagiWood', charId: 'danzo_izanagi',
            followOwner: f, offsetX: 0, offsetY: -48,
            x: f.x, y: f.y - 48, vx: 0, vy: 0,
            w: 196, h: 150, dmg: 54, kbX: 11, kbY: -7, hitstun: 30,
            color: '#15803d', life: 28, pierce: true, freeze: 40
          });
          if (typeof v12PushMoveFeed === 'function') {
            v12PushMoveFeed(f, '伊邪那岐!!', 'AWAKEN', '#dc2626');
          }
          if (typeof spawnParticles === 'function') {
            spawnParticles(f.x, f.y - 52, 26, '#dc2626', 8, 5, -0.05, 28);
          }
        }
      };
    }

    if (typeof applyHit === 'function') {
      const _v124_applyHit = applyHit;
      applyHit = function (attacker, defender, dmg, kbX, kbY, hitstun, options) {
        if (defender && defender.awakened && defender.def && defender.def.id === 'danzo' && defender.izanagiCharges > 0 && dmg > 0) {
          defender.izanagiCharges--;
          dmg = Math.max(1, Math.round(dmg * 0.55));
          defender.invuln = Math.max(defender.invuln || 0, 16);
          if (typeof spawnParticles === 'function') {
            spawnParticles(defender.x, defender.y - 50, 18, '#dc2626', 6, 4.5, -0.04, 22);
          }
          if (typeof spawnMangaSfx === 'function') {
            spawnMangaSfx(defender.x, defender.y - 108, 'イザナギ!!', '#dc2626', 24);
          }
          if (typeof v12PushMoveFeed === 'function') {
            v12PushMoveFeed(defender, '伊邪那岐・転象!!', 'IZANAGI', '#dc2626');
          }
        }
        return _v124_applyHit.call(this, attacker, defender, dmg, kbX, kbY, hitstun, options);
      };
    }

    // 6. 16 New Assists execution + Japanese HUD callouts for all 22 assists
    if (typeof updateAssists === 'function') {
      const _v124_updateAssists = updateAssists;
      updateAssists = function () {
        if (typeof battle !== 'undefined' && battle && Array.isArray(battle.assists)) {
          for (let i = 0; i < battle.assists.length; i++) {
            const a = battle.assists[i];
            if (!a || a.fired || a.timer !== 33) continue;
            const owner = a.owner === 1 ? battle.p1 : battle.p2;
            const opp = a.owner === 1 ? battle.p2 : battle.p1;
            const id = a.def && a.def.id;
            if (R.ASSIST_BY_ID[id]) {
              a.fired = true;
              R.fireAssistEffect(a, owner, opp, {
                battle, sfx,
                spawnParticles: typeof spawnParticles === 'function' ? spawnParticles : () => {},
                spawnMangaSfx: typeof spawnMangaSfx === 'function' ? spawnMangaSfx : () => {},
                v12PushMoveFeed: typeof v12PushMoveFeed === 'function' ? v12PushMoveFeed : () => {},
                GROUND_Y: typeof GROUND_Y !== 'undefined' ? GROUND_Y : 472
              });
            } else if (R.LEGACY_ASSIST_JP[id] && typeof v12PushMoveFeed === 'function' && owner) {
              v12PushMoveFeed(owner, R.LEGACY_ASSIST_JP[id], 'ASSIST', (a.def && a.def.color) || '#fde047');
            }
          }
        }
        return _v124_updateAssists.apply(this, arguments);
      };
    }

    if (typeof drawAssistEntity === 'function') {
      const _v124_drawAssistEntity = drawAssistEntity;
      drawAssistEntity = function (c, a) {
        if (a && a.def && R.ASSIST_BY_ID[a.def.id]) {
          const sh = (typeof IMG_SPRITES !== 'undefined') ? IMG_SPRITES[a.def.id] : null;
          if (sh && sh.complete && sh.naturalWidth > 0) {
            c.save();
            c.translate(Math.round(a.x), Math.round(a.y));
            c.scale(a.facing || 1, 1);
            c.globalAlpha = Math.min(1, (a.timer || 1) / 12);
            c.imageSmoothingEnabled = false;
            const fw = 96, fh = 96;
            const ah = a.def.id === 'gamabunta' ? 128 : 104;
            const aw = ah;
            c.drawImage(sh, (a.fired ? 6 : 0) * fw, 0, fw, fh, -aw * 0.5, -ah + 4, aw, ah);
            c.restore();
            return;
          }
        }
        return _v124_drawAssistEntity.apply(this, arguments);
      };
    }

    // 7. Custom projectile motion & VFX rendering for Danzo & new assists
    if (typeof updateCustomProjectileMotion === 'function') {
      const _v124_motion = updateCustomProjectileMotion;
      updateCustomProjectileMotion = function (p, atk, def) {
        if (R.updateCustomV124Motion(p, atk, def)) return { skipHit: false, handledPos: true };
        return _v124_motion.apply(this, arguments);
      };
    }
    if (typeof drawCustomProjectiles === 'function') {
      const _v124_drawProj = drawCustomProjectiles;
      drawCustomProjectiles = function (c, p, tk) {
        if (p && !(p.telegraph > 0) && R.drawCustomV124Projectile(c, p, tk)) return true;
        return _v124_drawProj.apply(this, arguments);
      };
    }

    // 8. Extend __STORM_TEST_API__ with v12.4 helpers for automated verification
    if (window.__STORM_TEST_API__) {
      Object.assign(window.__STORM_TEST_API__, {
        getAssistIds() { return typeof ASSISTS !== 'undefined' ? ASSISTS.map(a => a.id) : []; },
        setP1Assist(assistId) {
          if (typeof ASSISTS === 'undefined' || typeof appState === 'undefined') return false;
          const idx = ASSISTS.findIndex(a => a.id === assistId);
          if (idx < 0) return false;
          appState.p1AssistIdx = idx;
          if (typeof battle !== 'undefined' && battle && battle.p1) {
            battle.p1.assistDef = ASSISTS[idx];
            battle.p1.assistCd = 0;
          }
          return true;
        },
        triggerP1Assist() {
          if (typeof battle === 'undefined' || !battle || !battle.p1 || !battle.p2) return false;
          battle.p1.assistCd = 0;
          callAssist(battle.p1, battle.p2);
          return true;
        },
        getV124State() {
          return {
            rosterCount: typeof CHARACTERS !== 'undefined' ? CHARACTERS.length : 0,
            assistCount: typeof ASSISTS !== 'undefined' ? ASSISTS.length : 0,
            p1: (typeof battle !== 'undefined' && battle && battle.p1) ? {
              id: battle.p1.def.id,
              hp: battle.p1.hp,
              maxHp: battle.p1.maxHp,
              energy: battle.p1.energy,
              awakened: battle.p1.awakened,
              izanagiCharges: battle.p1.izanagiCharges || 0,
              moveFeed: battle.p1.moveFeed ? battle.p1.moveFeed.text : null,
              assistId: battle.p1.assistDef ? battle.p1.assistDef.id : null
            } : null,
            p2: (typeof battle !== 'undefined' && battle && battle.p2) ? {
              id: battle.p2.def.id,
              hp: battle.p2.hp,
              maxHp: battle.p2.maxHp,
              energy: battle.p2.energy,
              x: Math.round(battle.p2.x),
              freezeTimer: battle.p2.freezeTimer || 0,
              burnTimer: battle.p2.burnTimer || 0,
              hitstun: battle.p2.hitstun || 0,
              guardMeter: battle.p2.guardMeter
            } : null,
            activeAssists: (typeof battle !== 'undefined' && battle && battle.assists) ? battle.assists.map(a => ({ id: a.def.id, fired: a.fired, timer: a.timer })) : []
          };
        }
      });
    }
  }());
"""


def _ensure_assets():
    missing = [fid for fid in ALL_18_IDS if not (SPRITES_DIR / f'{fid}.webp').exists() or not (PORTRAITS_DIR / f'{fid}.webp').exists()]
    if missing:
        subprocess.run([sys.executable, str(HERE / 'gen_v124_assets.py')], check=True)


def inject(html: str, ctx) -> str:
    """v12 plugin entrypoint for work/team4_integration/build_v12.py."""
    _ensure_assets()
    for fid in ALL_18_IDS:
        ctx.add_asset(f'anim/{fid}.webp', SPRITES_DIR / f'{fid}.webp', mime='image/webp')
        ctx.add_asset(f'v124/portraits/{fid}.webp', PORTRAITS_DIR / f'{fid}.webp', mime='image/webp')

    ctx.add_script('v124_roster_data', DATA_JS.read_text(encoding='utf-8'))
    if hasattr(ctx, 'add_main_tail'):
        ctx.add_main_tail('v124_roster_glue', TAIL_GLUE_JS)

    if 'id="v124-roster-style"' not in html and '</head>' in html:
        html = ctx.must_replace(html, '</head>', ASSIST_BAR_CSS + '\n</head>', 'v124: assist-bar CSS')

    ctx.log(f'v124_roster injected (danzo + danzo_izanagi + 16 assists = 18 forms, mode={ctx.mode})')
    return html


if __name__ == '__main__':
    if len(sys.argv) < 3:
        print('Usage: inject.py <in.html> <out.html>', file=sys.stderr)
        sys.exit(2)
    sys.path.insert(0, str(HERE.parent / 'team4_integration'))
    import package_v12 as pkg  # noqa: E402
    src = Path(sys.argv[1]).read_text(encoding='utf-8')
    ctx = pkg.InjectContext('single', HERE.parent, None, 'v124')
    ctx.team = 'team13_v124_roster'
    ctx.team_dir = HERE
    out = inject(src, ctx)
    out = pkg.finalize_html(out, ctx)
    Path(sys.argv[2]).write_text(out, encoding='utf-8')
    print(f'ok {sys.argv[2]} ({len(out):,} B)')
