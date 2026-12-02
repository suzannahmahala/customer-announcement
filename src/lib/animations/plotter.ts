import { clamp, easeInCubic, easeInOutCubic, easeInOutSine, progress, seededRandom, type Vec } from '../motion'
import { densify, drawStroke, pointAlong, strokePath, wobble } from '../strokes'
import { CELEBRATE_PARAM, tldrawCursor } from './common'
import { beats, contours, drawLogo, drawPolylines, hatchSegments, memo, polyline, sampleGrid, stageAt, totalLength, type Env, type LabVariant, type Params, type Polyline } from './kit'

function inkColor(env: Env, p: Params): string {
  if (p.ink === 'logo') return env.brand
  if (p.ink === 'blue') return env.theme.palette.blue
  if (p.ink === 'red') return env.theme.palette.red
  return env.theme.ink
}

function plotPaths(env: Env, p: Params): { lines: Polyline[]; outlineLength: number } {
  const spacing = env.S * Number(p.spacing) * 0.01
  const angle = (Number(p.angle) * Math.PI) / 180
  const outline = p.contour ? contours(env) : []
  const hatch = hatchSegments(env, spacing, angle)
  const cross = p.cross ? hatchSegments(env, spacing * 1.4, angle + Math.PI / 2) : []
  return { lines: [...outline, ...hatch, ...cross], outlineLength: totalLength(outline) }
}

function drawTravel(ctx: CanvasRenderingContext2D, env: Env, lines: Polyline[], budget: number, color: string) {
  // Pen-up moves between lines, drawn faint and dashed.
  let used = 0
  ctx.save()
  ctx.strokeStyle = color
  ctx.globalAlpha *= 0.22
  ctx.lineWidth = Math.max(1, env.S * 0.0012)
  ctx.setLineDash([env.S * 0.004, env.S * 0.006])
  ctx.beginPath()
  for (let i = 1; i < lines.length; i++) {
    used += lines[i - 1].length
    if (used > budget) break
    const a = lines[i - 1].points[lines[i - 1].points.length - 1]
    const b = lines[i].points[0]
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
  }
  ctx.stroke()
  ctx.restore()
}

function drawPenHead(ctx: CanvasRenderingContext2D, env: Env, at: Vec, color: string) {
  const r = env.S * 0.009
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1.2, env.S * 0.0016)
  ctx.beginPath()
  ctx.arc(at.x, at.y, r, 0, Math.PI * 2)
  ctx.moveTo(at.x - r * 2, at.y)
  ctx.lineTo(at.x - r * 1.3, at.y)
  ctx.moveTo(at.x + r * 1.3, at.y)
  ctx.lineTo(at.x + r * 2, at.y)
  ctx.moveTo(at.x, at.y - r * 2)
  ctx.lineTo(at.x, at.y - r * 1.3)
  ctx.moveTo(at.x, at.y + r * 1.3)
  ctx.lineTo(at.x, at.y + r * 2)
  ctx.stroke()
  ctx.restore()
}

// ── Sketchy style ──
// The same outline-then-shading order as the plotter, drawn loosely by hand: outlines drift
// and overshoot where they close, and every stroke has its own weight. The shading is the
// scribble from tldraw's customer posts on X (below), cut off at the logo's outline so it
// stays inside the drawn outline. Looseness 0 is nearly precise. (2 Dec 2026: the separate
// Scribble style was merged into this one.)

interface Stroke {
  points: Vec[]
  length: number
  size: number
  /** Shading, which is cut off at the logo's outline. */
  shading: boolean
}

/** The logo's shape as a path, to cut the shading off at its outline. */
function shapeClip(env: Env): Path2D {
  return memo(env, 'sketchClip', () => {
    const path = new Path2D()
    for (const c of contours(env)) {
      c.points.forEach((pt, i) => (i === 0 ? path.moveTo(pt.x, pt.y) : path.lineTo(pt.x, pt.y)))
      path.closePath()
    }
    return path
  })
}

function sketchStrokes(env: Env, p: Params): { strokes: Stroke[]; outlineLength: number } {
  const key = `sketch:${p.contour}:${p.looseness}:${p.pen}`
  return memo(env, key, () => {
    const S = env.S
    const L = Number(p.looseness)
    const base = S * Number(p.pen) * 0.01
    const rand = seededRandom(env.seed + 303)

    const outline: Stroke[] = []
    if (p.contour) {
      contours(env).forEach((c, i) => {
        let pts = densify(c.points, S * 0.006)
        const first = pts[0]
        const last = pts[pts.length - 1]
        const closed = Math.hypot(first.x - last.x, first.y - last.y) < S * 0.01
        // Carry on past the start, as a hand closing a shape does.
        if (closed && L > 0) pts = [...pts, ...pts.slice(1, Math.max(2, Math.round(pts.length * (0.04 + 0.1 * L * rand()))))]
        const points = wobble(pts, S * 0.005 * L, env.seed + i * 7)
        outline.push({ points, length: polyline(points).length, size: base * 1.5 * (0.85 + 0.3 * rand()), shading: false })
      })
    }
    return { strokes: [...outline, ...scribbleStrokes(env, p)], outlineLength: outline.reduce((n, s) => n + s.length, 0) }
  })
}

// ── The sketch's scribbled shading ──
// After tldraw's customer posts on X: each separate shape of the logo (each letter, each part
// of a mark) is filled in turn, left to right, by a pen zigzagging back and forth in close,
// parallel "\\" lines, so it reads as a dark, textured fill. The line ends run just past the
// edge, as a pen's do, and are cut off at the logo's outline.

/**
 * Orders hatch runs shape by shape and joins them into strokes. `runs` come line by line
 * across the whole logo; `shapeOf` says which separate shape a point is in. Shapes are filled
 * left to right; within one, the pen stays down from one line to the next when the next run
 * starts close by, and lifts between two runs on the same line (either side of a hole).
 */
export function scribbleFromRuns(runs: Polyline[], shapeOf: (p: Vec) => number, opts: { S: number; spacing: number; size: number }): Stroke[] {
  const groups = new Map<number, Polyline[]>()
  for (const run of runs) {
    const a = run.points[0]
    const b = run.points[run.points.length - 1]
    const key = shapeOf({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    const list = groups.get(key)
    if (list) list.push(run)
    else groups.set(key, [run])
  }
  const left = (list: Polyline[]) => Math.min(...list.flatMap((r) => r.points.map((q) => q.x)))
  const ordered = [...groups.values()].sort((a, b) => left(a) - left(b))

  const strokes: Stroke[] = []
  const finish = (pts: Vec[] | null) => {
    if (!pts || pts.length < 2) return
    const points = densify(pts, opts.S * 0.004)
    strokes.push({ points, length: polyline(points).length, size: opts.size, shading: true })
  }
  for (const list of ordered) {
    let current: Vec[] | null = null
    for (const run of list) {
      const a = run.points[0]
      const b = run.points[run.points.length - 1]
      const prev = current ? current[current.length - 1] : null
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
      // How far the next run is from the last across the lines: about one spacing apart.
      const across = prev ? Math.abs(((a.x - prev.x) * -(b.y - a.y) + (a.y - prev.y) * (b.x - a.x)) / len) : 0
      if (current && prev && across > opts.spacing * 0.5 && Math.hypot(a.x - prev.x, a.y - prev.y) < opts.spacing * 2.6) current.push(a, b)
      else {
        finish(current)
        current = [a, b]
      }
    }
    finish(current)
  }
  return strokes
}

/** Which separate shape of the logo each cell of its sampling grid belongs to (0 for none). */
function shapeLabels(env: Env, cols: number): { grid: ReturnType<typeof sampleGrid>; labels: Int32Array } {
  return memo(env, `shapeLabels:${cols}`, () => {
    const grid = sampleGrid(env, cols)
    const { rows } = grid
    const labels = new Int32Array(cols * rows)
    let next = 0
    const stack: number[] = []
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] || grid.alpha[i] <= 0.5) continue
      labels[i] = ++next
      stack.push(i)
      while (stack.length) {
        const j = stack.pop()!
        const x = j % cols
        const y = (j - x) / cols
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
          const k = ny * cols + nx
          if (!labels[k] && grid.alpha[k] > 0.5) {
            labels[k] = next
            stack.push(k)
          }
        }
      }
    }
    return { grid, labels }
  })
}

/** The scribble for this logo: close "\\" hatching, shape by shape. */
export function scribbleStrokes(env: Env, p: Params): Stroke[] {
  return memo(env, `scribble:${p.pen}`, () => {
    const r = env.rect
    const S = env.S
    // Close lines, about two-thirds ink and one-third gap, as in tldraw's posts.
    const spacing = clamp(r.h * 0.05, S * 0.006, S * 0.014)
    const size = spacing * 0.85 * (Number(p.pen) / 0.32)
    const runs = hatchSegments(env, spacing, Math.PI / 4)
    const { grid, labels } = shapeLabels(env, 400)
    const shapeOf = (q: Vec) => {
      const u = Math.floor(((q.x - r.x) / r.w) * grid.cols)
      const v = Math.floor(((q.y - r.y) / r.h) * grid.rows)
      return u < 0 || v < 0 || u >= grid.cols || v >= grid.rows ? 0 : labels[v * grid.cols + u]
    }
    return scribbleFromRuns(runs, shapeOf, { S, spacing, size })
  })
}

/** How much thinner each line gets towards its ends: the outline tapers like a pen stroke, the close shading barely. */
const OUTLINE_THINNING = 0.6
const SHADING_THINNING = 0.15

/** Finished strokes are drawn from a shape made once; only the stroke being drawn is rebuilt each frame. */
function drawSketch(ctx: CanvasRenderingContext2D, env: Env, p: Params, strokes: Stroke[], budget: number, color: string): Vec | null {
  const shapes = memo(env, `sketchShapes:${p.contour}:${p.looseness}:${p.pen}`, () => [] as (Path2D | null)[])
  let remaining = budget
  let pen: Vec | null = null
  let clipped = false
  ctx.save()
  ctx.fillStyle = color
  for (let i = 0; i < strokes.length && remaining > 0; i++) {
    const s = strokes[i]
    // The shading comes after the outlines; from there on, cut everything off at the outline.
    const thinning = s.shading ? SHADING_THINNING : OUTLINE_THINNING
    if (s.shading && !clipped) {
      ctx.clip(shapeClip(env), 'evenodd')
      clipped = true
    }
    if (remaining >= s.length) {
      if (shapes[i] === undefined) shapes[i] = strokePath(s.points, s.size, thinning)
      const shape = shapes[i]
      if (shape) ctx.fill(shape)
      remaining -= s.length
      pen = s.points[s.points.length - 1]
    } else {
      const amount = remaining / s.length
      drawStroke(ctx, s.points, { size: s.size, color, thinning }, amount)
      pen = pointAlong(s.points, amount)
      remaining = 0
    }
  }
  ctx.restore()
  return pen
}

type PlotStyle = 'sketchy' | 'precise'

/** The style to draw: Precise, or Sketchy for anything else (including videos saved with the old Scribble style). */
export function plotStyle(p: Params): PlotStyle {
  return p.style === 'precise' ? 'precise' : 'sketchy'
}

/**
 * "Plot time" sets the pen speed for the outline, as if the whole drawing ran at that speed.
 * The fill then runs `fillSpeed` times faster on average, eased in and out if chosen.
 */
function timing(env: Env, p: Params) {
  const style = plotStyle(p)
  const sketch = style === 'sketchy' ? sketchStrokes(env, p) : null
  const { lines, outlineLength } = sketch ? { lines: [] as Polyline[], outlineLength: sketch.outlineLength } : plotPaths(env, p)
  const total = sketch ? sketch.strokes.reduce((n, s) => n + s.length, 0) : totalLength(lines)
  const resolveTime = p.resolve ? 0.5 : 0
  const plotTime = Number(p.inLength) - resolveTime
  const outlineTime = total > 0 ? (plotTime * outlineLength) / total : 0
  const fillTime = (plotTime - outlineTime) / Number(p.fillSpeed)
  const b = beats(outlineTime + fillTime + resolveTime, 0.7)
  const plotEnd = b.inEnd - resolveTime
  // Scale both phases if the loop's 7.2 s cap shortened the plot.
  const squeeze = (plotEnd - b.inStart) / (outlineTime + fillTime)
  const fillStart = b.inStart + outlineTime * squeeze
  return { style, lines, sketch, outlineLength, total, resolveTime, b, plotEnd, fillStart }
}

/** A pen plotter outlines the logo, hatches the fill, and the paper feeds away. */
export const plotter: LabVariant = {
  id: 'plotter',
  title: 'Plotter',
  description:
    'The logo is drawn loosely by hand, outlines first, then each part is scribbled in with close diagonal lines, as in tldraw\'s customer posts on X, before the real logo fades in over the sketch. Also available: a precise pen-plotter style. The paper feeds out to loop.',
  inspiration: 'Pen plotters and early computer art: Vera Molnár, Frieder Nake, AxiDraw drawings',
  params: [
    { kind: 'select', key: 'style', label: 'Style', options: [{ value: 'sketchy', label: 'Sketchy' }, { value: 'precise', label: 'Precise (plotter)' }], default: 'sketchy' },
    { kind: 'range', key: 'looseness', label: 'Looseness (sketchy)', min: 0, max: 1, step: 0.05, default: 0.6 },
    { kind: 'range', key: 'inLength', label: 'Plot time (s)', min: 2, max: 5.2, step: 0.1, default: 4 },
    { kind: 'range', key: 'fillSpeed', label: 'Fill speed (× outline)', min: 1, max: 3, step: 0.05, default: 1.75 },
    { kind: 'toggle', key: 'fillEase', label: 'Ease the fill in and out', default: true },
    { kind: 'range', key: 'spacing', label: 'Hatch spacing', min: 0.3, max: 1.6, step: 0.05, default: 0.7 },
    { kind: 'range', key: 'angle', label: 'Hatch angle', min: 0, max: 180, step: 5, default: 45 },
    { kind: 'range', key: 'pen', label: 'Pen width', min: 0.08, max: 0.6, step: 0.01, default: 0.32 },
    { kind: 'select', key: 'ink', label: 'Ink', options: [{ value: 'ink', label: 'Black' }, { value: 'logo', label: 'Logo colour' }, { value: 'blue', label: 'Blue' }, { value: 'red', label: 'Red' }], default: 'ink' },
    { kind: 'toggle', key: 'contour', label: 'Outline first', default: true },
    { kind: 'toggle', key: 'cross', label: 'Cross-hatch', default: false },
    // Off since 2 Dec 2026 at the user's request: Precise is just the pen's own lines. Still in the lab.
    { kind: 'toggle', key: 'travel', label: 'Show pen-up moves', default: false },
    { kind: 'toggle', key: 'resolve', label: 'Resolve to real logo', default: true },
    CELEBRATE_PARAM,
  ],
  settle(env, p) {
    return timing(env, p).b.inEnd
  },
  ui(env, t, p) {
    const { b, plotEnd } = timing(env, p)
    return { tool: t >= b.inStart && t < plotEnd ? 'draw' : 'select' }
  },
  draw(ctx, env, t, p) {
    const { style, lines, sketch, outlineLength, total, b, plotEnd, fillStart } = timing(env, p)
    const { stage, p: sp } = stageAt(t, b)
    const color = inkColor(env, p)
    const pen = env.S * Number(p.pen) * 0.01
    const resolveOn = Boolean(p.resolve)
    const drawAll = (budget: number) => (sketch ? drawSketch(ctx, env, p, sketch.strokes, budget, color) : drawPolylines(ctx, lines, budget, pen, color))

    const finished = (alphaPlot: number, alphaLogo: number) => {
      if (alphaPlot > 0) {
        ctx.save()
        ctx.globalAlpha *= alphaPlot
        drawAll(total)
        ctx.restore()
      }
      drawLogo(ctx, env, alphaLogo)
    }

    if (stage === 'hold') {
      finished(resolveOn ? 0 : 1, resolveOn ? 1 : 0)
      return
    }
    if (stage === 'out') {
      // The paper feeds out of the top of the frame.
      const shift = easeInCubic(sp) * (env.rect.y + env.rect.h + env.S * 0.1)
      ctx.save()
      ctx.translate(0, -shift)
      finished(resolveOn ? 0 : 1, resolveOn ? 1 : 0)
      ctx.restore()
      return
    }
    if (stage === 'gap') return

    let budget: number
    if (t < fillStart) {
      budget = outlineLength * progress(t, b.inStart, fillStart)
    } else {
      const f = progress(t, fillStart, plotEnd)
      budget = outlineLength + (total - outlineLength) * (p.fillEase ? easeInOutSine(f) : f)
    }
    if (t < plotEnd) {
      if (p.travel && !sketch) drawTravel(ctx, env, lines, budget, color)
      const at = drawAll(budget)
      if (at) {
        // The sketch has tldraw's cursor at the pen, the plotter its pen head.
        if (style === 'sketchy') tldrawCursor(ctx, env, at)
        else drawPenHead(ctx, env, at, color)
      }
    } else {
      // The real logo fades in exactly over the drawing as the drawing fades out.
      const k = easeInOutCubic(progress(t, plotEnd, b.inEnd))
      finished(resolveOn ? 1 - k : 1, resolveOn ? k : 0)
    }
  },
}
