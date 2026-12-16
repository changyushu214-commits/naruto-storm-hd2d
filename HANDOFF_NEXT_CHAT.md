# 火影忍者：終極風暴 HD-2D（v13 Full — 48幀原生手繪 HD-2D 革命・22組高清特效・瞬轉與反替身版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v13 Full 全部模組原始碼、全 85 張高清手繪資產（78 形態原生 48 幀 `8×6` HD-2D 動作圖集＋7 位去背高清團藏與援護＋22 組高清去背動態特效零件＋18 座 1080p HD-2D 場地＋101 形態 6 招日語招式名與暖實打擊音效）、雙模式打包器 (`build_v12.py`)、48 幀自動化匯入器 (`import_hd48.py`)、自訂精靈轉檔工具 (`convert_custom_96x96.py`) 與 10 套自動化 QA 驗收腳本**，新聊天視窗開工可直接接續修改與重打包！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（3.68 MB / 3,861,680 B）＋ `sw.js` ＋ `assets/v12/`（252 個外部 HD WebP/JSON 資產，共 23.63 MB / 24,775,925 B，含 78 形態 `1280×864` 48 幀 HD 圖集＋22 組 `vfx_hd` 高清特效零件，載入中自動漸進回退舊圖）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，24.73 MB / 25,929,271 B，內嵌 78 形態 `768×516` 48 幀精簡圖集＋22 組高清特效＋`<template id="v12-embed">` 延遲解碼）
- **原始基底檔**（Project 掛載）：`/home/antigravity/upload/naruto_storm_30_hd2d.html` 與 `/home/antigravity/upload/assets_85_v10_hd2d.json`

## 2. v13 Full 核心革新與歷代已驗證規格
1. **v13 原生 48 幀 HD-2D 動作革命（`work/team8_anim/anim_v12.js`、`inject.py`、`tools/import_hd48.py`、`atlas48/`、`atlas48_single/`）**：
   - **78/78 形態原生 48 幀 (`8×6`) HD-2D 圖集**：由 `import_hd48.py`（外緣連通去白底＋雙重去白邊抗暈＋逐行智慧接縫裁切＋基準線對齊）自動產出 Pages 版 `1280×864` (14.60 MB) 與單檔精簡版 `768×516` (10.00 MB)，零白邊、零吃白袍/白髮/眼睛。
   - **60fps 絲滑原生 48 幀狀態播放 (`ANIM_V12 __v: 13`)**：3 幀呼吸待機 (`0..2`)、5 幀忍者奔跑 (`3..7`)、起跳/騰空/空翻/落地/防禦/受擊/倒地 (`8..15`，KO `hp<=0` 永久平躺 `15`)、8 幀普攻與方向近戰 (`16..23`)、Row 3/4/5 完整手繪忍術/奧義/覺醒/勝利動作 (`24..45`)，78/78 全數完成人工視覺校驗（`vicCell` 53 組歸位 `0`、25 組保留 `45` 英雄姿；`hasVfx31` 13 組排除純特效格），完整保留 `FORM_SCALE` 身高年齡比例與漸進回退機制；單幀繪製 ~1.05ms。
   - **7 位綠幕/洋紅/青幕去背高清團藏與援護（`work/team13_v124_roster/assets/`）**：`danzo`、`danzo_izanagi`、`iruka`、`kurenai`、`anko`、`karin`、`jugo` 全面升級高清 `768×96` 精靈與 `64×64` 頭像（自動偵測去背＋去溢色零色邊）。
2. **v13 22 組高清去背動態特效零件（`work/team9_vfx/hd_parts/*.webp`，總計僅 157.1 KB）**：
   - 替身煙霧 (`smoke_hd.webp`) 與物理旋轉替身木樁 (`log_hd.webp`)、螺旋丸/螺旋手裏劍/火球/雷球/尾獸玉、三色劍氣斬擊弧 (`slash_blue/cyan/violet_hd.webp`)、火/雷光束、查克拉/紅蓮爆裂、神威漩渦、風遁/水遁/砂浪、水龍/鮫鯊/蛤蟆/千手觀音通靈剪影，全部接線 `VFX_V12` 與 `ctx.add_asset('vfx_hd/...')`。
3. **v13 戰鬥操作靈敏度與博弈三大升級（`build_game.py`、`combat_upgrades_core.js`、`test_v12_combat.py`）**：
   - **第 1 幀即時左右轉身＋後按優先 SOCD**：追蹤 `prevLeft`/`prevRight`/`lastDir`，快速 `A↔D` 切換絕不卡鍵；可行動時按 `A+J`/`A+U`/`A+I`/`A+K`/`A+S`（含防禦中轉身與命中取消）皆於第 1 幀立即轉身；地面折返加速度提升至 `0.60`。
   - **反替身第 1 幀瞬轉防禦/反擊 (`subReactTimer = 24`)**：對手替身繞背後，攻擊方立即獲得 `24f` 反應視窗，可於第 1 幀瞬轉並取消成防禦、衝刺、跳躍或反擊（同時開放命中取消進防禦）。
   - **先手打斷對手大招 (`f.invuln = 0` on Super Startup)**：移除奧義起手無敵，若敵人於我方攻擊揮出後才按 `I`/`W+I`/`S+I`，我方攻擊將於其起手期直接打斷並觸發 `カウンター!!`。
4. **延續 v12 – v12.7 完整戰鬥與連線規格**：
   - 連擊僵直手感＋自然終結倒地 (`pendingKnockdown`)＋單/多段必殺必倒地＋第 8 段防無限連強制倒地 (`ANTI_INFINITE_KNOCKDOWN_HIT=8`)；78 幀奧義特寫＋75 幀不阻塞奧義標題緞帶＋150 幀 HUD 招式回饋；近中距離倒地壓制；終結之谷/雨忍高塔上升氣流乾脆起飛；可選角色 81 位（含團藏）＋22 位零重複援護；81×7=567 招 U/I 零卡死；18 座 1080p HD-2D 場地；101 形態 6 招日語招式名表＋預設關閉 TTS (`voiceEnabled=false`)＋暖實 42 組打擊音效；5 碼房號 WSS MQTT＋WebRTC P2P＋URL `#room=XXXXX` 一鍵入房＋1v1/3v3 領隊切換。

## 3. 新視窗快速修改、重打包與驗收流程
```bash
ln -sfn /home/antigravity/changyushu214-commits/naruto-storm-hd2d/work /home/antigravity/work
```
1. **一鍵雙模式重打包（先跑 `build_game.py`，再依序注入 `team8_anim`→`team11_audio`→`team10_stages`→`team9_vfx`→`team13_v124_roster`）**：
   ```bash
   python3 /home/antigravity/work/team4_integration/build_v12.py --strict --mode both
   # 產出：
   #   dist/pages/{index.html, sw.js, assets/v12/**}
   #   /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html
   #   /home/antigravity/work/team4_integration/_build/v12_single.html
   ```
   （匯入新 48 幀手繪圖集：`python3 /home/antigravity/work/team8_anim/tools/import_hd48.py --forms <ids> --merge`；自訂 8 格精靈轉檔：`python3 /home/antigravity/work/team8_anim/tools/convert_custom_96x96.py <char_id> <input> --apply`）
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
