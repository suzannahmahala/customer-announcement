import { describe, expect, it } from 'vitest'
import { FORMATS } from '../types'
import { layoutText, type CaptionPosition, type Measures } from './caption'
import { canvasUiLayout } from './canvasUi'
import { placeLogo, type Rect } from './kit'
import { effectiveNoteColor, measureNote, noteBounds, noteColor, noteColorOptions, noteFinish, noteState, NOTE_SIZE } from './note'
import { landingMarks } from './common'
import { PALETTE, THEMES } from '../theme'
import type { Vec } from '../motion'

/** Stand-in for canvas text measuring: every character is half the font size wide. */
const measure = (text: string, fontSize: number) => [...text].length * fontSize * 0.5
const measures: Measures = { plain: measure, hand: measure }

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}
function contains(r: Rect, p: Vec) {
  return p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h
}
/** Lines of every length the editor allows, short to the 60-character limit. */
const LINES = ['Welcome!', 'Welcome, Replit', 'Welcome to the tldraw family, Replit', 'A much longer line of text that has to shrink to fit the fra']

function pathLength(points: Vec[]) {
  let n = 0
  for (let i = 1; i < points.length; i++) n += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
  return n
}

/** Distance from a point to a rectangle; 0 inside it. */
function distance(r: Rect, p: Vec) {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w))
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h))
  return Math.hypot(dx, dy)
}

describe('handwritten note layout', () => {
  const W = 1920
  const H = 1080
  const art = { x: 623, y: 428, w: 673, h: 224 }
  const spec = { text: 'Welcome!', position: 'above', style: 'handwritten', color: '#4465e9' } as const

  it('puts a handwritten note above and to the right, with the arrow ending at the logo', () => {
    const { rect, caption, note } = layoutText(W, H, art, spec, measures)
    expect(caption).toBeNull()
    expect(note).not.toBeNull()
    const b = noteBounds(note!)
    expect(b.y + b.h).toBeLessThanOrEqual(rect.y)
    expect(note!.x).toBeGreaterThan(rect.x + rect.w / 2)
    const tip = note!.arrow[note!.arrow.length - 1]
    expect(tip.x).toBeGreaterThanOrEqual(rect.x)
    expect(tip.x).toBeLessThanOrEqual(rect.x + rect.w)
    expect(tip.y).toBeLessThanOrEqual(rect.y)
    expect(tip.y).toBeGreaterThanOrEqual(rect.y - 0.05 * H)
  })

  it('puts a note set below under the logo, with the arrow ending at the logo', () => {
    const { rect, note } = layoutText(W, H, art, { ...spec, position: 'below' }, measures)
    const b = noteBounds(note!)
    expect(b.y).toBeGreaterThanOrEqual(rect.y + rect.h)
    const tip = note!.arrow[note!.arrow.length - 1]
    expect(tip.y).toBeGreaterThanOrEqual(rect.y + rect.h)
    expect(tip.y).toBeLessThanOrEqual(rect.y + rect.h + 0.05 * H)
  })

  /** Every format, logo shape, position, toolbar and line length. */
  function everyLayout(check: (label: string, out: ReturnType<typeof layoutText>, W: number, H: number, S: number, reserve: number, position: CaptionPosition) => void) {
    for (const f of FORMATS) {
      const { width: W, height: H } = f
      const S = Math.min(W, H)
      for (const aspect of [4, 1, 0.5]) {
        for (const position of ['above', 'below'] as CaptionPosition[]) {
          for (const reserve of [0, canvasUiLayout(W, H).reserve]) {
            for (const text of LINES) {
              const art = placeLogo(W, H, { width: aspect, height: 1 }, 1)
              const out = layoutText(W, H, art, { text, position, style: 'handwritten', color: '#000' }, measures, reserve)
              check(`${f.ratio} aspect ${aspect} ${position} reserve ${Math.round(reserve)} ${text.length}`, out, W, H, S, reserve, position)
            }
          }
        }
      }
    }
  }

  it('keeps every part in the frame and apart, in every format', () => {
    const failures: string[] = []
    everyLayout((label, out, W, H, S, reserve) => {
      const note = out.note!
      const b = noteBounds(note)
      if (b.x < 0.02 * S || b.x + b.w > W - 0.02 * S) failures.push(`${label}: note off the side`)
      if (b.y < 0.03 * S - 0.5 || b.y + b.h > H - reserve + 0.5) failures.push(`${label}: note off the top, or over the toolbar`)
      // The celebration lines stay inside the frame too.
      const marks = landingMarks({ W, H, S, rect: out.rect, seed: 0, note: out.note, ui: reserve > 0 })
      if (marks.some((m) => Math.min(m.start.y, m.start.y + m.dir.y * m.len) < 0.02 * S)) failures.push(`${label}: celebration lines off the top`)
      if (overlaps(b, out.rect)) failures.push(`${label}: note over the logo`)
      if ([...note.arrow, ...note.heads[0], ...note.heads[1]].some((p) => p.x < 0 || p.x > W || p.y < 0 || p.y > H)) failures.push(`${label}: arrow off the frame`)
      if (note.arrow.slice(2).some((p) => contains(b, p))) failures.push(`${label}: arrow through the note`)
      const tip = note.arrow[note.arrow.length - 1]
      if (distance(out.rect, tip) > 0.06 * S) failures.push(`${label}: arrow doesn't reach the logo`)
    })
    expect(failures).toEqual([])
  })

  it('draws an arrow that reads as one in every format: a shaft well longer than its head, pointing into the logo', () => {
    const failures: string[] = []
    everyLayout((label, out, _W, _H, S, _reserve, position) => {
      const note = out.note!
      const shaft = pathLength(note.arrow)
      const [from, to] = note.heads[0]
      const head = Math.hypot(to.x - from.x, to.y - from.y)
      if (!(shaft >= 0.1 * S)) failures.push(`${label}: shaft ${(shaft / S).toFixed(3)} S long`)
      if (!(shaft >= 2.5 * head)) failures.push(`${label}: shaft only ${(shaft / head).toFixed(1)}× the head`)
      // The last stretch heads towards the logo (up from below, down from above), more than sideways.
      const a = note.arrow[note.arrow.length - 3]
      const b = note.arrow[note.arrow.length - 1]
      const towards = position === 'below' ? a.y - b.y : b.y - a.y
      if (!(towards > Math.abs(b.x - a.x))) failures.push(`${label}: arrives side-on`)
    })
    expect(failures).toEqual([])
  })
})

describe('handwritten note keeps the logo centred', () => {
  it('leaves the logo in the middle of the frame (between the top and the toolbar when it’s shown), in every format, above or below', () => {
    const failures: string[] = []
    for (const f of FORMATS) {
      const { width: W, height: H } = f
      for (const aspect of [4, 1, 0.5]) {
        for (const position of ['above', 'below'] as CaptionPosition[]) {
          for (const reserve of [0, canvasUiLayout(W, H).reserve]) {
            for (const text of LINES) {
              const art = placeLogo(W, H, { width: aspect, height: 1 }, 1)
              const out = layoutText(W, H, art, { text, position, style: 'handwritten', color: '#000' }, measures, reserve)
              const cy = out.rect.y + out.rect.h / 2
              const cx = out.rect.x + out.rect.w / 2
              if (Math.abs(cy - (reserve ? canvasUiLayout(W, H).toolbar.y / 2 : H / 2)) > 0.5 || Math.abs(cx - W / 2) > 0.5) failures.push(`${f.ratio} ${aspect} ${position} ${Math.round(reserve)} ${text.length}: logo middle at ${Math.round(cy)}`)
            }
          }
        }
      }
    }
    expect(failures).toEqual([])
  })

  it('keeps the logo its usual size when there is room, shortening the arrow before shrinking it', () => {
    // 16:9 without the toolbar: plenty of room under a wide logo.
    const art = placeLogo(1920, 1080, { width: 3, height: 1 }, 1)
    const out = layoutText(1920, 1080, art, { text: 'Welcome Replit!', position: 'below', style: 'handwritten', color: '#000' }, measures)
    expect(out.rect.h).toBeCloseTo(art.h, 5)
  })
})

describe('handwritten note without celebration lines', () => {
  it('centres the logo, arrow and note together, in every format, above or below, with or without the tldraw UI', () => {
    const failures: string[] = []
    for (const f of FORMATS) {
      const { width: W, height: H } = f
      for (const aspect of [4, 1, 0.5]) {
        for (const position of ['above', 'below'] as CaptionPosition[]) {
          for (const reserve of [0, canvasUiLayout(W, H).reserve]) {
            for (const text of LINES) {
              const label = `${f.ratio} aspect ${aspect} ${position} reserve ${Math.round(reserve)} ${text.length}`
              const art = placeLogo(W, H, { width: aspect, height: 1 }, 1)
              const out = layoutText(W, H, art, { text, position, style: 'handwritten', color: '#000', marks: false }, measures, reserve)
              const note = out.note!
              const b = noteBounds(note)
              const points = [...note.arrow, ...note.heads[0], ...note.heads[1]]
              const left = Math.min(out.rect.x, b.x, ...points.map((p) => p.x))
              const right = Math.max(out.rect.x + out.rect.w, b.x + b.w, ...points.map((p) => p.x))
              const top = Math.min(out.rect.y, b.y, ...points.map((p) => p.y))
              const bottom = Math.max(out.rect.y + out.rect.h, b.y + b.h, ...points.map((p) => p.y))
              const dx = (left + right) / 2 - W / 2
              const dy = (top + bottom) / 2 - (reserve ? canvasUiLayout(W, H).toolbar.y / 2 : H / 2)
              if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) failures.push(`${label}: off centre by ${Math.round(dx)}, ${Math.round(dy)}`)
              if (left < 0 || right > W || top < 0.03 * Math.min(W, H) - 0.5 || bottom > H - reserve + 0.5) failures.push(`${label}: outside the frame or over the tldraw UI`)
              if (overlaps(b, out.rect)) failures.push(`${label}: note over the logo`)
            }
          }
        }
      }
    }
    expect(failures).toEqual([])
  })
})

describe('handwritten note balances the landing marks', () => {
  /** The gap from the left edge to the marks, and from the end of the text to the right edge. */
  function margins(W: number, H: number, aspect: number, text: string, reserve = 0) {
    const art = placeLogo(W, H, { width: aspect, height: 1 }, 1)
    const out = layoutText(W, H, art, { text, position: 'below', style: 'handwritten', color: '#000', seed: 1 }, measures, reserve)
    const S = Math.min(W, H)
    const marks = landingMarks({ W, H, S, rect: out.rect, seed: 1, note: out.note, ui: reserve > 0 })
    const left = Math.min(...marks.flatMap((m) => [m.start.x, m.start.x + m.dir.x * m.len]))
    const b = noteBounds(out.note!)
    return { left, right: W - (b.x + b.w), S, out, marks }
  }

  it('moves a long line left so the gap after it matches the gap before the landing marks', () => {
    for (const [W, H] of [[1440, 1080], [1920, 1080], [1080, 1080]]) {
      const reserve = canvasUiLayout(W, H).reserve
      const m = margins(W, H, 3.5, 'Welcome, Replit', reserve)
      expect(Math.abs(m.left - m.right)).toBeLessThan(0.01 * m.S)
      // The marks are still on the left, opposite the note.
      for (const k of m.marks) expect(k.dir.x).toBeLessThan(0.1)
    }
  })

  it('leaves a short line where it was', () => {
    const m = margins(1920, 1080, 3.5, 'Hello')
    expect(m.right).toBeGreaterThan(m.left)
  })
})

describe('handwritten note size follows the length of the line', () => {
  it('writes a short line at the largest size', () => {
    expect(measureNote(1920, 1080, 'Welcome, Replit', measure).size).toBeCloseTo(1080 * NOTE_SIZE.max, 5)
  })

  it('writes each longer line smaller, down to the smallest size', () => {
    const sizes = LINES.slice(1).map((l) => measureNote(1920, 1080, l, measure).size)
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThan(sizes[i - 1])
    expect(sizes[sizes.length - 1]).toBeCloseTo(1080 * NOTE_SIZE.min, 5)
  })
})

describe('noteFinish', () => {
  it('is when the arrow has finished drawing: after the text, then the arrow', () => {
    // 8 characters: 0.71 s of writing, then 0.35 s of arrow.
    expect(noteFinish(4, 8)).toBeCloseTo(4 + 0.71 + 0.35, 5)
  })

  it('leaves time for the landing marks before the loop ends, for the latest landing and the longest text', () => {
    expect(noteFinish(7.2, 60)).toBeLessThanOrEqual(8 - 0.4)
  })
})

describe('noteState', () => {
  // 8 characters: writing takes 0.35 + 0.045 × 8 = 0.71 s, then the arrow 0.35 s.
  const write = 0.71

  it('shows the whole note at the loop point', () => {
    expect(noteState('fade', 0, 4, 8)).toEqual({ alpha: 1, write: 1, arrow: 1 })
  })

  it('fades the note out as the logo leaves', () => {
    const a = noteState('fade', 1.15, 4, 8).alpha
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(1)
    expect(noteState('fade', 2, 4, 8).alpha).toBe(0)
  })

  it('writes the text, then draws the arrow', () => {
    const writing = noteState('fade', 4.2, 4, 8)
    expect(writing.alpha).toBe(1)
    expect(writing.write).toBeGreaterThan(0)
    expect(writing.write).toBeLessThan(1)
    expect(writing.arrow).toBe(0)
    const pointing = noteState('fade', 4 + write + 0.1, 4, 8)
    expect(pointing.write).toBe(1)
    expect(pointing.arrow).toBeGreaterThan(0)
    expect(pointing.arrow).toBeLessThan(1)
  })

  it('has finished before the loop ends for the latest landing and the longest text', () => {
    expect(noteState('fade', 7.95, 7.2, 60)).toEqual({ alpha: 1, write: 1, arrow: 1 })
  })

  it('keeps "always" notes fully drawn', () => {
    for (const t of [0, 2, 4.2, 7.9]) expect(noteState('always', t, 4, 8)).toEqual({ alpha: 1, write: 1, arrow: 1 })
  })
})

describe('noteColor', () => {
  it('uses tldraw blue and violet, or their lighter versions on a dark canvas', () => {
    expect(noteColor('blue', THEMES.light, [])).toBe(PALETTE.blue)
    expect(noteColor('blue', THEMES.dark, [])).toBe(PALETTE['light-blue'])
    expect(noteColor('violet', THEMES.light, [])).toBe(PALETTE.violet)
    expect(noteColor('violet', THEMES.dark, [])).toBe(PALETTE['light-violet'])
  })

  it('uses the canvas ink for "ink"', () => {
    expect(noteColor('ink', THEMES.light, ['#ff3c00'])).toBe(THEMES.light.ink)
    expect(noteColor('ink', THEMES.dark, ['#ff3c00'])).toBe(THEMES.dark.ink)
  })

  it('uses the first logo colour with at least 4.5:1 contrast on the canvas', () => {
    expect(noteColor('logo', THEMES.light, ['#0b6e4f'])).toBe('#0b6e4f')
    // A yellow icon with a black wordmark: the yellow is too faint on a light canvas.
    expect(noteColor('logo', THEMES.light, ['#f1ac4b', '#1d1d1d'])).toBe('#1d1d1d')
  })

  it('falls back to the blue when no logo colour is readable on the canvas', () => {
    // Replit's orange is 3.4:1 on the light canvas: below 4.5:1.
    expect(noteColor('logo', THEMES.light, ['#ff3c00'])).toBe(PALETTE.blue)
    expect(noteColor('logo', THEMES.dark, ['#1d2b50'])).toBe(PALETTE['light-blue'])
    expect(noteColor('logo', THEMES.light, [])).toBe(PALETTE.blue)
  })
})

describe('effectiveNoteColor', () => {
  it('is the colour the dots show as chosen, and the one the video draws', () => {
    // A black wordmark's colour is already the ink: the ink dot is chosen and the ink is drawn.
    expect(effectiveNoteColor('logo', THEMES.light, ['#1d1d1d'])).toBe('ink')
    expect(noteColor('logo', THEMES.light, ['#1d1d1d'])).toBe(THEMES.light.ink)
    // A white logo on dark: the ink dot, drawn in the canvas ink.
    expect(effectiveNoteColor('logo', THEMES.dark, ['#ffffff'])).toBe('ink')
    expect(noteColor('logo', THEMES.dark, ['#ffffff'])).toBe(THEMES.dark.ink)
    // A logo blue close to tldraw's: the blue dot.
    expect(effectiveNoteColor('logo', THEMES.light, ['#4060e0'])).toBe('blue')
    // No readable logo colour: blue.
    expect(effectiveNoteColor('logo', THEMES.light, ['#ff3c00'])).toBe('blue')
    // A distinct, readable logo colour is its own dot.
    expect(effectiveNoteColor('logo', THEMES.light, ['#0b6e4f'])).toBe('logo')
    for (const theme of [THEMES.light, THEMES.dark]) {
      for (const brand of [['#1d1d1d'], ['#ffffff'], ['#4060e0'], ['#ff3c00'], ['#0b6e4f'], []]) {
        for (const choice of ['ink', 'blue', 'violet', 'logo'] as const) {
          const chosen = noteColorOptions(theme, brand).find((o) => o.id === effectiveNoteColor(choice, theme, brand))
          expect(chosen?.color).toBe(noteColor(choice, theme, brand))
        }
      }
    }
  })
})

describe('noteColorOptions', () => {
  const ids = (o: { id: string }[]) => o.map((x) => x.id)

  it('offers ink, blue and violet in their readable versions for each canvas', () => {
    expect(noteColorOptions(THEMES.light, [])).toEqual([
      { id: 'ink', color: THEMES.light.ink },
      { id: 'blue', color: PALETTE.blue },
      { id: 'violet', color: PALETTE.violet },
    ])
    expect(noteColorOptions(THEMES.dark, []).map((o) => o.color)).toEqual([THEMES.dark.ink, PALETTE['light-blue'], PALETTE['light-violet']])
  })

  it('offers the logo colour only when it reads on the canvas and differs from the others', () => {
    expect(ids(noteColorOptions(THEMES.light, ['#0b6e4f']))).toEqual(['ink', 'blue', 'violet', 'logo'])
    expect(noteColorOptions(THEMES.light, ['#0b6e4f'])[3].color).toBe('#0b6e4f')
    // Too faint on light.
    expect(ids(noteColorOptions(THEMES.light, ['#ff3c00']))).toEqual(['ink', 'blue', 'violet'])
    // The same as the ink.
    expect(ids(noteColorOptions(THEMES.light, ['#1d1d1d']))).toEqual(['ink', 'blue', 'violet'])
    expect(ids(noteColorOptions(THEMES.dark, ['#ffffff']))).toEqual(['ink', 'blue', 'violet'])
  })
})
