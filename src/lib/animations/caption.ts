import { SANS_FONT } from '../assets'
import { clamp, easeInOutCubic } from '../motion'
import { LOOP, type Caption, type Rect } from './kit'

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

/** When the logo starts to leave. Every animation begins its way out at 1 s. */
const OUT_START = 1
const FADE_OUT = 0.3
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

/**
 * Places the logo and an optional line of text above or below it, centred as one group.
 * The text shrinks to fit the frame width rather than overflow, as in the original prototype,
 * and the logo shrinks if the group would be taller than 80% of the frame, or than the space
 * left between two `reserve` strips at the top and bottom.
 * `measure` returns a line's width at a font size, so this stays free of the DOM.
 */
export function layoutWithCaption(
  W: number,
  H: number,
  art: Rect,
  text: string,
  size: CaptionSize,
  position: CaptionPosition,
  measure: Measure,
  reserve = 0,
): { rect: Rect; caption: Caption | null } {
  const line = text.trim()
  if (!line) return { rect: art, caption: null }
  const S = Math.min(W, H)
  const fontSize = fitCaptionSize(W, H, line, size, measure)
  const gap = Math.max(fontSize * 1.2, S * 0.04)
  // `reserve` keeps a strip clear at the top and bottom (for the tldraw toolbar).
  const room = Math.min(H * 0.8, H - 2 * reserve) - gap - fontSize
  const k = Math.min(1, room / art.h)
  const w = art.w * k
  const h = art.h * k
  const top = (H - (h + gap + fontSize)) / 2
  const above = position === 'above'
  return {
    rect: { x: art.x + (art.w - w) / 2, y: above ? top + fontSize + gap : top, w, h },
    caption: { text: line, size: fontSize, x: W / 2, y: above ? top : top + h + gap },
  }
}

/** Measures text in the caption font with a canvas. For use in the browser. */
export function measureCaption(text: string, fontSize: number): number {
  measureCtx ??= document.createElement('canvas').getContext('2d')!
  measureCtx.font = captionFont(fontSize)
  return measureCtx.measureText(text).width
}
let measureCtx: CanvasRenderingContext2D | null = null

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
  if (t < OUT_START + FADE_OUT) return 1 - easeInOutCubic((t - OUT_START) / FADE_OUT)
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
