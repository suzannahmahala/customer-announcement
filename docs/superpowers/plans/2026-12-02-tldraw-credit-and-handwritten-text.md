# "× tldraw" and handwritten text - implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an optional "× tldraw" line under the logo and a handwritten text style (a tilted note with an arrow to the logo that writes itself on), in the lab.

**Architecture:** Three new settings in the shared `Settings` model, defaulting to today's behaviour. A new `layoutText` in `caption.ts` replaces `layoutWithCaption` and places the logo, the plain caption, the credit and the handwritten note together. A new `note.ts` holds the note's geometry, timing and drawing. `buildEnv` passes the result to every frame through `Env`, and `drawAnimationFrame` draws it. The lab gets the controls; the editor does not change.

**Tech stack:** TypeScript, React, Canvas 2D, Vitest, perfect-freehand (via `drawStroke`), Shantell Sans (`DRAW_FONT`, already bundled).

**Spec:** `docs/superpowers/specs/2026-12-02-tldraw-credit-and-handwritten-text-design.md`

## Global constraints

- Frame 0 must equal frame 240 for every combination; `/check.html` must report 0 seam, 0 layout and 0 errors.
- Nothing may leave the frame or overlap the toolbar strip (`reserve`) when the toolbar is on.
- Existing videos render exactly as before: defaults are `tldrawCredit: false`, `captionStyle: 'plain'`, `captionColor: 'blue'`.
- No changes to `src/pages/Editor.tsx` or `src/components/*` on this branch.
- British English in all copy and comments; no em dashes.

## Review focus

1. A 60-character handwritten line in 9:16 with the toolbar on: it must shrink to fit and stay inside the frame and clear of the toolbar.
2. Dark canvas: the note in blue, logo colour and ink must all stay readable.
3. Emoji and CJK in handwritten text (Shantell Sans has no CJK, so the browser falls back): measuring and the write-on reveal must still cover the whole line.
4. A lab `?video=` preview of a video saved before this change: it must open with the credit off and plain text.
5. Above and below, with and without the credit, on a very wide logo (4:1) and a tall one (1:2): the arrow must point at the logo and never cross the note or "× tldraw".

---

### Task 1: Settings

**Files:**
- Modify: `src/lib/animations/caption.ts` (add the two types), `src/lib/types.ts`, `src/lib/settings.ts`
- Test: `src/lib/settings.test.ts`

**Interfaces:**
- Produces: `type CaptionStyle = 'plain' | 'handwritten'` and `type NoteColor = 'blue' | 'logo' | 'ink'` (exported from `caption.ts`); `Settings.tldrawCredit: boolean`, `Settings.captionStyle: CaptionStyle`, `Settings.captionColor: NoteColor`.

- [ ] **Step 1: Write the failing tests** in `settings.test.ts`:
  - `it('leaves "× tldraw" off and the text plain for videos saved before these options')`: `migrateSettings({})` gives `tldrawCredit === false`, `captionStyle === 'plain'`, `captionColor === 'blue'`; `migrateSettings({ animation: 'zoom', endOn: 'lockup' }).tldrawCredit === false`.
  - `it('keeps "× tldraw", the text style and the colour')`: `migrateSettings({ tldrawCredit: true, captionStyle: 'handwritten', captionColor: 'logo' })` keeps all three.
  - `it('ignores values it does not recognise')`: `{ tldrawCredit: 'yes', captionStyle: 'cursive', captionColor: 'pink' }` gives the defaults.
- [ ] **Step 2:** `npx vitest run src/lib/settings.test.ts`. Expected: the three new tests fail.
- [ ] **Step 3:** Add the fields to `Settings` (with one-line doc comments) and `DEFAULT_SETTINGS`; read them in `migrateSettings` with `typeof === 'boolean'` and `pick`. Update `migrateSettings`' doc comment: the old end frame (`endOn`) is still dropped; "× tldraw" is now its own setting.
- [ ] **Step 4:** `npx vitest run` and `npx tsc --noEmit -p .`. Expected: all pass. (The editor builds `Settings` from `DEFAULT_SETTINGS`, so it type-checks unchanged.)
- [ ] **Step 5: Commit** "Add settings for "× tldraw" and handwritten text".

### Task 2: Layout of the logo, credit, caption and note

**Files:**
- Create: `src/lib/animations/note.ts`, `src/lib/animations/note.test.ts`
- Modify: `src/lib/animations/kit.ts` (types), `src/lib/animations/caption.ts`, `src/lib/animations/caption.test.ts`

**Interfaces:**
- Consumes: `CaptionStyle` from Task 1.
- Produces, in `kit.ts`:
  ```ts
  export interface Note {
    text: string
    size: number          // font size in frame pixels
    x: number; y: number  // centre of the text
    width: number         // text width at `size`
    angle: number         // radians
    color: string
    arrow: Vec[]          // the shaft, from the note to the logo
    heads: [Vec[], Vec[]] // the two strokes of the arrowhead, each from the tip outwards
  }
  ```
  and `Env.credit?: Caption | null`, `Env.note?: Note | null`.
- Produces, in `caption.ts`:
  ```ts
  export interface TextSpec { text: string; size: CaptionSize; position: CaptionPosition; style: CaptionStyle; color: string; credit: boolean }
  export interface Measures { plain: Measure; hand: Measure; credit: Measure }
  export function layoutText(W: number, H: number, art: Rect, spec: TextSpec, measures: Measures, reserve = 0): { rect: Rect; caption: Caption | null; credit: Caption | null; note: Note | null }
  export const CREDIT_TEXT = '× tldraw'
  export function creditFont(size: number): string   // `700 ${size}px ${DRAW_FONT}`
  ```
  `layoutWithCaption` is removed; `fitCaptionSize` and `captionTooSmall` stay as they are (the editor uses them).
- Produces, in `note.ts`: `noteFont(size: number): string` (`400 ${size}px ${DRAW_FONT}`), `NOTE_SIZES: Record<CaptionSize, number> = { small: 0.05, medium: 0.065, large: 0.08 }` (× S), `NOTE_ANGLE = -0.05`, `noteBounds(note: Note): Rect` (axis-aligned box round the tilted text), and `placeNote(...)`, the note and arrow geometry `layoutText` calls.

**Values the layout uses** (all × S, the frame's short side):
- Credit: font size 0.036, gap from the logo's bottom 0.03, centred on the logo.
- Plain caption: unchanged (gap `max(size × 1.2, 0.04 S)`), placed below the credit when both are below.
- Note: shrinks to fit 0.86 W like the caption; keeps 0.06 from the frame's sides; gap 0.13 between the note's box and the logo (or the credit, when below).
- Vertical fit: as now, the whole group (note box, logo, credit, caption and gaps) fits `min(0.8 H, H − 2 × reserve)`. Only the logo shrinks, and the group is centred vertically.
- Note across: left edge at the logo's centre + 0.06, moved left if it would pass `W − 0.06`, and never left of 0.06. Below, with the credit on, the left edge is at least `credit right + 0.16`.
- Arrow end: 0.025 off the logo's top edge (above) or bottom edge (below), with x clamped to `[lo, hi]`. Here `lo = logo.x + 0.15 w`, raised to `credit right + 0.04` when below with the credit, and `hi = max(lo, logo.x + 0.85 w)`.
- **Side arrow:** used when the note's left edge is at least 0.1 right of `lo`.
  - Start: 0.025 left of the note, at its vertical centre.
  - End: x = clamp(note left − 0.12).
  - Quadratic curve with its control point at (end.x, start.y): it leaves the note sideways and arrives at the logo vertically.
- **Otherwise:**
  - Start: 0.02 below the note (above) or above it (below), at x = max(note left + 0.25 × width, lo + 0.05).
  - End: x = clamp(start.x − 0.05).
  - Control point: the midpoint, moved 0.06 left.
- Shaft: 24 points along the curve. Heads: two strokes of length 0.035 from the tip, at ±0.5 rad either side of the reversed tangent at the tip.

- [ ] **Step 1: Write the failing tests.** Change `caption.test.ts`' `layoutWithCaption` tests to call `layoutText` with `{ style: 'plain', credit: false, color: '#000' }`, keeping their assertions. Add, with the existing fake measure for all three fonts:
  - `it('puts "× tldraw" centred under the logo')`: `credit.text === '× tldraw'`, `credit.x` equals the logo's centre, and `credit.y ≥ rect.y + rect.h`.
  - `it('stacks the logo, "× tldraw", then text below')`: `caption.y ≥ credit.y + credit.size`.
  - `it('keeps text above when "× tldraw" is below')`: `caption.y + caption.size ≤ rect.y` and `credit.y ≥ rect.y + rect.h`.
  - In `note.test.ts`, `it('puts a handwritten note above and to the right, with the arrow ending at the logo')`, at 1920×1080 with `art` and 'Welcome!':
    - `caption === null`;
    - `noteBounds(note)` ends above `rect.y`;
    - `note.x > rect.x + rect.w / 2`;
    - the last arrow point lies within the logo's x-range and within 0.05 S above `rect.y`.
  - `it('keeps every part in the frame and apart, in every format')`. Sweep:
    - all 5 formats;
    - art aspect 4:1, 1:1 and 1:2, placed by `placeLogo`;
    - above and below; credit on and off; reserve 0 and `canvasUiLayout(W, H).reserve`;
    - sizes S, M and L; text 'Welcome!' and a 60-character line.

    Assert:
    - the note bounds lie within `[0.02 S, W − 0.02 S]` across and `[reserve, H − reserve]` down;
    - the note bounds overlap neither the logo nor the credit;
    - every shaft and head point lies within the frame and outside the credit box (grown by 0.01 S);
    - no shaft point except the first two lies inside the note bounds;
    - the arrow's tip lies within 0.06 S of the logo rect.
- [ ] **Step 2:** `npx vitest run src/lib/animations`. Expected: fails (`layoutText` and `note.ts` do not exist).
- [ ] **Step 3:** Implement `layoutText`, `placeNote` and the types to the values above.
- [ ] **Step 4:** `npx vitest run` and `npx tsc --noEmit -p .`. Expected: all pass. `env.ts` will not compile until Task 4; make the smallest change there now, calling `layoutText` with the plain style and the credit off, so the build stays green.
- [ ] **Step 5: Commit** "Lay out "× tldraw" and a handwritten note round the logo".

### Task 3: Timing and drawing

**Files:**
- Modify: `src/lib/animations/note.ts`, `src/lib/animations/note.test.ts`, `src/lib/animations/caption.ts`, `src/lib/animations/frame.ts`

**Interfaces:**
- Produces: `noteState(mode: CaptionMode, t: number, settle: number, chars: number): { alpha: number; write: number; arrow: number }` (each 0 – 1); `drawNote(ctx, note: Note, state, S: number)`; `drawCaption(ctx, caption, color, alpha, font = captionFont)`.

**Timing:**
- `writeTime = clamp(0.35 + 0.045 × chars, 0.5, 1.1)` and `arrowTime = 0.35`.
- `start = min(settle, LOOP − writeTime − arrowTime − 0.15)`.
- `write` runs 0 → 1 over `[start, start + writeTime]` with `easeInOutSine`.
- `arrow` runs 0 → 1 over the next `arrowTime` with `easeOutCubic`.
- `alpha` is 1 from `start` onwards and before 1 s, fades out over 1 – 1.3 s, and is 0 between then and `start`.
- `'always'` gives 1, 1, 1.

**Drawing:**
- **Text:** translate to (x, y), rotate by `angle`, and draw with `fillText` (left-aligned at −width/2, middle baseline). The fill is a horizontal linear gradient: solid colour up to the reveal point, transparent 0.6 × size after it. The reveal point is −width/2 + `write` × (width + 0.6 × size). Colours are 6-digit hex, so the transparent stop is the hex plus `00`; for anything else, use a hard clip at the reveal point.
- **Arrow:**
  - Shaft: `drawStroke(..., { size: 0.0055 S, color, thinning: 0.3 }, amount = arrow)`.
  - Heads: drawn once `arrow > 0.85`, each with `amount = (arrow − 0.85) / 0.15`.
  - All of it multiplied by `alpha`.
- **`drawAnimationFrame`:** after the landing marks, draw the credit (`creditFont`, `env.theme.ink`, `captionAlpha`), then the plain caption, then the note (`noteState` with `captionMode`, the settle time and `[...note.text].length`). Then the toolbar and the overlay as before.

- [ ] **Step 1: Write the failing tests** in `note.test.ts`:
  - `it('shows the whole note at the loop point')`: `noteState('fade', 0, 4, 8)` is `{ alpha: 1, write: 1, arrow: 1 }`.
  - `it('fades the note out as the logo leaves')`: alpha at 1.15 is strictly between 0 and 1; alpha at 2 is 0.
  - `it('writes the text, then draws the arrow')`: at settle + 0.2, `0 < write < 1` and `arrow === 0`; at settle + writeTime + 0.1, `write === 1` and `0 < arrow < 1`.
  - `it('has finished before the loop ends for the latest landing and the longest text')`: `noteState('fade', 7.95, 7.2, 60)` is all 1s.
  - `it('keeps "always" notes fully drawn')`.
- [ ] **Step 2:** `npx vitest run src/lib/animations/note.test.ts`. Expected: the new tests fail.
- [ ] **Step 3:** Implement `noteState`, `drawNote`, the `drawCaption` font parameter and the `frame.ts` order.
- [ ] **Step 4:** `npx vitest run` and `npx tsc --noEmit -p .`. Expected: all pass.
- [ ] **Step 5: Commit** "Write the handwritten note on and draw "× tldraw"".

### Task 4: Environment and render checks

**Files:**
- Modify: `src/lib/animations/env.ts`, `src/check/main.ts`

- [ ] **Step 1:** In `check/main.ts`, add text cases:
  - `{ label: 'handwritten above', style: 'handwritten', position: 'above', credit: false }`
  - `{ label: 'handwritten below + credit', style: 'handwritten', position: 'below', credit: true }`
  - `{ label: 'text below + credit', style: 'plain', position: 'below', credit: true }`

  `TextCase` gains `style` and `credit`, and the existing cases set `'plain'` and `false`. Add layout checks:
  - `env.credit` and `noteBounds(env.note)` lie inside the frame;
  - neither overlaps the logo or, with the toolbar on, the toolbar;
  - every arrow point lies inside the frame and outside the toolbar.

  Run `window.__runChecks()` on `/check.html`. Expected: layout failures for every handwritten case and every case with the credit, because `buildEnv` doesn't pass the new settings yet.
- [ ] **Step 2:** In `buildEnv`:
  - add `s.tldrawCredit`, `s.captionStyle` and `s.captionColor` to the cache key;
  - resolve the colour (`blue` → `PALETTE.blue`, `logo` → the brand colour, `ink` → `theme.ink`);
  - call `layoutText` with measures for `captionFont`, `noteFont` and `creditFont`;
  - set `env.credit` and `env.note`.
- [ ] **Step 3:** Rerun `window.__runChecks()`. Expected: 0 seam, 0 layout, 0 errors. Run `npx vitest run`, `npx tsc --noEmit -p .` and `npm run build`. Expected: pass.
- [ ] **Step 4: Commit** "Build "× tldraw" and the handwritten note into every frame".

### Task 5: Lab controls

**Files:**
- Modify: `src/lab/Lab.tsx`, `README.md`

- [ ] **Step 1: Controls.**
  - Header controls: a `Segmented` "Logo only" / "× tldraw" (always shown).
  - When there is text: a `Segmented` "Plain" / "Handwritten" next to the size, position and mode controls.
  - When the text is handwritten: a `Segmented` "Blue" / "Logo colour" / "Black".
  - Change the text field's placeholder to "Optional text".
- [ ] **Step 2: Saving and preview.**
  - Save the three values with the lab's other tuning, and include them in "Copy settings".
  - Pass them into the lab's `Settings`.
  - In `?video=` mode, read them from the video's settings.
- [ ] **Step 3:** In `README.md`, describe "× tldraw" and the handwritten style under the lab's text options.
- [ ] **Step 4: Verify in the browser.**
  - The lab at all 5 ratios with Replit, Runway and Google, the note above and below, with and without the credit and the toolbar.
  - Light and dark canvas.
  - "Check loop" on all four animations.
  - Expected: clean loops, and nothing overlapping.
- [ ] **Step 5: Commit** "Add "× tldraw" and handwritten text to the lab".

### Then

Final whole-branch review (fresh reviewer), fix pass if needed, and the report.
