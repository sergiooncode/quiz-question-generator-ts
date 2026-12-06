/**
 * Client for the quality analytics API (/api/analytics). Response shapes
 * mirror backend/libs/analytics/src/quality-analytics.ts.
 */

export type Band = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT'
export type JudgedBand = Band | 'UNREVIEWED'
export type FunnelStage = 'stage0' | 'review' | 'stage2' | 'fact_check' | 'qualified'
export type PublicationStatus = 'CANDIDATE' | 'QUALIFIED' | 'REJECTED' | 'PUBLISHED'

export const BANDS: readonly Band[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT']

export interface BandMatrixCell {
  targetBand: Band
  judgedBand: JudgedBand
  count: number
}

export interface LengthBias {
  position: 'longest' | 'middle' | 'shortest'
  /** Correct answer length / average wrong answer length. */
  ratio: number
  flagged: boolean
}

export interface LengthBiasGroup {
  group: 'ALL' | JudgedBand
  measured: number
  longest: number
  middle: number
  shortest: number
  flagged: number
  medianRatio: number | null
}

export interface DrilldownQuestion {
  id: number
  uuid: string
  questionText: string
  topic: string
  targetBand: Band
  judgedBand: JudgedBand
  status: PublicationStatus
  stoppedAt: FunnelStage
  lengthBias: LengthBias | null
}

export interface FunnelStep {
  stage: FunnelStage
  /** Questions that reached this stage. */
  entered: number
  /** Questions that stopped here. For `qualified`, the questions that made it. */
  stopped: number
}

export interface TopicBandCell {
  topic: string
  band: Band
  count: number
}

export interface TopicBandResult {
  topics: string[]
  cells: TopicBandCell[]
}

/** Query parameters accepted by the drill-down endpoint. */
export type DrilldownQuery = Partial<{
  band: Band
  topic: string
  status: 'pending' | 'qualified' | 'rejected'
  targetBand: Band
  judgedBand: JudgedBand
  stoppedAt: FunnelStage
  lengthFlagged: boolean
}>

async function get<T>(path: string, query: Record<string, string | boolean | undefined> = {}): Promise<T> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  const qs = params.toString()
  const res = await fetch(qs ? `${path}?${qs}` : path)
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `Request failed: ${res.status}`)
  }
  return (await res.json()).data as T
}

export function fetchBandMatrix(): Promise<BandMatrixCell[]> {
  return get('/api/analytics/band-matrix')
}

export function fetchFunnel(query: { targetBand?: Band } = {}): Promise<FunnelStep[]> {
  return get('/api/analytics/funnel', query)
}

export function fetchTopicBand(query: { status?: 'pending' | 'qualified' | 'rejected' } = {}): Promise<TopicBandResult> {
  return get('/api/analytics/topic-band', query)
}

export function fetchLengthBias(): Promise<LengthBiasGroup[]> {
  return get('/api/analytics/length-bias')
}

export function fetchDrilldown(query: DrilldownQuery): Promise<DrilldownQuestion[]> {
  return get('/api/analytics/questions', query)
}
