import { effectiveNoteColor, noteColorOptions } from '../../lib/animations/note'
import type { NoteColor } from '../../lib/animations/caption'
import type { Theme } from '../../lib/theme'
import { CAPTION_MAX_LENGTH, type Settings } from '../../lib/types'
import { ColourDots, Segmented } from '../choices'

const COLOUR_NAMES: Record<NoteColor, string> = { ink: 'Black', blue: 'Blue', violet: 'Violet', logo: 'Logo colour' }

/**
 * One optional line of text, above or below the logo. Plain or handwritten ("Handwritten" is
 * set in the handwriting so the choice explains itself). Handwritten text gets colour dots:
 * only colours that read on the current canvas, each in its readable version.
 */
export function CaptionPanel({
  settings,
  theme,
  brandColors,
  onChange,
  tooSmallIn,
  disabled,
}: {
  settings: Settings
  theme: Theme
  brandColors: string[]
  onChange: (patch: Partial<Settings>) => void
  tooSmallIn: string[]
  disabled?: boolean
}) {
  const options = noteColorOptions(theme, brandColors)
  const handwritten = settings.captionStyle === 'handwritten'
  // The dot for the colour actually drawn (the logo's colour may match another dot, or not read here).
  const colour = effectiveNoteColor(settings.captionColor, theme, brandColors)
  return (
    <section className="needs-logo caption-panel" inert={disabled}>
      <h2 className="panel-title">
        <label htmlFor="caption-text">Caption</label>
      </h2>
      <input
        id="caption-text"
        className="input"
        placeholder="e.g. Welcome, Acme!"
        value={settings.captionText}
        maxLength={CAPTION_MAX_LENGTH}
        onChange={(e) => onChange({ captionText: e.target.value })}
      />
      <div className="caption-style">
        <Segmented
          label="Caption style"
          stretch
          value={settings.captionStyle}
          onChange={(v) => onChange({ captionStyle: v })}
          options={[
            { value: 'plain', label: 'Plain' },
            { value: 'handwritten', label: 'Handwritten', className: 'hand' },
          ]}
        />
      </div>
      {handwritten && (
        <div className="caption-colours">
          <ColourDots
            label="Handwriting colour"
            value={colour}
            onChange={(v) => onChange({ captionColor: v })}
            options={options.map((o) => ({ value: o.id, color: o.color, label: COLOUR_NAMES[o.id] }))}
          />
        </div>
      )}
      <div className="caption-position">
        <Segmented
          label="Caption position"
          stretch
          value={settings.captionPosition}
          onChange={(v) => onChange({ captionPosition: v })}
          options={[
            { value: 'above', label: 'Above the logo' },
            { value: 'below', label: 'Below the logo' },
          ]}
        />
      </div>
      {tooSmallIn.length > 0 && <p className="notice">At {tooSmallIn.join(', ')} this line has to shrink to fit, so it may be hard to read on a phone. A shorter line will read better.</p>}
    </section>
  )
}
