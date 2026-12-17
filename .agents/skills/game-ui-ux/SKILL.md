---
name: game-ui-ux
description: 設計風暴選角、援護、規則頁、場地選擇、HUD 與鍵盤導航時使用。
---

# 介面與操作

從倉庫根目錄操作。輸入為模式、玩家數、輸入裝置、預期畫面序列。

按 GAME_DESIGN_DOCUMENT.md 畫出正向與 K 返回狀態。核對 work/team4_integration/build_game.py 和 work/team13_v124_roster/inject.py 的實際注入層，不直接改發布 HTML。

按需查閱[專案細節](references/checks.md)。

- 驗收要求兩種玩家數逐步返回，無重影游標或非法形態。
- 失敗時附首個錯誤畫面及按鍵重播。
- 請作者確認新畫面流程、同角辨識與視覺變更。
