import { describe, expect, it } from 'vitest'
import { THEMES } from '../theme'
import { landingMarkState } from './common'
import { dragged } from './dragged'
import { highlighter } from './highlighter'
import { defaults, type Env } from './kit'
import { zoom } from './zoom'

/** Just enough of an environment for the timing functions, which don't draw. */
function env(ui: boolean): Env {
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
    ui,
  }
}

describe('Dragged in with the toolbar', () => {
  const p = defaults(dragged)
  it('keeps the select tool and presses delete in the action bar to delete the logo', () => {
    const e = env(true)
    expect(dragged.ui!(e, 0.5, p)).toEqual({ tool: 'select', pressed: null })
    expect(dragged.ui!(e, 1.55, p)).toEqual({ tool: 'select', pressed: 'trash' })
    expect(dragged.ui!(e, 1.7, p).pressed).toBeNull()
  })

  it('never presses anything when the toolbar is hidden', () => {
    const e = env(false)
    for (const t of [0.5, 1.55, 3, 6]) expect(dragged.ui!(e, t, p).pressed ?? null).toBeNull()
  })
})

describe('Highlighter reveal', () => {
  const p = defaults(highlighter)
  it('shows the eraser while erasing and the highlighter while uncovering', () => {
    const e = env(true)
    expect(highlighter.ui!(e, 0.3, p).tool).toBe('select')
    expect(highlighter.ui!(e, 1.3, p).tool).toBe('eraser')
    expect(highlighter.ui!(e, 2.6, p).tool).toBe('highlighter')
    expect(highlighter.ui!(e, 7.5, p).tool).toBe('select')
  })
})

describe('Zoom', () => {
  const p = defaults(zoom)
  it('shows the hand tool while the camera moves', () => {
    const e = env(true)
    expect(zoom.ui!(e, 0.5, p).tool).toBe('select')
    expect(zoom.ui!(e, 2, p).tool).toBe('hand')
    expect(zoom.ui!(e, 7.5, p).tool).toBe('select')
  })
})

describe('landingMarkState', () => {
  it('is off before the logo lands and after the marks have flown out', () => {
    expect(landingMarkState(3.9, 4)).toBeNull()
    expect(landingMarkState(4.61, 4)).toBeNull()
  })

  it('grows the marks out first, then lets them fly off', () => {
    const early = landingMarkState(4.08, 4)!
    const late = landingMarkState(4.45, 4)!
    expect(early.tail).toBe(0)
    expect(early.head).toBeGreaterThan(0)
    expect(late.tail).toBeGreaterThan(0)
    expect(late.head).toBeGreaterThanOrEqual(late.tail)
  })

  it('eases out exponentially as the marks grow and as they fly off', () => {
    // Growing: 0 to 0.18 s after landing. Flying off: 0.18 to 0.6 s.
    // An exponential ease-out covers half the distance in the first tenth of the time,
    // and nearly all of it by halfway.
    const grow = (f: number) => landingMarkState(4 + 0.18 * f, 4)!.head
    const fly = (f: number) => landingMarkState(4 + 0.18 + 0.42 * f, 4)!.tail
    expect(grow(0.1)).toBeCloseTo(0.5, 2)
    expect(grow(0.5)).toBeGreaterThan(0.96)
    expect(fly(0.1)).toBeCloseTo(0.5, 2)
    expect(fly(0.5)).toBeGreaterThan(0.96)
  })

  it('has finished well before the loop point for the latest possible landing', () => {
    expect(landingMarkState(7.95, 7.2)).toBeNull()
  })
})
