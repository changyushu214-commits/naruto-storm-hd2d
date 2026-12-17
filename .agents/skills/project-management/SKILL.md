---
name: project-management
description: 整理風暴專案里程碑、工作分支、待辦、決策與跨對話交接時使用。
---

# 專案交接

從倉庫根目錄操作。輸入為本輪目標、分支及驗收證據。

先讀 HANDOFF.md，跑 git status -sb 和 git rev-parse HEAD。對照 MASTER_TASK_LIST.md 的任務編號及 AGENTS.md。區分已決、試作與待議，保留其他人的變更。每階段結束依參考表同步文件。

按需查閱[專案細節](references/checks.md)。

- 驗收要求下一個對話能定位版本、重現結果並知道下一步。
- 失敗時記錄阻礙與最後可用版本，勿把計畫勾成完成。
- 請作者確認衝突決策、範圍擴張與外部同步。
