# Lab animations in the prototype: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The prototype offers the five kept loop-lab animations. Each video can show the logo alone or end on "× tldraw", and can have an optional line of text that fades in. The lab stays as a side-by-side view that can show any video.

**Architecture:**
- The lab's animation code moves to `src/lib/animations/` and becomes the only animation code.
- The prototype's `renderFrame` builds the same environment (`Env`) the lab uses, from a video's settings. With "× tldraw", it hands the animation one composite image of logo, × and tldraw logo instead of the logo.
- Text is drawn by the renderer after the animation, faded by each animation's `settle` time.

**Tech stack:** Vite 8, React 19, TypeScript 7, Canvas 2D, IndexedDB (`idb`), WebCodecs + `mp4-muxer`, `perfect-freehand`. New dev dependency: `vitest`, for pure-logic tests.

**Spec:** `docs/superpowers/specs/2026-12-01-lab-animations-in-prototype-design.md`

## Global constraints

**Loop and timing**
- Loop: 8 s, 30 fps, 240 frames. Frame 0 must equal the frame after the last.
- Every animation starts leaving at 1 s and has finished arriving by 7.2 s.

**Formats**
- 16:9 1920×1080, 1:1 1080×1080, 4:3 1440×1080, 4:5 1080×1350, 9:16 1080×1920.

**Text**
- Sizes are 0.034 / 0.046 / 0.06 of the short side (small / medium / large).
- It shrinks to fit 0.86 × W.
- The gap to the logo is max(1.2 × text size, 0.04 × S).
- The logo and text group fits within 0.8 × H.
- Font: `tl-sans`, weight 500, theme ink colour.
- Fade in over 0.5 s from `settle`; fade out over 0.3 s from 1 s.
- Up to 60 characters.

**Lockup**
- The customer's logo keeps its `placeLogo` size.
- tldraw logo height = clamp(0.85 × logo height, 0.04 S, 0.068 S).
- × size = 0.66 × tldraw logo height.
- Gap = 0.042 S; in a stack, the line gap is 0.8 × gap and the vertical gap is 1.1 × gap.
- Safe margin is 0.1 S on each side. Use a row if it fits, else a stack, and scale down only if the stack doesn't fit.

**Logo size**
- The slider runs 0.7 to 1.3 and is passed straight to `placeLogo` (base 0.36 of S).

**Animations and defaults**
- Animation ids: `dragged`, `highlighter`, `pixels`, `zoom`, `plotter`.
- New videos: `dragged`, End on `logo`, no text, text `medium` and `below`, logo size 1.

**Repo rules**
- British English in all UI copy.
- No em dashes in copy.
- **No commits.** The user commits only when they ask. Leave changes in the working tree.
- Clean up temporary files (`.playwright-mcp/`, scratch scripts) at the end of each task.

## Review focus

1. **A video saved by the current prototype** (`variant: 'notes'`, `noteText` set) should open as Dragged in with the lockup, with no errors. Pinned in Task 3.
2. **A video with no logo yet** should give the preview and thumbnail a plain canvas, not an exception. Pinned in Task 4.
3. **Text with non-Latin characters and emoji** (for example `百度 builds on tldraw 🎉`) should measure, shrink to fit and loop like any other text. Pinned in Task 4.
4. **130% logo + lockup + large text above, at 9:16 and 16:9,** should keep everything inside the frame with no overlaps. Pinned in Task 4.
5. **Dark canvas with the lockup:** the × uses the dark theme's ink and the tldraw logo uses its light version. Pinned in Task 2.

---

### Before Task 1: keep a copy of the current prototype code

- [ ] Copy these files to `research/prototype-before-lab-animations/`, keeping their paths:
  - `src/lib/variants/`
  - `src/lib/scene.ts`
  - `src/lib/render.ts`
  - `src/lib/types.ts`
  - `src/pages/Editor.tsx`
  - `src/pages/Dashboard.tsx`

  None of them has ever been committed. `research/` is untracked. Check the copy with `ls -R`.

### Task 1: Shared animation library, test runner and tuned defaults

**Files:**
- Move (`git mv` is not available for untracked files, so use `mv`) `src/lab/kit.ts`, `src/lab/caption.ts`, `src/lab/variants/{common,dragged,highlighter,pixels,zoom,plotter,shapes}.ts` → `src/lib/animations/`, with the same file names.
- Create: `src/lib/animations/index.ts`, replacing `src/lab/variants/index.ts`.
- Modify: `src/lab/Lab.tsx` (imports only), `package.json` (vitest, `"test": "vitest run"`).
- Test: `src/lib/animations/caption.test.ts`.

**Interfaces:**
- Produces:
  - `ANIMATIONS: LabVariant[]` in `[dragged, highlighter, pixels, zoom, plotter]` order.
  - `getAnimation(id: string): LabVariant`, which falls back to `dragged`.
  - `type AnimationId = 'dragged' | 'highlighter' | 'pixels' | 'zoom' | 'plotter'`.
  - `placeLogo(W, H, logo: { width: number; height: number }, size): Rect`: widen the parameter from `PreparedLogo`.
  - `captionAlpha(mode, t, settle)`.
  - `layoutWithCaption(W, H, art: Rect, text, size, position, measure: (text: string, fontSize: number) => number): { rect: Rect; caption: Caption | null }`. This changes the signature: it now takes the placed artwork rect and a width-measuring function, instead of the logo and an internal canvas. The lab passes a canvas-based `measure`.

- [ ] **Step 1: Read the tuned lab settings.**
  - In the shared browser, on `http://localhost:5175/lab.html`, read `JSON.parse(localStorage['loop-lab:v1']).params`.
  - Expected on 1 Dec: `pixels.inLength 2.3`, `pixels.pixel 16`, `zoom.depth 3`, `plotter.pen 0.2`; others at code defaults.
  - Record the exact values in the task report.
- [ ] **Step 2:** `npm install -D vitest`, add the script, and confirm `npx vitest run` starts (no tests found is fine).
- [ ] **Step 3: Write the failing tests** in `caption.test.ts`. Use a fake measure of `(t, f) => t.length * f * 0.5` and W=1920, H=1080, art `{x:623,y:428,w:673,h:224}`.
  - `captionAlpha('always', t, 4)` is 1 at t = 0, 2 and 7.9.
  - `captionAlpha('fade', 0, 4) === 1`.
  - `0 < captionAlpha('fade', 1.15, 4) < 1`.
  - `captionAlpha('fade', 2, 4) === 0`.
  - `0 < captionAlpha('fade', 4.25, 4) < 1`.
  - `captionAlpha('fade', 4.5, 4) === 1`.
  - `captionAlpha('fade', 7.7, 7.2) === 1`.
  - `layoutWithCaption` with text `'Replit builds on tldraw'`, `'medium'`, `'below'`: `caption.y >= rect.y + rect.h`. With `'above'`: `caption.y + caption.size <= rect.y`.
  - A 200-character line gives `measure(text, caption.size) <= 0.86 * 1920 + 0.5`.
  - The group height (rect.h + gap + size) is `<= 0.8 * 1080`.
  - Empty or whitespace text gives `caption === null` and an unchanged rect.
- [ ] **Step 4:** Run `npx vitest run`. Expected: FAIL, because the `layoutWithCaption` signature differs.
- [ ] **Step 5: Do the move.**
  1. Move the files and fix the relative imports (`../../lib/x` becomes `../x`, `../kit` becomes `./kit`).
  2. Change `layoutWithCaption` and `placeLogo` as in Interfaces.
  3. Create `index.ts`.
  4. Point `Lab.tsx` at `../lib/animations`.
  5. Set each animation's param `default` to the Step 1 values.
- [ ] **Step 6: Check.**
  - `npx vitest run`: PASS.
  - `npx tsc --noEmit -p .`: no errors.
  - In the browser, `/lab.html` shows the five cards and "Check loop" says "Loops cleanly" on each.
- [ ] **Step 7: No commit.** Delete the empty `src/lab/variants/` folder and `.playwright-mcp/`.

### Task 2: "× tldraw" lockup layout and image

**Files:**
- Create: `src/lib/animations/lockup.ts`.
- Test: `src/lib/animations/lockup.test.ts`.

**Interfaces:**
- Consumes: `placeLogo` (Task 1); `Assets` from `src/lib/assets.ts` (`tldrawLogoDark`, `tldrawLogoLight`, `tldrawLogoAspect`); `Theme`; `drawStroke`, `densify` from `src/lib/strokes.ts`.
- Produces:
  - `lockupLayout(W, H, logoAspect: number, logoSize: number, tldrawAspect: number): { bounds: Rect; logo: Rect; cross: Rect; tldraw: Rect; stacked: boolean }`. Pure, frame coordinates.
  - `buildLockupLogo(logo: PreparedLogo, layout, theme: Theme, assets: Assets, seed: number): PreparedLogo`. It returns a canvas sized to `layout.bounds` (×2 for sharpness), with:
    - the logo, × and tldraw logo drawn at their rects relative to `bounds`;
    - `width`/`height` equal to the canvas size;
    - `brandColors`, `averageColor`, `samples`, `isOpaque` and `isSvg` copied from the customer's logo.
  - The × is two `perfect-freehand` strokes in `theme.ink`. Reuse the stroke points from `crossStrokes` in `src/lib/variants/common.ts` before that file is removed in Task 4. The tldraw logo uses `tldrawLogoLight` when `theme.name === 'dark'`.

- [ ] **Step 1: Write the failing tests** (`tldrawAspect = 70/18`).
  - 3:1 logo at 1920×1080, size 1: `stacked === false`, `logo.w ≈ 673.4` (±0.5), and `bounds` lies inside `[0.1S, W−0.1S] × [0.1S, H−0.1S]`.
  - 3:1 at 1080×1080: `stacked === true`, `logo.w ≈ 673.4`.
  - 10:1 at 1080×1920, size 1.3: `bounds` lies inside the safe area. `tldraw.y >= logo.y + logo.h` when stacked.
  - Across aspects [1, 3, 6.7, 10] × the five formats × sizes [0.7, 1, 1.3]: `logo`, `cross` and `tldraw` don't overlap, and all lie inside `bounds`.
- [ ] **Step 2:** `npx vitest run src/lib/animations/lockup.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `lockupLayout` with the Global Constraints values, then `buildLockupLogo`.
- [ ] **Step 4:** Tests PASS and `tsc` is clean.
- [ ] **Step 5: Dark-canvas check (Review Focus 5).** In the browser, draw `buildLockupLogo` for Replit on the light and dark themes. Check:
  - the × pixels are `#1d1d1d` on light and `#f2f2f2` on dark;
  - the tldraw logo is the light version on dark.
- [ ] **Step 6: No commit.** Clean up.

### Task 3: Settings model and migration

**Files:**
- Modify: `src/lib/types.ts`, which replaces `Variant`, `VARIANTS`, `getVariant`, `noteText` and `NOTE_MAX_LENGTH`.
- Create: `src/lib/settings.ts`.
- Modify: `src/lib/db.ts` (`getProject`).
- Test: `src/lib/settings.test.ts`.

**Interfaces:**
- Produces, in `types.ts`:
  - `Settings { animation: AnimationId; animationParams: Partial<Record<AnimationId, Params>>; endOn: 'logo' | 'lockup'; logoSize: number; theme: CanvasTheme; customerName: string; captionText: string; captionSize: CaptionSize; captionPosition: CaptionPosition; formats: string[]; previewFormat: string }`.
  - `DEFAULT_SETTINGS`, as in Global Constraints. Keep the current `formats` default.
  - `CAPTION_MAX_LENGTH = 60`.
  - `animationLabel(id): string` (for the dashboard).
- Produces, in `settings.ts`:
  - `migrateSettings(raw: unknown): Settings`.
  - `paramsFor(settings: Settings, id: AnimationId): Params`: the animation's defaults overlaid with the stored changes. Ignore keys the animation doesn't define.
  - `setParam(settings, id, key, value): Settings`.
  - `resetParams(settings, id): Settings`: removes that animation's stored changes.

- [ ] **Step 1: Write the failing tests.**
  - `migrateSettings({ variant: 'notes', noteText: 'hi', logoSize: 1.1, theme: 'dark', customerName: 'Acme', formats: ['square'], previewFormat: 'square' })` gives:
    - `animation 'dragged'`, `endOn 'lockup'`, `logoSize 1.1`, `theme 'dark'`, `customerName 'Acme'`, `formats ['square']`;
    - `captionText ''`, `animationParams {}`;
    - and the result has no `noteText` or `variant` key.
  - The same holds for `drawn`, `cursors` and `shapes`.
  - `migrateSettings({ animation: 'zoom', endOn: 'logo' }).animation === 'zoom'`.
  - `migrateSettings({ animation: 'bogus' }).animation === 'dragged'`.
  - `migrateSettings({ logoSize: 5 }).logoSize === 1.3`.
  - `migrateSettings(undefined)` equals `DEFAULT_SETTINGS`.
  - Over-long `captionText` is cut to 60 characters.
  - `paramsFor({ ...DEFAULT_SETTINGS, animationParams: { pixels: { pixel: 24, bogus: 1 } } }, 'pixels')`: `.pixel === 24`, `.steps` equals the code default, and there is no `bogus` key.
  - Switching animation keeps each animation's own changes: after `setParam` on `pixels`, then `animation: 'zoom'`, then back to `pixels`, `paramsFor(...).pixel` is still 24.
  - `resetParams` removes the `pixels` entry.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3: Implement** `settings.ts` and the `types.ts` changes. `getProject` returns `{ ...p, settings: migrateSettings(p.settings) }`.
- [ ] **Step 4:** Tests PASS. `tsc` now reports errors only in files Task 4 and Task 5 rewrite (`render.ts`, `scene.ts`, `variants/*`, `Editor.tsx`, `Dashboard.tsx`). List them in the report.
- [ ] **Step 5: No commit.**

### Task 4: Renderer, removal of the old animations, browser checks

**Files:**
- Create: `src/lib/animations/env.ts`.
- Rewrite: `src/lib/render.ts`.
- Delete: `src/lib/variants/`, `src/lib/scene.ts`.
- Create: `check.html` and `src/check/main.ts`. These are dev-only and stay out of `vite.config.ts` build inputs.

**Interfaces:**
- Consumes: Tasks 1-3.
- Produces:
  - `buildEnv(W, H, settings: Settings, logo: PreparedLogo | null): Env | null`:
    - returns null when the assets aren't loaded or there is no logo;
    - caches on W, H, the logo object, logoSize, theme, endOn, the caption fields and customerName;
    - `env.name` comes from `settings.customerName`;
    - `env.seed` is the lab's hash of the logo's size and colours;
    - `env.caption` is set.
  - `renderFrame(ctx, W, H, phase, settings, logo)`. Same signature. It paints the background, then `getAnimation(settings.animation).draw(ctx, env, t, paramsFor(settings, id))`, then `drawCaption(..., captionAlpha('fade', t, settle))`. With no env it paints only the background.
  - `src/check/main.ts` exposes `window.__runChecks(): Promise<CheckReport>`, where `CheckReport` is `{ combos: number; seamFailures: string[]; layoutFailures: string[]; errors: string[]; slowestFrameMs: number }`.

- [ ] **Step 1:** Write `src/check/main.ts` and `check.html`. They run every combination of:
  - the five animations;
  - End on `logo` / `lockup`;
  - text: none, `'Replit builds on tldraw'` below, the same above, a 120-character line below, and `'百度 builds on tldraw 🎉'` above at large;
  - the five formats;
  - all `SAMPLE_LOGOS`;
  - plus `logoSize 1.3` + lockup + large text above at 16:9 and 9:16 for every logo;
  - plus `theme 'dark'` for every logo at 1:1.

  For each combination:
  - **Seam:** draw frames at t = 0 and t = 239/30 at 240 px wide. The mean RGB difference must be `0.00`.
  - **Layout:** the env rects (logo or lockup, and the text box measured with the real font) lie inside the frame and don't overlap.
  - **Errors:** record any thrown error.
  - **Timing:** record the slowest frame time at 960 px wide.

  Also call `renderFrame` with `logo = null` and expect no throw (Review Focus 2).
- [ ] **Step 2:** Open `http://localhost:5175/check.html` and run `__runChecks()`. Expected: FAIL (`buildEnv` missing).
- [ ] **Step 3:** Implement `env.ts`, rewrite `render.ts`, then delete `src/lib/variants/` and `src/lib/scene.ts`. Nothing else in `src/` may import them; check with grep.
- [ ] **Step 4:** Run `__runChecks()`. Expected:
  - `seamFailures`, `layoutFailures` and `errors` are all `[]`;
  - `slowestFrameMs < 10`;
  - and `combos` is reported.
- [ ] **Step 5: No commit.** Clean up.

### Task 5: Editor and dashboard

**Files:**
- Create: `src/components/ParamControl.tsx`. Move `ParamControl` out of `Lab.tsx`, styled with the editor's controls (`Field`, `Slider`, `Segmented` in `src/components/controls.tsx` where they fit).
- Create: `src/components/AnimationPanel.tsx`.
- Modify: `src/pages/Editor.tsx`, `src/pages/Dashboard.tsx`, `src/styles.css`.

**Interfaces:**
- Consumes: `ANIMATIONS`, `paramsFor`, `setParam`, `resetParams`, `CAPTION_MAX_LENGTH`, `animationLabel`.
- Produces:
  - `AnimationPanel({ settings, videoId, onChange })`, containing:
    - five animation cards (title + description);
    - a link, "Compare all five side by side", to `/lab.html?video=<videoId>` (new tab);
    - the main settings, then a "More settings" toggle (closed by default) showing the rest plus "Reset to defaults".
  - `MAIN_PARAMS: Record<AnimationId, string[]>` = `{ dragged: ['from'], highlighter: ['color'], pixels: ['pixel'], zoom: ['depth'], plotter: ['ink'] }`.
  - For `dragged`, also show the existing "Name on the customer's cursor" field.

- [ ] **Step 1: Editor sidebar order,** per spec section 5: Logo, Animation (`AnimationPanel`), End on, Text, Canvas, Export sizes.
  - **End on:** `Segmented` with "Logo alone" / "Logo × tldraw".
  - **Text:** an input (`maxLength={CAPTION_MAX_LENGTH}`, placeholder "Optional line of text"). When it isn't empty, show `Segmented` size (Small / Medium / Large) and position (Below / Above).
  - Remove the "Handwritten note" field.
- [ ] **Step 2: Dashboard:** show `animationLabel(project.settings.animation)`.
- [ ] **Step 3:** `tsc` is clean and `npm run build` passes.
- [ ] **Step 4: Browser checks** on `http://localhost:5175`:
  - Create a video and pick a sample logo.
  - Each of the five animations previews.
  - Pixel size changes the preview.
  - "More settings" opens and reset works.
  - Switching Pixel resolve → Zoom → Pixel resolve keeps the pixel size.
  - End on and Text change the preview.
  - Reloading keeps everything.
  - The dashboard thumbnail and label update.

  Then, with a record shaped like the old prototype's (`variant: 'notes'`, `noteText`) written into the `logo-loops` IndexedDB `projects` store, the editor opens it as Dragged in with the lockup (Review Focus 1).
- [ ] **Step 5: No commit.** Clean up, including the test project.

### Task 6: Lab additions

**Files:**
- Modify: `src/lab/Lab.tsx`, `src/lab/lab.css`.

**Interfaces:**
- Consumes:
  - `buildEnv` (Task 4). The lab builds every card's env with `buildEnv(W, H, settings, logo)`, where `settings` is `DEFAULT_SETTINGS` overlaid with the toolbar state. The lab and the export then share one code path.
  - The lab keeps its own per-card params and its "Fades in" / "Always on" text mode, applied when drawing.
  - `getProject`, `getLogo` (`src/lib/db.ts`), `paramsFor`, `ParamControl` (Task 5).

- [ ] **Step 1: Formats and End on.**
  - Add 4:5 (1080×1350) and 9:16 (1080×1920) to the lab's ratio buttons.
  - Add an End on choice ("Logo" / "× tldraw"). Saved in `loop-lab:v1` like the other toolbar values.
- [ ] **Step 2: Opened from a video.** When `?video=<id>` is present:
  1. Load that project and its logo.
  2. Set logo, size, canvas, text (text, size, position), End on, and every animation's params from `paramsFor(settings, id)`.
  3. Show a bar: "Showing ‘<video name>’ as it will export. Changes here are a preview and aren't saved." with a link "Back to the video" to `/p/<id>`.
  4. Don't write `loop-lab:v1` in this mode.
  5. If the id isn't found, show "That video wasn't found" and fall back to the normal lab.
- [ ] **Step 3: Check** with `tsc` and the build. Then, in the browser:
  - `/lab.html` still works and keeps its saved tuning;
  - `/lab.html?video=<id>` for a video with Pixel resolve at 24 px, lockup and text above shows exactly that;
  - after moving a slider there and reloading `/lab.html`, the tuning in `loop-lab:v1` is unchanged;
  - "Check loop" passes at 4:5 and 9:16.
- [ ] **Step 4: No commit.** Clean up.

### Task 7: README and final verification

**Files:**
- Modify: `README.md`, the "About the prototype" and "How the loops work" sections. Cover:
  - the five animations;
  - End on;
  - text;
  - the lab and the compare link;
  - where the animation code lives;
  - `npm test`.

- [ ] **Step 1:** Rewrite those sections in British English, plain and with no em dashes.
- [ ] **Step 2:** Run `npx vitest run`, `npx tsc --noEmit -p .` and `npm run build`. All must pass.
- [ ] **Step 3:** Run `__runChecks()` on `check.html`. Expected: zero failures, `slowestFrameMs < 10`.
- [ ] **Step 4: Export check.**
  1. From the editor, export one video per format with Replit, Pixel resolve, lockup and text below.
  2. Save the files to the scratchpad.
  3. `ffprobe -v error -count_frames -show_entries stream=nb_read_frames,r_frame_rate,width,height -of csv=p=0 <file>` must give 240 frames at 30/1 with the format's size.
  4. Delete the files afterwards.
- [ ] **Step 5: Report** what was checked and the results. No commit.
