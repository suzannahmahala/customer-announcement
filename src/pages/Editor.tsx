import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnimationPanel } from '../components/AnimationPanel'
import { captionTooSmall, measureCaption } from '../lib/animations/caption'
import { Field, Section, Segmented, Slider } from '../components/controls'
import { ExportDialog } from '../components/ExportDialog'
import { Stage } from '../components/Stage'
import { hexToRgb } from '../lib/color'
import { getLogo, getProject, putLogo, updateProject } from '../lib/db'
import { canExportVideo, renderThumbnail } from '../lib/export'
import { ACCEPTED_TYPES, isAcceptedFile, lowContrastShare, prepareLogo, type PreparedLogo } from '../lib/logo'
import { loadSampleLogo, SAMPLE_LOGOS } from '../lib/samples'
import { resolveTheme, THEMES } from '../lib/theme'
import { CAPTION_MAX_LENGTH, FORMATS, getFormat, type CanvasTheme, type ProjectRecord, type Settings } from '../lib/types'

type SaveState = 'saved' | 'saving' | 'error'

const LOGO_SIZE = { min: 0.7, max: 1.3 }

export function Editor() {
  const { id } = useParams<{ id: string }>()
  const [project, setProject] = useState<ProjectRecord | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [name, setName] = useState('')
  const [logo, setLogo] = useState<PreparedLogo | null>(null)
  const [logoName, setLogoName] = useState<string | null>(null)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [exporting, setExporting] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  // ── Load ──
  useEffect(() => {
    if (!id) return
    let cancelled = false
    ;(async () => {
      const p = await getProject(id)
      if (cancelled) return
      if (!p) {
        setNotFound(true)
        return
      }
      let prepared: PreparedLogo | null = null
      const blob = await getLogo(id)
      if (blob) {
        try {
          prepared = await prepareLogo(blob)
        } catch (e) {
          setLogoError((e as Error).message)
        }
      }
      if (cancelled) return
      setProject(p)
      setLogo(prepared)
      setSettings(p.settings)
      setName(p.name)
      setLogoName(p.logoName)
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  // What the renderer sees: the name tag falls back to the video name.
  const renderSettings = useMemo<Settings | null>(
    () => (settings ? { ...settings, customerName: settings.customerName.trim() || name.trim() } : null),
    [settings, name],
  )

  // ── Autosave ──
  // Only save after a real change, so opening a video doesn't bump its "edited" time.
  const [logoVersion, setLogoVersion] = useState(0)
  const lastSaved = useRef<string | null>(null)
  const pendingSave = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (!id || !settings || !renderSettings) return
    const key = JSON.stringify([settings, name, logoName, logoVersion])
    if (lastSaved.current === null) lastSaved.current = key
    if (lastSaved.current === key) return
    lastSaved.current = key
    setSaveState('saving')
    const save = async () => {
      pendingSave.current = null
      try {
        const thumbnail = await renderThumbnail(renderSettings, logo)
        await updateProject(id, { settings, name: name.trim() || 'Untitled', logoName, thumbnail })
        setSaveState('saved')
      } catch {
        setSaveState('error')
      }
    }
    pendingSave.current = save
    const t = setTimeout(save, 600)
    return () => clearTimeout(t)
  }, [id, settings, renderSettings, name, logo, logoName, logoVersion])

  // Flush an unsaved change when leaving the editor.
  useEffect(() => () => pendingSave.current?.(), [])

  const update = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((s) => (s ? { ...s, [key]: value } : s))
  }, [])

  const scaleLogo = useCallback((delta: number) => {
    setSettings((s) => (s ? { ...s, logoSize: clamp(s.logoSize + delta, LOGO_SIZE.min, LOGO_SIZE.max) } : s))
  }, [])

  const handleFile = useCallback(
    async (file: File) => {
      if (!id) return
      if (!isAcceptedFile(file)) {
        setLogoError('Please choose an SVG or PNG file.')
        return
      }
      setLogoError(null)
      try {
        const prepared = await prepareLogo(file)
        await putLogo(id, file)
        setLogo(prepared)
        setLogoName(file.name)
        setLogoVersion((v) => v + 1)
      } catch (e) {
        setLogoError((e as Error).message)
      }
    },
    [id],
  )

  const handleSample = useCallback(
    async (fileName: string) => {
      const sample = SAMPLE_LOGOS.find((s) => s.fileName === fileName)
      if (!sample) return
      try {
        await handleFile(await loadSampleLogo(sample))
      } catch (e) {
        setLogoError((e as Error).message)
      }
    },
    [handleFile],
  )

  if (notFound) {
    return (
      <div className="centered">
        <p>This video doesn't exist.</p>
        <Link to="/" className="button">
          Back to all videos
        </Link>
      </div>
    )
  }
  if (!project || !settings || !renderSettings) return null

  const selectedFormats = FORMATS.filter((f) => settings.formats.includes(f.id))
  const previewFormat = selectedFormats.find((f) => f.id === settings.previewFormat) ?? selectedFormats[0] ?? getFormat('landscape')
  const exportSupported = canExportVideo()
  const autoTheme = resolveTheme('auto', logo)
  const warnings = logo ? logoWarnings(logo, settings) : []
  // Formats where the caption has to shrink below the small size to fit.
  const smallCaptionIn = selectedFormats.filter((f) => captionTooSmall(f.width, f.height, settings.captionText, settings.captionSize, measureCaption))

  return (
    <div className="editor">
      <header className="topbar">
        <div className="topbar-left">
          <Link to="/" className="back-link">
            ← Videos
          </Link>
          <input
            className="title-input"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            aria-label="Video name"
          />
          <span className={`save-state ${saveState}`}>
            {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved' : 'Saved'}
          </span>
        </div>
        <button
          className="button primary"
          disabled={!logo || selectedFormats.length === 0 || !exportSupported}
          title={!exportSupported ? 'Video export needs a recent version of Chrome, Edge or Safari' : undefined}
          onClick={() => setExporting(true)}
        >
          Export {selectedFormats.length > 1 ? `${selectedFormats.length} videos` : 'video'}
        </button>
      </header>

      <div className="editor-body">
        <aside className="sidebar">
          <Section title="Logo">
            <input
              ref={fileInput}
              type="file"
              accept={ACCEPTED_TYPES}
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleFile(file)
                e.target.value = ''
              }}
            />
            {logo ? (
              <div className="logo-file">
                <div className="logo-file-thumb">
                  <LogoThumb logo={logo} />
                </div>
                <div className="logo-file-name" title={logoName ?? ''}>
                  {logoName ?? 'Logo'}
                </div>
                <button className="button small" onClick={() => fileInput.current?.click()}>
                  Replace
                </button>
              </div>
            ) : (
              <button className="dropzone" onClick={() => fileInput.current?.click()}>
                <strong>Upload logo</strong>
                <span>SVG or PNG · or drop it on the preview</span>
              </button>
            )}
            {SAMPLE_LOGOS.length > 0 && (
              <select className="input" aria-label="Use a sample logo" value="" onChange={(e) => handleSample(e.target.value)}>
                <option value="" disabled>
                  Use a sample logo…
                </option>
                {SAMPLE_LOGOS.map((s) => (
                  <option key={s.fileName} value={s.fileName}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            {logoError && <p className="error small">{logoError}</p>}
            {warnings.map((w) => (
              <p key={w} className="notice">
                {w}
              </p>
            ))}
            <Field label="Size">
              <Slider
                value={settings.logoSize}
                min={LOGO_SIZE.min}
                max={LOGO_SIZE.max}
                onChange={(v) => update('logoSize', v)}
                format={(v) => `${Math.round(v * 100)}%`}
                disabled={!logo}
              />
            </Field>
          </Section>

          <Section title="Animation">
            <AnimationPanel settings={settings} videoId={project.id} videoName={name} onChange={setSettings} />
          </Section>

          <Section title="Caption">
            <Field label="Text" hint="Optional. Keep it short - one line.">
              <input
                className="input"
                placeholder="e.g. Welcome, Acme!"
                value={settings.captionText}
                maxLength={CAPTION_MAX_LENGTH}
                onChange={(e) => update('captionText', e.target.value)}
              />
            </Field>
            {settings.captionText.trim() && (
              <>
                <Field label="Size">
                  <Segmented<Settings['captionSize']>
                    value={settings.captionSize}
                    onChange={(v) => update('captionSize', v)}
                    options={[
                      { value: 'small', label: 'Small' },
                      { value: 'medium', label: 'Medium' },
                      { value: 'large', label: 'Large' },
                    ]}
                  />
                </Field>
                {smallCaptionIn.length > 0 && (
                  <p className="notice">
                    At {smallCaptionIn.map((f) => f.ratio).join(', ')} this caption has to shrink below the small size to fit, so it may be hard to read on a phone. A shorter line will read better.
                  </p>
                )}
                <Field label="Position">
                  <Segmented<Settings['captionPosition']>
                    value={settings.captionPosition}
                    onChange={(v) => update('captionPosition', v)}
                    options={[
                      { value: 'below', label: 'Below the logo' },
                      { value: 'above', label: 'Above the logo' },
                    ]}
                  />
                </Field>
              </>
            )}
          </Section>

          <Section title="Canvas">
            <Segmented<CanvasTheme>
              value={settings.theme}
              onChange={(v) => update('theme', v)}
              options={[
                { value: 'auto', label: `Auto (${autoTheme.name})` },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
            <label className="check-field">
              <input type="checkbox" checked={settings.canvasUi} onChange={(e) => update('canvasUi', e.target.checked)} />
              Show the tldraw toolbar
            </label>
          </Section>

          <Section title="Export sizes" aside={<span className="muted small">{selectedFormats.length} selected</span>}>
            <div className="formats">
              {FORMATS.map((f) => {
                const checked = settings.formats.includes(f.id)
                return (
                  <label key={f.id} className={`format ${checked ? 'checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        update('formats', checked ? settings.formats.filter((x) => x !== f.id) : [...settings.formats, f.id])
                      }
                    />
                    <RatioIcon w={f.width} h={f.height} />
                    <span className="format-text">
                      <span className="format-title">
                        {f.label} <span className="muted">{f.ratio}</span>
                      </span>
                      <span className="format-use">
                        {f.width}×{f.height} · {f.use}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
            {!exportSupported && <p className="notice">Video export needs a recent version of Chrome, Edge or Safari.</p>}
          </Section>
        </aside>

        <main className="editor-main">
          <div className="format-tabs" role="tablist">
            {selectedFormats.length === 0 ? (
              <span className="muted small">Select an export size to preview it</span>
            ) : (
              selectedFormats.map((f) => (
                <button
                  key={f.id}
                  role="tab"
                  aria-selected={f.id === previewFormat.id}
                  className={f.id === previewFormat.id ? 'active' : ''}
                  onClick={() => update('previewFormat', f.id)}
                >
                  <RatioIcon w={f.width} h={f.height} />
                  {f.ratio}
                </button>
              ))
            )}
          </div>
          <Stage settings={renderSettings} logo={logo} format={previewFormat} onScaleLogo={scaleLogo} onDropFile={handleFile} />
        </main>
      </div>

      {exporting && (
        <ExportDialog projectName={name} settings={renderSettings} logo={logo} formats={selectedFormats} onClose={() => setExporting(false)} />
      )}
    </div>
  )
}

/** Plain-language warnings about logos that won't look their best. */
function logoWarnings(logo: PreparedLogo, settings: Settings): string[] {
  const out: string[] = []
  if (logo.isOpaque) {
    out.push('This image has a solid background, so the animations will treat it as a filled rectangle. A transparent PNG or SVG will look much better.')
  }
  if (!logo.isSvg && Math.max(logo.width, logo.height) < 900) {
    out.push(`This image is small (${logo.width}×${logo.height} px) and may look soft in the video. An SVG or a larger PNG will be sharper.`)
  }
  const onLight = lowContrastShare(logo, hexToRgb(THEMES.light.background))
  const onDark = lowContrastShare(logo, hexToRgb(THEMES.dark.background))
  if (onLight > 0.2 && onDark > 0.2) {
    out.push('Parts of this logo are hard to see on both the light and the dark canvas. A version made for the other background may work better.')
  } else if (settings.theme !== 'auto') {
    const share = settings.theme === 'light' ? onLight : onDark
    if (share > 0.2) out.push(`Parts of this logo are hard to see on the ${settings.theme} canvas. Try the other one.`)
  }
  return out
}

function RatioIcon({ w, h }: { w: number; h: number }) {
  const max = 16
  const s = max / Math.max(w, h)
  return (
    <span className="ratio-icon" aria-hidden>
      <span style={{ width: Math.round(w * s), height: Math.round(h * s) }} />
    </span>
  )
}

function LogoThumb({ logo }: { logo: PreparedLogo }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const size = 80
    c.width = size
    c.height = size
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, size, size)
    const k = Math.min((size * 0.8) / logo.width, (size * 0.8) / logo.height)
    const w = logo.width * k
    const h = logo.height * k
    ctx.drawImage(logo.image, (size - w) / 2, (size - h) / 2, w, h)
  }, [logo])
  return <canvas ref={ref} />
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}
