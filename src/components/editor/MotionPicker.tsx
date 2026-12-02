import { useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { ANIMATION_IDS, type AnimationId } from '../../lib/animations'
import type { PreparedLogo } from '../../lib/logo'
import type { Settings } from '../../lib/types'
import { ANIMATION_NAMES } from '../../lib/ui'
import { LivePreview } from '../LivePreview'
import { useWidth } from '../useWidth'

/** A 16:10 frame for the tiles, so the logo reads at tile size. */
const TILE_FRAME = { width: 1200, height: 750 }
/** Drawn a little larger than the tile and cropped, so the logo fills more of it. */
const TILE_ZOOM = 1.18

/**
 * The four animations as tiles, each playing the customer's own logo, so the choice is
 * visual. Works as a radio group: one tab stop, arrow keys move the choice. The selected
 * animation's own options (`children`) follow the tiles.
 */
export function MotionPicker({ settings, logo, onChange, children }: { settings: Settings; logo: PreparedLogo | null; onChange: (id: AnimationId) => void; children?: ReactNode }) {
  const gridRef = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const gridWidth = useWidth(gridRef)
  const tileWidth = Math.max(0, Math.round((gridWidth - 10) / 2))

  // One settings object per tile: that animation, no toolbar or text, so the motion is clear.
  const tileSettings = useMemo(
    () =>
      Object.fromEntries(
        ANIMATION_IDS.map((id) => [id, { ...settings, animation: id, canvasUi: false, captionText: '', logoSize: 1 } satisfies Settings]),
      ) as Record<AnimationId, Settings>,
    // Only what changes how a tile looks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.animationParams, settings.theme, settings.customerName],
  )

  const current = ANIMATION_IDS.indexOf(settings.animation)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (current + step + ANIMATION_IDS.length) % ANIMATION_IDS.length
    onChange(ANIMATION_IDS[next])
    refs.current[next]?.focus()
  }

  return (
    <section className="needs-logo" inert={!logo}>
      <h2 className="panel-title">Motion</h2>
      <div className="motions" role="radiogroup" aria-label="Motion" ref={gridRef} onKeyDown={onKeyDown}>
        {ANIMATION_IDS.map((id, i) => {
          const selected = i === current
          return (
            <button
              key={id}
              ref={(el) => {
                refs.current[i] = el
              }}
              className="tile"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(id)}
            >
              <span className="tile-view" style={{ display: 'block' }}>
                <span className="clip">
                  {tileWidth > 0 && <LivePreview settings={tileSettings[id]} logo={logo} frame={TILE_FRAME} width={Math.round(tileWidth * TILE_ZOOM)} playing={Boolean(logo)} />}
                </span>
                {selected && logo && (
                  <span className="handles" aria-hidden>
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </span>
              <span className="tile-name">{ANIMATION_NAMES[id]}</span>
            </button>
          )
        })}
      </div>
      {children}
    </section>
  )
}
