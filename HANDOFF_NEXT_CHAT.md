# 火影忍者：終極風暴 HD-2D（v12.4 團藏參戰・22 位援護・身高年齡比例與倒地修正版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v12.4 全部模組原始碼、高清銳利資產（81 可選角色＋114 形態無損索引 WebP 圖集、22 位不重複援護、18 座 HD-2D 場地、466+ 組動態特效、101 形態 6 招日語招式名與暖實打擊音效）、雙模式打包器 (`build_v12.py`)、自訂精靈轉檔工具 (`convert_custom_96x96.py`) 與 10 套自動化 QA 驗收腳本**，新聊天視窗開工可直接接續修改與重打包！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（3.62 MB / 3,798,642 B）＋ `sw.js` ＋ `assets/v12/`（151 個外部 HD WebP/JSON 資產，共 8.05 MB / 8,446,071 B，載入中自動漸進回退舊圖）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，10.23 MB / 10,725,287 B，無損索引 WebP＋`<template id="v12-embed">` 延遲解碼）
- **原始基底檔**（Project 掛載）：`/home/antigravity/upload/naruto_storm_30_hd2d.html` 與 `/home/antigravity/upload/assets_85_v10_hd2d.json`

## 2. v12 – v12.4 已實裝並驗證通過的規格
1. **v12.4 角色與援護擴充模組（`work/team13_v124_roster/`，接線於 `build_v12.py` 最後注入）**：
   - **可選角色 #81 — 志村團藏 (`danzo` / 覺醒 `danzo_izanagi`)**：完整 6 招原著互異招式（`U` 風遁・真空玉!!、`W+U` 風遁・真空連波!!、`S+U` 風遁・真空刃!!、`I` 風遁・真空大玉!!、`W+I` 口寄せ・夢貘!! 吸引撕裂、`S+I` 裏四象封印術!! 墨印結界）＋覺醒 `伊邪那岐!!`（木遁爆發＋2 次寫輪眼減傷護盾）；選角第 5 頁滿編 18/18 格。
   - **22 位援護角色（保留原 6 位＋新增 16 位與 81 可選角色零重複援護）**：海野伊魯卡 (`iruka`)、夕日紅 (`kurenai`)、御手洗紅豆 (`anko`)、香燐 (`karin`，補血＋補查克拉)、重吾 (`jugo`)、達魯伊 (`darui`)、黑土 (`kurotsuchi`)、長十郎 (`chojuro`)、多由也 (`tayuya`)、黑白絕 (`zetsu`)、山椒魚半藏 (`hanzo`)、二尾由木人 (`yugito`)、六尾羽高 (`utakata`)、七尾楓 (`fu`)、蛤蟆文太 (`gamabunta`)、森乃伊比喜 (`ibiki`)；緊湊可捲動 22 援護選擇條零溢出，全 16 位皆具獨立實戰效果、像素精靈/頭像與純日語 HUD 招式回饋。
2. **v12.4 角色身高年齡比例修正 & 自訂精靈轉檔工具（`work/team8_anim/`）**：
   - **`FORM_SCALE` 比例表 (`anim_v12.js`)**：依年齡與原著體型調整視覺繪製比例（不影響邏輯碰撞框）——少年組 `0.80–0.85`（解決 `kakashi_kid` 比大人高問題）、新世代 `0.86–0.88`、疾風傳少年 `0.95–0.98`、標準成人 `1.00–1.03`（`onoki` 0.78）、高大頭目 `1.06–1.12`（`kisame` 1.10、`raikage` 1.12），並同步 `getAnchor` 讓特效錨點精準對齊。
   - **自訂 96×96 精靈轉檔 CLI (`work/team8_anim/tools/convert_custom_96x96.py`)**：支援 1×8 / 8×1 條狀圖、4×2 / 2×4 網格與 8 張 PNG 資料夾，自動去背、水平翻轉 (`--flip`)、統一腳底基準線轉成 `768×96` RGBA 寫入 `work/hd2d_sprites/batch_custom.json`，加 `--apply` 自動重跑 `sprite_process.py`→`sprite_masks.py`→`build_rig.py`。
3. **v12.4 倒地循環 BUG 徹底修復（`build_game.py`、`anim_v12.js`、`test_v12_combat.py`）**：
   - `applyHit` 拒絕攻擊已處於 `knockdown` 狀態之角色（零倒地連續重觸發循環）；受擊/倒地/`triggerKO`/`triggerUltimateFinish` 皆正確設定 `stateDur`；KO 倒地結束鎖定 `stateTimer = 0`（修復原 `10→0→10` 無限仰臥起坐循環）；`anim_v12.js` 在 `f.hp <= 0` 時將倒地進度鎖於 `kd_ground` (`p <= 0.78`)，敗者平躺至回合切換。
4. **核心戰鬥節奏與判讀（v12–v12.3：`build_game.py`、`combat_upgrades_core.js`）**：
   - 空中連段節制（每趟滯空限 1 套空連、`airComboUsed` 落地重置、`airAtk3`/`airDownAtk` 強制擊落）、三向奧義日語特寫橫幅 (`SUPER_FLASH` `I`/`W+I`/`S+I`)、P1/P2 角落 75f HUD 招式回饋＋`COUNTER`/`PUNISH` (+12% 增傷)、零近戰拼刀與同幀互打、真實硬直鎖定與第 5 段防無限連倒地、揮空禁提前取消並 `+5f` 硬直、五向自由替身、查克拉節奏調降、防禦耐久條 (`guardMeter`)、81×7=567 招 U/I 零卡死。
5. **像素銳利圖集、三向必殺動畫、466+ 特效、18 座 HD 場地、暖實音效與雙人連線**：
   - 硬二值 Alpha＋Tolerance-EPX＋240 色無損索引 WebP `cell.full`（114 形態、107 姿勢、0 重影 0 裂開、單幀 ~0.64ms）；`V12_JP_MOVES` 全 101 形態 6 招日語原著招式名＋預設關閉 TTS (`voiceEnabled=false`) 搭配暖實 42 組打擊音效；5 碼房號 WSS MQTT＋WebRTC P2P＋URL `#room=XXXXX` 一鍵入房＋1v1/3v3 領隊切換（同步 `guardMeter`/`fastFall`/`airDash`/`comboStep`/`shieldFlash`/`comboTaken`/`hitConnected`/`airComboUsed`）。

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
   （若只需測特定模組：`build_v12.py --skip-core --only team13_v124_roster`；自訂角色精靈：`python3 /home/antigravity/work/team8_anim/tools/convert_custom_96x96.py <char_id> <input> --apply`）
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
   視覺驗收腳本：
   ```bash
   python3 /home/antigravity/work/team12_verify/v124_visual_gate.py
   ```
3. **同步發布**：
   - **GitHub Pages**：將 `dist/pages/.` 推送至 `gh-pages` 分支。
   - **Google Drive**：`gdrive mutate update 1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html --mime-type text/html`
