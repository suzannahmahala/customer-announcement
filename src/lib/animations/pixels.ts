// Not offered at the moment: Pixel resolve was set aside on 1 Dec 2026 ("for now") to focus on
// the other four animations. Kept so it can come back; see ANIMATIONS in index.ts.
import { clamp, easeInOutCubic, progress, seededRandom } from '../motion'
import { bayer, beats, drawLogo, memo, stageAt, type Env, type LabVariant } from './kit'

/** How much of a cell the logo must cover before it shows as a solid pixel. */
const THRESHOLD = 0.33

interface Cell {
  i: number
  j: number
  x: number
  y: number
  /** Share of the cell the logo covers, 0 to 1. */
  cover: number
  color: string
  order: number
}

interface Level {
  size: number
  cells: Cell[]
  byKey: Map<string, Cell>
}

/**
 * Samples the logo onto a square grid anchored at the frame centre, so a given pixel size looks the
 * same for every logo and format, and each size step nests exactly inside the one before.
 * Each cell takes the logo colour that covers most of it (not the average, which turns
 * multicolour logos muddy).
 */
function buildLevel(env: Env, size: number, order: string, mode: string): Level {
  const r = env.rect
  const ox = env.W / 2
  const oy = env.H / 2
  const i0 = Math.floor((r.x - ox) / size)
  const i1 = Math.ceil((r.x + r.w - ox) / size)
  const j0 = Math.floor((r.y - oy) / size)
  const j1 = Math.ceil((r.y + r.h - oy) / size)
  const nx = i1 - i0
  const ny = j1 - j0
  const k = clamp(Math.round(size / 3), 2, 8)
  const c = document.createElement('canvas')
  c.width = nx * k
  c.height = ny * k
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  g.setTransform(k / size, 0, 0, k / size, (-(ox + i0 * size) * k) / size, (-(oy + j0 * size) * k) / size)
  g.drawImage(env.logo.image, r.x, r.y, r.w, r.h)
  const data = g.getImageData(0, 0, c.width, c.height).data
  const rand = seededRandom(env.seed + Math.round(size * 7))
  const cells: Cell[] = []
  const byKey = new Map<string, Cell>()
  for (let cj = 0; cj < ny; cj++) {
    for (let ci = 0; ci < nx; ci++) {
      let alpha = 0
      const buckets = new Map<number, { w: number; r: number; g: number; b: number }>()
      for (let sy = 0; sy < k; sy++) {
        for (let sx = 0; sx < k; sx++) {
          const p = ((cj * k + sy) * c.width + ci * k + sx) * 4
          const a = data[p + 3] / 255
          if (a <= 0) continue
          alpha += a
          // getImageData is unpremultiplied, so edge samples keep their true colour.
          const key = ((data[p] >> 4) << 8) | ((data[p + 1] >> 4) << 4) | (data[p + 2] >> 4)
          const bucket = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0 }
          bucket.w += a
          bucket.r += data[p] * a
          bucket.g += data[p + 1] * a
          bucket.b += data[p + 2] * a
          buckets.set(key, bucket)
        }
      }
      if (alpha <= 0) continue
      let best = { w: 0, r: 0, g: 0, b: 0 }
      for (const bucket of buckets.values()) if (bucket.w > best.w) best = bucket
      const i = i0 + ci
      const j = j0 + cj
      const o = order === 'bayer' ? bayer(i, j) : order === 'scan' ? (cj + ci / nx) / ny : rand()
      const cell: Cell = {
        i,
        j,
        x: ox + i * size,
        y: oy + j * size,
        cover: alpha / (k * k),
        color: mode === 'ink' ? env.theme.ink : `rgb(${Math.round(best.r / best.w)}, ${Math.round(best.g / best.w)}, ${Math.round(best.b / best.w)})`,
        order: o,
      }
      cells.push(cell)
      byKey.set(`${i},${j}`, cell)
    }
  }
  return { size, cells, byKey }
}

function drawFlat(ctx: CanvasRenderingContext2D, cells: Cell[], size: number, gap: number, round: boolean) {
  const g = size * gap
  for (const c of cells) {
    if (c.cover < THRESHOLD) continue
    ctx.fillStyle = c.color
    if (round) {
      ctx.beginPath()
      ctx.ellipse(c.x + size / 2, c.y + size / 2, (size - g) / 2, (size - g) / 2, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      // A hairline of overlap when there is no gap, so neighbouring pixels don't show seams.
      const over = g > 0 ? 0 : 0.5
      ctx.fillRect(c.x + g / 2, c.y + g / 2, size - g + over, size - g + over)
    }
  }
}

/** The real logo, shown only inside the given cells. */
function drawResolved(ctx: CanvasRenderingContext2D, env: Env, cells: Cell[], size: number) {
  if (!cells.length) return
  ctx.save()
  ctx.beginPath()
  for (const c of cells) ctx.rect(c.x, c.y, size, size)
  ctx.clip()
  drawLogo(ctx, env)
  ctx.restore()
}

/** Splits cells into those whose moment has come (order below the threshold) and the rest. */
function split(cells: Cell[], f: number): [Cell[], Cell[]] {
  const done: Cell[] = []
  const waiting: Cell[] = []
  for (const c of cells) (c.order < f ? done : waiting).push(c)
  return [done, waiting]
}

/** The logo arrives as pixels that close up into a blocky logo, then the edges smooth into the real one. */
export const pixels: LabVariant = {
  id: 'pixels',
  title: 'Pixel resolve',
  description:
    'Pixels in the logo’s colours switch on in a dithered order and close up into a solid, blocky logo, then the edges smooth into the real logo. Optional size steps split each pixel into four on the way.',
  inspiration: 'Ordered dithering, early computer graphics, tldraw computer',
  params: [
    { kind: 'range', key: 'inLength', label: 'Resolve time (s)', min: 1.5, max: 5, step: 0.1, default: 2.2 },
    { kind: 'range', key: 'pixel', label: 'Pixel size (px)', min: 8, max: 96, step: 2, default: 44 },
    { kind: 'range', key: 'steps', label: 'Size steps (1 = same size throughout)', min: 1, max: 4, step: 1, default: 1 },
    { kind: 'range', key: 'gap', label: 'Gap between pixels', min: 0, max: 0.4, step: 0.01, default: 0.22 },
    { kind: 'select', key: 'order', label: 'Order', options: [{ value: 'bayer', label: 'Dither' }, { value: 'random', label: 'Random' }, { value: 'scan', label: 'Scan lines' }], default: 'bayer' },
    { kind: 'select', key: 'mode', label: 'Colour', options: [{ value: 'logo', label: 'Logo colours' }, { value: 'ink', label: 'Ink' }], default: 'logo' },
    { kind: 'toggle', key: 'round', label: 'Round pixels', default: false },
  ],
  settle(_env, p) {
    // The last pixel turns into the real logo at 80% of the final part.
    const b = beats(Number(p.inLength), 0.7)
    const parts = Math.round(Number(p.steps)) + 1
    const unit = (b.inEnd - b.inStart) / parts
    return b.inStart + (parts - 1) * unit + unit * 0.8
  },
  draw(ctx, env, t, p) {
    const b = beats(Number(p.inLength), 0.7)
    const { stage, p: sp } = stageAt(t, b)
    const steps = Math.round(Number(p.steps))
    const order = String(p.order)
    const mode = String(p.mode)
    const finest = (env.S * Number(p.pixel)) / 1080
    // Coarsest first. Each step doubles the size, so every pixel splits into exactly four.
    const levels = memo(env, `px2:${p.pixel}:${steps}:${order}:${mode}`, () =>
      Array.from({ length: steps }, (_, k) => buildLevel(env, finest * Math.pow(2, steps - 1 - k), order, mode)),
    )
    const gap = Number(p.gap)
    const round = Boolean(p.round)
    const last = levels[levels.length - 1]

    if (stage === 'hold') {
      drawLogo(ctx, env)
      return
    }
    if (stage === 'gap') return
    if (stage === 'out') {
      // The resolve in reverse: the edges turn back into square pixels, the gaps open,
      // then the pixels switch off in the same order.
      const on = split(last.cells, clamp((sp - 0.5) / 0.45))[1]
      const [flat, logo] = split(on, clamp(sp / 0.3))
      const gapNow = gap * easeInOutCubic(progress(sp, 0.3, 0.45))
      drawResolved(ctx, env, logo, last.size)
      drawFlat(ctx, flat, last.size, gapNow, round)
      return
    }

    // In: switch on (1 part), one part per size step, then resolve (1 part).
    // Each part spreads its changes over 75% of its time and pauses for the rest.
    const parts = steps + 1
    const unit = (b.inEnd - b.inStart) / parts
    const local = t - b.inStart
    const part = Math.min(parts - 1, Math.floor(local / unit))
    const f = clamp((local - part * unit) / (unit * 0.75))

    if (part === 0) {
      drawFlat(ctx, split(levels[0].cells, f)[0], levels[0].size, gap, round)
      return
    }
    if (part < steps) {
      // Parents whose moment has come split into their four children.
      const parent = levels[part - 1]
      const child = levels[part]
      const children = child.cells.filter((c) => (parent.byKey.get(`${Math.floor(c.i / 2)},${Math.floor(c.j / 2)}`)?.order ?? 1) < f)
      const unsplit = parent.cells.filter((c) => c.order >= f)
      drawFlat(ctx, unsplit, parent.size, gap, round)
      drawFlat(ctx, children, child.size, gap, round)
      return
    }
    // Resolve: first the gaps close, so the pixels join into one solid, blocky logo. Then each
    // pixel turns into the real logo underneath it. Inside the shape a solid pixel and the
    // real logo look the same, so only the stepped edges visibly change, into smooth curves.
    // Doing both at once showed smooth curves beside gapped squares, like a broken grid.
    const r = clamp((local - part * unit) / unit)
    const close = easeInOutCubic(progress(r, 0, 0.35))
    const swap = progress(r, 0.4, 0.8)
    if (swap >= 1) {
      drawLogo(ctx, env)
      return
    }
    const [logo, flat] = split(last.cells, swap)
    drawResolved(ctx, env, logo, last.size)
    drawFlat(ctx, flat, last.size, gap * (1 - close), round)
  },
}
