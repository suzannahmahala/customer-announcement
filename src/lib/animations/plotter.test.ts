import { describe, expect, it } from 'vitest'
import { polyline, type Polyline } from './kit'
import { defaults } from './kit'
import { plotStyle, plotter, scribbleFromRuns } from './plotter'

/**
 * Hatch runs as the hatching produces them: line by line across the whole logo, alternating
 * direction, so each line crosses both shapes. Shape A spans x 100 – 200, shape B 300 – 400.
 */
function runsAcrossTwoShapes(): Polyline[] {
  const runs: Polyline[] = []
  for (let i = 0; i < 6; i++) {
    const y = i * 10
    const a = [{ x: 100, y }, { x: 200, y }]
    const b = [{ x: 300, y }, { x: 400, y }]
    if (i % 2 === 0) runs.push(polyline(a), polyline(b))
    else runs.push(polyline([b[1], b[0]]), polyline([a[1], a[0]]))
  }
  return runs
}
const shapeOf = (p: { x: number }) => (p.x < 250 ? 1 : 2)

describe('Plotter, scribble style', () => {
  it('fills one shape completely before moving to the next, left to right', () => {
    const strokes = scribbleFromRuns(runsAcrossTwoShapes(), shapeOf, { S: 1000, spacing: 10, size: 6 })
    const shapes = strokes.map((s) => shapeOf(s.points[0]))
    expect(shapes).toEqual([...shapes].sort())
    expect(shapes[0]).toBe(1)
    for (const s of strokes) for (const q of s.points) expect(shapeOf(q)).toBe(shapeOf(s.points[0]))
  })

  it('zigzags through each shape without lifting the pen', () => {
    const strokes = scribbleFromRuns(runsAcrossTwoShapes(), shapeOf, { S: 1000, spacing: 10, size: 6 })
    // One continuous stroke per shape.
    expect(strokes).toHaveLength(2)
    expect(strokes.every((s) => s.size === 6)).toBe(true)
  })

  it('lifts the pen between two runs on the same line', () => {
    // A shape with a hole: each line has two runs in the same shape.
    const runs = [polyline([{ x: 0, y: 0 }, { x: 40, y: 0 }]), polyline([{ x: 60, y: 0 }, { x: 100, y: 0 }])]
    const strokes = scribbleFromRuns(runs, () => 1, { S: 1000, spacing: 10, size: 6 })
    expect(strokes).toHaveLength(2)
  })
})

describe('Drawn styles', () => {
  it('offers two styles, Sketchy and Precise', () => {
    const def = plotter.params.find((d) => d.key === 'style')
    expect(def?.kind === 'select' ? def.options.map((o) => o.value) : []).toEqual(['sketchy', 'precise'])
  })

  it('draws Precise with only the pen’s own lines: no faint pen-up moves between them', () => {
    expect(defaults(plotter).travel).toBe(false)
  })

  it('draws a video saved with the old Scribble style as Sketchy, which now has its hatching', () => {
    expect(plotStyle({ style: 'scribble' })).toBe('sketchy')
    expect(plotStyle({ style: 'precise' })).toBe('precise')
  })
})
