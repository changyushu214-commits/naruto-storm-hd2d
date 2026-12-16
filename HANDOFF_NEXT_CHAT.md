# 火影忍者：終極風暴 HD-2D（v12.6 手感精修・近距離倒地壓制與 2.55 秒奧義演出版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v12.6 全部模組原始碼、高清銳利資產（81 可選角色＋114 形態無損索引 WebP 圖集、7 組原生 96×96 晉升基礎角＋63 組 50×44 二段 EPX 賽璐珞清晰化、22 位不重複援護、18 座 HD-2D 場地、466+ 組動態特效、101 形態 6 招日語招式名與暖實打擊音效）、雙模式打包器 (`build_v12.py`)、自訂精靈轉檔工具 (`convert_custom_96x96.py`) 與 10 套自動化 QA 驗收腳本**，新聊天視窗開工可直接接續修改與重打包！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（3.64 MB / 3,815,949 B）＋ `sw.js` ＋ `assets/v12/`（151 個外部 HD WebP/JSON 資產，共 8.63 MB / 9,049,917 B，載入中自動漸進回退舊圖）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，10.82 MB / 11,346,986 B，無損索引 WebP＋`<template id="v12-embed">` 延遲解碼）
- **原始基底檔**（Project 掛載）：`/home/antigravity/upload/naruto_storm_30_hd2d.html` 與 `/home/antigravity/upload/assets_85_v10_hd2d.json`

## 2. v12 – v12.6 已實裝並驗證通過的規格
1. **v12.6 實戰手感與奧義可讀性精修（`combat_upgrades_core.js`、`build_game.py`、`test_v12_combat.py`）**：
   - **近中距離倒地壓制與連段銜接**：防無限連門檻 `ANTI_INFINITE_KNOCKDOWN_HIT` 調升至 **6**（完整 4 段普攻＋必殺/奧義取消順暢不中斷）；非倒地近戰連段水平推離上限收束至 `<= 5.8`；倒地水平吹飛收斂至 `4.8–7.2`、垂直 `vy` `-6.5..-5.2` 並提高倒地摩擦 (`onGround ? 0.76 : 0.94`)，讓對手穩定落在近中距離（~43–150px）而非飛出半個畫面。
   - **總長 2.55 秒奧義大招顯示**：`SUPER_FLASH_FRAMES` 提升至 **78 幀**（~1.30s，0.12–0.88 清晰滿不透明度停頓高原）；特寫結束後接續於畫面上中側顯示不阻塞戰鬥的 **75 幀 (~1.25s) 奧義標題緞帶 (`battle.superBanner` / `v12RenderSuperBanner`)**，搭配 **150 幀 (~2.5s)** HUD 招式回饋，總可視時間較 v12.5 增加約 +2.0 秒。
2. **v12.5 全 96 形態高清晰重製・動態方向近戰與上升氣流重製**：
   - **7 組基礎角色晉升原生 96×96**（`itachi`/`edo_itachi`、`kakashi`/`dms_kakashi`、`madara`/`valley_madara`、`hashirama`/`sage_hashirama`、`minato`/`edo_minato`、`rocklee`/`gate6_lee`、`boruto`/`karma_boruto`）＋**63 組 50×44 基礎形態**自適應暗部提亮/22 色賽璐珞量化/二段 Tolerance-EPX (4x)/1px 內部線條。
   - **8 大方向近戰動態演出 (`anim_v12.js`，110 獨立姿勢)**：`upAtk1-3`、`downAtk1-3`、`fwdAtk`、`airDownAtk` 全新剪影與動能特效（完整 `cell.full`、0 重影 0 裂開）。
   - **上升氣流重製 (`gm === 'updraft'`)**：終結之谷與雨忍高塔改為清晰的半透明上升風柱＋地面踏入單次俐落起飛 (`vy=-15.2`, `updraftCd=78`)，離地保留 100% 完整空控與 `S`/`↓` 快速落地脫離。
3. **v12.4 角色擴充、身高年齡比例、自訂轉檔工具與倒地修復**：
   - **可選角色 #81 — 志村團藏 (`danzo` / `danzo_izanagi`)**＋**22 位援護**（原 6 位＋16 位零重複新援護，位於 `work/team13_v124_roster/`）。
   - **`FORM_SCALE` 身高年齡比例表**（少年 `0.80–0.85`～頭目 `1.06–1.12`，不影響邏輯碰撞框）與自訂精靈轉檔 CLI `work/team8_anim/tools/convert_custom_96x96.py`。
   - 徹底修復倒地重觸發與 KO 倒地 `10→0→10` 仰臥起坐循環 BUG。
4. **核心戰鬥節奏、特效場地音效與雙人連線（v12–v12.3）**：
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
