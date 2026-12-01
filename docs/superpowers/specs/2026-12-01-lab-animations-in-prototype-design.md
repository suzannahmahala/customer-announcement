# Bring the five loop-lab animations into the prototype

Date: 1 December 2026
Status: approved by the user on 1 Dec 2026

## Why

The repo has two parts:

- **The prototype** (`/` and `/p/:id`). Marketing uses it to make the customer-announcement videos: upload a logo, pick an animation, export MP4s. It currently offers four animations (Drawn in, Two cursors, Notes, Shapes). All four end on a "logo × tldraw" lockup.
- **The loop lab** (`/lab.html`). It was built to explore motion before changing the prototype. It shows nine animations with every setting exposed. Five were kept on 1 Dec: Dragged in, Highlighter reveal, Pixel resolve, Zoom and Plotter. The other four are recorded on the research board and are no longer in the code (Shapes' file is kept but not shown).

The prototype should now offer the five kept animations, so marketing can pick the one that suits each client. Two things the prototype has lost also need to come back:

- the choice to show the logo alone;
- the optional line of text from the original prototype (commit `0b5bf2b`), which a later rework removed.

The brief (README) asks for a tool that lets sales and marketing "make any adjustments needed to dial in the design for a given asset". It also asks for MP4 export at 16:9, 1:1 and 4:3, with a seamless 8-second loop.

## What the user decided (1 Dec 2026)

1. The prototype offers the five kept animations: Dragged in, Highlighter reveal, Pixel resolve, Zoom, Plotter.
2. Each video can show the **logo alone** or **end on the "× tldraw" lockup**.
3. Marketing can add an **optional line of text**, as in the original prototype. It:
   - **fades in once the logo has arrived**: the user previewed this in the lab and approved it;
   - can sit **above or below** the logo;
   - comes in three sizes: small, medium and large.
4. **The lab page stays**, so marketing can see all five animations at once when deciding.

## Goals

- Every export loops seamlessly: frame 0 is identical to the frame after the last.
- The first frame is the finished logo, plus the text and lockup if chosen. X shows the first frame before the video plays.
- What the lab shows and what the prototype exports are drawn by the same code, so tuning in the lab carries over exactly.
- Marketing can make a video with only a few choices. More settings are there when a logo needs them.
- Old saved videos still open.

## Non-goals

- No new animations, and no changes to how the five animations move. Pixel resolve is still being refined in the lab, separately.
- No sound.
- No server or accounts. Everything stays in the browser (IndexedDB) as now.

## Anti-goals

- A video that doesn't loop cleanly in any format.
- Text that is unreadable while it is on screen.
- An editor so full of sliders that every post comes out slightly different.

## Constraints

- Loop length 8 s at 30 fps (240 frames). Every animation starts leaving at 1 s and has finished arriving by 7.2 s.
- Export formats in the prototype today: 16:9 (1920×1080), 1:1 (1080×1080), 4:3 (1440×1080), 4:5 (1080×1350), 9:16 (1080×1920). The lab has only been tested at the first three.
- Export uses WebCodecs and `mp4-muxer` (`src/lib/export.ts`). It calls one function, `renderFrame(ctx, W, H, phase, settings, logo)`, per frame.
- Saved videos live in the IndexedDB database `logo-loops`. `getProject` fills missing settings from `DEFAULT_SETTINGS`.
- Bundled fonts: `tl-sans` (IBM Plex Sans, weight 500) and `tl-draw` (Shantell Sans). The tldraw logo comes in dark and light versions.
- Nothing is committed until the user asks.

## Approaches considered

1. **One animation library shared by the lab and the prototype (chosen).** Move the lab's animation code into `src/lib`. The prototype's `renderFrame` builds the lab's environment from the video's settings and calls the chosen animation. Both pages then draw identically, and tuning in the lab reaches the prototype by changing default values. Cost: a refactor of the prototype's renderer, and the old four animations are removed.
2. **Rewrite each animation inside the prototype's existing system** (`src/lib/scene.ts` and `src/lib/variants/`). Rejected: there would be two copies of every animation that drift apart, and the lab would stop showing what the prototype exports.
3. **Make the lab the product** by adding export, projects and formats to `lab.html` and retiring the editor. Rejected: it loses the dashboard, autosave and the simple editor, and puts every slider in front of marketing.

## Design

### 1. One animation library

- Move the lab's shared code and the five animations into `src/lib/animations/`:
  - `src/lab/kit.ts`;
  - `src/lab/caption.ts`;
  - `src/lab/variants/{common,dragged,highlighter,pixels,zoom,plotter}.ts`.
- Both the lab and the prototype import from there. `shapes.ts` moves too but stays out of the list.
- Each animation keeps its current shape:
  - `id`, `title`, `description`, `inspiration`;
  - `params`: each setting's definition and default;
  - `draw(ctx, env, t, p)`;
  - `settle(env, p)`: the time the logo has finished arriving.
- **Defaults are the lab settings the user has tuned so far.** These live only in the lab's browser storage (`localStorage` key `loop-lab:v1`). The user tunes in the shared browser used in these sessions. On 1 Dec they were:
  - Pixel resolve: 16 px pixels, 2.3 s resolve time.
  - Zoom: 3% furthest zoom.
  - Plotter: pen width 0.2, fill 1.75 times the outline speed.
  - Everything else: as in the code.
- **When building:** read `loop-lab:v1` from that browser just before starting, so nothing tuned since is lost, and make each animation's saved values its code defaults. Only animation settings become defaults. Logo size, text, text size and text position do not; new videos start at 100% logo size with no text.
- **Later tuning** reaches the prototype the same way: the user tunes in the lab, then the defaults are updated from "Copy settings" or from that storage.

### 2. Rendering in the prototype

`renderFrame` keeps its signature, so export, thumbnails and the preview stage don't change. For each frame it:

1. Builds the environment: format size, short side, theme, logo or lockup image, where it sits, and the text layout. Builds are cached on the inputs that change layout, as `getScene` does now.
2. Paints the canvas background.
3. Calls the chosen animation's `draw` with its defaults, overridden by any settings saved on the video.
4. Draws the text with the fade described in section 4.

**Logo size.**
- Placement uses one function shared with the lab (`placeLogo` in the kit). The editor's size slider (70% to 130%) is passed through as its size factor.
- **My call:** use the lab's sizing, which is what the user has been reviewing. It makes logos about 16% bigger than the current prototype (`placeLogo`'s base is 0.36 of the short side, against 0.31 in `buildScene`). Old videos get the new size too, which is acceptable because their animation changes anyway (section 7).

### 3. "× tldraw" end frame

- A new setting, **End on**: `logo` (logo alone, the default for new videos) or `lockup` (logo × tldraw).
- **With the lockup,** draw the customer's logo, the hand-drawn × and the tldraw logo into one image. Then pass that image to the animation in place of the logo. Every animation therefore builds the whole lockup: pixelated, plotted, highlighted, dragged or zoomed together.
- **Layout (my call): the customer's logo keeps its "logo alone" size**, so switching End on doesn't shrink it.
  1. Start from the logo's `placeLogo` size.
  2. Add the × and the tldraw logo with today's proportions from `buildScene`: the tldraw logo's height is 0.85 × the logo height, clamped to 4% to 6.8% of the short side; the × is 0.66 × the tldraw logo's height; the gaps are 4.2% of the short side.
  3. Use a row if it fits inside the safe area (10% margin on each side). Otherwise stack "× tldraw" under the logo.
  4. Scale the whole lockup down only if the stack still doesn't fit.

  The row-or-stack choice is made at the final size, so what the image shows is what the animation draws.
- **Theme:** the × is drawn in the canvas ink colour, and the tldraw logo version matches the theme, so the image is built per theme.
- **Colours:** the image's brand colours are the customer logo's. Anything coloured from the logo (pixels, the cursor colour) stays the customer's.
- **My call, to check:** the lockup moves with the logo rather than appearing after it like the text. It is a logo too, so pixelating or plotting it works as well as it does for the customer's, and it keeps one motion per video. The alternative is to treat "× tldraw" like the text and fade it in after the logo lands.

### 4. Text

- **Settings:**
  - `captionText`: one line, up to 60 characters, empty by default.
  - `captionSize`: small, medium or large. The text height is 3.4%, 4.6% or 6% of the frame's short side, as in the original prototype.
  - `captionPosition`: below (default) or above.
- **Appearance:**
  - It shrinks to fit 86% of the frame width.
  - The gap from the logo (or lockup) is the larger of 1.2 × the text height and 4% of the short side.
  - The logo, or lockup, and the text are centred as one group, and the logo shrinks if the group wouldn't fit within 80% of the frame height.
  - The font is `tl-sans` at weight 500, in the canvas ink colour.
- **Timing:** the text fades in over 0.5 s from the animation's `settle` time, holds across the loop point, and fades out over 0.3 s from 1 s as the logo starts to leave. So the first frame shows the text.
- **My call:** the prototype offers only "fades in", the behaviour the user approved. "Always on" stays in the lab for comparison.

### 5. Editor

The sidebar, top to bottom:

1. **Logo:** unchanged (upload, sample logos, warnings, size).
2. **Animation:** five cards with a title and one-line description, and a link, **"Compare all five side by side"**, which opens the lab (section 6).
3. **Settings for the chosen animation:** one or two main settings, then **"More settings"**. That expands every other lab setting for that animation, with "Reset to defaults". This meets the brief's "any adjustments needed" without putting every slider in front of marketing. Main settings:
   - Dragged in: the name on the cursor (falls back to the video name, as now) and which edge it comes from.
   - Highlighter reveal: highlight colour.
   - Pixel resolve: pixel size.
   - Zoom: furthest zoom.
   - Plotter: ink colour.
4. **End on:** logo alone / logo × tldraw.
5. **Text:** the line, then size and position, which only show once there is text.
6. **Canvas:** auto, light or dark, as now.
7. **Export sizes:** as now.

The preview stage, export dialog and dashboard keep working through `renderFrame`. The dashboard shows the new animation names.

### 6. The lab

- It stays at `/lab.html`, the page for seeing all five at once and for tuning them.
- It gains the 4:5 and 9:16 formats and the End on choice, so it can show anything the prototype exports.
- **Opened from a video** (`/lab.html?video=<id>`), it shows exactly what that video would export. It loads from IndexedDB (same origin as the app):
  - the logo, size, canvas, text and end frame;
  - each animation's settings: the defaults plus the video's own changes.

  It says which video it is showing, with a link back to its editor.
- **My call:** in this mode the lab saves nothing. It doesn't write to the video or overwrite the lab's own tuning in `loop-lab:v1`. Any slider changes there are a temporary preview, and the page says so. Choosing an animation and changing settings still happen in the editor.
- **Opened directly,** it works as now, with sample logos and upload.

### 7. Saved videos

- **What a video stores (my call):** only the animation settings someone changed, per animation. Everything else comes from the current defaults.
  - **Upside:** retuning the defaults later reaches every saved video, which keeps the set consistent.
  - **Trade-off:** re-exporting an old video after a retune can differ from the version that was posted. The posted MP4s are already exported files, so this only matters if someone re-exports.
  - "Reset to defaults" clears that animation's stored changes.
- `getProject` maps old animation ids (`drawn`, `cursors`, `notes`, `shapes`) to Dragged in, with End on set to `lockup`, because all four ended on the lockup.
- `noteText` is no longer used.
- Projects keep their name, logo, size, canvas and formats.

### 8. Removed

- **Before removing anything:** copy the current prototype animation code (`src/lib/variants/`, `src/lib/scene.ts`, `src/lib/render.ts`, `src/lib/types.ts`, `src/pages/Editor.tsx`) to `research/prototype-before-lab-animations/`. It has never been committed, so this keeps it recoverable without a commit. `research/` stays untracked as now.

- `src/lib/variants/` (the four old animations).
- The parts of `src/lib/scene.ts` that only they used. The lockup layout moves into the code that builds the lockup image.
- The "Handwritten note" field.
- The README's "How the loops work" section is rewritten for the five animations, the end-frame choice and the text.

## Checks before calling it done

1. `npx tsc --noEmit -p .` and `npm run build` pass.
2. **Loop check:** every combination has a seam difference of 0.00 between frame 0 and frame 240. Combinations are:
   - five animations;
   - End on: logo or lockup;
   - text: none, below or above, at medium size, plus a long line;
   - five formats;
   - all 18 sample logos (including the PNG one).
3. **Layout check:** across the same combinations, the text, lockup and logo stay inside the frame and don't overlap.
4. **Export check:** export one video per format. Each file has 240 frames at 30 fps and plays.
5. **Editor:**
   - A video saved before this change opens with Dragged in and the lockup.
   - Autosave works.
   - The dashboard thumbnail is the finished frame.
6. **Lab:**
   - Opened directly, it still works.
   - Opened from a video, it shows that video's logo, text and end frame.
   - The new formats render and loop.

## Left to the builder

- Module and file names inside `src/lib/animations/`, and how settings are typed.
- Caching details, provided the preview stays smooth (no frame over about 10 ms at preview size).
- Exact visual styling of the new sidebar sections, matching the current editor.
- How the "More settings" list is laid out.

## Calls made in this design, for the user to check

1. Logo sizes follow the lab, so logos are about 16% bigger than in the current prototype (section 2).
2. With "× tldraw", the customer's logo stays the size it is alone, and "× tldraw" is added beside it or under it (section 3).
3. The lockup moves with the logo through the animation (section 3).
4. The prototype offers only "fades in" for the text; "Always on" stays in the lab (section 4).
5. A video stores only the settings someone changed, so retuned defaults reach saved videos (section 7).
6. The lab, opened from a video, shows that video's settings and saves nothing (section 6).
7. Old videos open as Dragged in with the lockup (section 7).
8. The old prototype code is copied to `research/` before it is removed (section 8).

## Open, not blocking

- Pixel resolve at small pixel sizes: the user isn't sure about the frame where the gaps close. Being refined in the lab; any change reaches the prototype through the shared code.
- Whether the lockup should move with the logo (section 3, my call) or appear after it like the text.

## Changes after approval (1 Dec 2026, evening)

Asked for by the user while the build was finishing:

1. **"× tldraw" is taken out for now.**
   - Videos show the logo alone, with the optional text above or below.
   - The End on setting is gone from the editor and the lab, and saved videos drop it.
   - `lockup.ts` and its tests stay in the repo, unused, so it can come back.
2. **The tldraw toolbar can be shown over the canvas,** as in tldraw's own customer posts on X: the bottom toolbar (select, hand, draw, eraser, arrow, text, note, image, rectangle, more) and the undo/redo/delete/duplicate/more bar above it.
   - It is a setting, "Show the tldraw toolbar" in the editor's Canvas section and "Toolbar / No toolbar" in the lab. It is on by default.
   - It follows the light or dark canvas.
   - The logo and text keep clear of it.
   - It sits in front of the animation, as tldraw's interface does.
3. **The text section uses the original prototype's copy:**
   - section title "Caption";
   - label "Text";
   - placeholder "e.g. Welcome, Acme!";
   - hint "Optional. Keep it short - one line."
