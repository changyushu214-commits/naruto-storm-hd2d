# 火影忍者：終極風暴 HD-2D（1080p 連線版）— 下一輪大升級交接手冊

本倉庫 `main` 分支已完整保存上一輪開發的**全部模組原始碼、高解析資產 JSON、單檔打包器與自動化 QA 腳本**，新聊天視窗開工可直接接續修改與重打包！

## 1. 線上發布與同步目標
- **免費遊玩網址（GitHub Pages，`gh-pages` 分支）**：`https://changyushu214-commits.github.io/naruto-storm-hd2d/`
- **Google Drive 同步目標（保留原 ID 與分享權限）**：`NARUTO_STORM_HD2D_85人連線版.html`（ID：`1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`）
- **原始基底檔**（Project 掛載）：`/home/antigravity/upload/naruto_storm_30_hd2d.html` 與 `/home/antigravity/upload/assets_85_v10_hd2d.json`

## 2. 目前已實裝並驗證通過的規格（v11 — 1080p 原畫質版）
- **畫面規格**：True 1080p（`<canvas width="1920" height="1080">` 2x 邏輯縮放＋`imageSmoothingEnabled = true` high 品質），26 組 AI 實繪 `768x96` 高清 8 幀精靈＋70 組既有精靈＝**96 張獨立零重複精靈**，96 張 AI 實繪 `112x112` 高清頭像（選角格左上角黃金 `?` 隨機格＋5 組宿命對決預設＋6 輔助角頭像格）。
- **陣容精簡（80 位可選角色＋16 組實戰覺醒換圖）**：補齊木葉十二忍少年版＋少年我愛羅＋少年卡卡西＋少年帶土＋獨立重繪成年佐助＋**培因篇仙人鳴人覺醒→六尾白骨骷髏骨甲尾獸衣 (`sixtails_naruto`)**；阿凱 6/7/8 門、小李六門、重粒子等純變身均併入本體覺醒換圖。
- **戰鬥與手感系統**：12 流派 96 形態專屬連招＋覺醒普攻/方向普攻/小招異變（覺醒鎖定常規 S+I 奧義改放覺醒爆發技）、普攻 72~162px 三級範圍與等寬刀光、大範圍無中文預警光圈、忍術對波 Clash、查克拉空中追擊、完美格擋彈反、動漫黑白閃幀、3v3 領隊即時切換（`Q`/`E`、2P `7`/`9`、手把右蘑菇頭＋換人突襲斬＋13 組小隊羈絆合體奧義）、戰鬥 Canvas 零中文招式字（僅日漫擬聲詞）＋僅擊殺觸發同視窗「終結奧義」。
- **18 座 HD-2D 場地**：原 12 座＋新 6 座（死亡森林、火影岩、妙木山、宇智波神殿、大鳴人大橋、砂隱競技場），含移動／彈跳／可破平台與 18 場地光影視差。
- **音效與特效**：10 組 VFX（含 32 格新透明特效）＋ 38 組多層次 WebAudio 火影音效＋和風搖滾 BGM。
- **線上連線**：5 碼房號多節點 WSS MQTT 雲端中繼＋背景自動升級 WebRTC P2P＋真實 Ping＋URL `#room=XXXXX` 一鍵入房＋斷線重連＋支援線上 1v1 / 3v3 領隊切換。

## 3. 新視窗快速修改與重打包流程
> 註：`build_game.py` 預設讀取 `/home/antigravity/work/`；新視窗開啟後只需先執行軟連結即可直接沿用原路徑：
```bash
ln -sfn /home/antigravity/changyushu214-commits/naruto-storm-hd2d/work /home/antigravity/work
```
1. 修改對應模組（例如 `work/team1_chars/combo_profiles.js`、`work/team3_vfx_sfx/`、`work/team4_integration/build_game.py` 等）。
2. 一鍵重打包單檔 HTML：
   ```bash
   python3 /home/antigravity/work/team4_integration/build_game.py
   ```
3. 執行三套自動化驗收：
   - 80 角六大閘門總審計：`python3 /home/antigravity/work/team6_audit/audit_all_characters.py --mode final --html /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html`
   - 單機 Playwright 實測：`python3 /home/antigravity/work/team4_integration/test_game_playwright.py /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html`
   - 雙視窗好友連線實測：`python3 /home/antigravity/work/team5_netcode/test_online_2tab.py /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html`
4. 驗收通過後同步發布：
   - 更新 GitHub Pages：切至 `gh-pages` 分支覆寫 `index.html` 後 `git push origin gh-pages`
   - 更新 Google Drive：`gdrive mutate update 1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh /home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html --mime-type text/html`
