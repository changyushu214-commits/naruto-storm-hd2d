---
name: game-audio
description: 處理風暴 BGM、音效、日語語音與招式音訊事件或注入時使用。
---

# 音訊管理

從倉庫根目錄操作。輸入為事件、形態、招式、音軌及音量開關。

追查 work/team11_audio/engine_v12_part.js、jp_moves.js 與 inject.py。對應施術和命中事件，避免每次重繪重播。維持預設開關。

按需查閱[專案細節](references/checks.md)。

- 驗收要求靜音、重開、暫停與連段測試無重播或殘音。
- 失敗時隔離錯誤映射，缺音時保留遊戲可用。
- 請作者確認素材來源、語音、音量及預設變更。
