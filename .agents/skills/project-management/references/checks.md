# 專案交接核對要點

每個階段更新 MASTER_TASK_LIST.md、DECISION_LOG.md、KNOWN_ISSUES.md、HANDOFF.md 與 CHANGELOG.md。保留 HANDOFF_NEXT_CHAT.md 作 v13.2 原始依據。

GitHub 工作流先查 .github/workflows 是否存在，再確認觸發分支、權限、產物、回退。CI 與部署分開。只讀盤點可執行 python3 .agents/skills/project-management/scripts/status.py。

驗證本倉庫技能時執行 python3 .agents/skills/project-management/scripts/discovery.py，透過 Codex CLI app-server 的 skills/list 比對已啟用清單。
