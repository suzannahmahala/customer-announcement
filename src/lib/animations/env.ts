import { getAssets } from '../assets'
import type { PreparedLogo } from '../logo'
import { hashString } from '../motion'
import { resolveTheme } from '../theme'
import { NAME_MAX_LENGTH, type Settings } from '../types'
import { canvasUiLayout } from './canvasUi'
import { layoutText, measureCaption, measureWith } from './caption'
import { placeLogo, type Env } from './kit'
import { noteColor, noteFont } from './note'

const cache = new Map<string, Env>()
const logoIds = new WeakMap<PreparedLogo, number>()
let nextLogoId = 1

function truncate(text: string, max: number): string {
  const chars = [...text.trim()]
  return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : chars.join('')
}

/**
 * Everything an animation needs that doesn't change over the loop: frame size, theme, the
 * logo, where it sits, and the text. With the tldraw toolbar on, the logo and text keep clear
 * of it.
 * Built once per combination of the settings that affect layout, and reused for every frame,
 * so each animation's own cache (paths, grids) lives as long as the layout does.
 * Returns null until the fonts and tldraw logo have loaded, or when there is no logo yet.
 */
export function buildEnv(W: number, H: number, settings: Settings, logo: PreparedLogo | null): Env | null {
  const assets = getAssets()
  if (!assets || !logo) return null
  if (!logoIds.has(logo)) logoIds.set(logo, nextLogoId++)
  const s = settings
  // Landing marks (the celebration lines) are on unless this animation has them off; with a
  // handwritten note they decide where the logo sits.
  const marks = s.animationParams[s.animation]?.celebrate !== 'off'
  const key = [W, H, logoIds.get(logo), s.logoSize, s.theme, s.canvasUi, s.captionText, s.captionPosition, s.captionStyle, s.captionColor, s.customerName, marks].join('|')
  const hit = cache.get(key)
  if (hit) return hit

  const theme = resolveTheme(s.theme, logo)
  const seed = hashString(`${logo.width}x${logo.height}:${logo.brandColors.join()}`)
  const reserve = s.canvasUi ? canvasUiLayout(W, H).reserve : 0
  const brand = logo.brandColors[0] ?? theme.ink
  const placed = layoutText(
    W,
    H,
    placeLogo(W, H, logo, s.logoSize),
    { text: s.captionText, position: s.captionPosition, style: s.captionStyle, color: noteColor(s.captionColor, theme, logo.brandColors), seed, marks, body: logo.body },
    { plain: measureCaption, hand: measureWith(noteFont) },
    reserve,
  )
  const env: Env = {
    W,
    H,
    S: Math.min(W, H),
    logo,
    rect: placed.rect,
    theme,
    brand,
    name: truncate(s.customerName || 'Customer', NAME_MAX_LENGTH),
    seed,
    cache: new Map(),
    caption: placed.caption,
    note: placed.note,
    ui: s.canvasUi,
  }
  if (cache.size > 48) cache.clear()
  cache.set(key, env)
  return env
}
