# AGENTS.md — 《火影忍者：終極風暴 HD-2D》專案開發規範與 v14 交接手冊

本檔案供 **所有 AI 開發助手（Antigravity、OpenAI Codex / ChatGPT、Claude Code 等）** 讀取，確保換視窗或換工具接手時 100% 延續設計準則、美術規格與驗收流程。

## 1. 專案基本資訊
- **倉庫**: `changyushu214-commits/naruto-storm-hd2d`（`main` 為原始碼與資產，`gh-pages` 為線上靜態站）
- **線上遊玩網址**: `https://changyushu214-commits.github.io/naruto-storm-hd2d/`
- **Google Drive 單檔目標 ID**: `1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`（`NARUTO_STORM_HD2D_85人連線版.html`）
- **待補齊 Drive 高清 48 幀原圖 ID（已上傳）**:
  - `zabuza`（成年再不斬）: `1ZwkmuSR3-XSyw1AoGJ0Db8mGsJd5JSEg`（`sheet_zabuza_1797486165127.jpg`）
  - `yamato`（大和）: `1aA6hQoS83Q03kobYgrgsDpMGLHFs3mHa`（`sheet_yamato_1797486165339.jpg`）
- **工作目錄捷徑**: `ln -sfn $(pwd)/work /home/antigravity/work`

## 2. 最高原則（不可違反）
1. **角色名單**: 維持 **81 位基礎可選角（5 頁）**，16+1 個覺醒形態專供戰鬥內覺醒變身，不拆為獨立可選角色。
2. **零跨角借圖**: 凡涉及角色動作、招式物理或特效調整，必須實際比對 48 幀原圖（`work/team8_anim/atlas48/<id>.webp` / `work/team8_anim/hd_sheets/<id>.jpg`）與 `work/_v132_audit/all94.json`，絕不跨角借圖。
3. **禁止小畫家風程式塗鴉**: 不要用 Canvas 2D `moveTo`/`lineTo`/`quadraticCurveTo` 疊畫粗糙幾何線條、三角形火焰或地板閃電折線覆蓋原圖；特效應優先使用手繪原生萃取圖（`work/team9_vfx/hd_parts/*.webp`）搭配乾淨粒子／光暈。
4. **發布門檻**: 改完後必須執行 `python3 work/team4_integration/build_v12.py --strict --mode both`，跑完 `HANDOFF_NEXT_CHAT.md` 全套 **10/10 自動化測試＋Playwright 動態連拍目視驗收**，全綠才同步發布至 `gh-pages`、`main` 與 Google Drive。

## 3. v14 已定案修改清單
1. **選角與開戰流程**:
   - 規則設定（時間、血條數、回合數、陷阱開關、道具開關）於選角前/獨立步驟完成。
   - 1P vs CPU：依序選 1P 主角 → 1P 援護 → 對手主角 → 對手援護 → 下一頁選場地後直接開戰。
   - 2P 對戰：雙方同時選角與援護（允許重複角色，實戰需有異色/外觀區分）→ 下一頁選場地後直接開戰。
   - `K` 返回上一步選擇；清理重複 `P1`/`P2` 與 `1P`/`2P` 雙重游標標籤；1P vs CPU 不顯示 2P 游標。
   - 少年鳴人（`naruto_kid`）藍色比對原圖亮藍部分再調亮回第一部正宗亮藍。
2. **道具系統**: 場地隨機掉落補血與補查克拉道具（受「道具開關」控制，具冷卻與數量上限，不可連續狂掉）。
3. **戰鬥節奏、硬直與 CD**:
   - 忍術（`U`/`W+U`/`S+U`）**不耗查克拉**，但新增**冷卻時間（CD）**與**收招硬直（Recovery）**。
   - 禁止忍術命中同時無縫取消開大招（如寧次回天同時疊開大招），確保雙方有喘息與拼搏空間。
4. **再不斬與大和**: 下載 Drive 上兩張新圖執行 `import_hd48.py` 等流程接入（只有成年再不斬，無少年版）。
5. **勝利畫面**: 停留時間延長 `+1.0 ~ +1.5` 秒（`+60 ~ +90` 幀）。
6. **查克拉與 1/2/3 格大招**:
   - 開場查克拉從 `0` 開始，集氣速度比 v13.2 微幅加快。
   - 傷害嚴格對應消耗：**1 格 (`100`) < 2 格 (`200`) < 3 格 (`300` MAX)**，並更新教學與出招表。
7. **遠程攻擊距離**: `ranged_proj` 增加最小安全距離並移除同步近戰判定，禁止貼臉命中。
8. **急降落與空中動作**: 放慢急降落速度；空中下墜過程按鍵可轉為空中下/前/上普攻與空中下忍術，出招後繼續下墜。
9. **去背與比例**: 修復 `import_hd48.py` 封閉白色空洞（如第 13 格防禦姿勢白底）與腳底水平重心對齊；修正 `kiba` 蹲姿 `bodyH` 誤放大問題，統一全角色比例。
10. **招式與特效校正（含全 96 角自動掃描）**:
    - 修正鼬 `S+I` 月讀誤用須佐能乎、柱間明神門誤用樹界降誕、佩恩黑棒誤用球體、佩恩萬象天引改為中距離吸引、博人舊圖集千手觀音殘留、鬼鮫鯊魚動態流暢化。
    - 自動掃描全 96 角招式名與 48 幀原圖/特效對應，修正所有跨角或不符項目。
11. **少年鳴人 (`naruto_kid`) 覺醒形態修正**:
    - 修正 `work/team1_chars/build_roster_data.py`（L36）與 `characters_new10.json`（L541）將 `naruto_kid` 覺醒指向成年 `kurama_naruto` 的錯誤；改為維持少年鳴人本體＋48 幀原圖內紅邊狂暴九尾外衣形態（紅/朱紅查克拉邊緣 `#dc2626` 覺醒演出，不變成成年鳴人）。

## 4. 專案 Skills 與交接補充

從本 Git 倉庫或子目錄啟動 Codex。新階段先看 HANDOFF.md 和相關任務。按需求載入 .agents/skills/<名稱>/SKILL.md，再按需查 references。其他工具可直接讀同一路徑。

|任務|Skill|
|---|---|
|里程碑、分支、交接|$project-management|
|名單、原畫、錨點與雙版索引|$character-integrity|
|姿勢、片段、播放|$character-animation|
|外觀、比例、去背|$art-direction|
|忍術、奧義、覺醒特效|$jutsu-vfx|
|判定、取消與平衡|$combat-system|
|選角、操作與 HUD|$game-ui-ux|
|場地、道具與陷阱|$stage-environment|
|CPU、模式、連線|$game-modes-ai|
|音樂、音效、語音|$game-audio|
|幀時間、載入與延遲|$performance-optimization|
|建置、驗收、發布|$qa-build-release|

保留以上原規範和 HANDOFF_NEXT_CHAT.md。三隻試作及完整規格確認前不得擴批。原始 48 格及既有成果只讀，新增版本隔離。遊戲變更遵守第 2 節發布門檻，缺件、測試失敗或作者未確認時不得發布。文件與技能修改驗證發現、腳本及差異，不能據此宣稱遊戲通過驗收。

每個重要階段同步 MASTER_TASK_LIST.md、DECISION_LOG.md、KNOWN_ISSUES.md、HANDOFF.md、CHANGELOG.md。保留已確認設計與未完成事項，記錄 commit、測試範圍、風險及作者待決項。
