import { easeInCubic, easeInOutCubic, easeInOutSine, progress, type Vec } from '../motion'
import { PALETTE } from '../theme'
import { beats, contours, drawLogo, drawPolylines, hatchSegments, stageAt, totalLength, type Env, type LabVariant, type Params, type Polyline } from './kit'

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

/**
 * "Plot time" sets the pen speed for the outline, as if the whole drawing ran at that speed.
 * The fill then runs `fillSpeed` times faster on average, eased in and out if chosen.
 */
function timing(env: Env, p: Params) {
  const { lines, outlineLength } = plotPaths(env, p)
  const total = totalLength(lines)
  const resolveTime = p.resolve ? 0.5 : 0
  const plotTime = Number(p.inLength) - resolveTime
  const outlineTime = total > 0 ? (plotTime * outlineLength) / total : 0
  const fillTime = (plotTime - outlineTime) / Number(p.fillSpeed)
  const b = beats(outlineTime + fillTime + resolveTime, 0.7)
  const plotEnd = b.inEnd - resolveTime
  // Scale both phases if the loop's 7.2 s cap shortened the plot.
  const squeeze = (plotEnd - b.inStart) / (outlineTime + fillTime)
  const fillStart = b.inStart + outlineTime * squeeze
  return { lines, outlineLength, total, resolveTime, b, plotEnd, fillStart }
}

/** A pen plotter outlines the logo, hatches the fill, and the paper feeds away. */
export const plotter: LabVariant = {
  id: 'plotter',
  title: 'Plotter',
  description: 'A pen plotter traces the logo’s outlines at a steady speed, then hatches the fill line by line, speeding up and slowing down. The paper feeds out to loop.',
  inspiration: 'Pen plotters and early computer art: Vera Molnár, Frieder Nake, AxiDraw drawings',
  params: [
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
  ],
  settle(env, p) {
    return timing(env, p).b.inEnd
  },
  draw(ctx, env, t, p) {
    const { lines, outlineLength, total, b, plotEnd, fillStart } = timing(env, p)
    const { stage, p: sp } = stageAt(t, b)
    const color = inkColor(env, p)
    const pen = env.S * Number(p.pen) * 0.01
    const resolveOn = Boolean(p.resolve)

    const finished = (alphaPlot: number, alphaLogo: number) => {
      if (alphaPlot > 0) {
        ctx.save()
        ctx.globalAlpha *= alphaPlot
        drawPolylines(ctx, lines, total, pen, color)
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
      if (p.travel) drawTravel(ctx, env, lines, budget, color)
      const at = drawPolylines(ctx, lines, budget, pen, color)
      if (at) drawPenHead(ctx, env, at, color)
    } else {
      const k = easeInOutCubic(progress(t, plotEnd, b.inEnd))
      finished(resolveOn ? 1 - k : 1, resolveOn ? k : 0)
    }
  },
}
