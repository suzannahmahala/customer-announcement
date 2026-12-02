import { drawCursor } from '../cursor'
import { clamp, easeInOutCubic, easeOutExpo, lerpVec, progress, seededRandom, spline, type Vec } from '../motion'
import { densify, drawStroke, partialPoints, wobble } from '../strokes'
import { PALETTE, TLDRAW_CURSOR_COLOR } from '../theme'
import type { Beats, Env, ParamDef, Rect } from './kit'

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

/** Only the stretch of a path between two amounts (0 – 1), as tldraw's eraser trail shrinks from its tail. */
export function pathWindow(path: Vec[], from: number, to: number): Vec[] {
  const head = partialPoints(path, to)
  const tail = partialPoints(path, from)
  return head.slice(Math.max(0, tail.length - 1))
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
  // The trail follows the cursor and shrinks from its tail, as tldraw's eraser does, so it
  // never sits on its own over an empty canvas.
  if (t >= b.outStart && t < b.outEnd + 0.2) {
    const tail = clamp(p - 0.35 + progress(t, b.outEnd, b.outEnd + 0.2) * 0.35)
    const part = pathWindow(path, tail, p)
    if (part.length > 1) drawStroke(ctx, part, { size: env.S * 0.012, color: env.theme.eraser, thinning: 0 })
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

// ── Landing marks ──
// A quick burst of hand-drawn lines either side of the logo as it lands: a small, celebratory
// moment shared by every animation. Lines grow out, then fly off and are gone 0.6 s later.

/** How far the marks start from the logo, as a share of the frame's short side. */
const MARK_CLEARANCE = 0.08
/** How long each mark is at full stretch, as a share of the frame's short side. */
const MARK_LENGTH = 0.07
const MARK_GROW = 0.18
const MARK_TOTAL = 0.6
const MARK_COLOURS = [PALETTE.blue, PALETTE.orange, PALETTE.violet, PALETTE.green, PALETTE.red, PALETTE.yellow]

export const CELEBRATE_PARAM: ParamDef = {
  kind: 'select',
  key: 'celebrate',
  label: 'Landing marks',
  options: [
    { value: 'tldraw', label: 'tldraw colours' },
    { value: 'logo', label: 'Logo colour' },
    { value: 'off', label: 'Off' },
  ],
  default: 'tldraw',
}

/** Where along each mark its tail and head are (0 – 1), or null when no marks are showing. */
export function landingMarkState(t: number, at: number): { head: number; tail: number } | null {
  const local = t - at
  if (local < 0 || local >= MARK_TOTAL) return null
  // Both stages ease out exponentially: each mark shoots out and settles at full length, then
  // its tail shoots after the head and slows as it catches up.
  const head = easeOutExpo(clamp(local / MARK_GROW))
  const tail = easeOutExpo(clamp((local - MARK_GROW) / (MARK_TOTAL - MARK_GROW)))
  return { head, tail }
}

export function drawLandingMarks(ctx: CanvasRenderingContext2D, env: Env, t: number, at: number, mode: string) {
  const state = landingMarkState(t, at)
  if (!state || mode === 'off') return
  const r = env.rect
  const S = env.S
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  // Three lines each side, fanning out from the logo's centre. Each starts where its direction
  // leaves a box drawn round the logo with a clear margin, so the marks keep the same distance
  // from the logo all round, corners included, and stay clear of a highlight behind it.
  // A logo that nearly fills the width (a wide wordmark in 9:16) gets smaller, closer marks, so
  // they don't run off the sides of the frame.
  const room = Math.min(r.x, env.W - r.x - r.w) - S * 0.02
  const fit = clamp(room / (S * (MARK_CLEARANCE + MARK_LENGTH)), 0.35, 1)
  const hw = r.w / 2 + S * MARK_CLEARANCE * fit
  const hh = r.h / 2 + S * MARK_CLEARANCE * fit
  const len = S * MARK_LENGTH * fit
  const width = S * 0.0075
  const spread = [-0.55, 0, 0.55]
  const rand = seededRandom(env.seed + 77)
  let i = 0
  for (const base of [Math.PI, 0]) {
    for (const a of spread) {
      const angle = base + a + (rand() - 0.5) * 0.1
      const dir = { x: Math.cos(angle), y: Math.sin(angle) }
      const reach = Math.min(hw / Math.max(Math.abs(dir.x), 1e-6), hh / Math.max(Math.abs(dir.y), 1e-6))
      const o = { x: cx + dir.x * reach, y: cy + dir.y * reach }
      const from = state.tail * len
      const to = state.head * len
      // Gone once it is shorter than it is wide: the slow end of the ease would otherwise leave
      // a dot on screen.
      if (to - from > width) {
        const pts = densify(
          [
            { x: o.x + dir.x * from, y: o.y + dir.y * from },
            { x: o.x + dir.x * to, y: o.y + dir.y * to },
          ],
          S * 0.004,
        )
        const color = mode === 'logo' ? env.brand : MARK_COLOURS[i % MARK_COLOURS.length]
        drawStroke(ctx, pts, { size: width, color, thinning: 0.3 })
      }
      i++
    }
  }
}
