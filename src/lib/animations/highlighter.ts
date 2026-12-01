import { easeInOutCubic, lerp, progress, seededRandom, type Vec } from '../motion'
import { densify, drawStroke, pointAlong, wobble } from '../strokes'
import { beats, drawLogo, drawMasked, memo, stageAt, type LabVariant } from './kit'
import { eraseOut, tldrawCursor, travel } from './common'

const COLORS: Record<string, string> = {
  yellow: 'rgba(255, 221, 0, 0.6)',
  green: 'rgba(80, 230, 120, 0.5)',
  blue: 'rgba(90, 200, 255, 0.5)',
  pink: 'rgba(255, 120, 210, 0.45)',
}

/** Highlighter passes reveal the logo underneath, then the highlight fades. */
export const highlighter: LabVariant = {
  id: 'highlighter',
  title: 'Highlighter reveal',
  description: 'Back-and-forth highlighter strokes uncover the logo as they pass, then the highlight fades and leaves the logo.',
  inspiration: 'tldraw’s highlighter tool; tldraw computer launch; Rough Notation',
  params: [
    { kind: 'range', key: 'inLength', label: 'Reveal time (s)', min: 1.5, max: 4.5, step: 0.1, default: 2.8 },
    { kind: 'range', key: 'passes', label: 'Passes', min: 1, max: 6, step: 1, default: 3 },
    { kind: 'select', key: 'color', label: 'Colour', options: Object.keys(COLORS).map((c) => ({ value: c, label: c[0].toUpperCase() + c.slice(1) })), default: 'yellow' },
    { kind: 'range', key: 'linger', label: 'Highlight lingers (s)', min: 0, max: 1.5, step: 0.05, default: 0.6 },
    { kind: 'toggle', key: 'cursor', label: 'Show cursor', default: true },
  ],
  settle(_env, p) {
    // The last highlighter pass has uncovered the whole logo; the highlight then lingers and fades.
    const b = beats(Number(p.inLength))
    return b.inEnd - Number(p.linger) - 0.3
  },
  draw(ctx, env, t, p) {
    const b = beats(Number(p.inLength))
    const { stage } = stageAt(t, b)
    const r = env.rect
    const passes = Number(p.passes)
    const strokeSize = (r.h / passes) * 1.35 + env.S * 0.01
    const path = memo(env, `hl:${passes}`, () => {
      const rand = seededRandom(env.seed + 41)
      const pts: Vec[] = []
      const pad = env.S * 0.025
      for (let i = 0; i < passes; i++) {
        const y = r.y + (r.h * (i + 0.5)) / passes + (rand() - 0.5) * r.h * 0.04
        const left = r.x - pad + (rand() - 0.5) * pad
        const right = r.x + r.w + pad + (rand() - 0.5) * pad
        if (i % 2 === 0) pts.push({ x: left, y }, { x: right, y: y + (rand() - 0.5) * r.h * 0.05 })
        else pts.push({ x: right, y }, { x: left, y: y + (rand() - 0.5) * r.h * 0.05 })
      }
      return wobble(densify(pts, env.S * 0.01), env.S * 0.003, env.seed + 42)
    })
    const color = COLORS[String(p.color)] ?? COLORS.yellow
    const withCursor = Boolean(p.cursor)
    const blend = env.theme.name === 'light' ? 'multiply' : 'screen'

    if (stage === 'hold') {
      drawLogo(ctx, env)
      if (withCursor && t >= b.outStart - 0.35) eraseOut(ctx, env, t, b, true)
      return
    }
    if (stage === 'out' || stage === 'gap') {
      const { logoAlpha } = eraseOut(ctx, env, t, b, withCursor)
      drawLogo(ctx, env, logoAlpha)
      if (withCursor && stage === 'gap') tldrawCursor(ctx, env, travel({ x: r.x + r.w, y: r.y + r.h }, path[0], progress(t, b.outEnd, b.inStart)))
      return
    }

    const linger = Number(p.linger)
    const sweepEnd = b.inEnd - linger - 0.3
    const amount = easeInOutCubic(progress(t, b.inStart, sweepEnd))
    const fade = progress(t, sweepEnd + linger, b.inEnd)
    // The highlight itself, behind the logo.
    ctx.save()
    ctx.globalCompositeOperation = blend
    drawStroke(ctx, path, { size: strokeSize, color, thinning: 0, alpha: 1 - fade }, amount)
    ctx.restore()
    // The logo, only where the highlighter has been.
    if (amount >= 1) drawLogo(ctx, env)
    else drawMasked(ctx, env, (m) => drawStroke(m, path, { size: strokeSize, color: '#000', thinning: 0 }, amount), 1, 'reveal')
    if (withCursor) {
      if (t < sweepEnd) tldrawCursor(ctx, env, pointAlong(path, amount))
      else tldrawCursor(ctx, env, travel(path[path.length - 1], { x: env.W + env.S * 0.12, y: env.H * 0.8 }, progress(t, sweepEnd, lerp(sweepEnd, b.inEnd, 0.7))))
    }
  },
}
