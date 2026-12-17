# 接手入口

遊戲基準 commit `f4ced4d`。本階段為 `codex/project-skills`，目前 checkout 的完整 commit 用 `git rev-parse HEAD` 讀取，文件版本用 `git log -1 --format=%H -- HANDOFF.md`。每次交接附上這兩個結果，避免讓文件引用自身尚未產生的雜湊。

- 已完成　96 組來源核對、三隻 r3 試作、兩組命中爆炸離線預覽與 Skills 建置。原遊戲未合併這些實驗。
- 待作者確認　A1 美術與規格驗收。腳步揚塵及斑火遁保留，分拍風刃、命中爆炸待看。尚未授權全量擴充。
- B1 本機驗收與遠端 CI 已通過。主目錄為 ~/Documents/GitHub/naruto-storm-hd2d。後續從此處的 codex/project-skills 開發，另一份保留為歷史副本。
- 限制　見 KNOWN_ISSUES.md。B1 與實驗室 r3 的測試紀錄分開。A1 後續仍依「原畫招式對照-命中爆炸.html」核對命中與落空。
- 待作者確認　兩組爆炸與旋轉偏好、三隻整體、長期規格、擴批及任何正式發布。

## B1 交接 · 2026-12-17

### 整合基準

兩份倉庫以 `70cbdf2` 為共同基準。整合前已在主倉庫外保存兩份完整副本，含 .git、未提交檔、忽略檔及逐檔雜湊清單。原 ChatGPT 副本保留在 `12429f5`，避免兩邊同時編輯。主目錄 27 項變更，另一份 21 項，共 9 個路徑重疊，整合後相對基準共 37 個檔案。

|路徑或群組|整合方式|
|---|---|
|主目錄 `7f39510`|保留額外 15 個工具的相對路徑、.gitattributes 及唯讀輸入驗證。兩份來源保存在本機|
|副本 `ed2d385`、`12429f5`|保留隔離驗收、預覽、套件版本、CI、Skill 預檢與交接記錄|
|test_v12_combat.py、check_moves_v12.py|兩份修改相同|
|.gitignore|保護 upload、虛擬環境、QA 結果及測試截圖，不推送到公開倉庫|
|build_inputs.py、build_game.py|合併固定 SHA-256、結構、V10 標記與 STORM_UPLOAD_DIR。拒絕非一般檔與錯誤雜湊|
|build_v12.py、package_v12.py|保留 strict 禁用部分模組或舊核心、缺少注入器中止、雙模式限制、返回碼及相對路徑|
|test_online_2tab.py、audit_all_characters.py|共用工作目錄與可設定來源路徑，修正讀檔運算順序，Node 路徑用參數傳送|

本機驗收提交 `ad9bcbec562cc34cd838206a94166fedeb3f23e8`，兩個父提交為 `7f39510` 和 `12429f5`。工作樹乾淨時執行。後續文件提交的 SHA 用本頁頂端指令取得。只同步開發分支，保留 main `f4ced4d` 及 gh-pages `04ecdc5`，不得據此發布。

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

- 本機七項檢查 7/7，返回 0。檢查 96 組原圖與錨點、兩份各 94 項的舊索引、JS 語法、命令、錯誤雜湊與 strict 失敗條件。封裝測試使用無遊戲核心的片段，在暫存副本跑五個模組，Pages 和單檔各 777 資產、8 段腳本。只驗證封裝介面。
- 獨立預覽返回 0，96 形態、114 姿勢、36 動作、120 筆取樣、主控台與頁面錯誤 0。初次 Chrome 因 /favicon.ico 404 返回 1。測試伺服器對此路徑回覆 204 後，Chrome 與專案 Chromium 均通過。比對圖在 work/team8_anim/shots/，不列入正式連拍驗收。
- CI 設定為推送 main 或 `codex/**`、向 main 提 PR 及手動觸發。權限僅 `contents: read`，停用 checkout 憑證保存，只留執行日誌。已從遠端讀回 `9516d06`。[Actions #1](https://github.com/changyushu214-commits/naruto-storm-hd2d/actions/runs/50079652415) 通過 9/9、獨立預覽及追蹤檔案不變檢查。雙模式完整建置和十組 QA 使用本機輸入，另見下節。若工作流程有問題，在開發分支撤回工作流程檔案的變更，無須回退線上遊戲。

### 已核實的輸入與完整驗收

主目錄的 `upload/` 已有兩個輸入，未納入 Git。新環境須取用備份的兩個檔案，或設定 `STORM_UPLOAD_DIR` 指向同一來源目錄。核對紀錄如下。

- `naruto_storm_30_hd2d.html` 對應 AGENTS.md 指定的 Drive 單檔 2026-12-16 14:43:36 UTC 歷史版本，1,248,278 bytes，全文核對一致。
- `assets_85_v10_hd2d.json` 是同版 HTML 第 593 行 const ASSETS 的 936,134 bytes 原樣快照，已比對位元組，沒有找到獨立上傳的原 JSON。不可將舊成品冒充來源。
- 兩份 SHA-256 見 work/team4_integration/build_inputs.py。使用上面的環境，缺件或雜湊不符會返回 2。

```bash
python3 .agents/skills/qa-build-release/scripts/preflight.py
python3 scripts/qa.py
```

本輪預檢、雙模式 strict、十組回歸全部返回 0。證據在主目錄 `.qa-runs/tmpysm52h7f/`，含 qa.json、00–10 日誌與 visual-gh_7ilqg/ 連拍。不可把本機測試結果當成新提交的線上 CI 紀錄。

- Pages 781/781 檔案的路徑與 Git blob 完全符合 `gh-pages@04ecdc5`，其中 777 個封裝資產。index.html SHA-256 為 `fc105b42fc7c19986958b52e9ddd66637a052a9cf421ce1f89b0e3a2d9c17da3`。
- 單檔 32,016,815 bytes，SHA-256 為 `fa334c41b827940ba63d3c4955e63d48d9c1cfaeeeb644c08132799f08f153b8`，與既有本機 pretest.html 備份一致。未寫入 Drive。
- 全角稽核、招式、戰鬥、音訊、場地、動畫、雙頁連線、單檔及 Pages 效能、團藏與援護 10/10。81 位可選角、22 位援護、18 場地。本機 MQTT 24/24，外網與效能限制見 K4、K6。
- Playwright 選單與五組各八張連拍已檢視。移動、連段命中、落空、施術及覺醒均有畫面。連段後對手 HP 為 822，落空仍為 1000，施術後為 940，覺醒切換為 guy_gate8。無主控台、頁面或載入錯誤。作者仍須另行確認美術與正式發布。

預檢通過後，qa.py 複製 Git 追蹤的 work 檔案目前內容至全新 .qa-runs/ 子目錄。請先確認 git status，未追蹤檔案不會複製。重建音訊、寫入稽核報告和清理 Pages 都只在副本發生。腳本執行雙模式 strict，核對輸出與單檔一致性，依 HANDOFF_NEXT_CHAT.md 第 3 節順序跑十組，首個錯誤即停。查看該目錄的 qa.json、編號日誌、work/team4_integration/_build/v12_single.html 和 dist/pages/。保留命令、返回碼、HEAD 與輸入輸出 SHA-256。修復後重新執行。未來 R1 須針對當時候選版本重跑全部驗收，再取得作者發布授權。

## 試作復原

本機封存檔 `AnimationLab-交接-r3-impact.zip` 在建立本工作分支的 ChatGPT 工作區，未提交原畫副本。SHA-256 為 `8f288b9d2a06663dab935db1aa63b0dc87ecf48d2737d62077d729d3953d88b2`。解到空的 AnimationLab 目錄，勿覆蓋本倉庫。核對 ACTIVE、版本規格及 qa/verify.log。重建虛擬環境依 requirements.txt，候選命令見 ANIMATION_SPEC.md。沒有封存檔時仍可核對基準，若要繼續試作請先取得該檔。

舊版部署與原始 QA 命令見 HANDOFF_NEXT_CHAT.md。新對話先讀 AGENTS.md 及本頁，再依任務選用一個主要 Skill。

## 前階段 Skills 驗收快照

- 已驗證的 Skills 實作 commit 為 `3b2e3ff635218668d7db3dab23da9e312010dd9e`。其後的交接提交只補此快照。
- Codex CLI 0.178.0-alpha.5 原生 skills/list 先核對四項核心，再核對 12/12 啟用，無本專案技能解析錯誤。skill-creator quick_validate.py 12/12。尚未逐一實測自然語言的隱式選用。
- 角色來源 96/96、舊雙索引 94/94。r3 三隻各 17 段 48 格。越界、零時長與跨角所有權反例遭拒。里程碑缺件測試先失敗，文件補齊後可重跑。QA 預檢因 K1 正確返回 2。該階段未重跑正式 strict 與 10/10。
- 下一階段先由作者核對 A1 三隻試作、命中與落空，未授權擴批前不接入正式遊戲。若切回 main 尚未合併此分支，技能不在該 checkout。
