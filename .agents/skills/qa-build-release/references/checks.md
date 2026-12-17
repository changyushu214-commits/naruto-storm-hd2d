# 測試與發布核對要點

來源齊備後執行 python3 work/team4_integration/build_v12.py --strict --mode both。確認兩份輸出為本輪新產物。

十組依序為全角稽核、招式、戰鬥、音訊、場地、動畫、雙頁連線、單檔效能、Pages 效能、團藏與援護。原始命令見 HANDOFF_NEXT_CHAT.md。截取選單、移動、連段、變身、施術、命中與落空，記 console 與載入失敗。

發布另需記錄上個 main、gh-pages 與 Drive 版本、核對目標和權限。若某端失敗，停止並先核對遠端狀態，不盲重試。
