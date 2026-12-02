import { SANS_FONT } from '../assets'
import { clamp, easeInOutCubic, seededRandom } from '../motion'
import { CELEBRATE_PARAM } from './common'
import { beats, drawLogo, memo, stageAt, type Env, type LabVariant } from './kit'

interface Item {
  kind: 'frame' | 'note' | 'shape'
  x: number
  y: number
  w: number
  h: number
  rot: number
  color: string
  geo: 'ellipse' | 'rect'
  /** Drawn in colour on the "ink with colour accents" board. */
  accent: boolean
}

type BoardMode = 'ink' | 'accents' | 'colour'

function buildBoard(env: Env, density: number, mode: BoardMode): Item[] {
  const rand = seededRandom(env.seed + 101)
  // A separate sequence for the accents, so the ink-only board keeps exactly the same layout.
  const accentRand = seededRandom(env.seed + 202)
  const colour = mode === 'colour'
  const items: Item[] = []
  const cx = env.W / 2
  const cy = env.H / 2
  // Items fade in as the camera pulls back, so they can sit close to the logo.
  const base = Math.hypot(env.W, env.H) * 0.42
  // tldraw's shape colours, in its light or dark version to suit the canvas.
  const pal = env.theme.palette
  const colors = [pal.blue, pal.violet, pal.green, pal.orange, pal.red, pal['light-blue']]
  for (let ring = 0; ring < 5; ring++) {
    const d = base * Math.pow(2.6, ring)
    const size = env.S * 0.36 * Math.pow(2.3, ring)
    const n = Math.round((8 + ring * 4) * (0.4 + density * 0.6))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.5 + ring
      const dist = d * (0.85 + rand() * 0.35)
      const kindRoll = rand()
      // Ink only: frames and outlined shapes, no sticky notes, so the board reads as a canvas rather than a whiteboard.
      let kind: Item['kind'] = colour ? (kindRoll < 0.5 ? 'frame' : kindRoll < 0.75 ? 'note' : 'shape') : kindRoll < 0.65 ? 'frame' : 'shape'
      // Accents: mostly ink, with a few coloured shapes and the odd sticky note.
      const accentRoll = accentRand()
      if (mode === 'accents' && kind === 'frame' && accentRoll < 0.12) kind = 'note'
      const w = kind === 'note' ? size * 0.5 : size * (0.8 + rand() * 0.6)
      const h = kind === 'note' ? size * 0.5 : kind === 'frame' ? w * (0.56 + rand() * 0.2) : w * (0.6 + rand() * 0.4)
      items.push({
        kind,
        x: cx + Math.cos(a) * dist - w / 2,
        y: cy + Math.sin(a) * dist - h / 2,
        w,
        h,
        rot: kind === 'note' ? (rand() - 0.5) * 0.12 : 0,
        color: colors[Math.floor(rand() * colors.length)],
        geo: rand() < 0.5 ? 'ellipse' : 'rect',
        accent: mode === 'accents' && (kind === 'note' || accentRoll > 0.5),
      })
    }
  }
  return items
}

function drawItem(ctx: CanvasRenderingContext2D, env: Env, it: Item, z: number, colour: boolean) {
  const line = Math.max(env.S * 0.0012, it.w * 0.006)
  ctx.save()
  ctx.translate(it.x + it.w / 2, it.y + it.h / 2)
  ctx.rotate(it.rot)
  const x = -it.w / 2
  const y = -it.h / 2
  if (it.kind === 'frame') {
    ctx.fillStyle = env.theme.name === 'dark' ? '#1b1b1d' : '#ffffff'
    ctx.strokeStyle = env.theme.name === 'dark' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)'
    ctx.lineWidth = line
    ctx.fillRect(x, y, it.w, it.h)
    ctx.strokeRect(x, y, it.w, it.h)
    // Frame name above, as tldraw shows it.
    ctx.fillStyle = env.theme.muted
    ctx.fillRect(x, y - it.h * 0.09, it.w * 0.28, it.h * 0.045)
    // A block, so frames read at a distance: coloured, or a grey tint in ink only.
    const outer = ctx.globalAlpha
    ctx.fillStyle = colour ? it.color : env.theme.muted
    ctx.globalAlpha = outer * (colour ? 0.7 : 0.3)
    ctx.fillRect(x + it.w * 0.55, y + it.h * 0.62, it.w * 0.35, it.h * 0.24)
    ctx.globalAlpha = outer
    // Wireframe content.
    ctx.fillStyle = env.theme.muted
    ctx.globalAlpha *= 0.35
    const p = it.w * 0.07
    ctx.fillRect(x + p, y + p, it.w * 0.45, it.h * 0.09)
    for (let i = 0; i < 3; i++) ctx.fillRect(x + p, y + p + it.h * (0.22 + i * 0.12), it.w * (0.75 - i * 0.15), it.h * 0.05)
    ctx.fillRect(x + p, y + it.h * 0.68, it.w * 0.35, it.h * 0.18)
  } else if (it.kind === 'note') {
    ctx.fillStyle = '#ffd966'
    ctx.shadowColor = 'rgba(0,0,0,0.12)'
    ctx.shadowBlur = it.w * 0.05 * z
    ctx.fillRect(x, y, it.w, it.h)
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    for (let i = 0; i < 3; i++) ctx.fillRect(x + it.w * 0.15, y + it.h * (0.3 + i * 0.16), it.w * (0.7 - i * 0.18), it.h * 0.05)
  } else {
    ctx.strokeStyle = colour ? it.color : env.theme.ink
    if (!colour) ctx.globalAlpha *= 0.4
    ctx.lineWidth = line * 2
    ctx.beginPath()
    if (it.geo === 'ellipse') ctx.ellipse(0, 0, it.w / 2, it.h / 2, 0, 0, Math.PI * 2)
    else ctx.rect(x, y, it.w, it.h)
    ctx.stroke()
  }
  ctx.restore()
}

/** tldraw's blue selection box and handles round the logo, at a constant size on screen. */
function drawSelectionAtZoom(ctx: CanvasRenderingContext2D, env: Env, z: number, alpha: number) {
  const r = env.rect
  const pad = (env.S * 0.012) / z
  const s = (env.S * 0.011) / z
  const x = r.x - pad
  const y = r.y - pad
  const w = r.w + pad * 2
  const h = r.h + pad * 2
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.strokeStyle = env.theme.selection
  ctx.lineWidth = Math.max(1.5, env.S * 0.0018) / z
  ctx.strokeRect(x, y, w, h)
  ctx.fillStyle = env.theme.background
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    ctx.fillRect(x + u * w - s / 2, y + v * h - s / 2, s, s)
    ctx.strokeRect(x + u * w - s / 2, y + v * h - s / 2, s, s)
  }
  ctx.restore()
}

function drawDots(ctx: CanvasRenderingContext2D, env: Env, z: number, alpha: number) {
  if (alpha <= 0) return
  const cx = env.W / 2
  const cy = env.H / 2
  const minGap = env.S * 0.022
  const base = env.S * 0.02
  // Pick the grid level whose on-screen spacing is just above `minGap`, as tldraw does.
  const n = Math.max(0, Math.ceil(Math.log(minGap / (base * z)) / Math.log(4)))
  const spacing = base * Math.pow(4, n)
  const gap = spacing * z
  const x0 = cx - cx / z
  const y0 = cy - cy / z
  const x1 = cx + (env.W - cx) / z
  const y1 = cy + (env.H - cy) / z
  const dot = Math.max(1, env.S * 0.0018)
  ctx.save()
  ctx.fillStyle = env.theme.muted
  ctx.globalAlpha *= alpha * clamp((gap - minGap) / minGap + 0.6, 0.35, 0.9)
  for (let wx = Math.floor(x0 / spacing) * spacing; wx <= x1; wx += spacing) {
    for (let wy = Math.floor(y0 / spacing) * spacing; wy <= y1; wy += spacing) {
      ctx.fillRect(cx + (wx - cx) * z - dot / 2, cy + (wy - cy) * z - dot / 2, dot, dot)
    }
  }
  ctx.restore()
}

/** The camera pulls back to show a whole board of work, then zooms back into the logo. */
export const zoom: LabVariant = {
  id: 'zoom',
  title: 'Zoom',
  description: 'The camera pulls back from the logo to show a whole board of frames and shapes, then zooms all the way back in.',
  inspiration: 'tldraw’s infinite canvas and zoom; Powers of Ten; the Zoomquilt',
  params: [
    { kind: 'range', key: 'depth', label: 'Furthest zoom (%)', min: 1, max: 25, step: 0.5, default: 8 },
    { kind: 'range', key: 'outLength', label: 'Zoom out (s)', min: 0.6, max: 2.2, step: 0.1, default: 2.2 },
    { kind: 'range', key: 'inLength', label: 'Zoom in (s)', min: 1.6, max: 4.4, step: 0.1, default: 3 },
    { kind: 'range', key: 'density', label: 'Board density', min: 0, max: 1, step: 0.05, default: 0.2 },
    {
      kind: 'select',
      key: 'board',
      label: 'Board',
      options: [
        { value: 'ink', label: 'Ink only' },
        { value: 'accents', label: 'Ink with colour accents' },
        { value: 'colour', label: 'Colour and notes' },
      ],
      default: 'accents',
    },
    { kind: 'toggle', key: 'keepSelected', label: 'Keep the logo selected', default: true },
    { kind: 'toggle', key: 'dots', label: 'Dot grid', default: true },
    { kind: 'toggle', key: 'readout', label: 'Zoom readout', default: true },
    CELEBRATE_PARAM,
  ],
  ui(_env, t, p) {
    // The hand tool while the camera moves.
    const b = beats(Number(p.inLength), Number(p.outLength), 0.25)
    return { tool: t >= b.outStart && t < b.inEnd ? 'hand' : 'select' }
  },
  settle(_env, p) {
    return beats(Number(p.inLength), Number(p.outLength), 0.25).inEnd
  },
  draw(ctx, env, t, p) {
    const b = beats(Number(p.inLength), Number(p.outLength), 0.25)
    const { stage, p: sp } = stageAt(t, b)
    const zmin = Number(p.depth) / 100
    const lz = Math.log(zmin)
    const k = stage === 'hold' ? 0 : stage === 'out' ? easeInOutCubic(sp) : stage === 'gap' ? 1 : 1 - easeInOutCubic(sp)
    const z = Math.exp(lz * k)
    // How zoomed-out we are, 0 at 100%. Extras fade in as soon as the camera moves.
    const away = clamp(-Math.log10(z) / 0.25)
    const mode = (['ink', 'accents', 'colour'].includes(String(p.board)) ? p.board : 'ink') as BoardMode
    const items = memo(env, `zoom:${p.density}:${mode}`, () => buildBoard(env, Number(p.density), mode))

    if (p.dots) drawDots(ctx, env, z, away)
    ctx.save()
    ctx.translate(env.W / 2, env.H / 2)
    ctx.scale(z, z)
    ctx.translate(-env.W / 2, -env.H / 2)
    ctx.globalAlpha = away
    for (const it of items) drawItem(ctx, env, it, z, mode === 'colour' || it.accent)
    ctx.globalAlpha = 1
    drawLogo(ctx, env)
    // Keep the logo selected while zoomed out, so it can be found even when it's tiny.
    if (p.keepSelected && away > 0) drawSelectionAtZoom(ctx, env, z, away)
    ctx.restore()

    if (p.readout && away > 0) {
      const fs = env.S * 0.022
      const label = `${Math.round(z * 100)}%`
      ctx.save()
      ctx.globalAlpha *= away
      ctx.font = `500 ${fs}px ${SANS_FONT}`
      const w = ctx.measureText(label).width + fs * 1.4
      const x = env.S * 0.04
      const y = env.H - env.S * 0.04 - fs * 1.9
      ctx.fillStyle = env.theme.name === 'dark' ? '#212124' : '#ffffff'
      ctx.strokeStyle = env.theme.name === 'dark' ? '#333336' : '#e4e5e7'
      ctx.lineWidth = Math.max(1, env.S * 0.0012)
      ctx.beginPath()
      ctx.roundRect(x, y, w, fs * 1.9, fs * 0.45)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = env.theme.ink
      ctx.textBaseline = 'middle'
      ctx.fillText(label, x + fs * 0.7, y + fs * 0.97)
      ctx.restore()
    }
  },
}
