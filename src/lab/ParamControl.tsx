import type { ParamDef, ParamValue } from '../lib/animations/kit'

function format(def: Extract<ParamDef, { kind: 'range' }>, v: number) {
  return v.toFixed(def.step < 0.1 ? 2 : def.step < 1 ? 1 : 0)
}

/** One animation setting in the lab's compact three-column row: every setting, with numbers, for tuning the defaults. */
export function ParamControl({ def, value, onChange }: { def: ParamDef; value: ParamValue; onChange: (v: ParamValue) => void }) {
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
