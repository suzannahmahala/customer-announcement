import { drawCursor } from '../cursor'
import { clamp, easeInOutCubic, lerp, progress, spline, type Vec } from '../motion'
import { TLDRAW_CURSOR_COLOR, customerColor } from '../theme'
import { actionButton } from './canvasUi'
import { beats, drawLogo, stageAt, type Env, type LabVariant, type Params, type Rect } from './kit'
import { CELEBRATE_PARAM, cursorSize, offscreenPoint, travel } from './common'

/**
 * With the toolbar on, the cursor deletes the logo with the action bar's delete button:
 * it selects the logo, moves to the button, presses it, then goes to fetch the logo.
 * Times are seconds after the way out starts.
 */
const OUT_WITH_UI = { select: 0.08, leave: 0.12, arrive: 0.48, press: 0.5, deleted: 0.55, release: 0.62, length: 0.9 }
const OUT_WITHOUT_UI = { select: 0.08, deleted: 0.35, length: 0.6 }

function timing(env: Env, inLength: number) {
  return beats(inLength, env.ui ? OUT_WITH_UI.length : OUT_WITHOUT_UI.length)
}

function centre(r: Rect): Vec {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
}

function drawSelection(ctx: CanvasRenderingContext2D, env: Env, r: Rect, rotation = 0) {
  const pad = env.S * 0.012
  const s = env.S * 0.011
  ctx.save()
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2)
  ctx.rotate(rotation)
  const x = -r.w / 2 - pad
  const y = -r.h / 2 - pad
  const w = r.w + pad * 2
  const h = r.h + pad * 2
  ctx.strokeStyle = env.theme.selection
  ctx.lineWidth = Math.max(1.5, env.S * 0.0018)
  ctx.strokeRect(x, y, w, h)
  ctx.fillStyle = env.theme.background
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    ctx.fillRect(x + u * w - s / 2, y + v * h - s / 2, s, s)
    ctx.strokeRect(x + u * w - s / 2, y + v * h - s / 2, s, s)
  }
  ctx.restore()
}

function drawSnapGuides(ctx: CanvasRenderingContext2D, env: Env, alpha: number) {
  if (alpha <= 0) return
  const cx = env.W / 2
  const cy = env.H / 2
  const m = env.S * 0.008
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.strokeStyle = '#e03131'
  ctx.lineWidth = Math.max(1.2, env.S * 0.0014)
  ctx.beginPath()
  ctx.moveTo(cx, env.rect.y - env.S * 0.08)
  ctx.lineTo(cx, env.rect.y + env.rect.h + env.S * 0.08)
  ctx.moveTo(env.rect.x - env.S * 0.08, cy)
  ctx.lineTo(env.rect.x + env.rect.w + env.S * 0.08, cy)
  ctx.moveTo(cx - m, cy - m)
  ctx.lineTo(cx + m, cy + m)
  ctx.moveTo(cx + m, cy - m)
  ctx.lineTo(cx - m, cy + m)
  ctx.stroke()
  ctx.restore()
}

/** The scene (logo, selection, guides) or the cursor layer, which is drawn after the toolbar. */
function drawDragged(ctx: CanvasRenderingContext2D, env: Env, t: number, p: Params, layer: 'scene' | 'cursor') {
  const b = timing(env, Number(p.inLength))
  const { stage } = stageAt(t, b)
  const r = env.rect
  const size = cursorSize(env)
  const color = p.who === 'tldraw' ? TLDRAW_CURSOR_COLOR : customerColor(env.logo)
  const name = p.who === 'tldraw' ? 'tldraw' : env.name
  const grab: Vec = { x: r.w * 0.62, y: r.h * 0.6 }
  const home: Vec = { x: r.x + grab.x, y: r.y + grab.y }
  const side = String(p.from) as 'left' | 'bottom' | 'right'
  const start = offscreenPoint(env, side, side === 'bottom' ? 0.35 : 0.62)
  // Start far enough out that the whole logo is off the frame.
  const away: Vec =
    side === 'left' ? { x: -r.w - env.S * 0.05 + grab.x, y: start.y } : side === 'right' ? { x: env.W + env.S * 0.05 + grab.x, y: start.y } : { x: start.x, y: env.H + r.h + grab.y }
  // The cursor is drawn on its own layer, after the toolbar, so it stays in front of it.
  const scene = layer === 'scene'
  const cursor = (tip: Vec, alpha = 1) => {
    if (!scene) drawCursor(ctx, tip, size, color, name, alpha)
  }

  // ── Hold, with the cursor arriving to delete the logo ──
  if (stage === 'hold') {
    if (scene) drawLogo(ctx, env)
    if (t >= b.outStart - 0.4 && t < b.outStart) cursor(travel(offscreenPoint(env, 'right', 0.75), home, progress(t, b.outStart - 0.4, b.outStart)))
    return
  }
  // ── Out: select, delete (with the toolbar's delete button when it's shown), then go and fetch it ──
  if (stage === 'out' || stage === 'gap') {
    const local = t - b.outStart
    if (env.ui) {
      const T = OUT_WITH_UI
      const trash = centre(actionButton(env.W, env.H, 'trash'))
      if (scene && local < T.deleted) {
        drawLogo(ctx, env)
        if (local >= T.select) drawSelection(ctx, env, r)
      }
      if (local < T.leave) cursor(home)
      else if (local < T.arrive) cursor(travel(home, trash, progress(local, T.leave, T.arrive)))
      else if (local < T.release) cursor(trash)
      else cursor(travel(trash, away, progress(t, b.outStart + T.release, b.inStart)))
    } else if (local < OUT_WITHOUT_UI.deleted) {
      if (scene) {
        drawLogo(ctx, env)
        if (local >= OUT_WITHOUT_UI.select) drawSelection(ctx, env, r)
      }
      cursor(home)
    } else {
      cursor(travel(home, away, progress(t, b.outStart + OUT_WITHOUT_UI.deleted, b.inStart)))
    }
    return
  }
  // ── In: drag back to the centre, snap, release, deselect ──
  const dragEnd = lerp(b.inStart, b.inEnd, 0.72)
  const lag = Number(p.lag)
  const path = (tt: number) => {
    const q = easeInOutCubic(progress(tt, b.inStart, dragEnd))
    const mid = { x: lerp(away.x, home.x, 0.55), y: lerp(away.y, home.y, 0.55) - env.S * 0.06 }
    return spline([away, mid, home], q)
  }
  const tip = path(t)
  let logoAt = path(t - lag)
  const near = Math.hypot(logoAt.x - home.x, logoAt.y - home.y) < env.S * 0.03
  const snapping = Boolean(p.snap) && near && t < dragEnd + 0.15
  if (near) logoAt = home
  const ahead = path(t + 1 / 30)
  const speed = (ahead.x - tip.x) / (env.S * 0.02)
  const rotation = (clamp(speed, -1, 1) * Number(p.tilt) * Math.PI) / 180
  const lr: Rect = { x: logoAt.x - grab.x, y: logoAt.y - grab.y, w: r.w, h: r.h }
  if (scene) {
    ctx.save()
    ctx.translate(lr.x + lr.w / 2, lr.y + lr.h / 2)
    ctx.rotate(rotation)
    drawLogo(ctx, env, 1, { x: -lr.w / 2, y: -lr.h / 2, w: lr.w, h: lr.h })
    ctx.restore()
    if (snapping) drawSnapGuides(ctx, env, 1)
    if (t < dragEnd + 0.45) drawSelection(ctx, env, lr, rotation)
  }
  if (t < dragEnd) cursor(tip)
  else {
    // Let go, click empty canvas to deselect, then leave.
    const click = { x: home.x + env.S * 0.22, y: home.y + env.S * 0.16 }
    const exit = offscreenPoint(env, 'right', 0.92)
    if (t < dragEnd + 0.45) cursor(travel(home, click, progress(t, dragEnd + 0.1, dragEnd + 0.45)))
    else cursor(travel(click, exit, progress(t, dragEnd + 0.45, b.inEnd)))
  }
}

/** A collaborator deletes the logo, then drags it back in until it snaps to the centre. */
export const dragged: LabVariant = {
  id: 'dragged',
  title: 'Dragged in',
  description: 'A cursor named after the customer deletes the logo, then drags it back in from the edge until it snaps into the centre.',
  inspiration: 'tldraw multiplayer cursors, selection and snapping; Cursor Party; Liveblocks',
  params: [
    { kind: 'range', key: 'inLength', label: 'Drag time (s)', min: 1.6, max: 4.5, step: 0.1, default: 2.8 },
    { kind: 'select', key: 'from', label: 'Comes from', options: [{ value: 'left', label: 'Left' }, { value: 'bottom', label: 'Bottom' }, { value: 'right', label: 'Right' }], default: 'left' },
    { kind: 'range', key: 'lag', label: 'Drag lag (s)', min: 0, max: 0.2, step: 0.01, default: 0.06 },
    { kind: 'range', key: 'tilt', label: 'Tilt while moving', min: 0, max: 8, step: 0.5, default: 0 },
    { kind: 'toggle', key: 'snap', label: 'Snap guides', default: true },
    { kind: 'select', key: 'who', label: 'Cursor', options: [{ value: 'customer', label: 'Customer name' }, { value: 'tldraw', label: 'tldraw' }], default: 'customer' },
    CELEBRATE_PARAM,
  ],
  settle(env, p) {
    // The logo snaps into place at 72% of the way in, and the selection clears 0.45 s later.
    const b = timing(env, Number(p.inLength))
    return lerp(b.inStart, b.inEnd, 0.72) + 0.45
  },
  ui(env, t, p) {
    const b = timing(env, Number(p.inLength))
    const pressing = Boolean(env.ui) && t >= b.outStart + OUT_WITH_UI.press && t < b.outStart + OUT_WITH_UI.release
    return { tool: 'select', pressed: pressing ? 'trash' : null }
  },
  draw(ctx, env, t, p) {
    drawDragged(ctx, env, t, p, 'scene')
  },
  overlay(ctx, env, t, p) {
    drawDragged(ctx, env, t, p, 'cursor')
  },
}
