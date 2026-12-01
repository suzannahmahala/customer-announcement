import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ensureAssets } from '../lib/assets'
import type { PreparedLogo } from '../lib/logo'
import { renderFrame } from '../lib/render'
import { LOOP_SECONDS, type Format, type Settings } from '../lib/types'

const PADDING = 48

/**
 * Live preview of the loop at the chosen format. Owns playback state so the
 * sidebar doesn't re-render every frame.
 */
export function Stage({
  settings,
  logo,
  format,
  onScaleLogo,
  onDropFile,
}: {
  settings: Settings
  logo: PreparedLogo | null
  format: Format
  onScaleLogo: (delta: number) => void
  onDropFile: (file: File) => void
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [playing, setPlaying] = useState(true)
  const [time, setTime] = useState(0)
  const [dragOver, setDragOver] = useState(false)

  // Latest values for the animation loop without restarting it.
  const live = useRef({ settings, logo, format, time: 0, playing: true })
  live.current.settings = settings
  live.current.logo = logo
  live.current.format = format
  live.current.playing = playing

  // Fonts and the tldraw logo; the loop below starts drawing once they've arrived.
  useEffect(() => {
    ensureAssets()
  }, [])

  useLayoutEffect(() => {
    const el = wrapRef.current!
    const ro = new ResizeObserver(([entry]) => {
      setBox({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Fit the frame into the available space.
  const availW = Math.max(0, box.w - PADDING * 2)
  const availH = Math.max(0, box.h - PADDING * 2)
  const fit = Math.min(availW / format.width, availH / format.height)
  const cssW = Math.floor(format.width * fit)
  const cssH = Math.floor(format.height * fit)

  const draw = () => {
    const canvas = canvasRef.current
    if (!canvas || !cssW || !cssH) return
    const dpr = window.devicePixelRatio || 1
    const pw = Math.round(cssW * dpr)
    const ph = Math.round(cssH * dpr)
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw
      canvas.height = ph
    }
    const ctx = canvas.getContext('2d')!
    const { settings, logo, format, time } = live.current
    const scale = pw / format.width
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    renderFrame(ctx, format.width, format.height, time / LOOP_SECONDS, settings, logo)
  }

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let lastReported = -1
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      if (live.current.playing) {
        live.current.time = (live.current.time + dt) % LOOP_SECONDS
      }
      draw()
      const rounded = Math.round(live.current.time * 20) / 20
      if (rounded !== lastReported) {
        lastReported = rounded
        setTime(live.current.time)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cssW, cssH])

  // Scroll / pinch over the frame to resize the logo.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (e: WheelEvent) => {
      if (!live.current.logo) return
      e.preventDefault()
      const factor = e.ctrlKey ? 0.01 : 0.002
      onScaleLogo(-e.deltaY * factor)
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [onScaleLogo])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.code !== 'Space' || /INPUT|TEXTAREA|SELECT|BUTTON/.test(target.tagName)) return
      e.preventDefault()
      setPlaying((p) => !p)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="stage">
      <div
        ref={wrapRef}
        className={`stage-canvas-wrap ${dragOver ? 'drag-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          const file = e.dataTransfer.files[0]
          if (file) onDropFile(file)
        }}
      >
        <div className="stage-frame" style={{ width: cssW, height: cssH }}>
          <canvas ref={canvasRef} style={{ width: cssW, height: cssH }} />
          {!logo && (
            <div className="stage-placeholder">
              <strong>Drop a logo here</strong>
              <span>SVG or PNG with a transparent background works best</span>
            </div>
          )}
        </div>
        <div className="stage-caption">
          {format.label} · {format.ratio} · {format.width}×{format.height}
          {logo && <span className="stage-tip"> · Scroll over the frame to resize the logo</span>}
        </div>
      </div>

      <div className="transport">
        <button className="button transport-play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          className="transport-scrub"
          type="range"
          min={0}
          max={LOOP_SECONDS}
          step={1 / 30}
          value={time}
          onChange={(e) => {
            setPlaying(false)
            live.current.time = Number(e.target.value)
            setTime(live.current.time)
          }}
          aria-label="Timeline"
        />
        <span className="transport-time mono">
          {time.toFixed(1)}s / {LOOP_SECONDS.toFixed(1)}s
        </span>
      </div>
    </div>
  )
}
