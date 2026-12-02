import { drawCanvasUi } from './canvasUi'
import { captionAlpha, drawCaption, type CaptionMode } from './caption'
import { drawNote, noteFinish, noteState } from './note'
import { drawLandingMarks } from './common'
import type { Env, LabVariant, Params } from './kit'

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
 */
export function drawAnimationFrame(ctx: CanvasRenderingContext2D, env: Env, animation: LabVariant, t: number, p: Params, opts: FrameOptions = {}) {
  ctx.save()
  animation.draw(ctx, env, t, p)
  ctx.restore()
  const settle = animation.settle(env, p)
  // With a handwritten note, the text and arrow come first and the landing marks after them.
  const marksAt = env.note ? noteFinish(settle, [...env.note.text].length) : settle
  if (p.celebrate !== undefined) drawLandingMarks(ctx, env, t, marksAt, String(p.celebrate))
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
