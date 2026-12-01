import { getStroke } from 'perfect-freehand'
import { clamp, seededRandom, type Vec } from './motion'

export interface StrokeOptions {
  size: number
  color: string
  /** How much fast parts of the stroke thin out, 0 – 1. tldraw’s pen uses 0.5. */
  thinning?: number
  alpha?: number
}

/** Outline polygon from perfect-freehand → Path2D. */
function outlineToPath(outline: number[][]): Path2D {
  const path = new Path2D()
  if (outline.length < 2) return path
  path.moveTo(outline[0][0], outline[0][1])
  for (let i = 1; i < outline.length - 1; i++) {
    const [x0, y0] = outline[i]
    const [x1, y1] = outline[i + 1]
    path.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
  }
  path.closePath()
  return path
}

/** The first `amount` (0 – 1) of a polyline, by length. */
export function partialPoints(points: Vec[], amount: number): Vec[] {
  if (amount >= 1 || points.length < 2) return points
  if (amount <= 0) return []
  const lengths = [0]
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  }
  const target = lengths[lengths.length - 1] * amount
  const out: Vec[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    if (lengths[i] <= target) {
      out.push(points[i])
    } else {
      const seg = lengths[i] - lengths[i - 1]
      const f = seg > 0 ? (target - lengths[i - 1]) / seg : 0
      out.push({ x: points[i - 1].x + (points[i].x - points[i - 1].x) * f, y: points[i - 1].y + (points[i].y - points[i - 1].y) * f })
      break
    }
  }
  return out
}

/** The point `amount` of the way along a polyline, by length. */
export function pointAlong(points: Vec[], amount: number): Vec {
  const part = partialPoints(points, clamp(amount))
  return part.length ? part[part.length - 1] : points[0]
}

/** Adds intermediate points so perfect-freehand has enough to work with. */
export function densify(points: Vec[], step: number): Vec[] {
  const out: Vec[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step))
    for (let j = 0; j < n; j++) out.push({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n })
  }
  if (points.length) out.push(points[points.length - 1])
  return out
}

/** Smooth, low-frequency wobble so lines look drawn by hand. */
export function wobble(points: Vec[], amount: number, seed: number): Vec[] {
  const rand = seededRandom(seed)
  const p1 = rand() * Math.PI * 2
  const p2 = rand() * Math.PI * 2
  const f1 = 0.6 + rand() * 0.6
  const f2 = 1.3 + rand() * 0.9
  const n = Math.max(1, points.length - 1)
  return points.map((p, i) => {
    const t = (i / n) * Math.PI * 2
    return {
      x: p.x + (Math.sin(t * f1 + p1) * 0.6 + Math.sin(t * f2 + p2) * 0.4) * amount,
      y: p.y + (Math.cos(t * f1 + p2) * 0.6 + Math.cos(t * f2 + p1) * 0.4) * amount,
    }
  })
}

/** Draws the first `amount` of a hand-drawn stroke through `points`. */
/** The filled shape of a freehand stroke along `points` (all of it, or the first `amount`). */
export function strokePath(points: Vec[], size: number, thinning = 0.5, amount = 1): Path2D | null {
  const part = partialPoints(points, amount)
  if (part.length < 2) return null
  const outline = getStroke(
    part.map((p) => [p.x, p.y]),
    {
      size,
      thinning,
      smoothing: 0.5,
      streamline: 0.4,
      simulatePressure: true,
      last: amount >= 1,
      start: { taper: 0, cap: true },
      end: { taper: 0, cap: true },
    },
  )
  return outlineToPath(outline)
}

export function drawStroke(ctx: CanvasRenderingContext2D, points: Vec[], opts: StrokeOptions, amount = 1) {
  const path = strokePath(points, opts.size, opts.thinning ?? 0.5, amount)
  if (!path) return
  ctx.save()
  ctx.globalAlpha *= opts.alpha ?? 1
  ctx.fillStyle = opts.color
  ctx.fill(path)
  ctx.restore()
}

/** Closed outline points for tldraw’s geo shapes, centred on (0, 0). */
export function shapeOutline(kind: string, w: number, h: number): Vec[] {
  const pts: Vec[] = []
  const rx = w / 2
  const ry = h / 2
  const poly = (corners: Vec[]) => {
    const closed = [...corners, corners[0]]
    return densify(closed, Math.max(w, h) / 12)
  }
  switch (kind) {
    case 'rectangle':
      return poly([{ x: -rx, y: -ry }, { x: rx, y: -ry }, { x: rx, y: ry }, { x: -rx, y: ry }])
    case 'triangle':
      return poly([{ x: 0, y: -ry }, { x: rx, y: ry }, { x: -rx, y: ry }])
    case 'diamond':
      return poly([{ x: 0, y: -ry }, { x: rx, y: 0 }, { x: 0, y: ry }, { x: -rx, y: 0 }])
    case 'star': {
      const corners: Vec[] = []
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 === 0 ? 1 : 0.45
        corners.push({ x: Math.cos(a) * rx * r, y: Math.sin(a) * ry * r })
      }
      return poly(corners)
    }
    case 'cloud': {
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2
        const bump = 1 + 0.12 * Math.abs(Math.sin(a * 3.5))
        pts.push({ x: Math.cos(a) * rx * bump * 0.9, y: Math.sin(a) * ry * bump * 0.85 })
      }
      return pts
    }
    default: {
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2
        pts.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry })
      }
      return pts
    }
  }
}
