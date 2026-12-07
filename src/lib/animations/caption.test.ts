import { describe, expect, it } from 'vitest'
import { FORMATS } from '../types'
import { CAPTION_SIZE, captionAlpha, captionTooSmall, fitCaptionSize, layoutText, type CaptionPosition, type Measures } from './caption'
import { canvasUiLayout } from './canvasUi'
import { placeLogo, type Rect } from './kit'

/** Stand-in for canvas text measuring: every character is half the font size wide. */
const measure = (text: string, fontSize: number) => text.length * fontSize * 0.5
const W = 1920
const H = 1080
const art = { x: 623, y: 428, w: 673, h: 224 }
const measures: Measures = { plain: measure, hand: measure }

/** The plain caption layout, as before "× tldraw" and handwritten notes. */
function layoutWithCaption(W: number, H: number, art: Rect, text: string, position: CaptionPosition, _m: unknown, reserve = 0) {
  return layoutText(W, H, art, { text, position, style: 'plain', color: '#000' }, measures, reserve)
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
    const { rect, caption } = layoutWithCaption(W, H, art, 'Replit builds on tldraw', 'below', measure)
    expect(caption).not.toBeNull()
    expect(caption!.y).toBeGreaterThanOrEqual(rect.y + rect.h)
  })

  it('puts text above the artwork', () => {
    const { rect, caption } = layoutWithCaption(W, H, art, 'Replit builds on tldraw', 'above', measure)
    expect(caption!.y + caption!.size).toBeLessThanOrEqual(rect.y)
  })

  it('shrinks a long line to fit 86% of the frame width', () => {
    const text = 'x'.repeat(200)
    const { caption } = layoutWithCaption(W, H, art, text, 'below', measure)
    expect(measure(text, caption!.size)).toBeLessThanOrEqual(0.86 * W + 0.5)
  })

  it('keeps the logo and text within 80% of the frame height', () => {
    const tall = { x: 700, y: 140, w: 520, h: 800 }
    const { rect, caption } = layoutWithCaption(W, H, tall, 'Replit builds on tldraw', 'below', measure)
    const gap = caption!.y - (rect.y + rect.h)
    expect(rect.h + gap + caption!.size).toBeLessThanOrEqual(0.8 * H + 0.5)
  })

  it('keeps the logo and text clear of the toolbar strip at the bottom, and off the top edge', () => {
    const tall = { x: 700, y: 140, w: 520, h: 800 }
    const reserve = 190
    const { rect, caption } = layoutWithCaption(W, H, tall, 'Replit builds on tldraw', 'below', measure, reserve)
    expect(rect.y).toBeGreaterThanOrEqual(0.03 * H - 0.5)
    expect(caption!.y + caption!.size).toBeLessThanOrEqual(H - reserve + 0.5)
  })

  it('leaves the artwork alone when there is no text', () => {
    for (const text of ['', '   ']) {
      const { rect, caption } = layoutWithCaption(W, H, art, text, 'below', measure)
      expect(caption).toBeNull()
      expect(rect).toEqual(art)
    }
  })
})

describe('caption size follows the length of the line', () => {
  it('sets a short line at the largest size', () => {
    expect(fitCaptionSize(1920, 1080, 'Welcome, Acme!', measure)).toBeCloseTo(1080 * CAPTION_SIZE.max, 5)
  })

  it('sets each longer line smaller, down to the smallest size', () => {
    const lines = ['Welcome, Acme!', 'Welcome to tldraw, Acme Corp', 'Welcome to the tldraw family, Acme Corporation', 'Welcome to the tldraw family, Acme Corporation, delighted!']
    const sizes = lines.map((l) => fitCaptionSize(1920, 1080, l, measure))
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThan(sizes[i - 1])
    expect(sizes[sizes.length - 1]).toBeCloseTo(1080 * CAPTION_SIZE.min, 5)
  })

  it('gives a line the same size, relative to the frame, in every format it fits', () => {
    const line = 'Welcome to tldraw, Acme Corp'
    const shares = FORMATS.map((f) => fitCaptionSize(f.width, f.height, line, measure) / Math.min(f.width, f.height))
    for (const s of shares) expect(s).toBeCloseTo(shares[0], 6)
  })
})

describe('captionTooSmall', () => {
  it('flags a caption that has to shrink below the smallest size to fit', () => {
    const long = 'Welcome to the team, Acme Corporation, we are delighted!!'
    expect(captionTooSmall(1080, 1080, long, measure)).toBe(true)
    expect(captionTooSmall(1080, 1920, long, measure)).toBe(true)
  })

  it('does not flag a short caption, or a long one that fits at its own size', () => {
    expect(captionTooSmall(1080, 1080, 'Welcome, Acme!', measure)).toBe(false)
    expect(captionTooSmall(1920, 1080, 'Welcome to the team, Acme Corporation!', measure)).toBe(false)
  })

  it('does not flag an empty caption', () => {
    expect(captionTooSmall(1080, 1080, '   ', measure)).toBe(false)
  })
})

describe('with the tldraw UI on', () => {
  /** The middle of the logo and its plain text, from top to bottom. */
  function middle(W: number, H: number, text: string, position: CaptionPosition, reserve: number) {
    const art = placeLogo(W, H, { width: 3.5, height: 1 }, 1)
    const { rect, caption } = layoutWithCaption(W, H, art, text, position, measure, reserve)
    const top = Math.min(rect.y, caption ? caption.y : Infinity)
    const bottom = Math.max(rect.y + rect.h, caption ? caption.y + caption.size : -Infinity)
    return (top + bottom) / 2
  }

  it('centres the logo and plain text between the top of the frame and the top of the toolbar, in every format', () => {
    const failures: string[] = []
    for (const f of FORMATS) {
      const reserve = canvasUiLayout(f.width, f.height).reserve
      for (const text of ['', 'Welcome to tldraw, Replit']) {
        for (const position of ['above', 'below'] as CaptionPosition[]) {
          const m = middle(f.width, f.height, text, position, reserve)
          const expected = canvasUiLayout(f.width, f.height).toolbar.y / 2
          if (Math.abs(m - expected) > 0.5) failures.push(`${f.ratio} ${position} ${text.length}: middle at ${Math.round(m)}, not ${Math.round(expected)}`)
        }
      }
    }
    expect(failures).toEqual([])
  })

  it('leaves it centred in the whole frame when the UI is off', () => {
    for (const f of FORMATS) expect(middle(f.width, f.height, 'Welcome to tldraw, Replit', 'below', 0)).toBeCloseTo(f.height / 2, 5)
  })
})

describe('centring by the logo’s body', () => {
  // A logo whose bottom fifth is a thin tail (a descender): its body is the top 80%.
  const body = { top: 0, bottom: 0.8 }
  const logoOnly = (W: number, H: number, reserve: number) => {
    const art = placeLogo(W, H, { width: 3.5, height: 1 }, 1)
    return layoutText(W, H, art, { text: '', position: 'below', style: 'plain', color: '#000', body }, measures, reserve)
  }
  const middleOfBody = (rect: Rect) => rect.y + ((body.top + body.bottom) / 2) * rect.h

  it('centres the body, not the outline, between the top and the toolbar when the tldraw UI is on', () => {
    for (const f of FORMATS) {
      const reserve = canvasUiLayout(f.width, f.height).reserve
      expect(middleOfBody(logoOnly(f.width, f.height, reserve).rect)).toBeCloseTo(canvasUiLayout(f.width, f.height).toolbar.y / 2, 1)
    }
  })

  it('centres the body in the whole frame when the UI is off', () => {
    for (const f of FORMATS) expect(middleOfBody(logoOnly(f.width, f.height, 0).rect)).toBeCloseTo(f.height / 2, 1)
  })

  it('leaves a logo with no tail where it was', () => {
    const art = placeLogo(1920, 1080, { width: 3.5, height: 1 }, 1)
    const without = layoutText(1920, 1080, art, { text: '', position: 'below', style: 'plain', color: '#000' }, measures, 0)
    const whole = layoutText(1920, 1080, art, { text: '', position: 'below', style: 'plain', color: '#000', body: { top: 0, bottom: 1 } }, measures, 0)
    expect(whole.rect).toEqual(without.rect)
  })
})
