import { useCallback, useEffect, useRef, useState } from 'react'
import { downloadBlob, exportVideo, fileNameFor } from '../../lib/export'
import { exportGif, GIF_FPS } from '../../lib/gif'
import type { PreparedLogo } from '../../lib/logo'
import { FORMATS, FPS, LOOP_SECONDS, type FileType, type Format, type Settings } from '../../lib/types'
import { Segmented } from '../choices'
import { LivePreview } from '../LivePreview'
import { Check } from '../icons'

export type ExportJob =
  | { status: 'waiting' }
  | { status: 'rendering'; progress: number }
  | { status: 'done'; blob: Blob; fileName: string }
  | { status: 'error'; message: string }
  | { status: 'cancelled' }

/**
 * Runs exports one size at a time and downloads each as soon as it's ready. Lives in the editor
 * page, so closing the panel doesn't stop it; leaving the editor does.
 */
export function useExports(projectName: string, settings: Settings, logo: PreparedLogo | null) {
  const [jobs, setJobs] = useState<Record<string, ExportJob>>({})
  const [running, setRunning] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const live = useRef({ projectName, settings, logo })
  live.current = { projectName, settings, logo }

  useEffect(() => () => abort.current?.abort(), [])

  // Closing or reloading the tab mid-export would lose the rest: ask first.
  useEffect(() => {
    if (!running) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [running])

  const start = useCallback(async (formats: Format[]) => {
    const controller = new AbortController()
    abort.current = controller
    // Snapshot what to export, so edits made meanwhile don't change the files.
    const snapshot = structuredClone(live.current.settings)
    const { logo, projectName } = live.current
    const encode = snapshot.fileType === 'gif' ? exportGif : exportVideo
    setJobs(Object.fromEntries(formats.map((f) => [f.id, { status: 'waiting' } as ExportJob])))
    setRunning(true)
    for (const f of formats) {
      if (controller.signal.aborted) break
      try {
        setJobs((j) => ({ ...j, [f.id]: { status: 'rendering', progress: 0 } }))
        const blob = await encode(snapshot, logo, f, (progress) => setJobs((j) => ({ ...j, [f.id]: { status: 'rendering', progress } })), controller.signal)
        const fileName = fileNameFor(projectName, f, snapshot.fileType)
        setJobs((j) => ({ ...j, [f.id]: { status: 'done', blob, fileName } }))
        downloadBlob(blob, fileName)
      } catch (e) {
        if (controller.signal.aborted) break
        setJobs((j) => ({ ...j, [f.id]: { status: 'error', message: (e as Error).message || 'This size could not be exported.' } }))
      }
    }
    // Anything not finished when cancelled says so; finished files stay downloadable.
    if (controller.signal.aborted) setJobs((j) => Object.fromEntries(Object.entries(j).map(([k, v]) => [k, v.status === 'done' || v.status === 'error' ? v : { status: 'cancelled' }])))
    setRunning(false)
  }, [])

  const cancel = useCallback(() => abort.current?.abort(), [])
  const clear = useCallback(() => setJobs({}), [])
  const done = Object.values(jobs).filter((j) => j.status === 'done').length
  const total = Object.keys(jobs).length
  return { jobs, running, start, cancel, clear, done, total }
}

type Exports = ReturnType<typeof useExports>

const THUMB_HEIGHT = 120

/**
 * Opens under Export: every size playing at its real shape, ticked or not (the brief's three
 * by default), then progress on each and a clear done state.
 */
export function ExportPanel({
  settings,
  logo,
  exports,
  supported,
  onFormats,
  onFileType,
  onClose,
}: {
  settings: Settings
  logo: PreparedLogo | null
  exports: Exports
  /** Whether this browser can encode MP4 (GIFs work in any browser). */
  supported: boolean
  onFormats: (ids: string[]) => void
  onFileType: (fileType: FileType) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { jobs, running, done, total } = exports
  const failed = Object.values(jobs).filter((j) => j.status === 'error').length

  // Focus moves into the panel when it opens, and back to the Export button when it's closed
  // from the keyboard or with Done (not when you click elsewhere: focus goes where you clicked).
  const returnFocus = useRef(false)
  useEffect(() => {
    ref.current?.focus()
    return () => {
      if (returnFocus.current) (document.querySelector('.export-button') as HTMLElement | null)?.focus()
    }
  }, [])
  const hasJobs = total > 0
  const chosen = FORMATS.filter((f) => settings.formats.includes(f.id))
  const gif = settings.fileType === 'gif'
  const canExport = gif || supported
  const noun = (n: number) => (gif ? (n === 1 ? 'GIF' : 'GIFs') : n === 1 ? 'video' : 'videos')

  // Escape or a click outside closes it (exporting carries on; the button shows progress).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      returnFocus.current = true
      onClose()
    }
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement
      if (!ref.current?.contains(el) && !el.closest('.export-button')) onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [onClose])

  const toggle = (id: string) => onFormats(settings.formats.includes(id) ? settings.formats.filter((x) => x !== id) : FORMATS.map((f) => f.id).filter((x) => x === id || settings.formats.includes(x)))
  const shown = hasJobs ? FORMATS.filter((f) => jobs[f.id]) : FORMATS

  return (
    <div className="export-panel" ref={ref} role="dialog" aria-label="Export" tabIndex={-1}>
      <h2>{running ? 'Exporting' : hasJobs ? 'Exported' : 'Export'}</h2>
      <p className="sub">
        {!canExport
          ? 'MP4 export needs a recent version of Chrome, Edge or Safari. GIFs work in any browser.'
          : running
            ? `Keep this tab open. Each ${noun(1)} downloads as soon as it’s ready.`
            : hasJobs
              ? done === 0
                ? `None of the ${noun(2)} could be exported. Try again, or try fewer sizes.`
                : failed > 0
                  ? `Finished ${noun(2)} are in your downloads; the others could not be exported.`
                  : `Finished ${noun(2)} are in your downloads.`
              : 'Each size plays here, so you can see how the logo and caption sit before choosing.'}
      </p>

      {!hasJobs && (
        <div className="export-type">
          <Segmented<FileType>
            label="File type"
            value={settings.fileType}
            onChange={onFileType}
            options={[
              { value: 'mp4', label: 'MP4 video' },
              { value: 'gif', label: 'GIF' },
            ]}
          />
        </div>
      )}

      <div className="export-sizes">
        {shown.map((f) => {
          const job = jobs[f.id]
          const on = settings.formats.includes(f.id)
          const width = Math.round((THUMB_HEIGHT * f.width) / f.height)
          return (
            <div key={f.id} className={`export-size${!hasJobs && !on ? ' off' : ''}`}>
              {hasJobs ? (
                <div className="export-thumb" style={{ width }}>
                  <LivePreview settings={settings} logo={logo} frame={f} width={width} playing={false} />
                  {job?.status === 'rendering' && (
                    <span className="bar">
                      <i style={{ width: `${Math.round(job.progress * 100)}%` }} />
                    </span>
                  )}
                  {job?.status === 'done' && (
                    <span className="badge">
                      <Check size={12} />
                      Downloaded
                    </span>
                  )}
                  {(job?.status === 'waiting' || job?.status === 'cancelled') && <span className="veil" />}
                </div>
              ) : (
                <button className="export-thumb" style={{ width }} role="checkbox" aria-checked={on} aria-label={`${f.ratio} ${f.label}`} onClick={() => toggle(f.id)}>
                  <LivePreview settings={settings} logo={logo} frame={f} width={width} />
                  <span className="tick" aria-hidden>
                    {on && <Check size={11} />}
                  </span>
                </button>
              )}
              <div className="export-caption">
                <b>{f.ratio}</b>
                <small>
                  {!job
                    ? f.use
                    : job.status === 'waiting'
                      ? 'Next'
                      : job.status === 'rendering'
                        ? `${Math.round(job.progress * 100)}%`
                        : job.status === 'done'
                          ? `${job.fileName} · ${formatBytes(job.blob.size)}`
                          : job.status === 'cancelled'
                            ? 'Cancelled'
                            : job.message}
                </small>
                {job?.status === 'done' && (
                  <button className="link again" onClick={() => downloadBlob(job.blob, job.fileName)}>
                    Download again
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="export-foot">
        <span className="muted">
          {running ? `${done} of ${total} done` : hasJobs ? `${done} of ${total} downloaded` : gif ? `${LOOP_SECONDS} s loop · ${GIF_FPS} fps · GIF` : `${LOOP_SECONDS} s loop · ${FPS} fps · MP4`}
        </span>
        {running ? (
          <button className="btn-quiet" onClick={exports.cancel}>
            Cancel
          </button>
        ) : hasJobs ? (
          <div className="foot-actions">
            <button className="btn-quiet" onClick={exports.clear}>
              Export again
            </button>
            <button
              className="btn-dark"
              onClick={() => {
                returnFocus.current = true
                exports.clear()
                onClose()
              }}
            >
              Done
            </button>
          </div>
        ) : (
          <button className="btn-dark" disabled={!canExport || !logo || chosen.length === 0} onClick={() => exports.start(chosen)}>
            {chosen.length === 0 ? 'Choose a size' : `Export ${chosen.length} ${noun(chosen.length)}`}
          </button>
        )}
      </div>
    </div>
  )
}

function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}
