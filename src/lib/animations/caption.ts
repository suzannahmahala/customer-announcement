import { DRAW_FONT, SANS_FONT } from '../assets'
import { clamp, easeInOutCubic } from '../motion'
import { LOOP, OUT_START, TEXT_FADE_OUT, type Caption, type Note, type Rect } from './kit'
import { measureNote, placeNote } from './note'

export type CaptionSize = 'small' | 'medium' | 'large'
export type CaptionMode = 'fade' | 'always'
export type CaptionPosition = 'below' | 'above'
/** Plain: a line of text in the sans. Handwritten: a tilted note in tldraw's handwriting with an arrow to the logo. */
export type CaptionStyle = 'plain' | 'handwritten'
/** The handwritten note's colour: tldraw blue, the logo's colour, or the canvas ink. */
export type NoteColor = 'blue' | 'logo' | 'ink'

/** Text height as a share of the frame's short side, as in the original prototype. */
const CAPTION_SIZES: Record<CaptionSize, number> = { small: 0.034, medium: 0.046, large: 0.06 }
const FONT_WEIGHT = 500

const FADE_IN = 0.5

export function captionFont(size: number) {
  return `${FONT_WEIGHT} ${size}px ${SANS_FONT}`
}

type Measure = (text: string, fontSize: number) => number

/** The caption's font size once shrunk, if needed, to fit 86% of the frame width. 0 for no text. */
export function fitCaptionSize(W: number, H: number, text: string, size: CaptionSize, measure: Measure): number {
  const line = text.trim()
  if (!line) return 0
  const fontSize = Math.min(W, H) * CAPTION_SIZES[size]
  const width = measure(line, fontSize)
  return width > W * 0.86 ? (fontSize * W * 0.86) / width : fontSize
}

/**
 * True when the caption has to shrink below the "small" size to fit this frame, which makes it
 * hard to read on a phone. The editor warns about it rather than letting it pass silently.
 */
export function captionTooSmall(W: number, H: number, text: string, size: CaptionSize, measure: Measure): boolean {
  const fitted = fitCaptionSize(W, H, text, size, measure)
  return fitted > 0 && fitted < Math.min(W, H) * CAPTION_SIZES.small - 0.5
}

/** Written under the logo when "× tldraw" is on. */
export const CREDIT_TEXT = '× tldraw'
/** "× tldraw" font size, and its gap from the logo, as shares of the frame's short side. */
const CREDIT_SIZE = 0.036
const CREDIT_GAP = 0.03
/** Gap between a handwritten note and the logo (or "× tldraw"), with room for the arrow. */
const NOTE_GAP = 0.13

export function creditFont(size: number) {
  return `700 ${size}px ${DRAW_FONT}`
}

export interface TextSpec {
  text: string
  size: CaptionSize
  position: CaptionPosition
  style: CaptionStyle
  /** Colour of a handwritten note. */
  color: string
  /** Write "× tldraw" under the logo. */
  credit: boolean
}

/** Text measurers for the plain caption, the handwritten note and "× tldraw". */
export interface Measures {
  plain: Measure
  hand: Measure
  credit: Measure
}

/**
 * Places the logo with its optional text, centred as one group, top to bottom:
 * - plain text above, the logo, "× tldraw", plain text below;
 * - or a handwritten note above, the logo, "× tldraw", a handwritten note below.
 * Text shrinks to fit the frame width rather than overflow, as in the original prototype.
 * Only the logo shrinks to make room: the group must fit 80% of the frame height, and the
 * space left between two `reserve` strips at the top and bottom (for the tldraw toolbar).
 * The measurers return a line's width at a font size, so this stays free of the DOM.
 */
export function layoutText(
  W: number,
  H: number,
  art: Rect,
  spec: TextSpec,
  measures: Measures,
  reserve = 0,
): { rect: Rect; caption: Caption | null; credit: Caption | null; note: Note | null } {
  const S = Math.min(W, H)
  const line = spec.text.trim()
  const above = spec.position === 'above'
  const plain = line && spec.style === 'plain' ? fitCaptionSize(W, H, line, spec.size, measures.plain) : 0
  const plainGap = plain ? Math.max(plain * 1.2, S * 0.04) : 0
  const hand = line && spec.style === 'handwritten' ? measureNote(W, H, line, spec.size, measures.hand) : null
  const creditSize = spec.credit ? S * CREDIT_SIZE : 0

  // Heights of everything but the logo, then the logo's share of what's left.
  const creditBlock = spec.credit ? S * CREDIT_GAP + creditSize : 0
  const textBlock = plain ? plainGap + plain : hand ? S * NOTE_GAP + hand.height : 0
  const room = Math.min(H * 0.8, H - 2 * reserve) - creditBlock - textBlock
  const k = Math.max(0.1, Math.min(1, room / art.h))
  const w = art.w * k
  const h = art.h * k
  let y = (H - (h + creditBlock + textBlock)) / 2

  let caption: Caption | null = null
  let noteTop = 0
  if (above && plain) {
    caption = { text: line, size: plain, x: W / 2, y }
    y += plain + plainGap
  } else if (above && hand) {
    noteTop = y
    y += hand.height + S * NOTE_GAP
  }
  const rect = { x: art.x + (art.w - w) / 2, y, w, h }
  y += h
  let credit: Caption | null = null
  let creditBox: Rect | null = null
  if (spec.credit) {
    credit = { text: CREDIT_TEXT, size: creditSize, x: rect.x + w / 2, y: y + S * CREDIT_GAP }
    const cw = measures.credit(CREDIT_TEXT, creditSize)
    creditBox = { x: credit.x - cw / 2, y: credit.y, w: cw, h: creditSize }
    y += creditBlock
  }
  if (!above && plain) caption = { text: line, size: plain, x: W / 2, y: y + plainGap }
  else if (!above && hand) noteTop = y + S * NOTE_GAP

  const note = hand
    ? placeNote({ W, S, logo: rect, credit: creditBox, position: spec.position, text: line, size: hand.size, width: hand.width, y: noteTop + hand.height / 2, color: spec.color })
    : null
  return { rect, caption, credit, note }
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

/** Draws a centred line of text: the plain caption, or "× tldraw" with `creditFont`. */
export function drawCaption(ctx: CanvasRenderingContext2D, caption: Caption, color: string, alpha: number, font = captionFont) {
  if (alpha <= 0) return
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = font(caption.size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = color
  ctx.fillText(caption.text, caption.x, caption.y)
  ctx.restore()
}
