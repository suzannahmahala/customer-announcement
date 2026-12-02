import { describe, expect, it } from 'vitest'
import { captionAlpha, captionTooSmall, layoutText, type CaptionPosition, type CaptionSize, type Measures } from './caption'
import type { Rect } from './kit'

/** Stand-in for canvas text measuring: every character is half the font size wide. */
const measure = (text: string, fontSize: number) => text.length * fontSize * 0.5
const W = 1920
const H = 1080
const art = { x: 623, y: 428, w: 673, h: 224 }
const measures: Measures = { plain: measure, hand: measure, credit: measure }

/** The plain caption layout, as before "× tldraw" and handwritten notes. */
function layoutWithCaption(W: number, H: number, art: Rect, text: string, size: CaptionSize, position: CaptionPosition, _m: unknown, reserve = 0) {
  return layoutText(W, H, art, { text, size, position, style: 'plain', color: '#000', credit: false }, measures, reserve)
}

describe('captionAlpha', () => {
  it('keeps "always" text fully visible all loop', () => {
    for (const t of [0, 2, 7.9]) expect(captionAlpha('always', t, 4)).toBe(1)
  })

  it('shows faded text at the loop point', () => {
    expect(captionAlpha('fade', 0, 4)).toBe(1)
  })

  it('fades the text out as the logo starts to leave at 1 s', () => {
    const a = captionAlpha('fade', 1.15, 4)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(1)
  })

  it('hides the text while the logo is away', () => {
    expect(captionAlpha('fade', 2, 4)).toBe(0)
  })

  it('fades the text in over 0.5 s from the settle time', () => {
    const a = captionAlpha('fade', 4.25, 4)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(1)
    expect(captionAlpha('fade', 4.5, 4)).toBe(1)
  })

  it('has finished fading in before the loop ends, even for the latest settle', () => {
    expect(captionAlpha('fade', 7.7, 7.2)).toBe(1)
  })
})

describe('layoutWithCaption', () => {
  it('puts text below the artwork', () => {
    const { rect, caption } = layoutWithCaption(W, H, art, 'Replit builds on tldraw', 'medium', 'below', measure)
    expect(caption).not.toBeNull()
    expect(caption!.y).toBeGreaterThanOrEqual(rect.y + rect.h)
  })

  it('puts text above the artwork', () => {
    const { rect, caption } = layoutWithCaption(W, H, art, 'Replit builds on tldraw', 'medium', 'above', measure)
    expect(caption!.y + caption!.size).toBeLessThanOrEqual(rect.y)
  })

  it('shrinks a long line to fit 86% of the frame width', () => {
    const text = 'x'.repeat(200)
    const { caption } = layoutWithCaption(W, H, art, text, 'large', 'below', measure)
    expect(measure(text, caption!.size)).toBeLessThanOrEqual(0.86 * W + 0.5)
  })

  it('keeps the logo and text within 80% of the frame height', () => {
    const tall = { x: 700, y: 140, w: 520, h: 800 }
    const { rect, caption } = layoutWithCaption(W, H, tall, 'Replit builds on tldraw', 'large', 'below', measure)
    const gap = caption!.y - (rect.y + rect.h)
    expect(rect.h + gap + caption!.size).toBeLessThanOrEqual(0.8 * H + 0.5)
  })

  it('keeps the logo and text clear of a reserved strip at the top and bottom', () => {
    const tall = { x: 700, y: 140, w: 520, h: 800 }
    const reserve = 190
    const { rect, caption } = layoutWithCaption(W, H, tall, 'Replit builds on tldraw', 'large', 'below', measure, reserve)
    expect(rect.y).toBeGreaterThanOrEqual(reserve - 0.5)
    expect(caption!.y + caption!.size).toBeLessThanOrEqual(H - reserve + 0.5)
  })

  it('leaves the artwork alone when there is no text', () => {
    for (const text of ['', '   ']) {
      const { rect, caption } = layoutWithCaption(W, H, art, text, 'medium', 'below', measure)
      expect(caption).toBeNull()
      expect(rect).toEqual(art)
    }
  })
})

describe('"× tldraw"', () => {
  const spec = { text: '', size: 'medium', position: 'below', style: 'plain', color: '#000', credit: true } as const

  it('puts "× tldraw" centred under the logo', () => {
    const { rect, credit, caption } = layoutText(W, H, art, spec, measures)
    expect(caption).toBeNull()
    expect(credit!.text).toBe('× tldraw')
    expect(credit!.x).toBeCloseTo(rect.x + rect.w / 2, 5)
    expect(credit!.y).toBeGreaterThanOrEqual(rect.y + rect.h)
  })

  it('stacks the logo, "× tldraw", then text below', () => {
    const { rect, credit, caption } = layoutText(W, H, art, { ...spec, text: 'Welcome, Replit!' }, measures)
    expect(credit!.y).toBeGreaterThanOrEqual(rect.y + rect.h)
    expect(caption!.y).toBeGreaterThanOrEqual(credit!.y + credit!.size)
  })

  it('keeps text above when "× tldraw" is below', () => {
    const { rect, credit, caption } = layoutText(W, H, art, { ...spec, text: 'Welcome, Replit!', position: 'above' }, measures)
    expect(caption!.y + caption!.size).toBeLessThanOrEqual(rect.y)
    expect(credit!.y).toBeGreaterThanOrEqual(rect.y + rect.h)
  })
})

describe('captionTooSmall', () => {
  it('flags a caption that has to shrink below the small size to fit', () => {
    const long = 'Welcome to the team, Acme Corporation, we are delighted!!'
    expect(captionTooSmall(1080, 1080, long, 'medium', measure)).toBe(true)
    expect(captionTooSmall(1080, 1920, long, 'small', measure)).toBe(true)
  })

  it('does not flag a short caption, or a long one that still fits at the small size', () => {
    expect(captionTooSmall(1080, 1080, 'Welcome, Acme!', 'medium', measure)).toBe(false)
    expect(captionTooSmall(1920, 1080, 'Welcome to the team, Acme Corporation!', 'large', measure)).toBe(false)
  })

  it('does not flag an empty caption', () => {
    expect(captionTooSmall(1080, 1080, '   ', 'large', measure)).toBe(false)
  })
})
