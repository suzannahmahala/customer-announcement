import { describe, expect, it } from 'vitest'
import { fileNameFor } from './export'
import { GIF_DELAY_MS, GIF_FPS, GIF_FRAMES, gifSize } from './gif'
import { FORMATS, getFormat, LOOP_SECONDS } from './types'

describe('GIF export', () => {
  it('is half the video’s size in every format, small enough to share', () => {
    expect(FORMATS.map((f) => gifSize(f))).toEqual([
      { width: 960, height: 540 },
      { width: 540, height: 540 },
      { width: 720, height: 540 },
      { width: 540, height: 675 },
      { width: 540, height: 960 },
    ])
  })

  it('loops seamlessly: whole frames that add up to exactly 8 s', () => {
    expect(GIF_FPS).toBe(20)
    // GIF delays are in hundredths of a second, so 20 fps (5 hundredths) is exact.
    expect(GIF_DELAY_MS % 10).toBe(0)
    expect(GIF_FRAMES * GIF_DELAY_MS).toBe(LOOP_SECONDS * 1000)
  })

  it('names GIFs by their own size, and videos as before', () => {
    const f = getFormat('landscape')
    expect(fileNameFor('Replit', f, 'gif')).toBe('replit-16x9-960x540.gif')
    expect(fileNameFor('Replit', f, 'mp4')).toBe('replit-16x9-1920x1080.mp4')
    expect(fileNameFor('Replit', f)).toBe('replit-16x9-1920x1080.mp4')
  })
})
