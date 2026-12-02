# Editor and dashboard redesign - design

Approved 2 Dec 2026 (mockup v3, `.superpowers/brainstorm/…/editor-v3.html`; the user: "happy for you to build this now"). Branch `editor-redesign`, from `main`.

## Intent

The tool marketing uses to make customer-announcement videos should be an exceptionally intuitive, visually refined creative tool that feels like something tldraw would build. Fewer features done well beat many imperfect ones. Balance user control with simplicity through progressive disclosure: the main choices are visible; everything else sits under "More settings".

## Goals

- tldraw's own styling, taken from tldraw.dev:
  - Archivo, semibold headings with slightly tight letter spacing;
  - body text #404047, near-white #fefefe, black #0d0d0d for emphasis and the main button;
  - one blue for selection (#4465e9, tldraw's selection blue), very thin grey lines (#e3e3e3), light grey fills (#f4f4f5);
  - 6 px corners;
  - Shantell Sans only where something is hand-drawn.
- Visual choices over numbers and jargon: live previews, thumbnails, direct manipulation, S / M / L / XL.
- Clear feedback for playback, editing, saving and export.
- No generic dashboard look: no unnecessary cards, few borders, no decoration for its own sake.

## Audit

**Visible by default:**
- Dashboard: a grid of video stills named by customer, and "New".
- Editor:
  - Top bar: back, an editable name, a quiet save status, Export with a count.
  - Logo: shown as the logo itself; replace it by clicking or dropping. Warnings only when they apply.
  - Motion: four tiles playing the customer's own logo in each animation.
  - Caption: text; Plain or Handwritten; colour dots for handwritten text only.
  - Preview: the size switcher (all five sizes), the video as a tldraw-style frame on a dot-grid canvas, resize handles on the logo, play/pause, timeline (with a mark where the logo lands), time.
- Export: a panel of the five sizes playing, ticked or not, with progress and a done state.

**Under "More settings":**
- Logo size S / M / L / XL (dragging the handles also works).
- The selected animation's one main choice:
  - Dragged in: where it comes from (left, bottom, right) and the cursor's name.
  - Highlight: highlighter colour.
  - Zoom: how far it pulls back.
  - Drawn: sketchy, scribble or precise.
- Caption size (S / M / L) and position (above / below).
- Canvas: background (Auto / Light / Dark), tldraw toolbar on/off, landing marks on/off.
- "Reset to defaults".
- Dashboard: duplicate and delete (in a menu, delete with undo); search only once there are more than 12 videos.

**Removed:**
- The "name your video" dialog: "New" opens the editor straight away and the name comes from the first logo dropped.
- The sample-logo dropdown once a logo is set ("try a sample" stays in the empty state).
- "Compare all four side by side".
- Every numeric slider.
- The technical line under the preview.
- The export-size list in the sidebar.
- Animation name and ratios on dashboard cards.

The lab stays as a separate tool at `/lab.html`, not linked from the app.

## Decisions

- **Names in the UI:** "Dragged in", "Highlight", "Zoom", "Drawn"; the list is "Announcements"; new ones are "New announcement".
- **Handwriting colours:** ink, blue, violet and logo colour, each drawn in its readable version for the canvas:
  - light canvas: #1d1d1d, #4465e9, #ae3ec9;
  - dark canvas: #f2f2f2, #4ba1f1, #e085f4.
  - "Logo colour" is offered only when the logo has a colour with at least 4.5:1 contrast on the canvas.
  - All offered colours pass 4.5:1.
- **A light logo** sits on a dark chip in the sidebar.
- **Logo size presets:** S 0.8, M 1.0, L 1.15, XL 1.3, on the existing 0.7 - 1.3 scale. Dragging sets any value in that range, and no preset shows as selected unless the value matches one.
- **Zoom's "how far":** Close (depth 15), Far (8, the default), Very far (3).
- **Landing marks on/off** applies to all four animations at once.
- **Export:** default ticks are 16:9, 1:1 and 4:3 (the brief's sizes); the ticks are saved per video. Each file downloads as soon as it is ready.
- **Fonts:** Archivo is bundled (variable woff2, OFL), so exports and the UI look the same everywhere. Numbers use Archivo's tabular figures; no extra mono font.
- **Styling:** plain CSS with tokens on `:root` (Steve's brief asked for plain CSS). No new libraries.

## Approaches considered

1. Plain CSS with a small set of our own components and tldraw.dev's styling (chosen).
2. Tailwind with Radix or shadcn: rejected; it adds dependencies and a second styling system, and pulls towards the generic look the user wants to avoid.
3. tldraw's SDK UI components: rejected; a large dependency built for use inside a canvas, and production use needs a licence key.

## Non-goals

- No changes to the animations or the renderer, beyond what the new controls need.
- No accounts, sharing or cloud storage (data stays in IndexedDB).
- No dark mode for the tool's own interface (only the video canvas has light and dark).
