/**
 * Qualification decision (Stages 0–2 of the qualification funnel).
 *
 * Combines the mechanical gates (Stage 0), the latest judge review (Stage 1)
 * and the judge's own hard-fail signals (Stage 2) into one outcome per
 * question. Pure: no LLM, no database. The `qualify` command does the I/O.
 *
 * See QUALIFICATION.md for the funnel and the rules applied here.
 */

import {
  runMechanicalGates,
  MechanicalGateFailure,
  MechanicalGateFailureCode,
  MechanicalGateInput,
} from './mechanical-gates';

/** Mirrors the Prisma `PublicationStatus` enum. */
export type PublicationStatus = 'CANDIDATE' | 'QUALIFIED' | 'REJECTED' | 'PUBLISHED';

/** Mirrors the Prisma `FactCheckStatus` enum. */
export type FactCheckStatus = 'NOT_NEEDED' | 'PENDING' | 'CONFIRMED' | 'REFUTED';

export const PUBLICATION_STATUSES: readonly PublicationStatus[] = [
  'CANDIDATE',
  'QUALIFIED',
  'REJECTED',
  'PUBLISHED',
];

export type RejectionReason =
  | MechanicalGateFailureCode
  | 'judge_invalid'
  | 'topic_mismatch'
  | 'style_violations'
  | 'fact_check_confirmed';

/** The judge signals Stage 2 reads from the latest `QuestionReview`. */
export interface ReviewSignals {
  isValid: boolean;
  topicMismatch: boolean;
  styleViolations: unknown;
  factualConcerns: unknown;
}

/** The fields of a stored `QuestionQualification` that a decision produces. */
export interface QualificationOutcome {
  stage0Passed: boolean;
  stage0Failures: unknown;
  publicationStatus: PublicationStatus;
  factCheckStatus: FactCheckStatus;
  rejectionReasons: unknown;
}

export interface QualificationDecision extends QualificationOutcome {
  stage0Failures: MechanicalGateFailure[];
  rejectionReasons: RejectionReason[];
}

function hasEntries(value: unknown): boolean {
  return Array.isArray(value) && value.some((v) => typeof v === 'string' && v.trim().length > 0);
}

/**
 * Decide a question's qualification outcome.
 *
 * Rules, in order:
 * - Any Stage 0 failure or judge hard-fail rejects the question. All reasons
 *   are reported, not just the first.
 * - Not yet reviewed: stays CANDIDATE, waiting for the judge.
 * - Factual concerns: stays CANDIDATE with fact check PENDING, waiting for
 *   Stage 3, unless a Stage 3 result already exists.
 * - Otherwise QUALIFIED (per question; Stage 4 balancing happens later).
 *
 * A Stage 3 result (CONFIRMED or REFUTED) on the previous qualification is
 * carried over, so re-running never wipes it. Known limitation: if a newer
 * review raises different concerns, the old result still applies.
 */
export function decideQualification(
  question: MechanicalGateInput,
  latestReview: ReviewSignals | null,
  previous: Pick<QualificationOutcome, 'factCheckStatus'> | null
): QualificationDecision {
  const stage0 = runMechanicalGates(question);
  const reasons = new Set<RejectionReason>(stage0.failures.map((f) => f.code));

  const priorFactCheck = previous?.factCheckStatus;
  const hasFactCheckResult = priorFactCheck === 'CONFIRMED' || priorFactCheck === 'REFUTED';
  const flaggedForFacts = latestReview !== null && hasEntries(latestReview.factualConcerns);

  if (latestReview) {
    if (!latestReview.isValid) reasons.add('judge_invalid');
    if (latestReview.topicMismatch) reasons.add('topic_mismatch');
    if (hasEntries(latestReview.styleViolations)) reasons.add('style_violations');
    if (flaggedForFacts && priorFactCheck === 'CONFIRMED') reasons.add('fact_check_confirmed');
  }

  const base = {
    stage0Passed: stage0.passed,
    stage0Failures: stage0.failures,
    rejectionReasons: [...reasons],
  };

  if (reasons.size > 0) {
    // Never queue a paid fact check for a question that's already rejected.
    const factCheckStatus = hasFactCheckResult ? priorFactCheck : 'NOT_NEEDED';
    return { ...base, publicationStatus: 'REJECTED', factCheckStatus };
  }

  if (!latestReview) {
    return { ...base, publicationStatus: 'CANDIDATE', factCheckStatus: 'NOT_NEEDED' };
  }

  if (flaggedForFacts) {
    if (priorFactCheck === 'REFUTED') {
      return { ...base, publicationStatus: 'QUALIFIED', factCheckStatus: 'REFUTED' };
    }
    return { ...base, publicationStatus: 'CANDIDATE', factCheckStatus: 'PENDING' };
  }

  return { ...base, publicationStatus: 'QUALIFIED', factCheckStatus: 'NOT_NEEDED' };
}

/** JSON with object keys sorted, so jsonb round-trips compare equal. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v
  );
}

/**
 * Whether a decision matches a stored qualification. The `qualify` command
 * writes a new row only when this is false, which makes re-runs idempotent.
 */
export function isSameOutcome(decision: QualificationOutcome, stored: QualificationOutcome): boolean {
  return (
    decision.stage0Passed === stored.stage0Passed &&
    decision.publicationStatus === stored.publicationStatus &&
    decision.factCheckStatus === stored.factCheckStatus &&
    stableStringify(decision.stage0Failures) === stableStringify(stored.stage0Failures) &&
    stableStringify(decision.rejectionReasons) === stableStringify(stored.rejectionReasons)
  );
}
