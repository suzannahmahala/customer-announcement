import drawRegularUrl from '../assets/fonts/Shantell_Sans-Informal_Regular.woff2?url'
import drawBoldUrl from '../assets/fonts/Shantell_Sans-Informal_Bold.woff2?url'
import sansUrl from '../assets/fonts/IBMPlexSans-Medium.woff2?url'
import tldrawLogoSvg from '../assets/tldraw-logo.svg?raw'

/**
 * Fonts and images every frame needs. They are bundled with the app, not
 * loaded from the system, so an export looks the same on every machine.
 */
export const DRAW_FONT = '"tl-draw", "Shantell Sans", "Comic Sans MS", cursive'
export const SANS_FONT = '"tl-sans", "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif'

export interface Assets {
  /** The tldraw logo (mark and wordmark) in dark ink, for light canvases. */
  tldrawLogoDark: HTMLImageElement
  /** The tldraw logo in light ink, for dark canvases. */
  tldrawLogoLight: HTMLImageElement
  /** Width ÷ height of the tldraw logo. */
  tldrawLogoAspect: number
}

let assets: Assets | null = null
let pending: Promise<Assets> | null = null

function loadSvg(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load the tldraw logo.'))
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })
}

async function loadFont(family: string, url: string, weight: string) {
  const face = new FontFace(family, `url(${url}) format("woff2")`, { weight, style: 'normal' })
  await face.load()
  document.fonts.add(face)
}

export function ensureAssets(): Promise<Assets> {
  if (assets) return Promise.resolve(assets)
  if (!pending) {
    pending = (async () => {
      const [dark, light] = await Promise.all([
        loadSvg(tldrawLogoSvg),
        loadSvg(tldrawLogoSvg.replaceAll('#1d1d1d', '#f2f2f2')),
        loadFont('tl-draw', drawRegularUrl, '400'),
        loadFont('tl-draw', drawBoldUrl, '700'),
        loadFont('tl-sans', sansUrl, '500'),
      ])
      assets = { tldrawLogoDark: dark, tldrawLogoLight: light, tldrawLogoAspect: 70 / 18 }
      return assets
    })()
  }
  return pending
}

/** The loaded assets, or null if `ensureAssets` hasn't finished yet. */
export function getAssets(): Assets | null {
  return assets
}
