# 火影忍者：終極風暴 HD-2D（v13.2 — 核心飛行道具修復・全 94 角逐圖重構招式與普攻・空中 I 必殺技・437 張零借圖原生特效與物理動態演出・雙人鍵盤選角版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v13.2 FULL 全部模組原始碼、94/96 原生 48 幀 `8×6` HD-2D 動作圖集（含少年鳴人正宗第一部亮藍色肩袖重調）＋94 張 96×96 HD 頭像＋7 位去背高清團藏與援護＋437 張全 94 角 100% 獨立萃取零跨角借圖之手繪動態特效部件（`work/team9_vfx/hd_parts/*.webp`）＋全 94 角視覺逐圖審核總表（`work/_v132_audit/all94.json`）＋18 座 1080p HD-2D 場地＋99 形態 7 招（含專屬空中 `I`）日語招式名、雙模式打包器 (`build_v12.py`)、全套 10/10 自動化 QA 腳本與 v13.2 動態連拍驗收流程**，新聊天視窗開工可直接接續！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（4.16 MB / 4,156,267 B）＋ `sw.js` ＋ `assets/v12/`（**777 個外部 HD WebP/JSON 資產**，約 30.17 MB，含 94 形態 `1280×864` 48 幀 HD 圖集＋94 張 96×96 HD 頭像＋**437 張 `vfx_hd` 原圖手繪特效部件**，實戰進場按需預載對戰雙方專屬部件，首幀 `v12_JS_avg=0.82ms/frame`）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，30.53 MB / 32,016,820 B，內嵌 94 形態 `768×516` 48 幀精簡圖集＋94 張 HD 頭像＋437 張原圖手繪特效＋`<template id="v12-embed">` 延遲解碼）
- **原圖素材來源**：
  - 倉庫內：`work/team8_anim/hd_sheets/<char_id>.jpg`（94 張）
  - Google Drive `narto draw` 資料夾（ID：`1mzyP2Nl0s3z_vuiQAch8bAdWgszatV9I`）
- **角色名單規則**：維持 **81 位基礎可選角（5 頁，第 5 頁 17 人＋隨機格＝18 格）**，16+1 個覺醒形態專供戰鬥內覺醒變身，不拆為獨立可選角。
- **尚待補齊素材清單（等補傳後直接執行 `import_hd48.py`＋`extract_portraits48.py`＋`audit_rows48.py`＋`calibrate_ranges_48.py` 一鍵接上）**：
  - 最後 2 位可操控 48 幀形態：`yamato`、`zabuza`
  - 最後 11 位高清援護：`chojuro`、`darui`、`fu`、`gamabunta`、`hanzo`、`ibiki`、`kurotsuchi`、`tayuya`、`utakata`、`yugito`、`zetsu`

## 2. v13.2 核心精修項目（全部 10/10 自動化 QA 全綠＋Playwright 動態座標與連拍目視驗收通過）
1. **徹底修復 `updateProjectiles()` 飛行道具凍住致命 Bug＋物理動量與光束引擎（`build_game.py`、`vfx_projectiles_and_combat_fx.js`、`v12_engine.js`）**：
   - 修正 `updateCustomProjectileMotion(p, atk, def)` 回傳 `{ skipHit, handledPos }`，於 `updateProjectiles()` 明確判斷 `cm.skipHit` 與 `!cm.handledPos`，根治 `{ skipHit: false }` 恆為 truthy 導致全遊戲飛行道具與天降招式卡死原地之致命 Bug；同步修補 `p.gravity || p.grav`、`p.guardBreak` 與 `p.pull` 引力吸扯。
   - 新增貫穿光束 `isBeam`/`beamGrow` 高速伸長物理（自角色口／手起點數幀內迅速伸長貫穿全場，並於 `vfx_anim_v12.js` 採徑向漸層羽化波前，無硬邊白球）。
   - 解除 `spec`/`da`/`dv`/`ri` 連人衝刺過度煞車（`f.moveDrag = 0.96`＋`f.dashMomentumTimer`），丁次肉彈戰車變球滾衝、阿凱旋風飛踢、鳴人螺旋丸衝刺、卡卡西／佐助雷切千鳥突刺皆真實高速前衝 240–326px。
   - 放行正宗追蹤忍術（卡卡西雷犬、志乃寄壞蟲、迪達拉黏土鳥等 `V12_CANON_HOMING`）平滑追蹤。
2. **解除覺醒形態鎖死 `W+I` / `S+I` / `空中 I`（`build_game.py`、`v12_engine.js`）**：
   - 移除 `if (f.awakened)` 強制導向單一 `super` 的限制，覺醒形態完整開放 4 向奧義（`I` / `W+I` / `S+I` / `空中 I`），如 `kcmKuramaBeam`、`sixTailsBijuudamaUlt`、`baryonFinalFlare` 全數正常觸發且標記 `awakened: true`。
3. **全 94 張 48 幀原圖逐圖視覺審核＋招式習性重構（`work/_v132_audit/all94.json`、`v12_data.js`、`v12_engine.js`）**：
   - 逐隻目視檢視全部 94 張 48 幀原圖 Row 2～Row 5，修正原圖與物理模板落差（如丁次／少年丁次 `I` 改 `da` 帶彈跳滾衝、少年牙 `I` 改 `da`、阿修羅 `SI` 改 `bm` 戰神光束、井野 `I` 改 `bm` 心轉身光束、金身九喇嘛 `SI` 改金色尾獸砲 `bm`、雷影 `WI` 改 `dv`、手鞠 `WI` 改 `su`、佩恩 `WU` 補引力 `pull:1` 等 9 項模板修正與 555 筆參數校準）。
4. **依 48 幀原圖 Row 2 重做全 98 形態專屬 `J` 普攻／武器系統（`combo_profiles.js`）**：
   - **`ranged_proj` 遠程投擲／忍術普攻（12 角）**：迪達拉、天天／少年天天、手鞠、小南、志乃／少年志乃、佐井、井野／少年井野、白、輝夜，單按 `J`（含空中自動對地瞄準）即射出輕量專屬飛行道具並保留近距防落空。
   - **`puppet_attack` 傀儡師遠控（2 角）**：蠍、勘九郎，`J` 與方向 `J` 遠控傀儡於 170–178px 攻防。
   - **`chain_whip` 鎖鏈／長兵近遠雙用（6 角）**：飛段血腥三月鐮、帶土／忍戰帶土鐵鎖鏈、角都地怨虞觸手臂、我愛羅／少年我愛羅控砂矛，近段快揮、中後段遠甩長距拉斬。
   - **`long_melee`（31 形態）與 `roll_charge`/`beast_rush`**：猿魔棒、斬首大刀、鮫肌、巨劍等依原圖放大揮斬範圍與突進；全角色確保 `W+J` 升空挑飛開放命中跳取消、`S+J` 貼地掃擊彈起可再接連、`前+J` 明顯突進。
5. **新增獨立「空中 `I` 必殺技」（`airSuper` / `AI`）（`build_game.py`、`v12_engine.js`、`v12_data.js`、`anim_v12.js`、`atlas48/manifest.json`、`jp_moves.js`、`combat_upgrades_core.js`）**：
   - 全部 96 形態補齊獨立 `AI` 招式（新增 65 個空中必殺 kind，全 379 個 `V12_KIND_STYLE` 皆有對應手繪特效）、94 角雙 `manifest.json` 同步加入驗核安全格 `moves.AI`、全 99 形態補上 7 招互不重複的正宗日語招式名與 `AIR I` 專屬 Cut-in 橫幅。
6. **修復空中下攻擊（空中 `S+J`，`airDownAtk`）穿平台與落地接連技（`build_game.py`）**：
   - 長按 `S` 時於 `applyPhysicsAndPlatforms()` 直接穿透中途階梯平台直落最底層 `GROUND_Y=472`；放開 `S` 則穩停於下一個中途平台引爆。
   - 命中由直接強制倒地改為可銜接地面連技之受擊僵直／低彈跳（`hitstun=30+, kbY=-7.2`），落地可立即取消接地面 `J` / `U` / `I` 連段（保留 8-hit 防無限連上限）。
7. **全 94 角獨立萃取 437 張原生 HD 特效、0 跨角借圖（`extract_hd_vfx_v132.py`、`hd_parts/*.webp`、`gen_v12_registry.py`、`vfx_anim_v12.js`）**：
   - 在保留原有 55 張基礎特效上，從全 94 張 48 幀原圖新萃取 **382 張**無白邊手繪原生特效（總計 **437 張 / 1.81 MB**，全數經深底拼貼目視 QA 與邊緣人物殘影清理），建立 `CHAR_VFX_HD`（577 筆 `charId:kind` 專屬對照）並徹底淨化 `SIGNATURE_HD`（285 筆，0 跨角借圖：七代目鳴人自用金身九喇嘛爪擊弧非夜凱紅龍、佩恩自用紫白引力環非神威、阿修羅自用戰神光束非柱間佛像、佐井自用墨蛇非萬蛇、迪達拉 6 招各自獨立），並改為進場按需預載 `preloadCharVfx()` 維持 0.82ms/frame 極速。
8. **重寫五大元素真實物理動態演出（`vfx_anim_v12.js`）**：
   - 徹底根除靜態貼圖電風扇式硬轉：火焰／豪火球／天照黑炎改為零旋轉多切片火舌扭曲＋閃爍拉尾與火星；螺旋丸／螺旋手裏劍改為內外三層反向漩渦＋切線氣流弧；尾獸玉／求道玉改為壓縮自轉核心＋鋸齒放電電弧＋空間扭曲環；水遁／水龍／水斷波改為 9 切片正弦波浪形變＋翻捲白浪花與飛沫；雷遁／千鳥／雷犬／麒麟改為每 2 幀重繪鋸齒分岔閃電＋瞬亮微閃。
9. **少年下忍鳴人（`naruto_kid`）肩袖改回第一部正宗亮藍色（`fix_naruto_kid_blue.py`）**：
   - 精準重調 `atlas48/naruto_kid.webp`、`atlas48_single/naruto_kid.webp`、`portraits48/naruto_kid.webp` 肩袖與護額布為亮寶藍色並保留手繪陰影層次，100% 保護臉部、白領、橘衣、黑外框與螺旋丸。
10. **選角畫面完整雙人鍵盤操作（`build_game.py`、`team13_v124_roster/inject.py`）**：
    - 1P（`WASD` 移動 6×3 網格自動跨 5 頁並可切進援護／場地／規則／開戰、`J` 確認、`K` 返回）與 2P（`方向鍵` 獨立移動、`Numpad 1/1` 確認、`Numpad 2/2` 返回），橘金 1P 與青紅 2P 雙游標同格併排顯示且完整相容滑鼠操作與第 5 頁團藏。

## 3. 新視窗快速修改、重打包與驗收流程
```bash
ln -sfn /home/antigravity/changyushu214-commits/naruto-storm-hd2d/work /home/antigravity/work
```
1. **一鍵雙模式重打包**：
   ```bash
   python3 /home/antigravity/work/team4_integration/build_v12.py --strict --mode both
   ```
2. **自動化驗收指令（10 套全綠）**：
   ```bash
   S=/home/antigravity/work/team4_integration/_build/v12_single.html
   python3 /home/antigravity/work/team6_audit/audit_all_characters.py --mode final --html "$S"
   python3 /home/antigravity/work/team6_audit/check_moves_v12.py
   python3 /home/antigravity/work/team4_integration/test_v12_combat.py "$S"
   python3 /home/antigravity/work/team11_audio/test_audio_inject.py "$S"
   python3 /home/antigravity/work/team10_stages/test_stages_v12.py "$S"
   python3 /home/antigravity/work/team8_anim/test_anim_perf.py "$S"
   python3 /home/antigravity/work/team5_netcode/test_online_2tab.py "$S"
   python3 /home/antigravity/work/team4_integration/test_v12_perf.py "$S"
   python3 /home/antigravity/work/team4_integration/test_v12_perf.py --serve /home/antigravity/changyushu214-commits/naruto-storm-hd2d/dist/pages
   python3 /home/antigravity/work/team13_v124_roster/test_v124_roster.py
   ```
3. **同步發布**：
   - **GitHub Pages**：將 `dist/pages/.` 推送至 `gh-pages` 分支。
   - **Google Drive**：`gdrive mutate update 1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html --mime-type text/html`
