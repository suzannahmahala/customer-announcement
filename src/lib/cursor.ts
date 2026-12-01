import { SANS_FONT } from './assets'
import type { Vec } from './motion'

// A pointer like tldraw’s collaborator cursors, in a 28-unit box with the tip at (5, 3).
// Made on first use, so this module can be imported where Path2D doesn't exist (unit tests).
let pointer: Path2D | null = null
const POINTER_PATH = 'M5 3 L5 22 L10 17 L13.5 25 L17 23.5 L13.5 15.8 L20.5 15.8 Z'

/**
 * Draws a collaborator cursor with its name tag. `size` is the pointer height
 * in pixels; the tag scales with it.
 */
export function drawCursor(ctx: CanvasRenderingContext2D, tip: Vec, size: number, color: string, name: string, alpha = 1) {
  if (alpha <= 0) return
  const k = size / 24
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(tip.x - 5 * k, tip.y - 3 * k)
  ctx.scale(k, k)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1.8
  ctx.strokeStyle = '#ffffff'
  ctx.fillStyle = color
  pointer ??= new Path2D(POINTER_PATH)
  ctx.stroke(pointer)
  ctx.fill(pointer)
  ctx.restore()

  if (!name) return
  ctx.save()
  ctx.globalAlpha *= alpha
  const fontSize = size * 0.5
  ctx.font = `500 ${fontSize}px ${SANS_FONT}`
  const padX = fontSize * 0.55
  const tagH = fontSize * 1.65
  const tagW = ctx.measureText(name).width + padX * 2
  const x = tip.x + size * 0.62
  const y = tip.y + size * 0.88
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, tagW, tagH, tagH * 0.3)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'middle'
  ctx.fillText(name, x + padX, y + tagH / 2 + fontSize * 0.04)
  ctx.restore()
}
