# Customer announcement (design engineer take-home)

## Task

Hey, this is Steve. I'd like you to work on a new design for tldraw's customer announcement media assets.

There are two tasks here:

First, I want you to come up with the design itself. It should be a looping 8-second video that reveals the customer's logo. You can view our past announcements and tweets at https://x.com/tldraw (or search `from:tldraw customer` on X). Do your best to grok the brand and the vibe... but feel free to deviate from prior designs, use your own design taste, and come up with something better. It must loop seamlessly and export as MP4 at common social media sizes (16:9, 1:1, 4:3).

Second, I want you to create a new application that our sales and marketing team can use independently to produce these assets in the future. Logos come in all sorts of shapes and sizes, so your design will have to have some flex to it. The application should let a user make any adjustments needed to dial in the design for a given asset.

I took a shot at a prototype with Claude. If it helps, you can check out my prompt in [one-shot-prompt.md](one-shot-prompt.md).

Use my prototype as the starting point and deliver the finished prototype for review. Fork this repo, commit your work, and put the result online somewhere (e.g. Vercel). Send us the link to your fork and the preview so that we can review (steve@tldraw.com or andreas@tldraw.com).

Good luck!

## About the prototype

You can start the app with:

```sh
npm install
npm run dev
```

- **Announcements** (`/`): each announcement as its video still, named by the customer. Hovering one plays its loop; its menu duplicates or deletes it (with Undo). "New announcement" opens the editor straight away.
- **Editor** (`/p/:id`): built on progressive disclosure, in tldraw's own styling (Archivo, `src/styles/`).
  - **Visible:** the logo (drop it anywhere; the first one names the announcement), four motion tiles playing the customer's own logo in each animation, and the caption (Plain or Handwritten, with colour dots that read on the current canvas).
  - **Preview:** the video as a tldraw-style frame on a dot-grid canvas, with a size switcher, corner handles to resize the logo, and playback with a mark where the logo lands.
  - **More settings:** logo size (S / M / L / XL), the selected animation's one main choice, caption size and position, background, the tldraw toolbar and landing marks. There are no numeric sliders.
  - **Export:** opens a panel of all five sizes playing at their real shape. 16:9, 1:1 and 4:3 are ticked by default. It shows progress on each size and downloads each file as it finishes.
- **Loop lab** (`/lab.html`): all four animations side by side, with every setting and its numbers, for tuning the defaults. It isn't linked from the app; "Copy settings" exports what was tuned. Opening `/lab.html?video=<id>` shows a saved video exactly as it would export, without saving changes.

Everything is stored locally: videos in IndexedDB (`logo-loops` database), the lab's tuning in `localStorage` (`loop-lab:v1`). Export uses WebCodecs (H.264) + `mp4-muxer`, so it needs a recent Chrome, Edge or Safari.

`npm test` runs the unit tests (Vitest). `/check.html` on the dev server is a page that renders every combination of animation, toolbar on or off, caption, format and sample logo and checks that each loops seamlessly and stays inside the frame; call `window.__runChecks()` there. It isn't part of the build.

### How the loops work

Every loop holds the finished logo across the loop point: the animation starts leaving at 1 s and has arrived back by 7.2 s at the latest, so the first frame (which X shows before the video plays) is always the finished logo. In between, each animation takes the logo away and brings it back in its own way:

- **Dragged in** (`src/lib/animations/dragged.ts`): a cursor with the customer's name deletes the logo, then drags it back in from the edge until it snaps into place.
- **Highlighter reveal** (`highlighter.ts`): the eraser takes the logo away and highlighter strokes uncover it again, then the highlight fades.
- **Zoom** (`zoom.ts`): the camera pulls back to show a whole canvas of frames and shapes, then zooms back in.
- **Plotter** (`plotter.ts`): the logo is drawn loosely by hand, wobbly outlines first, then scribbled shading inside them, before the crisp logo snaps in over the sketch. Two other styles are available: precise (a pen plotter) and scribble, after tldraw's current customer posts on X (each part of the logo is hatched in turn, left to right, with close diagonal lines, then the real logo crossfades in; the toolbar shows the draw tool while it scribbles). The paper feeds out to loop.

When the logo lands, a quick burst of hand-drawn marks in tldraw's colours celebrates it (`common.ts`; "Landing marks" turns it off). In the lab, the toolbar's active tool follows each animation (select, eraser, highlighter, hand, draw) and Dragged in deletes the logo with the action bar's delete button; the app's videos keep the select tool for now.

Pixel resolve (`pixels.ts`) and Shapes (`shapes.ts`) are set aside for now: their code is kept but they aren't offered.

**The tldraw toolbar.** On by default: tldraw's bottom toolbar and the undo/redo bar above it, drawn over the canvas as in tldraw's own customer posts on X (`canvasUi.ts`). The logo and caption keep clear of it. It follows the canvas theme.

**Caption.** An optional line, small, medium or large, above or below the logo (`caption.ts`). It shrinks to fit the width, fades in once the animation has finished arriving and fades out as it starts to leave, so it is on screen at the loop point.

**Handwritten text.** The text can also be handwritten: a level line in tldraw's handwriting font (Shantell Sans) in tldraw blue, the logo's colour or black, with a hand-drawn arrow to the logo (`note.ts`). Above, it sits up and to the right of the logo; below, down and to the right; in tall formats it sits directly over or under the logo. The logo stays in the middle of the frame and the note hangs below (or above) it; where room is short the arrow gets shorter, and only then does the logo shrink. Once the logo lands, the text writes itself on from left to right, the arrow draws in, and then the landing marks appear: with handwritten text they are one larger set of three at the logo's corner opposite the text, drawn as three quick strokes one after another, in tldraw yellow (or the logo colour); they stay with the text and fade out with it as the logo leaves. The handwriting is drawn a little lighter than the font's regular weight (a thin edge is pared off every letter), and a long line moves left, or shrinks, so the gap after it matches the gap before the marks. The colours offered (black, tldraw blue, violet, and the logo's colour when it reads) are each drawn in a version with at least 4.5:1 contrast on the canvas, lighter on a dark one (`noteColorOptions`).

The animation code in `src/lib/animations/` is shared by the editor, the export and the lab. `env.ts` turns a video's settings into the layout each animation draws into, and `src/lib/render.ts` draws one frame. Every frame is a pure function of time, so preview, thumbnail and export always match. Each animation's defaults are the values tuned in the lab; a video stores only the settings someone changed, so retuning the defaults reaches every video. Hand-drawn strokes use [perfect-freehand](https://github.com/steveruizok/perfect-freehand), the library behind tldraw's draw tool.

Fonts (Archivo for the app; Shantell Sans for handwriting and handwritten text; IBM Plex Sans for cursor name tags and plain text) are bundled in `src/assets/fonts` under the SIL Open Font License, so exports look the same on every machine.
