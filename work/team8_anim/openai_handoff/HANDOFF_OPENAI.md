# Naruto Storm HD-2D — OpenAI Cross-Model Sprite Sheet Expansion Handoff

## 1. Goal
Expand the existing **96 / 96 completed HD 48-frame base sprite sheets** (`Sheet A`: `work/team8_anim/hd_sheets/<id>.jpg`) into deeper, smoother fighting-game animation sheets (**`Sheet B`** & **`Sheet C`**) using OpenAI's image generation model **without drifting character identity, pixel-art outline thickness, proportions, or color palette**.

---

## 2. Included Files in This Handoff Package
| Path | Description |
| :--- | :--- |
| `work/team8_anim/hd_sheets/<id>.jpg` | All **96** completed 1344×756 (6×8 = 48 frames) base HD sprite sheets (`Sheet A`) |
| `work/team8_anim/openai_handoff/anchors/<id>_anchor.png` | All **96** crisp 2× nearest-neighbor 3-panel **Character Anchor Cards** (Idle + Run + Attack) extracted directly from `Sheet A` |
| `work/team8_anim/openai_handoff/manifest_96.json` | Complete JSON manifest for all 96 characters: locked Hex palette (`palette_hex`), canonical 6 game moves (`U`/`WU`/`SU`/`I`/`WI`/`SI`), and locked `sheet_b_prompt` + `sheet_c_prompt` |
| `work/team8_anim/openai_handoff/generate_expansion.py` | Ready-to-run OpenAI Images Edit API batch generator (dual-image reference, `input_fidelity="high"`, canary mode, auto-resume) |
| `work/team8_anim/openai_handoff/unify_style.py` | Cross-model post-processing unifier that aligns OpenAI output colors, `#FFFFFF` background, and 1344×756 dimensions to match `Sheet A` |

---

## 3. Strict Anti-Drift Rules (MUST FOLLOW)
1. **ALWAYS pass BOTH reference images** when generating any character's `Sheet B` or `Sheet C`:
   - Image 1: `work/team8_anim/openai_handoff/anchors/<id>_anchor.png` (locks face, hair, outfit, dark outline `#181620`)
   - Image 2: `work/team8_anim/hd_sheets/<id>.jpg` (locks 6×8 grid spacing, chibi-action scale, pixel density)
2. **Grid Specification (identical to `Sheet A` for `import_hd48.py` slicing)**:
   - **6 rows × 8 columns = 48 frames**, all **right-facing**
   - **Pure flat solid `#FFFFFF` background**, **zero text**, **zero grid lines**, **zero borders**
   - Final unified resolution: **1344 × 756** (168 × 126 per cell)
3. **Sheet Breakdown**:
   - **`Sheet B` (Locomotion, Jump & Melee Fluency, 48 frames)**:
     - Row 1: 8-frame smooth ninja running cycle
     - Row 2: 4-frame idle breathing + 2-frame dash/brake + 2-frame turn-around
     - Row 3: 8-frame complete jump / double-jump / fast-fall / landing / tech-roll
     - Row 4: 4-frame Light Punch + 4-frame Heavy Cross/Weapon Strike (anticipation → smear → active → recovery)
     - Row 5: 4-frame Low Sweep Kick + 4-frame Spinning/Launcher Kick
     - Row 6: 3-frame Air Combo + 3-frame Air Dive Slam + 2-frame Dash Attack
   - **`Sheet C` (6 Canonical Moves × 8 Frames Each, 48 frames)**:
     - Row 1 = `U`, Row 2 = `W+U`, Row 3 = `S+U`, Row 4 = `I`, Row 5 = `W+I`, Row 6 = `S+I` (exact canonical move descriptions already embedded per character in `manifest_96.json`).

---

## 4. Recommended Execution Workflow
### Step 1 — Canary Test (3 Representative Characters FIRST)
Always verify style & character consistency on `naruto`, `valley_madara`, and `sixtails_naruto` before running all 96:
```bash
export OPENAI_API_KEY="your-key"
python3 work/team8_anim/openai_handoff/generate_expansion.py --canary --sheet b --quality high
python3 work/team8_anim/openai_handoff/unify_style.py \
  --src work/team8_anim/hd_sheets_b \
  --dst work/team8_anim/hd_sheets_b_unified
```
Visually compare `hd_sheets_b_unified/<id>.jpg` side-by-side with `hd_sheets/<id>.jpg`.

### Step 2 — Full 96-Character Batch (Auto-Resume)
```bash
python3 work/team8_anim/openai_handoff/generate_expansion.py --sheet both --quality high --workers 3
python3 work/team8_anim/openai_handoff/unify_style.py --src work/team8_anim/hd_sheets_b --dst work/team8_anim/hd_sheets_b_unified
python3 work/team8_anim/openai_handoff/unify_style.py --src work/team8_anim/hd_sheets_c --dst work/team8_anim/hd_sheets_c_unified
```
If using a newer OpenAI image model ID, simply pass `--model <model_id>`.
