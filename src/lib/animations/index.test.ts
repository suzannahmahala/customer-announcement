import { describe, expect, it } from 'vitest'
import { ANIMATION_IDS, ANIMATIONS } from '.'

describe('the animations on offer', () => {
  it('are Dragged in, Highlighter reveal, Zoom and Plotter, in that order', () => {
    expect(ANIMATIONS.map((a) => a.id)).toEqual(['dragged', 'highlighter', 'zoom', 'plotter'])
    expect(ANIMATION_IDS).toEqual(ANIMATIONS.map((a) => a.id))
  })
})
