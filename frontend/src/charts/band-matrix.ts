/**
 * Layout for the target vs judged band matrix (QUI-42).
 *
 * D3 computes positions and colour intensity; BandMatrix.vue only draws.
 */

import { scaleBand, scaleLinear } from 'd3-scale'
import { max } from 'd3-array'
import { BANDS, type Band, type BandMatrixCell, type JudgedBand } from '../api/analytics'

export const JUDGED_COLUMNS: readonly JudgedBand[] = [...BANDS, 'UNREVIEWED']

export interface MatrixLayoutOptions {
  /** Width of the row labels on the left. */
  labelWidth: number
  /** Height of the column labels on top. */
  headerHeight: number
  /** Width of the hit-rate column on the right. */
  rateWidth: number
  cellSize: number
}

export const DEFAULT_LAYOUT: MatrixLayoutOptions = {
  labelWidth: 120,
  headerHeight: 48,
  rateWidth: 110,
  cellSize: 72,
}

export interface MatrixCellLayout extends BandMatrixCell {
  x: number
  y: number
  size: number
  /** 0 for empty cells, up to 1 for the largest count. */
  intensity: number
  /** Target band matched: the diagonal. */
  isHit: boolean
  /** Strong fill: draw the label in the inverse colour. */
  invertText: boolean
}

export interface HitRate {
  targetBand: Band
  hits: number
  /** Reviewed questions generated for this band (unreviewed excluded). */
  reviewed: number
  /** hits / reviewed, or null when nothing has been reviewed. */
  rate: number | null
}

export interface MatrixLayout {
  width: number
  height: number
  rows: Array<{ band: Band; y: number }>
  columns: Array<{ band: JudgedBand; x: number }>
  cells: MatrixCellLayout[]
  hitRates: HitRate[]
  rateX: number
  total: number
}

export function hitRates(cells: BandMatrixCell[]): HitRate[] {
  return BANDS.map((targetBand) => {
    const row = cells.filter((c) => c.targetBand === targetBand && c.judgedBand !== 'UNREVIEWED')
    const reviewed = row.reduce((sum, c) => sum + c.count, 0)
    const hits = row.find((c) => c.judgedBand === targetBand)?.count ?? 0
    return { targetBand, hits, reviewed, rate: reviewed > 0 ? hits / reviewed : null }
  })
}

export function layoutBandMatrix(
  cells: BandMatrixCell[],
  options: MatrixLayoutOptions = DEFAULT_LAYOUT,
): MatrixLayout {
  const { labelWidth, headerHeight, rateWidth, cellSize } = options

  const x = scaleBand<JudgedBand>()
    .domain(JUDGED_COLUMNS)
    .range([labelWidth, labelWidth + JUDGED_COLUMNS.length * cellSize])
    .paddingInner(0.06)
  const y = scaleBand<Band>()
    .domain(BANDS)
    .range([headerHeight, headerHeight + BANDS.length * cellSize])
    .paddingInner(0.06)

  const largest = max(cells, (c) => c.count) ?? 0
  const intensity = scaleLinear().domain([0, Math.max(largest, 1)]).range([0, 1]).clamp(true)

  const laidOut = BANDS.flatMap((targetBand) =>
    JUDGED_COLUMNS.map((judgedBand) => {
      const count = cells.find((c) => c.targetBand === targetBand && c.judgedBand === judgedBand)?.count ?? 0
      const level = count === 0 ? 0 : intensity(count)
      return {
        targetBand,
        judgedBand,
        count,
        x: x(judgedBand)!,
        y: y(targetBand)!,
        size: x.bandwidth(),
        intensity: level,
        isHit: targetBand === judgedBand,
        invertText: level > 0.55,
      }
    }),
  )

  const gridRight = labelWidth + JUDGED_COLUMNS.length * cellSize
  return {
    width: gridRight + rateWidth,
    height: headerHeight + BANDS.length * cellSize,
    rows: BANDS.map((band) => ({ band, y: y(band)! + y.bandwidth() / 2 })),
    columns: JUDGED_COLUMNS.map((band) => ({ band, x: x(band)! + x.bandwidth() / 2 })),
    cells: laidOut,
    hitRates: hitRates(cells),
    rateX: gridRight + 16,
    total: cells.reduce((sum, c) => sum + c.count, 0),
  }
}

export function formatRate(rate: HitRate): string {
  if (rate.rate === null) return '—'
  return `${Math.round(rate.rate * 100)}% (${rate.hits}/${rate.reviewed})`
}
