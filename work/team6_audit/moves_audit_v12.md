# V12 Canon Move Audit (All 96 Forms: 80 Base + 16 Awakened)

- Scope: `U`, `W+U`, `S+U`, `I`, `W+I`, `S+I` for all 80 selectable fighters + 16 awakened forms (`*`).
- Guarantees:
  1. Every form's `I`, `W+I`, `S+I` uses **3 distinct visual kinds** (zero shared kind/image across super slots).
  2. Zero forbidden cross-character kinds (`shark`/`megaShark` only Kisame; `clay`/`clayBird`/`c3Dragon` only Deidara; `peacock`/`morningPeacock` only Guy/Lee adult 6th gate; `tsukuyomiMoon` only Itachi; `buddhaHands` only Hashirama; `ironPyramid` only Sasori; `so6pShuriken` only Naruto; `indrasBow` only Rinne/Adult Sasuke & Indra).
  3. All 15 Kid forms use Part-1 canon moves.
  4. 314 procedural styled kinds registered in `V12_KIND_STYLE` (manifest in `work/team6_audit/vfx_kinds_v12.json` for `@vfx-art`).
  5. 96 victory pose descriptions + short call-out IDs saved in `work/team6_audit/victory_profiles_v12.json` for `@audio` & `@anim-pipeline`.

| Form | Slot | Old | New | Canon Note |
|---|---|---|---|---|
| `naruto_kid` | `U` | `-` | `kunaiBarrage` | Fan of throwing kunai with steel glints |
| `naruto_kid` | `WU` | `-` | `upRasengan` | Rising swirling blue chakra Rasengan uppercut |
| `naruto_kid` | `SU` | `-` | `cloneRush` | Multi shadow-clone dash rush with white smoke puffs |
| `naruto_kid` | `I` | `-` | `kidRasengan` | Compact swirling blue Rasengan sphere |
| `naruto_kid` | `WI` | `-` | `uzumakiBarrage` | Shadow clone aerial launch & heel-drop barrage |
| `naruto_kid` | `SI` | `-` | `vermilionRasengan` | Crimson 1-tail Vermilion Rasengan orb |
| `naruto_kid (kurama_naruto)` | `U` | `-` | `kyuubiClawSlash` | Wild crimson 1-tail chakra claw slash |
| `naruto_kid (kurama_naruto)` | `WU` | `-` | `kyuubiClawSlash` | Wild crimson 1-tail chakra claw slash |
| `naruto_kid (kurama_naruto)` | `SU` | `-` | `kyuubiRoarWave` | Red bubbling Kyuubi chakra shockwave roar |
| `naruto_kid (kurama_naruto)` | `I` | `-` | `kyuubiClawSlash` | Wild crimson 1-tail chakra claw slash |
| `naruto_kid (kurama_naruto)` | `WI` | `-` | `kyuubiRoarWave` | Red bubbling Kyuubi chakra shockwave roar |
| `naruto_kid (kurama_naruto)` | `SI` | `-` | `vermilionRasengan` | Crimson 1-tail Vermilion Rasengan orb |
| `naruto` | `U` | `-` | `cloneRush` | Multi shadow-clone dash rush with white smoke puffs |
| `naruto` | `WU` | `-` | `upRasengan` | Rising swirling blue chakra Rasengan uppercut |
| `naruto` | `SU` | `-` | `kunaiBarrage` | Fan of throwing kunai with steel glints |
| `naruto` | `I` | `-` | `odamaRasengan` | Giant Odama Rasengan bright cyan vortex |
| `naruto` | `WI` | `-` | `rasenBarrage` | Twin giant Rasengan barrage |
| `naruto` | `SI` | `-` | `rasenshuriken` | Spinning 4-blade Wind Release Rasenshuriken |
| `naruto (kcm_naruto)` | `U` | `-` | `kcmChakraArms` | Golden translucent KCM chakra grab arms |
| `naruto (kcm_naruto)` | `WU` | `-` | `kcmMiniBijuudama` | Golden-black mini Tailed Beast Bomb |
| `naruto (kcm_naruto)` | `SU` | `-` | `kcmChakraArms` | Golden translucent KCM chakra grab arms |
| `naruto (kcm_naruto)` | `I` | `-` | `kcmPlanetaryRasen` | Planetary Rasengan with orbiting mini-spheres |
| `naruto (kcm_naruto)` | `WI` | `-` | `kcmMiniBijuudama` | Golden-black mini Tailed Beast Bomb |
| `naruto (kcm_naruto)` | `SI` | `-` | `kcmKuramaBeam` | Golden Kurama chakra laser beam |
| `sage_naruto` | `U` | `-` | `frogKataPalm` | Invisible natural-energy Frog Kumite shock palm |
| `sage_naruto` | `WU` | `-` | `upRasengan` | Rising swirling blue chakra Rasengan uppercut |
| `sage_naruto` | `SU` | `-` | `gamabuntaOilFlame` | Toad summon oil-flame torrent blast |
| `sage_naruto` | `I` | `-` | `sageDoubleRasen` | Sage Art Giant Twin Rasengan |
| `sage_naruto` | `WI` | `-` | `gamabuntaOilFlame` | Toad summon oil-flame torrent blast |
| `sage_naruto` | `SI` | `-` | `sageRasenShuriken` | Sage Art Wind Rasenshuriken |
| `sage_naruto (sixtails_naruto)` | `U` | `-` | `sixTailsOrb` | Compressed black-red Six-Tails Bijuu-dama |
| `sage_naruto (sixtails_naruto)` | `WU` | `-` | `sixTailsClaw` | Six-Tails skeletal crimson bone-claw wave |
| `sage_naruto (sixtails_naruto)` | `SU` | `-` | `sixTailsBoneSlam` | Skeletal ribcage ground-slam shockwave |
| `sage_naruto (sixtails_naruto)` | `I` | `-` | `sixTailsClaw` | Six-Tails skeletal crimson bone-claw wave |
| `sage_naruto (sixtails_naruto)` | `WI` | `-` | `sixTailsBoneSlam` | Skeletal ribcage ground-slam shockwave |
| `sage_naruto (sixtails_naruto)` | `SI` | `-` | `sixTailsBijuudamaUlt` | Massive Six-Tails crimson Bijuu-dama cannon |
| `sixpaths_naruto` | `U` | `-` | `truthSeekerOrb` | Pitch-black Truth-Seeking Orb with white halo |
| `sixpaths_naruto` | `WU` | `-` | `magnetRasen` | Magnet Release cursed-seal Shukaku Rasengan |
| `sixpaths_naruto` | `SU` | `-` | `truthSeekerOrb` | Pitch-black Truth-Seeking Orb with white halo |
| `sixpaths_naruto` | `I` | `-` | `magnetRasen` | Magnet Release cursed-seal Shukaku Rasengan |
| `sixpaths_naruto` | `WI` | `-` | `lavaRasenShuriken` | Lava Release Rasenshuriken blazing orange |
| `sixpaths_naruto` | `SI` | `-` | `sixPathsUltraShuriken` | Six Paths Ultra-Big Ball Rasenshuriken |
| `hokage_naruto` | `U` | `-` | `hokageRasenFlash` | Hokage high-speed golden Rasengan dash |
| `hokage_naruto` | `WU` | `-` | `kuramaTailSweep` | Giant Kurama spectral tail sweep |
| `hokage_naruto` | `SU` | `-` | `kcmChakraArms` | Golden translucent KCM chakra grab arms |
| `hokage_naruto` | `I` | `-` | `odamaRasengan` | Giant Odama Rasengan bright cyan vortex |
| `hokage_naruto` | `WI` | `-` | `rasenshuriken` | Spinning 4-blade Wind Release Rasenshuriken |
| `hokage_naruto` | `SI` | `-` | `hokageKuramaAvatar` | Full Kurama golden chakra avatar roar |
| `hokage_naruto (baryon)` | `U` | `-` | `baryonJab` | Blazing crimson-gold Baryon life-drain fist |
| `hokage_naruto (baryon)` | `WU` | `-` | `baryonTailWhip` | Baryon Mode crimson plasma tail whip |
| `hokage_naruto (baryon)` | `SU` | `-` | `baryonTailWhip` | Baryon Mode crimson plasma tail whip |
| `hokage_naruto (baryon)` | `I` | `-` | `baryonJab` | Blazing crimson-gold Baryon life-drain fist |
| `hokage_naruto (baryon)` | `WI` | `-` | `baryonRasenBurst` | Baryon Mode compressed solar Rasengan |
| `hokage_naruto (baryon)` | `SI` | `-` | `baryonFinalFlare` | Baryon Mode blinding crimson-gold pillar |
| `sasuke_kid` | `U` | `-` | `grandFireball` | Uchiha Great Fireball blazing orange sphere |
| `sasuke_kid` | `WU` | `-` | `lionBarrage` | Lions Barrage aerial combo slam |
| `sasuke_kid` | `SU` | `-` | `kunaiBarrage` | Fan of throwing kunai with steel glints |
| `sasuke_kid` | `I` | `-` | `chidoriThrust` | Chirping blue lightning Chidori pierce |
| `sasuke_kid` | `WI` | `-` | `dragonFlameJutsu` | Linear Dragon Flame Technique stream |
| `sasuke_kid` | `SI` | `-` | `lionBarrage` | Lions Barrage aerial combo slam |
| `sasuke_kid (cm2_sasuke)` | `U` | `-` | `cm2OnyxBlast` | Curse Mark 2 dark lightning sphere |
| `sasuke_kid (cm2_sasuke)` | `WU` | `-` | `cm2WingRush` | Curse Mark 2 clawed wing dive |
| `sasuke_kid (cm2_sasuke)` | `SU` | `-` | `cm2WingRush` | Curse Mark 2 clawed wing dive |
| `sasuke_kid (cm2_sasuke)` | `I` | `-` | `cm2WingRush` | Curse Mark 2 clawed wing dive |
| `sasuke_kid (cm2_sasuke)` | `WI` | `-` | `cm2OnyxBlast` | Curse Mark 2 dark lightning sphere |
| `sasuke_kid (cm2_sasuke)` | `SI` | `-` | `cm2BlackChidori` | Dark-purple Curse Mark 2 Lamenting Chidori |
| `sasuke` | `U` | `-` | `grandFireball` | Uchiha Great Fireball blazing orange sphere |
| `sasuke` | `WU` | `-` | `chidoriSpear` | Long-range Chidori Sharp Spear blade |
| `sasuke` | `SU` | `-` | `chidoriStream` | 360-degree Chidori Nagashi lightning field |
| `sasuke` | `I` | `-` | `chidoriThrust` | Chirping blue lightning Chidori pierce |
| `sasuke` | `WI` | `-` | `chidoriSpear` | Long-range Chidori Sharp Spear blade |
| `sasuke` | `SI` | `-` | `kirinStrike` | Sky-descending lightning dragon Kirin |
| `sasuke (taka_sasuke)` | `U` | `-` | `amaterasuFlames` | Inextinguishable black Amaterasu fire |
| `sasuke (taka_sasuke)` | `WU` | `-` | `susanooRibSlash` | Purple skeletal Susanoo blade slash |
| `sasuke (taka_sasuke)` | `SU` | `-` | `kagutsuchiSpikes` | Blaze Release Kagutsuchi black flame spikes |
| `sasuke (taka_sasuke)` | `I` | `-` | `susanooRibSlash` | Purple skeletal Susanoo blade slash |
| `sasuke (taka_sasuke)` | `WI` | `-` | `kagutsuchiSpikes` | Blaze Release Kagutsuchi black flame spikes |
| `sasuke (taka_sasuke)` | `SI` | `-` | `susanooFlameArrow` | Susanoo bow firing black-flame arrow |
| `rinne_sasuke` | `U` | `-` | `kagutsuchiSpikes` | Blaze Release Kagutsuchi black flame spikes |
| `rinne_sasuke` | `WU` | `-` | `chidoriSpear` | Long-range Chidori Sharp Spear blade |
| `rinne_sasuke` | `SU` | `-` | `amenotejikaraSlash` | Instant space-swap Rinnegan sword slash |
| `rinne_sasuke` | `I` | `-` | `amaterasuFlames` | Inextinguishable black Amaterasu fire |
| `rinne_sasuke` | `WI` | `-` | `planetaryChibaku` | Rinnegan Chibaku Tensei gravity sphere |
| `rinne_sasuke` | `SI` | `-` | `indrasArrow` | Ultimate Susanoo lightning Indra Arrow |
| `adult_sasuke` | `U` | `-` | `adultSwordWave` | Wandering Sasuke Kusanagi lightning wave |
| `adult_sasuke` | `WU` | `-` | `chidoriThrust` | Chirping blue lightning Chidori pierce |
| `adult_sasuke` | `SU` | `-` | `amenotejikaraSlash` | Instant space-swap Rinnegan sword slash |
| `adult_sasuke` | `I` | `-` | `adultFlameSword` | Blaze Release Kagutsuchi great sword |
| `adult_sasuke` | `WI` | `-` | `adultSusanooCleaver` | Perfect Susanoo dual katana shockwave |
| `adult_sasuke` | `SI` | `-` | `indrasArrow` | Ultimate Susanoo lightning Indra Arrow |
| `guy` | `U` | `-` | `leafHurricane` | Spinning green Leaf Hurricane kick |
| `guy` | `WU` | `-` | `leafRisingWind` | Upward Leaf Rising Wind anti-air kick |
| `guy` | `SU` | `-` | `dynamicEntry` | Blazing flying kick Dynamic Entry |
| `guy` | `I` | `-` | `morningPeacock` | 6th Gate Morning Peacock fiery punch volley |
| `guy` | `WI` | `-` | `hirudoraTiger` | 7th Gate Daytime Tiger white-blue air cannon |
| `guy` | `SI` | `-` | `gateSteamAura` | Eight Gates emerald steam shockwave |
| `guy (guy_gate8)` | `U` | `-` | `sekizoCannon` | 8th Gate Evening Elephant crimson air punch |
| `guy (guy_gate8)` | `WU` | `-` | `sekizoCannon` | 8th Gate Evening Elephant crimson air punch |
| `guy (guy_gate8)` | `SU` | `-` | `gateSteamAura` | Eight Gates emerald steam shockwave |
| `guy (guy_gate8)` | `I` | `-` | `sekizoCannon` | 8th Gate Evening Elephant crimson air punch |
| `guy (guy_gate8)` | `WI` | `-` | `gateSteamAura` | Eight Gates emerald steam shockwave |
| `guy (guy_gate8)` | `SI` | `-` | `nightGuyDragon` | 8th Gate Night Guy crimson blood-dragon kick |
| `rocklee` | `U` | `-` | `leafHurricane` | Spinning green Leaf Hurricane kick |
| `rocklee` | `WU` | `-` | `leafRisingWind` | Upward Leaf Rising Wind anti-air kick |
| `rocklee` | `SU` | `-` | `drunkenFistFlurry` | Unpredictable drunken-fist flurry |
| `rocklee` | `I` | `-` | `primaryLotus` | Primary Lotus high-speed downward spiral |
| `rocklee` | `WI` | `-` | `hiddenLotus` | 5th Gate Hidden Lotus sonic boom strike |
| `rocklee` | `SI` | `-` | `gate6PeacockRush` | 6th Gate Lee blazing emerald-fire rush |
| `rocklee (gate6_lee)` | `U` | `-` | `gate6PeacockRush` | 6th Gate Lee blazing emerald-fire rush |
| `rocklee (gate6_lee)` | `WU` | `-` | `leafRisingWind` | Upward Leaf Rising Wind anti-air kick |
| `rocklee (gate6_lee)` | `SU` | `-` | `gateSteamAura` | Eight Gates emerald steam shockwave |
| `rocklee (gate6_lee)` | `I` | `-` | `primaryLotus` | Primary Lotus high-speed downward spiral |
| `rocklee (gate6_lee)` | `WI` | `-` | `hiddenLotus` | 5th Gate Hidden Lotus sonic boom strike |
| `rocklee (gate6_lee)` | `SI` | `-` | `morningPeacock` | 6th Gate Morning Peacock fiery punch volley |
| `rocklee_kid` | `U` | `-` | `leafHurricane` | Spinning green Leaf Hurricane kick |
| `rocklee_kid` | `WU` | `-` | `leafRisingWind` | Upward Leaf Rising Wind anti-air kick |
| `rocklee_kid` | `SU` | `-` | `drunkenFistFlurry` | Unpredictable drunken-fist flurry |
| `rocklee_kid` | `I` | `-` | `dynamicEntry` | Blazing flying kick Dynamic Entry |
| `rocklee_kid` | `WI` | `-` | `primaryLotus` | Primary Lotus high-speed downward spiral |
| `rocklee_kid` | `SI` | `-` | `hiddenLotus` | 5th Gate Hidden Lotus sonic boom strike |
| `sakura` | `U` | `-` | `cherryBlossomPunch` | Chakra-enhanced super-strength pink shock fist |
| `sakura` | `WU` | `-` | `cherryBlossomPunch` | Chakra-enhanced super-strength pink shock fist |
| `sakura` | `SU` | `-` | `cherryGroundShatter` | Ground-shattering crater shockwave with petals |
| `sakura` | `I` | `-` | `cherryGroundShatter` | Ground-shattering crater shockwave with petals |
| `sakura` | `WI` | `-` | `hundredHealingsBurst` | Byakugo Seal green-pink healing shockwave |
| `sakura` | `SI` | `-` | `cherryBlossomImpactUlt` | Massive pink crater eruption & petal storm |
| `sakura_kid` | `U` | `-` | `kunaiTrapWire` | Wire-rigged kunai trap barrage |
| `sakura_kid` | `WU` | `-` | `innerSakuraUpper` | Comedic fiery Inner Sakura uppercut |
| `sakura_kid` | `SU` | `-` | `logDecoyExplosion` | Substitution log paper-bomb trap blast |
| `sakura_kid` | `I` | `-` | `innerSakuraUpper` | Comedic fiery Inner Sakura uppercut |
| `sakura_kid` | `WI` | `-` | `logDecoyExplosion` | Substitution log paper-bomb trap blast |
| `sakura_kid` | `SI` | `-` | `innerSakuraBarrageUlt` | Cha! Inner Sakura furious flurry impact |
| `tsunade` | `U` | `-` | `heavenlyKick` | Tsunade Heavenly Foot of Pain (痛天腳) heel-drop crater |
| `tsunade` | `WU` | `-` | `nerveScrambleStrike` | Body Pathway Derangement green chakra palm |
| `tsunade` | `SU` | `-` | `katsuyuAcid` | Katsuyu slug corrosive acid spray |
| `tsunade` | `I` | `-` | `heavenlyKick` | Tsunade Heavenly Foot of Pain (痛天腳) heel-drop crater |
| `tsunade` | `WI` | `-` | `mitoticRegen` | Creation Rebirth Byakugo emerald healing aura |
| `tsunade` | `SI` | `-` | `katsuyuSummonUlt` | Giant Katsuyu slug summon acid & healing shockwave |
| `hinata` | `U` | `-` | `airPalmWave` | Eight Trigrams Vacuum Palm compressed air blast |
| `hinata` | `WU` | `-` | `gentleFistStep` | Gentle Step chakra palm thrust |
| `hinata` | `SU` | `-` | `protective64Palms` | Protective Eight Trigrams 64 Palms chakra dome |
| `hinata` | `I` | `-` | `twinLionsFist` | Twin Lion Fists glowing purple chakra lion heads |
| `hinata` | `WI` | `-` | `protective64Palms` | Protective Eight Trigrams 64 Palms chakra dome |
| `hinata` | `SI` | `-` | `eightTrigrams64` | Spinning Bagua floor array + 64-palm barrage |
| `hinata_kid` | `U` | `-` | `airPalmWave` | Eight Trigrams Vacuum Palm compressed air blast |
| `hinata_kid` | `WU` | `-` | `gentleFistStep` | Gentle Step chakra palm thrust |
| `hinata_kid` | `SU` | `-` | `protective64Palms` | Protective Eight Trigrams 64 Palms chakra dome |
| `hinata_kid` | `I` | `-` | `gentleFistStep` | Gentle Step chakra palm thrust |
| `hinata_kid` | `WI` | `-` | `protective64Palms` | Protective Eight Trigrams 64 Palms chakra dome |
| `hinata_kid` | `SI` | `-` | `eightTrigrams64` | Spinning Bagua floor array + 64-palm barrage |
| `neji` | `U` | `-` | `airPalmWave` | Eight Trigrams Vacuum Palm compressed air blast |
| `neji` | `WU` | `-` | `mountainCrusher` | Eight Trigrams Mountain Crusher heavy palm |
| `neji` | `SU` | `-` | `kaitenSpin` | Eight Trigrams Palms Revolving Heaven dome |
| `neji` | `I` | `-` | `mountainCrusher` | Eight Trigrams Mountain Crusher heavy palm |
| `neji` | `WI` | `-` | `kaitenSpin` | Eight Trigrams Palms Revolving Heaven dome |
| `neji` | `SI` | `-` | `eightTrigrams128` | Eight Trigrams 128 Palms blinding white-blue array |
| `neji_kid` | `U` | `-` | `airPalmWave` | Eight Trigrams Vacuum Palm compressed air blast |
| `neji_kid` | `WU` | `-` | `gentleFistStep` | Gentle Step chakra palm thrust |
| `neji_kid` | `SU` | `-` | `kaitenSpin` | Eight Trigrams Palms Revolving Heaven dome |
| `neji_kid` | `I` | `-` | `airPalmWave` | Eight Trigrams Vacuum Palm compressed air blast |
| `neji_kid` | `WI` | `-` | `kaitenSpin` | Eight Trigrams Palms Revolving Heaven dome |
| `neji_kid` | `SI` | `-` | `eightTrigrams64` | Spinning Bagua floor array + 64-palm barrage |
| `kiba` | `U` | `-` | `fangOverFang` | Double spinning Fang Over Fang drill |
| `kiba` | `WU` | `-` | `passingFang` | High-speed claw dash Tunneling Fang |
| `kiba` | `SU` | `-` | `beastMarkingSpray` | Dynamic Marking blinding mist |
| `kiba` | `I` | `-` | `passingFang` | High-speed claw dash Tunneling Fang |
| `kiba` | `WI` | `-` | `twoHeadedWolf` | Giant Two-Headed Wolf crimson tornado |
| `kiba` | `SI` | `-` | `threeHeadedWolf` | Three-Headed Wolf massive crimson vortex |
| `kiba_kid` | `U` | `-` | `fangOverFang` | Double spinning Fang Over Fang drill |
| `kiba_kid` | `WU` | `-` | `passingFang` | High-speed claw dash Tunneling Fang |
| `kiba_kid` | `SU` | `-` | `beastMarkingSpray` | Dynamic Marking blinding mist |
| `kiba_kid` | `I` | `-` | `fangOverFang` | Double spinning Fang Over Fang drill |
| `kiba_kid` | `WI` | `-` | `passingFang` | High-speed claw dash Tunneling Fang |
| `kiba_kid` | `SI` | `-` | `twoHeadedWolf` | Giant Two-Headed Wolf crimson tornado |
| `shino` | `U` | `-` | `kikaichuSwarm` | Homing black Kikaichu insect stream |
| `shino` | `WU` | `-` | `kikaichuSwarm` | Homing black Kikaichu insect stream |
| `shino` | `SU` | `-` | `insectJamming` | Disorienting insect cloud around caster |
| `shino` | `I` | `-` | `kikaichuSwarm` | Homing black Kikaichu insect stream |
| `shino` | `WI` | `-` | `parasiteSpindle` | Giant spiraling insect vortex devour |
| `shino` | `SI` | `-` | `beetleSphere` | Trapping Kikaichu chakra-draining sphere |
| `shino_kid` | `U` | `-` | `kikaichuSwarm` | Homing black Kikaichu insect stream |
| `shino_kid` | `WU` | `-` | `kikaichuSwarm` | Homing black Kikaichu insect stream |
| `shino_kid` | `SU` | `-` | `insectJamming` | Disorienting insect cloud around caster |
| `shino_kid` | `I` | `-` | `kikaichuSwarm` | Homing black Kikaichu insect stream |
| `shino_kid` | `WI` | `-` | `parasiteSpindle` | Giant spiraling insect vortex devour |
| `shino_kid` | `SI` | `-` | `beetleSphere` | Trapping Kikaichu chakra-draining sphere |
| `shikamaru` | `U` | `-` | `shadowPossession` | Creeping ground shadow tendril bind |
| `shikamaru` | `WU` | `-` | `shadowSewing` | Piercing 3D shadow needles from ground |
| `shikamaru` | `SU` | `-` | `paperBombTrap` | Tactical kunai + explosive tag snare |
| `shikamaru` | `I` | `-` | `shadowSewing` | Piercing 3D shadow needles from ground |
| `shikamaru` | `WI` | `-` | `shadowStrangle` | Giant shadow hand crushing opponent |
| `shikamaru` | `SI` | `-` | `shadowPitfallUlt` | Explosive tag crater + shadow bind finisher |
| `shikamaru_kid` | `U` | `-` | `shadowPossession` | Creeping ground shadow tendril bind |
| `shikamaru_kid` | `WU` | `-` | `paperBombTrap` | Tactical kunai + explosive tag snare |
| `shikamaru_kid` | `SU` | `-` | `paperBombTrap` | Tactical kunai + explosive tag snare |
| `shikamaru_kid` | `I` | `-` | `shadowPossession` | Creeping ground shadow tendril bind |
| `shikamaru_kid` | `WI` | `-` | `shadowStrangle` | Giant shadow hand crushing opponent |
| `shikamaru_kid` | `SI` | `-` | `shadowPitfallUlt` | Explosive tag crater + shadow bind finisher |
| `choji` | `U` | `-` | `humanBoulder` | Spinning Human Bullet Tank boulder |
| `choji` | `WU` | `-` | `partialExpansionPalm` | Giant expanded Akimichi slap |
| `choji` | `SU` | `-` | `spikyBoulder` | Spiked Human Bullet Tank with kunai |
| `choji` | `I` | `-` | `spikyBoulder` | Spiked Human Bullet Tank with kunai |
| `choji` | `WI` | `-` | `butterflyBombFist` | Butterfly Mode glowing pink chakra punch |
| `choji` | `SI` | `-` | `superExpansionSlam` | Colossal Butterfly Mode giant slam |
| `choji_kid` | `U` | `-` | `humanBoulder` | Spinning Human Bullet Tank boulder |
| `choji_kid` | `WU` | `-` | `partialExpansionPalm` | Giant expanded Akimichi slap |
| `choji_kid` | `SU` | `-` | `spikyBoulder` | Spiked Human Bullet Tank with kunai |
| `choji_kid` | `I` | `-` | `humanBoulder` | Spinning Human Bullet Tank boulder |
| `choji_kid` | `WI` | `-` | `partialExpansionPalm` | Giant expanded Akimichi slap |
| `choji_kid` | `SI` | `-` | `butterflyBombFist` | Butterfly Mode glowing pink chakra punch |
| `ino` | `U` | `-` | `flowerPetalShuriken` | Razor-sharp pink flower petal barrage |
| `ino` | `WU` | `-` | `flowerPetalShuriken` | Razor-sharp pink flower petal barrage |
| `ino` | `SU` | `-` | `poisonFlowerMist` | Aromatic dizzying flower pollen cloud |
| `ino` | `I` | `-` | `mindTransferWave` | Psychic purple-pink Mind Transfer pulse |
| `ino` | `WI` | `-` | `flowerPetalShuriken` | Razor-sharp pink flower petal barrage |
| `ino` | `SI` | `-` | `mindDestructionPulse` | Mind Body Disturbance psychic shockwave |
| `ino_kid` | `U` | `-` | `flowerPetalShuriken` | Razor-sharp pink flower petal barrage |
| `ino_kid` | `WU` | `-` | `flowerPetalShuriken` | Razor-sharp pink flower petal barrage |
| `ino_kid` | `SU` | `-` | `poisonFlowerMist` | Aromatic dizzying flower pollen cloud |
| `ino_kid` | `I` | `-` | `mindTransferWave` | Psychic purple-pink Mind Transfer pulse |
| `ino_kid` | `WI` | `-` | `poisonFlowerMist` | Aromatic dizzying flower pollen cloud |
| `ino_kid` | `SI` | `-` | `mindDestructionPulse` | Mind Body Disturbance psychic shockwave |
| `tenten` | `U` | `-` | `kunaiFanRain` | Rain of ninja blades from unrolled scroll |
| `tenten` | `WU` | `-` | `chainSickleSpin` | Whirling kusarigama iron chain strike |
| `tenten` | `SU` | `-` | `paperBombTrap` | Tactical kunai + explosive tag snare |
| `tenten` | `I` | `-` | `kunaiFanRain` | Rain of ninja blades from unrolled scroll |
| `tenten` | `WI` | `-` | `twinDragonScrolls` | Twin Rising Dragons swirling scroll vortex |
| `tenten` | `SI` | `-` | `bashosenElemental` | Six Paths Banana Palm Fan elemental blast |
| `tenten_kid` | `U` | `-` | `kunaiFanRain` | Rain of ninja blades from unrolled scroll |
| `tenten_kid` | `WU` | `-` | `chainSickleSpin` | Whirling kusarigama iron chain strike |
| `tenten_kid` | `SU` | `-` | `paperBombTrap` | Tactical kunai + explosive tag snare |
| `tenten_kid` | `I` | `-` | `chainSickleSpin` | Whirling kusarigama iron chain strike |
| `tenten_kid` | `WI` | `-` | `kunaiFanRain` | Rain of ninja blades from unrolled scroll |
| `tenten_kid` | `SI` | `-` | `twinDragonScrolls` | Twin Rising Dragons swirling scroll vortex |
| `sai` | `U` | `-` | `inkBirdStrike` | Super Beast Imitating Drawing ink hawks |
| `sai` | `WU` | `-` | `inkBirdStrike` | Super Beast Imitating Drawing ink hawks |
| `sai` | `SU` | `-` | `inkSnakeBind` | Coiling sumi-e ink serpents |
| `sai` | `I` | `-` | `inkLionRush` | Charging ink-wash guardian lions |
| `sai` | `WI` | `-` | `inkTigerSeal` | Sealing Technique Crouching Tiger ink beast |
| `sai` | `SI` | `-` | `inkGodsScroll` | Colossal Fujin & Raijin ink gods slam |
| `kakashi` | `U` | `-` | `lightningHound` | Lightning Release: Lightning Beast Tracking Fang |
| `kakashi` | `WU` | `-` | `raikiriDash` | Lightning Blade Raikiri high-speed pierce |
| `kakashi` | `SU` | `-` | `mudWallGuard` | Earth Style: Mud Wall defensive barrier |
| `kakashi` | `I` | `-` | `raikiriDash` | Lightning Blade Raikiri high-speed pierce |
| `kakashi` | `WI` | `-` | `lightningHound` | Lightning Release: Lightning Beast Tracking Fang |
| `kakashi` | `SI` | `-` | `kamuiWarp` | Mangekyo Kamui space-distortion spiral |
| `kakashi (dms_kakashi)` | `U` | `-` | `kamuiShuriken` | DMS Perfect Susanoo Kamui Shuriken |
| `kakashi (dms_kakashi)` | `WU` | `-` | `kamuiRaikiri` | DMS Kakashi black-blue Kamui Lightning Blade |
| `kakashi (dms_kakashi)` | `SU` | `-` | `kamuiWarp` | Mangekyo Kamui space-distortion spiral |
| `kakashi (dms_kakashi)` | `I` | `-` | `kamuiRaikiri` | DMS Kakashi black-blue Kamui Lightning Blade |
| `kakashi (dms_kakashi)` | `WI` | `-` | `kamuiShuriken` | DMS Perfect Susanoo Kamui Shuriken |
| `kakashi (dms_kakashi)` | `SI` | `-` | `dmsSusanooSlash` | DMS cyan Perfect Susanoo massive slash |
| `anbu_kakashi` | `U` | `-` | `kunaiBarrage` | Fan of throwing kunai with steel glints |
| `anbu_kakashi` | `WU` | `-` | `raikiriDash` | Lightning Blade Raikiri high-speed pierce |
| `anbu_kakashi` | `SU` | `-` | `anbuSilentFlash` | ANBU high-speed kunai/tanto throat slash |
| `anbu_kakashi` | `I` | `-` | `anbuSilentFlash` | ANBU high-speed kunai/tanto throat slash |
| `anbu_kakashi` | `WI` | `-` | `lightningHound` | Lightning Release: Lightning Beast Tracking Fang |
| `anbu_kakashi` | `SI` | `-` | `raikiriDash` | Lightning Blade Raikiri high-speed pierce |
| `kakashi_kid` | `U` | `-` | `kunaiBarrage` | Fan of throwing kunai with steel glints |
| `kakashi_kid` | `WU` | `-` | `whiteLightBlade` | Kid Kakashi Hatake White Light Chakra Sabre |
| `kakashi_kid` | `SU` | `-` | `whiteLightBlade` | Kid Kakashi Hatake White Light Chakra Sabre |
| `kakashi_kid` | `I` | `-` | `whiteLightBlade` | Kid Kakashi Hatake White Light Chakra Sabre |
| `kakashi_kid` | `WI` | `-` | `chidoriThrust` | Chirping blue lightning Chidori pierce |
| `kakashi_kid` | `SI` | `-` | `raikiriDash` | Lightning Blade Raikiri high-speed pierce |
| `obito_kid` | `U` | `-` | `grandFireball` | Uchiha Great Fireball blazing orange sphere |
| `obito_kid` | `WU` | `-` | `dragonFlameJutsu` | Linear Dragon Flame Technique stream |
| `obito_kid` | `SU` | `-` | `kunaiBarrage` | Fan of throwing kunai with steel glints |
| `obito_kid` | `I` | `-` | `grandFireball` | Uchiha Great Fireball blazing orange sphere |
| `obito_kid` | `WI` | `-` | `phoenixFlowerShuriken` | Phoenix Sage Flower Nail Crimson |
| `obito_kid` | `SI` | `-` | `dragonFlameJutsu` | Linear Dragon Flame Technique stream |
| `asuma` | `U` | `-` | `chakraTrenchSlash` | Asuma wind-infused chakra blade arc |
| `asuma` | `WU` | `-` | `chakraTrenchSlash` | Asuma wind-infused chakra blade arc |
| `asuma` | `SU` | `-` | `burningAshCloud` | Fire Release: Ash Pile Burning ignition cloud |
| `asuma` | `I` | `-` | `chakraTrenchSlash` | Asuma wind-infused chakra blade arc |
| `asuma` | `WI` | `-` | `burningAshCloud` | Fire Release: Ash Pile Burning ignition cloud |
| `asuma` | `SI` | `-` | `welcomingApproach` | Thousand-Armed Murder golden Buddha palms |
| `yamato` | `U` | `-` | `woodBeamSnare` | Yamato Wood Style binding timber beams |
| `yamato` | `WU` | `-` | `woodBeamSnare` | Yamato Wood Style binding timber beams |
| `yamato` | `SU` | `-` | `woodDomedWall` | Wood Style protective timber dome |
| `yamato` | `I` | `-` | `woodDomedWall` | Wood Style protective timber dome |
| `yamato` | `WI` | `-` | `woodFourPillar` | Wood Style Four-Pillar Prison slam |
| `yamato` | `SI` | `-` | `woodHokageSeal` | Hokage-Style Sixty-Year-Old Technique seal |
| `jiraiya` | `U` | `-` | `toadFlameBullet` | Jiraiya Toad Oil Flame Bullet torrent |
| `jiraiya` | `WU` | `-` | `upRasengan` | Rising swirling blue chakra Rasengan uppercut |
| `jiraiya` | `SU` | `-` | `needleJizo` | Spiky white hair Needle Jizo armor burst |
| `jiraiya` | `I` | `-` | `swampUnderworld` | Dark Swamp sinking mud wave |
| `jiraiya` | `WI` | `-` | `massiveRasengan` | Sage Jiraiya Ultra-Big Ball Rasengan |
| `jiraiya` | `SI` | `-` | `goemonOilFire` | Sage Art: Bath of Boiling Oil massive torrent |
| `orochimaru` | `U` | `-` | `hiddenShadowSnakes` | Orochimaru Hidden Shadow Many Snake Hands |
| `orochimaru` | `WU` | `-` | `kusanagiExtend` | Extending Sword of Kusanagi thrust |
| `orochimaru` | `SU` | `-` | `rashomonGate` | Summoning: Triple Rashomon iron gate |
| `orochimaru` | `I` | `-` | `kusanagiExtend` | Extending Sword of Kusanagi thrust |
| `orochimaru` | `WI` | `-` | `mandaStrike` | Giant purple serpent Manda lunge |
| `orochimaru` | `SI` | `-` | `eightBranchesHydra` | Eight-Headed White Serpent Hydra catastrophe |
| `gaara` | `U` | `-` | `sandWave` | Surging desert sand wave |
| `gaara` | `WU` | `-` | `sandShuriken` | Compressed sand shuriken volley |
| `gaara` | `SU` | `-` | `sandShieldRing` | Automatic sand armor dome knockback |
| `gaara` | `I` | `-` | `sandCoffin` | Enclosing Sand Coffin crush |
| `gaara` | `WI` | `-` | `sandTsunami` | Giant Desert Wave sand tsunami |
| `gaara` | `SI` | `-` | `sandMausoleum` | Grand Sand Mausoleum pyramid seal |
| `gaara_kid` | `U` | `-` | `sandWave` | Surging desert sand wave |
| `gaara_kid` | `WU` | `-` | `sandShuriken` | Compressed sand shuriken volley |
| `gaara_kid` | `SU` | `-` | `sandShieldRing` | Automatic sand armor dome knockback |
| `gaara_kid` | `I` | `-` | `sandCoffin` | Enclosing Sand Coffin crush |
| `gaara_kid` | `WI` | `-` | `sandTsunami` | Giant Desert Wave sand tsunami |
| `gaara_kid` | `SI` | `-` | `shukakuSandSpear` | Kid Gaara Shukaku Ultimate Sand Spear |
| `temari` | `U` | `-` | `windScytheFan` | Temari Giant Folding Fan wind scythe |
| `temari` | `WU` | `-` | `windNetGust` | Cutting Wind Net cyclone |
| `temari` | `SU` | `-` | `windNetGust` | Cutting Wind Net cyclone |
| `temari` | `I` | `-` | `windScytheFan` | Temari Giant Folding Fan wind scythe |
| `temari` | `WI` | `-` | `weaselKamaitachi` | Summoning: Blade Dance Kamatari weasel tornado |
| `temari` | `SI` | `-` | `windSeaDragon` | Sea Dragon towering green-white tornado |
| `kankuro` | `U` | `-` | `puppetPoisonDarts` | Crow puppet senbon poison needle spray |
| `kankuro` | `WU` | `-` | `puppetPoisonDarts` | Crow puppet senbon poison needle spray |
| `kankuro` | `SU` | `-` | `sanshouoShield` | Salamander puppet iron shield bash |
| `kankuro` | `I` | `-` | `kuroariTrap` | Black Ant puppet iron maiden trap |
| `kankuro` | `WI` | `-` | `sanshouoShield` | Salamander puppet iron shield bash |
| `kankuro` | `SI` | `-` | `blackSecretMachine` | Black Secret Technique Machine One Shot |
| `suigetsu` | `U` | `-` | `waterGunShot` | Suigetsu Hozuki finger Water Gun jet |
| `suigetsu` | `WU` | `-` | `hydrificationDash` | Liquefied water-body rush |
| `suigetsu` | `SU` | `-` | `waterBlobGuard` | Water-form counter splash |
| `suigetsu` | `I` | `-` | `waterGreatSword` | Water-augmented Executioner Blade cleave |
| `suigetsu` | `WI` | `-` | `waterArmCrush` | Great Water Arm hyper-muscled smash |
| `suigetsu` | `SI` | `-` | `waterDemonWave` | Giant Water Demon avatar tidal crush |
| `zabuza` | `U` | `-` | `silentMistBlade` | Zabuza silent mist Executioner slash |
| `zabuza` | `WU` | `-` | `executionerCleave` | Heavy Executioner Blade overhead cleave |
| `zabuza` | `SU` | `-` | `hiddenMistShroud` | Hidden Mist obscuring fog burst |
| `zabuza` | `I` | `-` | `waterPrisonOrb` | Water Prison trapping bubble |
| `zabuza` | `WI` | `-` | `waterDragonFang` | Zabuza Water Release: Water Dragon Bullet |
| `zabuza` | `SI` | `-` | `demonMistExecution` | Demon of the Hidden Mist crimson-mist execution |
| `haku` | `U` | `-` | `iceSenbonRain` | Haku Thousand Flying Water Needles of Death |
| `haku` | `WU` | `-` | `iceMirrorDash` | Crystal Ice Mirrors light-speed reflection slash |
| `haku` | `SU` | `-` | `iceDomeShield` | Crystalline ice barrier burst |
| `haku` | `I` | `-` | `iceSenbonRain` | Haku Thousand Flying Water Needles of Death |
| `haku` | `WI` | `-` | `iceMirrorDash` | Crystal Ice Mirrors light-speed reflection slash |
| `haku` | `SI` | `-` | `crystalIceMirrorsUlt` | Demonic Mirroring Ice Crystals omni-assault |
| `kimimaro` | `U` | `-` | `fingerBoneBullets` | Kimimaro Ten-Finger Drilling Bullets |
| `kimimaro` | `WU` | `-` | `camelliaBoneSword` | Dance of the Camellia bone-blade flurry |
| `kimimaro` | `SU` | `-` | `larchBoneBurst` | Dance of the Larch erupting bone spikes |
| `kimimaro` | `I` | `-` | `camelliaBoneSword` | Dance of the Camellia bone-blade flurry |
| `kimimaro` | `WI` | `-` | `clematisBoneDrill` | Dance of the Clematis giant bone drill |
| `kimimaro` | `SI` | `-` | `brackenBoneForest` | Dance of the Seedling Fern bone forest eruption |
| `killerbee` | `U` | `-` | `acrobatSevenBlades` | Killer Bee 7-sword vibrating lightning spin |
| `killerbee` | `WU` | `-` | `acrobatSevenBlades` | Killer Bee 7-sword vibrating lightning spin |
| `killerbee` | `SU` | `-` | `inkOctopusClone` | Octopus Ink Clone blinding blast |
| `killerbee` | `I` | `-` | `lightningLariat` | Eight-Tails cloak Lariat clothes-line |
| `killerbee` | `WI` | `-` | `eightTailsTwister` | Eight-Tails Bijuu Twister whirlwind |
| `killerbee` | `SI` | `-` | `gyukiBijuudama` | Full Eight-Tails Gyuki Tailed Beast Bomb |
| `shisui` | `U` | `-` | `haloDanceFlame` | Uchiha Style Halo Dance triple fire arc |
| `shisui` | `WU` | `-` | `bodyFlickerMirage` | Shisui Shunshin afterimage flaming slash |
| `shisui` | `SU` | `-` | `bodyFlickerMirage` | Shisui Shunshin afterimage flaming slash |
| `shisui` | `I` | `-` | `haloDanceFlame` | Uchiha Style Halo Dance triple fire arc |
| `shisui` | `WI` | `-` | `shisuiSusanooDrill` | Shisui emerald Susanoo lance drill |
| `shisui` | `SI` | `-` | `kotoamatsukamiRing` | Mangekyo Kotoamatsukami crimson genjutsu |
| `kabuto` | `U` | `-` | `chakraScalpel` | Kabuto precision Chakra Scalpel slash |
| `kabuto` | `WU` | `-` | `inorganicReanimation` | Sage Art: Inorganic Reanimation cave spikes |
| `kabuto` | `SU` | `-` | `sageTayuyaFlute` | Sound Four spectral chakra chains |
| `kabuto` | `I` | `-` | `inorganicReanimation` | Sage Art: Inorganic Reanimation cave spikes |
| `kabuto` | `WI` | `-` | `sageWhiteRage` | Sage Art: White Rage blinding sonic dragon |
| `kabuto` | `SI` | `-` | `sageSnakeDragonUlt` | Dragon Sage Mode white dragon devour |
| `itachi` | `U` | `-` | `phoenixFlowerShuriken` | Phoenix Sage Flower Nail Crimson |
| `itachi` | `WU` | `-` | `crowCloneFeint` | Itachi exploding crow flock |
| `itachi` | `SU` | `-` | `crowCloneFeint` | Itachi exploding crow flock |
| `itachi` | `I` | `-` | `amaterasuFlames` | Inextinguishable black Amaterasu fire |
| `itachi` | `WI` | `-` | `yasakaMagatama` | Susanoo Yasaka Magatama glowing beads |
| `itachi` | `SI` | `-` | `tsukuyomiMoon` | Mangekyo Tsukuyomi blood-moon cross |
| `itachi (edo_itachi)` | `U` | `-` | `yasakaMagatama` | Susanoo Yasaka Magatama glowing beads |
| `itachi (edo_itachi)` | `WU` | `-` | `totsukaBlade` | Susanoo Sword of Totsuka sealing thrust |
| `itachi (edo_itachi)` | `SU` | `-` | `crowCloneFeint` | Itachi exploding crow flock |
| `itachi (edo_itachi)` | `I` | `-` | `totsukaBlade` | Susanoo Sword of Totsuka sealing thrust |
| `itachi (edo_itachi)` | `WI` | `-` | `izanamiLoop` | Edo Itachi Izanami infinite loop rings |
| `itachi (edo_itachi)` | `SI` | `-` | `tsukuyomiMoon` | Mangekyo Tsukuyomi blood-moon cross |
| `pain` | `U` | `-` | `blackReceiverRod` | Rinnegan chakra receiver rod volley |
| `pain` | `WU` | `-` | `universalPull` | Bansho Tenin attractive gravity pull |
| `pain` | `SU` | `-` | `almightyPush` | Shinra Tensei repulsive gravity wave |
| `pain` | `I` | `-` | `almightyPush` | Shinra Tensei repulsive gravity wave |
| `pain` | `WI` | `-` | `asuraMissileSalvo` | Asura Path mechanical missile barrage |
| `pain` | `SI` | `-` | `chibakuCore` | Planetary Devastation collapsing gravity moon |
| `pain (edo_nagato)` | `U` | `-` | `asuraMissileSalvo` | Asura Path mechanical missile barrage |
| `pain (edo_nagato)` | `WU` | `-` | `universalPull` | Bansho Tenin attractive gravity pull |
| `pain (edo_nagato)` | `SU` | `-` | `almightyPush` | Shinra Tensei repulsive gravity wave |
| `pain (edo_nagato)` | `I` | `-` | `nagatoLaserCannon` | Edo Nagato Asura Path laser cannon |
| `pain (edo_nagato)` | `WI` | `-` | `nagatoSoulDragon` | Edo Nagato Gedo Phantom Dragon |
| `pain (edo_nagato)` | `SI` | `-` | `chibakuCore` | Planetary Devastation collapsing gravity moon |
| `konan` | `U` | `-` | `paperShuriken` | Konan origami paper shuriken fan |
| `konan` | `WU` | `-` | `paperWingDive` | Angel paper-wing diving barrage |
| `konan` | `SU` | `-` | `paperWingDive` | Angel paper-wing diving barrage |
| `konan` | `I` | `-` | `paperLance` | Compressed origami paper spear |
| `konan` | `WI` | `-` | `paperWingDive` | Angel paper-wing diving barrage |
| `konan` | `SI` | `-` | `paperOceanUlt` | 600 Billion Paper Bombs sacred ocean blast |
| `deidara` | `U` | `-` | `clayBird` | Deidara C1 explosive clay bird |
| `deidara` | `WU` | `-` | `clayBird` | Deidara C1 explosive clay bird |
| `deidara` | `SU` | `-` | `claySpider` | C1 crawling explosive clay spiders |
| `deidara` | `I` | `-` | `c2ClayDragon` | C2 giant clay dragon missile salvo |
| `deidara` | `WI` | `-` | `c3Dragon` | C3 massive clay bomb drop |
| `deidara` | `SI` | `-` | `c4Karura` | C4 Karura microscopic bomb detonation |
| `kisame` | `U` | `-` | `waterSharkBullet` | Kisame Water Release: Water Shark Bomb |
| `kisame` | `WU` | `-` | `samehadaDrain` | Samehada chakra-shredding heavy cleave |
| `kisame` | `SU` | `-` | `samehadaDrain` | Samehada chakra-shredding heavy cleave |
| `kisame` | `I` | `-` | `fiveFeedingSharks` | Water Release: Five Feeding Sharks |
| `kisame` | `WI` | `-` | `waterPrisonSharkDome` | Giant Water Prison Shark Dance dome |
| `kisame` | `SI` | `-` | `megaShark` | Super Water Shark Bomb giant chakra-eating shark |
| `obito` | `U` | `-` | `grandFireball` | Uchiha Great Fireball blazing orange sphere |
| `obito` | `WU` | `-` | `woodCuttingSprigs` | Wood Style Cutting Sprigs piercing burst |
| `obito` | `SU` | `-` | `kamuiPhaseStrike` | Obito Kamui intangible warp strike |
| `obito` | `I` | `-` | `woodCuttingSprigs` | Wood Style Cutting Sprigs piercing burst |
| `obito` | `WI` | `-` | `bombBlastDance` | Uchiha Kamui spiraling fire vortex |
| `obito` | `SI` | `-` | `kamuiWarp` | Mangekyo Kamui space-distortion spiral |
| `obito (war_obito)` | `U` | `-` | `bombBlastDance` | Uchiha Kamui spiraling fire vortex |
| `obito (war_obito)` | `WU` | `-` | `gedoChainBind` | Rinnegan chakra chains |
| `obito (war_obito)` | `SU` | `-` | `gunbaiReflect` | War Obito Uchiha Gunbai shockwave reflect |
| `obito (war_obito)` | `I` | `-` | `gedoChainBind` | Rinnegan chakra chains |
| `obito (war_obito)` | `WI` | `-` | `gunbaiReflect` | War Obito Uchiha Gunbai shockwave reflect |
| `obito (war_obito)` | `SI` | `-` | `tenTailsCataclysm` | Ten-Tails crimson lightning storm |
| `hidan` | `U` | `-` | `tripleScytheThrow` | Hidan spinning triple-bladed scythe |
| `hidan` | `WU` | `-` | `tripleScytheThrow` | Hidan spinning triple-bladed scythe |
| `hidan` | `SU` | `-` | `jashinBloodCircle` | Jashin ritual curse circle on ground |
| `hidan` | `I` | `-` | `tripleScytheThrow` | Hidan spinning triple-bladed scythe |
| `hidan` | `WI` | `-` | `jashinBloodCircle` | Jashin ritual curse circle on ground |
| `hidan` | `SI` | `-` | `bloodScythe` | Curse Mode: Death Controlling Possessed Blood |
| `kakuzu` | `U` | `-` | `searingMigraine` | Fire Mask Searing Migraine blaze |
| `kakuzu` | `WU` | `-` | `falseDarkness` | Lightning Mask False Darkness spear |
| `kakuzu` | `SU` | `-` | `earthSpearFist` | Kakuzu Earth Grudge hardened black fist |
| `kakuzu` | `I` | `-` | `falseDarkness` | Lightning Mask False Darkness spear |
| `kakuzu` | `WI` | `-` | `searingMigraine` | Fire Mask Searing Migraine blaze |
| `kakuzu` | `SI` | `-` | `maskBeam` | Earth Grudge Fear Final Shot elemental beam |
| `sasori` | `U` | `-` | `hirukoTailWhip` | Sasori poisoned scorpion tail lash |
| `sasori` | `WU` | `-` | `ironSandDrizzle` | Third Kazekage Iron Sand Drizzle |
| `sasori` | `SU` | `-` | `ironSandDrizzle` | Third Kazekage Iron Sand Drizzle |
| `sasori` | `I` | `-` | `ironSandDrizzle` | Third Kazekage Iron Sand Drizzle |
| `sasori` | `WI` | `-` | `ironPyramid` | Iron Sand World Order giant black pyramid |
| `sasori` | `SI` | `-` | `hundredPuppetsUlt` | Red Secret Technique: Performance of 100 Puppets |
| `hashirama` | `U` | `-` | `woodDragon` | Hashirama Wood Dragon chakra-draining coil |
| `hashirama` | `WU` | `-` | `deepForestBloom` | Wood Style: Deep Forest Emergence pollen |
| `hashirama` | `SU` | `-` | `deityGates` | Sage Art: Gracious Deity Gates crimson torii |
| `hashirama` | `I` | `-` | `woodDragon` | Hashirama Wood Dragon chakra-draining coil |
| `hashirama` | `WI` | `-` | `woodGolemPunch` | Colossal Wood Golem devastating punch |
| `hashirama` | `SI` | `-` | `deityGates` | Sage Art: Gracious Deity Gates crimson torii |
| `hashirama (sage_hashirama)` | `U` | `-` | `woodGolemPunch` | Colossal Wood Golem devastating punch |
| `hashirama (sage_hashirama)` | `WU` | `-` | `deityGates` | Sage Art: Gracious Deity Gates crimson torii |
| `hashirama (sage_hashirama)` | `SU` | `-` | `deepForestBloom` | Wood Style: Deep Forest Emergence pollen |
| `hashirama (sage_hashirama)` | `I` | `-` | `woodGolemPunch` | Colossal Wood Golem devastating punch |
| `hashirama (sage_hashirama)` | `WI` | `-` | `deityGates` | Sage Art: Gracious Deity Gates crimson torii |
| `hashirama (sage_hashirama)` | `SI` | `-` | `buddhaHands` | Sage Art: True Several Thousand Hands Buddha |
| `tobirama` | `U` | `-` | `waterSeveringWave` | Tobirama high-pressure Water Severing Wave |
| `tobirama` | `WU` | `-` | `ftgSlice` | Flying Thunder God instantaneous sword slice |
| `tobirama` | `SU` | `-` | `waterDragonWall` | Water Style: Water Formation Wall |
| `tobirama` | `I` | `-` | `waterDragonBullet` | Tobirama rapid Water Dragon Bullet |
| `tobirama` | `WI` | `-` | `ftgMutualSlash` | Flying Thunder God Rapid Multi-Slash |
| `tobirama` | `SI` | `-` | `tandemPaperBombs` | Mutually Multiplying Explosive Tags chain blast |
| `hiruzen` | `U` | `-` | `enmaStaffStrike` | Hiruzen Adamantine Monkey King Enma staff |
| `hiruzen` | `WU` | `-` | `shurikenShadowClone` | Shuriken Shadow Clone massive volley |
| `hiruzen` | `SU` | `-` | `mudDragonFlame` | Fire & Earth Dragon Flame Bomb |
| `hiruzen` | `I` | `-` | `shurikenShadowClone` | Shuriken Shadow Clone massive volley |
| `hiruzen` | `WI` | `-` | `fiveElementsCombo` | Five Release Great Combo elemental beam |
| `hiruzen` | `SI` | `-` | `reaperDeathSeal` | Dead Demon Consuming Seal Shinigami grasp |
| `minato` | `U` | `-` | `ftgKunaiThrow` | Minato marked Flying Raijin kunai |
| `minato` | `WU` | `-` | `raijinRasengan` | Flying Raijin Level 2 teleport Rasengan |
| `minato` | `SU` | `-` | `guidingThunder` | Space-Time Barrier projectile warp |
| `minato` | `I` | `-` | `raijinRasengan` | Flying Raijin Level 2 teleport Rasengan |
| `minato` | `WI` | `-` | `ftgKunaiThrow` | Minato marked Flying Raijin kunai |
| `minato` | `SI` | `-` | `raijinFlash` | Yellow Flash omni-directional kunai blitz |
| `minato (edo_minato)` | `U` | `-` | `raijinRasengan` | Flying Raijin Level 2 teleport Rasengan |
| `minato (edo_minato)` | `WU` | `-` | `kcmChakraArms` | Golden translucent KCM chakra grab arms |
| `minato (edo_minato)` | `SU` | `-` | `guidingThunder` | Space-Time Barrier projectile warp |
| `minato (edo_minato)` | `I` | `-` | `raijinRasengan` | Flying Raijin Level 2 teleport Rasengan |
| `minato (edo_minato)` | `WI` | `-` | `kcmMinatoBijuudama` | Edo Minato KCM golden Tailed Beast Bomb |
| `minato (edo_minato)` | `SI` | `-` | `raijinFlash` | Yellow Flash omni-directional kunai blitz |
| `raikage` | `U` | `-` | `lightningElbow` | Raikage Lightning Cloak Elbow Bolt |
| `raikage` | `WU` | `-` | `lightningElbow` | Raikage Lightning Cloak Elbow Bolt |
| `raikage` | `SU` | `-` | `guillotineDrop` | Raikage Lightning Straight guillotine slam |
| `raikage` | `I` | `-` | `lightningLariat` | Eight-Tails cloak Lariat clothes-line |
| `raikage` | `WI` | `-` | `guillotineDrop` | Raikage Lightning Straight guillotine slam |
| `raikage` | `SI` | `-` | `ligerBomb` | Raikage Liger Bomb piledriver thunderclap |
| `onoki` | `U` | `-` | `lightBoulderFist` | Onoki Added-Weight Rock Fist |
| `onoki` | `WU` | `-` | `dustCubeTrap` | Particle Style: Atomic Dismantling Cube |
| `onoki` | `SU` | `-` | `mudWallGuard` | Earth Style: Mud Wall defensive barrier |
| `onoki` | `I` | `-` | `dustBeam` | Particle Style: Atomic Dismantling Beam |
| `onoki` | `WI` | `-` | `dustCubeTrap` | Particle Style: Atomic Dismantling Cube |
| `onoki` | `SI` | `-` | `dustDetachmentCube` | Giant Particle Style Detachment of the Primitive World |
| `mei` | `U` | `-` | `lavaMonsterGlob` | Mei Lava Release: Melting Apparition glob |
| `mei` | `WU` | `-` | `boilMistCloud` | Mei Boil Release: Skilled Mist acid cloud |
| `mei` | `SU` | `-` | `waterPillarWall` | Water Release: Water Formation Pillar |
| `mei` | `I` | `-` | `lavaCorrosiveWave` | Surging molten Lava Release wave |
| `mei` | `WI` | `-` | `boilAcidVapor` | Pressurized Boil Release corrosive vapor dome |
| `mei` | `SI` | `-` | `lavaBoilCataclysm` | Dual Kekkei Genkai Lava & Boil eruption |
| `madara` | `U` | `-` | `majesticDestroyerFlame` | Madara Majestic Destroyer Flame sea of fire |
| `madara` | `WU` | `-` | `susanooTwinSlash` | Madara blue Perfect Susanoo mountain-cleave |
| `madara` | `SU` | `-` | `gunbaiReflect` | War Obito Uchiha Gunbai shockwave reflect |
| `madara` | `I` | `-` | `majesticDestroyerFlame` | Madara Majestic Destroyer Flame sea of fire |
| `madara` | `WI` | `-` | `susanooTwinSlash` | Madara blue Perfect Susanoo mountain-cleave |
| `madara` | `SI` | `-` | `twinMeteors` | Tengai Shinsei double falling meteors |
| `madara (valley_madara)` | `U` | `-` | `susanooTwinSlash` | Madara blue Perfect Susanoo mountain-cleave |
| `madara (valley_madara)` | `WU` | `-` | `majesticDestroyerFlame` | Madara Majestic Destroyer Flame sea of fire |
| `madara (valley_madara)` | `SU` | `-` | `gunbaiReflect` | War Obito Uchiha Gunbai shockwave reflect |
| `madara (valley_madara)` | `I` | `-` | `susanooTwinSlash` | Madara blue Perfect Susanoo mountain-cleave |
| `madara (valley_madara)` | `WI` | `-` | `majesticAttireKurama` | Susanoo-armored Kurama Bijuu slash |
| `madara (valley_madara)` | `SI` | `-` | `twinMeteors` | Tengai Shinsei double falling meteors |
| `juubidara` | `U` | `-` | `stormReleaseFang` | Sage Art: Storm Release Light Fang laser |
| `juubidara` | `WU` | `-` | `limboBorderJail` | Juubidara invisible Limbo clone strike |
| `juubidara` | `SU` | `-` | `truthSeekerOrb` | Pitch-black Truth-Seeking Orb with white halo |
| `juubidara` | `I` | `-` | `limboBorderJail` | Juubidara invisible Limbo clone strike |
| `juubidara` | `WI` | `-` | `stormReleaseFang` | Sage Art: Storm Release Light Fang laser |
| `juubidara` | `SI` | `-` | `infiniteTsukuyomi` | Six Paths Infinite Tsukuyomi crimson moon |
| `juubito` | `U` | `-` | `truthSeekerOrb` | Pitch-black Truth-Seeking Orb with white halo |
| `juubito` | `WU` | `-` | `nunobokoSword` | Sword of Nunoboko spiral DNA blade |
| `juubito` | `SU` | `-` | `juubitoTruthShield` | Juubito Truth-Seeking Orb shield bash |
| `juubito` | `I` | `-` | `nunobokoSword` | Sword of Nunoboko spiral DNA blade |
| `juubito` | `WI` | `-` | `truthSeekerOrb` | Pitch-black Truth-Seeking Orb with white halo |
| `juubito` | `SI` | `-` | `fourCrimsonBarrier` | Juubito Four-Bijuu crimson barrier detonation |
| `kaguya` | `U` | `-` | `allKillingAshBones` | Kaguya All-Killing Ash Bones lethal spikes |
| `kaguya` | `WU` | `-` | `eightyGodsVacuum` | Kaguya Eighty Gods Vacuum Attack barrage |
| `kaguya` | `SU` | `-` | `kamuiWarp` | Mangekyo Kamui space-distortion spiral |
| `kaguya` | `I` | `-` | `allKillingAshBones` | Kaguya All-Killing Ash Bones lethal spikes |
| `kaguya` | `WI` | `-` | `eightyGodsVacuum` | Kaguya Eighty Gods Vacuum Attack barrage |
| `kaguya` | `SI` | `-` | `expansiveTruthOrb` | Kaguya Expansive Truth-Seeking Orb |
| `toneri` | `U` | `-` | `tenseiganOrbs` | Toneri glowing emerald Tenseigan orbs |
| `toneri` | `WU` | `-` | `silverWheelRebirth` | Silver Wheel Reincarnation Explosion cyclone |
| `toneri` | `SU` | `-` | `tenseiganOrbs` | Toneri glowing emerald Tenseigan orbs |
| `toneri` | `I` | `-` | `tenseiganOrbs` | Toneri glowing emerald Tenseigan orbs |
| `toneri` | `WI` | `-` | `silverWheelRebirth` | Silver Wheel Reincarnation Explosion cyclone |
| `toneri` | `SI` | `-` | `goldenWheelSlice` | Golden Wheel Reincarnation moon-splitting blade |
| `indra` | `U` | `-` | `indraLightningRain` | Indra purple lightning storm |
| `indra` | `WU` | `-` | `susanooRibSlash` | Purple skeletal Susanoo blade slash |
| `indra` | `SU` | `-` | `amaterasuFlames` | Inextinguishable black Amaterasu fire |
| `indra` | `I` | `-` | `indraLightningRain` | Indra purple lightning storm |
| `indra` | `WI` | `-` | `susanooRibSlash` | Purple skeletal Susanoo blade slash |
| `indra` | `SI` | `-` | `indraSusanooArrow` | Indra original Susanoo lightning arrow |
| `ashura` | `U` | `-` | `ashuraWindOrbs` | Ashura multi-Rasengan wind spheres |
| `ashura` | `WU` | `-` | `ashuraWindOrbs` | Ashura multi-Rasengan wind spheres |
| `ashura` | `SU` | `-` | `woodDomedWall` | Wood Style protective timber dome |
| `ashura` | `I` | `-` | `ashuraWindOrbs` | Ashura multi-Rasengan wind spheres |
| `ashura` | `WI` | `-` | `woodDragon` | Hashirama Wood Dragon chakra-draining coil |
| `ashura` | `SI` | `-` | `ashuraAvatarArms` | Ashura Three-Headed Six-Armed avatar slam |
| `momoshiki` | `U` | `-` | `momoTakamimusubi` | Momoshiki amplified crimson chakra orb |
| `momoshiki` | `WU` | `-` | `momoInukaiTakeru` | Momoshiki lava-hound Inukaitakerunomikoto |
| `momoshiki` | `SU` | `-` | `momoTakamimusubi` | Momoshiki amplified crimson chakra orb |
| `momoshiki` | `I` | `-` | `momoInukaiTakeru` | Momoshiki lava-hound Inukaitakerunomikoto |
| `momoshiki` | `WI` | `-` | `momoTakamimusubi` | Momoshiki amplified crimson chakra orb |
| `momoshiki` | `SI` | `-` | `momoPhoenix` | Momoshiki flaming pheasant crimson dive |
| `isshiki` | `U` | `-` | `isshikiBlackRods` | Isshiki Sukunahikona expanding black rods |
| `isshiki` | `WU` | `-` | `isshikiBlackRods` | Isshiki Sukunahikona expanding black rods |
| `isshiki` | `SU` | `-` | `dharmaRing` | Isshiki golden Dharma Eye shockwave |
| `isshiki` | `I` | `-` | `isshikiBlackRods` | Isshiki Sukunahikona expanding black rods |
| `isshiki` | `WI` | `-` | `daikokutenStorm` | Daikokuten falling giant black cubes |
| `isshiki` | `SI` | `-` | `dharmaRing` | Isshiki golden Dharma Eye shockwave |
| `boruto` | `U` | `-` | `vanishingRasengan` | Boruto lightning-infused Vanishing Rasengan |
| `boruto` | `WU` | `-` | `borutoStream` | Boruto Stream gale-palm lightning dash |
| `boruto` | `SU` | `-` | `cloneRush` | Multi shadow-clone dash rush with white smoke puffs |
| `boruto` | `I` | `-` | `borutoStream` | Boruto Stream gale-palm lightning dash |
| `boruto` | `WI` | `-` | `highCompressionRasen` | High Compression Rasengan piercing orb |
| `boruto` | `SI` | `-` | `karmaRasen` | Karma-amplified giant Rasengan |
| `boruto (karma_boruto)` | `U` | `-` | `karmaRasenDan` | Karma Stage 2 Momoshiki Rasendan bullet |
| `boruto (karma_boruto)` | `WU` | `-` | `borutoStream` | Boruto Stream gale-palm lightning dash |
| `boruto (karma_boruto)` | `SU` | `-` | `karmaRasen` | Karma-amplified giant Rasengan |
| `boruto (karma_boruto)` | `I` | `-` | `karmaRasenDan` | Karma Stage 2 Momoshiki Rasendan bullet |
| `boruto (karma_boruto)` | `WI` | `-` | `vanishingRasengan` | Boruto lightning-infused Vanishing Rasengan |
| `boruto (karma_boruto)` | `SI` | `-` | `karmaRasen` | Karma-amplified giant Rasengan |
| `kawaki` | `U` | `-` | `kawakiArmBlade` | Kawaki scientific ninja-tool arm blade |
| `kawaki` | `WU` | `-` | `kawakiArmBlade` | Kawaki scientific ninja-tool arm blade |
| `kawaki` | `SU` | `-` | `kawakiKarmaBlast` | Kawaki crimson Karma energy beam |
| `kawaki` | `I` | `-` | `kawakiArmBlade` | Kawaki scientific ninja-tool arm blade |
| `kawaki` | `WI` | `-` | `kawakiKarmaBlast` | Kawaki crimson Karma energy beam |
| `kawaki` | `SI` | `-` | `kawakiCubeDrop` | Kawaki Isshiki-eye black cube drop |
| `sarada` | `U` | `-` | `saradaFireball` | Sarada Uchiha Great Fireball |
| `sarada` | `WU` | `-` | `saradaChidoriBurst` | Sarada 3-Tomoe Sharingan Chidori |
| `sarada` | `SU` | `-` | `saradaShannaroSlam` | Sarada Shannaro! super-strength ground smash |
| `sarada` | `I` | `-` | `saradaShannaroSlam` | Sarada Shannaro! super-strength ground smash |
| `sarada` | `WI` | `-` | `saradaFireball` | Sarada Uchiha Great Fireball |
| `sarada` | `SI` | `-` | `saradaChidoriBurst` | Sarada 3-Tomoe Sharingan Chidori |
| `mitsuki` | `U` | `-` | `mitsukiWindScythe` | Mitsuki Wind Release: Breakthrough |
| `mitsuki` | `WU` | `-` | `mitsukiSnakeLightning` | Mitsuki Lightning Release: Snake Lightning |
| `mitsuki` | `SU` | `-` | `hiddenShadowSnakes` | Orochimaru Hidden Shadow Many Snake Hands |
| `mitsuki` | `I` | `-` | `mitsukiWindScythe` | Mitsuki Wind Release: Breakthrough |
| `mitsuki` | `WI` | `-` | `mitsukiSnakeLightning` | Mitsuki Lightning Release: Snake Lightning |
| `mitsuki` | `SI` | `-` | `sageSnakeLightningUlt` | Sage Mode glowing emerald snake-lightning storm |
