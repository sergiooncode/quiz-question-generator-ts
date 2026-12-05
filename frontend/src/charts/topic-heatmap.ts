/**
 * Layout for the topic × band coverage heatmap (QUI-39).
 *
 * Rows are topics, sorted by total so crowded topics come first; columns are
 * the judged bands. Cells far from an even spread are flagged. D3 positions
 * and shades the cells; TopicHeatmap.vue only draws.
 */

import { scaleBand, scaleLinear } from 'd3-scale'
import { max, sum } from 'd3-array'
import { BANDS, type Band, type TopicBandResult } from '../api/analytics'

export type SpreadFlag = 'over' | 'under' | null

/**
 * Thresholds for "far from an even spread". Expected = total / (topics × bands).
 * - over: at least `overRatio` × expected, and at least `minOverCount` questions,
 *   so a cell with 2 questions in a tiny bank isn't flagged.
 * - under: at most `underRatio` × expected, once expected is at least
 *   `minExpectedForUnder`; below that, empty cells are normal.
 */
export const SPREAD_THRESHOLDS = {
  overRatio: 2,
  minOverCount: 3,
  underRatio: 0.5,
  minExpectedForUnder: 2,
}

export function spreadFlag(count: number, expected: number, t = SPREAD_THRESHOLDS): SpreadFlag {
  if (expected <= 0) return null
  if (count >= t.overRatio * expected && count >= t.minOverCount) return 'over'
  if (expected >= t.minExpectedForUnder && count <= t.underRatio * expected) return 'under'
  return null
}

export interface HeatmapLayoutOptions {
  labelWidth: number
  headerHeight: number
  cellWidth: number
  rowHeight: number
  totalWidth: number
  /** Longest topic label before it's shortened with an ellipsis. */
  maxLabelChars: number
}

export const DEFAULT_HEATMAP_LAYOUT: HeatmapLayoutOptions = {
  labelWidth: 260,
  headerHeight: 40,
  cellWidth: 88,
  rowHeight: 30,
  totalWidth: 60,
  maxLabelChars: 34,
}

export interface HeatmapCell {
  topic: string
  band: Band
  count: number
  x: number
  y: number
  width: number
  height: number
  intensity: number
  invertText: boolean
  flag: SpreadFlag
}

export interface HeatmapRow {
  topic: string
  label: string
  total: number
  y: number
}

export interface HeatmapLayout {
  width: number
  height: number
  rows: HeatmapRow[]
  columns: Array<{ band: Band; x: number }>
  cells: HeatmapCell[]
  totalX: number
  total: number
  /** Expected count per cell under an even spread. */
  expected: number
  flagged: { over: number; under: number }
}

export function shortenLabel(label: string, maxChars: number): string {
  return label.length <= maxChars ? label : `${label.slice(0, maxChars - 1).trimEnd()}…`
}

export function layoutTopicHeatmap(
  data: TopicBandResult,
  options: HeatmapLayoutOptions = DEFAULT_HEATMAP_LAYOUT,
): HeatmapLayout {
  const { labelWidth, headerHeight, cellWidth, rowHeight, totalWidth, maxLabelChars } = options

  const countOf = (topic: string, band: Band) =>
    data.cells.find((c) => c.topic === topic && c.band === band)?.count ?? 0
  const totals = new Map(data.topics.map((t) => [t, sum(BANDS, (b) => countOf(t, b))]))
  const topics = [...data.topics].sort((a, b) => totals.get(b)! - totals.get(a)! || a.localeCompare(b))

  const total = sum(totals.values())
  const expected = topics.length > 0 ? total / (topics.length * BANDS.length) : 0

  const x = scaleBand<Band>()
    .domain(BANDS)
    .range([labelWidth, labelWidth + BANDS.length * cellWidth])
    .paddingInner(0.08)
  const y = scaleBand<string>()
    .domain(topics)
    .range([headerHeight, headerHeight + topics.length * rowHeight])
    .paddingInner(0.12)

  const largest = max(data.cells, (c) => c.count) ?? 0
  const intensity = scaleLinear().domain([0, Math.max(largest, 1)]).range([0, 1]).clamp(true)

  const cells = topics.flatMap((topic) =>
    BANDS.map((band) => {
      const count = countOf(topic, band)
      const level = count === 0 ? 0 : intensity(count)
      return {
        topic,
        band,
        count,
        x: x(band)!,
        y: y(topic)!,
        width: x.bandwidth(),
        height: y.bandwidth(),
        intensity: level,
        invertText: level > 0.55,
        flag: spreadFlag(count, expected),
      }
    }),
  )

  const gridRight = labelWidth + BANDS.length * cellWidth
  return {
    width: gridRight + totalWidth,
    height: headerHeight + topics.length * rowHeight,
    rows: topics.map((topic) => ({
      topic,
      label: shortenLabel(topic, maxLabelChars),
      total: totals.get(topic)!,
      y: y(topic)! + y.bandwidth() / 2,
    })),
    columns: BANDS.map((band) => ({ band, x: x(band)! + x.bandwidth() / 2 })),
    cells,
    totalX: gridRight + totalWidth - 8,
    total,
    expected,
    flagged: {
      over: cells.filter((c) => c.flag === 'over').length,
      under: cells.filter((c) => c.flag === 'under').length,
    },
  }
}
