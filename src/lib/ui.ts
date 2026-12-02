import type { AnimationId } from './animations'
import { hexToRgb, type RGB } from './color'
import { lowContrastShare, type PreparedLogo } from './logo'
import { THEMES } from './theme'

/** What the app calls each animation. Short, plain names; the lab keeps its longer titles. */
export const ANIMATION_NAMES: Record<AnimationId, string> = {
  dragged: 'Dragged in',
  highlighter: 'Highlight',
  zoom: 'Zoom',
  plotter: 'Drawn',
}

/** Logo size presets, as tldraw's style panel names sizes. Dragging the logo can set any size from 0.7 to 1.3. */
export const LOGO_SIZES = [
  { id: 'S', value: 0.8 },
  { id: 'M', value: 1 },
  { id: 'L', value: 1.15 },
  { id: 'XL', value: 1.3 },
] as const
export type LogoSizeId = (typeof LOGO_SIZES)[number]['id']
export const LOGO_SIZE_RANGE = { min: 0.7, max: 1.3 }

/** The preset a logo size matches, or null for a size set by dragging between presets. */
export function logoSizePreset(value: number): LogoSizeId | null {
  return LOGO_SIZES.find((s) => Math.abs(s.value - value) < 0.01)?.id ?? null
}

/** How far Zoom pulls back, as plain choices over its "furthest zoom" percentage. */
export const ZOOM_DEPTHS = [
  { id: 'close', label: 'Close', value: 15 },
  { id: 'far', label: 'Far', value: 8 },
  { id: 'veryFar', label: 'Very far', value: 3 },
] as const

/** A customer name from a logo's file name: "acme_logo-dark.png" → "Acme logo dark". */
export function nameFromFile(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
  return base ? base[0].toUpperCase() + base.slice(1) : 'Untitled'
}

/** True for a logo that is mostly white or very light, which needs a dark backdrop to be seen. */
export function isLightLogo(logo: { samples: RGB[] }): boolean {
  return lowContrastShare(logo as PreparedLogo, hexToRgb(THEMES.light.background)) > 0.4
}
