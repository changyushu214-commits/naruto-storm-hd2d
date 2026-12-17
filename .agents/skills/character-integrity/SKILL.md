---
name: character-integrity
description: 核對風暴 96 個素材 ID、原畫錨點、雙版索引及戰中變身對應時使用。
---

# 角色完整性

從倉庫根目錄操作。輸入為基準 commit、來源清單和目標 manifest。

執行 python3 .agents/skills/character-integrity/scripts/check.py。比對 ID 集合、檔案內容及覺醒來源。沿用 ART_BIBLE.md。不可改寫 A、把形態列進選單或跨角借圖。

按需查閱[專案細節](references/checks.md)。

- 驗收要求辨別 94 組歷史基準與 96 組候選，逐一記錄缺件。
- 失敗時隔離差異，先按 ID 查原圖及雜湊，禁止用同名近似圖填缺。
- 請作者確認來源衝突、映射修正及名單異動。
