# Editor and dashboard redesign - implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the dashboard and editor UI as designed (mockup v3): tldraw.dev styling, progressive disclosure, live visual choices, clear feedback.

**Architecture:**
- **Styling:** plain CSS split into `src/styles/` (tokens and controls, editor, dashboard), with Archivo bundled.
- **Logic:** pure helpers for the new controls in `src/lib/ui.ts`.
- **Previews:** one shared animation clock drives every live preview (motion tiles, export sizes, dashboard hover).
- **Pages:** the editor is split into small components (top bar, logo, motion picker, caption, more settings, stage, export panel). The dashboard is rewritten.
- **Untouched:** the renderer, the animations and the export encoder.

**Tech stack:** React 19, react-router, TypeScript, Vite, plain CSS, Vitest, IndexedDB (`idb`).

**Spec:** `docs/superpowers/specs/2026-12-02-editor-redesign-design.md`

## Global constraints

- Plain CSS only, with tokens on `:root`, and no new npm dependencies. The only new asset is the Archivo font (variable woff2, OFL).
- **Tokens:**
  - `--bg #fefefe`, `--ink #0d0d0d`, `--text #404047`, `--muted #8a8a93`;
  - `--line #e3e3e3`, `--fill #f4f4f5`, `--fill-2 #ededf0`;
  - `--select #4465e9`, `--link #155dfc`;
  - `--canvas #f8f9fa`, dot-grid dots `#dcdde0` every 20 px;
  - `--radius 6px`.
- UI names: "Dragged in", "Highlight", "Zoom", "Drawn"; "Announcements"; "New announcement".
- No numeric sliders anywhere in the app (the lab keeps its own).
- The lab (`/lab.html`) is not linked from the app.
- Existing videos must open and render exactly as before. The settings model only gains the `violet` caption colour.
- British English in all copy; no em dashes.

## Review focus

1. **A light or white logo:** it sits on a dark chip in the sidebar, Auto gives a dark canvas, and the colour dots switch to their dark-canvas versions.
2. **The first visit:** no videos in the list, then "New" with no logo. The editor must make the one next step obvious, and nothing should be broken or empty-looking.
3. **Export cancelled or failing part-way:** the button and panel must return to a usable state, and finished files stay downloadable.
4. **Deleting from the dashboard, then Undo:** the video comes back with its logo and thumbnail.
5. **Keyboard:** Space plays and pauses (except while typing), and every control can be reached and used by keyboard.

---

### Task 1: Logic for the new controls

**Files:**
- Create: `src/lib/ui.ts`, `src/lib/ui.test.ts`
- Modify: `src/lib/animations/caption.ts`, `src/lib/animations/note.ts`, `src/lib/animations/note.test.ts`, `src/lib/settings.ts`, `src/lib/settings.test.ts`

**Interfaces (produces):**
- `NoteColor = 'ink' | 'blue' | 'violet' | 'logo'`.
- `noteColor(choice, theme, brandColors)` returns the readable version for the canvas: ink is `theme.ink`; blue is #4465e9 on light and #4ba1f1 on dark; violet is #ae3ec9 on light and #e085f4 on dark. Logo colour is the first brand colour with contrast of at least 4.5:1, or else blue.
- `noteColorOptions(theme, brandColors): { id: NoteColor; color: string }[]` includes `logo` only when a brand colour passes 4.5:1.
- In `ui.ts`:
  - `ANIMATION_NAMES: Record<AnimationId, string>`;
  - `LOGO_SIZES = [{ id: 'S', value: 0.8 }, { id: 'M', value: 1 }, { id: 'L', value: 1.15 }, { id: 'XL', value: 1.3 }]`;
  - `logoSizePreset(value): 'S' | 'M' | 'L' | 'XL' | null` (matches within 0.01);
  - `nameFromFile(fileName): string`;
  - `ZOOM_DEPTHS = [{ id: 'close', label: 'Close', value: 15 }, { id: 'far', label: 'Far', value: 8 }, { id: 'veryFar', label: 'Very far', value: 3 }]`;
  - `isLightLogo(logo: { averageColor: RGB }): boolean`.

- [ ] **Step 1: Write the failing tests.**
  - `noteColorOptions` on light gives ink, blue, violet, and logo only for a brand colour that passes. On dark it gives the dark-canvas versions, and a white brand colour gives no logo option on light.
  - `noteColor('violet', THEMES.dark, [])` is `#e085f4`.
  - `logoSizePreset(1.15)` is `'L'`, and `logoSizePreset(0.93)` is `null`.
  - `nameFromFile('replit.svg')` is `'Replit'` and `nameFromFile('acme_logo-dark.png')` is `'Acme logo dark'`.
  - `migrateSettings({ captionColor: 'violet' }).captionColor` is `'violet'`.
- [ ] **Step 2:** Run `npx vitest run`. Expected: the new tests fail.
- [ ] **Step 3:** Implement. Raise the logo-colour threshold from 3 to 4.5:1 and update the existing `noteColor` tests to match.
- [ ] **Step 4:** Run `npx vitest run` and `npx tsc --noEmit -p .`. Expected: all pass.
- [ ] **Step 5: Commit** "Add the logic for the redesigned controls".

### Task 2: Styling and control primitives

**Files:**
- Create: `src/assets/fonts/Archivo.woff2`, `src/styles/base.css`, `src/styles/editor.css`, `src/styles/dashboard.css`
- Modify: `src/main.tsx` (imports the three stylesheets instead of `styles.css`), `src/components/controls.tsx`
- Delete: `src/styles.css` (at the end of Task 6, once nothing uses its classes)

**Interfaces (produces), in `controls.tsx`:**
- `Segmented<T>({ value, options: { value: T; label: ReactNode }[], onChange, stretch?, label })`
- `Sizes<T>({ value, options: { value: T; label: string }[], onChange, label })` (S / M / L / XL buttons)
- `ColourDots({ value, options: { id; color; label }[], onChange, label })`
- `Switch({ checked, onChange, label })`
- `IconChoice<T>({ value, options: { value: T; icon: ReactNode; label: string }[], onChange, label })`
- All are keyboard-usable: radio groups move with the arrow keys, and switches have `role="switch"`.

- [ ] **Step 1: Bundle Archivo.** Download the Archivo variable woff2 (latin, weights 400 - 600) from Google Fonts into `src/assets/fonts/`, and add an `@font-face` to `base.css`.
- [ ] **Step 2:** Write the tokens and base styles (body, buttons `.btn-dark` and `.btn-quiet`, inputs, focus rings) and the control styles, all as in the mockup.
- [ ] **Step 3:** Rewrite `controls.tsx` with the primitives above.
- [ ] **Step 4:** Run `npx tsc --noEmit -p .`. Expected: pass. The old pages still compile; they won't look right until Tasks 3 - 6.
- [ ] **Step 5: Commit** "Add tldraw.dev styling and the control primitives".

### Task 3: Shared clock and live previews

**Files:**
- Create: `src/lib/clock.ts`, `src/components/LivePreview.tsx`

**Interfaces:**
- `subscribe(fn: (t: number) => void): () => void` runs one `requestAnimationFrame` loop while anything is subscribed. `t` is seconds into the 8 s loop, and every preview shares it.
- `<LivePreview settings logo format width playing? />` draws `renderFrame` into a canvas sized to `width` (device-pixel aware). It only draws while on screen (IntersectionObserver) and while `playing` (default true). When not playing it shows the frame at `t = 0`, the finished logo.

- [ ] **Step 1:** Implement both.
- [ ] **Step 2:** Run `npx tsc --noEmit -p .`.
- [ ] **Step 3: Commit** "Add a shared clock and live previews".

### Task 4: The editor

**Files:**
- Rewrite: `src/pages/Editor.tsx`
- Create: `src/components/editor/TopBar.tsx`, `LogoPanel.tsx`, `MotionPicker.tsx`, `CaptionPanel.tsx`, `MoreSettings.tsx`
- Rewrite: `src/components/Stage.tsx`
- Modify: `src/lib/db.ts` (create without a name dialog)

**Behaviour:**
- **Top bar:** back to "Announcements"; the name, editable in place (Enter or blur to commit, Escape to cancel); "Saving…", "Saved" or "Not saved"; Export with a count of ticked sizes (disabled with no logo).
- **Logo:**
  - the logo on a chip, dark if `isLightLogo`; "Replace";
  - drop anywhere on the stage;
  - the existing warnings, worded shortly, only when they apply.
  - The first logo names a "New announcement" via `nameFromFile`.
- **Motion:** a 2 × 2 grid of `LivePreview`s at 16:9 showing the customer's logo in each animation, no toolbar or caption. The selected tile has the selection outline with corner handles. Clicking selects; arrow keys move between tiles.
- **Caption:** text input (60-character limit); Plain / Handwritten (Handwritten in Shantell); `ColourDots` from `noteColorOptions` for the current canvas, shown only for handwritten text.
- **More settings:** a disclosure, closed by default, with groups:
  - Logo: Sizes S - XL.
  - The selected animation:
    - Dragged in: from left, bottom or right (`IconChoice`), and the cursor name (the customer name input, placeholder the video name).
    - Highlight: highlighter colour dots for yellow, green, blue and pink.
    - Zoom: Close, Far or Very far.
    - Drawn: Sketchy, Scribble or Precise.
  - Caption: size S / M / L, Above / Below (stretched).
  - Canvas: Auto · {resolved} / Light / Dark (stretched), tldraw toolbar `Switch`, landing marks `Switch` (sets `celebrate` to `off` or `tldraw` for all four animations).
  - Reset to defaults (animation params and these settings; not the logo, text or name).
- **Stage:**
  - size switcher with all five sizes (ratio icon and label);
  - the frame label "Landscape · X, LinkedIn, YouTube";
  - the canvas on the dot-grid background;
  - resize handles shown on hover over the logo; dragging a corner sets `logoSize` (0.7 - 1.3), and scrolling still works;
  - transport: play/pause (Space), timeline with a mark at the landing time (`animation.settle`), time in tabular figures.
  - With no logo, the frame is the drop area: "Drop the customer's logo here" in Shantell, with "choose a file" and "try a sample" (a small menu of the sample logos).

- [ ] **Step 1:** Implement the components and the page. Remove the "Compare all four" link.
- [ ] **Step 2:** Run `npx vitest run`, `npx tsc --noEmit -p .` and `npm run build`. Expected: pass.
- [ ] **Step 3: Verify in a headless browser** against the dev server:
  - new video, try a sample, choose each animation, the caption in both styles and colours, More settings, resize by dragging, a white logo.
  - Screenshots compared with the mockup.
- [ ] **Step 4: Commit** "Redesign the editor".

### Task 5: Export panel

**Files:**
- Create: `src/components/editor/ExportPanel.tsx`
- Delete: `src/components/ExportDialog.tsx`, `src/components/Modal.tsx` (if unused)

**Behaviour:**
- Opens under Export: all five sizes as `LivePreview`s at their real shape, each with a tick and its use ("X, LinkedIn, YouTube"…). The ticks are saved to `settings.formats`.
- "Export N videos" runs the existing `exportVideo` one size at a time:
  - progress bar on each size;
  - "Downloaded" with the file name and size when it finishes, and the file downloads automatically;
  - "Download again" on finished ones.
- Cancel stops the remaining sizes and keeps the finished ones.
- Closing with Escape or by clicking outside is only allowed when not exporting.
- The Export button shows progress ("Exporting 2 of 3") while the panel is closed.
- If the browser can't export, say so plainly in the panel.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run the tests, type check and build.
- [ ] **Step 3: Verify in the headless browser:** export 16:9 and 1:1 of a sample, confirm two MP4 downloads of the right sizes, and cancel part-way.
- [ ] **Step 4: Commit** "Export from a panel of live previews".

### Task 6: Dashboard

**Files:**
- Rewrite: `src/pages/Dashboard.tsx`
- Modify: `src/lib/db.ts` (`restoreProject(record, logo)` for Undo)
- Delete: `src/components/NewProjectDialog.tsx`, `src/styles.css`, `src/components/AnimationPanel.tsx`

**Behaviour:**
- **Header:** "tldraw · Announcements" and "New announcement" (black), which creates a video and opens it.
- **Grid:** a "New" tile, then video stills (thumbnail, name, "edited" time).
- **Hover or focus on a still:** the loop plays (`LivePreview` with the saved logo, loaded on first hover), and a menu offers Duplicate and Delete.
- **Delete:** removes the video at once and shows a toast "Deleted {name} · Undo" for 6 s; Undo restores it with its logo and thumbnail.
- **Search:** shown only with more than 12 videos.
- **Empty state:** "No announcements yet", with "New announcement".

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run the tests, type check and build.
- [ ] **Step 3: Verify in the headless browser:** the empty state, three videos, hover play, duplicate, delete then Undo.
- [ ] **Step 4: Commit** "Redesign the dashboard".

### Task 7: Finish

- [ ] Update README (app section, the lab now unlinked).
- [ ] Run `/check.html` (unchanged renderer, so expect 6,300 / 0 / 0 / 0), the tests and the build.
- [ ] Final review by a fresh reviewer; fix pass; report.
