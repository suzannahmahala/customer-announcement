import { describe, expect, it } from 'vitest'
import { THEMES } from '../theme'
import { cornerMarkState, landingMarks, landingMarkState, markColour } from './common'
import { layoutText, type CaptionPosition } from './caption'
import { canvasUiLayout } from './canvasUi'
import { noteBounds } from './note'
import { FORMATS } from '../types'
import { placeLogo, type Rect } from './kit'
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

describe('landingMarks', () => {
  const measure = (text: string, fontSize: number) => [...text].length * fontSize * 0.5
  /** An environment with the logo placed, and a handwritten note if `position` is given. */
  function placed(W: number, H: number, aspect: number, position: CaptionPosition | null, ui = false): Env {
    const reserve = ui ? canvasUiLayout(W, H).reserve : 0
    const art = placeLogo(W, H, { width: aspect, height: 1 }, 1)
    const out = layoutText(W, H, art, { text: position ? 'Welcome Replit!' : '', position: position ?? 'below', style: 'handwritten', color: '#000' }, { plain: measure, hand: measure }, reserve)
    return { ...env(ui), W, H, S: Math.min(W, H), rect: out.rect, note: out.note }
  }
  const end = (m: { start: { x: number; y: number }; dir: { x: number; y: number }; len: number }) => ({ x: m.start.x + m.dir.x * m.len, y: m.start.y + m.dir.y * m.len })
  const inside = (r: Rect, p: { x: number; y: number }) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h

  it('puts three marks either side of the logo when there is no handwritten note', () => {
    const marks = landingMarks(placed(1920, 1080, 3, null))
    expect(marks).toHaveLength(6)
    expect(marks.filter((m) => m.dir.x < 0)).toHaveLength(3)
    expect(marks.filter((m) => m.dir.x > 0)).toHaveLength(3)
  })

  it('puts one set of three marks at the corner opposite a handwritten note below and to the right', () => {
    const e = placed(1920, 1080, 3, 'below')
    const marks = landingMarks(e)
    expect(marks).toHaveLength(3)
    for (const m of marks) {
      expect(m.dir.x).toBeLessThan(0.1)
      expect(m.dir.y).toBeLessThan(0.1)
      expect(m.start.x).toBeLessThan(e.rect.x + e.rect.w * 0.25)
      expect(m.start.y).toBeLessThan(e.rect.y + e.rect.h * 0.25)
    }
  })

  it('moves them to the bottom-left corner when the note is above and to the right', () => {
    const e = placed(1920, 1080, 3, 'above')
    for (const m of landingMarks(e)) {
      expect(m.dir.x).toBeLessThan(0.1)
      expect(m.dir.y).toBeGreaterThan(-0.1)
      expect(m.start.y).toBeGreaterThan(e.rect.y + e.rect.h * 0.75)
    }
  })

  it('keeps every mark in the frame, off the logo and the note, and clear of the toolbar', () => {
    const failures: string[] = []
    for (const f of FORMATS) {
      for (const aspect of [6, 3, 1, 0.5]) {
        for (const position of ['above', 'below', null] as (CaptionPosition | null)[]) {
          for (const ui of [false, true]) {
            const e = placed(f.width, f.height, aspect, position, ui)
            const bottom = ui ? f.height - canvasUiLayout(f.width, f.height).reserve : f.height
            const label = `${f.ratio} aspect ${aspect} ${position ?? 'no note'} ${ui ? 'toolbar' : ''}`
            for (const m of landingMarks(e)) {
              for (const p of [m.start, end(m)]) {
                if (p.x < 0 || p.x > f.width || p.y < 0 || p.y > bottom) failures.push(`${label}: mark outside`)
                if (inside(e.rect, p)) failures.push(`${label}: mark on the logo`)
                if (e.note && inside(noteBounds(e.note), p)) failures.push(`${label}: mark on the note`)
              }
            }
          }
        }
      }
    }
    expect([...new Set(failures)]).toEqual([])
  })
})

describe('cornerMarkState', () => {
  it('shows the marks in full at the loop point', () => {
    for (const i of [0, 1, 2]) expect(cornerMarkState(0, 4, i)).toEqual({ head: 1, tail: 0, alpha: 1 })
  })

  it('fades them out with the text as the logo leaves, and hides them while it is away', () => {
    const a = cornerMarkState(1.15, 4, 0)!.alpha
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(1)
    expect(cornerMarkState(2, 4, 0)).toBeNull()
  })

  it('draws the three marks one after another, as three quick strokes', () => {
    const heads = (t: number) => [0, 1, 2].map((i) => cornerMarkState(t, 4, i)?.head ?? 0)
    // The first is under way before the second starts, and the second before the third.
    const [a, b, c] = heads(4.05)
    expect(a).toBeGreaterThan(0)
    expect(b).toBe(0)
    expect(c).toBe(0)
    const [, b2, c2] = heads(4.14)
    expect(b2).toBeGreaterThan(0)
    expect(c2).toBe(0)
    expect(heads(4.6)).toEqual([1, 1, 1])
    expect(cornerMarkState(6, 4, 2)).toEqual({ head: 1, tail: 0, alpha: 1 })
  })

  it('has finished drawing all three before the loop ends for the latest possible start', () => {
    for (const i of [0, 1, 2]) expect(cornerMarkState(7.99, 7.55, i)).toEqual({ head: 1, tail: 0, alpha: 1 })
  })
})

describe('celebration line colours', () => {
  const line = { start: { x: 0, y: 0 }, dir: { x: 1, y: 0 }, len: 10, bend: 0, tone: 'yellow' } as const

  it('are tldraw’s shape colours, in the light or dark version to match the canvas', () => {
    expect(markColour(line, THEMES.light, 'tldraw', '#123456')).toBe('#f1ac4b')
    expect(markColour(line, THEMES.dark, 'tldraw', '#123456')).toBe('#ffc034')
  })

  it('are the logo’s colour when that is chosen (the lab), on either canvas', () => {
    expect(markColour(line, THEMES.dark, 'logo', '#123456')).toBe('#123456')
  })
})
