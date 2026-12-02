import { useState } from 'react'
import { ANIMATION_IDS } from '../../lib/animations'
import { paramsFor, setParam } from '../../lib/settings'
import type { Theme } from '../../lib/theme'
import { DEFAULT_SETTINGS, type CanvasTheme, type Settings } from '../../lib/types'
import { ANIMATION_NAMES, LOGO_SIZES, logoSizePreset, ZOOM_DEPTHS } from '../../lib/ui'
import { ColourDots, IconChoice, Segmented, Sizes, Switch } from '../choices'
import { ArrowDown, ArrowLeft, ArrowRight, ChevronDown } from '../icons'

const CAPTION_SIZES = { S: 'small', M: 'medium', L: 'large' } as const
const HIGHLIGHTS = [
  { value: 'yellow', color: '#ffd84d', label: 'Yellow' },
  { value: 'green', color: '#6ee69b', label: 'Green' },
  { value: 'blue', color: '#74cfff', label: 'Blue' },
  { value: 'pink', color: '#ff8fd9', label: 'Pink' },
  { value: 'mix', color: 'conic-gradient(#ffd84d 0 25%, #6ee69b 0 50%, #74cfff 0 75%, #ff8fd9 0)', label: 'A different colour each pass' },
]

/**
 * Everything beyond the main choices, closed by default and grouped by what it changes, in
 * plain words and tldraw's own S / M / L / XL rather than numbers. The selected animation
 * shows only its one main choice.
 */
export function MoreSettings({
  settings,
  onChange,
  resolvedTheme,
  videoName,
  disabled,
}: {
  settings: Settings
  onChange: (next: Settings) => void
  resolvedTheme: Theme
  videoName: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const id = settings.animation
  const params = paramsFor(settings, id)
  const set = (key: string, value: string | number) => onChange(setParam(settings, id, key, value))
  const patch = (p: Partial<Settings>) => onChange({ ...settings, ...p })
  const marksOn = params.celebrate !== 'off'
  const setMarks = (on: boolean) => {
    let next = settings
    for (const a of ANIMATION_IDS) next = setParam(next, a, 'celebrate', on ? 'tldraw' : 'off')
    onChange(next)
  }
  const reset = () =>
    onChange({
      ...settings,
      animationParams: {},
      logoSize: DEFAULT_SETTINGS.logoSize,
      theme: DEFAULT_SETTINGS.theme,
      canvasUi: DEFAULT_SETTINGS.canvasUi,
      captionSize: DEFAULT_SETTINGS.captionSize,
      captionPosition: DEFAULT_SETTINGS.captionPosition,
    })

  return (
    <section className="more needs-logo" inert={disabled}>
      <button className="more-toggle" aria-expanded={open} aria-controls="more-body" onClick={() => setOpen((o) => !o)}>
        More settings
        <ChevronDown />
      </button>
      {open && (
        <div className="more-body" id="more-body">
          <div className="group">
            <h3>Logo</h3>
            <div className="kv">
              <span className="k">Size</span>
              <Sizes
                label="Logo size"
                value={logoSizePreset(settings.logoSize)}
                options={LOGO_SIZES.map((s) => s.id)}
                onChange={(v) => patch({ logoSize: LOGO_SIZES.find((s) => s.id === v)!.value })}
              />
            </div>
          </div>

          <div className="group">
            <h3>{ANIMATION_NAMES[id]}</h3>
            <div className="kv">
              {id === 'dragged' && (
                <>
                  <span className="k">Comes from</span>
                  <IconChoice
                    label="Comes from"
                    value={String(params.from)}
                    onChange={(v) => set('from', v)}
                    options={[
                      { value: 'left', label: 'From the left', icon: <ArrowLeft /> },
                      { value: 'bottom', label: 'From the bottom', icon: <ArrowDown /> },
                      { value: 'right', label: 'From the right', icon: <ArrowRight /> },
                    ]}
                  />
                  <label className="k" htmlFor="cursor-name">
                    Cursor name
                  </label>
                  <input
                    id="cursor-name"
                    className="input small"
                    placeholder={videoName || 'Customer'}
                    value={settings.customerName}
                    maxLength={24}
                    onChange={(e) => patch({ customerName: e.target.value })}
                  />
                </>
              )}
              {id === 'highlighter' && (
                <>
                  <span className="k">Highlighter</span>
                  <ColourDots label="Highlighter colour" value={String(params.color)} onChange={(v) => set('color', v)} options={HIGHLIGHTS} />
                </>
              )}
              {id === 'zoom' && (
                <>
                  <span className="k">Pulls back</span>
                  <Segmented
                    label="How far it pulls back"
                    value={ZOOM_DEPTHS.find((d) => d.value === Number(params.depth))?.id ?? null}
                    onChange={(v) => set('depth', ZOOM_DEPTHS.find((d) => d.id === v)!.value)}
                    options={ZOOM_DEPTHS.map((d) => ({ value: d.id, label: d.label }))}
                  />
                </>
              )}
              {id === 'plotter' && (
                <>
                  <span className="k">Style</span>
                  <Segmented
                    label="Drawing style"
                    value={String(params.style)}
                    onChange={(v) => set('style', v)}
                    options={[
                      { value: 'sketchy', label: 'Sketchy' },
                      { value: 'scribble', label: 'Scribble' },
                      { value: 'precise', label: 'Precise' },
                    ]}
                  />
                </>
              )}
            </div>
          </div>

          <div className="group">
            <h3>Caption</h3>
            <div className="kv">
              <span className="k">Size</span>
              <Sizes
                label="Caption size"
                value={(Object.keys(CAPTION_SIZES) as (keyof typeof CAPTION_SIZES)[]).find((k) => CAPTION_SIZES[k] === settings.captionSize) ?? null}
                options={['S', 'M', 'L']}
                onChange={(v) => patch({ captionSize: CAPTION_SIZES[v as keyof typeof CAPTION_SIZES] })}
              />
              <span className="k">Position</span>
              <Segmented
                label="Caption position"
                stretch
                value={settings.captionPosition}
                onChange={(v) => patch({ captionPosition: v })}
                options={[
                  { value: 'above', label: 'Above' },
                  { value: 'below', label: 'Below' },
                ]}
              />
            </div>
          </div>

          <div className="group">
            <h3>Canvas</h3>
            <div className="kv">
              <span className="k">Background</span>
              <Segmented<CanvasTheme>
                label="Background"
                stretch
                value={settings.theme}
                onChange={(v) => patch({ theme: v })}
                options={[
                  { value: 'auto', label: `Auto · ${resolvedTheme.name}` },
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
              />
              <span className="k">tldraw toolbar</span>
              <Switch label="tldraw toolbar" checked={settings.canvasUi} onChange={(v) => patch({ canvasUi: v })} />
              <span className="k">Landing marks</span>
              <Switch label="Landing marks" checked={marksOn} onChange={setMarks} />
            </div>
          </div>

          <button className="reset" onClick={reset}>
            Reset to defaults
          </button>
        </div>
      )}
    </section>
  )
}
