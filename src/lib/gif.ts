import { applyPalette, GIFEncoder, quantize } from 'gifenc'
import { ensureAssets } from './assets'
import type { PreparedLogo } from './logo'
import { renderFrame } from './render'
import { LOOP_SECONDS, type Format, type Settings } from './types'

// GIF export (2 Dec 2026), for places a video won't play or autoplay: Slack, email, slides.
// GIFs are much larger than H.264 for the same picture, so they are half the video's size and
// 20 fps. GIF frame delays are counted in hundredths of a second, and 20 fps is 5 of them
// exactly, so the 160 frames add up to exactly 8 s and the loop stays seamless.

export const GIF_FPS = 20
export const GIF_FRAMES = LOOP_SECONDS * GIF_FPS
export const GIF_DELAY_MS = 1000 / GIF_FPS
/** Frames, spread over the loop, that the shared colour table is built from. */
const PALETTE_SAMPLES = 16

/** A GIF's size: the video's, scaled (half by default). */
export function gifSize(format: Format, scale = 0.5): { width: number; height: number } {
  return { width: Math.round(format.width * scale), height: Math.round(format.height * scale) }
}

const nextTick = () => new Promise((r) => setTimeout(r, 0))

/**
 * Encodes the loop as a GIF that repeats forever. One colour table (256 colours, built from
 * frames across the loop) serves every frame, so colours don't flicker from frame to frame.
 * Frames are drawn at the video's composition size and scaled down, so the layout matches.
 */
export async function exportGif(
  settings: Settings,
  logo: PreparedLogo | null,
  format: Format,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
  scale = 0.5,
): Promise<Blob> {
  await ensureAssets()
  const { width, height } = gifSize(format, scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const pixels = (i: number) => {
    ctx.setTransform(width / format.width, 0, 0, height / format.height, 0, 0)
    renderFrame(ctx, format.width, format.height, i / GIF_FRAMES, settings, logo)
    return ctx.getImageData(0, 0, width, height).data
  }
  const stopIfCancelled = () => {
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError')
  }

  const size = width * height * 4
  const sample = new Uint8ClampedArray(size * PALETTE_SAMPLES)
  for (let k = 0; k < PALETTE_SAMPLES; k++) {
    stopIfCancelled()
    sample.set(pixels(Math.floor((k * GIF_FRAMES) / PALETTE_SAMPLES)), k * size)
    onProgress((0.1 * k) / PALETTE_SAMPLES)
    await nextTick()
  }
  const palette = quantize(sample, 256)

  const gif = GIFEncoder()
  for (let i = 0; i < GIF_FRAMES; i++) {
    stopIfCancelled()
    gif.writeFrame(applyPalette(pixels(i), palette), width, height, { palette: i === 0 ? palette : undefined, delay: GIF_DELAY_MS, repeat: 0 })
    if (i % 2 === 0) {
      onProgress(0.1 + (0.9 * i) / GIF_FRAMES)
      await nextTick()
    }
  }
  gif.finish()
  onProgress(1)
  return new Blob([gif.bytes()], { type: 'image/gif' })
}
