import { drawCursor } from '../cursor'
import { clamp, easeInOutCubic, easeOutExpo, lerpVec, progress, seededRandom, spline, type Vec } from '../motion'
import { densify, drawStroke, partialPoints, wobble } from '../strokes'
import { TLDRAW_CURSOR_COLOR, type PaletteName, type Theme } from '../theme'
import { canvasUiLayout } from './canvasUi'
import { OUT_START, TEXT_FADE_OUT, type Beats, type Env, type ParamDef, type Rect } from './kit'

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
// A quick burst of hand-drawn lines as the logo lands: a small, celebratory moment shared by
// every animation. Lines grow out, then fly off and are gone 0.6 s later.
// Normally three lines fan out either side of the logo. With a handwritten note, one larger
// set fans out from the logo's corner opposite the note and stays, so the finished frame is
// balanced as in the user's sketch; it fades out with the note as the logo leaves.

/** How far the marks start from the logo, as a share of the frame's short side. */
const MARK_CLEARANCE = 0.08
/** How long each mark is at full stretch, as a share of the frame's short side. */
const MARK_LENGTH = 0.07
/** The single set opposite a note: closer to the logo's corner, and longer. */
const CORNER_CLEARANCE = 0.035
const CORNER_LENGTH = 0.1
const MARK_GROW = 0.18
const MARK_TOTAL = 0.6
/** tldraw shape colours, by name, so each is drawn in tldraw's light or dark version to suit the canvas. */
const MARK_COLOURS: PaletteName[] = ['blue', 'orange', 'violet', 'green', 'red', 'yellow']
/** The single set opposite a note is one colour, as in the user's sketch. */
const CORNER_COLOUR: PaletteName = 'yellow'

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

/** The single set of marks: three quick strokes, each starting this long after the one before. */
const CORNER_STAGGER = 0.09
const CORNER_GROW = 0.16

/**
 * The single set of marks beside a handwritten note, mark `index` (0 – 2): drawn out one after
 * another once the note is done, then kept, and faded out with the text as the logo starts to
 * leave, so they are all there at the loop point. Null while the logo is away.
 */
export function cornerMarkState(t: number, at: number, index = 0): { head: number; tail: number; alpha: number } | null {
  const from = at + index * CORNER_STAGGER
  if (t >= from) return { head: easeOutExpo(clamp((t - from) / CORNER_GROW)), tail: 0, alpha: 1 }
  if (t >= at) return { head: 0, tail: 0, alpha: 1 }
  if (t < OUT_START) return { head: 1, tail: 0, alpha: 1 }
  if (t < OUT_START + TEXT_FADE_OUT) return { head: 1, tail: 0, alpha: 1 - easeInOutCubic((t - OUT_START) / TEXT_FADE_OUT) }
  return null
}

/** One landing mark at full stretch: a line from `start`, `len` long in direction `dir`, bowed sideways by `bend` × its length. */
export interface LandingMark {
  start: Vec
  dir: Vec
  len: number
  bend: number
  /** The tldraw shape colour it's drawn in (see `markColour`). */
  tone: PaletteName
}

/** A line's colour: its tldraw shape colour in the canvas's light or dark version, or the logo's colour when that's chosen (the lab). */
export function markColour(mark: Pick<LandingMark, 'tone'>, theme: Theme, mode: string, brand: string): string {
  return mode === 'logo' ? brand : theme.palette[mark.tone]
}

/** Where the landing marks go for this layout, at full stretch. */
export function landingMarks(env: Pick<Env, 'W' | 'H' | 'S' | 'rect' | 'seed' | 'note' | 'ui'>): LandingMark[] {
  const r = env.rect
  const S = env.S
  const rand = seededRandom(env.seed + 77)
  const out: LandingMark[] = []

  if (env.note) {
    // The corner opposite the note, fanning outwards from it: from nearly level to nearly
    // upright. Smaller and closer when the frame edge or the toolbar is near. If the toolbar
    // leaves too little room under the logo, the other corner on the same side is used.
    const right = env.note.x > r.x + r.w / 2
    const sx = right ? -1 : 1
    const cornerX = right ? r.x : r.x + r.w
    const bottom = env.ui ? env.H - canvasUiLayout(env.W, env.H).reserve : env.H
    const reach = S * (CORNER_CLEARANCE + CORNER_LENGTH * 1.15)
    const fitFor = (lower: boolean) => {
      const roomX = right ? cornerX : env.W - cornerX
      const roomY = lower ? bottom - (r.y + r.h) : r.y
      // The same 6% side margin as the handwritten note keeps on the other side, so they balance.
      return clamp(Math.min(roomX - S * 0.06, roomY - S * 0.02) / reach, 0.35, 1)
    }
    let lower = env.note.y < r.y + r.h / 2
    if (fitFor(lower) < 0.6 && fitFor(!lower) > fitFor(lower)) lower = !lower
    const fit = fitFor(lower)
    const corner = { x: cornerX, y: lower ? r.y + r.h : r.y }
    const base = Math.atan2(lower ? 1 : -1, sx)
    for (const a of [-0.7, 0, 0.7]) {
      const angle = base + a + (rand() - 0.5) * 0.12
      const dir = { x: Math.cos(angle), y: Math.sin(angle) }
      const start = { x: corner.x + dir.x * S * CORNER_CLEARANCE * fit, y: corner.y + dir.y * S * CORNER_CLEARANCE * fit }
      out.push({ start, dir, len: S * CORNER_LENGTH * fit * (0.85 + 0.3 * rand()), bend: 0.06, tone: CORNER_COLOUR })
    }
    return out
  }

  // Three lines each side, fanning out from the logo's centre. Each starts where its direction
  // leaves a box drawn round the logo with a clear margin, so the marks keep the same distance
  // from the logo all round, corners included, and stay clear of a highlight behind it.
  // A logo that nearly fills the width (a wide wordmark in 9:16) gets smaller, closer marks, so
  // they don't run off the sides of the frame.
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  const room = Math.min(r.x, env.W - r.x - r.w) - S * 0.02
  const fit = clamp(room / (S * (MARK_CLEARANCE + MARK_LENGTH)), 0.35, 1)
  const hw = r.w / 2 + S * MARK_CLEARANCE * fit
  const hh = r.h / 2 + S * MARK_CLEARANCE * fit
  let i = 0
  for (const base of [Math.PI, 0]) {
    for (const a of [-0.55, 0, 0.55]) {
      const angle = base + a + (rand() - 0.5) * 0.1
      const dir = { x: Math.cos(angle), y: Math.sin(angle) }
      const reach = Math.min(hw / Math.max(Math.abs(dir.x), 1e-6), hh / Math.max(Math.abs(dir.y), 1e-6))
      out.push({ start: { x: cx + dir.x * reach, y: cy + dir.y * reach }, dir, len: S * MARK_LENGTH * fit, bend: 0, tone: MARK_COLOURS[i++ % MARK_COLOURS.length] })
    }
  }
  return out
}

export function drawLandingMarks(ctx: CanvasRenderingContext2D, env: Env, t: number, at: number, mode: string) {
  if (mode === 'off') return
  const burst = env.note ? null : landingMarkState(t, at)
  if (!env.note && !burst) return
  const width = env.S * 0.0075
  const marks = landingMarks(env)
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i]
    const state: { head: number; tail: number; alpha?: number } | null = env.note ? cornerMarkState(t, at, i) : burst
    if (!state) continue
    const from = state.tail * m.len
    const to = state.head * m.len
    // Gone once it is shorter than it is wide: the slow end of the ease would otherwise leave
    // a dot on screen.
    if (to - from <= width) continue
    const perp = { x: -m.dir.y, y: m.dir.x }
    const pts: Vec[] = []
    const steps = Math.max(2, Math.ceil((to - from) / (env.S * 0.004)))
    for (let k = 0; k <= steps; k++) {
      const d = from + ((to - from) * k) / steps
      const u = d / m.len
      const off = m.bend * m.len * 4 * u * (1 - u)
      pts.push({ x: m.start.x + m.dir.x * d + perp.x * off, y: m.start.y + m.dir.y * d + perp.y * off })
    }
    ctx.save()
    ctx.globalAlpha *= state.alpha ?? 1
    drawStroke(ctx, pts, { size: width, color: markColour(m, env.theme, mode, env.brand), thinning: 0.3 })
    ctx.restore()
  }
}
