import { drawCursor } from '../cursor'
import { easeInOutCubic, lerpVec, progress, seededRandom, spline, type Vec } from '../motion'
import { densify, drawStroke, wobble } from '../strokes'
import { TLDRAW_CURSOR_COLOR } from '../theme'
import type { Beats, Env, Rect } from './kit'

/** A zigzag scribble over a rectangle, like tldraw’s eraser trail. */
export function scribble(r: Rect, zigs: number, seed: number): Vec[] {
  const rand = seededRandom(seed)
  const pts: Vec[] = []
  for (let i = 0; i <= zigs; i++) {
    const x = r.x + (r.w * i) / zigs + (rand() - 0.5) * (r.w / zigs) * 0.4
    const y = i % 2 === 0 ? r.y + r.h * (0.1 + rand() * 0.15) : r.y + r.h * (0.75 + rand() * 0.15)
    pts.push({ x, y })
  }
  return wobble(densify(pts, Math.max(r.w, r.h) / 40), Math.min(r.w, r.h) * 0.02, seed)
}

export function padRect(r: Rect, px: number, py = px): Rect {
  return { x: r.x - px, y: r.y - py, w: r.w + px * 2, h: r.h + py * 2 }
}

export function eraserColor(env: Env) {
  return env.theme.eraser
}

export function drawTrail(ctx: CanvasRenderingContext2D, env: Env, path: Vec[], amount: number, alpha = 1) {
  drawStroke(ctx, path, { size: env.S * 0.012, color: env.theme.eraser, alpha, thinning: 0 }, amount)
}

export function offscreenPoint(env: Env, side: 'left' | 'right' | 'top' | 'bottom', along = 0.6): Vec {
  const pad = env.S * 0.12
  switch (side) {
    case 'left':
      return { x: -pad, y: env.H * along }
    case 'right':
      return { x: env.W + pad, y: env.H * along }
    case 'top':
      return { x: env.W * along, y: -pad }
    default:
      return { x: env.W * along, y: env.H + pad }
  }
}

/** Curved move between two points, eased. */
export function travel(from: Vec, to: Vec, p: number, bend = 0.12): Vec {
  const mid = lerpVec(from, to, 0.5)
  const dx = to.x - from.x
  const dy = to.y - from.y
  const ctrl = { x: mid.x - dy * bend, y: mid.y + dx * bend }
  return spline([from, ctrl, to], easeInOutCubic(p))
}

export function cursorSize(env: Env) {
  return env.S * 0.042
}

export function tldrawCursor(ctx: CanvasRenderingContext2D, env: Env, tip: Vec, alpha = 1) {
  drawCursor(ctx, tip, cursorSize(env), TLDRAW_CURSOR_COLOR, 'tldraw', alpha)
}

/**
 * The usual out-animation: a cursor comes in, scribbles the eraser over the
 * logo, and the logo goes. Returns the logo’s opacity and draws the trail and
 * cursor. Call during the out stage and the gap.
 */
export function eraseOut(ctx: CanvasRenderingContext2D, env: Env, t: number, b: Beats, withCursor: boolean): { logoAlpha: number; cursorEnd: Vec } {
  const path = scribble(padRect(env.rect, env.S * 0.02, env.S * 0.01), 7, env.seed + 5)
  const p = progress(t, b.outStart, b.outEnd)
  const erased = t >= b.outEnd
  const logoAlpha = erased ? 0 : 1 - 0.7 * progress(t, b.outStart, b.outStart + 0.15)
  if (t >= b.outStart && t < b.outEnd + 0.35) {
    drawTrail(ctx, env, path, p, 1 - progress(t, b.outEnd, b.outEnd + 0.35))
  }
  const end = path[path.length - 1]
  if (withCursor) {
    const enter = 0.35
    if (t >= b.outStart - enter && t < b.outStart) {
      tldrawCursor(ctx, env, travel(offscreenPoint(env, 'right', 0.8), path[0], progress(t, b.outStart - enter, b.outStart)))
    } else if (t >= b.outStart && t < b.outEnd) {
      const i = Math.min(path.length - 1, Math.floor(p * (path.length - 1)))
      tldrawCursor(ctx, env, path[i])
    }
  }
  return { logoAlpha, cursorEnd: end }
}
