import { clamp, easeInCubic, easeInOutCubic, easeInOutSine, easeOutCubic, progress, seededRandom, type Vec } from '../motion'
import { densify, drawStroke, pointAlong, strokePath, wobble } from '../strokes'
import { PALETTE } from '../theme'
import { CELEBRATE_PARAM, tldrawCursor } from './common'
import { beats, contours, drawLogo, drawPolylines, hatchSegments, memo, polyline, stageAt, totalLength, type Env, type LabVariant, type Params, type Polyline } from './kit'

function inkColor(env: Env, p: Params): string {
  if (p.ink === 'logo') return env.brand
  if (p.ink === 'blue') return PALETTE.blue
  if (p.ink === 'red') return PALETTE.red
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
// and overshoot where they close, the shading zigzags from row to row without lifting the pen,
// and every stroke has its own weight. The shading stays inside the logo's outline: its ends
// land loosely around the edge and anything past the edge is cut off. Looseness 0 is nearly
// precise.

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
  const key = `sketch:${p.spacing}:${p.angle}:${p.contour}:${p.cross}:${p.looseness}:${p.pen}`
  return memo(env, key, () => {
    const S = env.S
    const L = Number(p.looseness)
    const base = S * Number(p.pen) * 0.01
    const rand = seededRandom(env.seed + 303)
    const spacing = S * Number(p.spacing) * 0.01
    const angle = (Number(p.angle) * Math.PI) / 180
    const make = (points: Vec[], size: number, shading = false): Stroke => ({ points, length: polyline(points).length, size, shading })

    const outline: Stroke[] = []
    if (p.contour) {
      contours(env).forEach((c, i) => {
        let pts = densify(c.points, S * 0.006)
        const first = pts[0]
        const last = pts[pts.length - 1]
        const closed = Math.hypot(first.x - last.x, first.y - last.y) < S * 0.01
        // Carry on past the start, as a hand closing a shape does.
        if (closed && L > 0) pts = [...pts, ...pts.slice(1, Math.max(2, Math.round(pts.length * (0.04 + 0.1 * L * rand()))))]
        outline.push(make(wobble(pts, S * 0.005 * L, env.seed + i * 7), base * 1.5 * (0.85 + 0.3 * rand())))
      })
    }

    const shading: Stroke[] = []
    const runs = [...hatchSegments(env, spacing, angle), ...(p.cross ? hatchSegments(env, spacing * 1.4, angle + Math.PI / 2) : [])]
    let current: Vec[] | null = null
    const finish = () => {
      if (current && current.length > 1) {
        const pts = wobble(densify(current, S * 0.008), S * 0.002 * L, env.seed + shading.length * 13)
        shading.push(make(pts, base * 1.3 * (0.8 + 0.4 * rand()), true))
      }
      current = null
    }
    for (const run of runs) {
      const a = run.points[0]
      const b = run.points[run.points.length - 1]
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
      const perp = { x: -dir.y, y: dir.x }
      // Each end lands loosely around the edge: a little short of it, or a little past it,
      // where the outline cuts it off.
      const over = () => S * 0.008 * L * (rand() * 1.5 - 0.5)
      const jit = () => spacing * 0.35 * L * (rand() - 0.5)
      const o1 = over()
      const o2 = over()
      const j1 = jit()
      const j2 = jit()
      const start = { x: a.x - dir.x * o1 + perp.x * j1, y: a.y - dir.y * o1 + perp.y * j1 }
      const end = { x: b.x + dir.x * o2 + perp.x * j2, y: b.y + dir.y * o2 + perp.y * j2 }
      const prev: Vec | undefined = current ? (current as Vec[])[(current as Vec[]).length - 1] : undefined
      // Keep the pen down across to the next row when it starts close by: a zigzag scribble.
      // Never along the same row, which would draw across the gap between two letters.
      const nextRow = prev ? Math.abs((start.x - prev.x) * perp.x + (start.y - prev.y) * perp.y) > spacing * 0.5 : false
      if (current && prev && nextRow && Math.hypot(prev.x - start.x, prev.y - start.y) < spacing * 2.6) (current as Vec[]).push(start, end)
      else {
        finish()
        current = [start, end]
      }
    }
    finish()
    return { strokes: [...outline, ...shading], outlineLength: outline.reduce((n, s) => n + s.length, 0) }
  })
}

// ── Scribble style, as on X ──
// tldraw's customer posts on X since March 2026 scribble the logo onto the canvas with a thick
// pen, then crossfade to the real logo. Here: one continuous line sweeping left to right in
// close diagonal strokes that all lean the same way ("/"), cut to the logo's outline so the
// edges are crisp, with the real logo crossfading in at the end.

/** The scribble, as strokes of a few zigzags each, so finished ones can be drawn from a cached shape. */
export function scribbleStrokes(env: Env, p: Params): Stroke[] {
  return memo(env, `scribble:${p.looseness}:${p.pen}`, () => {
    const r = env.rect
    const S = env.S
    const L = Number(p.looseness)
    const rand = seededRandom(env.seed + 404)
    const pad = Math.min(r.h * 0.12, S * 0.02)
    // Gap between neighbouring strokes: thick strokes, about a tenth of the logo's height, as
    // on X. The pen is a little narrower than the gap, so the fill is nearly solid, with thin
    // streaks between the strokes.
    const gap = clamp(r.h * 0.1, S * 0.01, S * 0.03)
    const size = gap * 0.92 * (Number(p.pen) / 0.32)
    // How far right each stroke's top is of its bottom.
    const lean = r.h * 0.45
    const top = r.y - pad
    const bottom = r.y + r.h + pad
    const x0 = r.x - pad - lean
    const steps = Math.ceil((r.w + 2 * pad + lean) / gap) + 1
    const zig: Vec[] = []
    for (let i = 0; i <= steps; i++) {
      // Up to the right, then back down to the left, one gap further on: every stroke is "/".
      const x = x0 + i * gap + (rand() - 0.5) * gap * 0.6 * (0.3 + L)
      const y = i % 2 === 0 ? bottom - rand() * pad * 0.6 : top + rand() * pad * 0.6
      zig.push({ x: i % 2 === 0 ? x : x + lean, y })
    }
    const strokes: Stroke[] = []
    const per = 6
    for (let i = 0; i < zig.length - 1; i += per) {
      const pts = densify(zig.slice(i, Math.min(zig.length, i + per + 1)), S * 0.006)
      strokes.push({ points: pts, length: polyline(pts).length, size, shading: true })
    }
    return strokes
  })
}

/** Finished strokes are drawn from a shape made once; only the stroke being drawn is rebuilt each frame. */
function drawSketch(ctx: CanvasRenderingContext2D, env: Env, p: Params, strokes: Stroke[], budget: number, color: string, clip = true): Vec | null {
  const shapes = memo(env, `sketchShapes:${p.style}:${p.spacing}:${p.angle}:${p.contour}:${p.cross}:${p.looseness}:${p.pen}`, () => [] as (Path2D | null)[])
  let remaining = budget
  let pen: Vec | null = null
  let clipped = false
  ctx.save()
  ctx.fillStyle = color
  for (let i = 0; i < strokes.length && remaining > 0; i++) {
    const s = strokes[i]
    // The shading comes after the outlines; from there on, cut everything off at the outline.
    if (clip && s.shading && !clipped) {
      ctx.clip(shapeClip(env), 'evenodd')
      clipped = true
    }
    if (remaining >= s.length) {
      if (shapes[i] === undefined) shapes[i] = strokePath(s.points, s.size, 0.6)
      const shape = shapes[i]
      if (shape) ctx.fill(shape)
      remaining -= s.length
      pen = s.points[s.points.length - 1]
    } else {
      const amount = remaining / s.length
      drawStroke(ctx, s.points, { size: s.size, color, thinning: 0.6 }, amount)
      pen = pointAlong(s.points, amount)
      remaining = 0
    }
  }
  ctx.restore()
  return pen
}

let maskCanvas: HTMLCanvasElement | null = null

/**
 * Draws the scribble cut to the logo image itself, so its edges are as crisp as the logo's.
 * The strokes go on a canvas the size of the logo, which the logo's own pixels then mask.
 */
function drawScribble(ctx: CanvasRenderingContext2D, env: Env, p: Params, strokes: Stroke[], budget: number, color: string): Vec | null {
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
  m.clearRect(0, 0, w, h)
  m.setTransform(w / r.w, 0, 0, h / r.h, -r.x * (w / r.w), -r.y * (h / r.h))
  const pen = drawSketch(m, env, p, strokes, budget, color, false)
  m.setTransform(1, 0, 0, 1, 0, 0)
  m.globalCompositeOperation = 'destination-in'
  m.drawImage(env.logo.image, 0, 0, w, h)
  m.globalCompositeOperation = 'source-over'
  ctx.drawImage(maskCanvas, r.x, r.y, r.w, r.h)
  return pen
}

type PlotStyle = 'sketchy' | 'precise' | 'scribble'

function plotStyle(p: Params): PlotStyle {
  return p.style === 'precise' || p.style === 'scribble' ? p.style : 'sketchy'
}

/**
 * "Plot time" sets the pen speed for the outline, as if the whole drawing ran at that speed.
 * The fill then runs `fillSpeed` times faster on average, eased in and out if chosen.
 * The scribble has no outline: it takes the whole plot time.
 */
function timing(env: Env, p: Params) {
  const style = plotStyle(p)
  const sketch = style === 'sketchy' ? sketchStrokes(env, p) : style === 'scribble' ? { strokes: scribbleStrokes(env, p), outlineLength: 0 } : null
  const { lines, outlineLength } = sketch ? { lines: [] as Polyline[], outlineLength: sketch.outlineLength } : plotPaths(env, p)
  const total = sketch ? sketch.strokes.reduce((n, s) => n + s.length, 0) : totalLength(lines)
  const resolveTime = p.resolve ? 0.5 : 0
  const plotTime = Number(p.inLength) - resolveTime
  const outlineTime = total > 0 ? (plotTime * outlineLength) / total : 0
  const fillTime = style === 'scribble' ? plotTime : (plotTime - outlineTime) / Number(p.fillSpeed)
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
    'The logo is drawn loosely by hand, outlines first, then scribbled shading inside them, before the crisp logo snaps in over the sketch. Also available: a precise pen-plotter style, and a scribble style like tldraw\'s current customer posts on X (a thick scribble sweeps across the logo, then the real logo crossfades in). The paper feeds out to loop.',
  inspiration: 'Pen plotters and early computer art: Vera Molnár, Frieder Nake, AxiDraw drawings',
  params: [
    { kind: 'select', key: 'style', label: 'Style', options: [{ value: 'sketchy', label: 'Sketchy' }, { value: 'precise', label: 'Precise (plotter)' }, { value: 'scribble', label: 'Scribble (as on X)' }], default: 'sketchy' },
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
    { kind: 'toggle', key: 'travel', label: 'Show pen-up moves', default: true },
    { kind: 'toggle', key: 'resolve', label: 'Resolve to real logo', default: true },
    CELEBRATE_PARAM,
  ],
  settle(env, p) {
    const { b, plotEnd } = timing(env, p)
    // In the sketchy style the logo snaps in as soon as the drawing is done.
    return plotStyle(p) === 'sketchy' && p.resolve ? plotEnd + 0.05 : b.inEnd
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
    const drawAll = (budget: number) =>
      style === 'scribble'
        ? drawScribble(ctx, env, p, sketch!.strokes, budget, color)
        : sketch
          ? drawSketch(ctx, env, p, sketch.strokes, budget, color)
          : drawPolylines(ctx, lines, budget, pen, color)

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
        if (sketch) tldrawCursor(ctx, env, at)
        else drawPenHead(ctx, env, at, color)
      }
    } else if (style === 'sketchy' && resolveOn) {
      // The pristine logo snaps in over the sketch, a touch large, and settles; the sketch's
      // loose outline lingers round it for a moment, then fades.
      const k = progress(t, plotEnd, b.inEnd)
      ctx.save()
      ctx.globalAlpha *= 1 - easeInCubic(clamp(k / 0.9))
      drawAll(total)
      ctx.restore()
      const settle = clamp(k / 0.6)
      const scale = settle >= 1 ? 1 : 1 + 0.05 * (1 - easeOutCubic(settle))
      const r = env.rect
      const cx = r.x + r.w / 2
      const cy = r.y + r.h / 2
      drawLogo(ctx, env, clamp(k / 0.08), { x: cx - (r.w * scale) / 2, y: cy - (r.h * scale) / 2, w: r.w * scale, h: r.h * scale })
    } else {
      const k = easeInOutCubic(progress(t, plotEnd, b.inEnd))
      finished(resolveOn ? 1 - k : 1, resolveOn ? k : 0)
    }
  },
}
