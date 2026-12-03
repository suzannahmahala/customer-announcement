import { describe, expect, it } from 'vitest'
import type { PreparedLogo } from './logo'
import { COLLABORATOR_COLORS, customerColor, PALETTE, THEMES, TLDRAW_CURSOR_COLOR } from './theme'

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

describe('cursor colours', () => {
  const logo = (brandColors: string[]) => ({ brandColors }) as unknown as PreparedLogo

  it('are tldraw’s own collaborator colours', () => {
    // From tldraw's source (USER_COLORS in packages/editor/src/lib/config/TLUserPreferences.ts).
    expect(COLLABORATOR_COLORS).toEqual(['#FF802B', '#EC5E41', '#F2555A', '#F04F88', '#E34BA9', '#BD54C6', '#9D5BD2', '#7B66DC', '#02B1CC', '#11B3A3', '#39B178', '#55B467'])
  })

  it('give the "tldraw" cursor tldraw’s violet-blue', () => {
    expect(TLDRAW_CURSOR_COLOR).toBe('#7B66DC')
  })

  it('give the customer’s cursor the collaborator colour nearest the logo', () => {
    expect(customerColor(logo(['#F26207']))).toBe('#FF802B') // Replit's orange
    expect(customerColor(logo(['#1DA1F2']))).toBe('#02B1CC') // a blue logo gets the cyan
    expect(customerColor(logo(['#2E8B57']))).toBe('#39B178') // a green logo
  })

  it('never give the customer’s cursor the "tldraw" cursor’s colour or the purple beside it', () => {
    for (const c of ['#7B66DC', '#9D5BD2', '#6A5ACD']) expect(['#7B66DC', '#9D5BD2']).not.toContain(customerColor(logo([c])))
  })

  it('treat very dark logo colours like black, so they get tldraw’s orange too', () => {
    expect(customerColor(logo(['#25303e']))).toBe('#FF802B') // Honeycomb's dark navy
    expect(customerColor(logo(['#1a1a2e']))).toBe('#FF802B')
    // A dark colour that still reads as a colour keeps its nearest match.
    expect(['#EC5E41', '#F2555A']).toContain(customerColor(logo(['#8b0000'])))
  })

  it('give black, white and grey logos tldraw’s orange', () => {
    expect(customerColor(logo([]))).toBe('#FF802B')
    expect(customerColor(null)).toBe('#FF802B')
  })
})
