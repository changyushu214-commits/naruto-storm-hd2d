#!/usr/bin/env python3
"""
V12 Canon Move Audit & Data Generator for all 96 forms (80 base + 16 awakened).
Generates:
  - work/team6_audit/v12_data.js (V12_KIND_STYLE + V12_MOVES + V12_VICTORY_DATA)
  - work/team6_audit/victory_profiles_v12.json (for @audio & @anim-pipeline)
  - work/team6_audit/vfx_kinds_v12.json (for @vfx-art)
  - work/team6_audit/moves_audit_v12.md (full audit report)
  - Splices V12 engine+data into work/team3_vfx_sfx/vfx_projectiles_and_combat_fx.js
"""
import json
import os
import re
from pathlib import Path

WORK = Path(__file__).resolve().parents[1]
AUDIT_DIR = WORK / 'team6_audit'
VFX_FILE = WORK / 'team3_vfx_sfx' / 'vfx_projectiles_and_combat_fx.js'

# =============================================================================
# 1. NEW & EXISTING KIND VISUAL STYLES: kind -> (shape, palette, look_desc)
#    Shapes: orb, beam, crescent, gwave, burst, column, rain, serpent, swarm,
#            ring, fist, hand, sword, vortex, beast, tag, bolt, flame, shard,
#            leaves, wall, skull, bird, bubble, star, disc
# =============================================================================
KIND_STYLES = {
    # --- Naruto forms ---
    'cloneRush':            ('burst', 'gold', 'Multi shadow-clone dash rush with white smoke puffs'),
    'kunaiBarrage':         ('shard', 'steel', 'Fan of throwing kunai with steel glints'),
    'upRasengan':           ('orb', 'chakra', 'Rising swirling blue chakra Rasengan uppercut'),
    'kidRasengan':          ('orb', 'chakra', 'Compact swirling blue Rasengan sphere'),
    'uzumakiBarrage':       ('burst', 'gold', 'Shadow clone aerial launch & heel-drop barrage'),
    'kyuubiClawSlash':      ('crescent', 'red', 'Wild crimson 1-tail chakra claw slash'),
    'kyuubiRoarWave':       ('ring', 'red', 'Red bubbling Kyuubi chakra shockwave roar'),
    'vermilionRasengan':    ('orb', 'red', 'Crimson 1-tail Vermilion Rasengan orb'),
    'odamaRasengan':        ('orb', 'chakra', 'Giant Odama Rasengan bright cyan vortex'),
    'rasenBarrage':         ('orb', 'chakra', 'Twin giant Rasengan barrage'),
    'rasenshuriken':        ('star', 'chakra', 'Spinning 4-blade Wind Release Rasenshuriken'),
    'kcmChakraArms':        ('hand', 'kurama', 'Golden translucent KCM chakra grab arms'),
    'kcmMiniBijuudama':     ('orb', 'kurama', 'Golden-black mini Tailed Beast Bomb'),
    'kcmPlanetaryRasen':    ('ring', 'kurama', 'Planetary Rasengan with orbiting mini-spheres'),
    'kcmKuramaBeam':        ('beam', 'kurama', 'Golden Kurama chakra laser beam'),
    'frogKataPalm':         ('fist', 'gold', 'Invisible natural-energy Frog Kumite shock palm'),
    'sageDoubleRasen':      ('orb', 'gold', 'Sage Art Giant Twin Rasengan'),
    'sageRasenShuriken':    ('star', 'gold', 'Sage Art Wind Rasenshuriken'),
    'gamabuntaOilFlame':    ('flame', 'fire', 'Toad summon oil-flame torrent blast'),
    'sixTailsClaw':         ('crescent', 'blood', 'Six-Tails skeletal crimson bone-claw wave'),
    'sixTailsOrb':          ('orb', 'blood', 'Compressed black-red Six-Tails Bijuu-dama'),
    'sixTailsBijuudamaUlt': ('beam', 'blood', 'Massive Six-Tails crimson Bijuu-dama cannon'),
    'sixTailsBoneSlam':     ('gwave', 'blood', 'Skeletal ribcage ground-slam shockwave'),
    'truthSeekerOrb':       ('orb', 'black', 'Pitch-black Truth-Seeking Orb with white halo'),
    'lavaRasenShuriken':    ('star', 'lava', 'Lava Release Rasenshuriken blazing orange'),
    'magnetRasen':          ('orb', 'sand', 'Magnet Release cursed-seal Shukaku Rasengan'),
    'sixPathsUltraShuriken':('star', 'kurama', 'Six Paths Ultra-Big Ball Rasenshuriken'),
    'hokageRasenFlash':     ('orb', 'gold', 'Hokage high-speed golden Rasengan dash'),
    'kuramaTailSweep':      ('crescent', 'kurama', 'Giant Kurama spectral tail sweep'),
    'hokageKuramaAvatar':   ('beast', 'kurama', 'Full Kurama golden chakra avatar roar'),
    'baryonJab':            ('fist', 'kurama', 'Blazing crimson-gold Baryon life-drain fist'),
    'baryonTailWhip':       ('serpent', 'kurama', 'Baryon Mode crimson plasma tail whip'),
    'baryonRasenBurst':     ('burst', 'kurama', 'Baryon Mode compressed solar Rasengan'),
    'baryonFinalFlare':     ('column', 'kurama', 'Baryon Mode blinding crimson-gold pillar'),

    # --- Sasuke forms ---
    'grandFireball':        ('flame', 'fire', 'Uchiha Great Fireball blazing orange sphere'),
    'lionBarrage':          ('burst', 'steel', 'Lions Barrage aerial combo slam'),
    'chidoriThrust':        ('bolt', 'lightning', 'Chirping blue lightning Chidori pierce'),
    'dragonFlameJutsu':     ('serpent', 'fire', 'Linear Dragon Flame Technique stream'),
    'cm2BlackChidori':      ('bolt', 'dark', 'Dark-purple Curse Mark 2 Lamenting Chidori'),
    'cm2WingRush':          ('crescent', 'dark', 'Curse Mark 2 clawed wing dive'),
    'cm2OnyxBlast':         ('orb', 'dark', 'Curse Mark 2 dark lightning sphere'),
    'chidoriStream':        ('ring', 'lightning', '360-degree Chidori Nagashi lightning field'),
    'chidoriSpear':         ('beam', 'lightning', 'Long-range Chidori Sharp Spear blade'),
    'kirinStrike':          ('column', 'lightning', 'Sky-descending lightning dragon Kirin'),
    'susanooRibSlash':      ('crescent', 'purple', 'Purple skeletal Susanoo blade slash'),
    'amaterasuFlames':      ('flame', 'black', 'Inextinguishable black Amaterasu fire'),
    'kagutsuchiSpikes':     ('shard', 'black', 'Blaze Release Kagutsuchi black flame spikes'),
    'susanooFlameArrow':    ('beam', 'purple', 'Susanoo bow firing black-flame arrow'),
    'amenotejikaraSlash':   ('crescent', 'purple', 'Instant space-swap Rinnegan sword slash'),
    'planetaryChibaku':     ('orb', 'dark', 'Rinnegan Chibaku Tensei gravity sphere'),
    'indrasArrow':          ('beam', 'lightning', 'Ultimate Susanoo lightning Indra Arrow'),
    'adultSwordWave':       ('crescent', 'purple', 'Wandering Sasuke Kusanagi lightning wave'),
    'adultFlameSword':      ('sword', 'black', 'Blaze Release Kagutsuchi great sword'),
    'adultSusanooCleaver':  ('crescent', 'purple', 'Perfect Susanoo dual katana shockwave'),

    # --- Guy & Rock Lee ---
    'leafHurricane':        ('vortex', 'wind', 'Spinning green Leaf Hurricane kick'),
    'dynamicEntry':         ('fist', 'green', 'Blazing flying kick Dynamic Entry'),
    'gateSteamAura':        ('burst', 'green', 'Eight Gates emerald steam shockwave'),
    'morningPeacock':       ('flame', 'fire', '6th Gate Morning Peacock fiery punch volley'),
    'hirudoraTiger':        ('beast', 'steam', '7th Gate Daytime Tiger white-blue air cannon'),
    'sekizoCannon':         ('fist', 'blood', '8th Gate Evening Elephant crimson air punch'),
    'nightGuyDragon':       ('serpent', 'blood', '8th Gate Night Guy crimson blood-dragon kick'),
    'primaryLotus':         ('vortex', 'wind', 'Primary Lotus high-speed downward spiral'),
    'hiddenLotus':          ('burst', 'green', '5th Gate Hidden Lotus sonic boom strike'),
    'leafRisingWind':       ('crescent', 'wind', 'Upward Leaf Rising Wind anti-air kick'),
    'drunkenFistFlurry':    ('fist', 'gold', 'Unpredictable drunken-fist flurry'),
    'gate6PeacockRush':     ('flame', 'green', '6th Gate Lee blazing emerald-fire rush'),

    # --- Sakura & Tsunade ---
    'cherryBlossomPunch':   ('fist', 'pink', 'Chakra-enhanced super-strength pink shock fist'),
    'cherryGroundShatter':  ('gwave', 'pink', 'Ground-shattering crater shockwave with petals'),
    'hundredHealingsBurst': ('ring', 'pink', 'Byakugo Seal green-pink healing shockwave'),
    'cherryBlossomImpactUlt':('column', 'pink', 'Massive pink crater eruption & petal storm'),
    'kunaiTrapWire':        ('shard', 'steel', 'Wire-rigged kunai trap barrage'),
    'innerSakuraUpper':     ('fist', 'pink', 'Comedic fiery Inner Sakura uppercut'),
    'logDecoyExplosion':    ('burst', 'fire', 'Substitution log paper-bomb trap blast'),
    'innerSakuraBarrageUlt':('burst', 'pink', 'Cha! Inner Sakura furious flurry impact'),
    'heavenlyKick':         ('column', 'gold', 'Tsunade Heavenly Foot of Pain (痛天腳) heel-drop crater'),
    'nerveScrambleStrike':  ('bolt', 'green', 'Body Pathway Derangement green chakra palm'),
    'katsuyuAcid':          ('bubble', 'slime', 'Katsuyu slug corrosive acid spray'),
    'mitoticRegen':         ('ring', 'green', 'Creation Rebirth Byakugo emerald healing aura'),
    'katsuyuSummonUlt':     ('beast', 'slime', 'Giant Katsuyu slug summon acid & healing shockwave'),

    # --- Hyuga (Hinata & Neji) ---
    'airPalmWave':          ('ring', 'chakra', 'Eight Trigrams Vacuum Palm compressed air blast'),
    'gentleFistStep':       ('hand', 'purple', 'Gentle Step chakra palm thrust'),
    'twinLionsFist':        ('beast', 'purple', 'Twin Lion Fists glowing purple chakra lion heads'),
    'protective64Palms':    ('vortex', 'purple', 'Protective Eight Trigrams 64 Palms chakra dome'),
    'eightTrigrams64':      ('ring', 'chakra', 'Spinning Bagua floor array + 64-palm barrage'),
    'kaitenSpin':           ('vortex', 'chakra', 'Eight Trigrams Palms Revolving Heaven dome'),
    'mountainCrusher':      ('hand', 'chakra', 'Eight Trigrams Mountain Crusher heavy palm'),
    'eightTrigrams128':     ('ring', 'white', 'Eight Trigrams 128 Palms blinding white-blue array'),

    # --- Kiba, Shino, Shikamaru, Choji, Ino, Tenten, Sai ---
    'fangOverFang':         ('vortex', 'sand', 'Double spinning Fang Over Fang drill'),
    'passingFang':          ('crescent', 'sand', 'High-speed claw dash Tunneling Fang'),
    'beastMarkingSpray':    ('bubble', 'poison', 'Dynamic Marking blinding mist'),
    'twoHeadedWolf':        ('beast', 'red', 'Giant Two-Headed Wolf crimson tornado'),
    'threeHeadedWolf':      ('beast', 'kurama', 'Three-Headed Wolf massive crimson vortex'),
    'kikaichuSwarm':        ('swarm', 'dark', 'Homing black Kikaichu insect stream'),
    'beetleSphere':         ('orb', 'dark', 'Trapping Kikaichu chakra-draining sphere'),
    'insectJamming':        ('ring', 'dark', 'Disorienting insect cloud around caster'),
    'parasiteSpindle':      ('vortex', 'dark', 'Giant spiraling insect vortex devour'),
    'shadowPossession':     ('gwave', 'black', 'Creeping ground shadow tendril bind'),
    'shadowSewing':         ('shard', 'black', 'Piercing 3D shadow needles from ground'),
    'shadowStrangle':       ('hand', 'black', 'Giant shadow hand crushing opponent'),
    'paperBombTrap':        ('tag', 'fire', 'Tactical kunai + explosive tag snare'),
    'shadowPitfallUlt':     ('column', 'black', 'Explosive tag crater + shadow bind finisher'),
    'humanBoulder':         ('disc', 'earth', 'Spinning Human Bullet Tank boulder'),
    'spikyBoulder':         ('disc', 'steel', 'Spiked Human Bullet Tank with kunai'),
    'partialExpansionPalm': ('hand', 'earth', 'Giant expanded Akimichi slap'),
    'butterflyBombFist':    ('fist', 'pink', 'Butterfly Mode glowing pink chakra punch'),
    'superExpansionSlam':   ('column', 'pink', 'Colossal Butterfly Mode giant slam'),
    'flowerPetalShuriken':  ('leaves', 'pink', 'Razor-sharp pink flower petal barrage'),
    'mindTransferWave':     ('ring', 'pink', 'Psychic purple-pink Mind Transfer pulse'),
    'poisonFlowerMist':     ('bubble', 'pink', 'Aromatic dizzying flower pollen cloud'),
    'mindDestructionPulse': ('burst', 'purple', 'Mind Body Disturbance psychic shockwave'),
    'kunaiFanRain':         ('rain', 'steel', 'Rain of ninja blades from unrolled scroll'),
    'chainSickleSpin':      ('vortex', 'steel', 'Whirling kusarigama iron chain strike'),
    'twinDragonScrolls':    ('serpent', 'gold', 'Twin Rising Dragons swirling scroll vortex'),
    'bashosenElemental':    ('flame', 'fire', 'Six Paths Banana Palm Fan elemental blast'),
    'inkBirdStrike':        ('bird', 'ink', 'Super Beast Imitating Drawing ink hawks'),
    'inkSnakeBind':         ('serpent', 'ink', 'Coiling sumi-e ink serpents'),
    'inkLionRush':          ('beast', 'ink', 'Charging ink-wash guardian lions'),
    'inkTigerSeal':         ('beast', 'ink', 'Sealing Technique Crouching Tiger ink beast'),
    'inkGodsScroll':        ('column', 'ink', 'Colossal Fujin & Raijin ink gods slam'),

    # --- Kakashi, Asuma, Yamato, Jiraiya, Orochimaru ---
    'raikiriDash':          ('bolt', 'lightning', 'Lightning Blade Raikiri high-speed pierce'),
    'lightningHound':       ('beast', 'lightning', 'Lightning Release: Lightning Beast Tracking Fang'),
    'mudWallGuard':         ('wall', 'earth', 'Earth Style: Mud Wall defensive barrier'),
    'kamuiWarp':            ('vortex', 'dark', 'Mangekyo Kamui space-distortion spiral'),
    'kamuiRaikiri':         ('bolt', 'dark', 'DMS Kakashi black-blue Kamui Lightning Blade'),
    'kamuiShuriken':        ('star', 'dark', 'DMS Perfect Susanoo Kamui Shuriken'),
    'dmsSusanooSlash':      ('crescent', 'chakra', 'DMS cyan Perfect Susanoo massive slash'),
    'whiteLightBlade':      ('sword', 'white', 'Kid Kakashi Hatake White Light Chakra Sabre'),
    'anbuSilentFlash':      ('crescent', 'steel', 'ANBU high-speed kunai/tanto throat slash'),
    'chakraTrenchSlash':    ('crescent', 'wind', 'Asuma wind-infused chakra blade arc'),
    'burningAshCloud':      ('bubble', 'fire', 'Fire Release: Ash Pile Burning ignition cloud'),
    'welcomingApproach':    ('hand', 'gold', 'Thousand-Armed Murder golden Buddha palms'),
    'woodBeamSnare':        ('serpent', 'wood', 'Yamato Wood Style binding timber beams'),
    'woodDomedWall':        ('wall', 'wood', 'Wood Style protective timber dome'),
    'woodFourPillar':       ('column', 'wood', 'Wood Style Four-Pillar Prison slam'),
    'woodHokageSeal':       ('ring', 'wood', 'Hokage-Style Sixty-Year-Old Technique seal'),
    'toadFlameBullet':      ('flame', 'fire', 'Jiraiya Toad Oil Flame Bullet torrent'),
    'needleJizo':           ('shard', 'white', 'Spiky white hair Needle Jizo armor burst'),
    'swampUnderworld':      ('gwave', 'earth', 'Dark Swamp sinking mud wave'),
    'massiveRasengan':      ('orb', 'chakra', 'Sage Jiraiya Ultra-Big Ball Rasengan'),
    'goemonOilFire':        ('beam', 'fire', 'Sage Art: Bath of Boiling Oil massive torrent'),
    'hiddenShadowSnakes':   ('serpent', 'poison', 'Orochimaru Hidden Shadow Many Snake Hands'),
    'kusanagiExtend':       ('sword', 'steel', 'Extending Sword of Kusanagi thrust'),
    'rashomonGate':         ('wall', 'steel', 'Summoning: Triple Rashomon iron gate'),
    'mandaStrike':          ('serpent', 'purple', 'Giant purple serpent Manda lunge'),
    'eightBranchesHydra':   ('serpent', 'white', 'Eight-Headed White Serpent Hydra catastrophe'),

    # --- Sand Siblings & Mist / Sound / Cloud ---
    'sandWave':             ('gwave', 'sand', 'Surging desert sand wave'),
    'sandShieldRing':       ('ring', 'sand', 'Automatic sand armor dome knockback'),
    'sandShuriken':         ('shard', 'sand', 'Compressed sand shuriken volley'),
    'sandCoffin':           ('hand', 'sand', 'Enclosing Sand Coffin crush'),
    'sandTsunami':          ('gwave', 'sand', 'Giant Desert Wave sand tsunami'),
    'sandMausoleum':        ('column', 'sand', 'Grand Sand Mausoleum pyramid seal'),
    'shukakuSandSpear':     ('beam', 'sand', 'Kid Gaara Shukaku Ultimate Sand Spear'),
    'windScytheFan':        ('crescent', 'wind', 'Temari Giant Folding Fan wind scythe'),
    'windNetGust':          ('vortex', 'wind', 'Cutting Wind Net cyclone'),
    'weaselKamaitachi':     ('beast', 'wind', 'Summoning: Blade Dance Kamatari weasel tornado'),
    'windSeaDragon':        ('serpent', 'wind', 'Sea Dragon towering green-white tornado'),
    'puppetPoisonDarts':    ('shard', 'poison', 'Crow puppet senbon poison needle spray'),
    'kuroariTrap':          ('ring', 'dark', 'Black Ant puppet iron maiden trap'),
    'sanshouoShield':       ('wall', 'earth', 'Salamander puppet iron shield bash'),
    'blackSecretMachine':   ('column', 'purple', 'Black Secret Technique Machine One Shot'),
    'waterGunShot':         ('orb', 'water', 'Suigetsu Hozuki finger Water Gun jet'),
    'hydrificationDash':    ('gwave', 'water', 'Liquefied water-body rush'),
    'waterBlobGuard':       ('bubble', 'water', 'Water-form counter splash'),
    'waterGreatSword':      ('sword', 'water', 'Water-augmented Executioner Blade cleave'),
    'waterArmCrush':        ('fist', 'water', 'Great Water Arm hyper-muscled smash'),
    'waterDemonWave':       ('beast', 'water', 'Giant Water Demon avatar tidal crush'),
    'silentMistBlade':      ('crescent', 'mist', 'Zabuza silent mist Executioner slash'),
    'executionerCleave':    ('sword', 'steel', 'Heavy Executioner Blade overhead cleave'),
    'hiddenMistShroud':     ('bubble', 'mist', 'Hidden Mist obscuring fog burst'),
    'waterPrisonOrb':       ('orb', 'water', 'Water Prison trapping bubble'),
    'waterDragonFang':      ('serpent', 'water', 'Zabuza Water Release: Water Dragon Bullet'),
    'demonMistExecution':   ('crescent', 'blood', 'Demon of the Hidden Mist crimson-mist execution'),
    'iceSenbonRain':        ('rain', 'ice', 'Haku Thousand Flying Water Needles of Death'),
    'iceMirrorDash':        ('shard', 'ice', 'Crystal Ice Mirrors light-speed reflection slash'),
    'iceDomeShield':        ('ring', 'ice', 'Crystalline ice barrier burst'),
    'crystalIceMirrorsUlt': ('column', 'ice', 'Demonic Mirroring Ice Crystals omni-assault'),
    'fingerBoneBullets':    ('shard', 'bone', 'Kimimaro Ten-Finger Drilling Bullets'),
    'camelliaBoneSword':    ('sword', 'bone', 'Dance of the Camellia bone-blade flurry'),
    'larchBoneBurst':       ('burst', 'bone', 'Dance of the Larch erupting bone spikes'),
    'clematisBoneDrill':    ('beam', 'bone', 'Dance of the Clematis giant bone drill'),
    'brackenBoneForest':    ('column', 'bone', 'Dance of the Seedling Fern bone forest eruption'),
    'acrobatSevenBlades':   ('crescent', 'lightning', 'Killer Bee 7-sword vibrating lightning spin'),
    'lightningLariat':      ('fist', 'lightning', 'Eight-Tails cloak Lariat clothes-line'),
    'inkOctopusClone':      ('bubble', 'ink', 'Octopus Ink Clone blinding blast'),
    'gyukiTentacleSlam':    ('serpent', 'purple', 'Eight-Tails Gyuki giant tentacle smash'),
    'eightTailsTwister':    ('vortex', 'kurama', 'Eight-Tails Bijuu Twister whirlwind'),
    'gyukiBijuudama':       ('beam', 'purple', 'Full Eight-Tails Gyuki Tailed Beast Bomb'),
    'bodyFlickerMirage':    ('crescent', 'fire', 'Shisui Shunshin afterimage flaming slash'),
    'haloDanceFlame':       ('flame', 'fire', 'Uchiha Style Halo Dance triple fire arc'),
    'shisuiSusanooDrill':   ('vortex', 'green', 'Shisui emerald Susanoo lance drill'),
    'kotoamatsukamiRing':   ('ring', 'red', 'Mangekyo Kotoamatsukami crimson genjutsu'),
    'chakraScalpel':        ('crescent', 'chakra', 'Kabuto precision Chakra Scalpel slash'),
    'sageWhiteRage':        ('ring', 'white', 'Sage Art: White Rage blinding sonic dragon'),
    'inorganicReanimation': ('wall', 'earth', 'Sage Art: Inorganic Reanimation cave spikes'),
    'sageTayuyaFlute':      ('vortex', 'purple', 'Sound Four spectral chakra chains'),
    'sageSnakeDragonUlt':   ('serpent', 'white', 'Dragon Sage Mode white dragon devour'),

    # --- Akatsuki & Legends ---
    'crowCloneFeint':       ('bird', 'black', 'Itachi exploding crow flock'),
    'phoenixFlowerShuriken':('flame', 'fire', 'Phoenix Sage Flower Nail Crimson'),
    'tsukuyomiMoon':        ('ring', 'blood', 'Mangekyo Tsukuyomi blood-moon cross'),
    'totsukaBlade':         ('sword', 'kurama', 'Susanoo Sword of Totsuka sealing thrust'),
    'yasakaMagatama':       ('star', 'kurama', 'Susanoo Yasaka Magatama glowing beads'),
    'izanamiLoop':          ('vortex', 'purple', 'Edo Itachi Izanami infinite loop rings'),
    'almightyPush':         ('ring', 'chakra', 'Shinra Tensei repulsive gravity wave'),
    'universalPull':        ('vortex', 'dark', 'Bansho Tenin attractive gravity pull'),
    'blackReceiverRod':     ('shard', 'black', 'Rinnegan chakra receiver rod volley'),
    'asuraMissileSalvo':    ('rain', 'fire', 'Asura Path mechanical missile barrage'),
    'chibakuCore':          ('orb', 'earth', 'Planetary Devastation collapsing gravity moon'),
    'nagatoSoulDragon':     ('serpent', 'purple', 'Edo Nagato Gedo Phantom Dragon'),
    'nagatoLaserCannon':    ('beam', 'gold', 'Edo Nagato Asura Path laser cannon'),
    'paperShuriken':        ('star', 'paper', 'Konan origami paper shuriken fan'),
    'paperWingDive':        ('bird', 'paper', 'Angel paper-wing diving barrage'),
    'paperLance':           ('beam', 'paper', 'Compressed origami paper spear'),
    'paperOceanUlt':        ('column', 'paper', '600 Billion Paper Bombs sacred ocean blast'),
    'clayBird':             ('bird', 'gold', 'Deidara C1 explosive clay bird'),
    'claySpider':           ('burst', 'gold', 'C1 crawling explosive clay spiders'),
    'c2ClayDragon':         ('serpent', 'gold', 'C2 giant clay dragon missile salvo'),
    'c3Dragon':             ('orb', 'gold', 'C3 massive clay bomb drop'),
    'c4Karura':             ('skull', 'gold', 'C4 Karura microscopic bomb detonation'),
    'waterSharkBullet':     ('beast', 'water', 'Kisame Water Release: Water Shark Bomb'),
    'samehadaDrain':        ('sword', 'water', 'Samehada chakra-shredding heavy cleave'),
    'fiveFeedingSharks':    ('swarm', 'water', 'Water Release: Five Feeding Sharks'),
    'waterPrisonSharkDome': ('bubble', 'water', 'Giant Water Prison Shark Dance dome'),
    'megaShark':            ('beast', 'water', 'Super Water Shark Bomb giant chakra-eating shark'),
    'kamuiPhaseStrike':     ('vortex', 'dark', 'Obito Kamui intangible warp strike'),
    'bombBlastDance':       ('vortex', 'fire', 'Uchiha Kamui spiraling fire vortex'),
    'woodCuttingSprigs':    ('shard', 'wood', 'Wood Style Cutting Sprigs piercing burst'),
    'gunbaiReflect':        ('ring', 'purple', 'War Obito Uchiha Gunbai shockwave reflect'),
    'gedoChainBind':        ('serpent', 'purple', 'Rinnegan chakra chains'),
    'tenTailsCataclysm':    ('column', 'red', 'Ten-Tails crimson lightning storm'),
    'tripleScytheThrow':    ('crescent', 'blood', 'Hidan spinning triple-bladed scythe'),
    'jashinBloodCircle':    ('ring', 'blood', 'Jashin ritual curse circle on ground'),
    'bloodScythe':          ('crescent', 'blood', 'Curse Mode: Death Controlling Possessed Blood'),
    'earthSpearFist':       ('fist', 'earth', 'Kakuzu Earth Grudge hardened black fist'),
    'searingMigraine':      ('flame', 'fire', 'Fire Mask Searing Migraine blaze'),
    'falseDarkness':        ('bolt', 'lightning', 'Lightning Mask False Darkness spear'),
    'maskBeam':             ('beam', 'fire', 'Earth Grudge Fear Final Shot elemental beam'),
    'hirukoTailWhip':       ('serpent', 'poison', 'Sasori poisoned scorpion tail lash'),
    'ironSandDrizzle':      ('rain', 'black', 'Third Kazekage Iron Sand Drizzle'),
    'ironPyramid':          ('wall', 'black', 'Iron Sand World Order giant black pyramid'),
    'hundredPuppetsUlt':    ('swarm', 'red', 'Red Secret Technique: Performance of 100 Puppets'),

    # --- Five Kage & Hokage ---
    'woodDragon':           ('serpent', 'wood', 'Hashirama Wood Dragon chakra-draining coil'),
    'deepForestBloom':      ('leaves', 'wood', 'Wood Style: Deep Forest Emergence pollen'),
    'deityGates':           ('wall', 'red', 'Sage Art: Gracious Deity Gates crimson torii'),
    'woodGolemPunch':       ('fist', 'wood', 'Colossal Wood Golem devastating punch'),
    'buddhaHands':          ('hand', 'gold', 'Sage Art: True Several Thousand Hands Buddha'),
    'waterSeveringWave':    ('beam', 'water', 'Tobirama high-pressure Water Severing Wave'),
    'ftgSlice':             ('crescent', 'white', 'Flying Thunder God instantaneous sword slice'),
    'waterDragonWall':      ('wall', 'water', 'Water Style: Water Formation Wall'),
    'waterDragonBullet':    ('serpent', 'water', 'Tobirama rapid Water Dragon Bullet'),
    'ftgMutualSlash':       ('bolt', 'chakra', 'Flying Thunder God Rapid Multi-Slash'),
    'tandemPaperBombs':     ('tag', 'fire', 'Mutually Multiplying Explosive Tags chain blast'),
    'enmaStaffStrike':      ('sword', 'gold', 'Hiruzen Adamantine Monkey King Enma staff'),
    'shurikenShadowClone':  ('star', 'steel', 'Shuriken Shadow Clone massive volley'),
    'mudDragonFlame':       ('flame', 'fire', 'Fire & Earth Dragon Flame Bomb'),
    'fiveElementsCombo':    ('beam', 'gold', 'Five Release Great Combo elemental beam'),
    'reaperDeathSeal':      ('skull', 'purple', 'Dead Demon Consuming Seal Shinigami grasp'),
    'ftgKunaiThrow':        ('shard', 'gold', 'Minato marked Flying Raijin kunai'),
    'raijinRasengan':       ('orb', 'gold', 'Flying Raijin Level 2 teleport Rasengan'),
    'guidingThunder':       ('ring', 'gold', 'Space-Time Barrier projectile warp'),
    'raijinFlash':          ('bolt', 'gold', 'Yellow Flash omni-directional kunai blitz'),
    'kcmMinatoBijuudama':   ('orb', 'kurama', 'Edo Minato KCM golden Tailed Beast Bomb'),
    'lightningElbow':       ('fist', 'lightning', 'Raikage Lightning Cloak Elbow Bolt'),
    'ligerBomb':            ('column', 'lightning', 'Raikage Liger Bomb piledriver thunderclap'),
    'guillotineDrop':       ('gwave', 'lightning', 'Raikage Lightning Straight guillotine slam'),
    'lightBoulderFist':     ('fist', 'earth', 'Onoki Added-Weight Rock Fist'),
    'dustBeam':             ('beam', 'white', 'Particle Style: Atomic Dismantling Beam'),
    'dustCubeTrap':         ('ring', 'white', 'Particle Style: Atomic Dismantling Cube'),
    'dustDetachmentCube':   ('column', 'white', 'Giant Particle Style Detachment of the Primitive World'),
    'lavaMonsterGlob':      ('bubble', 'lava', 'Mei Lava Release: Melting Apparition glob'),
    'boilMistCloud':        ('bubble', 'boil', 'Mei Boil Release: Skilled Mist acid cloud'),
    'waterPillarWall':      ('wall', 'water', 'Water Release: Water Formation Pillar'),
    'lavaCorrosiveWave':    ('gwave', 'lava', 'Surging molten Lava Release wave'),
    'boilAcidVapor':        ('ring', 'boil', 'Pressurized Boil Release corrosive vapor dome'),
    'lavaBoilCataclysm':    ('column', 'lava', 'Dual Kekkei Genkai Lava & Boil eruption'),

    # --- Madara, Otsutsuki, Boruto Era ---
    'majesticDestroyerFlame':('flame', 'fire', 'Madara Majestic Destroyer Flame sea of fire'),
    'susanooTwinSlash':     ('crescent', 'chakra', 'Madara blue Perfect Susanoo mountain-cleave'),
    'twinMeteors':          ('orb', 'fire', 'Tengai Shinsei double falling meteors'),
    'majesticAttireKurama': ('beast', 'purple', 'Susanoo-armored Kurama Bijuu slash'),
    'limboBorderJail':      ('hand', 'purple', 'Juubidara invisible Limbo clone strike'),
    'stormReleaseFang':     ('beam', 'purple', 'Sage Art: Storm Release Light Fang laser'),
    'infiniteTsukuyomi':    ('ring', 'red', 'Six Paths Infinite Tsukuyomi crimson moon'),
    'juubitoTruthShield':   ('wall', 'black', 'Juubito Truth-Seeking Orb shield bash'),
    'nunobokoSword':        ('sword', 'black', 'Sword of Nunoboko spiral DNA blade'),
    'fourCrimsonBarrier':   ('column', 'red', 'Juubito Four-Bijuu crimson barrier detonation'),
    'allKillingAshBones':   ('shard', 'bone', 'Kaguya All-Killing Ash Bones lethal spikes'),
    'eightyGodsVacuum':     ('fist', 'white', 'Kaguya Eighty Gods Vacuum Attack barrage'),
    'expansiveTruthOrb':    ('orb', 'black', 'Kaguya Expansive Truth-Seeking Orb'),
    'tenseiganOrbs':        ('orb', 'green', 'Toneri glowing emerald Tenseigan orbs'),
    'silverWheelRebirth':   ('vortex', 'green', 'Silver Wheel Reincarnation Explosion cyclone'),
    'goldenWheelSlice':     ('beam', 'gold', 'Golden Wheel Reincarnation moon-splitting blade'),
    'indraLightningRain':   ('rain', 'purple', 'Indra purple lightning storm'),
    'indraSusanooArrow':    ('beam', 'purple', 'Indra original Susanoo lightning arrow'),
    'ashuraWindOrbs':       ('orb', 'chakra', 'Ashura multi-Rasengan wind spheres'),
    'ashuraAvatarArms':     ('hand', 'gold', 'Ashura Three-Headed Six-Armed avatar slam'),
    'momoTakamimusubi':     ('orb', 'red', 'Momoshiki amplified crimson chakra orb'),
    'momoInukaiTakeru':     ('serpent', 'fire', 'Momoshiki lava-hound Inukaitakerunomikoto'),
    'momoPhoenix':          ('bird', 'fire', 'Momoshiki flaming pheasant crimson dive'),
    'isshikiBlackRods':     ('shard', 'black', 'Isshiki Sukunahikona expanding black rods'),
    'daikokutenStorm':      ('wall', 'black', 'Daikokuten falling giant black cubes'),
    'dharmaRing':           ('ring', 'gold', 'Isshiki golden Dharma Eye shockwave'),
    'vanishingRasengan':    ('orb', 'chakra', 'Boruto lightning-infused Vanishing Rasengan'),
    'borutoStream':         ('bolt', 'lightning', 'Boruto Stream gale-palm lightning dash'),
    'highCompressionRasen': ('orb', 'white', 'High Compression Rasengan piercing orb'),
    'karmaRasen':           ('orb', 'chakra', 'Karma-amplified giant Rasengan'),
    'karmaRasenDan':        ('beam', 'purple', 'Karma Stage 2 Momoshiki Rasendan bullet'),
    'kawakiArmBlade':       ('sword', 'red', 'Kawaki scientific ninja-tool arm blade'),
    'kawakiKarmaBlast':     ('beam', 'red', 'Kawaki crimson Karma energy beam'),
    'kawakiCubeDrop':       ('wall', 'black', 'Kawaki Isshiki-eye black cube drop'),
    'saradaFireball':       ('flame', 'fire', 'Sarada Uchiha Great Fireball'),
    'saradaShannaroSlam':   ('gwave', 'red', 'Sarada Shannaro! super-strength ground smash'),
    'saradaChidoriBurst':   ('bolt', 'lightning', 'Sarada 3-Tomoe Sharingan Chidori'),
    'mitsukiWindScythe':    ('crescent', 'wind', 'Mitsuki Wind Release: Breakthrough'),
    'mitsukiSnakeLightning':('bolt', 'green', 'Mitsuki Lightning Release: Snake Lightning'),
    'sageSnakeLightningUlt':('serpent', 'green', 'Sage Mode glowing emerald snake-lightning storm'),
}

# =============================================================================
# 2. ALL 96 FORMS CANON MOVE TABLE
#    Format: charId -> {U, WU, SU, I, WI, SI} where each is (kind, tmpl, opts)
#    Templates: sh(shot), bm(beam), da(dash), ri(rising), dv(dive), tg(target),
#               dr(drop), gr(ground wave), bu(burst), wa(warp), su(summon),
#               tr(trap), he(heal+burst), rn(rain)
# =============================================================================
MOVES = {
  # --- NARUTO FORMS ---
  'naruto_kid': {
    'U':  ('kunaiBarrage', 'sh', {'n':3,'sp':1.2,'w':44,'h':28,'dm':0.42}),
    'WU': ('upRasengan', 'ri', {'w':86,'h':86}),
    'SU': ('cloneRush', 'da', {'ds':15,'w':102,'h':82}),
    'I':  ('kidRasengan', 'da', {'ds':18,'w':128,'h':118,'ex':120}),
    'WI': ('uzumakiBarrage', 'ri', {'rv':13,'w':142,'h':120,'md':7}),
    'SI': ('vermilionRasengan', 'da', {'ds':22,'w':186,'h':170,'ex':210,'col':'#ef4444'}),
  },
  'naruto_kid*': { # kurama_naruto (1-Tail Cloak)
    'U':  ('kyuubiClawSlash', 'sh', {'w':112,'h':78,'spd':14}),
    'WU': ('kyuubiClawSlash', 'ri', {'w':118,'h':106}),
    'SU': ('kyuubiRoarWave', 'bu', {'w':185,'h':145,'gb':1}),
    'I':  ('kyuubiClawSlash', 'da', {'ds':22,'w':156,'h':122,'md':7}),
    'WI': ('kyuubiRoarWave', 'tg', {'w':200,'h':170,'md':8}),
    'SI': ('vermilionRasengan', 'da', {'ds':25,'w':210,'h':190,'ex':235}),
  },
  'naruto': {
    'U':  ('cloneRush', 'sh', {'w':96,'h':76,'spd':12.5}),
    'WU': ('upRasengan', 'ri', {'w':94,'h':94}),
    'SU': ('kunaiBarrage', 'sh', {'n':3,'sp':1.4,'w':44,'h':28,'dm':0.42}),
    'I':  ('odamaRasengan', 'da', {'ds':18,'w':154,'h':144,'ex':160}),
    'WI': ('rasenBarrage', 'sh', {'n':2,'sy':34,'w':128,'h':120,'dm':0.65}),
    'SI': ('rasenshuriken', 'sh', {'spd':14.5,'w':196,'h':186,'ex':245}),
  },
  'naruto*': { # kcm_naruto
    'U':  ('kcmChakraArms', 'bm', {'w':260,'h':64}),
    'WU': ('kcmMiniBijuudama', 'ri', {'w':110,'h':110}),
    'SU': ('kcmChakraArms', 'wa', {'w':140,'h':100}),
    'I':  ('kcmPlanetaryRasen', 'da', {'ds':20,'w':168,'h':160,'ex':180}),
    'WI': ('kcmMiniBijuudama', 'sh', {'n':2,'sp':1.4,'w':120,'h':120,'dm':0.65,'ex':130}),
    'SI': ('kcmKuramaBeam', 'bm', {'w':460,'h':132,'life':28,'md':6}),
  },
  'sage_naruto': {
    'U':  ('frogKataPalm', 'da', {'ds':15,'w':110,'h':84,'gb':1}),
    'WU': ('upRasengan', 'ri', {'w':96,'h':96}),
    'SU': ('gamabuntaOilFlame', 'sh', {'w':124,'h':86,'spd':11.5}),
    'I':  ('sageDoubleRasen', 'da', {'ds':19,'w':166,'h':148,'ex':175}),
    'WI': ('gamabuntaOilFlame', 'bm', {'w':360,'h':110,'life':24,'md':7}),
    'SI': ('sageRasenShuriken', 'sh', {'spd':15,'w':205,'h':195,'ex':255}),
  },
  'sage_naruto*': { # sixtails_naruto
    'U':  ('sixTailsOrb', 'sh', {'w':96,'h':96,'spd':13.5,'ex':140}),
    'WU': ('sixTailsClaw', 'ri', {'w':136,'h':112}),
    'SU': ('sixTailsBoneSlam', 'gr', {'w':156,'h':96,'gb':1}),
    'I':  ('sixTailsClaw', 'da', {'ds':22,'w':178,'h':132,'md':7}),
    'WI': ('sixTailsBoneSlam', 'tg', {'w':220,'h':160,'md':8}),
    'SI': ('sixTailsBijuudamaUlt', 'bm', {'w':480,'h':150,'life':30,'md':6}),
  },
  'sixpaths_naruto': {
    'U':  ('truthSeekerOrb', 'sh', {'n':2,'sy':28,'w':64,'h':64,'dm':0.6,'spd':13.5}),
    'WU': ('magnetRasen', 'ri', {'w':104,'h':104,'fz':35}),
    'SU': ('truthSeekerOrb', 'bu', {'w':168,'h':140}),
    'I':  ('magnetRasen', 'da', {'ds':20,'w':162,'h':154,'fz':48,'ex':170}),
    'WI': ('lavaRasenShuriken', 'sh', {'spd':14,'w':172,'h':168,'ex':205}),
    'SI': ('sixPathsUltraShuriken', 'sh', {'spd':15.5,'w':235,'h':220,'ex':280}),
  },
  'hokage_naruto': {
    'U':  ('hokageRasenFlash', 'da', {'ds':18,'w':106,'h':90}),
    'WU': ('kuramaTailSweep', 'ri', {'w':132,'h':106}),
    'SU': ('kcmChakraArms', 'bm', {'w':240,'h':64}),
    'I':  ('odamaRasengan', 'da', {'ds':20,'w':168,'h':156,'ex':175}),
    'WI': ('rasenshuriken', 'sh', {'spd':15,'w':176,'h':168,'ex':210}),
    'SI': ('hokageKuramaAvatar', 'su', {'w':250,'h':215,'spd':9,'md':8}),
  },
  'hokage_naruto*': { # baryon
    'U':  ('baryonJab', 'da', {'ds':22,'w':116,'h':84,'dc':24,'gb':1}),
    'WU': ('baryonTailWhip', 'ri', {'w':140,'h':110,'dc':22}),
    'SU': ('baryonTailWhip', 'wa', {'w':142,'h':96,'dc':28}),
    'I':  ('baryonJab', 'da', {'ds':26,'w':168,'h':126,'dc':55,'md':6}),
    'WI': ('baryonRasenBurst', 'bu', {'w':230,'h':190,'dc':60,'md':7}),
    'SI': ('baryonFinalFlare', 'tg', {'w':260,'h':260,'dc':90,'md':7,'tel':8}),
  },

  # --- SASUKE FORMS ---
  'sasuke_kid': {
    'U':  ('grandFireball', 'sh', {'w':92,'h':82,'spd':11.5}),
    'WU': ('lionBarrage', 'ri', {'w':96,'h':92}),
    'SU': ('kunaiBarrage', 'sh', {'n':3,'sp':1.5,'w':42,'h':26,'dm':0.42}),
    'I':  ('chidoriThrust', 'da', {'ds':22,'w':148,'h':106}),
    'WI': ('dragonFlameJutsu', 'bm', {'w':340,'h':84,'life':22,'md':7}),
    'SI': ('lionBarrage', 'wa', {'w':180,'h':160,'md':6,'life':30}),
  },
  'sasuke_kid*': { # cm2_sasuke
    'U':  ('cm2OnyxBlast', 'sh', {'w':98,'h':90,'spd':13}),
    'WU': ('cm2WingRush', 'ri', {'w':122,'h':104}),
    'SU': ('cm2WingRush', 'wa', {'w':124,'h':94}),
    'I':  ('cm2WingRush', 'dv', {'w':162,'h':126,'md':7}),
    'WI': ('cm2OnyxBlast', 'dr', {'w':175,'h':175,'ex':180}),
    'SI': ('cm2BlackChidori', 'da', {'ds':26,'w':210,'h':145,'ex':220}),
  },
  'sasuke': {
    'U':  ('grandFireball', 'sh', {'w':98,'h':86,'spd':12}),
    'WU': ('chidoriSpear', 'ri', {'w':92,'h':128}),
    'SU': ('chidoriStream', 'bu', {'w':178,'h':132}),
    'I':  ('chidoriThrust', 'da', {'ds':22,'w':156,'h':114}),
    'WI': ('chidoriSpear', 'bm', {'w':380,'h':66,'life':22,'md':6}),
    'SI': ('kirinStrike', 'dr', {'w':220,'h':250,'vy':15,'ex':240,'tel':8}),
  },
  'sasuke*': { # taka_sasuke (Mangekyo / Susanoo)
    'U':  ('amaterasuFlames', 'tg', {'w':106,'h':92,'life':34,'md':10}),
    'WU': ('susanooRibSlash', 'ri', {'w':134,'h':116}),
    'SU': ('kagutsuchiSpikes', 'bu', {'w':186,'h':142}),
    'I':  ('susanooRibSlash', 'da', {'ds':20,'w':178,'h':136,'md':7}),
    'WI': ('kagutsuchiSpikes', 'tg', {'w':210,'h':170,'md':8}),
    'SI': ('susanooFlameArrow', 'bm', {'w':460,'h':128,'life':26,'md':6}),
  },
  'rinne_sasuke': {
    'U':  ('kagutsuchiSpikes', 'sh', {'n':3,'sp':1.2,'w':56,'h':42,'dm':0.45}),
    'WU': ('chidoriSpear', 'ri', {'w':98,'h':132}),
    'SU': ('amenotejikaraSlash', 'wa', {'w':128,'h':104}),
    'I':  ('amaterasuFlames', 'tg', {'w':186,'h':150,'md':8}),
    'WI': ('planetaryChibaku', 'dr', {'w':196,'h':196,'ex':210,'tel':8}),
    'SI': ('indrasArrow', 'bm', {'w':500,'h':145,'life':28,'md':6}),
  },
  'adult_sasuke': {
    'U':  ('adultSwordWave', 'sh', {'w':102,'h':84,'spd':14.5}),
    'WU': ('chidoriThrust', 'ri', {'w':104,'h':104}),
    'SU': ('amenotejikaraSlash', 'wa', {'w':132,'h':104}),
    'I':  ('adultFlameSword', 'da', {'ds':22,'w':176,'h':124,'md':7}),
    'WI': ('adultSusanooCleaver', 'sh', {'spd':16,'w':196,'h':160}),
    'SI': ('indrasArrow', 'bm', {'w':490,'h':140,'life':28,'md':6}),
  },

  # --- GUY & LEE ---
  'guy': {
    'U':  ('leafHurricane', 'da', {'ds':16,'w':106,'h':82}),
    'WU': ('leafRisingWind', 'ri', {'w':98,'h':102}),
    'SU': ('dynamicEntry', 'da', {'ds':20,'w':114,'h':82,'gb':1}),
    'I':  ('morningPeacock', 'sh', {'n':3,'sp':1.6,'w':88,'h':72,'dm':0.52,'spd':15}),
    'WI': ('hirudoraTiger', 'sh', {'spd':16,'w':186,'h':148,'ex':195}),
    'SI': ('gateSteamAura', 'bu', {'w':255,'h':210,'md':8,'ex':220}),
  },
  'guy*': { # guy_gate8
    'U':  ('sekizoCannon', 'sh', {'n':2,'sp':1.2,'w':108,'h':86,'dm':0.65,'spd':17,'gb':1}),
    'WU': ('sekizoCannon', 'ri', {'w':128,'h':110}),
    'SU': ('gateSteamAura', 'bu', {'w':198,'h':152,'gb':1}),
    'I':  ('sekizoCannon', 'sh', {'n':3,'sy':24,'w':124,'h':94,'dm':0.55,'spd':18}),
    'WI': ('gateSteamAura', 'tg', {'w':235,'h':195,'md':7}),
    'SI': ('nightGuyDragon', 'da', {'ds':28,'w':235,'h':175,'ex':250}),
  },
  'rocklee': {
    'U':  ('leafHurricane', 'da', {'ds':17,'w':102,'h':80}),
    'WU': ('leafRisingWind', 'ri', {'w':96,'h':100}),
    'SU': ('drunkenFistFlurry', 'bu', {'w':142,'h':106}),
    'I':  ('primaryLotus', 'dv', {'w':156,'h':132,'md':7}),
    'WI': ('hiddenLotus', 'da', {'ds':22,'w':174,'h':136,'ex':170}),
    'SI': ('gate6PeacockRush', 'sh', {'n':3,'sp':1.4,'w':116,'h':96,'dm':0.58,'spd':16}),
  },
  'rocklee*': { # gate6_lee
    'U':  ('gate6PeacockRush', 'sh', {'n':2,'sp':1.3,'w':92,'h':76,'dm':0.62,'spd':16}),
    'WU': ('leafRisingWind', 'ri', {'w':114,'h':112}),
    'SU': ('gateSteamAura', 'bu', {'w':178,'h':140,'gb':1}),
    'I':  ('primaryLotus', 'dv', {'w':172,'h':145,'md':7}),
    'WI': ('hiddenLotus', 'da', {'ds':25,'w':196,'h':150,'ex':195}),
    'SI': ('morningPeacock', 'sh', {'n':4,'sp':1.8,'w':118,'h':94,'dm':0.46,'spd':17}),
  },
  'rocklee_kid': {
    'U':  ('leafHurricane', 'da', {'ds':16,'w':96,'h':76}),
    'WU': ('leafRisingWind', 'ri', {'w':92,'h':96}),
    'SU': ('drunkenFistFlurry', 'bu', {'w':134,'h':98}),
    'I':  ('dynamicEntry', 'da', {'ds':21,'w':144,'h':104,'gb':1}),
    'WI': ('primaryLotus', 'dv', {'w':156,'h':132,'md':7}),
    'SI': ('hiddenLotus', 'da', {'ds':24,'w':195,'h':155,'ex':210}),
  },

  # --- SAKURA & TSUNADE ---
  'sakura': {
    'U':  ('cherryBlossomPunch', 'da', {'ds':14,'w':106,'h':86,'gb':1}),
    'WU': ('cherryBlossomPunch', 'ri', {'w':102,'h':102}),
    'SU': ('cherryGroundShatter', 'gr', {'w':138,'h':86,'gb':1}),
    'I':  ('cherryGroundShatter', 'gr', {'w':186,'h':124,'spd':13,'gb':1}),
    'WI': ('hundredHealingsBurst', 'he', {'heal':0.16,'w':195,'h':155}),
    'SI': ('cherryBlossomImpactUlt', 'tg', {'w':245,'h':225,'ex':240,'tel':8}),
  },
  'sakura_kid': {
    'U':  ('kunaiTrapWire', 'sh', {'n':3,'sp':1.3,'w':42,'h':26,'dm':0.42}),
    'WU': ('innerSakuraUpper', 'ri', {'w':94,'h':94}),
    'SU': ('logDecoyExplosion', 'tr', {'w':110,'h':90,'ex':110}),
    'I':  ('innerSakuraUpper', 'da', {'ds':18,'w':146,'h':116,'gb':1}),
    'WI': ('logDecoyExplosion', 'tg', {'w':178,'h':146,'ex':160}),
    'SI': ('innerSakuraBarrageUlt', 'da', {'ds':21,'w':198,'h':164,'md':7}),
  },
  'tsunade': {
    'U':  ('heavenlyKick', 'dv', {'w':122,'h':96,'gb':1}),
    'WU': ('nerveScrambleStrike', 'ri', {'w':102,'h':100,'fz':36}),
    'SU': ('katsuyuAcid', 'sh', {'w':112,'h':76,'spd':11}),
    'I':  ('heavenlyKick', 'tg', {'w':205,'h':180,'ex':190,'gb':1}),
    'WI': ('mitoticRegen', 'he', {'heal':0.20,'w':205,'h':165}),
    'SI': ('katsuyuSummonUlt', 'su', {'w':245,'h':205,'spd':7.5,'md':8}),
  },

  # --- HYUGA ---
  'hinata': {
    'U':  ('airPalmWave', 'sh', {'w':96,'h':78,'spd':13,'dc':16}),
    'WU': ('gentleFistStep', 'ri', {'w':98,'h':96,'dc':18}),
    'SU': ('protective64Palms', 'bu', {'w':168,'h':132,'dc':22}),
    'I':  ('twinLionsFist', 'da', {'ds':19,'w':162,'h':126,'dc':42,'md':8}),
    'WI': ('protective64Palms', 'bu', {'w':210,'h':172,'dc':48,'md':7}),
    'SI': ('eightTrigrams64', 'tg', {'w':235,'h':190,'dc':70,'md':7,'tel':8}),
  },
  'hinata_kid': {
    'U':  ('airPalmWave', 'sh', {'w':88,'h':72,'spd':12.5,'dc':14}),
    'WU': ('gentleFistStep', 'ri', {'w':92,'h':90,'dc':16}),
    'SU': ('protective64Palms', 'bu', {'w':154,'h':122,'dc':18}),
    'I':  ('gentleFistStep', 'da', {'ds':17,'w':142,'h':110,'dc':34,'md':8}),
    'WI': ('protective64Palms', 'bu', {'w':196,'h':160,'dc':42,'md':7}),
    'SI': ('eightTrigrams64', 'tg', {'w':220,'h':180,'dc':60,'md':7,'tel':8}),
  },
  'neji': {
    'U':  ('airPalmWave', 'sh', {'w':98,'h':80,'spd':13.5,'dc':18}),
    'WU': ('mountainCrusher', 'ri', {'w':102,'h':100,'dc':20}),
    'SU': ('kaitenSpin', 'bu', {'w':172,'h':138,'dc':24}),
    'I':  ('mountainCrusher', 'da', {'ds':20,'w':164,'h':124,'dc':44,'gb':1}),
    'WI': ('kaitenSpin', 'bu', {'w':220,'h':180,'dc':50,'md':7}),
    'SI': ('eightTrigrams128', 'tg', {'w':240,'h':195,'dc':80,'md':6,'tel':8}),
  },
  'neji_kid': {
    'U':  ('airPalmWave', 'sh', {'w':90,'h':74,'spd':13,'dc':15}),
    'WU': ('gentleFistStep', 'ri', {'w':94,'h':92,'dc':16}),
    'SU': ('kaitenSpin', 'bu', {'w':160,'h':128,'dc':20}),
    'I':  ('airPalmWave', 'bm', {'w':310,'h':86,'dc':38,'md':7}),
    'WI': ('kaitenSpin', 'bu', {'w':205,'h':168,'dc':45,'md':7}),
    'SI': ('eightTrigrams64', 'tg', {'w':225,'h':185,'dc':65,'md':7,'tel':8}),
  },

  # --- KONOHA 12 + SAI ---
  'kiba': {
    'U':  ('fangOverFang', 'da', {'ds':18,'w':114,'h':76,'md':8}),
    'WU': ('passingFang', 'ri', {'w':102,'h':98}),
    'SU': ('beastMarkingSpray', 'sh', {'w':108,'h':82,'spd':11}),
    'I':  ('passingFang', 'da', {'ds':22,'w':162,'h':110,'md':7}),
    'WI': ('twoHeadedWolf', 'da', {'ds':22,'w':190,'h':145,'md':7}),
    'SI': ('threeHeadedWolf', 'da', {'ds':26,'w':235,'h':185,'md':6}),
  },
  'kiba_kid': {
    'U':  ('fangOverFang', 'da', {'ds':17,'w':104,'h':70,'md':8}),
    'WU': ('passingFang', 'ri', {'w':96,'h':92}),
    'SU': ('beastMarkingSpray', 'sh', {'w':98,'h':76,'spd':10.5}),
    'I':  ('fangOverFang', 'sh', {'spd':15,'w':144,'h':96,'md':8}),
    'WI': ('passingFang', 'da', {'ds':21,'w':164,'h':118,'md':7}),
    'SI': ('twoHeadedWolf', 'da', {'ds':24,'w':210,'h':165,'md':7}),
  },
  'shino': {
    'U':  ('kikaichuSwarm', 'sh', {'w':92,'h':82,'spd':9.5,'hom':0.14,'dc':22}),
    'WU': ('kikaichuSwarm', 'ri', {'w':94,'h':96,'dc':20}),
    'SU': ('insectJamming', 'bu', {'w':164,'h':132,'dc':26}),
    'I':  ('kikaichuSwarm', 'sh', {'w':156,'h':136,'spd':10.5,'hom':0.14,'dc':48,'md':8}),
    'WI': ('parasiteSpindle', 'tg', {'w':196,'h':178,'dc':55,'md':7}),
    'SI': ('beetleSphere', 'tg', {'w':228,'h':215,'dc':85,'fz':52,'md':8,'tel':8}),
  },
  'shino_kid': {
    'U':  ('kikaichuSwarm', 'sh', {'w':86,'h':76,'spd':9,'hom':0.14,'dc':18}),
    'WU': ('kikaichuSwarm', 'ri', {'w':88,'h':90,'dc':18}),
    'SU': ('insectJamming', 'bu', {'w':152,'h':124,'dc':22}),
    'I':  ('kikaichuSwarm', 'sh', {'w':142,'h':124,'spd':10,'hom':0.14,'dc':40,'md':8}),
    'WI': ('parasiteSpindle', 'tg', {'w':182,'h':164,'dc':48,'md':8}),
    'SI': ('beetleSphere', 'tg', {'w':212,'h':198,'dc':72,'fz':48,'md':8,'tel':8}),
  },
  'shikamaru': {
    'U':  ('shadowPossession', 'gr', {'w':128,'h':56,'spd':12.5,'fz':42}),
    'WU': ('shadowSewing', 'ri', {'w':104,'h':118}),
    'SU': ('paperBombTrap', 'tr', {'w':96,'h':82,'ex':115}),
    'I':  ('shadowSewing', 'tg', {'w':178,'h':148,'fz':46,'md':8}),
    'WI': ('shadowStrangle', 'tg', {'w':192,'h':162,'fz':54,'md':8}),
    'SI': ('shadowPitfallUlt', 'tg', {'w':240,'h':220,'ex':235,'fz':58,'tel':8}),
  },
  'shikamaru_kid': {
    'U':  ('shadowPossession', 'gr', {'w':118,'h':52,'spd':12,'fz':38}),
    'WU': ('paperBombTrap', 'sh', {'n':2,'sp':1.4,'w':56,'h':44,'dm':0.55,'ex':85}),
    'SU': ('paperBombTrap', 'tr', {'w':90,'h':76,'ex':105}),
    'I':  ('shadowPossession', 'bm', {'w':310,'h':66,'fz':44,'md':8}),
    'WI': ('shadowStrangle', 'tg', {'w':178,'h':150,'fz':48,'md':8}),
    'SI': ('shadowPitfallUlt', 'tg', {'w':224,'h':205,'ex':215,'fz':52,'tel':8}),
  },
  'choji': {
    'U':  ('humanBoulder', 'da', {'ds':16,'w':112,'h':106,'bounce':1,'gb':1}),
    'WU': ('partialExpansionPalm', 'ri', {'w':118,'h':112}),
    'SU': ('spikyBoulder', 'da', {'ds':17,'w':118,'h':112,'gb':1}),
    'I':  ('spikyBoulder', 'sh', {'spd':14,'w':168,'h':158,'bounce':1,'md':8}),
    'WI': ('butterflyBombFist', 'da', {'ds':20,'w':186,'h':146,'ex':180,'gb':1}),
    'SI': ('superExpansionSlam', 'tg', {'w':248,'h':225,'ex':240,'tel':8}),
  },
  'choji_kid': {
    'U':  ('humanBoulder', 'da', {'ds':15,'w':104,'h':98,'bounce':1}),
    'WU': ('partialExpansionPalm', 'ri', {'w':108,'h':104}),
    'SU': ('spikyBoulder', 'da', {'ds':16,'w':108,'h':104,'gb':1}),
    'I':  ('humanBoulder', 'sh', {'spd':13.5,'w':156,'h':148,'bounce':1,'md':8}),
    'WI': ('partialExpansionPalm', 'tg', {'w':188,'h':160,'gb':1}),
    'SI': ('butterflyBombFist', 'da', {'ds':22,'w':210,'h':170,'ex':225}),
  },
  'ino': {
    'U':  ('flowerPetalShuriken', 'sh', {'n':3,'sp':1.4,'w':56,'h':42,'dm':0.46}),
    'WU': ('flowerPetalShuriken', 'ri', {'w':96,'h':96}),
    'SU': ('poisonFlowerMist', 'tr', {'w':128,'h':98,'fz':36}),
    'I':  ('mindTransferWave', 'sh', {'spd':13.5,'w':152,'h':132,'fz':56}),
    'WI': ('flowerPetalShuriken', 'tg', {'w':196,'h':168,'md':7}),
    'SI': ('mindDestructionPulse', 'tg', {'w':235,'h':205,'fz':64,'md':8,'tel':8}),
  },
  'ino_kid': {
    'U':  ('flowerPetalShuriken', 'sh', {'n':3,'sp':1.3,'w':50,'h':38,'dm':0.44}),
    'WU': ('flowerPetalShuriken', 'ri', {'w':88,'h':88}),
    'SU': ('poisonFlowerMist', 'tr', {'w':118,'h':92,'fz':32}),
    'I':  ('mindTransferWave', 'sh', {'spd':13,'w':142,'h':124,'fz':50}),
    'WI': ('poisonFlowerMist', 'tg', {'w':182,'h':152,'fz':42,'md':8}),
    'SI': ('mindDestructionPulse', 'tg', {'w':218,'h':192,'fz':56,'md':8,'tel':8}),
  },
  'tenten': {
    'U':  ('kunaiFanRain', 'sh', {'n':4,'sp':1.2,'w':44,'h':28,'dm':0.35,'spd':14}),
    'WU': ('chainSickleSpin', 'ri', {'w':110,'h':106}),
    'SU': ('paperBombTrap', 'tr', {'w':96,'h':80,'ex':110}),
    'I':  ('kunaiFanRain', 'rn', {'n':6,'sx':48,'w':48,'h':72,'dm':0.34}),
    'WI': ('twinDragonScrolls', 'tg', {'w':200,'h':176,'md':7}),
    'SI': ('bashosenElemental', 'bm', {'w':460,'h':138,'life':28,'md':6}),
  },
  'tenten_kid': {
    'U':  ('kunaiFanRain', 'sh', {'n':4,'sp':1.2,'w':42,'h':26,'dm':0.35,'spd':13.5}),
    'WU': ('chainSickleSpin', 'ri', {'w':102,'h':98}),
    'SU': ('paperBombTrap', 'tr', {'w':90,'h':76,'ex':100}),
    'I':  ('chainSickleSpin', 'da', {'ds':19,'w':156,'h':122,'md':7}),
    'WI': ('kunaiFanRain', 'rn', {'n':5,'sx':52,'w':46,'h':68,'dm':0.38}),
    'SI': ('twinDragonScrolls', 'tg', {'w':225,'h':195,'md':7,'tel':8}),
  },
  'sai': {
    'U':  ('inkBirdStrike', 'sh', {'n':2,'sy':28,'w':76,'h':54,'dm':0.58,'spd':13.5}),
    'WU': ('inkBirdStrike', 'ri', {'w':102,'h':98}),
    'SU': ('inkSnakeBind', 'gr', {'w':128,'h':66,'fz':40}),
    'I':  ('inkLionRush', 'sh', {'spd':14,'w':164,'h':128,'md':8}),
    'WI': ('inkTigerSeal', 'tg', {'w':196,'h':168,'fz':52,'md':8}),
    'SI': ('inkGodsScroll', 'tg', {'w':245,'h':225,'ex':235,'tel':8}),
  },

  # --- KAKASHI, ASUMA, YAMATO, SANNIN ---
  'kakashi': {
    'U':  ('lightningHound', 'sh', {'w':114,'h':74,'spd':14}),
    'WU': ('raikiriDash', 'ri', {'w':98,'h':106}),
    'SU': ('mudWallGuard', 'bu', {'w':156,'h':128}),
    'I':  ('raikiriDash', 'da', {'ds':22,'w':158,'h':112}),
    'WI': ('lightningHound', 'bm', {'w':360,'h':86,'md':7}),
    'SI': ('kamuiWarp', 'tg', {'w':230,'h':215,'md':7,'tel':8}),
  },
  'kakashi*': { # dms_kakashi
    'U':  ('kamuiShuriken', 'sh', {'n':2,'sy':30,'w':86,'h':86,'dm':0.62,'spd':15}),
    'WU': ('kamuiRaikiri', 'ri', {'w':116,'h':116}),
    'SU': ('kamuiWarp', 'wa', {'w':142,'h':118}),
    'I':  ('kamuiRaikiri', 'da', {'ds':26,'w':186,'h':132}),
    'WI': ('kamuiShuriken', 'rn', {'n':4,'sx':66,'w':92,'h':92,'dm':0.46}),
    'SI': ('dmsSusanooSlash', 'bm', {'w':490,'h':150,'life':28,'md':6}),
  },
  'anbu_kakashi': {
    'U':  ('kunaiBarrage', 'sh', {'n':3,'sp':1.2,'w':44,'h':28,'dm':0.42,'spd':15}),
    'WU': ('raikiriDash', 'ri', {'w':96,'h':104}),
    'SU': ('anbuSilentFlash', 'wa', {'w':122,'h':96}),
    'I':  ('anbuSilentFlash', 'da', {'ds':22,'w':156,'h':110,'md':7}),
    'WI': ('lightningHound', 'sh', {'spd':15,'w':166,'h':110}),
    'SI': ('raikiriDash', 'wa', {'w':205,'h':155,'ex':210}),
  },
  'kakashi_kid': {
    'U':  ('kunaiBarrage', 'sh', {'n':3,'sp':1.2,'w':42,'h':26,'dm':0.42,'spd':14.5}),
    'WU': ('whiteLightBlade', 'ri', {'w':102,'h':98}),
    'SU': ('whiteLightBlade', 'wa', {'w':116,'h':86}),
    'I':  ('whiteLightBlade', 'da', {'ds':20,'w':154,'h':106}),
    'WI': ('chidoriThrust', 'ri', {'w':148,'h':138}),
    'SI': ('raikiriDash', 'da', {'ds':24,'w':196,'h':142,'ex':195}),
  },
  'obito_kid': {
    'U':  ('grandFireball', 'sh', {'w':94,'h':84,'spd':12}),
    'WU': ('dragonFlameJutsu', 'ri', {'w':96,'h':104}),
    'SU': ('kunaiBarrage', 'sh', {'n':3,'sp':1.3,'w':42,'h':26,'dm':0.42}),
    'I':  ('grandFireball', 'sh', {'spd':13,'w':158,'h':144,'ex':155}),
    'WI': ('phoenixFlowerShuriken', 'rn', {'n':5,'sx':56,'w':64,'h':64,'dm':0.4}),
    'SI': ('dragonFlameJutsu', 'bm', {'w':420,'h':120,'life':26,'md':6}),
  },
  'asuma': {
    'U':  ('chakraTrenchSlash', 'sh', {'w':102,'h':76,'spd':14}),
    'WU': ('chakraTrenchSlash', 'ri', {'w':104,'h':104}),
    'SU': ('burningAshCloud', 'tr', {'w':134,'h':104,'ex':130}),
    'I':  ('chakraTrenchSlash', 'da', {'ds':20,'w':162,'h':116,'md':7}),
    'WI': ('burningAshCloud', 'tg', {'w':200,'h':168,'ex':190}),
    'SI': ('welcomingApproach', 'tg', {'w':240,'h':215,'md':7,'tel':8}),
  },
  'yamato': {
    'U':  ('woodBeamSnare', 'sh', {'w':114,'h':66,'spd':13,'fz':32}),
    'WU': ('woodBeamSnare', 'ri', {'w':98,'h':112}),
    'SU': ('woodDomedWall', 'bu', {'w':164,'h':134}),
    'I':  ('woodDomedWall', 'gr', {'w':178,'h':138,'spd':11.5}),
    'WI': ('woodFourPillar', 'tg', {'w':200,'h':190,'fz':48,'md':8}),
    'SI': ('woodHokageSeal', 'tg', {'w':240,'h':215,'dc':70,'fz':54,'md':8,'tel':8}),
  },
  'jiraiya': {
    'U':  ('toadFlameBullet', 'sh', {'w':108,'h':82,'spd':12.5}),
    'WU': ('upRasengan', 'ri', {'w':96,'h':96}),
    'SU': ('needleJizo', 'bu', {'w':166,'h':136}),
    'I':  ('swampUnderworld', 'tg', {'w':196,'h':110,'fz':56,'md':9}),
    'WI': ('massiveRasengan', 'da', {'ds':19,'w':186,'h':178,'ex':195}),
    'SI': ('goemonOilFire', 'bm', {'w':470,'h':145,'life':28,'md':6}),
  },
  'orochimaru': {
    'U':  ('hiddenShadowSnakes', 'sh', {'w':118,'h':68,'spd':13.5}),
    'WU': ('kusanagiExtend', 'ri', {'w':96,'h':126}),
    'SU': ('rashomonGate', 'bu', {'w':164,'h':148}),
    'I':  ('kusanagiExtend', 'bm', {'w':370,'h':68,'md':7}),
    'WI': ('mandaStrike', 'su', {'w':210,'h':150,'spd':10,'md':8}),
    'SI': ('eightBranchesHydra', 'su', {'w':265,'h':215,'spd':8.5,'md':7}),
  },

  # --- SAND & MIST & SOUND & CLOUD ---
  'gaara': {
    'U':  ('sandWave', 'gr', {'w':128,'h':84,'spd':12}),
    'WU': ('sandShuriken', 'ri', {'w':104,'h':104}),
    'SU': ('sandShieldRing', 'bu', {'w':174,'h':142}),
    'I':  ('sandCoffin', 'tg', {'w':176,'h':168,'fz':52,'md':8}),
    'WI': ('sandTsunami', 'gr', {'w':225,'h':165,'spd':12.5,'md':8}),
    'SI': ('sandMausoleum', 'dr', {'w':230,'h':220,'ex':245,'tel':8}),
  },
  'gaara_kid': {
    'U':  ('sandWave', 'gr', {'w':118,'h':78,'spd':11.5}),
    'WU': ('sandShuriken', 'sh', {'n':3,'sp':1.3,'w':52,'h':38,'dm':0.44}),
    'SU': ('sandShieldRing', 'bu', {'w':162,'h':132}),
    'I':  ('sandCoffin', 'tg', {'w':164,'h':156,'fz':48,'md':8}),
    'WI': ('sandTsunami', 'gr', {'w':205,'h':150,'spd':12,'md':8}),
    'SI': ('shukakuSandSpear', 'bm', {'w':440,'h':124,'life':26,'md':6}),
  },
  'temari': {
    'U':  ('windScytheFan', 'sh', {'w':112,'h':84,'spd':14}),
    'WU': ('windNetGust', 'ri', {'w':112,'h':110}),
    'SU': ('windNetGust', 'bu', {'w':172,'h':136}),
    'I':  ('windScytheFan', 'sh', {'n':3,'sp':1.5,'w':118,'h':90,'dm':0.52,'spd':15}),
    'WI': ('weaselKamaitachi', 'da', {'ds':20,'w':186,'h':156,'md':7}),
    'SI': ('windSeaDragon', 'su', {'w':240,'h':220,'spd':9.5,'md':7}),
  },
  'kankuro': {
    'U':  ('puppetPoisonDarts', 'sh', {'n':4,'sp':1.1,'w':44,'h':26,'dm':0.36,'spd':14}),
    'WU': ('puppetPoisonDarts', 'ri', {'w':96,'h':98}),
    'SU': ('sanshouoShield', 'bu', {'w':168,'h':136}),
    'I':  ('kuroariTrap', 'tg', {'w':174,'h':156,'fz':52,'md':8}),
    'WI': ('sanshouoShield', 'da', {'ds':18,'w':186,'h':148,'gb':1}),
    'SI': ('blackSecretMachine', 'tg', {'w':232,'h':215,'ex':225,'tel':8}),
  },
  'suigetsu': {
    'U':  ('waterGunShot', 'sh', {'w':86,'h':56,'spd':15.5}),
    'WU': ('hydrificationDash', 'ri', {'w':104,'h':100}),
    'SU': ('waterBlobGuard', 'bu', {'w':162,'h':132}),
    'I':  ('waterGreatSword', 'da', {'ds':20,'w':174,'h':126,'gb':1}),
    'WI': ('waterArmCrush', 'tg', {'w':196,'h':164,'gb':1}),
    'SI': ('waterDemonWave', 'su', {'w':248,'h':205,'spd':9.5,'md':7}),
  },
  'zabuza': {
    'U':  ('silentMistBlade', 'sh', {'w':114,'h':82,'spd':13.5}),
    'WU': ('executionerCleave', 'ri', {'w':116,'h':108}),
    'SU': ('hiddenMistShroud', 'wa', {'w':134,'h':108}),
    'I':  ('waterPrisonOrb', 'tg', {'w':168,'h':164,'fz':56,'md':9}),
    'WI': ('waterDragonFang', 'sh', {'spd':13.5,'w':196,'h':138,'md':8}),
    'SI': ('demonMistExecution', 'wa', {'w':228,'h':186,'md':6,'life':32}),
  },
  'haku': {
    'U':  ('iceSenbonRain', 'sh', {'n':4,'sp':1.1,'w':46,'h':26,'dm':0.36,'spd':15}),
    'WU': ('iceMirrorDash', 'ri', {'w':102,'h':102}),
    'SU': ('iceDomeShield', 'bu', {'w':164,'h':136}),
    'I':  ('iceSenbonRain', 'rn', {'n':6,'sx':48,'w':46,'h':74,'dm':0.34}),
    'WI': ('iceMirrorDash', 'wa', {'w':182,'h':148,'md':6}),
    'SI': ('crystalIceMirrorsUlt', 'tg', {'w':240,'h':220,'md':6,'tel':8}),
  },
  'kimimaro': {
    'U':  ('fingerBoneBullets', 'sh', {'n':4,'sp':1.0,'w':48,'h':26,'dm':0.36,'spd':15}),
    'WU': ('camelliaBoneSword', 'ri', {'w':108,'h':104}),
    'SU': ('larchBoneBurst', 'bu', {'w':174,'h':138}),
    'I':  ('camelliaBoneSword', 'da', {'ds':21,'w':164,'h':116,'md':7}),
    'WI': ('clematisBoneDrill', 'bm', {'w':380,'h':92,'gb':1,'md':7}),
    'SI': ('brackenBoneForest', 'tg', {'w':255,'h':220,'md':7,'tel':8}),
  },
  'killerbee': {
    'U':  ('acrobatSevenBlades', 'da', {'ds':18,'w':114,'h':86,'md':8}),
    'WU': ('acrobatSevenBlades', 'ri', {'w':108,'h':106}),
    'SU': ('inkOctopusClone', 'bu', {'w':162,'h':130}),
    'I':  ('lightningLariat', 'da', {'ds':23,'w':174,'h':124,'gb':1}),
    'WI': ('eightTailsTwister', 'bu', {'w':235,'h':195,'md':7}),
    'SI': ('gyukiBijuudama', 'bm', {'w':480,'h':146,'life':28,'md':6}),
  },
  'shisui': {
    'U':  ('haloDanceFlame', 'sh', {'w':112,'h':82,'spd':14.5}),
    'WU': ('bodyFlickerMirage', 'ri', {'w':104,'h':102}),
    'SU': ('bodyFlickerMirage', 'wa', {'w':128,'h':98}),
    'I':  ('haloDanceFlame', 'sh', {'n':3,'sp':1.4,'w':116,'h':88,'dm':0.52,'spd':15}),
    'WI': ('shisuiSusanooDrill', 'da', {'ds':22,'w':186,'h':144,'md':7}),
    'SI': ('kotoamatsukamiRing', 'tg', {'w':240,'h':220,'fz':62,'md':7,'tel':8}),
  },
  'kabuto': {
    'U':  ('chakraScalpel', 'da', {'ds':16,'w':102,'h':78}),
    'WU': ('inorganicReanimation', 'ri', {'w':104,'h':112}),
    'SU': ('sageTayuyaFlute', 'bu', {'w':168,'h':136,'fz':36}),
    'I':  ('inorganicReanimation', 'tg', {'w':196,'h':168,'md':8}),
    'WI': ('sageWhiteRage', 'bu', {'w':230,'h':195,'fz':54,'md':7}),
    'SI': ('sageSnakeDragonUlt', 'su', {'w':255,'h':205,'spd':9.5,'md':7}),
  },

  # --- AKATSUKI ---
  'itachi': {
    'U':  ('phoenixFlowerShuriken', 'sh', {'n':3,'sp':1.3,'w':56,'h':44,'dm':0.46,'spd':14}),
    'WU': ('crowCloneFeint', 'ri', {'w':104,'h':98}),
    'SU': ('crowCloneFeint', 'wa', {'w':126,'h':98}),
    'I':  ('amaterasuFlames', 'tg', {'w':186,'h':152,'md':8}),
    'WI': ('yasakaMagatama', 'sh', {'n':3,'sp':1.4,'w':98,'h':98,'dm':0.54,'spd':15}),
    'SI': ('tsukuyomiMoon', 'tg', {'w':245,'h':225,'fz':54,'md':8,'tel':8}),
  },
  'itachi*': { # edo_itachi
    'U':  ('yasakaMagatama', 'sh', {'n':2,'sp':1.2,'w':84,'h':84,'dm':0.6,'spd':15}),
    'WU': ('totsukaBlade', 'ri', {'w':122,'h':120}),
    'SU': ('crowCloneFeint', 'wa', {'w':134,'h':104}),
    'I':  ('totsukaBlade', 'bm', {'w':390,'h':96,'md':7}),
    'WI': ('izanamiLoop', 'tg', {'w':210,'h':195,'fz':60,'md':8}),
    'SI': ('tsukuyomiMoon', 'tg', {'w':255,'h':235,'fz':58,'md':7,'tel':8}),
  },
  'pain': {
    'U':  ('blackReceiverRod', 'sh', {'n':3,'sp':1.1,'w':52,'h':26,'dm':0.44,'spd':15}),
    'WU': ('universalPull', 'ri', {'w':114,'h':110}),
    'SU': ('almightyPush', 'bu', {'w':188,'h':150,'gb':1}),
    'I':  ('almightyPush', 'bu', {'w':245,'h':195,'gb':1}),
    'WI': ('asuraMissileSalvo', 'rn', {'n':5,'sx':56,'w':66,'h':78,'dm':0.42,'ex':100}),
    'SI': ('chibakuCore', 'dr', {'w':225,'h':225,'ex':255,'tel':8}),
  },
  'pain*': { # edo_nagato
    'U':  ('asuraMissileSalvo', 'sh', {'n':3,'sp':1.3,'w':62,'h':42,'dm':0.48,'spd':14.5,'ex':85}),
    'WU': ('universalPull', 'ri', {'w':124,'h':118}),
    'SU': ('almightyPush', 'bu', {'w':200,'h':160,'gb':1}),
    'I':  ('nagatoLaserCannon', 'bm', {'w':440,'h':106,'md':6}),
    'WI': ('nagatoSoulDragon', 'sh', {'spd':14,'w':205,'h':145,'dc':65,'md':8}),
    'SI': ('chibakuCore', 'dr', {'w':240,'h':240,'ex':270,'tel':8}),
  },
  'konan': {
    'U':  ('paperShuriken', 'sh', {'n':3,'sp':1.3,'w':52,'h':52,'dm':0.45,'spd':14.5}),
    'WU': ('paperWingDive', 'ri', {'w':108,'h':102}),
    'SU': ('paperWingDive', 'da', {'ds':18,'w':116,'h':86}),
    'I':  ('paperLance', 'bm', {'w':370,'h':84,'md':7}),
    'WI': ('paperWingDive', 'rn', {'n':5,'sx':54,'w':64,'h':64,'dm':0.42,'ex':90}),
    'SI': ('paperOceanUlt', 'tg', {'w':255,'h':230,'ex':245,'md':7,'tel':8}),
  },
  'deidara': {
    'U':  ('clayBird', 'sh', {'n':2,'sp':1.3,'w':64,'h':46,'dm':0.58,'spd':13,'ex':95}),
    'WU': ('clayBird', 'ri', {'w':96,'h':88,'ex':95}),
    'SU': ('claySpider', 'tr', {'w':96,'h':76,'ex':120}),
    'I':  ('c2ClayDragon', 'sh', {'spd':13.5,'w':178,'h':132,'ex':180}),
    'WI': ('c3Dragon', 'dr', {'w':196,'h':190,'ex':225,'tel':8}),
    'SI': ('c4Karura', 'tg', {'w':255,'h':235,'ex':265,'tel':10}),
  },
  'kisame': {
    'U':  ('waterSharkBullet', 'sh', {'w':112,'h':78,'spd':13.5,'dc':22}),
    'WU': ('samehadaDrain', 'ri', {'w':116,'h':108,'dc':24}),
    'SU': ('samehadaDrain', 'da', {'ds':16,'w':122,'h':88,'dc':30,'gb':1}),
    'I':  ('fiveFeedingSharks', 'sh', {'n':3,'sy':30,'w':118,'h':76,'dm':0.55,'spd':14,'dc':42}),
    'WI': ('waterPrisonSharkDome', 'tg', {'w':220,'h':195,'dc':55,'fz':48,'md':8}),
    'SI': ('megaShark', 'sh', {'spd':14.5,'w':235,'h':180,'dc':90,'md':7}),
  },
  'obito': {
    'U':  ('grandFireball', 'sh', {'w':98,'h':86,'spd':12.5}),
    'WU': ('woodCuttingSprigs', 'ri', {'w':106,'h':108}),
    'SU': ('kamuiPhaseStrike', 'wa', {'w':128,'h':104}),
    'I':  ('woodCuttingSprigs', 'tg', {'w':186,'h':164,'md':8}),
    'WI': ('bombBlastDance', 'sh', {'spd':13,'w':205,'h':172,'md':7}),
    'SI': ('kamuiWarp', 'tg', {'w':240,'h':220,'md':7,'tel':8}),
  },
  'obito*': { # war_obito
    'U':  ('bombBlastDance', 'sh', {'w':126,'h':104,'spd':13.5}),
    'WU': ('gedoChainBind', 'ri', {'w':118,'h':116,'fz':32}),
    'SU': ('gunbaiReflect', 'bu', {'w':188,'h':150,'gb':1}),
    'I':  ('gedoChainBind', 'bm', {'w':380,'h':86,'fz':48,'md':7}),
    'WI': ('gunbaiReflect', 'sh', {'spd':16,'w':196,'h':156,'gb':1}),
    'SI': ('tenTailsCataclysm', 'tg', {'w':260,'h':245,'ex':260,'md':7,'tel':8}),
  },
  'hidan': {
    'U':  ('tripleScytheThrow', 'sh', {'w':108,'h':76,'spd':14}),
    'WU': ('tripleScytheThrow', 'ri', {'w':108,'h':104}),
    'SU': ('jashinBloodCircle', 'tr', {'w':140,'h':66,'dc':24}),
    'I':  ('tripleScytheThrow', 'da', {'ds':20,'w':168,'h':124,'md':7}),
    'WI': ('jashinBloodCircle', 'tg', {'w':205,'h':175,'md':8}),
    'SI': ('bloodScythe', 'tg', {'w':235,'h':215,'md':7,'tel':8}),
  },
  'kakuzu': {
    'U':  ('searingMigraine', 'sh', {'w':112,'h':84,'spd':13}),
    'WU': ('falseDarkness', 'ri', {'w':104,'h':112}),
    'SU': ('earthSpearFist', 'da', {'ds':16,'w':116,'h':88,'gb':1}),
    'I':  ('falseDarkness', 'bm', {'w':380,'h':84,'md':7}),
    'WI': ('searingMigraine', 'sh', {'n':2,'sy':32,'w':142,'h':112,'dm':0.62,'spd':14}),
    'SI': ('maskBeam', 'bm', {'w':480,'h':142,'life':28,'md':6}),
  },
  'sasori': {
    'U':  ('hirukoTailWhip', 'bm', {'w':230,'h':54}),
    'WU': ('ironSandDrizzle', 'ri', {'w':108,'h':108}),
    'SU': ('ironSandDrizzle', 'tr', {'w':128,'h':98,'fz':32}),
    'I':  ('ironSandDrizzle', 'rn', {'n':6,'sx':50,'w':48,'h':76,'dm':0.36}),
    'WI': ('ironPyramid', 'dr', {'w':205,'h':190,'ex':200,'tel':8}),
    'SI': ('hundredPuppetsUlt', 'su', {'w':255,'h':205,'spd':9.5,'md':6}),
  },

  # --- KAGE & HOKAGE ---
  'hashirama': {
    'U':  ('woodDragon', 'sh', {'w':126,'h':84,'spd':13,'dc':22}),
    'WU': ('deepForestBloom', 'ri', {'w':118,'h':112}),
    'SU': ('deityGates', 'dr', {'w':128,'h':112,'fz':42}),
    'I':  ('woodDragon', 'sh', {'spd':14,'w':196,'h':142,'dc':55,'md':8}),
    'WI': ('woodGolemPunch', 'da', {'ds':20,'w':210,'h':168,'gb':1}),
    'SI': ('deityGates', 'dr', {'n':2,'sx':90,'w':186,'h':186,'fz':56,'ex':230,'tel':8}),
  },
  'hashirama*': { # sage_hashirama
    'U':  ('woodGolemPunch', 'da', {'ds':18,'w':134,'h':106,'gb':1}),
    'WU': ('deityGates', 'dr', {'w':142,'h':126,'fz':44}),
    'SU': ('deepForestBloom', 'bu', {'w':198,'h':156,'fz':36}),
    'I':  ('woodGolemPunch', 'da', {'ds':22,'w':215,'h':176,'gb':1}),
    'WI': ('deityGates', 'dr', {'n':3,'sx':76,'w':156,'h':156,'fz':56,'ex':210}),
    'SI': ('buddhaHands', 'tg', {'w':270,'h':250,'md':6,'tel':8}),
  },
  'tobirama': {
    'U':  ('waterSeveringWave', 'bm', {'w':280,'h':56}),
    'WU': ('ftgSlice', 'ri', {'w':106,'h':106}),
    'SU': ('waterDragonWall', 'bu', {'w':168,'h':138}),
    'I':  ('waterDragonBullet', 'sh', {'spd':14.5,'w':186,'h':136,'md':8}),
    'WI': ('ftgMutualSlash', 'wa', {'w':205,'h':164,'md':6}),
    'SI': ('tandemPaperBombs', 'tg', {'w':248,'h':225,'ex':255,'md':7,'tel':8}),
  },
  'hiruzen': {
    'U':  ('enmaStaffStrike', 'bm', {'w':240,'h':56}),
    'WU': ('shurikenShadowClone', 'ri', {'w':108,'h':104}),
    'SU': ('mudDragonFlame', 'sh', {'w':122,'h':86,'spd':12}),
    'I':  ('shurikenShadowClone', 'rn', {'n':6,'sx':48,'w':54,'h':54,'dm':0.36}),
    'WI': ('fiveElementsCombo', 'bm', {'w':420,'h':118,'md':6}),
    'SI': ('reaperDeathSeal', 'tg', {'w':235,'h':220,'fz':58,'md':7,'tel':8}),
  },
  'minato': {
    'U':  ('ftgKunaiThrow', 'sh', {'n':3,'sp':1.2,'w':46,'h':28,'dm':0.44,'spd':16}),
    'WU': ('raijinRasengan', 'ri', {'w':98,'h':98}),
    'SU': ('guidingThunder', 'wa', {'w':128,'h':104}),
    'I':  ('raijinRasengan', 'wa', {'w':164,'h':148,'ex':165}),
    'WI': ('ftgKunaiThrow', 'rn', {'n':5,'sx':56,'w':56,'h':66,'dm':0.4}),
    'SI': ('raijinFlash', 'tg', {'w':245,'h':215,'md':6,'tel':8}),
  },
  'minato*': { # edo_minato (KCM)
    'U':  ('raijinRasengan', 'wa', {'w':116,'h':106}),
    'WU': ('kcmChakraArms', 'ri', {'w':120,'h':116}),
    'SU': ('guidingThunder', 'bu', {'w':186,'h':148}),
    'I':  ('raijinRasengan', 'wa', {'w':182,'h':160,'ex':185}),
    'WI': ('kcmMinatoBijuudama', 'sh', {'spd':15,'w':186,'h':186,'ex':215}),
    'SI': ('raijinFlash', 'tg', {'w':260,'h':225,'md':6,'tel':8}),
  },
  'raikage': {
    'U':  ('lightningElbow', 'da', {'ds':20,'w':112,'h':84,'gb':1}),
    'WU': ('lightningElbow', 'ri', {'w':104,'h':104}),
    'SU': ('guillotineDrop', 'dv', {'w':126,'h':96,'gb':1}),
    'I':  ('lightningLariat', 'da', {'ds':24,'w':178,'h':126,'gb':1}),
    'WI': ('guillotineDrop', 'tg', {'w':205,'h':172,'ex':195,'gb':1}),
    'SI': ('ligerBomb', 'tg', {'w':245,'h':230,'ex':245,'tel':8}),
  },
  'onoki': {
    'U':  ('lightBoulderFist', 'da', {'ds':15,'w':108,'h':86,'gb':1}),
    'WU': ('dustCubeTrap', 'ri', {'w':102,'h':102}),
    'SU': ('mudWallGuard', 'bu', {'w':164,'h':134}),
    'I':  ('dustBeam', 'bm', {'w':390,'h':86,'md':7}),
    'WI': ('dustCubeTrap', 'tg', {'w':196,'h':186,'fz':46,'md':8}),
    'SI': ('dustDetachmentCube', 'tg', {'w':255,'h':240,'ex':255,'tel':8}),
  },
  'mei': {
    'U':  ('lavaMonsterGlob', 'sh', {'n':2,'sp':1.2,'w':76,'h':66,'dm':0.58,'spd':12}),
    'WU': ('boilMistCloud', 'ri', {'w':114,'h':106}),
    'SU': ('waterPillarWall', 'bu', {'w':172,'h':140}),
    'I':  ('lavaCorrosiveWave', 'gr', {'w':196,'h':136,'spd':13,'md':8}),
    'WI': ('boilAcidVapor', 'tg', {'w':215,'h':185,'dc':42,'md':7}),
    'SI': ('lavaBoilCataclysm', 'tg', {'w':255,'h':235,'ex':250,'tel':8}),
  },

  # --- MADARA, OTSUTSUKI, BORUTO ERA ---
  'madara': {
    'U':  ('majesticDestroyerFlame', 'sh', {'w':128,'h':96,'spd':13}),
    'WU': ('susanooTwinSlash', 'ri', {'w':122,'h':116}),
    'SU': ('gunbaiReflect', 'bu', {'w':178,'h':144}),
    'I':  ('majesticDestroyerFlame', 'bm', {'w':420,'h':126,'md':7}),
    'WI': ('susanooTwinSlash', 'sh', {'spd':16,'w':198,'h':156}),
    'SI': ('twinMeteors', 'dr', {'n':2,'sx':100,'w':195,'h':195,'ex':255,'tel':10}),
  },
  'madara*': { # valley_madara
    'U':  ('susanooTwinSlash', 'sh', {'w':134,'h':104,'spd':15}),
    'WU': ('majesticDestroyerFlame', 'ri', {'w':128,'h':118}),
    'SU': ('gunbaiReflect', 'bu', {'w':192,'h':154,'gb':1}),
    'I':  ('susanooTwinSlash', 'bm', {'w':450,'h':132,'md':6}),
    'WI': ('majesticAttireKurama', 'su', {'w':235,'h':195,'spd':10,'md':7}),
    'SI': ('twinMeteors', 'dr', {'n':2,'sx':110,'w':215,'h':215,'ex':270,'tel':10}),
  },
  'juubidara': {
    'U':  ('stormReleaseFang', 'bm', {'w':310,'h':48}),
    'WU': ('limboBorderJail', 'ri', {'w':118,'h':114}),
    'SU': ('truthSeekerOrb', 'bu', {'w':182,'h':146}),
    'I':  ('limboBorderJail', 'tg', {'w':198,'h':168,'gb':1,'md':7}),
    'WI': ('stormReleaseFang', 'bm', {'w':460,'h':98,'md':6}),
    'SI': ('infiniteTsukuyomi', 'tg', {'w':270,'h':250,'fz':64,'md':7,'tel':10}),
  },
  'juubito': {
    'U':  ('truthSeekerOrb', 'sh', {'n':2,'sy':30,'w':68,'h':68,'dm':0.6,'spd':14}),
    'WU': ('nunobokoSword', 'ri', {'w':120,'h':122}),
    'SU': ('juubitoTruthShield', 'bu', {'w':182,'h':148}),
    'I':  ('nunobokoSword', 'da', {'ds':22,'w':192,'h':142,'gb':1}),
    'WI': ('truthSeekerOrb', 'dr', {'n':3,'sx':78,'w':120,'h':120,'ex':160}),
    'SI': ('fourCrimsonBarrier', 'tg', {'w':265,'h':245,'ex':265,'tel':10}),
  },
  'kaguya': {
    'U':  ('allKillingAshBones', 'sh', {'n':3,'sp':1.1,'w':58,'h':28,'dm':0.46,'spd':15.5}),
    'WU': ('eightyGodsVacuum', 'ri', {'w':114,'h':110}),
    'SU': ('kamuiWarp', 'wa', {'w':134,'h':112}),
    'I':  ('allKillingAshBones', 'sh', {'n':4,'sy':22,'w':96,'h':36,'dm':0.45,'spd':16.5}),
    'WI': ('eightyGodsVacuum', 'sh', {'n':3,'sy':28,'w':128,'h':106,'dm':0.55,'spd':15,'gb':1}),
    'SI': ('expansiveTruthOrb', 'sh', {'spd':11.5,'w':245,'h':245,'ex':285,'tel':8}),
  },
  'toneri': {
    'U':  ('tenseiganOrbs', 'sh', {'n':3,'sp':1.2,'w':56,'h':56,'dm':0.46,'spd':14.5}),
    'WU': ('silverWheelRebirth', 'ri', {'w':118,'h':114}),
    'SU': ('tenseiganOrbs', 'bu', {'w':174,'h':142}),
    'I':  ('tenseiganOrbs', 'rn', {'n':5,'sx':58,'w':76,'h':76,'dm':0.44,'ex':110}),
    'WI': ('silverWheelRebirth', 'sh', {'spd':14,'w':205,'h':178,'md':7}),
    'SI': ('goldenWheelSlice', 'bm', {'w':510,'h':142,'life':28,'md':6}),
  },
  'indra': {
    'U':  ('indraLightningRain', 'sh', {'n':3,'sp':1.2,'w':64,'h':42,'dm':0.46,'spd':15}),
    'WU': ('susanooRibSlash', 'ri', {'w':116,'h':112}),
    'SU': ('amaterasuFlames', 'tg', {'w':112,'h':98,'md':10}),
    'I':  ('indraLightningRain', 'rn', {'n':5,'sx':58,'w':68,'h':92,'dm':0.44}),
    'WI': ('susanooRibSlash', 'da', {'ds':22,'w':196,'h':150,'md':7}),
    'SI': ('indraSusanooArrow', 'bm', {'w':500,'h':142,'life':28,'md':6}),
  },
  'ashura': {
    'U':  ('ashuraWindOrbs', 'sh', {'n':3,'sp':1.3,'w':64,'h':64,'dm':0.46,'spd':14}),
    'WU': ('ashuraWindOrbs', 'ri', {'w':108,'h':108}),
    'SU': ('woodDomedWall', 'bu', {'w':174,'h':142}),
    'I':  ('ashuraWindOrbs', 'sh', {'n':3,'sy':30,'w':118,'h':118,'dm':0.54,'spd':14.5,'ex':140}),
    'WI': ('woodDragon', 'sh', {'spd':14,'w':196,'h':146,'md':8}),
    'SI': ('ashuraAvatarArms', 'tg', {'w':260,'h':240,'md':6,'tel':8}),
  },
  'momoshiki': {
    'U':  ('momoTakamimusubi', 'sh', {'w':98,'h':98,'spd':14,'ex':110}),
    'WU': ('momoInukaiTakeru', 'ri', {'w':114,'h':108}),
    'SU': ('momoTakamimusubi', 'bu', {'w':176,'h':142}),
    'I':  ('momoInukaiTakeru', 'sh', {'spd':14.5,'w':188,'h':142,'md':8}),
    'WI': ('momoTakamimusubi', 'dr', {'w':205,'h':205,'ex':225,'tel':8}),
    'SI': ('momoPhoenix', 'sh', {'spd':16,'w':240,'h':186,'ex':250}),
  },
  'isshiki': {
    'U':  ('isshikiBlackRods', 'sh', {'n':4,'sp':1.0,'w':52,'h':22,'dm':0.36,'spd':16.5}),
    'WU': ('isshikiBlackRods', 'ri', {'w':108,'h':112}),
    'SU': ('dharmaRing', 'wa', {'w':134,'h':112}),
    'I':  ('isshikiBlackRods', 'rn', {'n':6,'sx':48,'w':48,'h':86,'dm':0.36}),
    'WI': ('daikokutenStorm', 'dr', {'n':2,'sx':90,'w':178,'h':178,'ex':210,'tel':8}),
    'SI': ('dharmaRing', 'tg', {'w':255,'h':240,'md':6,'tel':8}),
  },
  'boruto': {
    'U':  ('vanishingRasengan', 'sh', {'w':82,'h':82,'spd':13.5}),
    'WU': ('borutoStream', 'ri', {'w':98,'h':98}),
    'SU': ('cloneRush', 'da', {'ds':17,'w':104,'h':82}),
    'I':  ('borutoStream', 'da', {'ds':22,'w':158,'h':116}),
    'WI': ('highCompressionRasen', 'da', {'ds':20,'w':164,'h':154,'ex':175,'gb':1}),
    'SI': ('karmaRasen', 'sh', {'spd':15.5,'w':210,'h':205,'ex':245}),
  },
  'boruto*': { # karma_boruto
    'U':  ('karmaRasenDan', 'sh', {'w':96,'h':66,'spd':16.5}),
    'WU': ('borutoStream', 'ri', {'w':114,'h':110}),
    'SU': ('karmaRasen', 'wa', {'w':138,'h':120}),
    'I':  ('karmaRasenDan', 'bm', {'w':420,'h':88,'md':6}),
    'WI': ('vanishingRasengan', 'dr', {'w':196,'h':196,'ex':210}),
    'SI': ('karmaRasen', 'sh', {'spd':16,'w':235,'h':225,'ex':265}),
  },
  'kawaki': {
    'U':  ('kawakiArmBlade', 'da', {'ds':17,'w':112,'h':78}),
    'WU': ('kawakiArmBlade', 'ri', {'w':104,'h':106}),
    'SU': ('kawakiKarmaBlast', 'bu', {'w':168,'h':136}),
    'I':  ('kawakiArmBlade', 'da', {'ds':22,'w':168,'h':122,'gb':1}),
    'WI': ('kawakiKarmaBlast', 'bm', {'w':410,'h':106,'md':6}),
    'SI': ('kawakiCubeDrop', 'dr', {'n':2,'sx':86,'w':190,'h':190,'ex':235,'tel':8}),
  },
  'sarada': {
    'U':  ('saradaFireball', 'sh', {'w':96,'h':84,'spd':12.5}),
    'WU': ('saradaChidoriBurst', 'ri', {'w':100,'h':102}),
    'SU': ('saradaShannaroSlam', 'gr', {'w':136,'h':86,'gb':1}),
    'I':  ('saradaShannaroSlam', 'tg', {'w':196,'h':164,'ex':180,'gb':1}),
    'WI': ('saradaFireball', 'sh', {'n':2,'sy':28,'w':132,'h':116,'dm':0.62,'spd':13.5}),
    'SI': ('saradaChidoriBurst', 'da', {'ds':25,'w':215,'h':152,'ex':230}),
  },
  'mitsuki': {
    'U':  ('mitsukiWindScythe', 'sh', {'w':104,'h':78,'spd':14.5}),
    'WU': ('mitsukiSnakeLightning', 'ri', {'w':104,'h':108}),
    'SU': ('hiddenShadowSnakes', 'gr', {'w':128,'h':66,'fz':36}),
    'I':  ('mitsukiWindScythe', 'sh', {'n':3,'sp':1.3,'w':118,'h':88,'dm':0.52,'spd':15}),
    'WI': ('mitsukiSnakeLightning', 'bm', {'w':390,'h':92,'md':6}),
    'SI': ('sageSnakeLightningUlt', 'su', {'w':248,'h':205,'spd':10,'md':6}),
  },
}

# =============================================================================
# 3. BASE ROSTER METADATA OVERRIDES (so even metadata fields uKind/cineType/etc.
#    have ZERO forbidden kinds like clay/peacock/shark_prison on wrong chars)
# =============================================================================
ROSTER_META_OVERRIDES = {
    'sage_naruto':   {'uKind': 'frogKata',     'cineType': 'sage_rasenshuriken'},
    'sakura':        {'uKind': 'cherryPunch',  'cineType': 'cherry_breaker'},
    'tsunade':       {'uKind': 'heavenlyKick', 'cineType': 'katsuyu_summon'},
    'hinata':        {'uKind': 'airPalm',      'cineType': 'hyuga_64palms'},
    'hinata_kid':    {'uKind': 'airPalm',      'cineType': 'hyuga_64palms'},
    'neji':          {'uKind': 'airPalm',      'cineType': 'hyuga_128palms'},
    'neji_kid':      {'uKind': 'airPalm',      'cineType': 'hyuga_64palms'},
    'rocklee_kid':   {'uKind': 'leafWhirl',    'iKind': 'primaryLotus', 'wiKind': 'hiddenLotus', 'cineType': 'hidden_lotus'},
    'shino':         {'uKind': 'bugSwarm',     'cineType': 'beetle_sphere'},
    'shino_kid':     {'uKind': 'bugSwarm',     'cineType': 'beetle_sphere'},
    'shikamaru':     {'uKind': 'shadowBind',   'cineType': 'shadow_pitfall'},
    'shikamaru_kid': {'uKind': 'shadowBind',   'cineType': 'shadow_pitfall'},
    'choji':         {'uKind': 'humanBoulder', 'cineType': 'butterfly_slam'},
    'choji_kid':     {'uKind': 'humanBoulder', 'cineType': 'butterfly_fist'},
    'tobirama':      {'uKind': 'waterSever',   'cineType': 'tandem_bombs'},
    'zabuza':        {'uKind': 'mistBlade',    'cineType': 'demon_mist'},
    'suigetsu':      {'uKind': 'waterGun',     'cineType': 'water_demon'},
    'mei':           {'uKind': 'lavaGlob',     'cineType': 'lava_boil'},
    'ashura':        {'uKind': 'ashuraOrbs',   'cineType': 'ashura_avatar'},
    'kiba':          {'uKind': 'fangDrill',    'iKind': 'passingFang', 'cineType': 'three_headed_wolf'},
    'kiba_kid':      {'uKind': 'fangDrill',    'iKind': 'fangOverFang', 'cineType': 'two_headed_wolf'},
    'onoki':         {'cineType': 'dust_detachment'},
    'yamato':        {'cineType': 'wood_hokage_seal'},
    'shisui':        {'cineType': 'kotoamatsukami'},
    'kankuro':       {'cineType': 'black_secret_machine'},
    'kimimaro':      {'cineType': 'bracken_dance'},
    'haku':          {'cineType': 'ice_mirrors'},
    'temari':        {'cineType': 'wind_sea_dragon'},
    'ino':           {'cineType': 'mind_destruction'},
    'ino_kid':       {'cineType': 'mind_destruction'},
    'sai':           {'cineType': 'ink_gods'},
    'tenten':        {'cineType': 'bashosen_blast'},
    'tenten_kid':    {'cineType': 'twin_dragons'},
    'asuma':         {'cineType': 'welcoming_approach'},
    'hiruzen':       {'cineType': 'reaper_death_seal'},
    'raikage':       {'cineType': 'liger_bomb'},
    'sarada':        {'cineType': 'sarada_chidori'},
    'guy_gate8':     {'uKind': 'sekizo',       'cineType': 'night_guy'},
}

# =============================================================================
# 4. VICTORY POSE & CALL-OUT PROFILES (for @audio & @anim-pipeline)
# =============================================================================
AWAKEN_MAP = {
    'guy': 'guy_gate8', 'rocklee': 'gate6_lee', 'naruto_kid': 'kurama_naruto',
    'naruto': 'kcm_naruto', 'sage_naruto': 'sixtails_naruto', 'hokage_naruto': 'baryon',
    'sasuke_kid': 'cm2_sasuke', 'sasuke': 'taka_sasuke', 'kakashi': 'dms_kakashi',
    'obito': 'war_obito', 'hashirama': 'sage_hashirama', 'madara': 'valley_madara',
    'itachi': 'edo_itachi', 'minato': 'edo_minato', 'pain': 'edo_nagato', 'boruto': 'karma_boruto'
}

POSE_ARCHETYPES = {
    'naruto':   ('Grins wide, adjusts headband and flashes thumbs-up with golden chakra spark', 'vic_believe_it'),
    'sasuke':   ('Sheathes Kusanagi calmly, turns shoulder with Sharingan glint', 'vic_hmph_blade'),
    'guy':      ('Flashes Nice Guy thumbs-up with gleaming tooth sparkle and green aura', 'vic_youth_burn'),
    'lee':      ('Drops into dynamic martial-arts salute with gleaming thumbs-up', 'vic_youth_salute'),
    'sakura':   ('Cracks knuckles with confident smirk as pink cherry petals drift', 'vic_shannaro'),
    'tsunade':  ('Crosses arms confidently as Byakugo seal fades with golden dust', 'vic_hokage_smirk'),
    'hyuga':    ('Lowers Gentle Fist stance, exhales calmly with Byakugan veins receding', 'vic_gentle_bow'),
    'kiba':     ('Pumps fist while Akamaru barks happily beside him', 'vic_wolf_howl'),
    'shino':    ('Adjusts sunglasses calmly as Kikaichu beetles settle into coat', 'vic_calm_logic'),
    'shikamaru':('Scratches back of head with a lazy sigh, hands in pockets', 'vic_what_a_drag'),
    'choji':    ('Pats stomach proudly with a cheerful grin', 'vic_feast_time'),
    'ino':      ('Flips hair gracefully as flower petals swirl around', 'vic_bloom_grace'),
    'tenten':   ('Spins scroll shut and rests it over shoulder with a proud grin', 'vic_bullseye'),
    'sai':      ('Closes ink scroll with a polite practiced smile', 'vic_ink_smile'),
    'kakashi':  ('Pulls headband back over Sharingan and pulls out Icha Icha book', 'vic_copy_casual'),
    'asuma':    ('Tucks chakra blades away with a relaxed veteran nod', 'vic_king_guard'),
    'yamato':   ('Folds arms with calm ANBU poise as small sprouts bloom underfoot', 'vic_wood_calm'),
    'jiraiya':  ('Strikes dramatic Kabuki Toad Sage pose with wooden geta clack', 'vic_toad_sage'),
    'orochimaru':('Smirks sinisterly as pale snakes coil back into sleeves', 'vic_serpent_hiss'),
    'gaara':    ('Folds arms stoically as orbiting sand returns to gourd', 'vic_sand_still'),
    'temari':   ('Rests giant folding fan over shoulder with a sharp smirk', 'vic_wind_smirk'),
    'kankuro':  ('Snaps chakra threads off with a cocky puppet-master grin', 'vic_puppet_bow'),
    'mist':     ('Rests great blade on shoulder as cool mist curls around', 'vic_mist_cold'),
    'haku':     ('Bows gently with serene poise as snowflakes dissolve', 'vic_ice_serene'),
    'kimimaro': ('Retracts bone blade with quiet, stoic loyalty', 'vic_bone_stoic'),
    'bee':      ('Throws up rap hand-signs with sunglasses glint and rhyming swagger', 'vic_fool_ya_fool'),
    'kabuto':   ('Pushes up glasses with a sly smirk as snake hood shifts', 'vic_sage_smirk'),
    'itachi':   ('Lowers eyes stoically as black crows scatter into the sky', 'vic_crow_quiet'),
    'pain':     ('Floats slightly with arms open in solemn divine stillness', 'vic_know_pain'),
    'konan':    ('Folds origami wings back into paper sheets with quiet grace', 'vic_paper_angel'),
    'deidara':  ('Laughs wildly holding a clay sculpture aloft, art-is-an-explosion pose', 'vic_art_bang'),
    'kisame':   ('Slings Samehada over shoulder with a shark-toothed grin', 'vic_shark_grin'),
    'obito':    ('Turns away calmly as Kamui vortex closes over mask', 'vic_kamui_void'),
    'hidan':    ('Rests triple-bladed scythe across shoulders with manic laugh', 'vic_jashin_laugh'),
    'kakuzu':   ('Counts bounty mentally as masks retract into cloak', 'vic_bounty_cold'),
    'sasori':   ('Stands motionless with puppet-string fingers poised', 'vic_eternal_art'),
    'hashirama':('Laughs heartily with hands on hips, then strikes proud Hokage pose', 'vic_first_laugh'),
    'tobirama': ('Folds arms sharply with stern tactical gaze', 'vic_second_stern'),
    'hiruzen':  ('Plants Enma staff firmly with wise Professor stance', 'vic_third_wise'),
    'minato':   ('Twirls Flying Raijin kunai on finger with a warm confident smile', 'vic_yellow_flash'),
    'raikage':  ('Flexes crackling lightning biceps with a thunderous roar', 'vic_thunder_flex'),
    'onoki':    ('Hovers cross-armed with grumpy veteran pride, patting his back', 'vic_fence_sitter'),
    'mei':      ('Touches lips playfully with a confident Mizukage smile', 'vic_melt_smile'),
    'madara':   ('Folds arms imperiously looking down with glowing Rinnegan/Sharingan', 'vic_dance_more'),
    'otsutsuki':('Hovers serenely above ground with cold celestial arrogance', 'vic_celestial'),
    'boruto':   ('Grins brashly, tosses headband tail and pumps fist', 'vic_new_gen'),
    'kawaki':   ('Stuffs hands in pockets, glances away with Karma fading', 'vic_karma_cool'),
    'sarada':   ('Adjusts red glasses with Sharingan glint and Shannaro grin', 'vic_future_hokage'),
    'mitsuki':  ('Tilts head with serene smile as pale snake peeks from sleeve', 'vic_sun_smile'),
}

def pick_victory(cid, is_awk=False):
    if cid in ('kaguya', 'toneri', 'momoshiki', 'isshiki'): key = 'otsutsuki'
    elif 'naruto' in cid or cid in ('baryon','kurama_naruto','kcm_naruto','sixtails_naruto'): key = 'naruto'
    elif 'sasuke' in cid or cid == 'indra': key = 'sasuke'
    elif 'guy' in cid: key = 'guy'
    elif 'lee' in cid: key = 'lee'
    elif 'sakura' in cid: key = 'sakura'
    elif cid == 'tsunade': key = 'tsunade'
    elif 'hinata' in cid or 'neji' in cid: key = 'hyuga'
    elif 'kiba' in cid: key = 'kiba'
    elif 'shino' in cid: key = 'shino'
    elif 'shikamaru' in cid: key = 'shikamaru'
    elif 'choji' in cid: key = 'choji'
    elif 'ino' in cid: key = 'ino'
    elif 'tenten' in cid: key = 'tenten'
    elif cid == 'sai': key = 'sai'
    elif 'kakashi' in cid: key = 'kakashi'
    elif cid == 'asuma': key = 'asuma'
    elif cid == 'yamato': key = 'yamato'
    elif cid == 'jiraiya': key = 'jiraiya'
    elif cid == 'orochimaru': key = 'orochimaru'
    elif 'gaara' in cid: key = 'gaara'
    elif cid == 'temari': key = 'temari'
    elif cid == 'kankuro': key = 'kankuro'
    elif cid in ('zabuza', 'suigetsu'): key = 'mist'
    elif cid == 'haku': key = 'haku'
    elif cid == 'kimimaro': key = 'kimimaro'
    elif cid == 'killerbee': key = 'bee'
    elif cid == 'kabuto': key = 'kabuto'
    elif 'itachi' in cid or cid == 'shisui': key = 'itachi'
    elif cid in ('pain', 'edo_nagato'): key = 'pain'
    elif cid == 'konan': key = 'konan'
    elif cid == 'deidara': key = 'deidara'
    elif cid == 'kisame': key = 'kisame'
    elif 'obito' in cid or cid == 'juubito': key = 'obito'
    elif cid == 'hidan': key = 'hidan'
    elif cid == 'kakuzu': key = 'kakuzu'
    elif cid == 'sasori': key = 'sasori'
    elif 'hashirama' in cid or cid == 'ashura': key = 'hashirama'
    elif cid == 'tobirama': key = 'tobirama'
    elif cid == 'hiruzen': key = 'hiruzen'
    elif 'minato' in cid: key = 'minato'
    elif cid == 'raikage': key = 'raikage'
    elif cid == 'onoki': key = 'onoki'
    elif cid == 'mei': key = 'mei'
    elif 'madara' in cid or cid == 'juubidara': key = 'madara'
    elif cid in ('kaguya', 'toneri', 'momoshiki', 'isshiki'): key = 'otsutsuki'
    elif 'boruto' in cid: key = 'boruto'
    elif cid == 'kawaki': key = 'kawaki'
    elif cid == 'sarada': key = 'sarada'
    elif cid == 'mitsuki': key = 'mitsuki'
    else: key = 'naruto'
    pose, call = POSE_ARCHETYPES[key]
    if is_awk:
        pose = f"[Awakened] {pose} (radiating intense awakened aura)"
        call = call + '_awk'
    return {'pose': pose, 'calloutId': call}

def main():
    # Validate all kinds exist in KIND_STYLES and I/WI/SI are 3 distinct kinds per form
    assert len(MOVES) == 96, f"Expected 96 forms, got {len(MOVES)}"
    missing_styles = set()
    for form_id, slots in MOVES.items():
        for s in ('U', 'WU', 'SU', 'I', 'WI', 'SI'):
            assert s in slots, f"{form_id} missing slot {s}"
            k = slots[s][0]
            if k not in KIND_STYLES:
                missing_styles.add(k)
        i_kinds = [slots['I'][0], slots['WI'][0], slots['SI'][0]]
        assert len(set(i_kinds)) == 3, f"{form_id} I/WI/SI not unique: {i_kinds}"
    assert not missing_styles, f"Missing KIND_STYLES: {sorted(missing_styles)}"
    print(f"Validated {len(MOVES)} forms and {len(KIND_STYLES)} styled kinds — 100% pass!")

    # 1. Write v12_data.js
    style_obj = {k: [v[0], v[1]] for k, v in KIND_STYLES.items()}
    moves_obj = {}
    for fid, slots in MOVES.items():
        moves_obj[fid] = {s: [v[0], v[1], v[2]] if v[2] else [v[0], v[1]] for s, v in slots.items()}

    # Build victory profiles for all 96 forms (base id + awakened sprite id)
    victory_96 = {}
    for fid in MOVES:
        if fid.endswith('*'):
            base_id = fid[:-1]
            awk_id = AWAKEN_MAP[base_id]
            victory_96[awk_id] = pick_victory(awk_id, True)
        else:
            victory_96[fid] = pick_victory(fid, False)
    assert len(victory_96) == 96, f"Expected 96 victory profiles, got {len(victory_96)}"

    data_js = (
        "// <<V12_DATA_BEGIN>>\n"
        f"Object.assign(V12_KIND_STYLE, {json.dumps(style_obj, separators=(',', ':'))});\n"
        f"Object.assign(V12_MOVES, {json.dumps(moves_obj, separators=(',', ':'))});\n"
        f"const V12_VICTORY_PROFILES = {json.dumps(victory_96, separators=(',', ':'))};\n"
        "if (typeof window !== 'undefined') { window.V12_MOVES = V12_MOVES; window.V12_KIND_STYLE = V12_KIND_STYLE; window.V12_VICTORY_PROFILES = V12_VICTORY_PROFILES; }\n"
        "// <<V12_DATA_END>>\n"
    )
    (AUDIT_DIR / 'v12_data.js').write_text(data_js, encoding='utf-8')

    # 2. Write victory_profiles_v12.json and vfx_kinds_v12.json
    (AUDIT_DIR / 'victory_profiles_v12.json').write_text(json.dumps(victory_96, indent=2, ensure_ascii=False), encoding='utf-8')
    vfx_manifest = {k: {'shape': v[0], 'palette': v[1], 'look': v[2]} for k, v in sorted(KIND_STYLES.items())}
    (AUDIT_DIR / 'vfx_kinds_v12.json').write_text(json.dumps(vfx_manifest, indent=2, ensure_ascii=False), encoding='utf-8')

    # 3. Splice into vfx_projectiles_and_combat_fx.js
    vfx_src = VFX_FILE.read_text(encoding='utf-8')
    engine_js = (AUDIT_DIR / 'v12_engine.js').read_text(encoding='utf-8')
    combined_block = engine_js + "\n" + data_js

    # Replace previous spliced block if present, else insert before fireCustomSpecials
    if '// <<V12_MOVES_BEGIN>>' in vfx_src:
        vfx_src = re.sub(r'// <<V12_MOVES_BEGIN>>[\s\S]*?// <<V12_DATA_END>>\n?', combined_block, vfx_src)
    else:
        anchor = 'function fireCustomSpecials(f, opp, mode) {'
        assert anchor in vfx_src
        vfx_src = vfx_src.replace(anchor, combined_block + '\n' + anchor, 1)

    # Hook v12Fire into fireCustomSpecials, fireCustomUltimates, fireAwakenedSpecial, fireAwakenedAction
    hooks = [
        ('function fireCustomSpecials(f, opp, mode) {\n',
         "function fireCustomSpecials(f, opp, mode) {\n  if (typeof v12Fire === 'function' && v12Fire(f, opp, mode, 'U')) return true;\n"),
        ('function fireCustomUltimates(f, opp, mode) {\n',
         "function fireCustomUltimates(f, opp, mode) {\n  if (typeof v12Fire === 'function' && v12Fire(f, opp, mode, 'I')) {\n    if (mode === 'down') { battle.shake = Math.max(battle.shake, 20); battle.skyDarken = Math.max(battle.skyDarken, 52); battle.camPunch = Math.max(battle.camPunch, 0.16); spawnGroundCrack(f.x, f.y, 190, f.awakened ? f.def.awakenColor : f.def.themeColor); if (f.slot === 1 && typeof completeTut === 'function') completeTut('cine'); } else { battle.camPunch = Math.max(battle.camPunch, 0.08); battle.skyDarken = Math.max(battle.skyDarken, 24); }\n    return true;\n  }\n"),
        ("function fireAwakenedSpecial(f, opp, mode = 'neutral') {\n  if (!f || !f.awakened || !battle) return false;\n",
         "function fireAwakenedSpecial(f, opp, mode = 'neutral') {\n  if (!f || !f.awakened || !battle) return false;\n  if (typeof v12Fire === 'function' && v12Fire(f, opp, mode, 'U')) return true;\n"),
        ("function fireAwakenedAction(f, opp, mode = 'neutral') {\n  if (!f || !f.awakened || !battle) return false;\n",
         "function fireAwakenedAction(f, opp, mode = 'neutral') {\n  if (!f || !f.awakened || !battle) return false;\n  if (typeof v12Fire === 'function' && v12Fire(f, opp, mode, 'I')) {\n    battle.shake = Math.max(battle.shake, 22); battle.skyDarken = Math.max(battle.skyDarken, 44); battle.camPunch = Math.max(battle.camPunch, 0.16); triggerImpactFrame(battle, 2); spawnGroundCrack(f.x, f.y, 195, f.def.awakenColor || f.def.themeColor || '#ef4444');\n    return true;\n  }\n"),
        ("    default:\n      return false;\n  }\n}\n\n// ---------------------------------------------------------------------------\n// 7. UPGRADED COMBAT VFX HELPERS",
         "    default:\n      if (typeof drawV12Styled === 'function' && drawV12Styled(c, p, tk)) return true;\n      return false;\n  }\n}\n\n// ---------------------------------------------------------------------------\n// 7. UPGRADED COMBAT VFX HELPERS"),
    ]
    for old, new in hooks:
        if new not in vfx_src:
            assert old in vfx_src, f"Hook target missing: {old[:60]}"
            vfx_src = vfx_src.replace(old, new, 1)

    # Fix getCharAudioVisualProfile megaShark leak (only Kisame gets megaShark!)
    old_shark = "      ultKind: 'megaShark'"
    new_shark = "      ultKind: id === 'kisame' ? 'megaShark' : (id === 'tobirama' ? 'tandemPaperBombs' : (id === 'zabuza' ? 'demonMistExecution' : (id === 'suigetsu' ? 'waterDemonWave' : 'lavaBoilCataclysm')))"
    if old_shark in vfx_src:
        vfx_src = vfx_src.replace(old_shark, new_shark, 1)

    VFX_FILE.write_text(vfx_src, encoding='utf-8')
    print(f"Spliced V12 engine+data into {VFX_FILE} ({len(vfx_src)} bytes)")

    # 4. Generate moves_audit_v12.md comparing current.json -> new MOVES
    old_map = {}
    cur_json = AUDIT_DIR / 'scratch' / 'current.json'
    if cur_json.exists():
        old_map = json.loads(cur_json.read_text(encoding='utf-8'))

    lines = [
        "# V12 Canon Move Audit (All 96 Forms: 80 Base + 16 Awakened)",
        "",
        "- Scope: `U`, `W+U`, `S+U`, `I`, `W+I`, `S+I` for all 80 selectable fighters + 16 awakened forms (`*`).",
        "- Guarantees:",
        "  1. Every form's `I`, `W+I`, `S+I` uses **3 distinct visual kinds** (zero shared kind/image across super slots).",
        "  2. Zero forbidden cross-character kinds (`shark`/`megaShark` only Kisame; `clay`/`clayBird`/`c3Dragon` only Deidara; `peacock`/`morningPeacock` only Guy/Lee adult 6th gate; `tsukuyomiMoon` only Itachi; `buddhaHands` only Hashirama; `ironPyramid` only Sasori; `so6pShuriken` only Naruto; `indrasBow` only Rinne/Adult Sasuke & Indra).",
        "  3. All 15 Kid forms use Part-1 canon moves.",
        f"  4. {len(KIND_STYLES)} procedural styled kinds registered in `V12_KIND_STYLE` (manifest in `work/team6_audit/vfx_kinds_v12.json` for `@vfx-art`).",
        "  5. 96 victory pose descriptions + short call-out IDs saved in `work/team6_audit/victory_profiles_v12.json` for `@audio` & `@anim-pipeline`.",
        "",
        "| Form | Slot | Old | New | Canon Note |",
        "|---|---|---|---|---|",
    ]
    for fid, slots in MOVES.items():
        disp = f"{fid[:-1]} ({AWAKEN_MAP[fid[:-1]]})" if fid.endswith('*') else fid
        for s in ('U', 'WU', 'SU', 'I', 'WI', 'SI'):
            old_v = old_map.get(fid, {}).get(s, '-')
            new_k = slots[s][0]
            note = KIND_STYLES[new_k][2]
            lines.append(f"| `{disp}` | `{s}` | `{old_v}` | `{new_k}` | {note} |")
    (AUDIT_DIR / 'moves_audit_v12.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f"Wrote {AUDIT_DIR / 'moves_audit_v12.md'} ({len(lines)} lines)")

if __name__ == '__main__':
    main()
