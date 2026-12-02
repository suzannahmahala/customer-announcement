import { getAssets } from '../assets'
import type { PreparedLogo } from '../logo'
import { hashString } from '../motion'
import { PALETTE, resolveTheme } from '../theme'
import { NAME_MAX_LENGTH, type Settings } from '../types'
import { canvasUiLayout } from './canvasUi'
import { creditFont, layoutText, measureCaption, measureWith } from './caption'
import { placeLogo, type Env } from './kit'
import { noteFont } from './note'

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
  const key = [W, H, logoIds.get(logo), s.logoSize, s.theme, s.canvasUi, s.captionText, s.captionSize, s.captionPosition, s.captionStyle, s.captionColor, s.tldrawCredit, s.customerName].join('|')
  const hit = cache.get(key)
  if (hit) return hit

  const theme = resolveTheme(s.theme, logo)
  const seed = hashString(`${logo.width}x${logo.height}:${logo.brandColors.join()}`)
  const reserve = s.canvasUi ? canvasUiLayout(W, H).reserve : 0
  const brand = logo.brandColors[0] ?? theme.ink
  // tldraw's blue, or its lighter blue on a dark canvas, where the darker one is hard to read.
  const blue = theme.name === 'dark' ? PALETTE['light-blue'] : PALETTE.blue
  const noteColor = s.captionColor === 'logo' ? brand : s.captionColor === 'ink' ? theme.ink : blue
  const placed = layoutText(
    W,
    H,
    placeLogo(W, H, logo, s.logoSize),
    { text: s.captionText, size: s.captionSize, position: s.captionPosition, style: s.captionStyle, color: noteColor, credit: s.tldrawCredit },
    { plain: measureCaption, hand: measureWith(noteFont), credit: measureWith(creditFont) },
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
    credit: placed.credit,
    note: placed.note,
    ui: s.canvasUi,
  }
  if (cache.size > 48) cache.clear()
  cache.set(key, env)
  return env
}
