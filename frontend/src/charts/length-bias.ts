/**
 * Layout for the answer-length bias chart (QUI-46).
 *
 * One stacked bar per group (all questions, each judged band, unreviewed):
 * the share where the correct answer is the longest, in the middle, or the
 * shortest option. A marker shows 25%, the share expected for "longest" if
 * lengths were random. D3 sizes the segments; LengthBiasChart.vue draws them.
 */

import { scaleLinear } from 'd3-scale'
import type { LengthBiasGroup } from '../api/analytics'

export type Segment = 'longest' | 'middle' | 'shortest'
export const SEGMENTS: readonly Segment[] = ['longest', 'middle', 'shortest']

/** Share of questions where the correct answer would be longest by chance (1 in 4). */
export const UNBIASED_LONGEST = 0.25

export interface LengthBiasLayoutOptions {
  labelWidth: number
  barWidth: number
  rowHeight: number
  barHeight: number
  headerHeight: number
  sideWidth: number
}

export const DEFAULT_LENGTH_BIAS_LAYOUT: LengthBiasLayoutOptions = {
  labelWidth: 110,
  barWidth: 360,
  rowHeight: 40,
  barHeight: 24,
  headerHeight: 28,
  sideWidth: 170,
}

export interface BarSegment {
  segment: Segment
  count: number
  share: number
  x: number
  width: number
}

export interface LengthBiasRow {
  group: LengthBiasGroup['group']
  label: string
  measured: number
  flagged: number
  /** Share where the correct answer is the longest, or null with nothing measured. */
  longestShare: number | null
  medianRatio: number | null
  segments: BarSegment[]
  y: number
}

export interface LengthBiasLayout {
  width: number
  height: number
  barX: number
  barWidth: number
  barHeight: number
  /** x of the 25% marker. */
  unbiasedX: number
  sideX: number
  rows: LengthBiasRow[]
}

export function groupLabel(group: LengthBiasGroup['group']): string {
  if (group === 'ALL') return 'All'
  if (group === 'UNREVIEWED') return 'Unreviewed'
  return group.charAt(0) + group.slice(1).toLowerCase()
}

export function layoutLengthBias(
  groups: LengthBiasGroup[],
  options: LengthBiasLayoutOptions = DEFAULT_LENGTH_BIAS_LAYOUT,
): LengthBiasLayout {
  const { labelWidth, barWidth, rowHeight, barHeight, headerHeight, sideWidth } = options
  const x = scaleLinear().domain([0, 1]).range([labelWidth, labelWidth + barWidth])

  const rows = groups.map((g, i) => {
    let start = 0
    const segments = SEGMENTS.map((segment) => {
      const count = g[segment]
      const share = g.measured > 0 ? count / g.measured : 0
      const seg = { segment, count, share, x: x(start), width: x(start + share) - x(start) }
      start += share
      return seg
    })
    return {
      group: g.group,
      label: groupLabel(g.group),
      measured: g.measured,
      flagged: g.flagged,
      longestShare: g.measured > 0 ? g.longest / g.measured : null,
      medianRatio: g.medianRatio,
      segments,
      y: headerHeight + i * rowHeight,
    }
  })

  return {
    width: labelWidth + barWidth + sideWidth,
    height: headerHeight + groups.length * rowHeight,
    barX: labelWidth,
    barWidth,
    barHeight,
    unbiasedX: x(UNBIASED_LONGEST),
    sideX: labelWidth + barWidth + 14,
    rows,
  }
}

export function formatShare(share: number | null): string {
  return share === null ? '—' : `${Math.round(share * 100)}%`
}
