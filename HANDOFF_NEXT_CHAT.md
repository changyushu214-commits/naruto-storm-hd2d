# 火影忍者：終極風暴 HD-2D（v12.2 銳利像素・無重影戰鬥節奏與日語招式語音版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v12.2 全部模組原始碼、高清銳利資產（96 形態無損索引 WebP 圖集、18 座 HD-2D 場地、466+ 組動態特效、99 形態日語招式語音與暖實打擊音效）、雙模式打包器 (`build_v12.py`) 與自動化 QA 驗收腳本**，新聊天視窗開工可直接接續修改與重打包！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（3.51 MB / 3,681,275 B）＋ `sw.js` ＋ `assets/v12/`（115 個外部 HD WebP/JSON 資產，共 8.03 MB / 8,420,949 B，載入中自動漸進回退舊圖）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，10.09 MB / 10,576,655 B，無損索引 WebP＋`<template id="v12-embed">` 延遲解碼）
- **原始基底檔**（Project 掛載）：`/home/antigravity/upload/naruto_storm_30_hd2d.html` 與 `/home/antigravity/upload/assets_85_v10_hd2d.json`

## 2. v12 / v12.1 / v12.2 已實裝並驗證通過的規格
1. **核心戰鬥節奏重製（`work/team4_integration/build_game.py`、`combat_upgrades_core.js`）**：
   - **v12.2 零互打拼刀與強制打斷**：移除近戰互撞拼刀 (`resolveMeleeClash`)，改為每幀交替更新順序 (`battle.ambientTick & 1`)；`applyHit` 命中當幀立即將受擊方轉為 `hurt`/`knockdown` 並清空其攻擊狀態與輸入緩衝，徹底杜絕同幀互打；新增 hitstop 輸入緩衝確保連段與替身不掉鍵。
   - **v12.2 真實硬直鎖定與防無限連**：提升普攻/方向技硬直（`atk1`: 24f、`atk2`: 26f、`atk3`: 28f、其餘近戰 26–35f）；追蹤 `defender.comboTaken` 與溫和傷害遞減 (`max(0.45, 1 - prevCombo * 0.08)`)、第 5 段起硬直衰減並強制倒地（38f 倒地＋24f 起身無敵）。
   - **v12.2 揮空懲罰**：連段取消與必殺取消嚴格要求 `f.hitConnected`（命中或被防禦），揮空近戰/必殺不可提前取消並附加 `+5f` 揮空硬直。
   - **v12.2 五向自由替身 (`performSubstitution`)**：依方向鍵決定瞬移落點（無方向繞背 `opp.x - opp.facing * 92`、左/右 `±165px`、上高空 `y-135` + `vy=-3`、下後撤 `155px`），重置 `comboTaken=0`、賦予 `14f` 無敵、生成木樁與 `smoke_puff_anime` 煙霧。
   - **v12.2 查克拉節奏再降速 & 勝利鏡頭微調**：命中/防禦查克拉獲取再下調 ~35%（`CHAKRA_HIT_ATK: 2.6`, `CHAKRA_HEAVY_ATK: 4.2`, `CHAKRA_HIT_DEF: 2.2`, `CHAKRA_HEAVY_DEF: 3.5`, `CHAKRA_GUARD_ATK: 1.3`, `CHAKRA_GUARD_DEF: 2.0`, `REGEN_MULT: 0.25`）；勝利鏡頭縮放調整為 `camZoom = 1.28`。
   - 延續 v12：80×7=560 招 U/I 零卡死、防禦耐久條 (`guardMeter` 100→0)＋受擊護盾裂紋＋105f 破防暈眩、零自動轉向/吸鐵/追蹤衝刺/鎖敵投射物、衝刺 `L` 冷卻與每趟滯空限 1 次空中衝刺、空中單按 `S`/`ArrowDown` 快速落地 (`fastFall`)、寧次大招平衡、不阻塞戰鬥 16f `SUPER_FLASH` 特寫。
2. **96 形態原著招式審計（`work/team1_chars/`、`work/team3_vfx_sfx/vfx_projectiles_and_combat_fx.js`、`work/team6_audit/`）**：
   - 80 可選角＋16 覺醒形態全面原著化，96/96 形態 `I` / `W+I` / `S+I` 嚴格三招互異，戰鬥畫布零中文招式字，96 組勝利動作設定檔 (`victory_profiles_v12.json`)。
3. **96 形態像素銳利化＋零重影無裂開動畫引擎（`work/team8_anim/`，v12.2 重製）**：
   - **像素銳利管線 (`sprite_process.py` & `build_rig.py`)**：徹底移除 Lanczos4/GaussianBlur/膨脹造成的霧面模糊，改為硬二值 Alpha (`{0,255}`＋淡幀自適應恢復)、Tolerance-EPX (`scale2x_tol(22)`)＋整數倍 `INTER_NEAREST`、硬邊 `#121018` 墨線描邊，並以 240 色無抖動索引 **Lossless WebP** 打包 96 形態全 8 格完整幀 `cell.full: [x,y,w,h,dx,dy]` 與分件（`atlas/` `--res 224` 僅 3.49 MB WebP；`atlas_single/` `--res 160` 僅 3.01 MB WebP）。
   - **零重影零身體裂開 (`anim_v12.js`)**：強制 `ctx.imageSmoothingEnabled = false`，移除所有半透明幀間淡入淡出 (`cf=1`)、身體重影殘像、偏移亮邊複製與 4 方向模糊光暈；改以單次 `drawImage` 繪製完整 `cell.full`（全 96 形態零四肢撕裂/身體裂開，僅高速衝刺/突進時保留離散殘影）；勝利姿勢僅使用乾淨格 `0`/`5`/`2`/`4` 配接地查克拉環與上升星芒（已透過 `v122_visual_gate.py` 全 96 形態 4×24 圖鑑逐張目視驗證 PASS）；單幀繪製 ~0.66ms。
4. **466+ 組多幀動態特效（`work/team9_vfx/vfx_anim_v12.js`）**：
   - 12 屬性×7 形態＋通靈剪影＋防禦碎裂/打擊火花/塵煙/速度線＋6 幀日系手繪雲霧 `smoke_puff_anime`（接線衝刺/覺醒/五向替身）＋8 大流派手部聚氣與突進氣流。
5. **18 座 1080p HD-2D 視差場地（`work/team10_stages/`）**：
   - 18 座原創高清風景（`assets/hd/` 1920×1080 WebP；`assets/lite/` 1280×720），5 層深度視差與動態環境粒子，地板線鎖定 `GROUND_Y=472`。
6. **日語招式語音＋暖實不刺耳打擊音效（`work/team11_audio/`、`work/team3_vfx_sfx/sound_engine_v2.js`，v12.2 重製）**：
   - 徹底移除暈眩刺耳的 3-formant 機械嗡鳴，改以 **Web Speech API (`window.speechSynthesis`, `lang: 'ja-JP'`)** 內建全 99 形態原著日語招式/奧義/覺醒/勝利喊招表 (`V12_CALLOUTS`，自動取消過期佇列、`SFX_V12.voiceEnabled` / `SFX_V12.muted` 可開關)；快速普攻/受擊/破防改用短促暖實氣息與拳腳衝擊音（不洗版語音）。
   - 全 42 組打擊與屬性音效＋主匯流排溫暖 EQ（-4dB @ 3.4kHz、9.8kHz 低通、天花板 ≤0.60）重調，不刺耳、打擊紮實（60 連擊壓力測試峰值 0.417 ≤ 0.65、實測注入峰值 0.357、零破音）。
7. **線上雙人連線（`work/team5_netcode/netcode_v2.js`）**：
   - 5 碼房號 WSS MQTT 中繼＋自動升級 WebRTC P2P＋URL `#room=XXXXX` 一鍵入房＋1v1/3v3 領隊切換，並同步 v12/v12.2 狀態欄位：`guardMeter`/`fastFall`/`airDash`/`comboStep`/`shieldFlash`/`comboTaken`/`hitConnected` 與客端破防特效音效（24/24 雙分頁 E2E 通過）。

## 3. 新視窗快速修改、重打包與驗收流程
```bash
ln -sfn /home/antigravity/changyushu214-commits/naruto-storm-hd2d/work /home/antigravity/work
```
1. **一鍵雙模式重打包（先跑 `build_game.py`，再依序注入 `team8_anim`→`team11_audio`→`team10_stages`→`team9_vfx`）**：
   ```bash
   python3 /home/antigravity/work/team4_integration/build_v12.py --strict --mode both
   # 產出：
   #   dist/pages/{index.html, sw.js, assets/v12/**}
   #   /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html
   #   /home/antigravity/work/team4_integration/_build/v12_single.html
   ```
   （若只需測特定模組：`build_v12.py --skip-core --only team9_vfx`；一鍵跑完整測試：`build_v12.py --test`）
2. **自動化驗收指令（9 套全綠）**：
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
   ```
   視覺驗收（全 96 形態勝利姿勢與 12 形態戰鬥狀態）：
   ```bash
   python3 /home/antigravity/work/team12_verify/v122_visual_gate.py
   ```
3. **同步發布**：
   - **GitHub Pages**：將 `dist/pages/.` 推送至 `gh-pages` 分支。
   - **Google Drive**：`gdrive mutate update 1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html --mime-type text/html`
