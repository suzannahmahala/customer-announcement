import { ANIMATION_IDS } from '../../lib/animations'
import { paramsFor, setParam } from '../../lib/settings'
import type { Settings } from '../../lib/types'
import { Switch } from '../choices'

/**
 * Things the video can show besides the logo and caption, each a switch with a line saying
 * what it adds. In the sidebar after user testing (2 Dec 2026): above the preview they went
 * unnoticed. Both apply whichever animation is chosen.
 */
export function ExtrasPanel({ settings, onChange, disabled }: { settings: Settings; onChange: (next: Settings) => void; disabled?: boolean }) {
  const linesOn = paramsFor(settings, settings.animation).celebrate !== 'off'
  // One choice for the whole video, kept with each animation's settings (`celebrate`, drawn by `drawLandingMarks`).
  const setLines = (on: boolean) => {
    let next = settings
    for (const a of ANIMATION_IDS) next = setParam(next, a, 'celebrate', on ? 'tldraw' : 'off')
    onChange(next)
  }
  return (
    <section className="needs-logo extras-panel" inert={disabled}>
      <h2 className="panel-title">Extras</h2>
      <div className="fields">
        <div className="field switch-field">
          <span className="field-label">tldraw UI</span>
          <Switch label="tldraw UI" checked={settings.canvasUi} onChange={(canvasUi) => onChange({ ...settings, canvasUi })} />
          <span className="field-hint">tldraw's toolbar and menu over the canvas</span>
        </div>
        <div className="field switch-field">
          <span className="field-label">Celebration lines</span>
          <Switch label="Celebration lines" checked={linesOn} onChange={setLines} />
          <span className="field-hint">Three short lines drawn round the logo once it lands.</span>
        </div>
      </div>
    </section>
  )
}
