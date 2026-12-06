import { describe, it, expect } from 'vitest'
import { DEFAULT_LENGTH_BIAS_LAYOUT, UNBIASED_LONGEST, formatShare, groupLabel, layoutLengthBias } from './length-bias'
import type { LengthBiasGroup } from '../api/analytics'

const group = (g: LengthBiasGroup['group'], longest: number, middle: number, shortest: number, flagged = 0): LengthBiasGroup => ({
  group: g,
  measured: longest + middle + shortest,
  longest,
  middle,
  shortest,
  flagged,
  medianRatio: longest + middle + shortest > 0 ? 1 : null,
})

describe('layoutLengthBias', () => {
  const { labelWidth, barWidth, rowHeight, headerHeight, sideWidth } = DEFAULT_LENGTH_BIAS_LAYOUT
  const layout = layoutLengthBias([group('ALL', 23, 35, 11, 12), group('BEGINNER', 0, 0, 0), group('EXPERT', 2, 1, 1, 1)])

  it('makes one row per group, labelled and stacked', () => {
    expect(layout.rows.map((r) => r.label)).toEqual(['All', 'Beginner', 'Expert'])
    expect(layout.rows.map((r) => r.y)).toEqual([0, 1, 2].map((i) => headerHeight + i * rowHeight))
    expect(layout.height).toBe(headerHeight + 3 * rowHeight)
    expect(layout.width).toBe(labelWidth + barWidth + sideWidth)
  })

  it('stacks longest, middle, shortest left to right, filling the bar', () => {
    const [longest, middle, shortest] = layout.rows[2].segments
    expect([longest.segment, middle.segment, shortest.segment]).toEqual(['longest', 'middle', 'shortest'])
    expect(longest.x).toBe(labelWidth)
    expect(longest.width).toBeCloseTo(barWidth / 2)
    expect(middle.x).toBeCloseTo(labelWidth + barWidth / 2)
    expect(shortest.x + shortest.width).toBeCloseTo(labelWidth + barWidth)
  })

  it('reports the longest share and flagged count', () => {
    expect(layout.rows[0].longestShare).toBeCloseTo(23 / 69)
    expect(layout.rows[0].flagged).toBe(12)
  })

  it('gives empty groups zero-width segments and no share', () => {
    const empty = layout.rows[1]
    expect(empty.measured).toBe(0)
    expect(empty.longestShare).toBeNull()
    expect(empty.segments.every((s) => s.width === 0 && s.share === 0)).toBe(true)
  })

  it('places the unbiased marker at 25% of the bar', () => {
    expect(UNBIASED_LONGEST).toBe(0.25)
    expect(layout.unbiasedX).toBeCloseTo(labelWidth + barWidth / 4)
    expect(layout.sideX).toBeGreaterThan(labelWidth + barWidth)
  })
})

describe('groupLabel and formatShare', () => {
  it('labels groups for display', () => {
    expect(groupLabel('ALL')).toBe('All')
    expect(groupLabel('UNREVIEWED')).toBe('Unreviewed')
    expect(groupLabel('INTERMEDIATE')).toBe('Intermediate')
  })

  it('formats a share as a whole percent, or a dash', () => {
    expect(formatShare(23 / 69)).toBe('33%')
    expect(formatShare(null)).toBe('—')
  })
})
