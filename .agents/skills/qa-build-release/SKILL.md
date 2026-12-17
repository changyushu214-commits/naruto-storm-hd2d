---
name: qa-build-release
description: 驗證風暴建置來源、雙模式 strict、十組回歸及發布前證據時使用。
---

# 測試與發布

從倉庫根目錄操作。輸入為候選 SHA、建置來源、測試環境與發布目標。

先執行 python3 .agents/skills/qa-build-release/scripts/preflight.py。依 HANDOFF_NEXT_CHAT.md 第 3 節於獨立輸出區建置及測試。不可捏造缺失原檔或自行發布。

按需查閱[專案細節](references/checks.md)。

- 驗收要求同版本雙模式 strict、10/10、Playwright 動態連拍及人工驗收全部通過。
- 失敗時停在本機，留命令、返回碼、首個失敗與重現方式。修正後重跑。
- 請作者確認候選品質、分支、Drive 版本及正式發布。
