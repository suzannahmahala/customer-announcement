import { ANIMATIONS, getAnimation, type AnimationId } from '../lib/animations'
import { paramsFor, resetParams, setParam } from '../lib/settings'
import { NAME_MAX_LENGTH, type Settings } from '../lib/types'
import { Field } from './controls'
import { ParamControl } from './ParamControl'

/** The one or two settings each animation shows before "More settings". */
export const MAIN_PARAMS: Record<AnimationId, string[]> = {
  dragged: ['from'],
  highlighter: ['color'],
  pixels: ['pixel'],
  zoom: ['depth'],
  plotter: ['ink'],
}

/** Short descriptions for the editor; the lab shows the longer ones. */
const SUMMARIES: Record<AnimationId, string> = {
  dragged: 'A cursor deletes the logo, then drags it back in until it snaps into place.',
  highlighter: 'The eraser takes the logo away and highlighter strokes uncover it again.',
  pixels: 'Pixels in the logo’s colours switch on, close up and sharpen into the logo.',
  zoom: 'The camera pulls back to show a whole canvas, then zooms back in.',
  plotter: 'A pen plotter outlines the logo and hatches it in, then it resolves.',
}

export function AnimationPanel({
  settings,
  videoId,
  videoName,
  onChange,
}: {
  settings: Settings
  videoId: string
  videoName: string
  onChange: (next: Settings) => void
}) {
  const id = settings.animation
  const animation = getAnimation(id)
  const params = paramsFor(settings, id)
  const main = MAIN_PARAMS[id]
  const more = animation.params.filter((d) => !main.includes(d.key))
  const changed = Object.keys(settings.animationParams[id] ?? {}).length > 0

  return (
    <>
      <div className="variants" role="radiogroup" aria-label="Animation">
        {ANIMATIONS.map((a) => (
          <button
            key={a.id}
            role="radio"
            aria-checked={id === a.id}
            className={`variant ${id === a.id ? 'active' : ''}`}
            onClick={() => onChange({ ...settings, animation: a.id as AnimationId })}
          >
            <span className="variant-label">{a.title}</span>
            <span className="variant-description">{SUMMARIES[a.id as AnimationId]}</span>
          </button>
        ))}
      </div>
      <a className="link-button" href={`/lab.html?video=${encodeURIComponent(videoId)}`} target="_blank" rel="noreferrer">
        Compare all five side by side
      </a>

      {id === 'dragged' && (
        <Field label="Name on the customer’s cursor" hint={`Leave empty to use the video name. Up to ${NAME_MAX_LENGTH} characters.`}>
          <input
            className="input"
            placeholder={videoName || 'Customer'}
            value={settings.customerName}
            maxLength={NAME_MAX_LENGTH}
            onChange={(e) => onChange({ ...settings, customerName: e.target.value })}
          />
        </Field>
      )}
      {animation.params
        .filter((d) => main.includes(d.key))
        .map((d) => (
          <ParamControl key={d.key} def={d} value={params[d.key]} onChange={(v) => onChange(setParam(settings, id, d.key, v))} />
        ))}

      {more.length > 0 && (
        <details className="more-settings">
          <summary>More settings</summary>
          <div className="more-settings-body">
            {more.map((d) => (
              <ParamControl key={d.key} def={d} value={params[d.key]} onChange={(v) => onChange(setParam(settings, id, d.key, v))} />
            ))}
            <button className="button small" disabled={!changed} onClick={() => onChange(resetParams(settings, id))}>
              Reset to defaults
            </button>
          </div>
        </details>
      )}
    </>
  )
}
