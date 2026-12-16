# 火影忍者：終極風暴 HD-2D（v12.7 連擊僵直手感・自然終結倒地與必殺必倒地版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v12.7 全部模組原始碼、高清銳利資產（81 可選角色＋114 形態無損索引 WebP 圖集、7 組原生 96×96 晉升基礎角＋63 組 50×44 二段 EPX 賽璐珞清晰化、22 位不重複援護、18 座 HD-2D 場地、466+ 組動態特效、101 形態 6 招日語招式名與暖實打擊音效）、雙模式打包器 (`build_v12.py`)、自訂精靈轉檔工具 (`convert_custom_96x96.py`) 與 10 套自動化 QA 驗收腳本**，新聊天視窗開工可直接接續修改與重打包！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（3.64 MB）＋ `sw.js` ＋ `assets/v12/`（151 個外部 HD WebP/JSON 資產，共 8.63 MB / 9,049,917 B，載入中自動漸進回退舊圖）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，10.82 MB / 11,348,334 B，無損索引 WebP＋`<template id="v12-embed">` 延遲解碼）
- **原始基底檔**（Project 掛載）：`/home/antigravity/upload/naruto_storm_30_hd2d.html` 與 `/home/antigravity/upload/assets_85_v10_hd2d.json`

## 2. v12 – v12.7 已實裝並驗證通過的規格
1. **v12.7 連擊僵直手感・自然終結倒地與必殺必倒地（`combat_upgrades_core.js`、`build_game.py`、`test_v12_combat.py`）**：
   - **不再一碰就倒地無敵**：移除 `checkMeleeHit`、`updateProjectiles` 與非奧義 `explodeProjectile` 的單擊強制倒地旗標；普攻、`fwdAtk`、`U` 忍術與終結段 (`atk4`/`upAtk3`/`downAtk3`/`airAtk3`/`airDownAtk`) 命中皆維持受擊方處於可追擊的 **`hurt` 僵直狀態**（終結段標記 `defender.pendingKnockdown = true`），讓玩家順暢銜接 `J1→J2→J3→J4→U→I`、`fwdAtk→J`、`U→dash→J` 等連段。
   - **動作停止才自然倒地**：當 `hurt` 僵直結束且無新攻擊延續（或空中砸擊落地 `vy > 3.5`）時，若 `pendingKnockdown === true` 立即自然轉入近中距離倒地 (`30f`＋`24f` 起身無敵)。
   - **必殺技 (`I`/`W+I`/`S+I`) 必倒地**：單段奧義 (`options.isUlt && !options.multiHitUlt`) 立即強制倒地 (`38f`)；多段奧義 (`options.isUlt && options.multiHitUlt`) 每段皆設定 `pendingKnockdown = true`，確保吃滿完整多段奧義後於結束瞬間必定倒地。
   - **防無限連安全上限**：`ANTI_INFINITE_KNOCKDOWN_HIT = 8`（連續受擊達第 8 段強制立即倒地＋`24f` 起身無敵，兼顧長連段爽度與零無限連）。
2. **v12.6 奧義 2.55 秒可讀性與近中距離壓制**：
   - `SUPER_FLASH_FRAMES = 78`（~1.30s，0.12–0.88 清晰停頓高原）＋特寫結束後接續不阻塞戰鬥的 **75 幀 (~1.25s) 奧義標題緞帶 (`battle.superBanner`)**＋**150 幀 (~2.5s)** HUD 招式回饋；近戰連段推離上限 `<= 5.8`，倒地摩擦 `0.76/0.94`，穩定落在近中壓制距離。
3. **v12.5 全 96 形態高清晰重製・動態方向近戰與上升氣流重製**：
   - 7 組基礎角色晉升原生 96×96（`itachi`/`kakashi`/`madara`/`hashirama`/`minato`/`rocklee`/`boruto`）＋63 組 50×44 基礎形態暗部提亮/22 色賽璐珞量化/二段 EPX (4x)/1px 內部線條；8 大方向近戰動態演出 (`anim_v12.js`，110 獨立姿勢)；終結之谷與雨忍高塔上升氣流重製為清晰風柱與單次俐落起飛 (`vy=-15.2`, `updraftCd=78`)。
4. **v12.4 角色擴充、身高年齡比例、自訂轉檔工具與倒地修復**：
   - **可選角色 #81 — 志村團藏 (`danzo` / `danzo_izanagi`)**＋**22 位援護**（原 6 位＋16 位零重複新援護，位於 `work/team13_v124_roster/`）；`FORM_SCALE` 身高年齡比例表；自訂精靈轉檔 CLI `work/team8_anim/tools/convert_custom_96x96.py`；KO 倒地零循環平躺修復。
5. **核心戰鬥節奏、特效場地音效與雙人連線（v12–v12.3）**：
   - 空中連段節制、HUD 招式回饋＋`COUNTER`/`PUNISH` (+12%)、零拼刀同幀互打、揮空 `+5f` 懲罰、五向自由替身、防禦耐久條 (`guardMeter`)、81×7=567 招 U/I 零卡死、466+ 動態特效、18 座 HD-2D 場地、101 形態 6 招日語招式名表＋預設關閉 TTS (`voiceEnabled=false`)＋暖實 42 組打擊音效、5 碼房號 WSS MQTT＋WebRTC P2P＋URL `#room=XXXXX` 一鍵入房＋1v1/3v3 領隊切換。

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
   （自訂角色精靈轉檔：`python3 /home/antigravity/work/team8_anim/tools/convert_custom_96x96.py <char_id> <input> --apply`）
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
