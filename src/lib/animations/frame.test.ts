import { describe, expect, it } from 'vitest'
import { LOGO_SWELL, logoSwell } from './frame'
import { LOOP } from './kit'

describe('logoSwell: the logo grows a little after it lands, then settles back by the loop point', () => {
  const settle = 4.5

  it('leaves the logo its own size until just after it lands, and for a moment before the loop point', () => {
    for (const t of [0, 0.5, 1, 2, settle, settle + 0.2, LOOP - 0.2, (239 / 240) * LOOP, LOOP]) expect(logoSwell(t, settle)).toBe(1)
  })

  it('grows to its largest about halfway through the rest of the loop, and no larger', () => {
    let peak = 1
    let peakAt = 0
    for (let f = 0; f <= 240; f++) {
      const t = (f / 240) * LOOP
      const s = logoSwell(t, settle)
      if (s > peak) [peak, peakAt] = [s, t]
    }
    expect(peak).toBeCloseTo(1 + LOGO_SWELL, 3)
    expect(peakAt).toBeGreaterThan(settle + 1.2)
    expect(peakAt).toBeLessThan(LOOP - 1.2)
  })

  it('moves smoothly: starts and ends at rest, with no jumps from frame to frame', () => {
    const at = (f: number) => logoSwell((f / 240) * LOOP, settle)
    let largestStep = 0
    for (let f = 1; f <= 240; f++) largestStep = Math.max(largestStep, Math.abs(at(f) - at(f - 1)))
    expect(largestStep).toBeLessThan(LOGO_SWELL / 20)
    // At rest at both ends: the first and last frames of the swell barely change.
    const first = (settle + 0.25) / LOOP * 240
    expect(at(Math.ceil(first) + 1) - 1).toBeLessThan(LOGO_SWELL / 200)
    const last = Math.floor(((LOOP - 0.25) / LOOP) * 240)
    expect(at(last - 1) - 1).toBeLessThan(LOGO_SWELL / 200)
  })

  it('swells less when the logo lands late and there is little time left', () => {
    const late = 7.2
    let peak = 1
    for (let f = 0; f <= 240; f++) peak = Math.max(peak, logoSwell((f / 240) * LOOP, late))
    expect(peak).toBeLessThan(1 + LOGO_SWELL / 2)
    expect(peak).toBeGreaterThanOrEqual(1)
  })
})
