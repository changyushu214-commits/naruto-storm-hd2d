# 接手入口

遊戲基準 commit `f4ced4d`。本階段為 `codex/project-skills`，目前 checkout 的完整 commit 用 `git rev-parse HEAD` 讀取，文件版本用 `git log -1 --format=%H -- HANDOFF.md`。每次交接附上這兩個結果，避免讓文件引用自身尚未產生的雜湊。

- 已完成　96 組來源核對、三隻 r3 試作、兩組命中爆炸離線預覽與 Skills 建置。原遊戲未合併這些實驗。
- 進行中　A1 美術與規格驗收。腳步揚塵及斑火遁保留，分拍風刃、命中爆炸待看。尚未授權全量擴充。
- 下一步　先問清本輪工作項目。接動畫時開原畫招式對照-命中爆炸.html，核對命中與落空。接 GitHub 工作流時先盤點建置來源及權限，分離 CI 和部署。
- 阻礙　見 KNOWN_ISSUES.md 的 K1–K4。勿以歷史測試冒充本次正式建置。
- 待作者確認　兩組爆炸與旋轉偏好、三隻整體、長期規格、擴批及任何正式發布。

## 試作復原

本機封存檔 `AnimationLab-交接-r3-impact.zip` 在建立本工作分支的 ChatGPT 工作區，未提交原畫副本。SHA-256 為 `8f288b9d2a06663dab935db1aa63b0dc87ecf48d2737d62077d729d3953d88b2`。解到空的 AnimationLab 目錄，勿覆蓋本倉庫。核對 ACTIVE、版本規格及 qa/verify.log。重建虛擬環境依 requirements.txt，候選命令見 ANIMATION_SPEC.md。沒有封存檔時仍可核對基準，若要繼續試作請先取得該檔。

舊版部署與原始 QA 命令見 HANDOFF_NEXT_CHAT.md。新對話先讀 AGENTS.md 及本頁，再依任務選用一個主要 Skill。

## 本階段驗收快照

- 已驗證的 Skills 實作 commit 為 `3b2e3ff635218668d7db3dab23da9e312010dd9e`。其後的交接提交只補此快照。下個階段請用當時的 HEAD 更新快照。
- Codex CLI 0.178.0-alpha.5 原生 skills/list 先核對四項核心，再核對 12/12 啟用，無本專案技能解析錯誤。skill-creator quick_validate.py 12/12。尚未逐一實測自然語言的隱式選用。
- 角色來源 96/96、舊雙索引 94/94。r3 三隻各 17 段 48 格。越界、零時長與跨角所有權反例遭拒。里程碑缺件測試先失敗，文件補齊後可重跑。QA 預檢因 K1 正確返回 2。本次文件分支未重跑正式 strict 與 10/10。
- 新對話可輸入「使用 $project-management，先讀 HANDOFF.md，報告分支、B1 阻礙及下一個可驗證步驟，不要部署」。若切回 main 尚未合併此分支，技能不在該 checkout。
