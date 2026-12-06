/**
 * Quality analytics: aggregates behind the Epic 6 charts.
 *
 * Every question becomes one AnalyticsRow. Each aggregate is a pure function
 * over rows, and the drill-down filters the same rows, so a chart's numbers
 * and the question list behind them always agree.
 *
 * Status and funnel stage are decided live with `decideQualification`, so the
 * charts work before `qualify` has stored anything. A question already stored
 * as PUBLISHED stays PUBLISHED.
 */

import {
  decideQualification,
  FactCheckStatus,
  MechanicalGateInput,
  PublicationStatus,
  ReviewSignals,
} from '../../qualification/src';
import { LengthBias, LengthPosition, measureLengthBias } from './length-bias';

export type Band = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
export const BANDS: readonly Band[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'];

/** Judged band, or UNREVIEWED when the judge hasn't seen the question yet. */
export type JudgedBand = Band | 'UNREVIEWED';

export type ScoreDimension = 'AK' | 'CL' | 'OD' | 'TS';
export const SCORE_DIMENSIONS: readonly ScoreDimension[] = ['AK', 'CL', 'OD', 'TS'];

/**
 * Where a question stopped in the qualification funnel:
 * - stage0: failed the mechanical gates
 * - review: passed Stage 0, waiting for the judge
 * - stage2: rejected by a judge hard-fail (invalid, off-topic, style)
 * - fact_check: waiting for Stage 3, or rejected by it
 * - qualified: passed every per-question stage
 */
export type FunnelStage = 'stage0' | 'review' | 'stage2' | 'fact_check' | 'qualified';
export const FUNNEL_STAGES: readonly FunnelStage[] = ['stage0', 'review', 'stage2', 'fact_check', 'qualified'];

/** Status filter values, in the words the charts use. */
export type StatusFilter = 'pending' | 'qualified' | 'rejected';

export interface AnalyticsRow {
  id: number;
  uuid: string;
  questionText: string;
  topic: string;
  targetBand: Band;
  judgedBand: JudgedBand;
  scores: Record<ScoreDimension, number> | null;
  status: PublicationStatus;
  stoppedAt: FunnelStage;
  /** Null when the options can't be measured (see measureLengthBias). */
  lengthBias: LengthBias | null;
  createdAt: Date;
}

/** A question as loaded from the database, with its latest review and qualification. */
export interface QuestionRecord extends MechanicalGateInput {
  id: number;
  uuid: string;
  topic: string;
  targetDifficultyLabel: string;
  createdAt: Date;
  reviews: Array<ReviewSignals & { difficultyLabel: string; ak: number; cl: number; od: number; ts: number }>;
  qualifications: Array<{ publicationStatus: PublicationStatus; factCheckStatus: FactCheckStatus }>;
}

const JUDGE_HARD_FAILS = new Set(['judge_invalid', 'topic_mismatch', 'style_violations']);

export function toAnalyticsRow(question: QuestionRecord): AnalyticsRow {
  const review = question.reviews[0] ?? null;
  const previous = question.qualifications[0] ?? null;
  const decision = decideQualification(question, review, previous);

  let stoppedAt: FunnelStage;
  if (!decision.stage0Passed) stoppedAt = 'stage0';
  else if (!review) stoppedAt = 'review';
  else if (decision.rejectionReasons.some((r) => JUDGE_HARD_FAILS.has(r))) stoppedAt = 'stage2';
  else if (decision.publicationStatus === 'QUALIFIED') stoppedAt = 'qualified';
  else stoppedAt = 'fact_check';

  const published = previous?.publicationStatus === 'PUBLISHED';

  return {
    id: question.id,
    uuid: question.uuid,
    questionText: question.questionText,
    topic: question.topic,
    targetBand: question.targetDifficultyLabel as Band,
    judgedBand: review ? (review.difficultyLabel as Band) : 'UNREVIEWED',
    scores: review ? { AK: review.ak, CL: review.cl, OD: review.od, TS: review.ts } : null,
    status: published ? 'PUBLISHED' : decision.publicationStatus,
    stoppedAt: published ? 'qualified' : stoppedAt,
    lengthBias: measureLengthBias(question.options, question.correctOption),
    createdAt: question.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

/** Filters shared by every aggregate and the drill-down. */
export interface AnalyticsFilters {
  /** Judged band (project rule: bucket by the judge, not the generator). */
  band?: Band;
  /**
   * The band the question was generated for. Every question has one, so use
   * it where unreviewed questions must stay in, such as the funnel.
   */
  targetBand?: Band;
  topic?: string;
  status?: StatusFilter;
  from?: Date;
  to?: Date;
}

/** Extra filters that select the questions behind one bar or cell. */
export interface DrilldownFilters extends AnalyticsFilters {
  judgedBand?: JudgedBand;
  stoppedAt?: FunnelStage;
  scoreDimension?: ScoreDimension;
  score?: number;
  /** Only questions whose correct answer gives itself away by length. */
  lengthFlagged?: boolean;
}

const STATUS_MATCH: Record<StatusFilter, readonly PublicationStatus[]> = {
  pending: ['CANDIDATE'],
  qualified: ['QUALIFIED', 'PUBLISHED'],
  rejected: ['REJECTED'],
};

export function filterRows(rows: AnalyticsRow[], f: DrilldownFilters): AnalyticsRow[] {
  return rows.filter(
    (r) =>
      (f.band === undefined || r.judgedBand === f.band) &&
      (f.topic === undefined || r.topic === f.topic) &&
      (f.status === undefined || STATUS_MATCH[f.status].includes(r.status)) &&
      (f.from === undefined || r.createdAt >= f.from) &&
      (f.to === undefined || r.createdAt <= f.to) &&
      (f.targetBand === undefined || r.targetBand === f.targetBand) &&
      (f.judgedBand === undefined || r.judgedBand === f.judgedBand) &&
      (f.stoppedAt === undefined || r.stoppedAt === f.stoppedAt) &&
      (f.scoreDimension === undefined || f.score === undefined || r.scores?.[f.scoreDimension] === f.score) &&
      (f.lengthFlagged === undefined || (r.lengthBias?.flagged ?? false) === f.lengthFlagged)
  );
}

// ---------------------------------------------------------------------------
// Aggregates
// ---------------------------------------------------------------------------

export interface BandMatrixCell {
  targetBand: Band;
  judgedBand: JudgedBand;
  count: number;
}

/** Target band × judged band, every cell included (zeros too). For QUI-42. */
export function bandMatrix(rows: AnalyticsRow[]): BandMatrixCell[] {
  const judged: JudgedBand[] = [...BANDS, 'UNREVIEWED'];
  return BANDS.flatMap((targetBand) =>
    judged.map((judgedBand) => ({
      targetBand,
      judgedBand,
      count: rows.filter((r) => r.targetBand === targetBand && r.judgedBand === judgedBand).length,
    }))
  );
}

export interface FunnelStep {
  stage: FunnelStage;
  /** Questions that reached this stage. */
  entered: number;
  /** Questions that stopped here. For `qualified`, the questions that made it. */
  stopped: number;
}

/** How many questions reach and stop at each stage. For QUI-38. */
export function funnel(rows: AnalyticsRow[]): FunnelStep[] {
  let entered = rows.length;
  return FUNNEL_STAGES.map((stage) => {
    const stopped = rows.filter((r) => r.stoppedAt === stage).length;
    const step = { stage, entered, stopped };
    entered -= stopped;
    return step;
  });
}

export interface TopicBandCell {
  topic: string;
  band: Band;
  count: number;
}

export interface TopicBandResult {
  topics: string[];
  cells: TopicBandCell[];
}

/**
 * Topic × judged band, every cell included. Unreviewed questions have no
 * judged band and are left out. For QUI-39, which requests status=qualified.
 */
export function topicBand(rows: AnalyticsRow[]): TopicBandResult {
  const reviewed = rows.filter((r) => r.judgedBand !== 'UNREVIEWED');
  const topics = [...new Set(reviewed.map((r) => r.topic))].sort((a, b) => a.localeCompare(b));
  const cells = topics.flatMap((topic) =>
    BANDS.map((band) => ({
      topic,
      band,
      count: reviewed.filter((r) => r.topic === topic && r.judgedBand === band).length,
    }))
  );
  return { topics, cells };
}

export interface ScoreBucket {
  dimension: ScoreDimension;
  score: number;
  band: Band;
  count: number;
}

/** Count of each judge score (1–5) per dimension and judged band. Reviewed questions only. */
export function judgeScores(rows: AnalyticsRow[]): ScoreBucket[] {
  const reviewed = rows.filter((r) => r.scores !== null && r.judgedBand !== 'UNREVIEWED');
  return SCORE_DIMENSIONS.flatMap((dimension) =>
    [1, 2, 3, 4, 5].flatMap((score) =>
      BANDS.map((band) => ({
        dimension,
        score,
        band,
        count: reviewed.filter((r) => r.judgedBand === band && r.scores![dimension] === score).length,
      }))
    )
  );
}

export interface DrilldownQuestion {
  id: number;
  uuid: string;
  questionText: string;
  topic: string;
  targetBand: Band;
  judgedBand: JudgedBand;
  status: PublicationStatus;
  stoppedAt: FunnelStage;
  lengthBias: LengthBias | null;
}

/** The questions behind any bar or cell. */
export function drilldown(rows: AnalyticsRow[], filters: DrilldownFilters): DrilldownQuestion[] {
  return filterRows(rows, filters).map(
    ({ id, uuid, questionText, topic, targetBand, judgedBand, status, stoppedAt, lengthBias }) => ({
      id,
      uuid,
      questionText,
      topic,
      targetBand,
      judgedBand,
      status,
      stoppedAt,
      lengthBias,
    })
  );
}

export interface LengthBiasGroup {
  /** ALL, a judged band, or UNREVIEWED. */
  group: 'ALL' | JudgedBand;
  /** Questions whose options could be measured. */
  measured: number;
  longest: number;
  middle: number;
  shortest: number;
  /** Longest and at least FLAG_RATIO times the average wrong answer. */
  flagged: number;
  /** Median of correct length / average wrong length, or null with nothing measured. */
  medianRatio: number | null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function summarise(group: LengthBiasGroup['group'], rows: AnalyticsRow[]): LengthBiasGroup {
  const measured = rows.map((r) => r.lengthBias).filter((b): b is LengthBias => b !== null);
  const count = (p: LengthPosition) => measured.filter((b) => b.position === p).length;
  return {
    group,
    measured: measured.length,
    longest: count('longest'),
    middle: count('middle'),
    shortest: count('shortest'),
    flagged: measured.filter((b) => b.flagged).length,
    medianRatio: median(measured.map((b) => b.ratio)),
  };
}

/** Answer-length bias overall and per judged band, Unreviewed last. For QUI-46. */
export function lengthBiasByBand(rows: AnalyticsRow[]): LengthBiasGroup[] {
  const groups: JudgedBand[] = [...BANDS, 'UNREVIEWED'];
  return [summarise('ALL', rows), ...groups.map((g) => summarise(g, rows.filter((r) => r.judgedBand === g)))];
}
