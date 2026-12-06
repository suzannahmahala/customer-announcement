import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CaptionPanel } from '../components/editor/CaptionPanel'
import { LogoPanel } from '../components/editor/LogoPanel'
import { ExtrasPanel } from '../components/editor/ExtrasPanel'
import { FrameControls } from '../components/editor/FrameControls'
import { MoreSettings } from '../components/editor/MoreSettings'
import { MotionOptions } from '../components/editor/MotionOptions'
import { MotionPicker } from '../components/editor/MotionPicker'
import { Stage } from '../components/editor/Stage'
import { NEW_NAME, TopBar, type SaveState } from '../components/editor/TopBar'
import { PhoneView } from '../components/editor/PhoneView'
import { NARROW_SCREEN, useMediaQuery } from '../components/useMediaQuery'
import { ExportPanel, useExports } from '../components/editor/ExportPanel'
import { captionTooSmall, measureCaption } from '../lib/animations/caption'
import { hexToRgb } from '../lib/color'
import { getLogo, getProject, putLogo, updateProject } from '../lib/db'
import { canExportVideo, renderThumbnail } from '../lib/export'
import { ACCEPTED_TYPES, isAcceptedFile, lowContrastShare, prepareLogo, type PreparedLogo } from '../lib/logo'
import { loadSampleLogo, SAMPLE_LOGOS } from '../lib/samples'
import { resolveTheme, THEMES } from '../lib/theme'
import { FORMATS, type ProjectRecord, type Settings } from '../lib/types'
import { nameFromFile, ANIMATION_NAMES } from '../lib/ui'

export function Editor() {
  const { id } = useParams<{ id: string }>()
  const [project, setProject] = useState<ProjectRecord | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [name, setName] = useState('')
  const [logo, setLogo] = useState<PreparedLogo | null>(null)
  // On a phone, the video and a note that editing needs a computer, unless asked for the editor.
  const narrow = useMediaQuery(NARROW_SCREEN)
  const [editorAnyway, setEditorAnyway] = useState(false)
  const [logoName, setLogoName] = useState<string | null>(null)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [exportOpen, setExportOpen] = useState(false)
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

  // What the renderer sees: the cursor's name tag falls back to the announcement's name.
  const renderSettings = useMemo<Settings | null>(
    () => (settings ? { ...settings, customerName: settings.customerName.trim() || (name === NEW_NAME ? '' : name.trim()) } : null),
    [settings, name],
  )

  // ── Autosave ──
  // Only after a real change, so opening an announcement doesn't bump its "edited" time.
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
        await updateProject(id, { settings, name: name.trim() || NEW_NAME, logoName, thumbnail })
        setSaveState('saved')
      } catch {
        setSaveState('error')
      }
    }
    pendingSave.current = save
    const t = setTimeout(save, 600)
    return () => clearTimeout(t)
  }, [id, settings, renderSettings, name, logo, logoName, logoVersion])

  // Save an unsaved change when leaving the editor.
  useEffect(() => () => pendingSave.current?.(), [])

  const patch = useCallback((p: Partial<Settings>) => setSettings((s) => (s ? { ...s, ...p } : s)), [])
  const exports = useExports(name, renderSettings ?? (settings as Settings), logo)
  const closeExport = useCallback(() => setExportOpen(false), [])

  const applyLogo = useCallback(
    async (file: File, displayName?: string) => {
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
        // Light or dark is picked again to suit the new logo (a white logo needs dark).
        patch({ theme: 'auto' })
        // A new announcement takes its name from the first logo.
        setName((n) => (n === NEW_NAME || !n.trim() ? displayName ?? nameFromFile(file.name) : n))
      } catch (e) {
        setLogoError((e as Error).message)
      }
    },
    [id, patch],
  )

  const applySample = useCallback(
    async (fileName: string) => {
      const sample = SAMPLE_LOGOS.find((s) => s.fileName === fileName)
      if (!sample) return
      try {
        await applyLogo(await loadSampleLogo(sample), sample.name)
      } catch (e) {
        setLogoError((e as Error).message)
      }
    },
    [applyLogo],
  )

  if (notFound) {
    return (
      <div className="centered">
        <p>This announcement doesn't exist.</p>
        <Link to="/" className="btn-dark">
          Back to announcements
        </Link>
      </div>
    )
  }
  if (!project || !settings || !renderSettings) return null
  if (narrow && !editorAnyway) return <PhoneView name={name} settings={renderSettings} logo={logo} onOpenEditor={() => setEditorAnyway(true)} />

  const exportFormats = FORMATS.filter((f) => settings.formats.includes(f.id))
  const theme = resolveTheme(settings.theme, logo)
  const warnings = logo ? logoWarnings(logo, settings) : []
  const tooSmallIn =
    settings.captionStyle === 'plain'
      ? exportFormats.filter((f) => captionTooSmall(f.width, f.height, settings.captionText, measureCaption)).map((f) => f.ratio)
      : []
  const exportSupported = canExportVideo()

  return (
    <div className="editor">
      <TopBar name={name} onName={setName} saveState={saveState}>
        <button
          className={`btn-dark export-button${exports.running ? ' busy' : ''}`}
          disabled={!logo}
          aria-expanded={exportOpen}
          aria-haspopup="dialog"
          onClick={() => setExportOpen((o) => !o)}
        >
          {exports.running ? (
            `Exporting ${Math.min(exports.done + 1, exports.total)} of ${exports.total}`
          ) : (
            <>
              Export <span className="count">{exportFormats.length}</span>
            </>
          )}
        </button>
        {exportOpen && (
          <ExportPanel
            settings={renderSettings}
            logo={logo}
            exports={exports}
            supported={exportSupported}
            onFormats={(formats) => patch({ formats })}
            onFileType={(fileType) => patch({ fileType })}
            onClose={closeExport}
          />
        )}
      </TopBar>

      <div className="editor-body">
        <aside className={`sidebar${logo ? '' : ' waiting'}`}>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED_TYPES}
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) applyLogo(file)
              e.target.value = ''
            }}
          />
          <LogoPanel
            logo={logo}
            logoName={logoName}
            onChoose={() => fileInput.current?.click()}
            size={settings.logoSize}
            onSize={(logoSize) => patch({ logoSize })}
            warnings={warnings}
            error={logoError}
          />
          <MotionPicker settings={renderSettings} logo={logo} onChange={(animation) => patch({ animation })}>
            <MoreSettings label={`Settings for ${ANIMATION_NAMES[settings.animation]}`}>
              <MotionOptions settings={settings} onChange={setSettings} videoName={name === NEW_NAME ? '' : name} />
            </MoreSettings>
          </MotionPicker>
          <CaptionPanel settings={settings} theme={theme} brandColors={logo?.brandColors ?? []} onChange={patch} tooSmallIn={tooSmallIn} disabled={!logo} />
          <ExtrasPanel settings={settings} onChange={setSettings} disabled={!logo} />
        </aside>
        <Stage settings={renderSettings} logo={logo} onPatch={patch} onDropFile={applyLogo} onChooseFile={() => fileInput.current?.click()} onPickSample={applySample}>
          <FrameControls settings={settings} resolvedTheme={theme} onChange={setSettings} />
        </Stage>
      </div>

    </div>
  )
}

/** Short, plain warnings about logos that won't look their best; only when they apply. */
function logoWarnings(logo: PreparedLogo, settings: Settings): string[] {
  const out: string[] = []
  if (logo.isOpaque) out.push('This image has a solid background. A transparent PNG or SVG will look much better.')
  if (!logo.isSvg && Math.max(logo.width, logo.height) < 900) out.push('This image is small, so it may look soft. An SVG or a larger PNG will be sharper.')
  const onLight = lowContrastShare(logo, hexToRgb(THEMES.light.background))
  const onDark = lowContrastShare(logo, hexToRgb(THEMES.dark.background))
  if (onLight > 0.2 && onDark > 0.2) {
    out.push('Parts of this logo are hard to see on both the light and the dark canvas.')
  } else if (settings.theme !== 'auto') {
    const share = settings.theme === 'light' ? onLight : onDark
    if (share > 0.2) out.push(`Parts of this logo are hard to see on the ${settings.theme} canvas. Auto picks the one it reads best on.`)
  }
  return out
}
