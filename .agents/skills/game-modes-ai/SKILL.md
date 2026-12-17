---
name: game-modes-ai
description: 處理風暴 CPU 策略、訓練、雙人、隊伍切換與好友連線同步時使用。
---

# 模式與連線

從倉庫根目錄操作。輸入為模式、難度、隊伍、雙端輸入與起始狀態。

查 work/team4_integration/team_leader_switch.js、work/team5_netcode/netcode_v2.js 與原核心。CPU 走合法輸入，分開測試本地與線上模式。

按需查閱[專案細節](references/checks.md)。

- 驗收要求雙端位置、血量、資源及隊長一致，追蹤首個差異步。
- 失敗時保存去識別化重播，分辨 broker 與邏輯錯誤。
- 請作者確認難度、模式規則與網路協定改動。
