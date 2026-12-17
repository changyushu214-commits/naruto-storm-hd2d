# 接手入口

遊戲基準 commit `f4ced4d`。本階段為 `codex/project-skills`，目前 checkout 的完整 commit 用 `git rev-parse HEAD` 讀取，文件版本用 `git log -1 --format=%H -- HANDOFF.md`。每次交接附上這兩個結果，避免讓文件引用自身尚未產生的雜湊。

- 已完成　96 組來源核對、三隻 r3 試作、兩組命中爆炸離線預覽與 Skills 建置。原遊戲未合併這些實驗。
- 待作者確認　A1 美術與規格驗收。腳步揚塵及斑火遁保留，分拍風刃、命中爆炸待看。尚未授權全量擴充。
- 進行中　B1 已完成本機環境、唯讀 CI 定義及隔離 QA 指令。K1 仍缺兩個 V10 原檔。取得後依下節重跑。
- 阻礙　見 KNOWN_ISSUES.md。B1 與實驗室 r3 的測試紀錄分開。A1 後續仍依「原畫招式對照-命中爆炸.html」核對命中與落空。
- 待作者確認　兩組爆炸與旋轉偏好、三隻整體、長期規格、擴批及任何正式發布。

## B1 交接 · 2026-12-17

作者選定本機 `ChatGPT/my child/naruto-storm-hd2d`。起點 `70cbdf2d0416ab355cdf3fcfd5225295047b0f7b`，本機實作 `ed2d3851ccd1414fe85234820c80345549b2d175`。後續交接提交只更新文件。遠端查核時有 main、gh-pages 及 codex/project-skills，連線帳戶可讀寫。本輪無推送、部署或 Drive 寫入。

### 先跑不需要原檔的檢查

從倉庫根目錄執行。本機 .venv 已備妥 Python 3.12.16、Pillow 13.0.0、Playwright 1.66.0 與專案內的 Chromium Headless Shell。Node 24.24.0 由 PATH 提供。新環境需 Git、Python 3.12 和 Node 24，先做一次安裝。

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-qa.txt
PLAYWRIGHT_BROWSERS_PATH=0 .venv/bin/python -m playwright install --only-shell chromium
```

每次執行以下指令。Linux 若缺系統函式庫，可參照 .github/workflows/b1.yml 安裝相依套件。

```bash
source .venv/bin/activate
export PLAYWRIGHT_BROWSERS_PATH=0
python3 scripts/test_b1.py
python3 work/team8_anim/test_anim_perf.py
```

- 本機七項檢查 7/7，返回 0。檢查 96 組原圖與錨點、兩份各 94 項的舊索引、JS 語法、命令及失敗條件。封裝測試使用無遊戲核心的片段，在暫存副本跑五個模組，Pages 和單檔各 777 資產、8 段腳本。只驗證封裝介面。
- 獨立預覽返回 0，96 形態、114 姿勢、36 動作、120 筆取樣、主控台與頁面錯誤 0。初次 Chrome 因 /favicon.ico 404 返回 1。測試伺服器對此路徑回覆 204 後，Chrome 與專案 Chromium 均通過。比對圖在 work/team8_anim/shots/，不列入正式連拍驗收。
- CI 設定為推送 main 或 `codex/**`、向 main 提 PR 及手動觸發。權限僅 `contents: read`，停用 checkout 憑證保存，只留執行日誌。已在本機解析 YAML 並執行測試，未線上執行。若工作流程有問題，在開發分支撤回工作流程檔案的變更，無須回退線上遊戲。

### 原檔齊備後的完整驗收

先確認兩個原件來源，將 `naruto_storm_30_hd2d.html` 和 `assets_85_v10_hd2d.json` 放在 Git 忽略的 `upload/`，或設定 `STORM_UPLOAD_DIR` 指向同時包含兩檔的目錄。預檢只核對版本標記、基本結構與 Node 可用性。沿用上面的虛擬環境與瀏覽器設定。

```bash
python3 .agents/skills/qa-build-release/scripts/preflight.py
python3 scripts/qa.py
```

本輪預檢、`python3 work/team4_integration/build_v12.py --strict --mode both` 與 `python3 scripts/qa.py` 均返回 2，首項缺件為 HTML，JSON 也缺。未產生新成品，十組回歸未執行。舊成品不得補位。

預檢通過後，qa.py 複製 Git 追蹤的 work 檔案目前內容至全新 .qa-runs/ 子目錄。請先確認 git status，未追蹤檔案不會複製。重建音訊、寫入稽核報告和清理 Pages 都只在副本發生。腳本執行雙模式 strict，核對輸出與單檔一致性，依 HANDOFF_NEXT_CHAT.md 第 3 節順序跑十組，首個錯誤即停。查看該目錄的 qa.json、編號日誌、work/team4_integration/_build/v12_single.html 和 dist/pages/。保留命令、返回碼、HEAD 與輸入輸出 SHA-256。修復後重新執行。R1 仍需正式版動態連拍、人工驗收及作者發布授權。

## 試作復原

本機封存檔 `AnimationLab-交接-r3-impact.zip` 在建立本工作分支的 ChatGPT 工作區，未提交原畫副本。SHA-256 為 `8f288b9d2a06663dab935db1aa63b0dc87ecf48d2737d62077d729d3953d88b2`。解到空的 AnimationLab 目錄，勿覆蓋本倉庫。核對 ACTIVE、版本規格及 qa/verify.log。重建虛擬環境依 requirements.txt，候選命令見 ANIMATION_SPEC.md。沒有封存檔時仍可核對基準，若要繼續試作請先取得該檔。

舊版部署與原始 QA 命令見 HANDOFF_NEXT_CHAT.md。新對話先讀 AGENTS.md 及本頁，再依任務選用一個主要 Skill。

## 前階段 Skills 驗收快照

- 已驗證的 Skills 實作 commit 為 `3b2e3ff635218668d7db3dab23da9e312010dd9e`。其後的交接提交只補此快照。
- Codex CLI 0.178.0-alpha.5 原生 skills/list 先核對四項核心，再核對 12/12 啟用，無本專案技能解析錯誤。skill-creator quick_validate.py 12/12。尚未逐一實測自然語言的隱式選用。
- 角色來源 96/96、舊雙索引 94/94。r3 三隻各 17 段 48 格。越界、零時長與跨角所有權反例遭拒。里程碑缺件測試先失敗，文件補齊後可重跑。QA 預檢因 K1 正確返回 2。該階段未重跑正式 strict 與 10/10。
- 新對話可輸入「使用 $project-management，先讀 HANDOFF.md，報告分支、B1 阻礙及下一個可驗證步驟，不要部署」。若切回 main 尚未合併此分支，技能不在該 checkout。
