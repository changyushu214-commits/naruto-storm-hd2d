---
name: combat-system
description: 變更風暴判定、輸入緩衝、取消窗口、招式平衡與資源規則時使用。
---

# 戰鬥機制

從倉庫根目錄操作。輸入為角色、輸入序列、預期判定步與對照版本。

先看 work/team4_integration/combat_upgrades_core.js 與 work/team1_chars/combo_profiles.js。找實際注入點，按固定步重播。勿用動畫毫秒推導傷害。

按需查閱[專案細節](references/checks.md)。

- 驗收要求對照命中、揮空、格擋、取消及能量序列。
- 失敗時定位第一個分歧步並回退單一改動。
- 請作者確認平衡參數、規則變更與例外。
