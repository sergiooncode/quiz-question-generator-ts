import { describe, it, expect } from 'vitest';
import { decideQualification, isSameOutcome, ReviewSignals, FactCheckStatus } from './qualification-decision';
import type { MechanicalGateInput } from './mechanical-gates';

const question = (overrides: Partial<MechanicalGateInput> = {}): MechanicalGateInput => ({
  questionText: 'What is the capital of France?',
  options: ['a) Paris', 'b) Lyon', 'c) Nice', 'd) Lille'],
  correctOption: 'a',
  answerExplanation: 'Paris is the capital of France.',
  answerSources: ['https://example.com/france'],
  ...overrides,
});

const review = (overrides: Partial<ReviewSignals> = {}): ReviewSignals => ({
  isValid: true,
  topicMismatch: false,
  styleViolations: [],
  factualConcerns: [],
  ...overrides,
});

const prior = (factCheckStatus: FactCheckStatus) => ({ factCheckStatus });

describe('decideQualification', () => {
  it('qualifies a clean, reviewed question', () => {
    expect(decideQualification(question(), review(), null)).toEqual({
      stage0Passed: true,
      stage0Failures: [],
      publicationStatus: 'QUALIFIED',
      factCheckStatus: 'NOT_NEEDED',
      rejectionReasons: [],
    });
  });

  it('keeps an unreviewed question as CANDIDATE', () => {
    const d = decideQualification(question(), null, null);
    expect(d.publicationStatus).toBe('CANDIDATE');
    expect(d.factCheckStatus).toBe('NOT_NEEDED');
    expect(d.rejectionReasons).toEqual([]);
  });

  describe('Stage 0', () => {
    it('rejects with the gate failure codes as reasons', () => {
      const d = decideQualification(question({ answerExplanation: null, answerSources: [] }), review(), null);
      expect(d.publicationStatus).toBe('REJECTED');
      expect(d.stage0Passed).toBe(false);
      expect(d.stage0Failures.map((f) => f.code)).toEqual(['missing_explanation', 'missing_sources']);
      expect(d.rejectionReasons).toEqual(['missing_explanation', 'missing_sources']);
    });

    it('rejects even without a review', () => {
      const d = decideQualification(question({ answerExplanation: '' }), null, null);
      expect(d.publicationStatus).toBe('REJECTED');
      expect(d.rejectionReasons).toEqual(['missing_explanation']);
    });
  });

  describe('Stage 2 hard-fails', () => {
    it.each([
      [{ isValid: false }, 'judge_invalid'],
      [{ topicMismatch: true }, 'topic_mismatch'],
      [{ styleViolations: ['uses "which of the following"'] }, 'style_violations'],
    ] as const)('rejects %j with %s', (signals, reason) => {
      const d = decideQualification(question(), review(signals), null);
      expect(d.publicationStatus).toBe('REJECTED');
      expect(d.rejectionReasons).toEqual([reason]);
      expect(d.factCheckStatus).toBe('NOT_NEEDED');
    });

    it('ignores empty or blank style violation entries', () => {
      expect(decideQualification(question(), review({ styleViolations: ['', '  '] }), null).publicationStatus).toBe(
        'QUALIFIED'
      );
    });

    it('treats non-array signal values as empty', () => {
      const d = decideQualification(question(), review({ styleViolations: 'oops', factualConcerns: null }), null);
      expect(d.publicationStatus).toBe('QUALIFIED');
    });

    it('reports every reason, Stage 0 first', () => {
      const d = decideQualification(
        question({ answerSources: [] }),
        review({ isValid: false, topicMismatch: true, styleViolations: ['x'] }),
        null
      );
      expect(d.rejectionReasons).toEqual(['missing_sources', 'judge_invalid', 'topic_mismatch', 'style_violations']);
    });
  });

  describe('factual concerns (Stage 3 routing)', () => {
    const flagged = review({ factualConcerns: ['Lyon was never the capital'] });

    it('holds the question as CANDIDATE with fact check PENDING', () => {
      const d = decideQualification(question(), flagged, null);
      expect(d.publicationStatus).toBe('CANDIDATE');
      expect(d.factCheckStatus).toBe('PENDING');
      expect(d.rejectionReasons).toEqual([]);
    });

    it('stays PENDING when the previous fact check was also PENDING', () => {
      expect(decideQualification(question(), flagged, prior('PENDING')).factCheckStatus).toBe('PENDING');
    });

    it('qualifies when Stage 3 already refuted the concern', () => {
      const d = decideQualification(question(), flagged, prior('REFUTED'));
      expect(d.publicationStatus).toBe('QUALIFIED');
      expect(d.factCheckStatus).toBe('REFUTED');
    });

    it('rejects when Stage 3 already confirmed the concern', () => {
      const d = decideQualification(question(), flagged, prior('CONFIRMED'));
      expect(d.publicationStatus).toBe('REJECTED');
      expect(d.factCheckStatus).toBe('CONFIRMED');
      expect(d.rejectionReasons).toEqual(['fact_check_confirmed']);
    });

    it('does not queue a fact check for a question rejected for other reasons', () => {
      const d = decideQualification(question(), review({ isValid: false, factualConcerns: ['x'] }), null);
      expect(d.publicationStatus).toBe('REJECTED');
      expect(d.factCheckStatus).toBe('NOT_NEEDED');
    });

    it('keeps an existing Stage 3 result on a rejected question', () => {
      const d = decideQualification(question(), review({ topicMismatch: true, factualConcerns: ['x'] }), prior('REFUTED'));
      expect(d.publicationStatus).toBe('REJECTED');
      expect(d.factCheckStatus).toBe('REFUTED');
    });

    it('ignores a previous CONFIRMED result once the review no longer raises concerns', () => {
      const d = decideQualification(question(), review(), prior('CONFIRMED'));
      expect(d.publicationStatus).toBe('QUALIFIED');
      expect(d.rejectionReasons).toEqual([]);
    });
  });
});

describe('isSameOutcome', () => {
  const decision = decideQualification(question({ answerSources: [] }), review(), null);
  const stored = () => JSON.parse(JSON.stringify(decision));

  it('matches an identical stored outcome', () => {
    expect(isSameOutcome(decision, stored())).toBe(true);
  });

  it('matches regardless of object key order (jsonb round-trip)', () => {
    const s = stored();
    s.stage0Failures = s.stage0Failures.map((f: { code: string; detail: string }) => ({ detail: f.detail, code: f.code }));
    expect(isSameOutcome(decision, s)).toBe(true);
  });

  it.each([
    ['stage0Passed', true],
    ['publicationStatus', 'QUALIFIED'],
    ['factCheckStatus', 'PENDING'],
    ['stage0Failures', []],
    ['rejectionReasons', ['judge_invalid']],
  ])('differs when %s changes', (field, value) => {
    expect(isSameOutcome(decision, { ...stored(), [field]: value })).toBe(false);
  });

  it('treats reason order as significant', () => {
    const a = decideQualification(question({ answerSources: [], answerExplanation: null }), review(), null);
    const reversed = { ...JSON.parse(JSON.stringify(a)), rejectionReasons: [...a.rejectionReasons].reverse() };
    expect(isSameOutcome(a, reversed)).toBe(false);
  });
});
