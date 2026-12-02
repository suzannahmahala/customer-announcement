# "× tldraw" and handwritten text - design

Approved 2 Dec 2026. Lab only for now, on the `four-animations` branch.

## Intent

Marketing should be able to:

- put "× tldraw" under a customer's logo again (taken out on 1 Dec "for now");
- show the optional text as a handwritten note on the canvas, with an arrow pointing at the logo, in the spirit of the user's sketch ("Welcome!" in blue, top right, curved arrow down to the logo) but much easier to read.

Both make the end frame feel more like a tldraw canvas and more celebratory without making it busier.

## Goals

- **"× tldraw" on/off.** Written in Shantell Sans Bold (tldraw's own handwriting font, already bundled) in the canvas ink, small and centred under the logo, as in the sketch. It fades in when the logo lands, like the text does now.
- **Text style: Plain or Handwritten.** Plain is unchanged.
- **Handwritten text:**
  - Shantell Sans Regular, tilted a few degrees.
  - Colour: tldraw blue (default), the logo colour, or the canvas ink.
  - "Above" puts the note above and to the right of the logo, with a hand-drawn curved arrow down to the logo's top edge. "Below" puts it below and to the right, with the arrow curving up to the logo's bottom edge.
  - In tall formats, where there is no room to the right, the note sits directly above or below and the arrow runs from its edge.
  - The logo shrinks if the group would not fit, as it does for plain text now.
- **Animation:** once the logo lands, the handwritten text writes itself on from left to right with a soft edge, then the arrow draws in and its head appears. Both fade out as the logo starts to leave at 1 s. The note is fully shown at frame 0 and frame 240, so the loop stays seamless.
- **Both on:** the logo, then "× tldraw", then plain text below that. A handwritten note keeps to its own place, and its arrow stays clear of "× tldraw".
- The existing text controls (size S/M/L, above/below, fades in/always on) apply to both styles.

## Non-goals

- No changes to the prototype editor's controls on this branch. The settings live in the shared settings model with defaults that leave existing videos unchanged, so the editor can pick them up in the UI pass.
- No handwriting simulation stroke by stroke: the font is what keeps it legible.
- The tldraw logo image is not used for "× tldraw": the sketch writes it by hand.

## Approaches considered

1. **Shantell Sans for the text, drawn arrow (chosen).** Legible, matches tldraw's own drawn text, already bundled, and cheap to render. The write-on effect is a soft-edged reveal, not real pen strokes.
2. **Real stroke-by-stroke handwriting** (glyph centre lines drawn with the pen). Truer writing motion, but needs single-line fonts or stroke data, and is far less legible at the sizes needed. Rejected: the user asked for "a lot more legible".
3. **"× tldraw" as the old lockup** (tldraw logo image beside the customer's logo). The code still exists, but the sketch shows "× tldraw" written by hand under the logo. Not used.

## Constraints

- Frame 0 must equal frame 240 for every combination (checked by `/check.html`).
- Nothing may leave the frame or overlap the tldraw toolbar when it is shown.
- British English in all copy; no em dashes.

## Left to the builder

Exact sizes, gaps, tilt, write-on speed and arrow shape, within the look above. These are pinned in the plan.
