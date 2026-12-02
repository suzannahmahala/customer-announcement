import { describe, expect, it } from 'vitest'
import { FORMATS } from '../types'
import { layoutText, type CaptionPosition, type CaptionSize, type Measures } from './caption'
import { canvasUiLayout } from './canvasUi'
import { placeLogo, type Rect } from './kit'
import { noteBounds, noteColor, noteState } from './note'
import { PALETTE, THEMES } from '../theme'
import type { Vec } from '../motion'

/** Stand-in for canvas text measuring: every character is half the font size wide. */
const measure = (text: string, fontSize: number) => [...text].length * fontSize * 0.5
/** "× tldraw" in Shantell Sans Bold is about 4.95 em wide: 0.62 em a character. */
const measureCredit = (text: string, fontSize: number) => [...text].length * fontSize * 0.62
const measures: Measures = { plain: measure, hand: measure, credit: measureCredit }

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}
function contains(r: Rect, p: Vec) {
  return p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h
}
function grow(r: Rect, d: number): Rect {
  return { x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d }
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
  const spec = { text: 'Welcome!', size: 'medium', position: 'above', style: 'handwritten', color: '#4465e9', credit: false } as const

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

  it('keeps every part in the frame and apart, in every format', () => {
    const failures: string[] = []
    const texts = ['Welcome!', 'A much longer line of text that has to shrink to fit the fra']
    for (const f of FORMATS) {
      const { width: W, height: H } = f
      const S = Math.min(W, H)
      for (const aspect of [4, 1, 0.5]) {
        for (const position of ['above', 'below'] as CaptionPosition[]) {
          for (const credit of [false, true]) {
            for (const reserve of [0, canvasUiLayout(W, H).reserve]) {
              for (const size of ['small', 'medium', 'large'] as CaptionSize[]) {
                for (const text of texts) {
                  const label = `${f.ratio} aspect ${aspect} ${position} ${credit ? 'credit' : ''} reserve ${Math.round(reserve)} ${size} ${text.length}`
                  const art = placeLogo(W, H, { width: aspect, height: 1 }, 1)
                  const out = layoutText(W, H, art, { text, size, position, style: 'handwritten', color: '#000', credit }, measures, reserve)
                  const note = out.note!
                  const b = noteBounds(note)
                  if (b.x < 0.02 * S || b.x + b.w > W - 0.02 * S) failures.push(`${label}: note off the side`)
                  if (b.y < reserve - 0.5 || b.y + b.h > H - reserve + 0.5) failures.push(`${label}: note off the top or bottom`)
                  if (overlaps(b, out.rect)) failures.push(`${label}: note over the logo`)
                  if (out.credit) {
                    const cw = measureCredit(out.credit.text, out.credit.size)
                    const cb = { x: out.credit.x - cw / 2, y: out.credit.y, w: cw, h: out.credit.size }
                    if (overlaps(b, cb)) failures.push(`${label}: note over the credit`)
                    for (const p of [...note.arrow, ...note.heads[0], ...note.heads[1]]) {
                      if (contains(grow(cb, 0.01 * S), p)) {
                        failures.push(`${label}: arrow through the credit`)
                        break
                      }
                    }
                  }
                  for (const p of [...note.arrow, ...note.heads[0], ...note.heads[1]]) {
                    if (p.x < 0 || p.x > W || p.y < 0 || p.y > H) {
                      failures.push(`${label}: arrow off the frame`)
                      break
                    }
                  }
                  if (note.arrow.slice(2).some((p) => contains(b, p))) failures.push(`${label}: arrow through the note`)
                  const tip = note.arrow[note.arrow.length - 1]
                  if (distance(out.rect, tip) > 0.06 * S) failures.push(`${label}: arrow doesn't reach the logo`)
                }
              }
            }
          }
        }
      }
    }
    expect(failures).toEqual([])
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
  it('uses tldraw blue, or its lighter blue on a dark canvas', () => {
    expect(noteColor('blue', THEMES.light, [])).toBe(PALETTE.blue)
    expect(noteColor('blue', THEMES.dark, [])).toBe(PALETTE['light-blue'])
  })

  it('uses the canvas ink for "ink"', () => {
    expect(noteColor('ink', THEMES.light, ['#ff3c00'])).toBe(THEMES.light.ink)
    expect(noteColor('ink', THEMES.dark, ['#ff3c00'])).toBe(THEMES.dark.ink)
  })

  it('uses the first logo colour that is readable on the canvas', () => {
    expect(noteColor('logo', THEMES.light, ['#ff3c00'])).toBe('#ff3c00')
    // A yellow icon with a black wordmark: the yellow is too faint on a light canvas.
    expect(noteColor('logo', THEMES.light, ['#f1ac4b', '#1d1d1d'])).toBe('#1d1d1d')
  })

  it('falls back to the blue when no logo colour is readable on the canvas', () => {
    expect(noteColor('logo', THEMES.light, ['#f1ac4b'])).toBe(PALETTE.blue)
    expect(noteColor('logo', THEMES.dark, ['#1d2b50'])).toBe(PALETTE['light-blue'])
    expect(noteColor('logo', THEMES.light, [])).toBe(PALETTE.blue)
  })
})
