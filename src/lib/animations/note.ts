import { DRAW_FONT } from '../assets'
import { contrastRatio, hexToRgb } from '../color'
import { PALETTE, type Theme } from '../theme'
import { clamp, easeInOutCubic, easeInOutSine, easeOutCubic, type Vec } from '../motion'
import { densify, drawStroke } from '../strokes'
import type { CaptionMode, CaptionPosition, NoteColor } from './caption'
import { LOOP, OUT_START, sizeForLength, TEXT_FADE_OUT, type Note, type Rect, type TextSizes } from './kit'

// A handwritten note on the canvas: a line in tldraw's handwriting font with a hand-drawn
// arrow to the logo, as in the user's sketch (2 Dec 2026). Above, it sits up and to the right of the logo; below, down
// and to the right. Where there is no room to the right (tall formats), it sits over or under
// the logo and the arrow runs from its edge.

/**
 * Font size as a share of the frame's short side, set from the line's length as for the plain
 * caption (see CAPTION_SIZE). A little larger than the plain caption: handwriting reads smaller.
 */
export const NOTE_SIZE: TextSizes = { max: 0.075, min: 0.048, short: 0.6 }
/** Tilt in radians. Level, as in the user's sketch; kept so a tilt can be tried again. */
export const NOTE_ANGLE = 0
/** Half the height of the text's box, as a share of the font size, with room for ascenders and descenders. */
const HALF_HEIGHT = 0.62

/** Text contrast every handwriting colour must reach against the canvas (WCAG AA). */
const READABLE = 4.5

/** The readable versions of the fixed colours: tldraw's own on light, their lighter versions on dark. */
function fixedColors(theme: Theme): Record<'ink' | 'blue' | 'violet', string> {
  const dark = theme.name === 'dark'
  return { ink: theme.ink, blue: dark ? PALETTE['light-blue'] : PALETTE.blue, violet: dark ? PALETTE['light-violet'] : PALETTE.violet }
}

/** The first of the logo's colours that reads on the canvas, if any. */
function readableBrandColor(theme: Theme, brandColors: string[]): string | null {
  const background = hexToRgb(theme.background)
  return brandColors.find((c) => contrastRatio(hexToRgb(c), background) >= READABLE) ?? null
}

/** Whether two colours are far enough apart to offer both. */
function distinct(a: string, b: string) {
  const [x, y] = [hexToRgb(a), hexToRgb(b)]
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) > 60
}

/**
 * The colours to offer for handwritten text on this canvas, each in its readable version: the
 * ink, tldraw's blue and violet (lighter on a dark canvas, where the darker ones are hard to
 * read), and the first of the logo's colours with at least 4.5:1 contrast, only when it isn't
 * the same as one of the others (a black wordmark on a light canvas is already the ink).
 */
export function noteColorOptions(theme: Theme, brandColors: string[]): { id: NoteColor; color: string }[] {
  const fixed = fixedColors(theme)
  const options: { id: NoteColor; color: string }[] = [
    { id: 'ink', color: fixed.ink },
    { id: 'blue', color: fixed.blue },
    { id: 'violet', color: fixed.violet },
  ]
  const brand = readableBrandColor(theme, brandColors)
  if (brand && options.every((o) => distinct(o.color, brand))) options.push({ id: 'logo', color: brand })
  return options
}

/**
 * The colour actually used for a choice on this canvas, as one of the offered dots. The logo's
 * colour, when it isn't offered as its own dot, becomes the dot it matches (a black wordmark
 * is the ink), or blue when it doesn't read on the canvas. The dots and the video always agree.
 */
export function effectiveNoteColor(choice: NoteColor, theme: Theme, brandColors: string[]): NoteColor {
  const options = noteColorOptions(theme, brandColors)
  if (options.some((o) => o.id === choice)) return choice
  if (choice === 'logo') {
    const brand = readableBrandColor(theme, brandColors)
    const match = brand ? options.find((o) => !distinct(o.color, brand)) : undefined
    if (match) return match.id
  }
  return 'blue'
}

/** The note's colour on this canvas: the readable version of the choice, as `effectiveNoteColor` decides it. */
export function noteColor(choice: NoteColor, theme: Theme, brandColors: string[]): string {
  const id = effectiveNoteColor(choice, theme, brandColors)
  return noteColorOptions(theme, brandColors).find((o) => o.id === id)!.color
}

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

/** The note's font size for its length and its text width, shrunk if needed to fit 86% of the frame width, and the height of its box. */
export function measureNote(W: number, H: number, text: string, measure: (text: string, fontSize: number) => number) {
  const S = Math.min(W, H)
  let fontSize = sizeForLength(measure(text, S * NOTE_SIZE.max), S, NOTE_SIZE)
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
 * Where the line starts across the frame: as given, or near the logo's right-hand end; then
 * moved left as far as needed to stay inside the frame.
 */
function noteLeft(W: number, S: number, logo: Rect, width: number, left?: number) {
  const margin = 0.06 * S
  const wanted = left ?? Math.max(logo.x + logo.w / 2 + 0.06 * S, logo.x + 0.85 * logo.w)
  return Math.max(margin, Math.min(wanted, W - margin - width))
}

/**
 * True when the arrow can run from beside the start of the line round to the logo. Otherwise
 * (the line is too wide to start clear of the logo, as in tall formats) it runs from over or
 * under the line, and the layout leaves a taller gap for it.
 */
export function arrowFromSide(W: number, S: number, logo: Rect, width: number, left?: number): boolean {
  // Half a pixel's leeway: the layout may place the line exactly at the limit.
  return noteLeft(W, S, logo, width, left) - 0.14 * S >= logo.x + 0.15 * logo.w - 0.5
}

/**
 * Places the note across the frame (its centre `y` is already set by the vertical layout) and
 * draws the arrow from it to the logo.
 */
export function placeNote(opts: {
  W: number
  S: number
  logo: Rect
  position: CaptionPosition
  text: string
  size: number
  width: number
  y: number
  color: string
  /** Where the text starts, if the layout has decided; otherwise near the logo's right-hand end. */
  left?: number
}): Note {
  const { W, S, logo, text, size, width, y, color } = opts
  const above = opts.position === 'above'
  const left = noteLeft(W, S, logo, width, opts.left)
  const x = left + width / 2
  const angle = NOTE_ANGLE
  const box = noteBounds({ x, y, width, size, angle })

  // Where the arrow may land on the logo: away from its corners.
  const lo = logo.x + 0.15 * logo.w
  const hi = logo.x + 0.85 * logo.w
  const land = (v: number) => Math.min(hi, Math.max(lo, v))
  const tipY = above ? logo.y - 0.025 * S : logo.y + logo.h + 0.025 * S

  let start: Vec
  let end: Vec
  let ctrl: Vec
  if (arrowFromSide(W, S, logo, width, opts.left)) {
    // From the start of the line: out sideways, then sweeping round to the logo, arriving a
    // little from the right, as a hand draws it.
    start = { x: left - 0.025 * S, y: y - (width / 2) * Math.sin(angle) }
    end = { x: land(left - 0.2 * S), y: tipY }
    ctrl = { x: Math.min(start.x, end.x + 0.04 * S), y: start.y }
  } else {
    // No room beside the line: from over (or under) its first part, out on a slant towards
    // the logo and curving to meet it head-on. The layout leaves a taller gap for this.
    const sx = Math.min(left + 0.85 * width, Math.max(left + 0.15 * width, lo + 0.09 * S))
    start = { x: sx, y: above ? box.y + box.h + 0.02 * S : box.y - 0.02 * S }
    end = { x: land(sx - 0.09 * S), y: tipY }
    ctrl = { x: end.x, y: (start.y + end.y) / 2 }
  }
  const arrow = curve(start, ctrl, end, 24)
  // The head is never more than about a third of the shaft, so a short arrow still reads as one.
  let shaft = 0
  for (let i = 1; i < arrow.length; i++) shaft += Math.hypot(arrow[i].x - arrow[i - 1].x, arrow[i].y - arrow[i - 1].y)
  const headLength = Math.min(0.05 * S, shaft * 0.36)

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
    return [end, { x: end.x + d.x * headLength, y: end.y + d.y * headLength }]
  }
  return { text, size, x, y, width, angle, color, arrow, heads: [head(0.5), head(-0.5)] }
}

/** How long the text takes to write on: longer lines take longer, within limits. */
function writeTime(chars: number) {
  return clamp(0.35 + 0.045 * chars, 0.5, 1.1)
}
const ARROW_TIME = 0.35
/** Room left after the note for the landing marks to draw before the loop ends. */
const MARKS_ROOM = 0.45

/** When the note's latest possible start is earlier than the landing, it starts early. */
function noteStart(settle: number, chars: number) {
  return Math.min(settle, LOOP - writeTime(chars) - ARROW_TIME - MARKS_ROOM)
}

/** When the arrow has finished drawing: the landing marks come after it. */
export function noteFinish(settle: number, chars: number) {
  return noteStart(settle, chars) + writeTime(chars) + ARROW_TIME
}

/**
 * How much of the note shows at time t (each 0 – 1).
 * `fade`: once the logo has landed (`settle`), the text writes itself on from left to right,
 * then the arrow draws in (then the landing marks, see `noteFinish`). It is all there across
 * the loop point, and fades out as the logo starts to leave, so the first and last frames
 * match. A note that would not finish in time before the loop ends starts early instead.
 * `always`: fully drawn the whole loop.
 */
export function noteState(mode: CaptionMode, t: number, settle: number, chars: number): { alpha: number; write: number; arrow: number } {
  if (mode === 'always') return { alpha: 1, write: 1, arrow: 1 }
  const wt = writeTime(chars)
  const start = noteStart(settle, chars)
  if (t >= start) {
    return {
      alpha: 1,
      write: easeInOutSine(clamp((t - start) / wt)),
      arrow: easeOutCubic(clamp((t - start - wt) / ARROW_TIME)),
    }
  }
  if (t < OUT_START) return { alpha: 1, write: 1, arrow: 1 }
  if (t < OUT_START + TEXT_FADE_OUT) return { alpha: 1 - easeInOutCubic((t - OUT_START) / TEXT_FADE_OUT), write: 1, arrow: 1 }
  return { alpha: 0, write: 0, arrow: 0 }
}

/**
 * How much lighter than the font's regular weight the note is drawn: an edge this share of the
 * font size wide is pared off every letter (half of it each side of a stem). The bundled
 * handwriting font comes only in regular and bold.
 */
const NOTE_THINNING = 0.022

/** The note's text, drawn once and pared to the lighter weight, with its offset from the text's centre. */
const textImages = new WeakMap<Note, { canvas: HTMLCanvasElement; dx: number; dy: number }>()
function noteImage(note: Note) {
  let img = textImages.get(note)
  if (img) return img
  const pad = Math.ceil(note.size * 0.5)
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(note.width + 2 * pad)
  canvas.height = Math.ceil(note.size * 2)
  const g = canvas.getContext('2d')!
  g.font = noteFont(note.size)
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillStyle = note.color
  g.fillText(note.text, pad, canvas.height / 2)
  g.globalCompositeOperation = 'destination-out'
  g.lineWidth = note.size * NOTE_THINNING
  g.lineJoin = 'round'
  g.strokeText(note.text, pad, canvas.height / 2)
  img = { canvas, dx: -note.width / 2 - pad, dy: -canvas.height / 2 }
  textImages.set(note, img)
  return img
}

let revealCanvas: HTMLCanvasElement | null = null

/** Draws the note as far as `state` says: the text revealed from the left with a soft edge, then the arrow. */
export function drawNote(ctx: CanvasRenderingContext2D, note: Note, state: { alpha: number; write: number; arrow: number }, S: number) {
  if (state.alpha <= 0 || state.write <= 0) return
  ctx.save()
  ctx.globalAlpha *= state.alpha

  const img = noteImage(note)
  let source = img.canvas
  if (state.write < 1) {
    // Solid up to just behind the reveal point, fading to nothing at it. Masking the pixels
    // (not colouring the text) also hides colour emoji until the writing reaches them.
    revealCanvas ??= document.createElement('canvas')
    const r = revealCanvas
    if (r.width !== source.width || r.height !== source.height) {
      r.width = source.width
      r.height = source.height
    }
    const g = r.getContext('2d')!
    g.globalCompositeOperation = 'source-over'
    g.clearRect(0, 0, r.width, r.height)
    g.drawImage(source, 0, 0)
    const edge = note.size * 0.6
    const x0 = -img.dx - note.width / 2
    const reveal = x0 + state.write * (note.width + edge)
    const mask = g.createLinearGradient(reveal - edge, 0, reveal, 0)
    mask.addColorStop(0, 'rgba(0,0,0,1)')
    mask.addColorStop(1, 'rgba(0,0,0,0)')
    g.globalCompositeOperation = 'destination-in'
    g.fillStyle = mask
    g.fillRect(0, 0, r.width, r.height)
    source = r
  }
  ctx.save()
  ctx.translate(note.x, note.y)
  ctx.rotate(note.angle)
  ctx.drawImage(source, img.dx, img.dy)
  ctx.restore()

  if (state.arrow > 0) {
    const size = S * 0.0075
    drawStroke(ctx, note.arrow, { size, color: note.color, thinning: 0.3 }, state.arrow)
    // The head grows out from the tip as the shaft arrives.
    const head = clamp((state.arrow - 0.85) / 0.15)
    if (head > 0) for (const h of note.heads) drawStroke(ctx, densify(h, size), { size, color: note.color, thinning: 0.3 }, head)
  }
  ctx.restore()
}
