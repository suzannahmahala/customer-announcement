import { describe, expect, it } from 'vitest'
import { PALETTE, THEMES } from './theme'

describe('tldraw shape colours', () => {
  it('are tldraw’s light-mode colours on a light canvas', () => {
    expect(THEMES.light.palette).toEqual(PALETTE)
  })

  it('are tldraw’s dark-mode colours on a dark canvas, as tldraw shifts them', () => {
    // From tldraw's default themes (packages/editor/src/lib/editor/managers/ThemeManager/defaultThemes.ts).
    expect(THEMES.dark.palette).toEqual({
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
    })
  })
})
