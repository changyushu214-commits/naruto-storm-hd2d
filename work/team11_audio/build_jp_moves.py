#!/usr/bin/env python3
"""Generate work/team11_audio/jp_moves.js from work/team6_audit/moves_audit_v12.md.
Produces window.V12_JP_MOVES with 6 DISTINCT canon Japanese move names
(spec, upSpec, subSpec, super, upSuper, downSuper) + awaken for all 99 forms.
"""
import json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[2]
AUDIT_MD = ROOT / 'work' / 'team6_audit' / 'moves_audit_v12.md'
CHAR_IDS_JS = pathlib.Path(__file__).resolve().parent / 'char_ids.js'
OUT_JS = pathlib.Path(__file__).resolve().parent / 'jp_moves.js'

# Exact canon Japanese name for every one of the 314 move kinds in moves_audit_v12.md
KIND_TO_JP = {
    'acrobatSevenBlades': '七刀流・アクロバット',
    'adultFlameSword': '炎遁・加具土命の剣',
    'adultSusanooCleaver': '完成体須佐能乎・双刀斬',
    'adultSwordWave': '草薙・雷閃波',
    'airPalmWave': '八卦空掌',
    'allKillingAshBones': '共殺の灰骨',
    'almightyPush': '神羅天征',
    'amaterasuFlames': '天照',
    'amenotejikaraSlash': '天手力・一閃',
    'anbuSilentFlash': '暗部・無音斬',
    'ashuraAvatarArms': '三面六臂・阿修羅掌',
    'ashuraWindOrbs': '風遁・螺旋連弾',
    'asuraMissileSalvo': '修羅道・怪腕ノ火矢',
    'baryonFinalFlare': '重粒子・極光爆砕',
    'baryonJab': '重粒子・削命掌',
    'baryonRasenBurst': '重粒子・螺旋丸',
    'baryonTailWhip': '重粒子・尾撃波',
    'bashosenElemental': '芭蕉扇・五遁烈波',
    'beastMarkingSpray': 'ダイナミック・マーキング',
    'beetleSphere': '秘術・蟲玉',
    'blackReceiverRod': '輪廻・黒棒連撃',
    'blackSecretMachine': '黒秘技・機々一発',
    'bloodScythe': '呪術・死司憑血',
    'bodyFlickerMirage': '瞬身・火炎斬',
    'boilAcidVapor': '沸遁・巧霧の術',
    'boilMistCloud': '沸遁・溶酸霧',
    'bombBlastDance': '火遁・爆風乱舞',
    'borutoStream': 'ボルトストリーム',
    'brackenBoneForest': '早蕨の舞',
    'buddhaHands': '仙法・木遁・真数千手',
    'burningAshCloud': '火遁・灰積焼',
    'butterflyBombFist': '蝶弾爆撃',
    'c2ClayDragon': '起爆粘土・C2ドラゴン',
    'c3Dragon': '起爆粘土・C3',
    'c4Karura': 'C4・カルラ',
    'camelliaBoneSword': '椿の舞',
    'chainSickleSpin': '鎖鎌・旋風斬',
    'chakraScalpel': 'チャクラメス',
    'chakraTrenchSlash': '飛燕・風刃斬',
    'cherryBlossomImpactUlt': '桜花衝・極',
    'cherryBlossomPunch': '桜花衝',
    'cherryGroundShatter': 'しゃーんなろー砕撃',
    'chibakuCore': '地爆天星',
    'chidoriSpear': '千鳥鋭槍',
    'chidoriStream': '千鳥流し',
    'chidoriThrust': '千鳥',
    'clayBird': '起爆粘土・鳥',
    'claySpider': '起爆粘土・蜘蛛',
    'clematisBoneDrill': '鉄線花の舞・花',
    'cloneRush': '多重影分身連撃',
    'cm2BlackChidori': '羽撃く千鳥',
    'cm2OnyxBlast': '呪印・黒雷弾',
    'cm2WingRush': '呪印・黒翼突撃',
    'crowCloneFeint': '烏分身の術',
    'crystalIceMirrorsUlt': '秘術・魔鏡氷晶',
    'daikokutenStorm': '大黒天',
    'deepForestBloom': '木遁・花樹界降臨',
    'deityGates': '仙法・明神門',
    'demonMistExecution': '鬼人・霧斬り',
    'dharmaRing': '秘術・少名毘古那',
    'dmsSusanooSlash': '完成体須佐能乎・神威斬',
    'dragonFlameJutsu': '火遁・龍火の術',
    'drunkenFistFlurry': '酔拳・乱舞',
    'dustBeam': '塵遁・原界剥離の術',
    'dustCubeTrap': '塵遁・原界立方陣',
    'dustDetachmentCube': '塵遁・限界剥離・極',
    'dynamicEntry': 'ダイナミック・エントリー',
    'earthSpearFist': '土遁・土矛',
    'eightBranchesHydra': '八岐の術',
    'eightTailsTwister': '八尾・尾獣八巻',
    'eightTrigrams128': '八卦百二十八掌',
    'eightTrigrams64': '八卦六十四掌',
    'eightyGodsVacuum': '八十神空撃',
    'enmaStaffStrike': '金剛如意・猿魔撃',
    'executionerCleave': '断刀・首斬り包丁',
    'expansiveTruthOrb': '膨張求道玉',
    'falseDarkness': '雷遁・偽暗',
    'fangOverFang': '牙通牙',
    'fingerBoneBullets': '十指穿弾',
    'fiveElementsCombo': '五遁・大連弾の術',
    'fiveFeedingSharks': '水遁・五食鮫',
    'flowerPetalShuriken': '花手裏剣乱舞',
    'fourCrimsonBarrier': '六赤陽陣・尾獣玉',
    'frogKataPalm': '蛙組手・仙掌',
    'ftgKunaiThrow': '飛雷神クナイ',
    'ftgMutualSlash': '飛雷神・互瞬斬',
    'ftgSlice': '飛雷神斬り',
    'gamabuntaOilFlame': '火遁・蝦蟇油炎弾',
    'gate6PeacockRush': '第六景門・孔雀連撃',
    'gateSteamAura': '八門遁甲・蒸気爆',
    'gedoChainBind': '魔像の鎖',
    'gentleFistStep': '柔拳・点穴掌',
    'goemonOilFire': '仙法・五右衛門',
    'goldenWheelSlice': '金輪転生爆',
    'grandFireball': '火遁・豪火球の術',
    'guidingThunder': '飛雷神・導雷',
    'guillotineDrop': '義雷沉怒雷斧',
    'gunbaiReflect': 'うちは返し',
    'gyukiBijuudama': '八尾・尾獣玉',
    'haloDanceFlame': 'うちは流・日暈舞',
    'heavenlyKick': '痛天脚',
    'hiddenLotus': '裏蓮華',
    'hiddenMistShroud': '霧隠れの術',
    'hiddenShadowSnakes': '潜影多蛇手',
    'highCompressionRasen': '圧縮螺旋丸',
    'hirudoraTiger': '昼虎',
    'hirukoTailWhip': 'ヒルコ・毒尾撃',
    'hokageKuramaAvatar': '九喇嘛・顕現咆哮',
    'hokageRasenFlash': '火影・閃光螺旋丸',
    'humanBoulder': '肉弾戦車',
    'hundredHealingsBurst': '忍法創造再生・百豪の術',
    'hundredPuppetsUlt': '赤秘技・百機の操演',
    'hydrificationDash': '水化・突進斬',
    'iceDomeShield': '氷遁・氷牢壁',
    'iceMirrorDash': '魔鏡・閃光斬',
    'iceSenbonRain': '千殺水翔',
    'indraLightningRain': 'インドラ・紫雷雨',
    'indraSusanooArrow': '須佐能乎・インドラの矢',
    'indrasArrow': 'インドラの矢',
    'infiniteTsukuyomi': '無限月読',
    'inkBirdStrike': '超獣偽画・大鳥',
    'inkGodsScroll': '超獣偽画・甲神',
    'inkLionRush': '超獣偽画・獅子',
    'inkOctopusClone': '墨分身・爆煙',
    'inkSnakeBind': '超獣偽画・大蛇縛',
    'inkTigerSeal': '封印術・虎視眈弾',
    'innerSakuraBarrageUlt': 'しゃーんなろー連撃',
    'innerSakuraUpper': '内なるサクラ昇撃',
    'inorganicReanimation': '仙法・無機転生',
    'insectJamming': '寄壊蟲・攪乱陣',
    'ironPyramid': '砂鉄界法',
    'ironSandDrizzle': '砂鉄時雨',
    'isshikiBlackRods': '少名毘古那・黒棒雨',
    'izanamiLoop': 'イザナミ',
    'jashinBloodCircle': '死司憑血・儀式陣',
    'juubitoTruthShield': '求道玉・黒盾撃',
    'kagutsuchiSpikes': '炎遁・加具土命',
    'kaitenSpin': '八卦掌回天',
    'kamuiPhaseStrike': '神威・虚体突撃',
    'kamuiRaikiri': '神威雷切',
    'kamuiShuriken': '神威手裏剣',
    'kamuiWarp': '神威',
    'karmaRasen': '楔・螺旋丸',
    'karmaRasenDan': '螺旋弾',
    'katsuyuAcid': '舌歯粘酸',
    'katsuyuSummonUlt': '口寄せ・カツユ',
    'kawakiArmBlade': '科学忍具・変形刃',
    'kawakiCubeDrop': '大黒天・黒立方',
    'kawakiKarmaBlast': '楔・黒炎撃',
    'kcmChakraArms': '九尾チャクラ手',
    'kcmKuramaBeam': '九喇嘛・尾獣砲',
    'kcmMinatoBijuudama': '九喇嘛・尾獣玉',
    'kcmMiniBijuudama': 'ミニ尾獣玉',
    'kcmPlanetaryRasen': '惑星螺旋丸',
    'kidRasengan': '螺旋丸',
    'kikaichuSwarm': '寄壊蟲の術',
    'kirinStrike': '麒麟',
    'kotoamatsukamiRing': '別天神',
    'kunaiBarrage': 'クナイ乱舞',
    'kunaiFanRain': '操具・雨霰',
    'kunaiTrapWire': '操具・鋼線罠',
    'kuramaTailSweep': '九尾・尾薙ぎ',
    'kuroariTrap': '黒秘技・黒蟻',
    'kusanagiExtend': '草薙の剣・空の太刀',
    'kyuubiClawSlash': '九尾・チャクラ爪撃',
    'kyuubiRoarWave': '九尾・咆哮波',
    'larchBoneBurst': '唐松の舞',
    'lavaBoilCataclysm': '溶沸・二重血継爆',
    'lavaCorrosiveWave': '溶遁・灼熱波',
    'lavaMonsterGlob': '溶遁・溶怪の術',
    'lavaRasenShuriken': '仙法・熔遁螺旋手裏剣',
    'leafHurricane': '木ノ葉旋風',
    'leafRisingWind': '木ノ葉昇風',
    'ligerBomb': '雷我爆弾',
    'lightBoulderFist': '土遁・加重岩の術',
    'lightningElbow': '雷遁・重流暴',
    'lightningHound': '雷遁・雷獣追牙',
    'lightningLariat': '雷犂熱刀',
    'limboBorderJail': '輪墓・辺獄',
    'lionBarrage': '獅子連弾',
    'logDecoyExplosion': '替身・起爆札罠',
    'magnetRasen': '仙法・磁遁螺旋丸',
    'majesticAttireKurama': '威装・須佐能乎',
    'majesticDestroyerFlame': '火遁・豪火滅却',
    'mandaStrike': '口寄せ・マンダ',
    'maskBeam': '地怨虞・最終射撃',
    'massiveRasengan': '仙法・超大玉螺旋丸',
    'megaShark': '水遁・大鮫弾の術',
    'mindDestructionPulse': '心乱身の術',
    'mindTransferWave': '心転身の術',
    'mitoticRegen': '創造再生・治癒陣',
    'mitsukiSnakeLightning': '雷遁・蛇雷',
    'mitsukiWindScythe': '風遁・鎌鼬',
    'momoInukaiTakeru': '犬飼健命',
    'momoPhoenix': '雉狩',
    'momoTakamimusubi': '高皇産霊神',
    'morningPeacock': '朝孔雀',
    'mountainCrusher': '八卦破山撃',
    'mudDragonFlame': '火遁・土龍炎流',
    'mudWallGuard': '土遁・土流壁',
    'nagatoLaserCannon': '修羅ノ攻',
    'nagatoSoulDragon': '幻龍九封尽',
    'needleJizo': '針地蔵',
    'nerveScrambleStrike': '乱身衝',
    'nightGuyDragon': '夜ガイ',
    'nunobokoSword': '天沼矛',
    'odamaRasengan': '大玉螺旋丸',
    'paperBombTrap': '起爆札トラップ',
    'paperLance': '式紙・紙槍',
    'paperOceanUlt': '神の紙者の術',
    'paperShuriken': '紙手裏剣',
    'paperWingDive': '式紙の舞',
    'parasiteSpindle': '寄壊蟲・蟲柱',
    'partialExpansionPalm': '部分倍化の術',
    'passingFang': '通牙',
    'phoenixFlowerShuriken': '火遁・鳳仙花爪紅',
    'planetaryChibaku': '地爆天星・極',
    'poisonFlowerMist': '花吹雪・毒霧',
    'primaryLotus': '表蓮華',
    'protective64Palms': '守護八卦六十四掌',
    'puppetPoisonDarts': '傀儡・毒針雨',
    'raijinFlash': '飛雷神・閃光連撃',
    'raijinRasengan': '飛雷神・二の段',
    'raikiriDash': '雷切',
    'rasenBarrage': '螺旋連丸',
    'rasenshuriken': '風遁・螺旋手裏剣',
    'rashomonGate': '口寄せ・三重羅生門',
    'reaperDeathSeal': '屍鬼封尽',
    'sageDoubleRasen': '仙法・大玉螺旋連丸',
    'sageRasenShuriken': '仙法・風遁螺旋手裏剣',
    'sageSnakeDragonUlt': '仙法・白蛇龍撃',
    'sageSnakeLightningUlt': '仙人モード・蛇雷極',
    'sageTayuyaFlute': '魔笛・夢幻音鎖',
    'sageWhiteRage': '仙法・白激の術',
    'samehadaDrain': '鮫肌・削り斬り',
    'sandCoffin': '砂縛柩',
    'sandMausoleum': '砂漠層大葬',
    'sandShieldRing': '砂の鎧',
    'sandShuriken': '砂手裏剣',
    'sandTsunami': '流砂瀑流',
    'sandWave': '砂瀑送葬',
    'sanshouoShield': '傀儡・山椒魚',
    'saradaChidoriBurst': '雷遁・千鳥',
    'saradaFireball': '火遁・豪火球の術',
    'saradaShannaroSlam': 'しゃーんなろー桜花衝',
    'searingMigraine': '火遁・頭刻苦',
    'sekizoCannon': '夕象',
    'shadowPitfallUlt': '影首縛り・起爆葬',
    'shadowPossession': '影真似の術',
    'shadowSewing': '影縫い',
    'shadowStrangle': '影首縛りの術',
    'shisuiSusanooDrill': '須佐能乎・九十九',
    'shukakuSandSpear': '守鶴の矛',
    'shurikenShadowClone': '手裏剣影分身の術',
    'silentMistBlade': '無音殺人術',
    'silverWheelRebirth': '銀輪転生爆',
    'sixPathsUltraShuriken': '六道・超大玉螺旋手裏剣',
    'sixTailsBijuudamaUlt': '六尾・極大尾獣玉',
    'sixTailsBoneSlam': '六尾・骸骨砕撃',
    'sixTailsClaw': '六尾・紅蓮爪撃',
    'sixTailsOrb': '六尾・尾獣玉',
    'spikyBoulder': '肉弾針戦車',
    'stormReleaseFang': '仙法・嵐遁光牙',
    'superExpansionSlam': '超倍化の術',
    'susanooFlameArrow': '須佐能乎・炎の矢',
    'susanooRibSlash': '須佐能乎・斬撃',
    'susanooTwinSlash': '完成体・須佐能乎',
    'swampUnderworld': '土遁・黄泉沼',
    'tandemPaperBombs': '互乗起爆札',
    'tenTailsCataclysm': '十尾・天変地異',
    'tenseiganOrbs': '転生眼・求道玉',
    'threeHeadedWolf': '人獣混合変化・三頭狼',
    'toadFlameBullet': '火遁・蝦蟇油炎弾',
    'totsukaBlade': '十拳剣',
    'tripleScytheThrow': '三連大鎌',
    'truthSeekerOrb': '求道玉',
    'tsukuyomiMoon': '月読',
    'twinDragonScrolls': '双昇龍',
    'twinLionsFist': '柔歩双獅拳',
    'twinMeteors': '天碍震星',
    'twoHeadedWolf': '牙狼牙',
    'universalPull': '万象天引',
    'upRasengan': '昇天螺旋丸',
    'uzumakiBarrage': 'うずまきナルト連弾',
    'vanishingRasengan': '消える螺旋丸',
    'vermilionRasengan': '朱き螺旋丸',
    'waterArmCrush': '水遁・豪水腕の術',
    'waterBlobGuard': '水化の術',
    'waterDemonWave': '水化・大津波',
    'waterDragonBullet': '水遁・水龍弾',
    'waterDragonFang': '水遁・水龍弾の術',
    'waterDragonWall': '水遁・水陣壁',
    'waterGreatSword': '水斬・首斬り包丁',
    'waterGunShot': '水鉄砲の術',
    'waterPillarWall': '水遁・水陣柱',
    'waterPrisonOrb': '水牢の術',
    'waterPrisonSharkDome': '水遁・大爆水衝波',
    'waterSeveringWave': '水遁・水断波',
    'waterSharkBullet': '水遁・水鮫弾の術',
    'weaselKamaitachi': '口寄せ・斬り斬り舞',
    'welcomingApproach': '来迎・千手殺',
    'whiteLightBlade': '白牙の小太刀',
    'windNetGust': '風遁・掛け網',
    'windScytheFan': '風遁・カマイタチの術',
    'windSeaDragon': '風遁・大カマイタチ',
    'woodBeamSnare': '木遁・木錠壁',
    'woodCuttingSprigs': '木遁・挿し木の術',
    'woodDomedWall': '木遁・樹海壁',
    'woodDragon': '木遁・木龍の術',
    'woodFourPillar': '木遁・四柱牢の術',
    'woodGolemPunch': '木遁・木人の術',
    'woodHokageSeal': '火影式耳順術・廓庵入鄽垂手',
    'yasakaMagatama': '八坂ノ勾玉',
}

# Explicit overrides requested in #89 + extra non-audit forms (ems_sasuke, guy_gate6, guy_gate7)
EXPLICIT_OVERRIDES = {
    'naruto': {
        'super': '螺旋丸!!',
        'upSuper': '風遁・螺旋手裏剣!!',
        'downSuper': '超大玉螺旋丸!!',
    },
    'sasuke': {
        'super': '千鳥!!',
        'upSuper': '麒麟!!',
        'downSuper': '須佐能乎・炎雷!!',
    },
    'tsunade': {
        'super': '痛天脚!!',
        'upSuper': '怪力乱神掌!!',
        'downSuper': '口寄せ・カツユ!!',
    },
    'tobirama': {
        'super': '水遁・水龍弾!!',
        'upSuper': '飛雷神斬り!!',
        'downSuper': '互乗起爆札!!',
    },
    'ems_sasuke': {
        'spec': '天照',
        'upSpec': '千鳥鋭槍',
        'subSpec': '炎遁・加具土命',
        'super': '炎遁・須佐能乎加具土命!!',
        'upSuper': '須佐能乎・炎の矢!!',
        'downSuper': '完成体須佐能乎・黒炎斬!!',
    },
    'guy_gate6': {
        'spec': '木ノ葉剛力旋風',
        'upSpec': '木ノ葉昇風',
        'subSpec': 'ダイナミック・エントリー',
        'super': '朝孔雀!!',
        'upSuper': '第六景門・孔雀昇連撃!!',
        'downSuper': '第六景門・烈火墜撃!!',
    },
    'guy_gate7': {
        'spec': '木ノ葉大旋風',
        'upSpec': '朝孔雀・昇撃',
        'subSpec': '第七驚門・気迫衝',
        'super': '昼虎!!',
        'upSuper': '第七驚門・蒼龍昇破!!',
        'downSuper': '第七驚門・轟雷砕!!',
    },
}

# Explicit canon aerial super (airSuper / AI) names for the 5 non-48f forms
# plus disambiguated aerial variants for forms whose all94.json AI.jp_name
# matched an existing ground move slot.
AIR_SUPER_OVERRIDES = {
    # 5 forms not in all94.json
    'yamato': '木遁・大樹林墜撃!!',
    'zabuza': '断刀・首斬り空墜斬!!',
    'ems_sasuke': '炎遁・天照空墜撃!!',
    'guy_gate6': '朝孔雀・空中乱打!!',
    'guy_gate7': '昼虎・天墜衝!!',
    # Disambiguated from super/upSuper/downSuper
    'rocklee': '空中・表蓮華!!',
    'rocklee_kid': '空中・表蓮華!!',
    'sage_hashirama': '仙法・明神門・天降!!',
    'sage_naruto': '仙法・螺旋手裏剣・空投!!',
    'sarada': '火遁・豪火球・空襲!!',
    'sasori': '砂鉄時雨・天降!!',
    'sasuke_kid': '獅子連弾・空墜!!',
    'shino_kid': '秘術・蟲玉・空降!!',
    'toneri': '銀輪転生爆・天墜!!',
    'tsunade': '痛天脚・空墜!!',
    # Disambiguated from spec/upSpec/subSpec
    'guy': '空襲・ダイナミックエントリー!!',
    'itachi': '火遁・鳳仙花爪紅・空!!',
    'kankuro': '傀儡・毒針雨・空襲!!',
    'rinne_sasuke': '炎遁・加具土命・天墜!!',
    'sasuke': '千鳥鋭槍・空貫!!',
    'tobirama': '水遁・水断波・空斬!!',
    'valley_madara': '火遁・豪火滅却・天降!!',
    'war_obito': '火遁・爆風乱舞・空襲!!',
}

ALL94_JSON = ROOT / 'work' / '_v132_audit' / 'all94.json'

SLOT_MAP = {
    'U': 'spec',
    'WU': 'upSpec',
    'SU': 'subSpec',
    'I': 'super',
    'WI': 'upSuper',
    'SI': 'downSuper',
}
GROUND_SLOTS = ['spec', 'upSpec', 'subSpec', 'super', 'upSuper', 'downSuper']
SLOT_ORDER = ['spec', 'upSpec', 'subSpec', 'super', 'upSuper', 'downSuper', 'airSuper']
SUPER_SLOTS = {'super', 'upSuper', 'downSuper', 'airSuper'}
DISAMBIG_SUFFIX = {
    'spec': '・壱',
    'upSpec': '・昇',
    'subSpec': '・裏',
    'super': '・真',
    'upSuper': '・天',
    'downSuper': '・極',
    'airSuper': '・空',
}

def main():
    char_ids = json.loads(re.search(r'V12_CHAR_IDS=(\[.*?\]);', CHAR_IDS_JS.read_text()).group(1))
    # Pull awaken lines from engine_v12_part.js V12_CALLOUTS so they stay 100% consistent
    eng_txt = (pathlib.Path(__file__).resolve().parent / 'engine_v12_part.js').read_text()
    aw_map = {}
    for m in re.finditer(r"^\s*([a-z0-9_]+)\s*:\s*\{[^}]*aw:\s*'([^']+)'", eng_txt, re.M):
        aw_map[m.group(1)] = m.group(2)

    all94 = json.loads(ALL94_JSON.read_text(encoding='utf-8')) if ALL94_JSON.exists() else {}

    # Parse moves_audit_v12.md
    audit = {}
    missing_kinds = set()
    for l in AUDIT_MD.read_text().splitlines():
        m = re.match(r'\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|\s*`[^`]*`\s*\|\s*`([^`]+)`\s*\|\s*(.*?)\s*\|', l)
        if not m:
            continue
        form_raw, slot_raw, kind, _note = m.groups()
        m2 = re.search(r'\(([^)]+)\)', form_raw)
        fid = m2.group(1) if m2 else form_raw
        slot = SLOT_MAP[slot_raw]
        if kind not in KIND_TO_JP:
            missing_kinds.add(kind)
        audit.setdefault(fid, {})[slot] = KIND_TO_JP.get(kind, kind)

    assert not missing_kinds, f'Unmapped kinds: {sorted(missing_kinds)}'

    jp_moves = {}
    for cid in char_ids:
        entry = {}
        src = audit.get(cid, {})
        ov = EXPLICIT_OVERRIDES.get(cid, {})
        for s in GROUND_SLOTS:
            if s in ov:
                entry[s] = ov[s]
            else:
                base = src.get(s, '忍術')
                entry[s] = (base + '!!') if s in SUPER_SLOTS and not base.endswith('!') else base
        # Guarantee all 6 ground slots have DISTINCT Japanese names; process supers FIRST so iconic super names stay clean
        seen = set()
        for s in ['super', 'upSuper', 'downSuper', 'spec', 'upSpec', 'subSpec']:
            raw = entry[s]
            norm = raw.rstrip('!！')
            if norm in seen:
                norm2 = norm + DISAMBIG_SUFFIX[s]
                entry[s] = (norm2 + '!!') if s in SUPER_SLOTS else norm2
                norm = norm2
            seen.add(norm)
        # Populate airSuper (AI) from AIR_SUPER_OVERRIDES or all94.json moves_physics.AI.jp_name
        ai_raw = AIR_SUPER_OVERRIDES.get(cid)
        if not ai_raw and cid in all94:
            ai_raw = all94[cid].get('moves_physics', {}).get('AI', {}).get('jp_name', '')
        if not ai_raw:
            ai_raw = entry['super'].rstrip('!！') + '・空!!'
        if not ai_raw.endswith('!') and not ai_raw.endswith('！'):
            ai_raw = ai_raw + '!!'
        ai_norm = ai_raw.rstrip('!！')
        if ai_norm in seen:
            ai_norm = ai_norm + DISAMBIG_SUFFIX['airSuper']
            ai_raw = ai_norm + '!!'
        seen.add(ai_norm)
        entry['airSuper'] = ai_raw
        entry['awaken'] = aw_map.get(cid, '覚醒!!')
        assert len({entry[s].rstrip('!！') for s in SLOT_ORDER}) == 7, f'Duplicate slot names for {cid}: {entry}'
        jp_moves[cid] = entry

    js = (
        '// Auto-generated from work/team6_audit/moves_audit_v12.md + work/_v132_audit/all94.json by work/team11_audio/build_jp_moves.py\n'
        '// 7 DISTINCT canon Japanese move names (spec/upSpec/subSpec/super/upSuper/downSuper/airSuper) + awaken for all 99 forms.\n'
        'window.V12_JP_MOVES=' + json.dumps(jp_moves, ensure_ascii=False, separators=(',', ':')) + ';\n'
    )
    OUT_JS.write_text(js, encoding='utf-8')
    print(f'wrote {OUT_JS.name}: {len(jp_moves)} forms, {len(js)} bytes')

if __name__ == '__main__':
    main()
