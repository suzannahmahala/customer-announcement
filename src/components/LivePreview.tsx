import { useEffect, useRef, useState } from 'react'
import { ensureAssets } from '../lib/assets'
import { subscribe } from '../lib/clock'
import type { PreparedLogo } from '../lib/logo'
import { renderFrame } from '../lib/render'
import { LOOP_SECONDS, type Settings } from '../lib/types'

/**
 * A small canvas playing the loop for `settings` at a frame size, on the shared clock. It
 * only animates while it is on screen and `playing`; otherwise it shows the finished logo
 * (the loop point), so a still preview is still a fair picture of the video.
 */
export function LivePreview({
  settings,
  logo,
  frame,
  width,
  playing = true,
  className,
}: {
  settings: Settings
  logo: PreparedLogo | null
  /** The video's size in pixels; the preview keeps its shape. */
  frame: { width: number; height: number }
  /** Width on screen, in CSS pixels. */
  width: number
  playing?: boolean
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [ready, setReady] = useState(false)
  const height = Math.round((width * frame.height) / frame.width)
  const live = useRef({ settings, logo, frame })
  live.current = { settings, logo, frame }

  useEffect(() => {
    let cancelled = false
    ensureAssets().then(() => !cancelled && setReady(true))
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const draw = (t: number) => {
    const canvas = ref.current
    if (!canvas) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const pw = Math.round(width * dpr)
    const ph = Math.round(height * dpr)
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw
      canvas.height = ph
    }
    const { settings, logo, frame } = live.current
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(pw / frame.width, 0, 0, ph / frame.height, 0, 0)
    renderFrame(ctx, frame.width, frame.height, t / LOOP_SECONDS, settings, logo)
  }

  // Animate on the shared clock while visible and playing.
  useEffect(() => {
    if (!ready || !visible || !playing) return
    return subscribe(draw)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, visible, playing, width, height])

  // Otherwise show the finished logo, redrawn whenever what it shows changes.
  useEffect(() => {
    if (ready && (!visible || !playing)) draw(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, visible, playing, settings, logo, frame.width, frame.height, width, height])

  return <canvas ref={ref} className={className} style={{ width, height, display: 'block' }} aria-hidden />
}
