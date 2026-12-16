# 火影忍者：終極風暴 HD-2D（v12.3 空中連段節制・三向必殺動畫與日語大招橫幅版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v12.3 全部模組原始碼、高清銳利資產（96 形態無損索引 WebP 圖集、18 座 HD-2D 場地、466+ 組動態特效、99 形態 6 招日語招式名與暖實打擊音效）、雙模式打包器 (`build_v12.py`) 與自動化 QA 驗收腳本**，新聊天視窗開工可直接接續修改與重打包！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（3.58 MB / 3,751,490 B）＋ `sw.js` ＋ `assets/v12/`（115 個外部 HD WebP/JSON 資產，共 8.03 MB / 8,420,949 B，載入中自動漸進回退舊圖）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，10.15 MB / 10,646,870 B，無損索引 WebP＋`<template id="v12-embed">` 延遲解碼）
- **原始基底檔**（Project 掛載）：`/home/antigravity/upload/naruto_storm_30_hd2d.html` 與 `/home/antigravity/upload/assets_85_v10_hd2d.json`

## 2. v12 / v12.1 / v12.2 / v12.3 已實裝並驗證通過的規格
1. **核心戰鬥節奏與判讀升級（`work/team4_integration/build_game.py`、`combat_upgrades_core.js`）**：
   - **v12.3 空中連段節制與重力回歸**：追蹤 `f.airComboUsed` / `f.airHoverUsed` / `f.airAtkCd`（僅落地重置），每次滯空最多執行 1 套空中攻擊鏈（`airAtk→airAtk2→airAtk3` 或 `airDownAtk` 或 1 次 `airSpec`，打完或揮空即鎖定直到落地）；限制滯空懸浮（僅首段 `airAtk` 輕微停頓 `vy=-1.5`，後續自然受重力墜落），`airAtk3` 與 `airDownAtk` 命中強制擊落倒地 (`vy>=9.5`)。
   - **v12.3 三向奧義日語特寫橫幅 (`SUPER_FLASH(f, slot)`)**：依方向鍵區分三種視覺主題——`I` 水平前衝斬帶、`W+I` 陡峭昇天斬帶＋衝天光柱、`S+I` 俯衝碎地斬帶＋赤金衝擊波，搭配 `SFX_V12.getMoveNameJP(id, slot)` 粗體日語原著大招名與按鍵徽章 (`I`/`W+I`/`S+I`)。
   - **v12.3 HUD 招式回饋與 COUNTER/PUNISH (+12% 增傷)**：P1/P2 角落 75f 招式動態提示（顯示剛施放之日語招式、`カワリミ!!`、`ガードブレイク!!`、`カウンター!!`/`パニッシュ!!`），命中對手起手或揮空硬直觸發 `+12%` 反擊增傷。
   - 延續 v12.2：零近戰拼刀與同幀互打（每幀交替更新順序＋命中強制打斷＋hitstop 輸入緩衝）、真實硬直鎖定 (`24–35f`) 與第 5 段防無限連強制倒地（`38f` 倒地＋`24f` 起身無敵）、揮空禁提前取消並 `+5f` 硬直、五向自由替身 (`neutral`/`left`/`right`/`up`/`down`＋`14f` 無敵＋`smoke_puff_anime`)、查克拉獲取再降速 ~35%（`CHAKRA_HIT_ATK: 2.6`, `REGEN_MULT: 0.25`）、勝利鏡頭 `camZoom=1.28`。
   - 延續 v12：80×7=560 招 U/I 零卡死、防禦耐久條 (`guardMeter` 100→0)＋受擊護盾裂紋＋105f 破防暈眩、零自動轉向/吸鐵/追蹤衝刺/鎖敵投射物、衝刺 `L` 冷卻與每趟滯空限 1 次空中衝刺、空中單按 `S`/`ArrowDown` 快速落地 (`fastFall`)、寧次大招平衡。
2. **96 形態原著招式審計（`work/team1_chars/`、`work/team3_vfx_sfx/vfx_projectiles_and_combat_fx.js`、`work/team6_audit/`）**：
   - 80 可選角＋16 覺醒形態全面原著化，96/96 形態 `I` / `W+I` / `S+I` 嚴格三招互異，戰鬥畫布零中文招式字，96 組勝利動作設定檔 (`victory_profiles_v12.json`)。
3. **96 形態像素銳利化＋三向必殺動畫引擎（`work/team8_anim/`，v12.2–v12.3）**：
   - **像素銳利管線 (`sprite_process.py` & `build_rig.py`)**：硬二值 Alpha＋Tolerance-EPX＋整數倍 `INTER_NEAREST`＋硬邊 `#121018` 墨線，240 色無抖動索引 **Lossless WebP** 打包 96 形態完整幀 `cell.full`（`atlas/` 3.49 MB WebP；`atlas_single/` 3.01 MB WebP）。
   - **零重影無裂開＋三向必殺與空連動作分化 (`anim_v12.js`)**：強制 `imageSmoothingEnabled=false`、107 獨立姿勢，完整 `cell.full` 單次繪製零四肢撕裂。v12.3 強化三向剪影：`spec`/`super` 伏身水平突刺＋水平速度線；`upSpec`/`upSuper` 蓄力昇天躍起＋垂直氣柱＋上揚殘影弧；`subSpec`/`downSuper` 騰空重砸碎地＋雙層地板衝擊波；空連 `airAtk`/`airAtk2`/`airAtk3` 與陡峭俯衝 `airDownAtk` 剪影分明；單幀繪製 ~0.71ms。
4. **466+ 組多幀動態特效（`work/team9_vfx/vfx_anim_v12.js`）**：
   - 12 屬性×7 形態＋通靈剪影＋防禦碎裂/打擊火花/塵煙/速度線＋6 幀日系手繪雲霧 `smoke_puff_anime`＋8 大流派手部聚氣與突進氣流。
5. **18 座 1080p HD-2D 視差場地（`work/team10_stages/`）**：
   - 18 座原創高清風景（`assets/hd/` 1920×1080 WebP；`assets/lite/` 1280×720），5 層深度視差與動態環境粒子，地板線鎖定 `GROUND_Y=472`。
6. **99 形態 6 招日語招式名表＋暖實打擊音效（`work/team11_audio/`、`work/team3_vfx_sfx/sound_engine_v2.js`，v12.3）**：
   - 新增 `window.V12_JP_MOVES` 與 `SFX_V12.getMoveNameJP(charId, slot)`（由 `build_jp_moves.py` 依 `moves_audit_v12.md` 產出），涵蓋全 99 形態 6 招互異日語原著招式名（`spec`/`upSpec`/`subSpec`/`super`/`upSuper`/`downSuper`＋`awaken`）。
   - 預設關閉瀏覽器 TTS（`SFX_V12.voiceEnabled === false`，避免機械朗讀感），專注呈現暖實紮實的全 42 組打擊/屬性/防禦音效與低調氣息衝擊音（主匯流排溫暖 EQ＋天花板 ≤0.60，實測峰值 0.384 ≤ 0.65，零破音；手動開啟 `voiceEnabled=true` 時仍可朗讀該招日語名）。
7. **線上雙人連線（`work/team5_netcode/netcode_v2.js`）**：
   - 5 碼房號 WSS MQTT 中繼＋自動升級 WebRTC P2P＋URL `#room=XXXXX` 一鍵入房＋1v1/3v3 領隊切換，並同步 v12–v12.3 狀態欄位：`guardMeter`/`fastFall`/`airDash`/`comboStep`/`shieldFlash`/`comboTaken`/`hitConnected`/`airComboUsed` 與客端破防特效音效（24/24 雙分頁 E2E 通過）。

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
   視覺驗收（v12.2 全 96 形態勝利姿勢 / v12.3 三向必殺橫幅與姿勢）：
   ```bash
   python3 /home/antigravity/work/team12_verify/v122_visual_gate.py
   python3 /home/antigravity/work/team12_verify/v123_visual_gate.py
   ```
3. **同步發布**：
   - **GitHub Pages**：將 `dist/pages/.` 推送至 `gh-pages` 分支。
   - **Google Drive**：`gdrive mutate update 1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html --mime-type text/html`
