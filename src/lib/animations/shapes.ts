import { mix } from '../color'
import { clamp, easeInCubic, easeInOutSine, lerp, progress, seededRandom, type Vec } from '../motion'
import { densify, drawStroke, wobble } from '../strokes'
import { PALETTE, shapeColors } from '../theme'
import { beats, drawLogo, memo, type Env, type LabVariant, type Params, type Rect } from './kit'

/**
 * Direction 4 from the board, logo only. The logo bursts into tldraw’s own
 * shapes, which spring out ring by ring, turn round the frame, change type
 * once, then fold back into the centre as the logo pops back in.
 */

type Geo = 'rectangle' | 'ellipse' | 'triangle' | 'diamond' | 'star' | 'cloud' | 'heart' | 'hexagon'
type Kind = Geo | 'note' | 'arrow'
type Fill = 'none' | 'semi' | 'solid' | 'pattern' | 'fill'

const GEO: Geo[] = ['rectangle', 'ellipse', 'triangle', 'star', 'diamond', 'cloud', 'heart', 'hexagon']

/** Colours in the order tldraw’s style panel lists them, without black, grey and white. */
const ALL_COLOURS = ['light-violet', 'violet', 'blue', 'light-blue', 'yellow', 'orange', 'green', 'light-green', 'light-red', 'red'] as const

/** How long each shape takes to spring out, and to fold back in. */
const FOLD = 0.55
const FOLD_SPREAD = 0.45
/** The logo’s pop at the end. */
const POP = 0.75

// ── Outlines, in a 1 × 1 box centred on 0, 0 ──

function closed(corners: [number, number][]): Vec[] {
  const pts = corners.map(([x, y]) => ({ x, y }))
  return densify([...pts, pts[0]], 0.05)
}

function around(n: number, r: (a: number) => Vec): Vec[] {
  const pts: Vec[] = []
  for (let i = 0; i <= n; i++) pts.push(r(-Math.PI / 2 + (i / n) * Math.PI * 2))
  return pts
}

function unitOutline(kind: Geo): Vec[] {
  switch (kind) {
    case 'rectangle':
      return closed([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]])
    case 'triangle':
      return closed([[0, -0.5], [0.5, 0.5], [-0.5, 0.5]])
    case 'diamond':
      return closed([[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]])
    case 'hexagon': {
      const c: [number, number][] = []
      for (let i = 0; i < 6; i++) c.push([Math.cos((i * Math.PI) / 3) * 0.5, Math.sin((i * Math.PI) / 3) * 0.5])
      return closed(c)
    }
    case 'star': {
      const c: [number, number][] = []
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 === 0 ? 0.5 : 0.21
        c.push([Math.cos(a) * r, Math.sin(a) * r + 0.04])
      }
      return closed(c)
    }
    case 'cloud':
      // Scalloped edge: |sin| gives round bumps with pinched joins, like tldraw’s cloud.
      return around(96, (a) => {
        const bump = 0.84 + 0.16 * Math.abs(Math.sin(a * 4.5))
        return { x: Math.cos(a) * 0.5 * bump, y: Math.sin(a) * 0.42 * bump }
      })
    case 'heart':
      return around(96, (a) => {
        const s = a + Math.PI / 2
        const x = 16 * Math.pow(Math.sin(s), 3)
        const y = -(13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s))
        return { x: x / 34, y: y / 32 + 0.06 }
      })
    default:
      return around(64, (a) => ({ x: Math.cos(a) * 0.5, y: Math.sin(a) * 0.5 }))
  }
}

/** A curved tldraw arrow pointing right, with its head as a separate stroke. */
function unitArrow(): { shaft: Vec[]; head: Vec[] } {
  const shaft: Vec[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    shaft.push({ x: -0.5 + t, y: -0.32 * 4 * t * (1 - t) })
  }
  const end = shaft[shaft.length - 1]
  const before = shaft[shaft.length - 3]
  const a = Math.atan2(end.y - before.y, end.x - before.x)
  const l = 0.26
  const head = [
    { x: end.x - Math.cos(a - 0.5) * l, y: end.y - Math.sin(a - 0.5) * l },
    end,
    { x: end.x - Math.cos(a + 0.5) * l, y: end.y - Math.sin(a + 0.5) * l },
  ]
  return { shaft, head: densify(head, 0.04) }
}

// ── Rings ──

interface Ring {
  pts: Vec[]
  cum: number[]
  len: number
  dir: 1 | -1
}

function makeRing(cx: number, cy: number, rx: number, ry: number, dir: 1 | -1): Ring {
  const n = 720
  const pts: Vec[] = []
  const cum: number[] = [0]
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry })
    if (i > 0) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  }
  return { pts, cum, len: cum[n], dir }
}

/** Point and direction at a fraction of the way round a ring, by distance. */
function ringAt(r: Ring, u: number): { p: Vec; angle: number } {
  const d = (((u % 1) + 1) % 1) * r.len
  let lo = 0
  let hi = r.cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (r.cum[mid] <= d) lo = mid
    else hi = mid
  }
  const a = r.pts[lo]
  const b = r.pts[hi]
  const k = (d - r.cum[lo]) / (r.cum[hi] - r.cum[lo] || 1)
  return { p: { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }, angle: Math.atan2(b.y - a.y, b.x - a.x) }
}

// ── Layout ──

interface Item {
  ring: number
  u: number
  count: number
  /** 0 – 1: when it springs out, and when it folds back. */
  outOrder: number
  foldOrder: number
  w: number
  h: number
  tilt: number
  kinds: [Kind, Kind]
  fill: Fill
  color: string
  clean: [Vec[], Vec[]]
  rough: [Vec[], Vec[]]
}

interface Layout {
  rings: Ring[]
  items: Item[]
  size: number
}

function colours(env: Env, choice: string): string[] {
  if (choice === 'ink') return [env.theme.ink]
  if (choice === 'one') return [shapeColors(env.logo)[0]]
  if (choice === 'palette') return ALL_COLOURS.map((c) => PALETTE[c])
  return shapeColors(env.logo)
}

function pickFill(choice: string, roll: number): Fill {
  if (choice !== 'mixed') return choice as Fill
  if (roll < 0.3) return 'none'
  if (roll < 0.6) return 'solid'
  if (roll < 0.8) return 'pattern'
  return 'fill'
}

function outlinesFor(kind: Kind, seed: number): { clean: Vec[]; rough: Vec[] } {
  if (kind === 'note' || kind === 'arrow') return { clean: [], rough: [] }
  const clean = unitOutline(kind)
  return { clean, rough: wobble(clean, 0.022, seed) }
}

function buildLayout(env: Env, p: Params): Layout {
  const rand = seededRandom(env.seed + 77)
  const n = Number(p.rings)
  let size = env.S * Number(p.size)
  // Keep the outer ring, plus spring overshoot, inside the frame.
  const margin = env.S * 0.04 + size
  const rxOut = env.W / 2 - margin
  const ryOut = env.H / 2 - margin
  // Rings sit between 52% and 100% of the outer ring. Shrink the shapes if the rings are too close for them.
  if (n > 1) size = Math.min(size, (Math.min(rxOut, ryOut) * 0.48) / (n - 1) / 1.2)
  const palette = colours(env, String(p.colour))
  const board = p.kinds === 'board'
  const rings: Ring[] = []
  const items: Item[] = []
  let colorAt = Math.floor(rand() * palette.length)
  let geoAt = Math.floor(rand() * GEO.length)

  for (let k = 0; k < n; k++) {
    const f = n === 1 ? 0.78 : lerp(0.52, 1, k / (n - 1))
    const ring = makeRing(env.W / 2, env.H / 2, rxOut * f, ryOut * f, k % 2 === 0 ? 1 : -1)
    rings.push(ring)
    const ringSize = size * (n === 1 ? 1 : lerp(0.85, 1.15, k / (n - 1)))
    const count = Math.max(5, Math.round((ring.len * Number(p.density)) / (ringSize * 2.3)))
    const offset = rand()
    let last: Kind = 'rectangle'
    for (let i = 0; i < count; i++) {
      const u = (i + offset) / count
      const roll = rand()
      let kind: Kind
      if (board && roll < 0.14 && last !== 'note') kind = 'note'
      else if (board && roll < 0.26 && last !== 'arrow') kind = 'arrow'
      else {
        geoAt = (geoAt + 1 + Math.floor(rand() * 3)) % GEO.length
        kind = GEO[geoAt]
      }
      last = kind
      const after: Kind = kind === 'note' || kind === 'arrow' ? kind : GEO[(GEO.indexOf(kind) + 3) % GEO.length]
      const base = ringSize * (0.85 + rand() * 0.3)
      let w = base
      let h = base
      if (kind === 'rectangle' || kind === 'ellipse') {
        w = base * (1 + rand() * 0.35)
        h = base * (0.8 + rand() * 0.2)
      } else if (kind === 'arrow') {
        w = base * 1.5
        h = base * 1.5
      } else if (kind === 'note') {
        w = h = base * 1.05
      }
      const a = outlinesFor(kind, env.seed + k * 131 + i * 17)
      const b = outlinesFor(after, env.seed + k * 131 + i * 17 + 7)
      const sweep = (u - offset / count + 1) % 1
      items.push({
        ring: k,
        u,
        count,
        outOrder: (k + sweep * 0.85) / n,
        foldOrder: (n - 1 - k + sweep * 0.85) / n,
        w,
        h,
        tilt: kind === 'arrow' ? 0 : (rand() - 0.5) * 0.45,
        kinds: [kind, after],
        fill: pickFill(String(p.fill), rand()),
        // Black notes read as grey squares, so notes stay yellow when everything else is black.
        color: kind === 'note' && p.colour === 'ink' ? PALETTE.yellow : palette[colorAt++ % palette.length],
        clean: [a.clean, b.clean],
        rough: [a.rough, b.rough],
      })
    }
  }
  return { rings, items, size }
}

// ── Drawing ──

interface Pose {
  pos: Vec
  rot: number
  scale: number
}

function place(pts: Vec[], it: Item, pose: Pose): Vec[] {
  const c = Math.cos(pose.rot)
  const s = Math.sin(pose.rot)
  return pts.map((q) => {
    const x = q.x * it.w * pose.scale
    const y = q.y * it.h * pose.scale
    return { x: pose.pos.x + x * c - y * s, y: pose.pos.y + x * s + y * c }
  })
}

function tracePath(ctx: CanvasRenderingContext2D, pts: Vec[]) {
  ctx.beginPath()
  pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
  ctx.closePath()
}

function outlineStroke(ctx: CanvasRenderingContext2D, pts: Vec[], dash: string, width: number, color: string, closedShape: boolean) {
  if (dash === 'draw') {
    // tldraw’s draw style overlaps the ends of a closed outline a little.
    const line = closedShape ? [...pts, pts[1], pts[2]] : pts
    drawStroke(ctx, line, { size: width * 1.15, color, thinning: 0.25 })
    return
  }
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (dash === 'dashed') ctx.setLineDash([width * 2.4, width * 2.2])
  if (dash === 'dotted') ctx.setLineDash([0, width * 2.2])
  ctx.beginPath()
  pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
  if (closedShape) ctx.closePath()
  ctx.stroke()
  ctx.restore()
}

function fillShape(ctx: CanvasRenderingContext2D, env: Env, pts: Vec[], fill: Fill, color: string, spacing: number, width: number, rot: number) {
  if (fill === 'none') return
  const dark = env.theme.name === 'dark'
  const bg = env.theme.background
  ctx.save()
  tracePath(ctx, pts)
  if (fill === 'fill') ctx.fillStyle = color
  else if (fill === 'semi') ctx.fillStyle = dark ? '#202023' : '#ffffff'
  else if (fill === 'solid') ctx.fillStyle = mix(color, bg, dark ? 0.72 : 0.8)
  else ctx.fillStyle = mix(color, bg, dark ? 0.85 : 0.92)
  ctx.fill()
  if (fill === 'pattern') {
    // Diagonal hatching, as tldraw’s pattern fill.
    ctx.clip()
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const q of pts) {
      minX = Math.min(minX, q.x)
      minY = Math.min(minY, q.y)
      maxX = Math.max(maxX, q.x)
      maxY = Math.max(maxY, q.y)
    }
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const r = Math.hypot(maxX - minX, maxY - minY) / 2
    ctx.translate(cx, cy)
    ctx.rotate(rot - Math.PI / 4)
    ctx.strokeStyle = mix(color, bg, dark ? 0.3 : 0.35)
    ctx.lineWidth = width * 0.55
    ctx.beginPath()
    for (let y = -r; y <= r; y += spacing) {
      ctx.moveTo(-r, y)
      ctx.lineTo(r, y)
    }
    ctx.stroke()
  }
  ctx.restore()
}

function drawNote(ctx: CanvasRenderingContext2D, env: Env, it: Item, pose: Pose) {
  const dark = env.theme.name === 'dark'
  const w = it.w * pose.scale
  ctx.save()
  ctx.translate(pose.pos.x, pose.pos.y)
  ctx.rotate(pose.rot)
  ctx.shadowColor = dark ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.16)'
  ctx.shadowBlur = w * 0.08
  ctx.shadowOffsetY = w * 0.03
  ctx.fillStyle = dark ? mix(it.color, env.theme.background, 0.35) : mix(it.color, '#ffffff', 0.45)
  ctx.fillRect(-w / 2, -w / 2, w, w)
  ctx.shadowColor = 'transparent'
  // Three lines of “text”.
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.42)'
  const bar = w * 0.07
  for (let i = 0; i < 3; i++) {
    const bw = w * (0.62 - i * 0.16)
    ctx.beginPath()
    ctx.roundRect(-w * 0.31, -w * 0.2 + i * w * 0.17, bw, bar, bar / 2)
    ctx.fill()
  }
  ctx.restore()
}

function drawArrow(ctx: CanvasRenderingContext2D, it: Item, pose: Pose, dash: string, width: number) {
  const { shaft, head } = unitArrow()
  outlineStroke(ctx, place(shaft, it, pose), dash, width, it.color, false)
  outlineStroke(ctx, place(head, it, pose), dash === 'draw' ? 'draw' : 'solid', width, it.color, false)
}

function scaledRect(r: Rect, s: number): Rect {
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  return { x: cx - (r.w * s) / 2, y: cy - (r.h * s) / 2, w: r.w * s, h: r.h * s }
}

/** A damped spring from 0 to 1, `x` in seconds. */
function spring(x: number, bounce: number): number {
  if (x <= 0) return 0
  const damping = lerp(12, 5, bounce)
  return 1 - Math.exp(-damping * x) * Math.cos(2 * Math.PI * 1.7 * x)
}

const easeInBack = (x: number) => 2.70158 * x * x * x - 1.70158 * x * x

export const shapes: LabVariant = {
  id: 'shapes',
  title: 'Shapes',
  description: 'The logo bursts into tldraw’s own shapes, which spring out ring by ring, turn round the frame and change type once, then fold back into the logo.',
  inspiration: 'Direction 4 on the board. tldraw’s geo shapes, sticky notes, arrows, fills and draw style',
  params: [
    { kind: 'range', key: 'outLength', label: 'Burst (s)', min: 0.4, max: 1.6, step: 0.1, default: 0.9 },
    { kind: 'range', key: 'inLength', label: 'Turn, then return (s)', min: 2, max: 5, step: 0.1, default: 4 },
    { kind: 'range', key: 'rings', label: 'Rings', min: 1, max: 3, step: 1, default: 2 },
    { kind: 'range', key: 'density', label: 'Density', min: 0.4, max: 1.6, step: 0.05, default: 1 },
    { kind: 'range', key: 'size', label: 'Shape size', min: 0.04, max: 0.12, step: 0.005, default: 0.07 },
    { kind: 'range', key: 'turn', label: 'Turn (places)', min: 0, max: 3, step: 0.5, default: 1 },
    { kind: 'range', key: 'bounce', label: 'Bounce', min: 0, max: 1, step: 0.05, default: 0.5 },
    {
      kind: 'select',
      key: 'kinds',
      label: 'Shapes',
      options: [
        { value: 'board', label: 'Shapes, notes, arrows' },
        { value: 'geo', label: 'Geo shapes only' },
      ],
      default: 'board',
    },
    {
      kind: 'select',
      key: 'colour',
      label: 'Colour',
      options: [
        { value: 'logo', label: 'Near the logo' },
        { value: 'palette', label: 'Whole palette' },
        { value: 'one', label: 'One colour' },
        { value: 'ink', label: 'Black (default)' },
      ],
      default: 'logo',
    },
    {
      kind: 'select',
      key: 'fill',
      label: 'Fill',
      options: [
        { value: 'mixed', label: 'Mixed' },
        { value: 'none', label: 'None' },
        { value: 'semi', label: 'Semi' },
        { value: 'solid', label: 'Solid' },
        { value: 'pattern', label: 'Pattern' },
        { value: 'fill', label: 'Fill' },
      ],
      default: 'mixed',
    },
    {
      kind: 'select',
      key: 'dash',
      label: 'Line',
      options: [
        { value: 'draw', label: 'Draw' },
        { value: 'solid', label: 'Solid' },
        { value: 'dashed', label: 'Dashed' },
        { value: 'dotted', label: 'Dotted' },
      ],
      default: 'draw',
    },
    {
      kind: 'select',
      key: 'stroke',
      label: 'Size',
      options: [
        { value: 's', label: 'S' },
        { value: 'm', label: 'M' },
        { value: 'l', label: 'L' },
        { value: 'xl', label: 'XL' },
      ],
      default: 'm',
    },
    { kind: 'toggle', key: 'change', label: 'Change shape halfway', default: true },
  ],
  settle(_env, p) {
    return beats(Number(p.inLength), Number(p.outLength), 0).inEnd
  },
  draw(ctx, env, t, p) {
    const outLength = Number(p.outLength)
    const b = beats(Number(p.inLength), outLength, 0)
    const bounce = Number(p.bounce)
    const L = memo(env, `shapes:${p.rings}:${p.density}:${p.size}:${p.kinds}:${p.colour}:${p.fill}`, () => buildLayout(env, p))
    const centre = { x: env.rect.x + env.rect.w / 2, y: env.rect.y + env.rect.h / 2 }
    const width = L.size * ({ s: 0.03, m: 0.05, l: 0.07, xl: 0.12 }[String(p.stroke)] ?? 0.05)
    const dash = String(p.dash)

    // Shapes fold back from here, so the last one is gone just before the logo settles.
    const foldStart = b.inEnd - (FOLD + FOLD_SPREAD) - 0.25
    const turnK = easeInOutSine(progress(t, b.outStart + 0.3, foldStart + 0.3))
    const changeAt = lerp(b.outEnd + 0.3, foldStart, 0.5)

    if (t > b.outStart && t < b.inEnd) {
      for (const it of L.items) {
        const outAt = b.outStart + 0.1 + it.outOrder * outLength * 0.7
        const grow = spring(t - outAt, bounce)
        if (grow <= 0) continue
        const foldAt = foldStart + it.foldOrder * FOLD_SPREAD
        const fold = easeInCubic(progress(t, foldAt, foldAt + FOLD))
        if (fold >= 1) continue

        const ring = L.rings[it.ring]
        const turn = (ring.dir * Number(p.turn) * turnK) / it.count
        const spot = ringAt(ring, it.u + turn)
        // Out from just inside the logo, with less overshoot on position than on size.
        const reach = grow > 1 ? 1 + (grow - 1) * 0.35 : grow
        const from = { x: lerp(centre.x, spot.p.x, 0.08), y: lerp(centre.y, spot.p.y, 0.08) }
        const out = { x: lerp(from.x, spot.p.x, reach), y: lerp(from.y, spot.p.y, reach) }
        const pos = { x: lerp(out.x, centre.x, fold), y: lerp(out.y, centre.y, fold) }

        // A quick squash when the shape changes type, as if picked in the style panel.
        const swapAt = changeAt + (it.outOrder - 0.5) * 0.6
        const changes = Boolean(p.change) && it.kinds[0] !== it.kinds[1]
        const changed = changes && t >= swapAt
        const squash = changes ? 1 - 0.16 * Math.sin(Math.PI * clamp((t - swapAt + 0.09) / 0.18)) : 1
        const scale = Math.max(0, grow) * (1 - fold) * squash
        if (scale <= 0.01) continue

        // Shapes spin into place, roll a little as the rings turn, and spin again as they fold.
        const spin = ring.dir * ((1 - Math.min(1, grow)) * 0.6 + Number(p.turn) * turnK * 0.35 + fold * 0.8)
        const kind = it.kinds[changed ? 1 : 0]
        if (kind === 'arrow') {
          // Arrows point the way their ring turns.
          const pose = { pos, rot: spot.angle + (ring.dir < 0 ? Math.PI : 0) + (1 - Math.min(1, grow)) * 0.6 * ring.dir, scale }
          drawArrow(ctx, it, pose, dash, width * scale)
          continue
        }
        const pose = { pos, rot: it.tilt + spin, scale }
        if (kind === 'note') {
          drawNote(ctx, env, it, pose)
          continue
        }
        const shape = changed ? 1 : 0
        const pts = place(dash === 'draw' ? it.rough[shape] : it.clean[shape], it, pose)
        fillShape(ctx, env, pts, it.fill, it.color, Math.max(2, L.size * 0.1 * scale), width * scale, pose.rot)
        outlineStroke(ctx, pts, dash, width * scale, it.color, true)
      }
    }

    // The logo: squashes away as the shapes burst out, and pops back as they fold in.
    let logoScale = 1
    if (t >= b.outStart && t < b.inEnd) {
      const away = progress(t, b.outStart, b.outStart + 0.4)
      const back = t - (b.inEnd - POP)
      if (back > 0) {
        const settle = progress(t, b.inEnd - 0.15, b.inEnd)
        logoScale = 1 + (spring(back, bounce) - 1) * (1 - settle)
      } else logoScale = away >= 1 ? 0 : 1 - easeInBack(away)
    }
    if (logoScale > 0.005) drawLogo(ctx, env, clamp(logoScale * 4), scaledRect(env.rect, logoScale))
  },
}
