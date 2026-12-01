import type { Assets } from '../assets'
import type { PreparedLogo } from '../logo'
import { clamp, seededRandom, type Vec } from '../motion'
import { densify, drawStroke } from '../strokes'
import type { Theme } from '../theme'
import { placeLogo, type Rect } from './kit'

// Not used at the moment: the "× tldraw" end frame was taken out of the editor and lab on
// 1 Dec 2026 ("for now"). Kept, with its tests, so it can come back.

/** Where each part of the "logo × tldraw" lockup sits, in frame coordinates. */
export interface LockupLayout {
  bounds: Rect
  logo: Rect
  cross: Rect
  tldraw: Rect
  /** "× tldraw" sits under the logo instead of beside it. */
  stacked: boolean
}

/**
 * Lays out the lockup around the customer's logo at its "logo alone" size, so switching
 * End on doesn't shrink it. The × and tldraw logo use the proportions of the earlier
 * prototype. A row is used when it fits inside the safe area (10% of the short side on each
 * side), a stack otherwise; the whole lockup shrinks only if the stack still doesn't fit.
 */
export function lockupLayout(W: number, H: number, logoAspect: number, logoSize: number, tldrawAspect: number): LockupLayout {
  const S = Math.min(W, H)
  const base = placeLogo(W, H, { width: logoAspect, height: 1 }, logoSize)
  let lw = base.w
  let lh = base.h
  let th = clamp(0.85 * lh, 0.04 * S, 0.068 * S)
  let tw = th * tldrawAspect
  let cs = 0.66 * th
  let gap = 0.042 * S
  const safeW = W - 0.2 * S
  const safeH = H - 0.2 * S

  const stacked = lw + gap + cs + gap + tw > safeW
  const scale = stacked
    ? Math.min(1, safeW / Math.max(lw, cs + gap * 0.8 + tw), safeH / (lh + gap * 1.1 + th))
    : Math.min(1, safeH / Math.max(lh, th))
  lw *= scale
  lh *= scale
  th *= scale
  tw *= scale
  cs *= scale
  gap *= scale

  const cx = W / 2
  const cy = H / 2
  let logo: Rect
  let cross: Rect
  let tldraw: Rect
  if (!stacked) {
    const x0 = cx - (lw + gap + cs + gap + tw) / 2
    logo = { x: x0, y: cy - lh / 2, w: lw, h: lh }
    cross = { x: x0 + lw + gap, y: cy - cs / 2, w: cs, h: cs }
    tldraw = { x: cross.x + cs + gap, y: cy - th / 2, w: tw, h: th }
  } else {
    const lineGap = gap * 0.8
    const lineW = cs + lineGap + tw
    const y0 = cy - (lh + gap * 1.1 + th) / 2
    logo = { x: cx - lw / 2, y: y0, w: lw, h: lh }
    const lineY = y0 + lh + gap * 1.1
    cross = { x: cx - lineW / 2, y: lineY + (th - cs) / 2, w: cs, h: cs }
    tldraw = { x: cross.x + cs + lineGap, y: lineY, w: tw, h: th }
  }
  return { bounds: union(logo, cross, tldraw), logo, cross, tldraw, stacked }
}

function union(...rects: Rect[]): Rect {
  const x0 = Math.min(...rects.map((r) => r.x))
  const y0 = Math.min(...rects.map((r) => r.y))
  const x1 = Math.max(...rects.map((r) => r.x + r.w))
  const y1 = Math.max(...rects.map((r) => r.y + r.h))
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** The two strokes of the hand-drawn ×, inside `r`. Same shape as the earlier prototype's. */
function crossStrokes(r: Rect, seed: number): Vec[][] {
  const rand = seededRandom(seed + 11)
  const j = () => (rand() - 0.5) * r.w * 0.06
  const a = [
    { x: r.x + r.w * 0.06 + j(), y: r.y + r.h * 0.08 + j() },
    { x: r.x + r.w * 0.52 + j(), y: r.y + r.h * 0.5 + j() },
    { x: r.x + r.w * 0.95 + j(), y: r.y + r.h * 0.93 + j() },
  ]
  const b = [
    { x: r.x + r.w * 0.92 + j(), y: r.y + r.h * 0.06 + j() },
    { x: r.x + r.w * 0.47 + j(), y: r.y + r.h * 0.52 + j() },
    { x: r.x + r.w * 0.07 + j(), y: r.y + r.h * 0.95 + j() },
  ]
  return [densify(a, r.w / 10), densify(b, r.w / 10)]
}

/**
 * Draws the whole lockup into one image, so an animation can treat it exactly like a logo.
 * The image keeps the customer's colours, so anything coloured from the logo stays theirs.
 * The × uses the canvas ink and the tldraw logo the version made for the canvas theme.
 */
export function buildLockupLogo(logo: PreparedLogo, layout: LockupLayout, theme: Theme, assets: Assets, seed: number): PreparedLogo {
  const b = layout.bounds
  const k = Math.min(2, 4096 / Math.max(b.w, b.h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(b.w * k))
  canvas.height = Math.max(1, Math.round(b.h * k))
  const ctx = canvas.getContext('2d')!
  ctx.scale(canvas.width / b.w, canvas.height / b.h)
  ctx.translate(-b.x, -b.y)
  ctx.imageSmoothingQuality = 'high'
  const { logo: lr, tldraw: tr } = layout
  ctx.drawImage(logo.image, lr.x, lr.y, lr.w, lr.h)
  ctx.drawImage(theme.name === 'dark' ? assets.tldrawLogoLight : assets.tldrawLogoDark, tr.x, tr.y, tr.w, tr.h)
  // Same weight as the earlier prototype's × (1.5 × 0.0055 of the frame's short side, which is
  // about 18% of the ×'s width at its usual size).
  const size = Math.max(2, layout.cross.w * 0.18)
  for (const stroke of crossStrokes(layout.cross, seed)) drawStroke(ctx, stroke, { size, color: theme.ink, thinning: 0.25 })
  return { ...logo, image: canvas, width: canvas.width, height: canvas.height }
}
