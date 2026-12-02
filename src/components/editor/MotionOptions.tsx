import type { AnimationId } from '../../lib/animations'
import { paramsFor, setParam } from '../../lib/settings'
import { NAME_MAX_LENGTH, type Settings } from '../../lib/types'
import { ZOOM_DEPTHS } from '../../lib/ui'
import { ColourDots, Segmented } from '../choices'

const HIGHLIGHTS = [
  { value: 'yellow', color: '#ffd84d', label: 'Yellow' },
  { value: 'green', color: '#6ee69b', label: 'Green' },
  { value: 'blue', color: '#74cfff', label: 'Blue' },
  { value: 'pink', color: '#ff8fd9', label: 'Pink' },
  { value: 'mix', color: 'conic-gradient(#ffd84d 0 25%, #6ee69b 0 50%, #74cfff 0 75%, #ff8fd9 0)', label: 'A different colour each pass' },
]

/**
 * The selected animation's own options, under "Settings for …" beneath its tiles so it's clear
 * they belong to it. Each says in a line what it changes, so it makes sense before it's tried.
 * Settings for the whole video are elsewhere (see MoreSettings).
 */
export function MotionOptions({ settings, onChange, videoName }: { settings: Settings; onChange: (next: Settings) => void; videoName: string }) {
  const id: AnimationId = settings.animation
  const params = paramsFor(settings, id)
  const set = (key: string, value: string | number) => onChange(setParam(settings, id, key, value))

  return (
    <div className="fields">
      {id === 'dragged' && (
        <>
          <div className="field">
            <span className="field-label">Dragged in from</span>
            <span className="field-hint">Which side of the frame the cursor drags the logo in from.</span>
            <Segmented
              label="Dragged in from"
              stretch
              value={String(params.from)}
              onChange={(v) => set('from', v)}
              options={[
                { value: 'left', label: 'Left' },
                { value: 'bottom', label: 'Bottom' },
                { value: 'right', label: 'Right' },
              ]}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="cursor-name">
              Name on the cursor
            </label>
            <span className="field-hint">The name tag on the cursor that drags the logo in. Empty uses the announcement's name.</span>
            <input
              id="cursor-name"
              className="input small"
              placeholder={videoName || 'Customer'}
              value={settings.customerName}
              maxLength={NAME_MAX_LENGTH}
              onChange={(e) => onChange({ ...settings, customerName: e.target.value })}
            />
          </div>
        </>
      )}
      {id === 'highlighter' && (
        <div className="field">
          <span className="field-label">Highlighter colour</span>
          <span className="field-hint">The colour of the strokes that sweep across and reveal the logo.</span>
          <ColourDots label="Highlighter colour" value={String(params.color)} onChange={(v) => set('color', v)} options={HIGHLIGHTS} />
        </div>
      )}
      {id === 'zoom' && (
        <>
          <div className="field">
            <span className="field-label">Zooms in from</span>
            <span className="field-hint">How far out the camera goes before it zooms back in to the logo.</span>
            <Segmented
              label="Zooms in from"
              stretch
              value={ZOOM_DEPTHS.find((d) => d.value === Number(params.depth))?.id ?? null}
              onChange={(v) => set('depth', ZOOM_DEPTHS.find((d) => d.id === v)!.value)}
              options={ZOOM_DEPTHS.map((d) => ({ value: d.id, label: d.label }))}
            />
          </div>
          <div className="field">
            <span className="field-label">Background shapes</span>
            <span className="field-hint">The shapes on the canvas around the logo, seen while the camera is zoomed out.</span>
            <Segmented
              label="Background shapes"
              stretch
              value={String(params.board)}
              onChange={(v) => set('board', v)}
              options={[
                { value: 'ink', label: 'Grey' },
                { value: 'accents', label: 'Some colour' },
                { value: 'colour', label: 'Colourful' },
              ]}
            />
          </div>
        </>
      )}
      {id === 'plotter' && (
        <div className="field">
          <span className="field-label">Drawing style</span>
          <span className="field-hint">Sketchy is drawn by hand and scribbled in. Precise is drawn by a pen plotter with neat lines.</span>
          <Segmented
            label="Drawing style"
            stretch
            value={String(params.style) === 'precise' ? 'precise' : 'sketchy'}
            onChange={(v) => set('style', v)}
            options={[
              { value: 'sketchy', label: 'Sketchy' },
              { value: 'precise', label: 'Precise' },
            ]}
          />
        </div>
      )}
    </div>
  )
}
