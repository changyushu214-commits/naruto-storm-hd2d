# 火影忍者：終極風暴 HD-2D（v13.1 — 94/96 原生 48 幀忠實分鏡・55 組原圖衍生特效・對戰規則自訂與實測精修版）— 下一輪交接手冊

本倉庫 `main` 分支已完整保存 **v13.1 全部模組原始碼、101 張高清手繪資產（94/96 形態原生 48 幀 `8×6` HD-2D 動作圖集＋94 張 96×96 第 0 格高清頭像＋7 位去背高清團藏與援護＋55 組從原圖萃取之無白邊手繪動態特效部件＋18 座 1080p HD-2D 場地＋101 形態 6 招日語招式名與暖實打擊音效）、雙模式打包器 (`build_v12.py`)、48 幀自動化匯入器 (`import_hd48.py`，同時支援 `<id>.jpg` 與 `sheet_<id>_<ts>.jpg`)、94 角逐格動作審核器 (`audit_rows48.py`)、原圖像素攻擊範圍校準器 (`calibrate_ranges_48.py`) 與 10 套自動化 QA 驗收腳本**，新聊天視窗開工可直接接續！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支，外部資產按需載入＋Service Worker 快取）**：
  `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
  - `dist/pages/index.html`（3.76 MB / 3,938,252 B）＋ `sw.js` ＋ `assets/v12/`（395 個外部 HD WebP/JSON 資產，約 27.3 MB，含 94 形態 `1280×864` 48 幀 HD 圖集＋94 張 96×96 HD 頭像＋55 組 `vfx_hd` 原圖手繪特效零件）
- **Google Drive 單檔同步目標（保留原 ID 與分享權限）**：
  `NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`，28.37 MB / 29,748,936 B，內嵌 94 形態 `768×516` 48 幀精簡圖集＋94 張 HD 頭像＋55 組原圖手繪特效＋`<template id="v12-embed">` 延遲解碼）
- **原圖素材來源**：
  - 倉庫內：`work/team8_anim/hd_sheets/<char_id>.jpg`（94 張）
  - Google Drive `narto draw` 資料夾（ID：`1mzyP2Nl0s3z_vuiQAch8bAdWgszatV9I`）
- **尚待補齊素材清單（等補傳後直接執行 `import_hd48.py`＋`extract_portraits48.py`＋`audit_rows48.py`＋`calibrate_ranges_48.py` 一鍵接上）**：
  - 最後 2 位可操控 48 幀形態：`yamato`、`zabuza`
  - 最後 11 位高清援護：`chojuro`、`darui`、`fu`、`gamabunta`、`hanzo`、`ibiki`、`kurotsuchi`、`tayuya`、`utakata`、`yugito`、`zetsu`

## 2. v13.1 核心精修項目（全數完成 Playwright 視覺截圖抽驗＋10/10 測試全綠）
1. **94/96 原生 48 幀 HD-2D 圖集補齊與逐角分鏡對齊（`anim_v12.js`、`atlas48/manifest.json`、`audit_rows48.py`）**：
   - 匯入 `naruto draw 2.zip` / `hd_sheets/` 新增 16 形態（`anbu_kakashi`, `ashura`, `baryon`, `choji`, `deidara`, `gaara`, `haku`, `hashirama`, `hidan`, `hinata`, `hiruzen`, `indra`, `ino`, `jiraiya`, `juubito`, `kabuto`），總數由 78 升級至 **94 / 96**。
   - **94/94 逐角人工視覺核對 Row 3/4/5 與 `V12_MOVES` (`U / W+U / S+U / I / W+I / S+I`) 精準映射**：全面排除獨立純特效格（如鼬火球 27／烏鴉 31／黑炎 35-36、扉間水龍 26-28／爆炸 44-45、卡卡西雷犬 34-35／水龍 39／純漩渦 45、迪達拉黏土鳥與爆破、我愛羅純砂浪等），確保角色永不變形閃成漂浮特效；並讓七代目鳴人、綱手、鼬、扉間、佐助、卡卡西等全 94 隻角色每顆按鍵皆 100% 播對原圖對應招式。
   - **釋放幀權重停留 (`pickSeqWeighted`)＋收招餘韻 (`7f` 可即時打斷)＋多幀流暢近戰 (`SEQ48_ATK1..AIRDOWN`)＋單調進度防回跳 (`m.maxP`)**：徹底解決單按 `J` 像靜態單格貼圖與揮空加幀動畫倒跳卡頓的問題；所有 15 種近戰段數皆順暢播完 3 幀 Row 2 連續動作，大招與忍術釋放幀停留清晰。
2. **選角畫面高清化、94 張原圖臉部頭像與進場零閃回預載（`build_game.py`、`extract_portraits48.py`、`team8_anim/inject.py`）**：
   - `renderSelectPreviews()` 優先改接 `ANIM_V12.drawForm()` 顯示高清 48 幀動態角色預覽（同時支援 7 位高清團藏／援護）。
   - 由 94 隻 48 幀原圖第 0 格裁切出 94 張清晰 `96×96` RGBA 頭像（`portraits48/*.webp`，395.6 KB），全面替換選角格、預覽框與對戰 HUD 頭像。
   - 新增 `preloadCharForms()`：於初始載入、選角渲染、卡片懸停與 `startBattleMatch()` 進場前同步預載雙方（含 3v3 隊友、覺醒形態與援護）的 `anim48/<id>.webp`，進場第 1 幀即達 `ready48=true`，零閃回舊圖。
3. **55 組原圖手繪特效全面萃取＋同畫風動態衍生＋48 幀本體零遮擋（`extract_hd_vfx_v131.py`、`hd_parts/*.webp`、`vfx_anim_v12.js`）**：
   - 由 101 張原圖萃取並目視驗收 **55 組無白邊手繪 WebP 特效部件**（總計 336.3 KB）：7 色手繪劍氣斬擊弧、天照黑炎、隕石、水龍、火龍、夜凱紅龍、雷犬、麒麟、蛞蝓、烏鴉群、黏土飛鳥、大蛇、冰晶碎裂、起爆符、大爆炸、蘑菇雲、碎石坑洞、手裏劍風暴、替身煙霧與木樁等。
   - `vfx_anim_v12.js` 實作多層反向旋轉、彈性縮放（`easeOutBack`）、方向拉伸＋雙／三層殘影拖尾、以及全 `V12_KIND_STYLE` 通用對照（確保 100% 飛行道具與空中 `I` 皆以高清手繪特效呈現）。
   - `drawFighterSync()` 與 `drawFighter48()` 針對 48 幀角色於 `spec/super` 期間徹底關閉覆蓋人物臉部與身體的舊版程式光球與幾何色塊，完整凸顯原圖手繪特效。
4. **實測手感與對戰系統升級（`build_game.py`、`silky_motion_and_ranges.js`、`calibrate_ranges_48.py`）**：
   - **空揮連段銜接 (`comboLinkTimer` / `dirLinkTimer`)**：在 100% 保留揮空懲罰與防無限連機制的前提下，練習模式空揮連按 `J → J → J → J`（以及 `W+J`、`S+J`）也能流暢打出完整多段連擊。
   - **牆角推擠與換邊修正**：在左右邊界衝刺或跳躍越過貼牆對手時，自動將貼牆對手往場內推開並正確解開 `dx === 0` 死結，徹底解決邊緣無法換邊進攻的問題。
   - **空中 `I` 與前跳空中 `I`**：空中施放奧義加入短暫滯空緩衝與前移慣性，完整呈現空中必殺動畫與高清特效。
   - **94 張原圖像素實測攻擊範圍校準**：`calibrate_ranges_48.py` 量測 94 隻角色 Row 2 近戰與 Row 3/4/5 招式實際像素延伸，嵌入 `SPRITE48_RANGE_PROFILES`（含 4 隻舊圖／團藏共 98 形態），使每隻角色 `J`/方向`J`/`U`/方向`U`/`I`/方向`I` 的判定範圍貼合原圖比例（如再不斬 132px > 我愛羅 120px > 鳴人 100px > 綱手 87px）。
   - **對戰規則自訂列與場地陷阱開關（`#matchRulesBar`、`#tpGimmick`）**：選角畫面新增一鍵切換 **場地陷阱開／關**（練習模式預設關閉且可於底部工具列即時切換）、**對戰時間（60秒／99秒／180秒／無限 `∞`）**、**血條數（×1／×2／×3 多段層疊血條 HUD）**、與 **勝場賽制（1戰決勝／3戰2勝／5戰3勝）**。

## 3. 新視窗快速修改、補傳匯入與驗收流程
```bash
ln -sfn /home/antigravity/changyushu214-commits/naruto-storm-hd2d/work /home/antigravity/work
```
1. **補齊最後 2 隻 48 幀（`yamato`, `zabuza`）或 11 位援護後一鍵匯入**：
   ```bash
   python3 /home/antigravity/work/team8_anim/tools/import_hd48.py --in-dir /home/antigravity/work/team8_anim/hd_sheets --forms yamato,zabuza
   python3 /home/antigravity/work/team8_anim/tools/extract_portraits48.py
   python3 /home/antigravity/work/team8_anim/tools/audit_rows48.py --verify
   python3 /home/antigravity/work/team6_audit/tools/calibrate_ranges_48.py
   ```
2. **一鍵雙模式重打包**：
   ```bash
   python3 /home/antigravity/work/team4_integration/build_v12.py --strict --mode both
   ```
3. **自動化驗收指令（10 套全綠）**：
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
4. **同步發布**：
   - **GitHub Pages**：將 `dist/pages/.` 推送至 `gh-pages` 分支。
   - **Google Drive**：`gdrive mutate update 1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html --mime-type text/html`
