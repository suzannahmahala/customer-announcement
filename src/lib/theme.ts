import { hexToRgb, type RGB } from './color'
import { lowContrastShare, type PreparedLogo } from './logo'
import type { CanvasTheme } from './types'

/** tldraw’s shape palette (light mode). */
export const PALETTE = {
  black: '#1d1d1d',
  grey: '#9fa8b2',
  'light-violet': '#e085f4',
  violet: '#ae3ec9',
  blue: '#4465e9',
  'light-blue': '#4ba1f1',
  yellow: '#f1ac4b',
  orange: '#e16919',
  green: '#099268',
  'light-green': '#4cb05e',
  'light-red': '#f87777',
  red: '#e03131',
} as const

export type PaletteName = keyof typeof PALETTE

/**
 * tldraw's shape palette in dark mode: tldraw lightens some colours on a dark canvas (blue,
 * yellow, orange, the light colours) and keeps others. From tldraw's default themes,
 * packages/editor/src/lib/editor/managers/ThemeManager/defaultThemes.ts, checked 2 Dec 2026.
 */
export const DARK_PALETTE: Record<PaletteName, string> = {
  black: '#f2f2f2',
  grey: '#9398b0',
  'light-violet': '#e599f7',
  violet: '#ae3ec9',
  blue: '#4f72fc',
  'light-blue': '#4dabf7',
  yellow: '#ffc034',
  orange: '#f76707',
  green: '#099268',
  'light-green': '#40c057',
  'light-red': '#ff8787',
  red: '#e03131',
}

export interface Theme {
  name: 'light' | 'dark'
  background: string
  ink: string
  muted: string
  selection: string
  eraser: string
  highlight: string
  /** tldraw's shape colours as tldraw draws them on this canvas. */
  palette: Record<PaletteName, string>
}

export const THEMES: Record<'light' | 'dark', Theme> = {
  light: {
    name: 'light',
    background: '#f9fafb',
    ink: '#1d1d1d',
    muted: '#9fa8b2',
    selection: '#3182ed',
    eraser: 'rgba(0, 0, 0, 0.1)',
    highlight: 'rgba(255, 221, 0, 0.55)',
    palette: PALETTE,
  },
  dark: {
    name: 'dark',
    background: '#101011',
    ink: '#f2f2f2',
    muted: '#5f6369',
    selection: '#4f8ff5',
    eraser: 'rgba(255, 255, 255, 0.14)',
    highlight: 'rgba(255, 208, 0, 0.5)',
    palette: DARK_PALETTE,
  },
}

/** The canvas the logo reads best on, unless one has been chosen. */
export function resolveTheme(choice: CanvasTheme, logo: PreparedLogo | null): Theme {
  if (choice === 'light' || choice === 'dark') return THEMES[choice]
  if (!logo) return THEMES.light
  const onLight = lowContrastShare(logo, hexToRgb(THEMES.light.background))
  const onDark = lowContrastShare(logo, hexToRgb(THEMES.dark.background))
  return onLight > 0.25 && onDark < onLight ? THEMES.dark : THEMES.light
}

const SHAPE_CANDIDATES: PaletteName[] = ['violet', 'light-violet', 'red', 'light-red', 'orange', 'yellow', 'green', 'light-green', 'blue', 'light-blue']

/**
 * The colours tldraw gives collaborators' cursors and name tags (USER_COLORS in tldraw's
 * packages/editor/src/lib/config/TLUserPreferences.ts, checked 3 Dec 2026). None is blue.
 */
export const COLLABORATOR_COLORS = ['#FF802B', '#EC5E41', '#F2555A', '#F04F88', '#E34BA9', '#BD54C6', '#9D5BD2', '#7B66DC', '#02B1CC', '#11B3A3', '#39B178', '#55B467'] as const

/** The "tldraw" cursor: tldraw's violet-blue collaborator colour, the nearest it has to its blue. */
export const TLDRAW_CURSOR_COLOR = '#7B66DC'
/** Too close to the "tldraw" cursor for the customer's cursor, so the two can be told apart. */
const NEAR_TLDRAW_CURSOR = ['#7B66DC', '#9D5BD2']
/** The customer's cursor for black, white and grey logos: tldraw's orange, well apart from the violet-blue. */
const NEUTRAL_CUSTOMER_COLOR = '#FF802B'
/**
 * Logo colours darker than this (HSL lightness, 0 – 1) count as black for the cursor: a dark
 * navy would otherwise land on an unrelated colour such as green (3 Dec 2026).
 */
const VERY_DARK = 0.25

function distance(a: RGB, b: RGB): number {
  // Weighted RGB distance, close enough to perceptual for picking a palette colour.
  const rm = (a[0] + b[0]) / 2
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db)
}

/** Nearest tldraw palette colour to a hex colour, from `candidates`. */
export function nearestPalette(hex: string, candidates: PaletteName[] = SHAPE_CANDIDATES): PaletteName {
  const rgb = hexToRgb(hex)
  let best = candidates[0]
  let bestD = Infinity
  for (const name of candidates) {
    const d = distance(rgb, hexToRgb(PALETTE[name]))
    if (d < bestD) {
      bestD = d
      best = name
    }
  }
  return best
}

/**
 * The customer’s cursor colour: the tldraw collaborator colour nearest the logo’s main colour,
 * but never the "tldraw" cursor's own or the purple beside it, so the two cursors can be told
 * apart. Black, white and grey logos, and very dark colours, get tldraw's orange.
 */
export function customerColor(logo: PreparedLogo | null): string {
  const brand = logo?.brandColors[0]
  if (!brand) return NEUTRAL_CUSTOMER_COLOR
  const rgb = hexToRgb(brand)
  if ((Math.max(...rgb) + Math.min(...rgb)) / 2 / 255 < VERY_DARK) return NEUTRAL_CUSTOMER_COLOR
  let best = NEUTRAL_CUSTOMER_COLOR
  let bestD = Infinity
  for (const c of COLLABORATOR_COLORS) {
    if (NEAR_TLDRAW_CURSOR.includes(c)) continue
    const d = distance(rgb, hexToRgb(c))
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return best
}

/** Up to four palette colours that sit well with the logo, for the shapes variant. */
export function shapeColors(logo: PreparedLogo | null): string[] {
  const picked: PaletteName[] = []
  for (const c of logo?.brandColors ?? []) {
    const n = nearestPalette(c)
    if (!picked.includes(n)) picked.push(n)
  }
  const fallback: PaletteName[] = ['violet', 'blue', 'yellow', 'light-red', 'green', 'orange']
  for (const f of fallback) if (picked.length < 4 && !picked.includes(f)) picked.push(f)
  return picked.slice(0, 4).map((n) => PALETTE[n])
}
