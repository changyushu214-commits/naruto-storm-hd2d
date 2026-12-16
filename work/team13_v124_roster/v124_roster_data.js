// ============================================================================
// Naruto Storm HD-2D v12.4 — Roster & Assist Expansion Data + Custom VFX
// Playable #81: Shimura Danzo (`danzo`, awakened `danzo_izanagi`)
// 16 Brand-New Non-Duplicate Assist Characters (22 total with existing 6)
// ============================================================================
(function (root) {
  'use strict';

  const DANZO_CHAR = {
    id: 'danzo',
    name: '志村團藏',
    shortName: '團藏',
    group: 'konoha',
    faction: '木葉暗部・根的首領',
    era: '疾風傳',
    title: '風遁・真空玉／裏四象封印',
    awakenTitle: '伊邪那岐・寫輪眼之腕！！',
    awakenedName: '伊邪那岐・志村團藏',
    awakenSpriteId: 'danzo_izanagi',
    themeColor: '#38bdf8',
    awakenColor: '#dc2626',
    speed: 5.7,
    jumpPower: 14.0,
    maxHp: 980,
    role: 'ninjutsu',
    subFx: 'wood',
    uKind: 'windVacuumBullets',
    wuKind: 'windVacuumBarrage',
    suKind: 'windVacuumSword',
    iKind: 'danzoVacuumCannon',
    wiKind: 'danzoBakuSummon',
    cineType: 'shadow_bomb',
    cineQuote: '為了木葉的根基…伊邪那岐・裏四象封印術！！',
    moves: {
      i: '風遁・真空大玉',
      wi: '口寄せ・夢貘',
      si: '裏四象封印術',
      awkI: '伊邪那岐・木遁樹界'
    },
    tip: '忍術控場：極銳風遁真空彈連射＋夢貘吸引牽制，覺醒伊邪那岐觸發木遁爆發與寫輪眼減傷反制！',
    comboProfile: 'shinobi_ninjutsu',
    rangeProfile: {
      meleeReach: 112,
      meleeH: 82,
      tier: 'mid',
      specialTier: 'wide',
      ultTier: 'cataclysm'
    }
  };

  // Pure Japanese battle move names (100% distinct across all 6 slots + awaken)
  const V124_JP_MOVES = {
    danzo: {
      spec: '風遁・真空玉!!',
      upSpec: '風遁・真空連波!!',
      subSpec: '風遁・真空刃!!',
      super: '風遁・真空大玉!!',
      upSuper: '口寄せ・夢貘!!',
      downSuper: '裏四象封印術!!',
      awaken: '伊邪那岐!!'
    },
    danzo_izanagi: {
      spec: '風遁・真空玉・極!!',
      upSpec: '風遁・真空連波・極!!',
      subSpec: '木遁・樹界壁!!',
      super: '風遁・真空大玉・極!!',
      upSuper: '口寄せ・夢貘・極!!',
      downSuper: '裏四象封印術・極!!',
      awaken: '伊邪那岐!!'
    }
  };

  // V12_MOVES definitions for danzo (base) & danzo* (awakened danzo_izanagi)
  const DANZO_V12_MOVES = {
    danzo: {
      U:  ['windVacuumBullets', 'sh', { n: 3, sp: 0.7, sy: 18, w: 54, h: 30, spd: 16, dm: 0.44, manga: 'シュバッ!!' }],
      WU: ['windVacuumBarrage', 'ri', { w: 120, h: 114, rv: 12.2, ds: 7, md: 6, manga: 'ザシュッ!!' }],
      SU: ['windVacuumSword',   'gr', { w: 132, h: 48, spd: 15.5, manga: 'ズバッ!!' }],
      I:  ['danzoVacuumCannon', 'bm', { w: 410, h: 108, life: 24, md: 6, gb: 1, manga: 'ドォォン!!' }],
      WI: ['danzoBakuSummon',   'su', { w: 220, h: 185, spd: 5.5, life: 58, md: 8, pull: 1, manga: 'ゴォォォ!!' }],
      SI: ['danzoReverseTetragram', 'bu', { w: 265, h: 245, life: 36, md: 7, ex: 240, tel: 8, unb: 1, manga: 'フウイン!!' }]
    },
    'danzo*': {
      U:  ['windVacuumBullets', 'sh', { n: 4, sp: 0.9, sy: 16, w: 62, h: 34, spd: 17, dm: 0.38, col: '#dc2626', manga: 'シュバッ!!' }],
      WU: ['windVacuumBarrage', 'ri', { w: 136, h: 124, rv: 13.0, ds: 8, md: 6, col: '#dc2626', manga: 'ザシュッ!!' }],
      SU: ['danzoIzanagiWood',  'bu', { w: 190, h: 150, life: 26, fz: 44, md: 8, manga: 'バリバリ!!' }],
      I:  ['danzoVacuumCannon', 'bm', { w: 460, h: 124, life: 26, md: 6, gb: 1, col: '#dc2626', manga: 'ドォォン!!' }],
      WI: ['danzoBakuSummon',   'su', { w: 245, h: 200, spd: 6.2, life: 64, md: 7, pull: 1, manga: 'ゴォォォ!!' }],
      SI: ['danzoReverseTetragram', 'bu', { w: 295, h: 270, life: 42, md: 6, ex: 265, tel: 8, unb: 1, manga: 'イザナギ!!' }]
    }
  };

  // 16 Brand-New Non-Duplicate Assist Characters (zero overlap with 81 playable roster!)
  const NEW_16_ASSISTS = [
    { id: 'iruka',      name: '海野伊魯卡', jpMove: '結界符陣!!',       color: '#facc15', desc: '封印減速＋牽制陷阱' },
    { id: 'kurenai',    name: '夕日紅',     jpMove: '魔幻・樹縛殺!!',   color: '#fb7185', desc: '花瓣幻術・樹縛定身' },
    { id: 'anko',       name: '御手洗紅豆', jpMove: '潜影多蛇手!!',     color: '#a855f7', desc: '蛇群拉近＋毒炎灼傷' },
    { id: 'karin',      name: '香燐',       jpMove: '神楽心眼!!',       color: '#4ade80', desc: '治療+120HP＋回復+28氣' },
    { id: 'jugo',       name: '重吾',       jpMove: '呪印衝撞!!',       color: '#f97316', desc: '霸體咒印突進・重破防' },
    { id: 'darui',      name: '達魯伊',     jpMove: '嵐遁・励挫鎖苛素!!', color: '#e879f9', desc: '多束嵐遁雷射齊射' },
    { id: 'kurotsuchi', name: '黑土',       jpMove: '熔遁・石灰凝の術!!', color: '#cbd5e1', desc: '貼地石灰波・大幅減速' },
    { id: 'chojuro',    name: '長十郎',     jpMove: 'ヒラメカレイ解放!!', color: '#38bdf8', desc: '巨型雙刀劈斬・超大擊飛' },
    { id: 'tayuya',     name: '多由也',     jpMove: '魔笛・夢幻音鎖!!', color: '#c084fc', desc: '笛音波減速＋吸取查克拉' },
    { id: 'zetsu',      name: '黑白絕',     jpMove: '胞子の術!!',       color: '#22c55e', desc: '胞子吸氣並轉移給本體' },
    { id: 'hanzo',      name: '山椒魚半藏', jpMove: '口寄せ・井伏!!',   color: '#9333ea', desc: '巨型山椒魚劇毒霧控場' },
    { id: 'yugito',     name: '二尾・由木人', jpMove: '鼠毛玉!!',       color: '#38bdf8', desc: '蒼炎貓火球四連爆射' },
    { id: 'utakata',    name: '六尾・羽高', jpMove: '水遁・泡沫爆破!!', color: '#7dd3fc', desc: '浮空爆破泡沫地雷陣' },
    { id: 'fu',         name: '七尾・楓',   jpMove: '鱗粉隠れの術!!',   color: '#a3e635', desc: '炫目鱗粉閃光・硬直干擾' },
    { id: 'gamabunta',  name: '蛤蟆文太',   jpMove: '水遁・鉄砲玉!!',   color: '#0ea5e9', desc: '天降巨型水鐵砲・重破防' },
    { id: 'ibiki',      name: '森乃伊比喜', jpMove: '口寄せ・拷問屋!!', color: '#94a3b8', desc: '鐵處女通靈・強力鎖定' }
  ];

  // Existing 6 assists JP move callouts (for consistent HUD feed on all 22 assists)
  const LEGACY_ASSIST_JP = {
    hinata: '八卦空掌!!',
    neji: '八卦掌回天!!',
    gaara: '流砂瀑流!!',
    sai: '超獣偽画・獅子!!',
    suigetsu: '水遁・水龍弾!!',
    orochimaru: '潜影多蛇手!!'
  };

  const V124_KIND_STYLE = {
    // Danzo 6 moves + awakened wood burst
    windVacuumBullets:     ['shard', 'wind'],
    windVacuumBarrage:     ['crescent', 'wind'],
    windVacuumSword:       ['crescent', 'wind'],
    danzoVacuumCannon:     ['beam', 'wind'],
    danzoBakuSummon:       ['beast', 'wind'],
    danzoReverseTetragram: ['ring', 'black'],
    danzoIzanagiWood:      ['leaves', 'wood'],
    // 16 new assist projectile kinds
    assistIrukaSeal:       ['tag', 'gold'],
    assistKurenaiTree:     ['leaves', 'pink'],
    assistAnkoSnakes:      ['serpent', 'poison'],
    assistKarinHeal:       ['ring', 'green'],
    assistJugoCharge:      ['fist', 'fire'],
    assistDaruiLaser:      ['beam', 'purple'],
    assistKurotsuchiLime:  ['gwave', 'white'],
    assistChojuroBlade:    ['sword', 'chakra'],
    assistTayuyaFlute:     ['ring', 'purple'],
    assistZetsuSpore:      ['bubble', 'green'],
    assistHanzoPoison:     ['bubble', 'poison'],
    assistYugitoFire:      ['orb', 'chakra'],
    assistUtakataBubble:   ['bubble', 'water'],
    assistFuPowder:        ['burst', 'green'],
    assistGamabuntaBall:   ['orb', 'water'],
    assistIbikiMaiden:     ['wall', 'steel']
  };

  const ASSIST_BY_ID = Object.fromEntries(NEW_16_ASSISTS.map(a => [a.id, a]));

  // Custom motion updates (Baku vacuum pull, Anko snake pull, Utakata floating bubbles, Darui laser curves)
  function updateCustomV124Motion(p, atk, def) {
    if (!p) return false;
    if (p.kind === 'danzoBakuSummon') {
      p.x += p.vx;
      p.y += p.vy;
      // Vacuum suction pulling opponent toward Baku!
      if (def && def.invuln <= 0 && Math.abs(def.x - p.x) < 420) {
        const pullDir = p.x >= def.x ? 1 : -1;
        def.x += pullDir * 3.4;
      }
      return true;
    }
    if (p.kind === 'assistAnkoSnakes') {
      p.x += p.vx;
      p.y += p.vy;
      if (p.hasHit && def && atk && def.invuln <= 0) {
        const pullDir = atk.x >= def.x ? 1 : -1;
        def.vx = pullDir * 11.5;
        def.vy = -3.2;
      }
      return true;
    }
    if (p.kind === 'assistUtakataBubble') {
      p.x += p.vx;
      p.y += Math.sin((p.life || 0) * 0.16 + (p.phase || 0)) * 1.4;
      p.vx *= 0.96;
      return true;
    }
    if (p.kind === 'assistZetsuSpore' && p.hasHit && !p._zetsuTransferred && atk) {
      p._zetsuTransferred = true;
      atk.energy = Math.min(300, (atk.energy || 0) + 32);
    }
    return false;
  }

  // Custom high-impact canvas VFX for signature v12.4 moves
  function drawCustomV124Projectile(c, p, tk) {
    if (!p) return false;
    const w = p.w || 100, h = p.h || 90;
    const t = tk * 0.2;
    if (p.kind === 'danzoBakuSummon') {
      const dir = p.vx < 0 ? -1 : 1;
      c.save();
      c.translate(Math.round(p.x), Math.round(p.y));
      c.scale(dir, 1);
      // Swirling vacuum intake lines
      c.strokeStyle = 'rgba(186,230,253,0.75)';
      c.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const a = (i - 2.5) * 0.22;
        const len = 75 + ((tk * 9 + i * 23) % 70);
        c.beginPath();
        c.moveTo(w * 0.35 + Math.cos(a) * len, Math.sin(a) * len * 0.6);
        c.lineTo(w * 0.18, 0);
        c.stroke();
      }
      // Baku tapir-elephant silhouette
      c.fillStyle = 'rgba(15,23,42,0.88)';
      c.strokeStyle = '#7dd3fc';
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(-10, 6, w * 0.34, h * 0.34, 0, 0, Math.PI * 2);
      c.fill(); c.stroke();
      // Trunk + tusks + fierce golden eye
      c.beginPath();
      c.moveTo(w * 0.12, -16);
      c.quadraticCurveTo(w * 0.44, -22 + Math.sin(t) * 6, w * 0.46, 12);
      c.lineTo(w * 0.24, 18);
      c.closePath();
      c.fill(); c.stroke();
      c.fillStyle = '#fde047';
      c.beginPath(); c.arc(w * 0.1, -10, 6, 0, Math.PI * 2); c.fill();
      c.restore();
      return true;
    }
    if (p.kind === 'danzoReverseTetragram') {
      const prog = Math.min(1, 1 - (p.life || 1) / 42);
      const rad = Math.max(40, Math.min(w, h) * (0.35 + prog * 0.24));
      c.save();
      c.translate(Math.round(p.x), Math.round(p.y));
      // Expanding dark ink-seal dome
      const g = c.createRadialGradient(0, 0, rad * 0.15, 0, 0, rad);
      g.addColorStop(0, 'rgba(15,23,42,0.88)');
      g.addColorStop(0.75, 'rgba(30,27,75,0.68)');
      g.addColorStop(1, 'rgba(220,38,38,0.0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(0, 0, rad, 0, Math.PI * 2); c.fill();
      // Outer tetragram seal rings & geometric runes
      c.strokeStyle = '#f8fafc';
      c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, rad * 0.92, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#dc2626';
      c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, rad * 0.68, 0, Math.PI * 2); c.stroke();
      c.rotate(t * 0.6);
      c.strokeStyle = '#e2e8f0';
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI * 0.5);
        c.strokeRect(-rad * 0.35, -rad * 0.35, rad * 0.7, rad * 0.7);
      }
      c.restore();
      return true;
    }
    if (p.kind === 'assistIbikiMaiden') {
      c.save();
      c.translate(Math.round(p.x), Math.round(p.y));
      // Iron maiden steel cage + chains
      c.fillStyle = 'rgba(51,65,85,0.86)';
      c.strokeStyle = '#cbd5e1';
      c.lineWidth = 3;
      c.fillRect(-w * 0.36, -h * 0.48, w * 0.72, h * 0.96);
      c.strokeRect(-w * 0.36, -h * 0.48, w * 0.72, h * 0.96);
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 4;
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        c.moveTo(-w * 0.42, i * h * 0.26);
        c.lineTo(w * 0.42, i * h * 0.26);
        c.stroke();
      }
      c.restore();
      return true;
    }
    if (p.kind === 'assistUtakataBubble') {
      c.save();
      c.translate(Math.round(p.x), Math.round(p.y));
      const r = Math.min(w, h) * 0.48;
      const g = c.createRadialGradient(-r * 0.25, -r * 0.25, 2, 0, 0, r);
      g.addColorStop(0, 'rgba(255,255,255,0.85)');
      g.addColorStop(0.55, 'rgba(125,211,252,0.45)');
      g.addColorStop(1, 'rgba(192,132,252,0.75)');
      c.fillStyle = g;
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#e0f2fe';
      c.lineWidth = 2;
      c.stroke();
      c.restore();
      return true;
    }
    return false;
  }

  // Unique gameplay effects for all 16 new assists!
  function fireAssistEffect(a, owner, opp, api) {
    const id = a && a.def && a.def.id;
    const meta = ASSIST_BY_ID[id];
    if (!meta) return false;
    const { battle, sfx, spawnParticles, spawnMangaSfx, v12PushMoveFeed, GROUND_Y } = api;
    const GY = GROUND_Y || 472;
    const dir = a.facing || 1;

    try { sfx.play('super'); } catch (e) {}
    if (typeof v12PushMoveFeed === 'function' && owner) {
      v12PushMoveFeed(owner, meta.jpMove, 'ASSIST', meta.color);
    }
    if (typeof spawnMangaSfx === 'function') {
      spawnMangaSfx(a.x, a.y - 102, 'ドォン!!', meta.color, 24);
    }

    const push = (proj) => battle.projectiles.push(Object.assign({
      owner: a.owner, color: meta.color, charId: id
    }, proj));

    switch (id) {
      case 'iruka':
        // Sealing talisman barrier at enemy: slows + light hitstun trap
        push({ kind: 'assistIrukaSeal', x: opp.x, y: opp.y - 46, vx: 0, vy: 0, w: 120, h: 112, dmg: 44, kbX: 2, kbY: -2, hitstun: 34, freeze: 75, life: 42, pierce: true });
        break;
      case 'kurenai':
        // Petal genjutsu tree bind / stun
        push({ kind: 'assistKurenaiTree', x: opp.x, y: opp.y - 52, vx: 0, vy: 0, w: 118, h: 128, dmg: 48, kbX: 1, kbY: -2, hitstun: 44, freeze: 95, life: 40, pierce: true });
        spawnParticles(opp.x, opp.y - 50, 18, '#fb7185', 5, 4, -0.05, 26);
        break;
      case 'anko':
        // Mid-range snake grab pulling enemy closer + poison burn
        push({ kind: 'assistAnkoSnakes', x: a.x + dir * 48, y: a.y - 46, vx: dir * 13.5, vy: 0, w: 116, h: 58, dmg: 52, kbX: -9, kbY: -3, hitstun: 32, burn: 110, life: 44, pierce: false });
        break;
      case 'karin':
        // Heals summoner +120 HP and restores +28 chakra (energy)!
        if (owner) {
          owner.hp = Math.min(owner.maxHp || 1000, owner.hp + 120);
          owner.energy = Math.min(300, (owner.energy || 0) + 28);
          spawnParticles(owner.x, owner.y - 48, 26, '#4ade80', 6.5, 5, -0.09, 30);
          push({ kind: 'assistKarinHeal', followOwner: owner, offsetX: 0, offsetY: -48, x: owner.x, y: owner.y - 48, vx: 0, vy: 0, w: 130, h: 120, dmg: 0, kbX: 0, kbY: 0, hitstun: 0, life: 24, pierce: true, hasHit: true });
        }
        break;
      case 'jugo':
        // Armored dash charge with heavy guard-break pressure
        push({ kind: 'assistJugoCharge', x: a.x + dir * 40, y: a.y - 50, vx: dir * 15.5, vy: 0, w: 120, h: 96, dmg: 76, kbX: 14, kbY: -7, hitstun: 34, heavy: true, guardBreak: true, life: 44, pierce: true });
        break;
      case 'darui':
        // Multi-beam Storm Release laser barrage
        for (let k = -1.5; k <= 1.5; k += 1) {
          push({ kind: 'assistDaruiLaser', x: a.x + dir * 46, y: a.y - 56 + k * 14, vx: dir * 16.5, vy: k * 1.4, w: 96, h: 24, dmg: 24, kbX: 7, kbY: -3, hitstun: 22, life: 44, pierce: true });
        }
        break;
      case 'kurotsuchi':
        // Quicklime ground wave that slows enemy movement
        push({ kind: 'assistKurotsuchiLime', x: a.x + dir * 50, y: GY - 34, vx: dir * 11.5, vy: 0, w: 136, h: 68, dmg: 54, kbX: 7, kbY: -3, hitstun: 30, freeze: 90, life: 54, pierce: true });
        break;
      case 'chojuro':
        // Giant glowing Hiramekarei twin-blade cleave with huge knockback
        push({ kind: 'assistChojuroBlade', x: a.x + dir * 70, y: a.y - 54, vx: dir * 12, vy: 0, w: 164, h: 122, dmg: 82, kbX: 19, kbY: -10, hitstun: 36, heavy: true, life: 34, pierce: true });
        break;
      case 'tayuya':
        // Flute soundwave that slows enemy & drains chakra
        push({ kind: 'assistTayuyaFlute', x: a.x + dir * 54, y: a.y - 50, vx: dir * 10.5, vy: 0, w: 138, h: 112, dmg: 46, kbX: 5, kbY: -3, hitstun: 30, freeze: 80, drainChakra: 35, life: 56, pierce: true });
        break;
      case 'zetsu':
        // Spore attach that drains enemy chakra and transfers it to summoner
        push({ kind: 'assistZetsuSpore', x: opp.x, y: opp.y - 48, vx: 0, vy: 0, w: 116, h: 108, dmg: 38, kbX: 2, kbY: -2, hitstun: 28, drainChakra: 40, life: 38, pierce: true });
        break;
      case 'hanzo':
        // Giant salamander Ibuse poison cloud zone control
        push({ kind: 'assistHanzoPoison', x: a.x + dir * 150, y: GY - 58, vx: dir * 1.4, vy: 0, w: 190, h: 124, dmg: 52, kbX: 4, kbY: -3, hitstun: 26, burn: 120, life: 95, pierce: true, multiHitCd: 18 });
        break;
      case 'yugito':
        // Blue flame cat-fireball multi-burst
        for (let i = 0; i < 4; i++) {
          const ang = (i - 1.5) * 1.6;
          push({ kind: 'assistYugitoFire', x: a.x + dir * 42, y: a.y - 54, vx: dir * (12.5 + i * 0.8), vy: ang, w: 56, h: 56, dmg: 26, kbX: 7, kbY: -4, hitstun: 22, burn: 80, explodeRadius: 72, life: 52 });
        }
        break;
      case 'utakata':
        // Floating explosive soap-bubble minefield
        for (let i = 0; i < 4; i++) {
          push({ kind: 'assistUtakataBubble', x: a.x + dir * (64 + i * 48), y: a.y - 44 - (i % 2) * 34, vx: dir * (3.2 + i * 0.5), vy: 0, w: 48, h: 48, dmg: 34, kbX: 8, kbY: -6, hitstun: 26, explodeRadius: 90, life: 96, phase: i * 1.5 });
        }
        break;
      case 'fu':
        // Shimmering scale-powder flash that stuns/disrupts
        push({ kind: 'assistFuPowder', x: opp.x, y: opp.y - 50, vx: 0, vy: 0, w: 170, h: 140, dmg: 44, kbX: 4, kbY: -4, hitstun: 46, freeze: 70, life: 34, pierce: true });
        spawnParticles(opp.x, opp.y - 50, 22, '#a3e635', 7, 4.5, -0.04, 24);
        break;
      case 'gamabunta':
        // Massive falling water-cannonball heavy guard-break
        push({ kind: 'assistGamabuntaBall', x: opp.x, y: 56, vx: 0, vy: 12.5, w: 132, h: 132, dmg: 88, kbX: 14, kbY: -10, hitstun: 36, heavy: true, guardBreak: true, explodeRadius: 135, life: 56 });
        break;
      case 'ibiki':
        // Iron-maiden summon bind locking enemy in place
        push({ kind: 'assistIbikiMaiden', x: opp.x, y: opp.y - 56, vx: 0, vy: 0, w: 112, h: 132, dmg: 58, kbX: 0, kbY: 0, hitstun: 42, freeze: 110, life: 48, pierce: true });
        break;
      default:
        return false;
    }
    return true;
  }

  root.V124_ROSTER = {
    DANZO_CHAR,
    V124_JP_MOVES,
    DANZO_V12_MOVES,
    NEW_16_ASSISTS,
    LEGACY_ASSIST_JP,
    ASSIST_BY_ID,
    V124_KIND_STYLE,
    ALL_18_IDS: [
      'danzo', 'danzo_izanagi',
      'iruka', 'kurenai', 'anko', 'karin', 'jugo', 'darui', 'kurotsuchi', 'chojuro',
      'tayuya', 'zetsu', 'hanzo', 'yugito', 'utakata', 'fu', 'gamabunta', 'ibiki'
    ],
    updateCustomV124Motion,
    drawCustomV124Projectile,
    fireAssistEffect
  };
})(typeof window !== 'undefined' ? window : globalThis);
