# Sprite QA report (team8 / sprite-art)

**Totals:** 96 forms, 0 frames replaced (broken), 0 output frames touching cell edge.
`fringing` = source alpha had >25% soft edge pixels (halo risk); all were rebuilt with decontaminated colour + crisp 1px AA alpha. `recentered` = body centre drifted >22% from cell centre and was shifted.

Pipeline: `tools/sprite_process.py` (extract → per-frame QA → premultiplied Lanczos upscale, alpha cleanup, colour decontamination, unsharp, uniform 2px outline, luminance match) and `tools/sprite_masks.py` (heuristic capsule part-labelling). No AI generation; only processing of existing sprites. Output 256x256 cells, baseline y=248, body height ≈208px idle.

Contact sheet per form: top row = processed cells on checkerboard-free grey, bottom row = part labels (1 head red, 2 torso green, 3 arm_back blue, 4 arm_front yellow, 5 leg_back magenta, 6 leg_front cyan, 7 weapon/fx orange, 8 accessory grey).

| form | source | scale | fixed frames | flags | contact |
|---|---|---|---|---|---|
| adult_sasuke | batch | 2.54 | - | clean | ![](contact/adult_sasuke.png) |
| anbu_kakashi | base | 5.58 | - | clean | ![](contact/anbu_kakashi.png) |
| ashura | base | 5.62 | - | fringing×7 | ![](contact/ashura.png) |
| asuma | base | 5.62 | - | fringing×8 | ![](contact/asuma.png) |
| baryon | base | 5.78 | - | fringing×8 | ![](contact/baryon.png) |
| boruto | base | 6.12 | - | clean | ![](contact/boruto.png) |
| choji | base | 5.62 | - | fringing×6 | ![](contact/choji.png) |
| choji_kid | batch | 2.60 | - | clean | ![](contact/choji_kid.png) |
| cm2_sasuke | base | 5.11 | - | clean | ![](contact/cm2_sasuke.png) |
| deidara | base | 5.62 | - | fringing×8 | ![](contact/deidara.png) |
| dms_kakashi | batch | 2.54 | - | fringing×6 | ![](contact/dms_kakashi.png) |
| edo_itachi | batch | 2.48 | - | clean | ![](contact/edo_itachi.png) |
| edo_minato | batch | 2.54 | - | fringing×7 | ![](contact/edo_minato.png) |
| edo_nagato | batch | 2.51 | - | fringing×4 | ![](contact/edo_nagato.png) |
| gaara | base | 5.62 | - | trimmed_right_stray×1, fringing×7, detached_right_bleed×2, stitched_from_prev×2 | ![](contact/gaara.png) |
| gaara_kid | batch | 2.51 | - | clean | ![](contact/gaara_kid.png) |
| gate6_lee | batch | 2.48 | - | fringing×2 | ![](contact/gate6_lee.png) |
| guy | base | 5.62 | - | fringing×7 | ![](contact/guy.png) |
| guy_gate8 | base | 5.78 | - | clean | ![](contact/guy_gate8.png) |
| haku | base | 5.62 | - | fringing×8 | ![](contact/haku.png) |
| hashirama | base | 5.62 | - | fringing×8 | ![](contact/hashirama.png) |
| hidan | base | 5.62 | - | fringing×8 | ![](contact/hidan.png) |
| hinata | base | 5.62 | - | fringing×8 | ![](contact/hinata.png) |
| hinata_kid | batch | 2.60 | - | clean | ![](contact/hinata_kid.png) |
| hiruzen | base | 5.62 | - | fringing×8 | ![](contact/hiruzen.png) |
| hokage_naruto | base | 5.78 | - | clean | ![](contact/hokage_naruto.png) |
| indra | base | 5.62 | - | fringing×7 | ![](contact/indra.png) |
| ino | base | 5.62 | - | fringing×8 | ![](contact/ino.png) |
| ino_kid | batch | 2.54 | - | clean | ![](contact/ino_kid.png) |
| isshiki | base | 5.62 | - | fringing×8 | ![](contact/isshiki.png) |
| itachi | base | 5.62 | - | fringing×7 | ![](contact/itachi.png) |
| jiraiya | base | 5.62 | - | fringing×8 | ![](contact/jiraiya.png) |
| juubidara | batch | 2.42 | - | fringing×4 | ![](contact/juubidara.png) |
| juubito | base | 5.62 | - | fringing×8 | ![](contact/juubito.png) |
| kabuto | base | 5.62 | - | fringing×8 | ![](contact/kabuto.png) |
| kaguya | base | 5.78 | - | fringing×7 | ![](contact/kaguya.png) |
| kakashi | base | 5.78 | - | fringing×8 | ![](contact/kakashi.png) |
| kakashi_kid | batch | 2.51 | - | clean | ![](contact/kakashi_kid.png) |
| kakuzu | base | 5.62 | - | fringing×8 | ![](contact/kakuzu.png) |
| kankuro | base | 5.62 | - | fringing×8, detached_right_bleed×2, stitched_from_prev×2 | ![](contact/kankuro.png) |
| karma_boruto | batch | 2.54 | - | clean | ![](contact/karma_boruto.png) |
| kawaki | base | 5.62 | - | fringing×8 | ![](contact/kawaki.png) |
| kcm_naruto | base | 5.78 | - | clean | ![](contact/kcm_naruto.png) |
| kiba | base | 5.46 | - | fringing×8 | ![](contact/kiba.png) |
| kiba_kid | batch | 2.48 | - | clean | ![](contact/kiba_kid.png) |
| killerbee | base | 5.62 | - | fringing×7 | ![](contact/killerbee.png) |
| kimimaro | base | 5.62 | - | fringing×7, detached_right_bleed×1, stitched_from_prev×1 | ![](contact/kimimaro.png) |
| kisame | base | 5.62 | - | fringing×8 | ![](contact/kisame.png) |
| konan | base | 5.78 | - | fringing×8 | ![](contact/konan.png) |
| kurama_naruto | base | 5.00 | - | clean | ![](contact/kurama_naruto.png) |
| madara | base | 5.62 | - | fringing×8 | ![](contact/madara.png) |
| mei | base | 5.62 | - | fringing×8, detached_right_bleed×1, stitched_from_prev×1 | ![](contact/mei.png) |
| minato | base | 5.62 | - | fringing×8 | ![](contact/minato.png) |
| mitsuki | base | 6.12 | - | fringing×8 | ![](contact/mitsuki.png) |
| momoshiki | base | 5.78 | - | fringing×8 | ![](contact/momoshiki.png) |
| naruto | batch | 2.51 | - | clean | ![](contact/naruto.png) |
| naruto_kid | base | 6.71 | - | clean | ![](contact/naruto_kid.png) |
| neji | base | 5.62 | - | fringing×6 | ![](contact/neji.png) |
| neji_kid | batch | 2.57 | - | clean | ![](contact/neji_kid.png) |
| obito | base | 5.62 | - | fringing×7 | ![](contact/obito.png) |
| obito_kid | batch | 2.60 | - | clean | ![](contact/obito_kid.png) |
| onoki | base | 6.12 | - | fringing×2 | ![](contact/onoki.png) |
| orochimaru | base | 5.62 | - | fringing×8, detached_right_bleed×1, stitched_from_prev×1 | ![](contact/orochimaru.png) |
| pain | base | 5.78 | - | fringing×8 | ![](contact/pain.png) |
| raikage | base | 5.62 | - | fringing×7 | ![](contact/raikage.png) |
| rinne_sasuke | base | 5.78 | - | clean | ![](contact/rinne_sasuke.png) |
| rocklee | base | 5.62 | - | fringing×6 | ![](contact/rocklee.png) |
| rocklee_kid | batch | 2.60 | - | clean | ![](contact/rocklee_kid.png) |
| sage_hashirama | batch | 2.51 | - | fringing×5 | ![](contact/sage_hashirama.png) |
| sage_naruto | base | 5.78 | - | clean | ![](contact/sage_naruto.png) |
| sai | base | 5.62 | - | fringing×8, detached_right_bleed×1, stitched_from_prev×1 | ![](contact/sai.png) |
| sakura | base | 5.62 | - | fringing×8, repaired_from_c2×1 | ![](contact/sakura.png) |
| sakura_kid | base | 6.71 | - | clean | ![](contact/sakura_kid.png) |
| sarada | base | 6.12 | - | fringing×1 | ![](contact/sarada.png) |
| sasori | base | 5.62 | - | fringing×7 | ![](contact/sasori.png) |
| sasuke | batch | 2.42 | - | fringing×1 | ![](contact/sasuke.png) |
| sasuke_kid | base | 6.71 | - | clean | ![](contact/sasuke_kid.png) |
| shikamaru | base | 5.62 | - | fringing×8 | ![](contact/shikamaru.png) |
| shikamaru_kid | batch | 2.54 | - | clean | ![](contact/shikamaru_kid.png) |
| shino | base | 5.62 | - | fringing×7, detached_right_bleed×2, stitched_from_prev×2 | ![](contact/shino.png) |
| shino_kid | batch | 2.60 | - | clean | ![](contact/shino_kid.png) |
| shisui | base | 5.62 | - | fringing×8 | ![](contact/shisui.png) |
| sixpaths_naruto | base | 5.78 | - | clean | ![](contact/sixpaths_naruto.png) |
| sixtails_naruto | batch | 2.73 | - | clean | ![](contact/sixtails_naruto.png) |
| suigetsu | base | 5.62 | - | fringing×8 | ![](contact/suigetsu.png) |
| taka_sasuke | base | 5.78 | - | clean | ![](contact/taka_sasuke.png) |
| temari | base | 5.62 | - | fringing×8 | ![](contact/temari.png) |
| tenten | base | 5.62 | - | fringing×8, detached_right_bleed×2, stitched_from_prev×2 | ![](contact/tenten.png) |
| tenten_kid | batch | 2.57 | - | fringing×1 | ![](contact/tenten_kid.png) |
| tobirama | base | 5.62 | - | fringing×8 | ![](contact/tobirama.png) |
| toneri | base | 5.62 | - | fringing×7, detached_right_bleed×1, stitched_from_prev×1 | ![](contact/toneri.png) |
| tsunade | base | 5.62 | - | fringing×7 | ![](contact/tsunade.png) |
| valley_madara | batch | 2.36 | - | fringing×5 | ![](contact/valley_madara.png) |
| war_obito | batch | 2.31 | - | fringing×4 | ![](contact/war_obito.png) |
| yamato | base | 5.62 | - | fringing×8, detached_right_bleed×1, stitched_from_prev×1 | ![](contact/yamato.png) |
| zabuza | base | 5.62 | - | fringing×8 | ![](contact/zabuza.png) |
