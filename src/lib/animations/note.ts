import { DRAW_FONT } from '../assets'
import type { Vec } from '../motion'
import type { CaptionPosition, CaptionSize } from './caption'
import type { Note, Rect } from './kit'

// A handwritten note on the canvas: a line in tldraw's handwriting font, tilted a little, with
// a hand-drawn arrow to the logo. Above, it sits up and to the right of the logo; below, down
// and to the right. Where there is no room to the right (tall formats), it sits over or under
// the logo and the arrow runs from its edge.

/** Font size as a share of the frame's short side. Larger than the plain caption: handwriting reads smaller. */
export const NOTE_SIZES: Record<CaptionSize, number> = { small: 0.05, medium: 0.065, large: 0.08 }
/** Tilt in radians (about 3°), rising to the right. */
export const NOTE_ANGLE = -0.05
/** Half the height of the text's box, as a share of the font size, with room for ascenders and descenders. */
const HALF_HEIGHT = 0.62

export function noteFont(size: number) {
  return `400 ${size}px ${DRAW_FONT}`
}

/** The axis-aligned box round the tilted text. */
export function noteBounds(n: Pick<Note, 'x' | 'y' | 'width' | 'size' | 'angle'>): Rect {
  const hw = n.width / 2
  const hh = n.size * HALF_HEIGHT
  const c = Math.abs(Math.cos(n.angle))
  const s = Math.abs(Math.sin(n.angle))
  const bw = hw * c + hh * s
  const bh = hw * s + hh * c
  return { x: n.x - bw, y: n.y - bh, w: 2 * bw, h: 2 * bh }
}

/** The note's font size and text width, shrunk if needed to fit 86% of the frame width, and the height of its box. */
export function measureNote(W: number, H: number, text: string, size: CaptionSize, measure: (text: string, fontSize: number) => number) {
  const S = Math.min(W, H)
  let fontSize = S * NOTE_SIZES[size]
  let width = measure(text, fontSize)
  if (width > W * 0.86) {
    fontSize = (fontSize * W * 0.86) / width
    width = W * 0.86
  }
  return { size: fontSize, width, height: noteBounds({ x: 0, y: 0, width, size: fontSize, angle: NOTE_ANGLE }).h }
}

/** Points along a quadratic curve. */
function curve(a: Vec, c: Vec, b: Vec, n: number): Vec[] {
  const out: Vec[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    out.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y })
  }
  return out
}

/**
 * Places the note across the frame (its centre `y` is already set by the vertical layout) and
 * draws the arrow from it to the logo. `credit` is the "× tldraw" box, which the arrow keeps
 * clear of when the note is below the logo.
 */
export function placeNote(opts: {
  W: number
  S: number
  logo: Rect
  credit: Rect | null
  position: CaptionPosition
  text: string
  size: number
  width: number
  y: number
  color: string
}): Note {
  const { W, S, logo, credit, text, size, width, y, color } = opts
  const above = opts.position === 'above'
  const avoid = !above && credit ? credit : null
  const margin = 0.06 * S

  // Across: start a little right of the logo's centre (and well clear of "× tldraw" below),
  // then move left as far as needed to stay inside the frame.
  let left = logo.x + logo.w / 2 + 0.06 * S
  if (avoid) left = Math.max(left, avoid.x + avoid.w + 0.16 * S)
  left = Math.max(margin, Math.min(left, W - margin - width))
  const x = left + width / 2
  const angle = NOTE_ANGLE
  const box = noteBounds({ x, y, width, size, angle })

  // Where the arrow may land on the logo: away from its corners, and right of "× tldraw".
  let lo = logo.x + 0.15 * logo.w
  if (avoid) lo = Math.max(lo, avoid.x + avoid.w + 0.04 * S)
  const hi = Math.max(lo, logo.x + 0.85 * logo.w)
  const land = (v: number) => Math.min(hi, Math.max(lo, v))
  const tipY = above ? logo.y - 0.025 * S : logo.y + logo.h + 0.025 * S

  let start: Vec
  let end: Vec
  let ctrl: Vec
  if (left - 0.1 * S >= lo) {
    // From the start of the line: out sideways, then round to the logo.
    start = { x: left - 0.025 * S, y: y - (width / 2) * Math.sin(angle) }
    end = { x: land(left - 0.12 * S), y: tipY }
    ctrl = { x: end.x, y: start.y }
  } else {
    // No room beside the line: from under (or over) it, bowing to the left.
    const sx = Math.max(left + 0.25 * width, lo + 0.05 * S)
    start = { x: sx, y: above ? box.y + box.h + 0.02 * S : box.y - 0.02 * S }
    end = { x: land(sx - 0.05 * S), y: tipY }
    ctrl = { x: (start.x + end.x) / 2 - 0.06 * S, y: (start.y + end.y) / 2 }
  }
  const arrow = curve(start, ctrl, end, 24)

  // Arrowhead: two short strokes back from the tip, either side of the line's direction there.
  let dx = end.x - ctrl.x
  let dy = end.y - ctrl.y
  if (Math.hypot(dx, dy) < 1e-6) {
    dx = end.x - start.x
    dy = end.y - start.y
  }
  const len = Math.hypot(dx, dy) || 1
  const back = { x: -dx / len, y: -dy / len }
  const head = (turn: number): Vec[] => {
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    const d = { x: back.x * c - back.y * s, y: back.x * s + back.y * c }
    return [end, { x: end.x + d.x * 0.035 * S, y: end.y + d.y * 0.035 * S }]
  }
  return { text, size, x, y, width, angle, color, arrow, heads: [head(0.5), head(-0.5)] }
}
