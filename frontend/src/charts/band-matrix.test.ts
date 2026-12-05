import { describe, it, expect } from 'vitest'
import { DEFAULT_LAYOUT, JUDGED_COLUMNS, formatRate, hitRates, layoutBandMatrix } from './band-matrix'
import type { BandMatrixCell } from '../api/analytics'

/** The local bank as of December 2026. */
const bank: BandMatrixCell[] = [
  { targetBand: 'ADVANCED', judgedBand: 'BEGINNER', count: 1 },
  { targetBand: 'ADVANCED', judgedBand: 'ADVANCED', count: 4 },
  { targetBand: 'EXPERT', judgedBand: 'BEGINNER', count: 1 },
  { targetBand: 'EXPERT', judgedBand: 'INTERMEDIATE', count: 1 },
  { targetBand: 'EXPERT', judgedBand: 'ADVANCED', count: 4 },
  { targetBand: 'EXPERT', judgedBand: 'EXPERT', count: 26 },
  { targetBand: 'EXPERT', judgedBand: 'UNREVIEWED', count: 32 },
]

describe('hitRates', () => {
  it('divides the diagonal by reviewed questions, ignoring unreviewed ones', () => {
    const rates = hitRates(bank)
    expect(rates.find((r) => r.targetBand === 'EXPERT')).toEqual({ targetBand: 'EXPERT', hits: 26, reviewed: 32, rate: 26 / 32 })
    expect(rates.find((r) => r.targetBand === 'ADVANCED')).toEqual({ targetBand: 'ADVANCED', hits: 4, reviewed: 5, rate: 0.8 })
  })

  it('returns a null rate for a band with nothing reviewed', () => {
    const rates = hitRates([{ targetBand: 'BEGINNER', judgedBand: 'UNREVIEWED', count: 3 }])
    expect(rates[0]).toEqual({ targetBand: 'BEGINNER', hits: 0, reviewed: 0, rate: null })
  })

  it('returns one entry per band, in band order', () => {
    expect(hitRates([]).map((r) => r.targetBand)).toEqual(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'])
  })
})

describe('formatRate', () => {
  it('shows percentage with the fraction behind it', () => {
    expect(formatRate({ targetBand: 'EXPERT', hits: 26, reviewed: 32, rate: 26 / 32 })).toBe('81% (26/32)')
  })

  it('shows a dash when nothing was reviewed', () => {
    expect(formatRate({ targetBand: 'BEGINNER', hits: 0, reviewed: 0, rate: null })).toBe('—')
  })
})

describe('layoutBandMatrix', () => {
  const layout = layoutBandMatrix(bank)
  const cell = (t: string, j: string) => layout.cells.find((c) => c.targetBand === t && c.judgedBand === j)!

  it('lays out all 20 cells, filling missing ones with zero', () => {
    expect(layout.cells).toHaveLength(20)
    expect(cell('BEGINNER', 'BEGINNER').count).toBe(0)
    expect(layout.total).toBe(69)
  })

  it('places columns in judged order with Unreviewed last, and rows in band order', () => {
    expect(layout.columns.map((c) => c.band)).toEqual(JUDGED_COLUMNS)
    expect(layout.columns.at(-1)!.band).toBe('UNREVIEWED')
    const xs = layout.columns.map((c) => c.x)
    expect([...xs].sort((a, b) => a - b)).toEqual(xs)
    const ys = layout.rows.map((r) => r.y)
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
  })

  it('keeps cells inside the grid area', () => {
    const { labelWidth, headerHeight, cellSize } = DEFAULT_LAYOUT
    for (const c of layout.cells) {
      expect(c.x).toBeGreaterThanOrEqual(labelWidth)
      expect(c.y).toBeGreaterThanOrEqual(headerHeight)
      expect(c.x + c.size).toBeLessThanOrEqual(labelWidth + 5 * cellSize + 0.001)
      expect(c.size).toBeGreaterThan(0)
      expect(c.size).toBeLessThan(cellSize)
    }
  })

  it('scales intensity to the largest count; empty cells get none', () => {
    expect(cell('EXPERT', 'UNREVIEWED').intensity).toBe(1)
    expect(cell('EXPERT', 'EXPERT').intensity).toBeCloseTo(26 / 32)
    expect(cell('BEGINNER', 'BEGINNER').intensity).toBe(0)
  })

  it('inverts the label only on strong fills', () => {
    expect(cell('EXPERT', 'EXPERT').invertText).toBe(true)
    expect(cell('ADVANCED', 'ADVANCED').invertText).toBe(false)
  })

  it('marks the diagonal as hits', () => {
    expect(layout.cells.filter((c) => c.isHit).map((c) => c.targetBand)).toEqual([
      'BEGINNER',
      'INTERMEDIATE',
      'ADVANCED',
      'EXPERT',
    ])
  })

  it('handles an empty bank without dividing by zero', () => {
    const empty = layoutBandMatrix([])
    expect(empty.total).toBe(0)
    expect(empty.cells.every((c) => c.intensity === 0)).toBe(true)
  })

  it('sizes the drawing to fit labels, grid and the rate column', () => {
    const { labelWidth, headerHeight, rateWidth, cellSize } = DEFAULT_LAYOUT
    expect(layout.width).toBe(labelWidth + 5 * cellSize + rateWidth)
    expect(layout.height).toBe(headerHeight + 4 * cellSize)
    expect(layout.rateX).toBeGreaterThan(labelWidth + 5 * cellSize)
  })
})
