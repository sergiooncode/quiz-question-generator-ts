/**
 * Layout for the qualification funnel (QUI-38).
 *
 * The API returns, per stage, how many questions entered and stopped. This
 * turns that into one bar per milestone (generated, passed Stage 0, ...), each
 * with the questions lost just before it. D3 sizes the bars; FunnelChart.vue
 * only draws.
 */

import { scaleLinear } from 'd3-scale'
import type { FunnelStage, FunnelStep } from '../api/analytics'

export interface FunnelDrop {
  /** Where these questions stopped; the drill-down filter. */
  stage: FunnelStage
  count: number
  label: string
}

export interface FunnelBar {
  label: string
  count: number
  /** Share of all generated questions still in at this point. */
  keptOfStart: number | null
  /** Share of the previous bar kept by this step. */
  keptOfPrevious: number | null
  /** Questions lost between the previous bar and this one. */
  drop: FunnelDrop | null
  /** Questions this bar stands for, for the drill-down. Only the final bar has one. */
  stage: FunnelStage | null
  y: number
  width: number
}

export interface FunnelLayoutOptions {
  barWidth: number
  barHeight: number
  /** Vertical space per bar, including the drop label beneath it. */
  rowHeight: number
  labelWidth: number
}

export const DEFAULT_FUNNEL_LAYOUT: FunnelLayoutOptions = {
  barWidth: 360,
  barHeight: 30,
  rowHeight: 64,
  labelWidth: 190,
}

export interface FunnelLayout {
  bars: FunnelBar[]
  width: number
  height: number
  barX: number
  barHeight: number
  total: number
}

const MILESTONES: Array<{ label: string; dropLabel: string | null }> = [
  { label: 'Generated', dropLabel: null },
  { label: 'Passed mechanical gates', dropLabel: 'failed Stage 0' },
  { label: 'Reviewed by the judge', dropLabel: 'awaiting review' },
  { label: 'Passed judge hard-fails', dropLabel: 'rejected by the judge' },
  { label: 'Qualified', dropLabel: 'held at fact check' },
]

const ORDER: readonly FunnelStage[] = ['stage0', 'review', 'stage2', 'fact_check', 'qualified']

function byStage(steps: FunnelStep[]): Record<FunnelStage, FunnelStep> {
  const map = {} as Record<FunnelStage, FunnelStep>
  for (const stage of ORDER) {
    map[stage] = steps.find((s) => s.stage === stage) ?? { stage, entered: 0, stopped: 0 }
  }
  return map
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null)

export function layoutFunnel(steps: FunnelStep[], options: FunnelLayoutOptions = DEFAULT_FUNNEL_LAYOUT): FunnelLayout {
  const s = byStage(steps)
  const total = s.stage0.entered
  // Counts at each milestone: everyone, then whoever entered the next stage.
  const counts = [total, s.review.entered, s.stage2.entered, s.fact_check.entered, s.qualified.entered]

  const width = scaleLinear().domain([0, Math.max(total, 1)]).range([0, options.barWidth])

  const bars = MILESTONES.map((m, i) => {
    const count = counts[i]
    const dropStage = i > 0 ? ORDER[i - 1] : null
    return {
      label: m.label,
      count,
      keptOfStart: ratio(count, total),
      keptOfPrevious: i > 0 ? ratio(count, counts[i - 1]) : null,
      drop:
        dropStage && m.dropLabel ? { stage: dropStage, count: s[dropStage].stopped, label: m.dropLabel } : null,
      stage: i === MILESTONES.length - 1 ? ('qualified' as const) : null,
      y: i * options.rowHeight,
      width: count > 0 ? Math.max(width(count), 2) : 0,
    }
  })

  return {
    bars,
    width: options.labelWidth + options.barWidth + 120,
    height: MILESTONES.length * options.rowHeight,
    barX: options.labelWidth,
    barHeight: options.barHeight,
    total,
  }
}

export function formatPercent(value: number | null): string {
  return value === null ? '—' : `${Math.round(value * 100)}%`
}
