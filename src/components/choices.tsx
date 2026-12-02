import { useRef, type KeyboardEvent, type ReactNode } from 'react'

interface Choice<T> {
  value: T
  /** What the button shows. */
  content: ReactNode
  /** Spoken name, when the content isn't text (an icon, a colour). */
  label?: string
  className?: string
}

/**
 * A row of mutually exclusive buttons that works like a radio group: one tab stop, arrow keys
 * move the choice, Enter or Space and clicks pick. Styled by `variant`:
 * `seg` (Plain / Handwritten), `sizes` (S / M / L / XL), `dots` (colours), `icon-choice`.
 */
function RadioRow<T>({
  value,
  choices,
  onChange,
  label,
  variant,
  stretch,
  disabled,
}: {
  value: T | null
  choices: Choice<T>[]
  onChange: (v: T) => void
  label: string
  variant: 'seg' | 'sizes' | 'dots' | 'icon-choice'
  stretch?: boolean
  disabled?: boolean
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const current = choices.findIndex((c) => c.value === value)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step || disabled) return
    e.preventDefault()
    const next = ((current < 0 ? 0 : current + step) + choices.length) % choices.length
    onChange(choices[next].value)
    refs.current[next]?.focus()
  }
  return (
    <div role="radiogroup" aria-label={label} className={`${variant}${stretch ? ' stretch' : ''}`} onKeyDown={onKeyDown}>
      {choices.map((c, i) => (
        <button
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          type="button"
          role="radio"
          aria-checked={i === current}
          aria-label={c.label}
          title={c.label}
          tabIndex={i === current || (current < 0 && i === 0) ? 0 : -1}
          className={c.className}
          disabled={disabled}
          onClick={() => onChange(c.value)}
        >
          {c.content}
        </button>
      ))}
    </div>
  )
}

/** Two or three worded choices on a grey track; `stretch` fills the row. */
export function Segmented<T extends string>(props: {
  value: T | null
  options: { value: T; label: ReactNode; className?: string }[]
  onChange: (v: T) => void
  label: string
  stretch?: boolean
  disabled?: boolean
}) {
  return (
    <RadioRow
      {...props}
      variant="seg"
      choices={props.options.map((o) => ({ value: o.value, content: o.label, className: o.className }))}
    />
  )
}

/** tldraw-style size buttons (S / M / L / XL). `value` may match none of them. */
export function Sizes<T extends string>(props: { value: T | null; options: T[]; onChange: (v: T) => void; label: string; disabled?: boolean }) {
  return <RadioRow {...props} variant="sizes" choices={props.options.map((o) => ({ value: o, content: o }))} />
}

/** Colour swatches, as in tldraw's style panel. */
export function ColourDots<T extends string>(props: {
  value: T
  options: { value: T; color: string; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <RadioRow
      {...props}
      variant="dots"
      choices={props.options.map((o) => ({ value: o.value, label: o.label, content: <i style={{ background: o.color }} /> }))}
    />
  )
}

/** Icon buttons for a choice that reads best as a picture (directions). */
export function IconChoice<T extends string>(props: {
  value: T
  options: { value: T; icon: ReactNode; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return <RadioRow {...props} variant="icon-choice" choices={props.options.map((o) => ({ value: o.value, label: o.label, content: o.icon }))} />
}

/** An on/off switch, black when on, as on tldraw.dev. */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />
}
