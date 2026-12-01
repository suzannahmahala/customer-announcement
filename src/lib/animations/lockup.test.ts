import { describe, expect, it } from 'vitest'
import type { Rect } from './kit'
import { lockupLayout } from './lockup'

const TLDRAW = 70 / 18
const FORMATS: [number, number][] = [
  [1920, 1080],
  [1080, 1080],
  [1440, 1080],
  [1080, 1350],
  [1080, 1920],
]

function insideSafeArea(r: Rect, W: number, H: number) {
  const m = 0.1 * Math.min(W, H) - 0.5
  return r.x >= m && r.y >= m && r.x + r.w <= W - m && r.y + r.h <= H - m
}
function inside(r: Rect, outer: Rect) {
  return r.x >= outer.x - 0.5 && r.y >= outer.y - 0.5 && r.x + r.w <= outer.x + outer.w + 0.5 && r.y + r.h <= outer.y + outer.h + 0.5
}
function overlap(a: Rect, b: Rect) {
  return a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5
}

describe('lockupLayout', () => {
  it('keeps a 3:1 logo at its "logo alone" size in a row at 16:9', () => {
    const l = lockupLayout(1920, 1080, 3, 1, TLDRAW)
    expect(l.stacked).toBe(false)
    expect(l.logo.w).toBeCloseTo(673.4, 0)
    expect(insideSafeArea(l.bounds, 1920, 1080)).toBe(true)
  })

  it('stacks "× tldraw" under a 3:1 logo at 1:1, keeping the logo size', () => {
    const l = lockupLayout(1080, 1080, 3, 1, TLDRAW)
    expect(l.stacked).toBe(true)
    expect(l.logo.w).toBeCloseTo(673.4, 0)
    expect(l.tldraw.y).toBeGreaterThanOrEqual(l.logo.y + l.logo.h)
  })

  it('scales a very wide lockup down to fit at 9:16 and 130%', () => {
    const l = lockupLayout(1080, 1920, 10, 1.3, TLDRAW)
    expect(insideSafeArea(l.bounds, 1080, 1920)).toBe(true)
    if (l.stacked) expect(l.tldraw.y).toBeGreaterThanOrEqual(l.logo.y + l.logo.h)
  })

  it('never overlaps its parts and keeps them inside the bounds', () => {
    for (const aspect of [1, 3, 6.7, 10]) {
      for (const [W, H] of FORMATS) {
        for (const size of [0.7, 1, 1.3]) {
          const l = lockupLayout(W, H, aspect, size, TLDRAW)
          const label = `${aspect}:1 ${W}x${H} ${size}`
          expect(overlap(l.logo, l.cross), label).toBe(false)
          expect(overlap(l.logo, l.tldraw), label).toBe(false)
          expect(overlap(l.cross, l.tldraw), label).toBe(false)
          for (const part of [l.logo, l.cross, l.tldraw]) expect(inside(part, l.bounds), label).toBe(true)
          expect(insideSafeArea(l.bounds, W, H), label).toBe(true)
        }
      }
    }
  })
})
