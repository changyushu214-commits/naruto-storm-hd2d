---
name: jutsu-vfx
description: 校正風暴忍術、奧義、覺醒的施術格號、飛行與命中特效時使用。
---

# 招式特效

從倉庫根目錄操作。輸入為形態 ID、按鍵槽、kind、原圖及觸發時點。

查 work/_v132_audit/all94.json、char_vfx_hd_map.json 及 work/team9_vfx/vfx_anim_v12.js。將施術、飛行、碰撞與消散分軌。禁止借角或用幾何塗鴉代替原畫。

按需查閱[專案細節](references/checks.md)。

- 驗收要求命中才爆開，落空、格擋、中斷及左右朝向逐一核對。
- 失敗時保留不符的槽位及格號，退回同角效果。
- 請作者確認特效造型、強度與新映射。
