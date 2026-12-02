import { describe, expect, it } from 'vitest'
import { isLightLogo, logoSizePreset, nameFromFile } from './ui'

describe('logoSizePreset', () => {
  it('names the S / M / L / XL preset a size matches', () => {
    expect(logoSizePreset(0.8)).toBe('S')
    expect(logoSizePreset(1)).toBe('M')
    expect(logoSizePreset(1.15)).toBe('L')
    expect(logoSizePreset(1.3)).toBe('XL')
  })

  it('names none for a size set by dragging between presets', () => {
    expect(logoSizePreset(0.93)).toBeNull()
  })
})

describe('nameFromFile', () => {
  it('turns a logo file name into a customer name', () => {
    expect(nameFromFile('replit.svg')).toBe('Replit')
    expect(nameFromFile('acme_logo-dark.png')).toBe('Acme logo dark')
    expect(nameFromFile('BlackRock.svg')).toBe('BlackRock')
  })
})

describe('isLightLogo', () => {
  it('spots a logo that is mostly white or very light', () => {
    const white = { samples: Array.from({ length: 50 }, () => [250, 250, 250] as [number, number, number]) }
    const black = { samples: Array.from({ length: 50 }, () => [20, 20, 20] as [number, number, number]) }
    expect(isLightLogo(white)).toBe(true)
    expect(isLightLogo(black)).toBe(false)
  })
})
