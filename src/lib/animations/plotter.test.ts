import { describe, expect, it } from 'vitest'
import { THEMES } from '../theme'
import { defaults, type Env } from './kit'
import { plotter, scribbleStrokes } from './plotter'

/** Just enough of an environment for the scribble path and timing, which don't draw. */
function env(): Env {
  return {
    W: 1920,
    H: 1080,
    S: 1080,
    logo: { width: 3, height: 1 } as Env['logo'],
    rect: { x: 623, y: 428, w: 673, h: 224 },
    theme: THEMES.light,
    brand: '#ff3c00',
    name: 'Replit',
    seed: 1,
    cache: new Map(),
  }
}

describe('Plotter, scribble style (as on X)', () => {
  const p = { ...defaults(plotter), style: 'scribble' }

  it('scribbles across the whole logo from left to right, cut to its shape', () => {
    const e = env()
    const strokes = scribbleStrokes(e, p)
    const first = strokes[0].points[0]
    const last = strokes[strokes.length - 1].points.at(-1)!
    expect(first.x).toBeLessThan(e.rect.x)
    expect(last.x).toBeGreaterThan(e.rect.x + e.rect.w)
    expect(strokes.every((s) => s.shading)).toBe(true)
    // Each stroke picks up where the last one left off: one continuous line.
    for (let i = 1; i < strokes.length; i++) expect(strokes[i].points[0]).toEqual(strokes[i - 1].points.at(-1))
  })

  it('draws diagonal strokes that lean the same way, from the bottom up to the right', () => {
    const e = env()
    const pts = scribbleStrokes(e, p).flatMap((s) => s.points)
    const top = pts.filter((q) => q.y < e.rect.y + e.rect.h * 0.1)
    const bottom = pts.filter((q) => q.y > e.rect.y + e.rect.h * 0.9)
    // The tops sit to the right of the bottoms: "/" strokes.
    const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
    expect(avg(top.map((q) => q.x))).toBeGreaterThan(avg(bottom.map((q) => q.x)) + e.rect.h * 0.2)
  })

  it('lets the real logo crossfade in after the scribble, and settles once it has', () => {
    const e = env()
    // The crossfade takes 0.5 s: the pen has stopped well before the logo has settled.
    const settle = plotter.settle(e, p)
    expect(plotter.ui!(e, settle - 0.6, p).tool).toBe('draw')
    expect(plotter.ui!(e, settle - 0.3, p).tool).toBe('select')
  })
})
