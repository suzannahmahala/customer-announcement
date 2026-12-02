import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { getAnimation, type AnimationId } from '../../lib/animations'
import { buildEnv } from '../../lib/animations/env'
import { logoSwell } from '../../lib/animations/frame'
import { ensureAssets } from '../../lib/assets'
import type { PreparedLogo } from '../../lib/logo'
import { renderFrame } from '../../lib/render'
import { SAMPLE_LOGOS } from '../../lib/samples'
import { paramsFor } from '../../lib/settings'
import { FORMATS, getFormat, LOOP_SECONDS, type Settings } from '../../lib/types'
import { LOGO_SIZE_RANGE } from '../../lib/ui'
import { Pause, Play } from '../icons'

/** Every animation starts taking the logo away at 1 s, and has it back in place by its settle time. */
const OUT_START = 1

/**
 * The video on a tldraw-style canvas: the size switcher with any controls for the frame's look
 * (`children`) beside it, the frame (labelled like a tldraw frame), resize handles on the logo,
 * playback, and, before there's a logo, the drop area.
 */
export function Stage({
  settings,
  logo,
  onPatch,
  onDropFile,
  onChooseFile,
  onPickSample,
  children,
}: {
  children?: ReactNode
  settings: Settings
  logo: PreparedLogo | null
  onPatch: (p: Partial<Settings>) => void
  onDropFile: (file: File) => void
  onChooseFile: () => void
  onPickSample: (fileName: string) => void
}) {
  const format = getFormat(settings.previewFormat)
  const areaRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  // Playing from the start once there's a logo; a new, empty announcement waits at 0.
  const [playing, setPlaying] = useState(Boolean(logo))
  const [time, setTime] = useState(0)
  const [ready, setReady] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [samplesOpen, setSamplesOpen] = useState(false)

  // The samples menu closes with Escape or a click elsewhere.
  useEffect(() => {
    if (!samplesOpen) return
    const close = (e: Event) => {
      if (e instanceof globalThis.KeyboardEvent && e.key !== 'Escape') return
      if (e.type === 'mousedown' && (e.target as HTMLElement).closest('.samples-menu')) return
      setSamplesOpen(false)
    }
    window.addEventListener('keydown', close)
    window.addEventListener('mousedown', close)
    return () => {
      window.removeEventListener('keydown', close)
      window.removeEventListener('mousedown', close)
    }
  }, [samplesOpen])

  const live = useRef({ settings, logo, format, time: 0, playing: true })
  live.current.settings = settings
  live.current.logo = logo
  live.current.format = format
  live.current.playing = playing

  useEffect(() => {
    ensureAssets().then(() => setReady(true))
  }, [])

  useLayoutEffect(() => {
    const el = areaRef.current!
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Fit the frame, leaving room for its label above.
  const fit = Math.max(0, Math.min((box.w - 16) / format.width, (box.h - 48) / format.height))
  const cssW = Math.floor(format.width * fit)
  const cssH = Math.floor(format.height * fit)
  const scale = cssW / format.width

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
    const { settings, logo, format, time } = live.current
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(pw / format.width, 0, 0, ph / format.height, 0, 0)
    renderFrame(ctx, format.width, format.height, time / LOOP_SECONDS, settings, logo)
  }

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let reported = -1
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (live.current.playing) live.current.time = (live.current.time + dt) % LOOP_SECONDS
      draw()
      const rounded = Math.round(live.current.time * 20) / 20
      if (rounded !== reported) {
        reported = rounded
        setTime(live.current.time)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cssW, cssH])

  // Space plays and pauses, except while typing, or on a control reached by keyboard, where
  // Space is how you press it. A button that was just clicked with the mouse doesn't keep Space
  // for itself, so Space still plays and pauses after you pick a motion tile.
  useEffect(() => {
    let clicked: Element | null = null
    const onPointer = (e: globalThis.PointerEvent) => {
      clicked = (e.target as HTMLElement).closest('button')
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Tab') clicked = null
      const el = e.target as HTMLElement
      if (e.code !== 'Space' || /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable) return
      if (el.tagName === 'BUTTON' && el !== clicked) return
      e.preventDefault()
      setPlaying((p) => !p)
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // Scroll over the frame to resize the logo.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (e: WheelEvent) => {
      if (!live.current.logo) return
      e.preventDefault()
      const s = live.current.settings.logoSize - e.deltaY * (e.ctrlKey ? 0.01 : 0.002)
      onPatch({ logoSize: clamp(s, LOGO_SIZE_RANGE.min, LOGO_SIZE_RANGE.max) })
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
    // The canvas only exists once the frame has a size.
  }, [onPatch, cssW > 0])

  // Where the logo rests in this frame, and when it gets there.
  const env = useMemo(() => (ready && logo ? buildEnv(format.width, format.height, settings, logo) : null), [ready, logo, format, settings])
  const settle = useMemo(() => {
    if (!env) return null
    const a = getAnimation(settings.animation)
    return a.settle(env, paramsFor(settings, a.id as AnimationId))
  }, [env, settings])
  const atRest = time < OUT_START || (settle !== null && time >= settle)
  const showHandles = Boolean(env) && (dragging || (hovering && (atRest || !playing)))
  // The handles keep to the logo as it swells a little while resting.
  const swell = settle !== null ? logoSwell(time, settle) : 1
  const handles = env && {
    x: env.rect.x + (env.rect.w * (1 - swell)) / 2,
    y: env.rect.y + (env.rect.h * (1 - swell)) / 2,
    w: env.rect.w * swell,
    h: env.rect.h * swell,
  }

  // Resizing by a corner handle: pause on the finished logo, then scale with the distance from its centre.
  const drag = useRef<{ cx: number; cy: number; dist: number; size: number } | null>(null)
  const startResize = (e: PointerEvent<HTMLElement>) => {
    if (!env) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setPlaying(false)
    live.current.time = 0
    setTime(0)
    const frame = canvasRef.current!.getBoundingClientRect()
    const r = env.rect
    const cx = frame.left + (r.x + r.w / 2) * scale
    const cy = frame.top + (r.y + r.h / 2) * scale
    drag.current = { cx, cy, dist: Math.max(8, Math.hypot(e.clientX - cx, e.clientY - cy)), size: settings.logoSize }
    setDragging(true)
  }
  const moveResize = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d) return
    const dist = Math.hypot(e.clientX - d.cx, e.clientY - d.cy)
    onPatch({ logoSize: clamp((d.size * dist) / d.dist, LOGO_SIZE_RANGE.min, LOGO_SIZE_RANGE.max) })
  }
  const endResize = () => {
    drag.current = null
    setDragging(false)
  }

  const seek = (t: number) => {
    setPlaying(false)
    live.current.time = t
    setTime(t)
  }

  // Any change to the video (a setting or a new logo) plays it again from the start, so its
  // effect shows straight away. Not while resizing by a handle, which holds still at the start
  // itself, and not for the sizes or file type chosen to export, which don't change the video. Without a
  // logo there's nothing to play, so it goes back to the start and stays paused.
  const videoKey = useMemo(() => JSON.stringify({ ...settings, formats: null, fileType: null }), [settings])
  const shown = useRef({ key: videoKey, logo })
  useEffect(() => {
    const was = shown.current
    shown.current = { key: videoKey, logo }
    if ((was.key === videoKey && was.logo === logo) || drag.current) return
    live.current.time = 0
    setTime(0)
    setPlaying(Boolean(logo))
  }, [videoKey, logo])

  return (
    <main
      className="stage"
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        const file = e.dataTransfer.files[0]
        if (file) onDropFile(file)
      }}
    >
      <div className="stage-top">
        <div className="size-switch" role="radiogroup" aria-label="Preview size" onKeyDown={(e) => moveChoice(e, FORMATS.map((f) => f.id), format.id, (id) => onPatch({ previewFormat: id }))}>
          {FORMATS.map((f) => (
            <button key={f.id} role="radio" aria-checked={f.id === format.id} tabIndex={f.id === format.id ? 0 : -1} title={`${f.label} · ${f.use}`} onClick={() => onPatch({ previewFormat: f.id })}>
              <RatioIcon w={f.width} h={f.height} />
              {f.ratio}
            </button>
          ))}
        </div>
        {children}
      </div>

      <div className="stage-area" ref={areaRef}>
        {cssW > 0 && (
          <div className="frame-box" style={{ width: cssW }}>
            <div className="frame-label">
              {format.label} · {format.use}
            </div>
            <div
              className={`frame${dragOver ? ' drag-over' : ''}`}
              style={{ width: cssW, height: cssH }}
              onPointerEnter={() => setHovering(true)}
              onPointerLeave={() => setHovering(false)}
            >
              <canvas ref={canvasRef} style={{ width: cssW, height: cssH }} />
              {handles && showHandles && (
                <div className="logo-handles" style={{ left: handles.x * scale, top: handles.y * scale, width: handles.w * scale, height: handles.h * scale }}>
                  {[0, 1, 2, 3].map((i) => (
                    <i key={i} onPointerDown={startResize} onPointerMove={moveResize} onPointerUp={endResize} onPointerCancel={endResize} />
                  ))}
                  {!dragging && <span className="handle-hint">Drag a corner to resize</span>}
                </div>
              )}
              {!logo && (
                <div className="drop">
                  <div className="drop-msg">
                    <p>Drop the customer's logo here</p>
                    <small>
                      SVG or PNG with a transparent background ·{' '}
                      <button className="link" onClick={onChooseFile}>
                        choose a file
                      </button>{' '}
                      ·{' '}
                      <span style={{ position: 'relative', display: 'inline-block' }}>
                        <button className="link" aria-expanded={samplesOpen} aria-haspopup="menu" onClick={() => setSamplesOpen((o) => !o)}>
                          try a sample
                        </button>
                        {samplesOpen && (
                          <span className="menu samples-menu" role="menu">
                            {SAMPLE_LOGOS.map((s) => (
                              <button
                                key={s.fileName}
                                role="menuitem"
                                onClick={() => {
                                  setSamplesOpen(false)
                                  onPickSample(s.fileName)
                                }}
                              >
                                {s.name}
                              </button>
                            ))}
                          </span>
                        )}
                      </span>
                    </small>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="transport">
        <button className="play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause (Space)' : 'Play (Space)'}>
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <div className="timeline">
          <input
            type="range"
            min={0}
            max={LOOP_SECONDS}
            step={1 / 30}
            value={time}
            aria-label="Position in the loop"
            aria-valuetext={`${time.toFixed(1)} of ${LOOP_SECONDS} seconds`}
            style={{ ['--progress' as string]: `${(time / LOOP_SECONDS) * 100}%` }}
            onChange={(e) => seek(Number(e.target.value))}
          />
          {settle !== null && <span className="landed" style={{ left: `${(settle / LOOP_SECONDS) * 100}%` }} title="The logo lands" />}
        </div>
        <span className="time">
          {time.toFixed(1)} / {LOOP_SECONDS.toFixed(1)}
        </span>
      </div>
    </main>
  )
}

function moveChoice<T>(e: KeyboardEvent, values: T[], value: T, pick: (v: T) => void) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  e.preventDefault()
  const i = values.indexOf(value)
  const next = (i + step + values.length) % values.length
  pick(values[next])
  const group = e.currentTarget as HTMLElement
  requestAnimationFrame(() => (group.querySelectorAll('[role=radio]')[next] as HTMLElement | undefined)?.focus())
}

function RatioIcon({ w, h }: { w: number; h: number }) {
  const s = 15 / Math.max(w, h)
  return <span className="ratio" aria-hidden style={{ width: Math.round(w * s), height: Math.round(h * s) }} />
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}
