import { describe, expect, it } from 'vitest'
import { bodyRows } from './logoBody'

describe('bodyRows: the rows that carry a logo’s weight', () => {
  it('is the whole height for a solid block', () => {
    expect(bodyRows([10, 10, 10, 10])).toEqual({ top: 0, bottom: 1 })
  })

  it('leaves out a thin tail below, like the descender of a "p"', () => {
    expect(bodyRows([...Array(80).fill(40), ...Array(20).fill(2)])).toEqual({ top: 0, bottom: 0.8 })
  })

  it('leaves out a thin flourish above', () => {
    expect(bodyRows([...Array(10).fill(2), ...Array(90).fill(40)])).toEqual({ top: 0.1, bottom: 1 })
  })

  it('keeps a shape that narrows gradually, like a pointed top', () => {
    expect(bodyRows([8, 16, 24, 32, 40, 40, 40, 40, 40, 40]).top).toBe(0)
  })

  it('is the whole height when there is nothing to measure', () => {
    expect(bodyRows([])).toEqual({ top: 0, bottom: 1 })
  })
})
