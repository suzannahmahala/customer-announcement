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

  it('keeps the text plain for videos saved before the handwritten style', () => {
    const s = migrateSettings({})
    expect(s.captionStyle).toBe('plain')
    expect(s.captionColor).toBe('blue')
  })

  it('keeps the text style and the colour', () => {
    const s = migrateSettings({ captionStyle: 'handwritten', captionColor: 'logo' })
    expect(s.captionStyle).toBe('handwritten')
    expect(s.captionColor).toBe('logo')
  })

  it('ignores values it does not recognise', () => {
    const s = migrateSettings({ captionStyle: 'cursive', captionColor: 'pink' })
    expect(s.captionStyle).toBe('plain')
    expect(s.captionColor).toBe('blue')
  })

  it('keeps the violet handwriting colour', () => {
    expect(migrateSettings({ captionColor: 'violet' }).captionColor).toBe('violet')
  })

  it('drops "× tldraw", which was taken out again on 2 Dec 2026', () => {
    expect(migrateSettings({ tldrawCredit: true })).not.toHaveProperty('tldrawCredit')
  })

  it('shows the tldraw toolbar unless it was turned off', () => {
    expect(migrateSettings({}).canvasUi).toBe(true)
    expect(migrateSettings({ canvasUi: false }).canvasUi).toBe(false)
    expect(migrateSettings({ canvasUi: 'no' }).canvasUi).toBe(true)
  })

  it('falls back to Dragged in for an unknown animation', () => {
    expect(migrateSettings({ animation: 'bogus' }).animation).toBe('dragged')
  })

  it('opens videos made with Pixel resolve, set aside on 1 Dec 2026, as Dragged in', () => {
    const s = migrateSettings({ animation: 'pixels', animationParams: { pixels: { pixel: 24 }, zoom: { depth: 12 } } })
    expect(s.animation).toBe('dragged')
    expect(s.animationParams).toEqual({ zoom: { depth: 12 } })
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

  it('drops the caption size, now set from the length of the line', () => {
    expect(migrateSettings({ captionSize: 'large', captionText: 'Welcome' })).not.toHaveProperty('captionSize')
    expect(DEFAULT_SETTINGS).not.toHaveProperty('captionSize')
  })

  it('remembers whether to export MP4 or GIF, MP4 unless GIF was chosen', () => {
    expect(migrateSettings({}).fileType).toBe('mp4')
    expect(migrateSettings({ fileType: 'gif' }).fileType).toBe('gif')
    expect(migrateSettings({ fileType: 'avi' }).fileType).toBe('mp4')
  })

  it('starts new videos as the spec says', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      animation: 'dragged',
      canvasUi: true,
      captionText: '',
      captionPosition: 'below',
      logoSize: 1,
      animationParams: {},
    })
  })
})

describe('animation settings', () => {
  it('overlays a video’s changes on the defaults and drops unknown keys', () => {
    const s = { ...DEFAULT_SETTINGS, animationParams: { zoom: { depth: 12, bogus: 1 } } }
    const p = paramsFor(s, 'zoom')
    expect(p.depth).toBe(12)
    expect(p.density).toBe(defaults(getAnimation('zoom')).density)
    expect(p).not.toHaveProperty('bogus')
  })

  it('keeps each animation’s own changes when switching between them', () => {
    let s = setParam(DEFAULT_SETTINGS, 'zoom', 'depth', 12)
    s = { ...s, animation: 'plotter' }
    s = { ...s, animation: 'zoom' }
    expect(paramsFor(s, 'zoom').depth).toBe(12)
  })

  it('clears an animation’s changes on reset', () => {
    const s = resetParams(setParam(DEFAULT_SETTINGS, 'zoom', 'depth', 12), 'zoom')
    expect(s.animationParams).not.toHaveProperty('zoom')
    expect(paramsFor(s, 'zoom').depth).toBe(defaults(getAnimation('zoom')).depth)
  })
})
