# 火影忍者：終極風暴 HD-2D（v12.5 全96形態高清晰重製・動態方向近戰・34幀奧義特寫與上升氣流重製版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v12.5 全部模組原始碼、高清銳利資產（81 可選角色＋114 形態無損索引 WebP 圖集、7 組原生 96×96 晉升基礎角＋63 組 50×44 二段 EPX 賽璐珞清晰化、22 位不重複援護、18 座 HD-2D 場地、466+ 組動態特效、101 形態 6 招日語招式名與暖實打擊音效）、雙模式打包器 (`build_v12.py`)、自訂精靈轉檔工具 (`convert_custom_96x96.py`) 與 10 套自動化 QA 驗收腳本**，新聊天視窗開工可直接接續修改與重打包！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（3.64 MB / 3,812,789 B）＋ `sw.js` ＋ `assets/v12/`（151 個外部 HD WebP/JSON 資產，共 8.63 MB / 9,049,917 B，載入中自動漸進回退舊圖）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，10.82 MB / 11,343,826 B，無損索引 WebP＋`<template id="v12-embed">` 延遲解碼）
- **原始基底檔**（Project 掛載）：`/home/antigravity/upload/naruto_storm_30_hd2d.html` 與 `/home/antigravity/upload/assets_85_v10_hd2d.json`

## 2. v12 – v12.5 已實裝並驗證通過的規格
1. **v12.5 全 96 形態高清晰重製與覺醒一致性（`work/team8_anim/tools/sprite_process.py`、`atlas/`、`atlas_single/`）**：
   - **7 組基礎角色晉升原生 96×96 高清圖集**：`itachi`（曉袍黑衣，覺醒 `edo_itachi` 為穢土暗紅袍＋須佐火光）、`kakashi`（純上忍，覺醒 `dms_kakashi` 保留青藍須佐氣）、`madara`（鎧甲宇智波斑，覺醒 `valley_madara` 保留藍焰）、`hashirama`（基礎柱間，覺醒 `sage_hashirama` 保留金光仙術）、`minato`（火影白底紅焰披風，覺醒 `edo_minato` 保留金色九尾光）、`rocklee`（基礎小李，覺醒 `gate6_lee` 保留翠綠六門蒸氣）、`boruto`（基礎慕留人，覺醒 `karma_boruto` 保留角與楔印），基礎與覺醒皆 96×96 銳利清晰且辨識度分明。
   - **其餘 63 組 50×44 基礎形態全面升級**：自適應暗部提亮＋HSV 鮮明度提升＋22 色賽璐珞量化＋二段 Tolerance-EPX (4x)＋1px 內部高對比線條＋2px `#121018` 硬邊墨線與二值 Alpha（`atlas/` 3.91 MiB、`atlas_single/` 3.30 MiB）。
2. **v12.5 八大方向近戰動態演出（`work/team8_anim/anim_v12.js`，110 獨立姿勢）**：
   - 徹底強化 `upAtk`/`upAtk2`/`upAtk3`（蓄力挑空螺旋風柱→360° 空中迴旋斬→高空星爆下擊）、`downAtk`/`downAtk2`/`downAtk3`（超低掃堂揚塵→貼地衝擊錐→躍起碎地雙層震波）、`fwdAtk`（馬赫突刺音爆錐）與 `airDownAtk`（滯空蓄力→48° 隕石俯衝＋落地衝擊坑），維持 100% 完整 `cell.full`、0 重影 0 裂開、單幀繪製 ~0.58–0.64ms。
3. **v12.5 奧義特寫與招式回饋延長＋上升氣流重製（`combat_upgrades_core.js`、`build_game.py`）**：
   - `SUPER_FLASH_FRAMES` 提升至 **34 幀**（0.20–0.82 清晰滿不透明度停頓高原），`MOVE_FEED_FRAMES` 提升至 **115 幀**，確保招式名與方向徽章清晰可讀。
   - 場地機關 `gm === 'updraft'`（終結之谷瀑布、雨忍高塔）重製為**乾脆的上升氣流起飛機關**：繪製清晰半透明上升風柱環與氣流線；地面踏入觸發單次俐落起飛 (`vy=-15.2`, `updraftCd=78`, 風爆粒子＋`ビュォッ!!`)，離地後不再逐幀上拉，保留 100% 完整空中操控與 `S`/`↓` 快速落地脫離。
4. **v12.4 角色擴充、身高年齡比例、自訂轉檔工具與倒地修復**：
   - **可選角色 #81 — 志村團藏 (`danzo` / `danzo_izanagi`)**＋**22 位援護**（原 6 位＋16 位零重複新援護，緊湊可捲動援護條零溢出，位於 `work/team13_v124_roster/`）。
   - **`FORM_SCALE` 身高年齡比例表**（少年 `0.80–0.85`、新世代 `0.86–0.88`、疾風傳 `0.95–0.98`、成人 `1.00–1.03`、頭目 `1.06–1.12`，同步 `getAnchor` 不影響碰撞框）與自訂精靈轉檔 CLI `work/team8_anim/tools/convert_custom_96x96.py`。
   - 徹底修復實戰倒地重觸發與 KO 倒地 `10→0→10` 仰臥起坐循環 BUG（`applyHit` 拒絕攻擊倒地目標、`stateDur` 正確賦值、KO 鎖定 `stateTimer=0` 與 `kd_ground` 平躺）。
5. **核心戰鬥節奏、特效場地音效與雙人連線（v12–v12.3）**：
   - 空中連段節制（每趟滯空限 1 套空連）、HUD 招式回饋＋`COUNTER`/`PUNISH` (+12%)、零拼刀同幀互打、真實硬直與第 5 段防無限連倒地、揮空 `+5f` 懲罰、五向自由替身、防禦耐久條 (`guardMeter`)、81×7=567 招 U/I 零卡死、466+ 動態特效、18 座 HD-2D 場地、101 形態 6 招日語招式名表＋預設關閉 TTS (`voiceEnabled=false`)＋暖實 42 組打擊音效、5 碼房號 WSS MQTT＋WebRTC P2P＋URL `#room=XXXXX` 一鍵入房＋1v1/3v3 領隊切換。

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
   視覺驗收腳本：`python3 /home/antigravity/work/team12_verify/v125_visual_gate.py`
3. **同步發布**：
   - **GitHub Pages**：將 `dist/pages/.` 推送至 `gh-pages` 分支。
   - **Google Drive**：`gdrive mutate update 1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html --mime-type text/html`
