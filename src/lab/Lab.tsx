import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ParamControl } from '../components/ParamControl'
import { ensureAssets } from '../lib/assets'
import { ANIMATION_IDS, ANIMATIONS as LAB_VARIANTS } from '../lib/animations'
import { type CaptionMode, type CaptionPosition, type CaptionSize, type CaptionStyle, type NoteColor } from '../lib/animations/caption'
import { buildEnv } from '../lib/animations/env'
import { drawAnimationFrame } from '../lib/animations/frame'
import { defaults, LOOP, type Env, type LabVariant, type Params, type ParamValue } from '../lib/animations/kit'
import { getLogo, getProject } from '../lib/db'
import { prepareLogo, type PreparedLogo } from '../lib/logo'
import { loadSampleLogo, SAMPLE_LOGOS } from '../lib/samples'
import { paramsFor } from '../lib/settings'
import { DEFAULT_SETTINGS, type CanvasTheme, type Settings } from '../lib/types'

const RATIOS = {
  landscape: { label: '16:9', W: 1920, H: 1080 },
  square: { label: '1:1', W: 1080, H: 1080 },
  classic: { label: '4:3', W: 1440, H: 1080 },
  portrait: { label: '4:5', W: 1080, H: 1350 },
  vertical: { label: '9:16', W: 1080, H: 1920 },
} as const
type Ratio = keyof typeof RATIOS

const STORAGE_KEY = 'loop-lab:v1'

interface Saved {
  params: Record<string, Params>
  ratio: Ratio
  theme: CanvasTheme
  size: number
  sample: string
  captionText: string
  captionSize: CaptionSize
  captionMode: CaptionMode
  captionPosition: CaptionPosition
  captionStyle: CaptionStyle
  captionColor: NoteColor
  tldrawCredit: boolean
  canvasUi: boolean
}

/** A video opened with `?video=<id>`: the lab shows it as it will export, and saves nothing. */
type VideoState = null | 'loading' | 'missing' | { id: string; name: string; customerName: string }

function load(): Partial<Saved> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function save(s: Saved) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
  } catch {
    // Private windows can refuse storage; the lab still works without it.
  }
}

function displayName(fileName: string) {
  return SAMPLE_LOGOS.find((s) => s.fileName === fileName)?.name ?? fileName.replace(/\.\w+$/, '')
}

function initialParams(saved: Partial<Saved>): Record<string, Params> {
  return Object.fromEntries(LAB_VARIANTS.map((v) => [v.id, { ...defaults(v), ...(saved.params?.[v.id] ?? {}) }]))
}

export function Lab() {
  const saved = useMemo(load, [])
  const [ratio, setRatio] = useState<Ratio>(saved.ratio ?? 'landscape')
  const [theme, setTheme] = useState<CanvasTheme>(saved.theme ?? 'auto')
  const [size, setSize] = useState(saved.size ?? 1)
  const [sample, setSample] = useState(saved.sample ?? 'replit.svg')
  const [uploadName, setUploadName] = useState<string | null>(null)
  const [logo, setLogo] = useState<PreparedLogo | null>(null)
  const [params, setParams] = useState<Record<string, Params>>(() => initialParams(saved))
  const [captionText, setCaptionText] = useState(saved.captionText ?? '')
  const [captionSize, setCaptionSize] = useState<CaptionSize>(saved.captionSize ?? 'medium')
  const [captionMode, setCaptionMode] = useState<CaptionMode>(saved.captionMode ?? 'fade')
  const [captionPosition, setCaptionPosition] = useState<CaptionPosition>(saved.captionPosition ?? 'below')
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>(saved.captionStyle ?? 'plain')
  const [captionColor, setCaptionColor] = useState<NoteColor>(saved.captionColor ?? 'blue')
  const [tldrawCredit, setTldrawCredit] = useState(saved.tldrawCredit ?? false)
  const [canvasUi, setCanvasUi] = useState(saved.canvasUi ?? true)
  const videoId = useMemo(() => new URLSearchParams(window.location.search).get('video'), [])
  const [video, setVideo] = useState<VideoState>(videoId ? 'loading' : null)
  const previewOnly = video !== null && video !== 'missing'
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [time, setTime] = useState(0)
  const [focus, setFocus] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [copied, setCopied] = useState(false)
  const [reports, setReports] = useState<Record<string, string>>({})
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    ensureAssets().then(() => setReady(true))
  }, [])

  // Opened from a video: load its logo and settings once.
  useEffect(() => {
    if (!videoId) return
    let cancelled = false
    ;(async () => {
      const p = await getProject(videoId)
      if (cancelled) return
      if (!p) {
        setVideo('missing')
        return
      }
      const blob = await getLogo(videoId)
      const prepared = blob ? await prepareLogo(blob).catch(() => null) : null
      if (cancelled) return
      const st = p.settings
      setLogo(prepared)
      setUploadName(p.logoName ?? p.name)
      setSize(st.logoSize)
      setTheme(st.theme)
      setCanvasUi(st.canvasUi)
      setCaptionText(st.captionText)
      setCaptionSize(st.captionSize)
      setCaptionPosition(st.captionPosition)
      setCaptionStyle(st.captionStyle)
      setCaptionColor(st.captionColor)
      setTldrawCredit(st.tldrawCredit)
      setCaptionMode('fade')
      setParams(Object.fromEntries(ANIMATION_IDS.map((id) => [id, paramsFor(st, id)])))
      if (st.previewFormat in RATIOS) setRatio(st.previewFormat as Ratio)
      setVideo({ id: p.id, name: p.name, customerName: st.customerName.trim() || p.name })
    })()
    return () => {
      cancelled = true
    }
  }, [videoId])

  useEffect(() => {
    if (uploadName || previewOnly) return
    let cancelled = false
    const s = SAMPLE_LOGOS.find((x) => x.fileName === sample) ?? SAMPLE_LOGOS[0]
    loadSampleLogo(s)
      .then(prepareLogo)
      .then((l) => !cancelled && setLogo(l))
    return () => {
      cancelled = true
    }
  }, [sample, uploadName, previewOnly])

  // A video opened from the editor is a preview: it never overwrites the lab's own tuning.
  useEffect(() => {
    if (previewOnly) return
    save({ params, ratio, theme, size, sample, captionText, captionSize, captionMode, captionPosition, captionStyle, captionColor, tldrawCredit, canvasUi })
  }, [params, ratio, theme, size, sample, captionText, captionSize, captionMode, captionPosition, captionStyle, captionColor, tldrawCredit, canvasUi, previewOnly, video])

  const { W, H } = RATIOS[ratio]
  const name = uploadName ? uploadName.replace(/\.\w+$/, '') : displayName(sample)

  // Built by the same code as the prototype's renderer, so the lab shows what exports.
  const env = useMemo<Env | null>(() => {
    if (!logo || !ready) return null
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      logoSize: size,
      theme,
      canvasUi,
      captionText,
      captionSize,
      captionPosition,
      captionStyle,
      captionColor,
      tldrawCredit,
      customerName: typeof video === 'object' && video ? video.customerName : name,
    }
    return buildEnv(W, H, settings, logo)
  }, [logo, ready, W, H, size, theme, canvasUi, name, video, captionText, captionSize, captionPosition, captionStyle, captionColor, tldrawCredit])

  // ── One animation loop drives every canvas, so they all stay in sync ──
  const canvases = useRef(new Map<string, HTMLCanvasElement>())
  const live = useRef({ t: 0, playing, speed, env, params, captionMode, canvasUi })
  live.current.captionMode = captionMode
  live.current.canvasUi = canvasUi
  live.current.playing = playing
  live.current.speed = speed
  live.current.env = env
  live.current.params = params

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let lastShown = -1
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      const L = live.current
      if (L.playing) L.t = (L.t + dt * L.speed) % LOOP
      if (L.env && ready) {
        for (const [id, canvas] of canvases.current) {
          const v = LAB_VARIANTS.find((x) => x.id === id)
          if (v) renderTo(canvas, v, L.env, L.t, L.params[id], L.captionMode, L.canvasUi)
        }
      }
      const shown = Math.round(L.t * 30)
      if (shown !== lastShown) {
        lastShown = shown
        setTime(L.t)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [ready])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(target.tagName)) return
      if (e.code === 'Space') {
        e.preventDefault()
        setPlaying((p) => !p)
      }
      if (e.key === 'Escape') setFocus(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const registerCanvas = useCallback((id: string) => (el: HTMLCanvasElement | null) => {
    if (el) canvases.current.set(id, el)
    else canvases.current.delete(id)
  }, [])

  const setParam = (id: string, key: string, value: ParamValue) => {
    setParams((all) => ({ ...all, [id]: { ...all[id], [key]: value } }))
    setReports((r) => ({ ...r, [id]: '' }))
  }

  const copySettings = async () => {
    const text = JSON.stringify({ ratio, theme, logoSize: size, canvasUi, tldrawCredit, text: { captionText, captionSize, captionMode, captionPosition, captionStyle, captionColor }, variants: params }, null, 2)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      window.prompt('Copy these settings', text)
    }
  }

  const visible = focus ? LAB_VARIANTS.filter((v) => v.id === focus) : LAB_VARIANTS

  return (
    <div className={`lab ${focus ? 'focused' : ''}`}>
      <header className="lab-bar">
        <div className="lab-title">
          <strong>Loop lab</strong>
          <span className="muted">8-second loops</span>
        </div>
        <div className="lab-controls">
          <label className="lab-field">
            <span>Logo</span>
            <select
              value={uploadName ? '__upload' : sample}
              onChange={(e) => {
                if (e.target.value === '__upload') return
                setUploadName(null)
                setSample(e.target.value)
              }}
            >
              {SAMPLE_LOGOS.map((s) => (
                <option key={s.fileName} value={s.fileName}>
                  {s.name}
                </option>
              ))}
              {uploadName && <option value="__upload">{uploadName}</option>}
            </select>
          </label>
          <button className="lab-button" onClick={() => fileInput.current?.click()}>
            Upload…
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/svg+xml,image/png,.svg,.png"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              setLogo(await prepareLogo(file))
              setUploadName(file.name)
            }}
          />
          <Segmented value={ratio} onChange={setRatio} options={Object.entries(RATIOS).map(([k, r]) => ({ value: k as Ratio, label: r.label }))} />
          <Segmented value={theme} onChange={setTheme} options={[{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          <Segmented value={canvasUi ? 'on' : 'off'} onChange={(v) => setCanvasUi(v === 'on')} options={[{ value: 'on', label: 'Toolbar' }, { value: 'off', label: 'No toolbar' }]} />
          <Segmented value={tldrawCredit ? 'on' : 'off'} onChange={(v) => setTldrawCredit(v === 'on')} options={[{ value: 'off', label: 'Logo only' }, { value: 'on', label: '× tldraw' }]} />
          <label className="lab-field">
            <span>Size</span>
            <input type="range" min={0.6} max={1.4} step={0.01} value={size} onChange={(e) => setSize(Number(e.target.value))} />
          </label>
          <label className="lab-field">
            <span>Text</span>
            <input
              className="lab-text"
              type="text"
              placeholder="Optional text"
              maxLength={60}
              value={captionText}
              onChange={(e) => setCaptionText(e.target.value)}
            />
          </label>
          {captionText.trim() && (
            <>
              <Segmented value={captionStyle} onChange={setCaptionStyle} options={[{ value: 'plain', label: 'Plain' }, { value: 'handwritten', label: 'Handwritten' }]} />
              {captionStyle === 'handwritten' && (
                <Segmented value={captionColor} onChange={setCaptionColor} options={[{ value: 'blue', label: 'Blue' }, { value: 'logo', label: 'Logo colour' }, { value: 'ink', label: 'Black' }]} />
              )}
              <Segmented value={captionSize} onChange={setCaptionSize} options={[{ value: 'small', label: 'S' }, { value: 'medium', label: 'M' }, { value: 'large', label: 'L' }]} />
              <Segmented value={captionPosition} onChange={setCaptionPosition} options={[{ value: 'below', label: 'Below' }, { value: 'above', label: 'Above' }]} />
              <Segmented value={captionMode} onChange={setCaptionMode} options={[{ value: 'fade', label: 'Fades in' }, { value: 'always', label: 'Always on' }]} />
            </>
          )}
          <button className="lab-button primary" onClick={copySettings}>
            {copied ? 'Copied' : 'Copy settings'}
          </button>
        </div>
      </header>

      {typeof video === 'object' && video && (
        <div className="lab-video-bar">
          <span>
            Showing ‘{video.name}’ as it will export. Changes here are a preview and aren’t saved.
          </span>
          <a href={`/p/${encodeURIComponent(video.id)}`}>Back to the video</a>
        </div>
      )}
      {video === 'missing' && <div className="lab-video-bar">That video wasn’t found, so this is the lab with its own settings.</div>}

      <div className="lab-transport">
        <button className="lab-button" onClick={() => setPlaying((p) => !p)}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          className="lab-scrub"
          type="range"
          min={0}
          max={LOOP}
          step={1 / 30}
          value={time}
          onChange={(e) => {
            setPlaying(false)
            live.current.t = Number(e.target.value)
            setTime(live.current.t)
          }}
          aria-label="Time"
        />
        <span className="lab-time">
          {time.toFixed(2)} s · frame {Math.round(time * 30)}
        </span>
        <Segmented value={speed} onChange={setSpeed} options={[{ value: 0.25, label: '¼×' }, { value: 0.5, label: '½×' }, { value: 1, label: '1×' }]} />
        {focus && (
          <button className="lab-button" onClick={() => setFocus(null)}>
            Back to all
          </button>
        )}
      </div>

      <main className="lab-grid">
        {visible.map((v) => (
          <section key={v.id} className="lab-card">
            <div className="lab-card-head">
              <div>
                <h2>{v.title}</h2>
                <p>{v.description}</p>
                <p className="lab-inspo">After: {v.inspiration}</p>
              </div>
              <div className="lab-card-actions">
                {!focus && (
                  <button className="lab-button" onClick={() => setFocus(v.id)}>
                    Focus
                  </button>
                )}
              </div>
            </div>
            <div className="lab-canvas" style={{ aspectRatio: `${W} / ${H}` }}>
              <canvas ref={registerCanvas(v.id)} />
            </div>
            <div className="lab-params">
              {v.params.map((d) => (
                <ParamControl key={d.key} layout="lab" def={d} value={params[v.id][d.key]} onChange={(val) => setParam(v.id, d.key, val)} />
              ))}
            </div>
            <div className="lab-card-foot">
              <button
                className="lab-button"
                disabled={!env}
                onClick={() => env && setReports((r) => ({ ...r, [v.id]: checkLoop(v, env, params[v.id], captionMode, canvasUi) }))}
              >
                Check loop
              </button>
              <button className="lab-button" onClick={() => setParams((all) => ({ ...all, [v.id]: defaults(v) }))}>
                Reset
              </button>
              {reports[v.id] && <span className="lab-report">{reports[v.id]}</span>}
            </div>
          </section>
        ))}
      </main>
    </div>
  )
}

/** Draws one frame of a variant into a canvas, at whatever size the canvas is shown. */
function renderTo(canvas: HTMLCanvasElement, v: LabVariant, env: Env, t: number, p: Params, mode: CaptionMode, ui: boolean) {
  const box = canvas.parentElement!.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const pw = Math.max(1, Math.round(box.width * dpr))
  const ph = Math.max(1, Math.round(box.height * dpr))
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw
    canvas.height = ph
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(pw / env.W, 0, 0, ph / env.H, 0, 0)
  ctx.fillStyle = env.theme.background
  ctx.fillRect(0, 0, env.W, env.H)
  drawAnimationFrame(ctx, env, v, t, p, { captionMode: mode, canvasUi: ui, toolFollowsAnimation: true })
}

/**
 * Renders every frame of the loop small and measures how much each one
 * differs from the one before, including the join from the last frame back to
 * the first.
 */
function checkLoop(v: LabVariant, env: Env, p: Params, mode: CaptionMode, ui: boolean): string {
  const w = 320
  const h = Math.round((w * env.H) / env.W)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const frames = 240
  let first: Uint8ClampedArray | null = null
  let prev: Uint8ClampedArray | null = null
  const diffs: number[] = []
  const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
    let s = 0
    for (let k = 0; k < a.length; k += 4) s += Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2])
    return s / (w * h)
  }
  for (let i = 0; i < frames; i++) {
    ctx.setTransform(w / env.W, 0, 0, h / env.H, 0, 0)
    ctx.fillStyle = env.theme.background
    ctx.fillRect(0, 0, env.W, env.H)
    drawAnimationFrame(ctx, env, v, (i / frames) * LOOP, p, { captionMode: mode, canvasUi: ui, toolFollowsAnimation: true })
    const d = ctx.getImageData(0, 0, w, h).data.slice()
    if (prev) diffs.push(diff(d, prev))
    else first = d
    prev = d
  }
  const seam = diff(first!, prev!)
  const sorted = [...diffs].sort((a, b) => a - b)
  const biggest = Math.max(...diffs)
  const at = diffs.indexOf(biggest) + 1
  const typical = sorted[Math.floor(sorted.length * 0.9)]
  const joinOk = seam <= Math.max(0.05, typical)
  return `${joinOk ? 'Loops cleanly' : 'Visible jump at the loop point'} · join ${seam.toFixed(2)} · biggest change ${biggest.toFixed(2)} at ${(at / 30).toFixed(2)} s`
}

function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="lab-seg" role="radiogroup">
      {options.map((o) => (
        <button key={String(o.value)} role="radio" aria-checked={o.value === value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
