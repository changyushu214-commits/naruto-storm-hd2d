# 火影終極風暴 HD-2D 全時代進化版（覺醒換圖＋80人獨立造型＋18場地＋雙人連線）— 核心整合規格檢核表 (`integration_plan.md`)

> **已同步最新指令 #6！**
> 基底檔案：
> - `/home/antigravity/upload/naruto_storm_30_hd2d.html`（3,524 行，1.25 MB，嚴禁直接修改）
> - `/home/antigravity/upload/assets_85_v10_hd2d.json`（936 KB，嚴禁直接修改）
>
> 最終交付目標：
> - `/home/antigravity/work/assets_95_v11_hd2d.json`（含全 80 位可選角色＋所有覺醒換圖精靈表＋18 場地＋10 VFX 表）
> - `/home/antigravity/work/NARUTO_STORM_HD2D_85人連線版.html`（單檔目標 ~1.6–2.2 MB，60fps 流暢）
> - Google Drive 原檔覆寫更新：ID `1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh`（保留原檔名、連結與權限）

---

## 一、原檔關鍵區塊行號映射表與 #6 升級要點

| 區塊 | 原檔行號 | 現況摘要 | 整合注入動作（含 #6 升級） |
|---|---|---|---|
| HTML `<title>` & Topbar & Title Screen | L1–L390 | 標示 85 人、12 場地、5 段動畫真奧義 | 更新為實際獨立角色數（~80 人・100% 獨立造型含覺醒變身換圖）、18 座立體機關場地、同視窗 HD-2D 真奧義＆終結奧義 |
| Select Screen HTML & CSS | L123–L283, L392–L453 | 5 頁分頁（`pgTab0`..`pgTab4`）、6x3 Grid（17 角色+1 隨機）、無時代徽章 | 動態分頁對齊精簡後 ~80 人（5 頁、每頁最多 17 人+1 隨機）、新增 `.era-badge` 時代徽章與覺醒換圖標示、保留 `.stage-strip` 支援 18+1 場地 |
| Online Multiplayer Modal | L469–L533 | 5 碼房號雲端中繼 + P2P + 手動邀請碼 + 下載 HTML | **嚴格保留所有元素 ID 與連線邏輯**，實測雙分頁 Host 開房 → Guest 入房 → 選角同步 → 實戰同步 |
| Controls Modal & Bottom Dock | L534–L589 | 鍵盤/搖桿說明、練習模式假人列與教學 | 更新 S+I 說明為「同視窗 HD-2D 真奧義（擊殺觸發終結奧義）」；**嚴格保留**所有 `dockTrainBar` 按鈕 ID |
| `ASSETS` 嵌入點 | L593 | 單行內嵌 JSON（86 sprites, 12 stages, 6 vfx） | 合併 team1 **13 張新/重繪精靈圖**（10 少年＋`kakashi_kid`＋`obito_kid`＋重繪獨立 `adult_sasuke`，同時保留所有 `awakenSpriteId` 對應精靈表）＋ team2 6 張新場地 ＋ team3 4 張新 VFX 表 |
| 圖片載入與 `drawVFXCell` | L594–L674 | 載入 `IMG_SPRITES` / `IMG_PORTRAITS` / `IMG_STAGES` / `IMG_VFX` | 確保所有 `ASSETS.sprites`（含所有 `awakenSpriteId` 變身精靈表）均載入 `IMG_SPRITES` 與 `IMG_PORTRAITS`；確認 `drawVFXCell` 正確支援 4 張新 VFX 表 |
| `class SoundEngine` | L675–L827 | 基礎 WebAudio 音效與 BGM | 完整替換為 team3 `sound_engine_v2.js`（向後相容既有 key ＋ 新增火影原味音效與和風搖滾 BGM） |
| `CHARACTERS` 陣列 | L834–L920 | 85 位（含多個純變身重複佔格與雜湊重複圖） | 整合 team1 精簡後 ~80 位獨立角色清單：支援 `awakenSpriteId` 覺醒換圖變身（`guy→guy_gate8`, `rocklee→gate6_lee`, `naruto_kid→kurama_naruto`, `naruto→sage_naruto`, `sixpaths_naruto→kcm_naruto`, `hokage_naruto→baryon`, `sasuke_kid→cm2_sasuke`, `sasuke→taka_sasuke`, `kakashi→dms_kakashi`, `obito→war_obito`, `hashirama→sage_hashirama`, `madara→valley_madara`, `itachi→edo_itachi`, `minato→edo_minato`, `pain→edo_nagato`, `boruto→karma_boruto`）、全角色 `ERA_MAP` 與獨立 `rangeProfile` |
| `STAGES` 陣列 | L926–L951 | 12 張場地 | 合併 team2 `NEW_STAGES`（6 張新場地）至 18 張 |
| 初始選角與教學清單 | L955–L985 | 陣列索引預設隊伍 | 改用 `findCharIdx(id)` 解析所有預設隊伍與快捷按鈕，防止重排/精簡後索引錯位 |
| 舊遺留獨立視窗大招系統 | L1123–L1182, L2045, L2084–L2307, L2754–L2768 | `startAnimeCinematic` / `updateCinematic` / `renderAnimeCinematic` / `battle.cutIn` | **徹底清除**所有獨立動畫視窗與中文招式字遺留程式碼；`triggerCutIn` 僅保留同視窗閃光＋日漫擬聲詞 |
| `triggerUltimateFinish` & `applyHit` | L1270–L1353, L2047, L2064 | **既有 Bug：L2047 與 L2064 呼叫 `applyHit` 漏傳 `isUlt: !!p.isUlt`** | 修復 L2047 與 L2064 補傳 `isUlt: !!p.isUlt`；同視窗大招僅在擊殺（HP 降為 0）時觸發終結奧義 |
| `fireSpecial` & `fireSuper` | L1428–L1637 | 既有人物忍術與奧義 | 整合 team3 全角色專屬招式、範圍差異化、超大範圍招式短暫預警光圈/前搖與專屬音效（杜絕非鳴人角色通用 fallback 丟螺旋手裏劍）；所有奧義投射物均帶 `isUlt: true` |
| `updateStageGimmicks` | L1638–L1729 | 既有 12 場地機關 | 整合 team2 `updateNewStageGimmicks`（6 新場地機關、移動平台位置更新、可破壞平台重生計時） |
| `updateFighter` 連段狀態機 | L1760–L1989 | 統一幀數與 `getCharStyle` | 整合 team1 `combo_profiles.js`（各角色 `rangeProfile`、`meleeReach`/`meleeH` 與特效尺寸精準一致、8f 輸入緩衝、命中取消、瞬身取消、柔和擠壓拉伸與方向性揮斬殘影） |
| `applyPhysicsAndPlatforms` | L1990–L2014 | 靜態單向平台 | 支援 `pl.moving`（帶動站立角色位移）、`pl.bouncy`（妙木山荷葉彈跳）、`pl.breakable`（宇智波神殿石柱承重/重擊碎裂與 5 秒重生） |
| `drawRealSprite` & `drawHUDPortrait` | L2344–L2460, L2694–L2704 | 僅繪製 `f.def.id` 精靈圖與頭像 | **覺醒換圖核心**：當 `f.awakened && f.def.awakenSpriteId && IMG_SPRITES[f.def.awakenSpriteId]` 時，精靈圖與 HUD 頭像即時無縫切換為 `awakenSpriteId`，並避免重複疊加破壞原色的濾鏡！ |
| `drawHD2DStage` & `drawStagePlatformsAndGimmicks` | L2461–L2536 | 基礎平台與天氣 | 整合 team2 `drawNewStagePlatforms` 與 `drawHD2DStageAtmosphere`（18 場地 HD-2D 光影視差、微粒、霧氣），嚴守戰鬥畫面零中文 |
| `drawProjectiles` | L2549–L2683 | 既有投射物繪製 | 優先呼叫 team3 `drawCustomProjectiles`，支援全角色專屬投射物與超大招預警圈繪製 |
| `renderSelectUI` & 快捷按鈕 | L2887–L3035 | 硬編碼 5 頁分頁與索引快捷隊伍 | 動態分頁、渲染 `.era-badge`、ID 解析快捷按鈕（含少年篇/曉組織/三忍/博人傳等） |
| 雙通道連線＋下載 HTML＋主迴圈 | L3050–L3525 | 5 碼房號 MQTT + P2P + `makeNetSnapshot`/`applyNetSnapshot` | **完整保留！** 擴充 `makeNetSnapshot`/`applyNetSnapshot` 同步移動/可破壞平台狀態（`pl`）與覺醒換圖、新投射物；補掛唯讀除錯與測試介面 `window.__STORM_INSPECT__` / `window.__STORM_TEST_API__` |

---

## 二、鐵律與品質紅線檢核清單

- [ ] **檔案保護**：絕不修改 `/home/antigravity/upload/` 任何原檔。
- [ ] **檔案體積控管**：最終單檔 HTML 控制在 **~1.6 MB – 2.2 MB**。
- [ ] **零重複精靈圖＋覺醒換圖**：
  - 所有選角角色（~80 位）對應的精靈圖 Data URI SHA-256 **100% 唯一無重複**。
  - 新增/重繪 13 張精靈圖（10 少年＋`kakashi_kid`＋`obito_kid`＋重繪 `adult_sasuke`）均為 `400x44` WebP 且載入無損。
  - 所有 `awakenSpriteId` 精靈表均存在於 `ASSETS.sprites` 且覺醒時精靈圖與 HUD 頭像同步切換！
- [ ] **範圍差異化＋零通用 Fallback**：
  - 每位角色皆具備專屬 `rangeProfile`（短距體術 vs 中距劍士 vs 長距傀儡/砂/忍具/影子/倍化），特效尺寸與判定盒一致。
  - 全角色連段、小招、必殺技與音效皆有精準對應。
- [ ] **18 場地與機關**：6 張新場地（`352x198` WebP）載入無損；移動/彈跳/可破壞平台與 6 種機關運作正常。
- [ ] **10 VFX 表與音效**：4 張新 VFX 表（`352x176` WebP）載入無損；`SoundEngine` 舊新音效零錯誤。
- [ ] **零中文戰鬥畫面鐵律**：徹底刪除 `startAnimeCinematic`/`updateCinematic`/`renderAnimeCinematic`/`battle.cutIn`；戰鬥飄字 100% 僅使用日漫擬聲詞，零漢字。
- [ ] **同視窗大招＋僅擊殺觸發終結奧義**：非擊殺不彈獨立窗、不觸發終結奧義；擊殺觸發同視窗慢動作＋星芒＋「終結奧義 / ULTIMATE FINISH」。
- [ ] **雙分頁線上連線實測**：Playwright 啟動 Host + Guest 雙分頁，透過實際 MQTT 3.1.1 二進位協議＋WebRTC P2P 驗證：5 碼房號開房 → 入房 → 選角同步 → 實戰互打（含覺醒換圖、移動/可破平台、新招式同步）零錯誤！
- [ ] **Google Drive 原檔覆寫**：以 `gdrive mutate update 1dFGlskTHMBd59MOwVzuHuVBWVNW51lOh <file> --mime-type text/html` 覆寫並驗證。
