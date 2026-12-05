import { describe, it, expect } from 'vitest'
import { DEFAULT_HEATMAP_LAYOUT, layoutTopicHeatmap, shortenLabel, spreadFlag } from './topic-heatmap'
import type { Band, TopicBandResult } from '../api/analytics'

function data(counts: Record<string, Partial<Record<Band, number>>>): TopicBandResult {
  const topics = Object.keys(counts).sort()
  return {
    topics,
    cells: topics.flatMap((topic) =>
      (['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'] as Band[]).map((band) => ({
        topic,
        band,
        count: counts[topic][band] ?? 0,
      })),
    ),
  }
}

describe('spreadFlag', () => {
  it('flags a cell at 2× expected with enough questions as over', () => {
    expect(spreadFlag(10, 5)).toBe('over')
    expect(spreadFlag(9, 5)).toBeNull()
  })

  it('does not flag small counts as over, however lopsided', () => {
    expect(spreadFlag(2, 0.3)).toBeNull()
    expect(spreadFlag(3, 0.3)).toBe('over')
  })

  it('flags a cell at half of expected as under, once expected is meaningful', () => {
    expect(spreadFlag(2, 4)).toBe('under')
    expect(spreadFlag(3, 4)).toBeNull()
    expect(spreadFlag(0, 1.9)).toBeNull()
    expect(spreadFlag(0, 2)).toBe('under')
  })

  it('never flags an empty bank', () => {
    expect(spreadFlag(0, 0)).toBeNull()
  })
})

describe('shortenLabel', () => {
  it('leaves short labels alone and ellipsises long ones to the limit', () => {
    expect(shortenLabel('Climate', 34)).toBe('Climate')
    const long = 'Country and continent names, borders, locations'
    const short = shortenLabel(long, 34)
    expect(short.endsWith('…')).toBe(true)
    expect(short.length).toBeLessThanOrEqual(34)
    expect(long.startsWith(short.slice(0, -1))).toBe(true)
  })

  it('does not leave a trailing space before the ellipsis', () => {
    expect(shortenLabel('abcd efgh', 6)).toBe('abcd…')
  })
})

describe('layoutTopicHeatmap', () => {
  const bank = data({
    Climate: { EXPERT: 2 },
    Rivers: { EXPERT: 1, ADVANCED: 1 },
    Deserts: { EXPERT: 1 },
    Capitals: { BEGINNER: 1, EXPERT: 1 },
  })
  const layout = layoutTopicHeatmap(bank)

  it('sorts topics by total, then alphabetically', () => {
    expect(layout.rows.map((r) => [r.topic, r.total])).toEqual([
      ['Capitals', 2],
      ['Climate', 2],
      ['Rivers', 2],
      ['Deserts', 1],
    ])
  })

  it('lays out a cell per topic and band in row order', () => {
    expect(layout.cells).toHaveLength(16)
    expect(layout.cells.slice(0, 4).map((c) => [c.topic, c.band, c.count])).toEqual([
      ['Capitals', 'BEGINNER', 1],
      ['Capitals', 'INTERMEDIATE', 0],
      ['Capitals', 'ADVANCED', 0],
      ['Capitals', 'EXPERT', 1],
    ])
    const ys = layout.rows.map((r) => r.y)
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
  })

  it('computes the even-spread expectation and nothing is flagged in a tiny bank', () => {
    expect(layout.total).toBe(7)
    expect(layout.expected).toBeCloseTo(7 / 16)
    expect(layout.flagged).toEqual({ over: 0, under: 0 })
  })

  it('shades by the largest cell; empty cells have no fill', () => {
    const cell = (t: string, b: Band) => layout.cells.find((c) => c.topic === t && c.band === b)!
    expect(cell('Climate', 'EXPERT').intensity).toBe(1)
    expect(cell('Rivers', 'EXPERT').intensity).toBeCloseTo(0.5)
    expect(cell('Rivers', 'BEGINNER').intensity).toBe(0)
    expect(cell('Climate', 'EXPERT').invertText).toBe(true)
  })

  it('flags crowded and thin cells once the bank is big enough', () => {
    const big = layoutTopicHeatmap(
      data({
        Rivers: { BEGINNER: 8, INTERMEDIATE: 8, ADVANCED: 8, EXPERT: 30 },
        Deserts: { BEGINNER: 8, INTERMEDIATE: 8, ADVANCED: 8, EXPERT: 1 },
      }),
    )
    // 79 questions over 8 cells: expected ≈ 9.9
    const flag = (t: string, b: Band) => big.cells.find((c) => c.topic === t && c.band === b)!.flag
    expect(flag('Rivers', 'EXPERT')).toBe('over')
    expect(flag('Deserts', 'EXPERT')).toBe('under')
    expect(flag('Rivers', 'BEGINNER')).toBeNull()
    expect(big.flagged).toEqual({ over: 1, under: 1 })
  })

  it('shortens long topic labels but keeps the full topic', () => {
    const long = 'Country and continent names, borders, locations'
    const l = layoutTopicHeatmap(data({ [long]: { EXPERT: 1 } }))
    expect(l.rows[0].topic).toBe(long)
    expect(l.rows[0].label.endsWith('…')).toBe(true)
  })

  it('sizes the drawing to the number of topics', () => {
    const { headerHeight, rowHeight, labelWidth, cellWidth, totalWidth } = DEFAULT_HEATMAP_LAYOUT
    expect(layout.height).toBe(headerHeight + 4 * rowHeight)
    expect(layout.width).toBe(labelWidth + 4 * cellWidth + totalWidth)
  })

  it('handles no topics', () => {
    const empty = layoutTopicHeatmap({ topics: [], cells: [] })
    expect(empty.rows).toEqual([])
    expect(empty.expected).toBe(0)
  })
})
