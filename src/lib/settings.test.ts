import { describe, expect, it } from 'vitest'
import { getAnimation } from './animations'
import { defaults } from './animations/kit'
import { migrateSettings, paramsFor, resetParams, setParam } from './settings'
import { DEFAULT_SETTINGS } from './types'

describe('migrateSettings', () => {
  it('opens a video from the earlier prototype as Dragged in, logo alone', () => {
    for (const variant of ['drawn', 'cursors', 'notes', 'shapes']) {
      const s = migrateSettings({
        variant,
        noteText: 'hi',
        logoSize: 1.1,
        theme: 'dark',
        customerName: 'Acme',
        formats: ['square'],
        previewFormat: 'square',
      })
      expect(s.animation).toBe('dragged')
      expect(s).not.toHaveProperty('endOn')
      expect(s.logoSize).toBe(1.1)
      expect(s.theme).toBe('dark')
      expect(s.customerName).toBe('Acme')
      expect(s.formats).toEqual(['square'])
      expect(s.captionText).toBe('')
      expect(s.animationParams).toEqual({})
      expect(s).not.toHaveProperty('noteText')
      expect(s).not.toHaveProperty('variant')
    }
  })

  it('keeps a known animation and drops the "× tldraw" end frame', () => {
    const s = migrateSettings({ animation: 'zoom', endOn: 'lockup' })
    expect(s.animation).toBe('zoom')
    expect(s).not.toHaveProperty('endOn')
  })

  it('shows the tldraw toolbar unless it was turned off', () => {
    expect(migrateSettings({}).canvasUi).toBe(true)
    expect(migrateSettings({ canvasUi: false }).canvasUi).toBe(false)
    expect(migrateSettings({ canvasUi: 'no' }).canvasUi).toBe(true)
  })

  it('falls back to Dragged in for an unknown animation', () => {
    expect(migrateSettings({ animation: 'bogus' }).animation).toBe('dragged')
  })

  it('clamps the logo size to 70% to 130%', () => {
    expect(migrateSettings({ logoSize: 5 }).logoSize).toBe(1.3)
    expect(migrateSettings({ logoSize: 0.1 }).logoSize).toBe(0.7)
  })

  it('gives the defaults for nothing saved', () => {
    expect(migrateSettings(undefined)).toEqual(DEFAULT_SETTINGS)
  })

  it('cuts over-long text to 60 characters', () => {
    expect([...migrateSettings({ captionText: 'x'.repeat(80) }).captionText]).toHaveLength(60)
  })

  it('starts new videos as the spec says', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      animation: 'dragged',
      canvasUi: true,
      captionText: '',
      captionSize: 'medium',
      captionPosition: 'below',
      logoSize: 1,
      animationParams: {},
    })
  })
})

describe('animation settings', () => {
  it('overlays a video’s changes on the defaults and drops unknown keys', () => {
    const s = { ...DEFAULT_SETTINGS, animationParams: { pixels: { pixel: 24, bogus: 1 } } }
    const p = paramsFor(s, 'pixels')
    expect(p.pixel).toBe(24)
    expect(p.steps).toBe(defaults(getAnimation('pixels')).steps)
    expect(p).not.toHaveProperty('bogus')
  })

  it('keeps each animation’s own changes when switching between them', () => {
    let s = setParam(DEFAULT_SETTINGS, 'pixels', 'pixel', 24)
    s = { ...s, animation: 'zoom' }
    s = { ...s, animation: 'pixels' }
    expect(paramsFor(s, 'pixels').pixel).toBe(24)
  })

  it('clears an animation’s changes on reset', () => {
    const s = resetParams(setParam(DEFAULT_SETTINGS, 'pixels', 'pixel', 24), 'pixels')
    expect(s.animationParams).not.toHaveProperty('pixels')
    expect(paramsFor(s, 'pixels').pixel).toBe(defaults(getAnimation('pixels')).pixel)
  })
})
