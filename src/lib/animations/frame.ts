import { drawCanvasUi } from './canvasUi'
import { captionAlpha, drawCaption, type CaptionMode } from './caption'
import { drawNote, noteFinish, noteState } from './note'
import { drawLandingMarks } from './common'
import { LOOP, type Env, type LabVariant, type Params, type Rect } from './kit'

/** How much larger the logo grows while it rests after landing: 4% at most. */
export const LOGO_SWELL = 0.04
/** A beat of rest after the landing before the logo starts to grow, and before the loop point after it's back to size, in seconds. */
const SWELL_REST = 0.25
/** A rest shorter than this (seconds) swells proportionally less, so a late landing doesn't twitch. */
const SWELL_FULL = 2

/**
 * The logo's scale while it rests after landing (2 Dec 2026): from a beat after `settle` it
 * grows a little, then settles back to its own size a beat before the loop point, so the last
 * frames match the first exactly. Eased in and out like a breath (sine on both halves: it
 * starts and ends at rest). 1 the rest of the time.
 */
export function logoSwell(t: number, settle: number): number {
  const start = settle + SWELL_REST
  const end = LOOP - SWELL_REST
  const length = end - start
  if (length <= 0 || t <= start || t >= end) return 1
  const amount = LOGO_SWELL * Math.min(1, length / SWELL_FULL)
  return 1 + amount * Math.sin((Math.PI * (t - start)) / length) ** 2
}

/** Scales what is drawn next about the centre of `rect`. */
function scaleAbout(ctx: CanvasRenderingContext2D, rect: Rect, k: number) {
  const cx = rect.x + rect.w / 2
  const cy = rect.y + rect.h / 2
  ctx.translate(cx, cy)
  ctx.scale(k, k)
  ctx.translate(-cx, -cy)
}

export interface FrameOptions {
  /** How the caption behaves; the prototype always fades it in. */
  captionMode?: CaptionMode
  /** Draw the tldraw toolbar over the canvas. */
  canvasUi?: boolean
  /** Let the toolbar show the animation's own tool and button presses (the lab, for now). */
  toolFollowsAnimation?: boolean
}

/**
 * Everything drawn on top of the background for one frame, in order: the animation, its
 * landing marks, the text (plain, or a handwritten note), the toolbar, then
 * anything the animation keeps in front of the toolbar (a cursor pressing its buttons). The prototype's renderer and the lab both use
 * this, so they draw frames the same way.
 * While the logo rests after landing it swells a little (`logoSwell`); the landing marks on its
 * corners move with it, and the text and toolbar stay put.
 */
export function drawAnimationFrame(ctx: CanvasRenderingContext2D, env: Env, animation: LabVariant, t: number, p: Params, opts: FrameOptions = {}) {
  const settle = animation.settle(env, p)
  const swell = logoSwell(t, settle)
  ctx.save()
  if (swell !== 1) scaleAbout(ctx, env.rect, swell)
  animation.draw(ctx, env, t, p)
  ctx.restore()
  // With a handwritten note, the text and arrow come first and the landing marks after them.
  const marksAt = env.note ? noteFinish(settle, [...env.note.text].length) : settle
  if (p.celebrate !== undefined) {
    ctx.save()
    if (swell !== 1) scaleAbout(ctx, env.rect, swell)
    drawLandingMarks(ctx, env, t, marksAt, String(p.celebrate))
    ctx.restore()
  }
  const mode = opts.captionMode ?? 'fade'
  if (env.caption) drawCaption(ctx, env.caption, env.theme.ink, captionAlpha(mode, t, settle))
  if (env.note) drawNote(ctx, env.note, noteState(mode, t, settle, [...env.note.text].length), env.S)
  if (opts.canvasUi) drawCanvasUi(ctx, env.W, env.H, env.theme, opts.toolFollowsAnimation ? animation.ui?.(env, t, p) : undefined)
  if (animation.overlay) {
    ctx.save()
    animation.overlay(ctx, env, t, p)
    ctx.restore()
  }
}
