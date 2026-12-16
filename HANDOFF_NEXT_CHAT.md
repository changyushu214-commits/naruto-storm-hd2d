# 火影忍者：終極風暴 HD-2D（v12.1 動作特效精修版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v12.1 全部模組原始碼、高清資產（96 形態分件圖集、18 座 HD-2D 場地、466+ 組動態特效、99 形態聲線音效）、雙模式打包器 (`build_v12.py`) 與自動化 QA 驗收腳本**，新聊天視窗開工可直接接續修改與重打包！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（3.46 MB）＋ `sw.js` ＋ `assets/v12/`（115 個外部 HD WebP/JSON 資產，共 10.69 MB，載入中自動漸進回退舊圖）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，10.07 MB，壓縮 WebP＋`<template id="v12-embed">` 延遲解碼）
- **原始基底檔**（Project 掛載）：`/home/antigravity/upload/naruto_storm_30_hd2d.html` 與 `/home/antigravity/upload/assets_85_v10_hd2d.json`

## 2. v12 / v12.1 已實裝並驗證通過的規格
1. **核心戰鬥重製（`work/team4_integration/build_game.py`、`combat_upgrades_core.js`）**：
   - 徹底修復 U/I 卡死與查克拉不足按 I 吃掉 U 的問題（80×7=560 招零卡死）。
   - 移除 `tired`/暴走凍結，改為終極風暴式**防禦耐久條 (`guardMeter` 100→0)**：純防禦姿態＋受擊才顯示半透明護盾裂紋閃光（移除藍色防禦圓弧），破防觸發 105f `guardBreak` 暈眩＋回滿。
   - 移除所有自動轉向、普攻吸鐵 (`magnet`)、追蹤衝刺 (`chaseDash`) 與投射物鎖敵 (`homing`)。
   - 衝刺 `L` 重製（長距離 14f＋34f 冷卻＋每次滯空限 1 次空中衝刺、落地重置）；新增空中單按 `S`/`ArrowDown` 快速落地 (`fastFall`)，不與 `S+J` 下劈衝突。
   - 查克拉累積減慢約 2.5–3x；寧次大招削弱（`invuln<=4`、移除遠程鎖定）；全角色施放 I/W+I/S+I 觸發不阻塞戰鬥的 16f **Super Flash 動漫特寫切入 (`window.SUPER_FLASH`)**；勝負新增 `window.V12_VICTORY(f)` 勝利演出。
2. **96 形態原著招式審計（`work/team1_chars/`、`work/team3_vfx_sfx/vfx_projectiles_and_combat_fx.js`、`work/team6_audit/`）**：
   - 80 可選角＋16 覺醒形態全面原著化（綱手痛天腳＋蛞蝓、小櫻櫻花衝＋百豪、扉間水斷波/飛雷神斬/互乘起爆符、再不斬無聲殺人術/霧隱/水牢、水月水鐵炮/水化、照美冥溶遁/沸遁、鬼鮫專屬鯊魚、迪達拉專屬黏土、15 位少年角還原第一部招式）。
   - 96/96 形態的 `I` / `W+I` / `S+I` 嚴格三招互異，戰鬥畫布零中文招式字；96 組勝利動作設定檔 (`victory_profiles_v12.json`)。
3. **96 形態分件骨骼動畫引擎（`work/team8_anim/`，v12.1 精修）**：
   - 所有 96 形態均由原遊戲精靈經純演算法去背修復、縫合錯切幀、統一基準線 `y=248` 並分割 8 部位（頭/軀幹/前後手腳/武器/披風飾品），產出 `atlas/`（Pages HD WebP 6.31 MB）與 `atlas_single/`（單檔壓縮 3.07 MB）。
   - `anim_v12.js`：102 獨立姿勢跨 35 狀態，v12.1 升級 **8 幀動漫忍者奔跑 (`run_1..run_8`) ＋護額/披風速度擺動延遲**、全 15 招近戰**三層銳利動漫月牙殘影弧 (`FORM_STYLE` 覆蓋全 96 形態：`blade`/`taijutsu`/`chakra_palm` 與各時期鳴人/佐助專屬配色)**、**4 階段必殺/奧義編排 (`windup`→`charge`→`release`→`recover`) ＋ `ANIM_V12.getPhase(f)` 介面**、`dash`/`awaken`/分身通靈自動觸發 `smoke_puff_anime`，以及全 96 形態原著 6 類勝利姿勢 (`V12_VICTORY_PROFILES`→`V12_VICTORY_POSE`)；單幀繪製 ~0.74–1.12ms。
4. **466+ 組多幀動態特效（`work/team9_vfx/vfx_anim_v12.js`，v12.1 精修）**：
   - 12 屬性×7 形態＋通靈剪影（蛞蝓/蛤蟆/蛇/鯊/狼/龍/木手/蟲/鳥）＋防禦碎裂/打擊火花/塵煙/速度線，全部涵蓋 314 組新原著招式與既有投射物。
   - v12.1 新增 **6 幀日系手繪暗墨描邊雲霧 `smoke_puff_anime`（別名 `smoke_puff`，同步接線至瞬身取消）**、與 `ANIM_V12.getPhase`/`getAnchor` 同步的**手部錨點聚氣＋突進包覆氣流特效（覆蓋全 96 形態 8 大流派：`rasengan`/`chidori`/`fist`/`palm`/`flame`/`water`/`sand`/`ink`）**，並強化球體與斬擊的暗墨對比與高光邊緣。
5. **18 座 1080p HD-2D 視差場地（`work/team10_stages/`）**：
   - 18 座原創高清風景（`assets/hd/` 1920×1080 WebP 4.3 MB；`assets/lite/` 1280×720 1.6 MB），`stages_v12.js` 具 5 層深度視差、動態光束/日夜色調/環境粒子，地板線鎖定 `GROUND_Y=472` 不影響碰撞。
6. **拳拳到肉音效＋99 形態語音合成（`work/team11_audio/`、`work/team3_vfx_sfx/sound_engine_v2.js`）**：
   - 42 組多層次純 WebAudio 音效＋99 形態 3-formant 聲線語音 (`SFX_V12.voice`)＋大招混音壓低 (`duck`)＋防削波限幅器（60 連擊壓力測試峰值 ≤0.666、零破音）。
7. **線上雙人連線（`work/team5_netcode/netcode_v2.js`）**：
   - 5 碼房號 WSS MQTT 中繼＋自動升級 WebRTC P2P＋URL `#room=XXXXX` 一鍵入房＋1v1/3v3 領隊切換，並新增同步 v12 `guardMeter`/`fastFall`/`airDash`/`comboStep`/`shieldFlash` 與客端破防特效音效。

## 3. 新視窗快速修改、重打包與驗收流程
```bash
ln -sfn /home/antigravity/changyushu214-commits/naruto-storm-hd2d/work /home/antigravity/work
```
1. **一鍵雙模式重打包（先跑 `build_game.py`，再依序注入 `team8_anim`→`team11_audio`→`team10_stages`→`team9_vfx`）**：
   ```bash
   python3 /home/antigravity/work/team4_integration/build_v12.py --strict
   # 產出：
   #   dist/pages/{index.html, sw.js, assets/v12/**}
   #   /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html
   #   /home/antigravity/work/team4_integration/_build/v12_single.html
   ```
   （若只需測特定模組：`build_v12.py --skip-core --only team9_vfx`；一鍵跑完整測試：`build_v12.py --test`）
2. **自動化驗收指令**：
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
3. **同步發布**：
   - **GitHub Pages**：將 `dist/pages/.` 推送至 `gh-pages` 分支。
   - **Google Drive**：`gdrive mutate update 1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html --mime-type text/html`
