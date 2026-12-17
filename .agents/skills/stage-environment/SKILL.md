---
name: stage-environment
description: 處理風暴場景分層、前景遮擋、地面、道具掉落和陷阱時使用。
---

# 場地與道具

從倉庫根目錄操作。輸入為場地 ID、規則開關、觸發條件與圖層。

比對 work/team10_stages/stages_v12.js、assets/hd 與 assets/lite。分離視覺層和判定。道具以同步邏輯步計算，禁止渲染觸發掉落。

按需查閱[專案細節](references/checks.md)。

- 驗收要求18 場地、前後景、地面、開關及失敗回退正常。
- 失敗時隔離缺圖或重現掉落步，不更動其他場地座標。
- 請作者確認掉落頻率、上限、陷阱與美術修改。
