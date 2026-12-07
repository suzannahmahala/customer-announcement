import { SANS_FONT } from '../assets'
import { clamp, easeInOutCubic, type Vec } from '../motion'
import { LOOP, OUT_START, sizeForLength, TEXT_FADE_OUT, type Caption, type Note, type Rect, type TextSizes } from './kit'
import { canvasUiLayout } from './canvasUi'
import { landingMarks } from './common'
import { arrowFromSide, measureNote, noteBounds, NOTE_SIZE, placeNote } from './note'

export type CaptionMode = 'fade' | 'always'
export type CaptionPosition = 'below' | 'above'
/** Plain: a line of text in the sans. Handwritten: a tilted note in tldraw's handwriting with an arrow to the logo. */
export type CaptionStyle = 'plain' | 'handwritten'
/** The handwritten note's colour: the canvas ink, tldraw blue or violet, or the logo's colour. */
export type NoteColor = 'ink' | 'blue' | 'violet' | 'logo'

/**
 * Text height as a share of the frame's short side: a short line ("Welcome, Acme!") at the
 * largest size, about 28 characters at the old medium, and from about 50 at the smallest.
 * The range is the old small to large (2 Dec 2026: set from the line's length, not chosen).
 */
export const CAPTION_SIZE: TextSizes = { max: 0.06, min: 0.034, short: 0.5 }
const FONT_WEIGHT = 500

const FADE_IN = 0.5

export function captionFont(size: number) {
  return `${FONT_WEIGHT} ${size}px ${SANS_FONT}`
}

type Measure = (text: string, fontSize: number) => number

/** The caption's font size for its length, then shrunk, if needed, to fit 86% of the frame width. 0 for no text. */
export function fitCaptionSize(W: number, H: number, text: string, measure: Measure): number {
  const line = text.trim()
  if (!line) return 0
  const S = Math.min(W, H)
  const fontSize = sizeForLength(measure(line, S * CAPTION_SIZE.max), S, CAPTION_SIZE)
  const width = measure(line, fontSize)
  return width > W * 0.86 ? (fontSize * W * 0.86) / width : fontSize
}

/**
 * True when the caption has to shrink below the smallest size to fit this frame, which makes it
 * hard to read on a phone. The editor warns about it rather than letting it pass silently.
 */
export function captionTooSmall(W: number, H: number, text: string, measure: Measure): boolean {
  const fitted = fitCaptionSize(W, H, text, measure)
  return fitted > 0 && fitted < Math.min(W, H) * CAPTION_SIZE.min - 0.5
}

/** Gap between a handwritten note and the logo, with room for the arrow: 0.1 S where there is room, never under 0.06 S. */
const NOTE_GAP = 0.1
const NOTE_MIN_GAP = 0.06
/**
 * The gap when the arrow has to run from over or under the line (no room beside it, as in
 * tall formats): taller, so the arrow is long enough to read as one. 0.16 S where there is
 * room, never under 0.11 S.
 */
const NOTE_GAP_OVER = 0.16
const NOTE_MIN_GAP_OVER = 0.11

export interface TextSpec {
  text: string
  position: CaptionPosition
  style: CaptionStyle
  /** Colour of a handwritten note. */
  color: string
  /** The video's seed, so a handwritten note can balance the landing marks drawn opposite it. */
  seed?: number
  /**
   * Whether the landing marks (shown in the editor as celebration lines) are drawn. With a
   * handwritten note they balance it from the opposite corner, so the logo stays in the middle
   * of the frame; without them, the logo, arrow and note are centred together. On by default.
   */
  marks?: boolean
  /** The rows that carry the logo's weight (`PreparedLogo.body`); the layout centres these rather than the outline. */
  body?: { top: number; bottom: number }
}

type Layout = { rect: Rect; caption: Caption | null; note: Note | null }

/** The layout moved down by `dy` (up when negative): the logo, the text and the arrow together. */
function moveBy(out: Layout, dy: number): Layout {
  if (!dy) return out
  const move = (p: Vec) => ({ x: p.x, y: p.y + dy })
  return {
    rect: { ...out.rect, y: out.rect.y + dy },
    caption: out.caption && { ...out.caption, y: out.caption.y + dy },
    note: out.note && { ...out.note, y: out.note.y + dy, arrow: out.note.arrow.map(move), heads: [out.note.heads[0].map(move), out.note.heads[1].map(move)] },
  }
}

/** The top and bottom of a handwritten note with its arrow. */
function noteSpan(note: Note): [number, number] {
  const b = noteBounds(note)
  const ys = [...note.arrow, ...note.heads[0], ...note.heads[1]].map((p) => p.y)
  return [Math.min(b.y, ...ys), Math.max(b.y + b.h, ...ys)]
}

/** The top and bottom of the logo, the text and the arrow. */
function extent(out: Layout): { top: number; bottom: number } {
  let top = out.rect.y
  let bottom = out.rect.y + out.rect.h
  if (out.caption) {
    top = Math.min(top, out.caption.y)
    bottom = Math.max(bottom, out.caption.y + out.caption.size)
  }
  if (out.note) {
    const [t, b] = noteSpan(out.note)
    top = Math.min(top, t)
    bottom = Math.max(bottom, b)
  }
  return { top, bottom }
}

/**
 * Moves the layout so the logo's body, not its outline, is what's centred (7 Dec 2026): a thin
 * tail such as a descender otherwise makes the logo look too high. What was centred stays the
 * same: the logo alone when a handwritten note is balanced by the landing marks, otherwise the
 * logo with its text. It stays inside the frame and clear of the toolbar strip.
 */
function centreOnBody(out: Layout, spec: TextSpec, W: number, H: number, reserve: number): Layout {
  const body = spec.body
  if (!body || (body.top <= 0 && body.bottom >= 1)) return out
  const r = out.rect
  const others: [number, number][] = []
  if (out.caption) others.push([out.caption.y, out.caption.y + out.caption.size])
  if (out.note && spec.marks === false) others.push(noteSpan(out.note))
  const middle = (top: number, bottom: number) => (Math.min(top, ...others.map((o) => o[0])) + Math.max(bottom, ...others.map((o) => o[1]))) / 2
  const S = Math.min(W, H)
  const all = extent(out)
  let dy = middle(r.y, r.y + r.h) - middle(r.y + body.top * r.h, r.y + body.bottom * r.h)
  dy = Math.min(dy, H - Math.max(reserve, 0.03 * S) - all.bottom)
  dy = Math.max(dy, 0.03 * S - all.top)
  return moveBy(out, dy)
}

/** Text measurers for the plain caption and the handwritten note. */
export interface Measures {
  plain: Measure
  hand: Measure
}

/**
 * Places the logo with its optional text (see `layoutInFrame`). With the tldraw toolbar shown
 * (`reserve` > 0), everything then moves up to be centred between the top of the frame and the
 * top of the toolbar, so the gap above the content equals the gap below it (7 Dec 2026, from the
 * user's measurement; earlier tries, centring above the whole toolbar strip or raising by a third
 * of it, sat too high). The logo, text, arrow and celebration lines move together, and nothing
 * comes closer to the top edge than 3% of the short side.
 */
export function layoutText(
  W: number,
  H: number,
  art: Rect,
  spec: TextSpec,
  measures: Measures,
  reserve = 0,
): { rect: Rect; caption: Caption | null; note: Note | null } {
  const out = centreOnBody(layoutInFrame(W, H, art, spec, measures, reserve), spec, W, H, reserve)
  if (reserve <= 0) return out
  const S = Math.min(W, H)
  // The highest point of anything drawn: the logo, the text, the arrow, the celebration lines.
  let top = out.rect.y
  if (out.caption) top = Math.min(top, out.caption.y)
  if (out.note) top = Math.min(top, noteBounds(out.note).y, ...[...out.note.arrow, ...out.note.heads[0], ...out.note.heads[1]].map((p) => p.y))
  if (spec.marks !== false) {
    for (const m of landingMarks({ W, H, S, rect: out.rect, seed: spec.seed ?? 0, note: out.note, ui: true })) top = Math.min(top, m.start.y, m.start.y + m.dir.y * m.len)
  }
  const toolbarTop = canvasUiLayout(W, H).toolbar.y
  const lift = Math.max(0, Math.min(H / 2 - toolbarTop / 2, top - 0.03 * S))
  return moveBy(out, -lift)
}

/**
 * Places the logo with its optional text above or below it, centred in the whole frame.
 * Plain text and the logo are centred as one group. A handwritten note leaves the logo in the
 * middle of the frame and hangs below (or above) it, as far off as there is room for; only if
 * even the shortest arrow doesn't fit does the logo shrink, still centred.
 * Text shrinks to fit the frame width rather than overflow, as in the original prototype.
 * Only the logo shrinks to make room: the group must fit 80% of the frame height, and the
 * space left between two `reserve` strips at the top and bottom (for the tldraw toolbar).
 * The measurers return a line's width at a font size, so this stays free of the DOM.
 */
function layoutInFrame(
  W: number,
  H: number,
  art: Rect,
  spec: TextSpec,
  measures: Measures,
  reserve = 0,
): { rect: Rect; caption: Caption | null; note: Note | null } {
  const S = Math.min(W, H)
  const line = spec.text.trim()
  const above = spec.position === 'above'
  const plain = line && spec.style === 'plain' ? fitCaptionSize(W, H, line, measures.plain) : 0
  const plainGap = plain ? Math.max(plain * 1.2, S * 0.04) : 0
  const hand = line && spec.style === 'handwritten' ? measureNote(W, H, line, measures.hand) : null

  if (hand) {
    // How far from the frame's middle the note may reach: to 10% from the edge, and clear of
    // the toolbar strip. The same both ways, so above and below match.
    const reach = Math.min(H * 0.9, H - reserve) - H / 2
    const room = reach - art.h / 2 - hand.height
    const fit = (most: number, least: number) => {
      const gap = Math.max(S * least, Math.min(S * most, room))
      const k = Math.max(0.1, Math.min(1, (2 * (reach - gap - hand.height)) / art.h))
      const w = art.w * k
      const h = art.h * k
      return { gap, w, h, rect: { x: (W - w) / 2, y: (H - h) / 2, w, h } }
    }
    let fitted = fit(NOTE_GAP, NOTE_MIN_GAP)
    const fromSide = arrowFromSide(W, S, fitted.rect, hand.width)
    if (!fromSide) fitted = fit(NOTE_GAP_OVER, NOTE_MIN_GAP_OVER)
    const { gap, w, h, rect } = fitted
    const noteY = (height: number) => (above ? rect.y - gap - height / 2 : rect.y + h + gap + height / 2)
    const base = { W, S, logo: rect, position: spec.position, text: line, color: spec.color }
    let note = placeNote({ ...base, size: hand.size, width: hand.width, y: noteY(hand.height) })

    // Without landing marks nothing balances the note, so the logo, arrow and note are centred
    // together, as plain text and the logo are. They stay inside the frame and clear of the
    // toolbar strips: centring only evens out the space either side.
    if (spec.marks === false) {
      const points = [...note.arrow, ...note.heads[0], ...note.heads[1]]
      const box = noteBounds(note)
      const left = Math.min(rect.x, box.x, ...points.map((p) => p.x))
      const right = Math.max(rect.x + w, box.x + box.w, ...points.map((p) => p.x))
      const top = Math.min(rect.y, box.y, ...points.map((p) => p.y))
      const bottom = Math.max(rect.y + h, box.y + box.h, ...points.map((p) => p.y))
      const dx = W / 2 - (left + right) / 2
      const dy = H / 2 - (top + bottom) / 2
      const move = (p: Vec) => ({ x: p.x + dx, y: p.y + dy })
      return {
        rect: { ...rect, x: rect.x + dx, y: rect.y + dy },
        caption: null,
        note: { ...note, x: note.x + dx, y: note.y + dy, arrow: note.arrow.map(move), heads: [note.heads[0].map(move), note.heads[1].map(move)] },
      }
    }

    // Balance: the gap after the end of the text should be no smaller than the gap before the
    // landing marks on the other side. A long line moves left (its arrow with it) until they
    // match; if that would leave no room for the arrow, the text shrinks instead.
    const centre = rect.x + w / 2
    const marks = landingMarks({ W, H, S, rect, seed: spec.seed ?? 0, note, ui: reserve > 0 })
    if (note.x > centre && marks.length) {
      const end = W - Math.min(...marks.flatMap((m) => [m.start.x, m.start.x + m.dir.x * m.len]))
      const box = noteBounds(note)
      const extra = (box.w - note.width) / 2
      if (box.x + box.w > end + 0.5) {
        let size = hand.size
        let width = hand.width
        const minLeft = Math.max(rect.x + 0.15 * w + 0.14 * S, centre - width / 2 + 0.01 * S)
        let left = end - extra - width
        if (left < minLeft) {
          // Never larger than it was (a long line may already be below the minimum to fit the frame).
          const k = Math.min(1, Math.max((S * NOTE_SIZE.min * 0.8) / size, (end - extra - minLeft) / width))
          size *= k
          width *= k
          left = end - extra - width
        }
        const balanced = placeNote({ ...base, size, width, y: noteY(hand.height * (size / hand.size)), left })
        // Keep it only if the note is still on the same side, so the marks stay opposite it, and
        // an arrow that ran from beside the line still can (the gap was set for that arrow).
        if (balanced.x > centre && (!fromSide || arrowFromSide(W, S, rect, width, left))) note = balanced
      }
    }
    return { rect, caption: null, note }
  }

  // Plain text: the height of the text and its gap, then the logo's share of what's left.
  const textBlock = plain ? plainGap + plain : 0
  const room = Math.min(H * 0.8, H - 2 * reserve) - textBlock
  const k = Math.max(0.1, Math.min(1, room / art.h))
  const w = art.w * k
  const h = art.h * k
  let y = (H - (h + textBlock)) / 2

  let caption: Caption | null = null
  if (above && plain) {
    caption = { text: line, size: plain, x: W / 2, y }
    y += plain + plainGap
  }
  const rect = { x: art.x + (art.w - w) / 2, y, w, h }
  y += h
  if (!above && plain) caption = { text: line, size: plain, x: W / 2, y: y + plainGap }
  return { rect, caption, note: null }
}

/** A measurer for text in a given font, using a canvas. For use in the browser. */
export function measureWith(font: (size: number) => string): Measure {
  return (text, fontSize) => {
    measureCtx ??= document.createElement('canvas').getContext('2d')!
    measureCtx.font = font(fontSize)
    return measureCtx.measureText(text).width
  }
}
let measureCtx: CanvasRenderingContext2D | null = null

/** Measures text in the caption font with a canvas. For use in the browser. */
export const measureCaption: Measure = measureWith(captionFont)

/**
 * How visible the text is at time t.
 * `always`: on screen the whole loop.
 * `fade`: fades in once the logo has arrived (`settle`), holds across the loop point,
 * and fades out as the logo starts to leave, so the first and last frames match.
 */
export function captionAlpha(mode: CaptionMode, t: number, settle: number): number {
  if (mode === 'always') return 1
  const inAt = Math.min(settle, LOOP - FADE_IN)
  if (t < OUT_START) return 1
  if (t < OUT_START + TEXT_FADE_OUT) return 1 - easeInOutCubic((t - OUT_START) / TEXT_FADE_OUT)
  if (t < inAt) return 0
  return easeInOutCubic(clamp((t - inAt) / FADE_IN))
}

export function drawCaption(ctx: CanvasRenderingContext2D, caption: Caption, color: string, alpha: number) {
  if (alpha <= 0) return
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = captionFont(caption.size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = color
  ctx.fillText(caption.text, caption.x, caption.y)
  ctx.restore()
}
