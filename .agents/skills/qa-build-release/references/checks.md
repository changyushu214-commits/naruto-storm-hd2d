# 測試與發布核對要點

依 HANDOFF.md 的 B1 步驟準備 Python、Node 與 Playwright。兩個原檔放入 upload/ 或指定 STORM_UPLOAD_DIR。先執行預檢。缺件時可獨立跑 python3 scripts/test_b1.py 和 python3 work/team8_anim/test_anim_perf.py，僅計入 CI。

來源齊備後執行 python3 scripts/qa.py。它在 .qa-runs/ 新目錄內執行 python3 work/team4_integration/build_v12.py --strict --mode both，確認兩份輸出為本輪新產物後依序執行十組。保留 qa.json 和失敗步驟日誌。不要在原目錄直接重建，音訊工具會重寫已追蹤的 JS。

十組依序為全角稽核、招式、戰鬥、音訊、場地、動畫、雙頁連線、單檔效能、Pages 效能、團藏與援護。原始命令見 HANDOFF_NEXT_CHAT.md。截取選單、移動、連段、變身、施術、命中與落空，記 console 與載入失敗。

發布另需記錄上個 main、gh-pages 與 Drive 版本、核對目標和權限。若某端失敗，停止並先核對遠端狀態，不盲重試。
