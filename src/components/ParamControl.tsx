import type { ParamDef, ParamValue } from '../lib/animations/kit'
import { Field, Slider } from './controls'

function format(def: Extract<ParamDef, { kind: 'range' }>, v: number) {
  return v.toFixed(def.step < 0.1 ? 2 : def.step < 1 ? 1 : 0)
}

/**
 * One animation setting. `layout="editor"` uses the editor's field styles; `layout="lab"`
 * keeps the loop lab's compact three-column row.
 */
export function ParamControl({
  def,
  value,
  onChange,
  layout = 'editor',
}: {
  def: ParamDef
  value: ParamValue
  onChange: (v: ParamValue) => void
  layout?: 'editor' | 'lab'
}) {
  if (layout === 'lab') {
    if (def.kind === 'range') {
      return (
        <label className="lab-param">
          <span>{def.label}</span>
          <input type="range" min={def.min} max={def.max} step={def.step} value={Number(value)} onChange={(e) => onChange(Number(e.target.value))} />
          <span className="lab-param-value">{format(def, Number(value))}</span>
        </label>
      )
    }
    if (def.kind === 'select') {
      return (
        <label className="lab-param">
          <span>{def.label}</span>
          <select value={String(value)} onChange={(e) => onChange(e.target.value)}>
            {def.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <span />
        </label>
      )
    }
    return (
      <label className="lab-param">
        <span>{def.label}</span>
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
        <span />
      </label>
    )
  }

  if (def.kind === 'range') {
    return (
      <Field label={def.label}>
        <Slider value={Number(value)} min={def.min} max={def.max} step={def.step} onChange={onChange} format={(v) => format(def, v)} />
      </Field>
    )
  }
  if (def.kind === 'select') {
    return (
      <Field label={def.label}>
        <select className="input" value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {def.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Field>
    )
  }
  return (
    <label className="check-field">
      <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
      {def.label}
    </label>
  )
}
