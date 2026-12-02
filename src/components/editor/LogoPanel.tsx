import { useEffect, useRef } from 'react'
import type { PreparedLogo } from '../../lib/logo'
import { isLightLogo, LOGO_SIZES, logoSizePreset } from '../../lib/ui'
import { Segmented } from '../choices'

/**
 * The logo itself (on a dark chip if it is light), with Replace, its size in tldraw's own
 * S / M / L / XL (the corner handles on the preview set any size in between), and any
 * warnings about it.
 */
export function LogoPanel({
  logo,
  logoName,
  onChoose,
  size,
  onSize,
  warnings,
  error,
}: {
  logo: PreparedLogo | null
  logoName: string | null
  onChoose: () => void
  size: number
  onSize: (size: number) => void
  warnings: string[]
  error: string | null
}) {
  return (
    <section className="logo-panel">
      <h2 className="panel-title">Logo</h2>
      <div className="logo-row">
        {logo ? (
          <button className={`logo-chip${isLightLogo(logo) ? ' dark' : ''}`} onClick={onChoose} title={logoName ? `${logoName} - click to replace` : 'Replace the logo'} aria-label="Replace the logo">
            <LogoThumb logo={logo} />
          </button>
        ) : (
          <div className="logo-chip empty">No logo yet</div>
        )}
        <button className="btn-quiet" onClick={onChoose}>
          {logo ? 'Replace' : 'Upload'}
        </button>
      </div>
      {logo && (
        <div className="field logo-size">
          <span className="field-label">Logo size</span>
          <Segmented
            label="Logo size"
            stretch
            value={logoSizePreset(size)}
            onChange={(v) => onSize(LOGO_SIZES.find((s) => s.id === v)!.value)}
            options={LOGO_SIZES.map((s) => ({ value: s.id, label: s.id }))}
          />
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {warnings.map((w) => (
        <p key={w} className="notice">
          {w}
        </p>
      ))}
    </section>
  )
}

function LogoThumb({ logo }: { logo: PreparedLogo }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const k = Math.min(190 / logo.width, 38 / logo.height)
    const w = Math.max(1, Math.round(logo.width * k))
    const h = Math.max(1, Math.round(logo.height * k))
    c.width = Math.round(w * dpr)
    c.height = Math.round(h * dpr)
    c.style.width = `${w}px`
    c.style.height = `${h}px`
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(logo.image, 0, 0, c.width, c.height)
  }, [logo])
  return <canvas ref={ref} />
}
