import type { PreparedLogo } from '../logo'
import type { CanvasUiState } from './canvasUi'
import { clamp, progress, type Vec } from '../motion'
import type { Theme } from '../theme'

/**
 * Shared toolkit for the loop lab. Each animation is a pure function of time,
 * so any frame can be drawn on its own and the loop can be checked exactly.
 */

export const LOOP = 8
/** When every animation starts taking its logo away; any text fades out over `TEXT_FADE_OUT` from here. */
export const OUT_START = 1
export const TEXT_FADE_OUT = 0.3

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** A text style's sizes, as shares of the frame's short side S. */
export interface TextSizes {
  /** Font size for a short line. */
  max: number
  /** Font size for the longest lines. */
  min: number
  /** How wide a line may be at `max` before it starts to get smaller. */
  short: number
}

/**
 * Font size for a line of text that suits its length: a short line at the largest size, and
 * longer lines smaller by the square root of how much longer they are (twice as long is about
 * 70% of the size), never under the smallest. Long lines still come out wider than short ones,
 * but not by as much as their length. `widthAtMax` is the line's width at the largest size.
 */
export function sizeForLength(widthAtMax: number, S: number, sizes: TextSizes): number {
  const share = widthAtMax / S
  const k = share <= sizes.short ? 1 : Math.sqrt(sizes.short / share)
  return S * Math.max(sizes.min, sizes.max * k)
}

export type ParamValue = number | string | boolean

export type ParamDef =
  | { kind: 'range'; key: string; label: string; min: number; max: number; step: number; default: number }
  | { kind: 'select'; key: string; label: string; options: { value: string; label: string }[]; default: string }
  | { kind: 'toggle'; key: string; label: string; default: boolean }

export type Params = Record<string, ParamValue>

/** An optional line of text centred under or over the logo. Drawn by the frame, not the animations. */
export interface Caption {
  text: string
  /** Font size in frame pixels. */
  size: number
  /** Centre of the line. */
  x: number
  /** Top of the line. */
  y: number
}

/** Handwritten text with an arrow to the logo, like a note on a tldraw canvas. */
export interface Note {
  text: string
  /** Font size in frame pixels. */
  size: number
  /** Centre of the text. */
  x: number
  y: number
  /** Width of the text at `size`. */
  width: number
  /** Tilt, in radians. */
  angle: number
  color: string
  /** The arrow's shaft, from the note to the logo. */
  arrow: Vec[]
  /** The two strokes of the arrowhead, each from the tip outwards. */
  heads: [Vec[], Vec[]]
}

export interface Env {
  W: number
  H: number
  /** Short side of the frame. */
  S: number
  logo: PreparedLogo
  /** Where the finished logo sits. */
  rect: Rect
  theme: Theme
  /** Main colour of the logo, or the theme’s ink for black/white logos. */
  brand: string
  name: string
  seed: number
  /** Per-environment cache for expensive set-up (paths, grids). */
  cache: Map<string, unknown>
  caption?: Caption | null
  /** Handwritten text with an arrow to the logo, instead of a plain caption. */
  note?: Note | null
  /** The tldraw toolbar is shown, so an animation can use it (for example, click delete). */
  ui?: boolean
}

export interface LabVariant {
  id: string
  title: string
  description: string
  inspiration: string
  params: ParamDef[]
  draw(ctx: CanvasRenderingContext2D, env: Env, t: number, p: Params): void
  /** When the finished logo is fully in place, in seconds. Text can fade in from here. */
  settle(env: Env, p: Params): number
  /** What the toolbar shows at time t: the active tool and any button being pressed. */
  ui?(env: Env, t: number, p: Params): CanvasUiState
  /** Drawn after the toolbar: a cursor that has to stay in front of it (to press its buttons). */
  overlay?(ctx: CanvasRenderingContext2D, env: Env, t: number, p: Params): void
}

export function defaults(v: LabVariant): Params {
  return Object.fromEntries(v.params.map((d) => [d.key, d.default]))
}

export function memo<T>(env: Env, key: string, make: () => T): T {
  if (!env.cache.has(key)) env.cache.set(key, make())
  return env.cache.get(key) as T
}

/**
 * The beats of a loop. The finished logo holds from `inEnd` round to `outStart`
 * (across the loop point), so frame 0 is always the finished logo.
 */
export interface Beats {
  outStart: number
  outEnd: number
  inStart: number
  inEnd: number
}

export type Stage = 'hold' | 'out' | 'gap' | 'in'

export function stageAt(t: number, b: Beats): { stage: Stage; p: number } {
  if (t < b.outStart || t >= b.inEnd) return { stage: 'hold', p: 1 }
  if (t < b.outEnd) return { stage: 'out', p: progress(t, b.outStart, b.outEnd) }
  if (t < b.inStart) return { stage: 'gap', p: 0 }
  return { stage: 'in', p: progress(t, b.inStart, b.inEnd) }
}

/** Standard beats, with the in-animation’s length adjustable. */
export function beats(inLength = 4, outLength = 0.8, gap = 0.3): Beats {
  const outStart = 1
  const outEnd = outStart + outLength
  const inStart = outEnd + gap
  const inEnd = Math.min(LOOP - 0.8, inStart + inLength)
  return { outStart, outEnd, inStart, inEnd }
}

export function placeLogo(W: number, H: number, logo: { width: number; height: number }, size: number): Rect {
  const S = Math.min(W, H)
  const aspect = logo.width / logo.height
  const k = 0.36 * size
  let w = Math.sqrt(k * S * (k * S) * aspect)
  let h = w / aspect
  const maxW = W * 0.78
  const maxH = H * 0.5
  if (w > maxW) {
    w = maxW
    h = w / aspect
  }
  if (h > maxH) {
    h = maxH
    w = h * aspect
  }
  return { x: (W - w) / 2, y: (H - h) / 2, w, h }
}

export function drawLogo(ctx: CanvasRenderingContext2D, env: Env, alpha = 1, rect: Rect = env.rect) {
  if (alpha <= 0) return
  ctx.save()
  ctx.globalAlpha *= clamp(alpha)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(env.logo.image, rect.x, rect.y, rect.w, rect.h)
  ctx.restore()
}

// ── Sampling the logo ──

export interface Grid {
  cols: number
  rows: number
  /** 0 – 1 coverage per cell. */
  alpha: Float32Array
  /** Average colour per cell, unpremultiplied, as [r, g, b]. */
  color: Uint8ClampedArray
}

/** The logo sampled into a cols × rows grid (rows follow the logo’s aspect). */
export function sampleGrid(env: Env, cols: number): Grid {
  return memo(env, `grid:${cols}`, () => {
    const rows = Math.max(1, Math.round((cols * env.logo.height) / env.logo.width))
    const c = document.createElement('canvas')
    c.width = cols
    c.height = rows
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.imageSmoothingQuality = 'high'
    g.drawImage(env.logo.image, 0, 0, cols, rows)
    const data = g.getImageData(0, 0, cols, rows).data
    const alpha = new Float32Array(cols * rows)
    const color = new Uint8ClampedArray(cols * rows * 3)
    // getImageData returns unpremultiplied colour, so it can be used as is.
    for (let i = 0; i < cols * rows; i++) {
      alpha[i] = data[i * 4 + 3] / 255
      color[i * 3] = data[i * 4]
      color[i * 3 + 1] = data[i * 4 + 1]
      color[i * 3 + 2] = data[i * 4 + 2]
    }
    return { cols, rows, alpha, color }
  })
}

/** Coverage at a point in canvas coordinates, from a fine grid. */
export function coverageAt(env: Env, grid: Grid, x: number, y: number): number {
  const r = env.rect
  const u = (x - r.x) / r.w
  const v = (y - r.y) / r.h
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return 0
  return grid.alpha[Math.floor(v * grid.rows) * grid.cols + Math.floor(u * grid.cols)]
}

/** Bayer 8×8 ordered-dither threshold for a cell, 0 – 1. */
export function bayer(x: number, y: number): number {
  let v = 0
  for (let bit = 0; bit < 3; bit++) {
    const xb = (x >> bit) & 1
    const yb = (y >> bit) & 1
    v |= ((xb ^ yb) << (5 - bit * 2)) | (yb << (4 - bit * 2))
  }
  return v / 64
}

// ── Paths for line-based animations ──

export interface Polyline {
  points: Vec[]
  length: number
}

export function polyline(points: Vec[]): Polyline {
  let length = 0
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
  return { points, length }
}

/**
 * Parallel hatch lines across the logo at `angle`, cut to where the logo is,
 * ordered back and forth like a plotter would draw them.
 */
export function hatchSegments(env: Env, spacing: number, angle: number): Polyline[] {
  return memo(env, `hatch:${spacing.toFixed(2)}:${angle.toFixed(3)}`, () => {
    const grid = sampleGrid(env, 400)
    const r = env.rect
    const cx = r.x + r.w / 2
    const cy = r.y + r.h / 2
    const dir = { x: Math.cos(angle), y: Math.sin(angle) }
    const nrm = { x: -dir.y, y: dir.x }
    const half = Math.hypot(r.w, r.h) / 2
    const step = Math.max(1, spacing / 3)
    const out: Polyline[] = []
    let line = 0
    for (let d = -half; d <= half; d += spacing, line++) {
      const runs: Vec[][] = []
      let run: Vec[] | null = null
      for (let s = -half; s <= half; s += step) {
        const x = cx + nrm.x * d + dir.x * s
        const y = cy + nrm.y * d + dir.y * s
        const inside = coverageAt(env, grid, x, y) > 0.5
        if (inside) {
          if (!run) run = [{ x, y }]
          else if (run.length === 1) run.push({ x, y })
          else run[1] = { x, y }
        } else if (run) {
          if (run.length === 1) run.push(run[0])
          runs.push(run)
          run = null
        }
      }
      if (run) {
        if (run.length === 1) run.push(run[0])
        runs.push(run)
      }
      const ordered = line % 2 === 0 ? runs : runs.reverse().map((rr) => [rr[1], rr[0]])
      for (const rr of ordered) out.push(polyline(rr))
    }
    return out
  })
}

/** Outlines of the logo (marching squares on a fine grid), in canvas coordinates. */
export function contours(env: Env, cols = 260): Polyline[] {
  return memo(env, `contours:${cols}`, () => {
    const g = sampleGrid(env, cols)
    const { rows } = g
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= cols || y >= rows ? 0 : g.alpha[y * cols + x])
    const T = 0.5
    const r = env.rect
    const sx = r.w / cols
    const sy = r.h / rows
    const key = (p: Vec) => `${Math.round(p.x * 100)},${Math.round(p.y * 100)}`
    const segs: [Vec, Vec][] = []
    const lerpEdge = (x0: number, y0: number, v0: number, x1: number, y1: number, v1: number): Vec => {
      const f = v1 === v0 ? 0.5 : (T - v0) / (v1 - v0)
      return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f }
    }
    for (let y = -1; y < rows; y++) {
      for (let x = -1; x < cols; x++) {
        const a = at(x, y)
        const b = at(x + 1, y)
        const c = at(x + 1, y + 1)
        const d = at(x, y + 1)
        const idx = (a > T ? 8 : 0) | (b > T ? 4 : 0) | (c > T ? 2 : 0) | (d > T ? 1 : 0)
        if (idx === 0 || idx === 15) continue
        const top = lerpEdge(x, y, a, x + 1, y, b)
        const right = lerpEdge(x + 1, y, b, x + 1, y + 1, c)
        const bottom = lerpEdge(x, y + 1, d, x + 1, y + 1, c)
        const left = lerpEdge(x, y, a, x, y + 1, d)
        const add = (p: Vec, q: Vec) => segs.push([p, q])
        switch (idx) {
          case 1: case 14: add(left, bottom); break
          case 2: case 13: add(bottom, right); break
          case 3: case 12: add(left, right); break
          case 4: case 11: add(top, right); break
          case 5: add(left, top); add(bottom, right); break
          case 6: case 9: add(top, bottom); break
          case 7: case 8: add(left, top); break
          case 10: add(top, right); add(left, bottom); break
        }
      }
    }
    // Stitch segments into polylines.
    const byEnd = new Map<string, number[]>()
    segs.forEach(([p, q], i) => {
      for (const k of [key(p), key(q)]) {
        const list = byEnd.get(k)
        if (list) list.push(i)
        else byEnd.set(k, [i])
      }
    })
    const used = new Uint8Array(segs.length)
    const lines: Polyline[] = []
    for (let i = 0; i < segs.length; i++) {
      if (used[i]) continue
      used[i] = 1
      const pts: Vec[] = [segs[i][0], segs[i][1]]
      for (const forward of [true, false]) {
        for (;;) {
          const end = forward ? pts[pts.length - 1] : pts[0]
          const next = (byEnd.get(key(end)) ?? []).find((j) => !used[j])
          if (next === undefined) break
          used[next] = 1
          const [p, q] = segs[next]
          const other = key(p) === key(end) ? q : p
          if (forward) pts.push(other)
          else pts.unshift(other)
        }
      }
      if (pts.length < 4) continue
      // Simplify a little and map to canvas coordinates.
      const mapped: Vec[] = []
      for (const p of pts) {
        const m = { x: r.x + p.x * sx + sx / 2, y: r.y + p.y * sy + sy / 2 }
        const last = mapped[mapped.length - 1]
        if (!last || Math.hypot(m.x - last.x, m.y - last.y) > Math.min(sx, sy) * 0.8) mapped.push(m)
      }
      lines.push(polyline(mapped))
    }
    // Longest outlines first, as a plotter would usually draw them.
    return lines.sort((a, b) => b.length - a.length)
  })
}

/** Draws polylines up to a total drawn length; returns the pen position. */
export function drawPolylines(
  ctx: CanvasRenderingContext2D,
  lines: Polyline[],
  budget: number,
  width: number,
  color: string,
): Vec | null {
  let remaining = budget
  let pen: Vec | null = null
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (const line of lines) {
    if (remaining <= 0) break
    const pts = line.points
    ctx.moveTo(pts[0].x, pts[0].y)
    pen = pts[0]
    for (let i = 1; i < pts.length; i++) {
      const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
      if (seg >= remaining) {
        const f = seg > 0 ? remaining / seg : 0
        pen = { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f }
        ctx.lineTo(pen.x, pen.y)
        remaining = 0
        break
      }
      ctx.lineTo(pts[i].x, pts[i].y)
      pen = pts[i]
      remaining -= seg
    }
  }
  ctx.stroke()
  ctx.restore()
  return pen
}

export function totalLength(lines: Polyline[]): number {
  return lines.reduce((s, l) => s + l.length, 0)
}

let maskCanvas: HTMLCanvasElement | null = null

/**
 * Runs `paint` on an offscreen layer the size of the logo, cuts it to the
 * logo’s shape, and draws it. Used for hatching, highlighter reveals and so on.
 */
export function drawMasked(ctx: CanvasRenderingContext2D, env: Env, paint: (m: CanvasRenderingContext2D) => void, alpha = 1, mode: 'inside' | 'reveal' = 'inside') {
  if (alpha <= 0) return
  const r = env.rect
  const scale = Math.max(1, ctx.getTransform().a)
  const w = Math.max(1, Math.ceil(r.w * scale))
  const h = Math.max(1, Math.ceil(r.h * scale))
  maskCanvas ??= document.createElement('canvas')
  if (maskCanvas.width !== w || maskCanvas.height !== h) {
    maskCanvas.width = w
    maskCanvas.height = h
  }
  const m = maskCanvas.getContext('2d')!
  m.setTransform(1, 0, 0, 1, 0, 0)
  m.globalCompositeOperation = 'source-over'
  m.globalAlpha = 1
  m.clearRect(0, 0, w, h)
  m.setTransform(scale, 0, 0, scale, -r.x * scale, -r.y * scale)
  paint(m)
  m.setTransform(1, 0, 0, 1, 0, 0)
  // 'inside': keep the painted marks where the logo is.
  // 'reveal': keep the logo where the marks are.
  m.globalCompositeOperation = mode === 'inside' ? 'destination-in' : 'source-in'
  m.drawImage(env.logo.image, 0, 0, w, h)
  m.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.drawImage(maskCanvas, r.x, r.y, r.w, r.h)
  ctx.restore()
}
