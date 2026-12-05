import { describe, it, expect } from 'vitest'
import { DEFAULT_FUNNEL_LAYOUT, formatPercent, layoutFunnel } from './funnel'
import type { FunnelStep } from '../api/analytics'

/** The local bank as of December 2026. */
const bank: FunnelStep[] = [
  { stage: 'stage0', entered: 69, stopped: 28 },
  { stage: 'review', entered: 41, stopped: 7 },
  { stage: 'stage2', entered: 34, stopped: 3 },
  { stage: 'fact_check', entered: 31, stopped: 2 },
  { stage: 'qualified', entered: 29, stopped: 29 },
]

describe('layoutFunnel', () => {
  const layout = layoutFunnel(bank)

  it('turns stages into five milestones with their counts', () => {
    expect(layout.bars.map((b) => [b.label, b.count])).toEqual([
      ['Generated', 69],
      ['Passed mechanical gates', 41],
      ['Reviewed by the judge', 34],
      ['Passed judge hard-fails', 31],
      ['Qualified', 29],
    ])
    expect(layout.total).toBe(69)
  })

  it('attaches each drop to the stage where those questions stopped', () => {
    expect(layout.bars.map((b) => b.drop && [b.drop.stage, b.drop.count, b.drop.label])).toEqual([
      null,
      ['stage0', 28, 'failed Stage 0'],
      ['review', 7, 'awaiting review'],
      ['stage2', 3, 'rejected by the judge'],
      ['fact_check', 2, 'held at fact check'],
    ])
  })

  it('makes only the Qualified bar itself a drill-down target', () => {
    expect(layout.bars.map((b) => b.stage)).toEqual([null, null, null, null, 'qualified'])
  })

  it('computes kept shares against the start and the previous step', () => {
    const qualified = layout.bars[4]
    expect(qualified.keptOfStart).toBeCloseTo(29 / 69)
    expect(qualified.keptOfPrevious).toBeCloseTo(29 / 31)
    expect(layout.bars[0].keptOfStart).toBe(1)
    expect(layout.bars[0].keptOfPrevious).toBeNull()
  })

  it('scales bar widths to the generated count and stacks rows', () => {
    const { barWidth, rowHeight } = DEFAULT_FUNNEL_LAYOUT
    expect(layout.bars[0].width).toBe(barWidth)
    expect(layout.bars[4].width).toBeCloseTo((29 / 69) * barWidth)
    expect(layout.bars.map((b) => b.y)).toEqual([0, 1, 2, 3, 4].map((i) => i * rowHeight))
    expect(layout.height).toBe(5 * rowHeight)
  })

  it('keeps a sliver for tiny non-zero bars and none for empty ones', () => {
    const tiny = layoutFunnel([
      { stage: 'stage0', entered: 1000, stopped: 999 },
      { stage: 'review', entered: 1, stopped: 1 },
      { stage: 'stage2', entered: 0, stopped: 0 },
      { stage: 'fact_check', entered: 0, stopped: 0 },
      { stage: 'qualified', entered: 0, stopped: 0 },
    ])
    expect(tiny.bars[1].width).toBe(2)
    expect(tiny.bars[2].width).toBe(0)
  })

  it('handles an empty or missing response without dividing by zero', () => {
    const empty = layoutFunnel([])
    expect(empty.total).toBe(0)
    expect(empty.bars.every((b) => b.count === 0 && b.width === 0 && b.keptOfStart === null)).toBe(true)
  })
})

describe('formatPercent', () => {
  it('rounds to a whole percent, or a dash when undefined', () => {
    expect(formatPercent(29 / 69)).toBe('42%')
    expect(formatPercent(1)).toBe('100%')
    expect(formatPercent(null)).toBe('—')
  })
})
