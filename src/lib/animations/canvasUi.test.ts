import { describe, expect, it } from 'vitest'
import { actionButton, canvasUiLayout, toolbarSlots } from './canvasUi'

const FORMATS: [number, number][] = [
  [1920, 1080],
  [1080, 1080],
  [1440, 1080],
  [1080, 1350],
  [1080, 1920],
]

describe('canvasUiLayout', () => {
  it('centres the toolbar at the bottom of the frame, inside it', () => {
    for (const [W, H] of FORMATS) {
      const { toolbar } = canvasUiLayout(W, H)
      expect(toolbar.x + toolbar.w / 2).toBeCloseTo(W / 2, 3)
      expect(toolbar.x).toBeGreaterThan(0)
      expect(toolbar.x + toolbar.w).toBeLessThan(W)
      expect(toolbar.y + toolbar.h).toBeLessThan(H)
      expect(H - (toolbar.y + toolbar.h)).toBeLessThan(0.02 * Math.min(W, H))
    }
  })

  it('puts the action bar just above the toolbar, starting near its left edge', () => {
    const { toolbar, actions } = canvasUiLayout(1920, 1080)
    expect(actions.y + actions.h).toBeLessThanOrEqual(toolbar.y + 0.5)
    expect(actions.x).toBeGreaterThan(toolbar.x)
    expect(actions.x + actions.w).toBeLessThan(toolbar.x + toolbar.w / 2)
  })

  it('reserves at least the height of both bars', () => {
    for (const [W, H] of FORMATS) {
      const { toolbar, actions, reserve } = canvasUiLayout(W, H)
      expect(reserve).toBeGreaterThanOrEqual(H - actions.y)
      expect(H - toolbar.y).toBeLessThan(reserve)
    }
  })

  it('has ten tool buttons and five action buttons', () => {
    const { tools, actionButtons } = canvasUiLayout(1920, 1080)
    expect(tools).toHaveLength(10)
    expect(actionButtons).toHaveLength(5)
  })
})

describe('toolbarSlots', () => {
  it('shows the usual tools with the active one highlighted', () => {
    expect(toolbarSlots('select')).toEqual({
      icons: ['select', 'hand', 'draw', 'eraser', 'arrow', 'text', 'note', 'image', 'rectangle', 'more'],
      active: 0,
    })
    expect(toolbarSlots('eraser').active).toBe(3)
    expect(toolbarSlots('hand').active).toBe(1)
    expect(toolbarSlots('draw').active).toBe(2)
  })

  it('puts the highlighter in the last tool slot when it is chosen, as tldraw does', () => {
    const { icons, active } = toolbarSlots('highlighter')
    expect(icons[8]).toBe('highlighter')
    expect(active).toBe(8)
    expect(icons).toHaveLength(10)
    expect(icons[9]).toBe('more')
  })
})

describe('actionButton', () => {
  it('finds the delete button, third in the action bar', () => {
    const L = canvasUiLayout(1920, 1080)
    expect(actionButton(1920, 1080, 'trash')).toEqual(L.actionButtons[2])
  })
})
