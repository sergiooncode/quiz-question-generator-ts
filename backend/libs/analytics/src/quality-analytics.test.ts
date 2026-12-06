import { describe, it, expect } from 'vitest';
import {
  AnalyticsRow,
  lengthBiasByBand,
  QuestionRecord,
  bandMatrix,
  drilldown,
  filterRows,
  funnel,
  judgeScores,
  toAnalyticsRow,
  topicBand,
} from './quality-analytics';

type Review = QuestionRecord['reviews'][number];

const review = (overrides: Partial<Review> = {}): Review => ({
  isValid: true,
  topicMismatch: false,
  styleViolations: [],
  factualConcerns: [],
  difficultyLabel: 'EXPERT',
  ak: 4,
  cl: 3,
  od: 5,
  ts: 2,
  ...overrides,
});

const record = (overrides: Partial<QuestionRecord> = {}): QuestionRecord => ({
  id: 1,
  uuid: 'u-1',
  questionText: 'What is the capital of France?',
  options: ['a) Paris', 'b) Lyon', 'c) Nice', 'd) Lille'],
  correctOption: 'a',
  answerExplanation: 'Because.',
  answerSources: ['source'],
  topic: 'Capitals',
  targetDifficultyLabel: 'EXPERT',
  createdAt: new Date('2026-07-01T00:00:00Z'),
  reviews: [review()],
  qualifications: [],
  ...overrides,
});

const row = (overrides: Partial<AnalyticsRow> = {}): AnalyticsRow => ({
  id: 1,
  uuid: 'u-1',
  questionText: 'Q?',
  topic: 'Capitals',
  targetBand: 'EXPERT',
  judgedBand: 'EXPERT',
  scores: { AK: 4, CL: 3, OD: 5, TS: 2 },
  status: 'QUALIFIED',
  stoppedAt: 'qualified',
  lengthBias: null,
  createdAt: new Date('2026-07-01T00:00:00Z'),
  ...overrides,
});

describe('toAnalyticsRow', () => {
  it('maps a clean reviewed question to a qualified row', () => {
    expect(toAnalyticsRow(record())).toEqual({
      id: 1,
      uuid: 'u-1',
      questionText: 'What is the capital of France?',
      topic: 'Capitals',
      targetBand: 'EXPERT',
      judgedBand: 'EXPERT',
      scores: { AK: 4, CL: 3, OD: 5, TS: 2 },
      status: 'QUALIFIED',
      stoppedAt: 'qualified',
      // "Paris" vs Lyon, Nice, Lille: 5 / (4+4+5)/3
      lengthBias: { position: 'middle', ratio: 5 / (13 / 3), flagged: false },
      createdAt: new Date('2026-07-01T00:00:00Z'),
    });
  });

  it('marks an unreviewed question as UNREVIEWED with no scores, stopped at review', () => {
    const r = toAnalyticsRow(record({ reviews: [] }));
    expect(r).toMatchObject({ judgedBand: 'UNREVIEWED', scores: null, status: 'CANDIDATE', stoppedAt: 'review' });
  });

  it('stops at stage0 when the gates fail, even if reviewed and otherwise rejected', () => {
    const r = toAnalyticsRow(record({ answerSources: [], reviews: [review({ isValid: false })] }));
    expect(r).toMatchObject({ status: 'REJECTED', stoppedAt: 'stage0' });
  });

  it.each([{ isValid: false }, { topicMismatch: true }, { styleViolations: ['x'] }])(
    'stops at stage2 for a judge hard-fail %j',
    (signals) => {
      expect(toAnalyticsRow(record({ reviews: [review(signals)] }))).toMatchObject({
        status: 'REJECTED',
        stoppedAt: 'stage2',
      });
    }
  );

  it('stops at fact_check while a fact check is pending', () => {
    const r = toAnalyticsRow(record({ reviews: [review({ factualConcerns: ['dubious'] })] }));
    expect(r).toMatchObject({ status: 'CANDIDATE', stoppedAt: 'fact_check' });
  });

  it('stops at fact_check when Stage 3 confirmed the concern', () => {
    const r = toAnalyticsRow(
      record({
        reviews: [review({ factualConcerns: ['dubious'] })],
        qualifications: [{ publicationStatus: 'CANDIDATE', factCheckStatus: 'CONFIRMED' }],
      })
    );
    expect(r).toMatchObject({ status: 'REJECTED', stoppedAt: 'fact_check' });
  });

  it('keeps a PUBLISHED question published, whatever the live decision says', () => {
    const r = toAnalyticsRow(
      record({ answerSources: [], qualifications: [{ publicationStatus: 'PUBLISHED', factCheckStatus: 'NOT_NEEDED' }] })
    );
    expect(r).toMatchObject({ status: 'PUBLISHED', stoppedAt: 'qualified' });
  });

  it('uses the judged band from the review, not the target', () => {
    const r = toAnalyticsRow(record({ targetDifficultyLabel: 'BEGINNER', reviews: [review({ difficultyLabel: 'ADVANCED' })] }));
    expect(r).toMatchObject({ targetBand: 'BEGINNER', judgedBand: 'ADVANCED' });
  });
});

describe('filterRows', () => {
  const rows = [
    row({ id: 1, judgedBand: 'EXPERT', topic: 'Rivers', status: 'QUALIFIED', createdAt: new Date('2026-01-10') }),
    row({ id: 2, judgedBand: 'ADVANCED', topic: 'Deserts', status: 'REJECTED', stoppedAt: 'stage2', createdAt: new Date('2026-03-10') }),
    row({ id: 3, judgedBand: 'UNREVIEWED', targetBand: 'BEGINNER', scores: null, status: 'CANDIDATE', stoppedAt: 'review', createdAt: new Date('2026-05-10') }),
    row({ id: 4, judgedBand: 'EXPERT', status: 'PUBLISHED', createdAt: new Date('2026-07-10') }),
  ];
  const ids = (f: Parameters<typeof filterRows>[1]) => filterRows(rows, f).map((r) => r.id);

  it('returns everything with no filters', () => {
    expect(ids({})).toEqual([1, 2, 3, 4]);
  });

  it('filters by judged band', () => {
    expect(ids({ band: 'EXPERT' })).toEqual([1, 4]);
  });

  it('filters by topic', () => {
    expect(ids({ topic: 'Deserts' })).toEqual([2]);
  });

  it.each([
    ['pending', [3]],
    ['qualified', [1, 4]],
    ['rejected', [2]],
  ] as const)('maps status %s', (status, expected) => {
    expect(ids({ status })).toEqual(expected);
  });

  it('filters by an inclusive date range', () => {
    expect(ids({ from: new Date('2026-03-10'), to: new Date('2026-05-10') })).toEqual([2, 3]);
  });

  it('filters by target band, judged band and funnel stage', () => {
    expect(ids({ targetBand: 'BEGINNER' })).toEqual([3]);
    expect(ids({ judgedBand: 'UNREVIEWED' })).toEqual([3]);
    expect(ids({ stoppedAt: 'stage2' })).toEqual([2]);
  });

  it('filters by a judge score, skipping unreviewed questions', () => {
    expect(ids({ scoreDimension: 'OD', score: 5 })).toEqual([1, 2, 4]);
    expect(ids({ scoreDimension: 'OD', score: 1 })).toEqual([]);
  });

  it('ignores a score dimension given without a score', () => {
    expect(ids({ scoreDimension: 'OD' })).toEqual([1, 2, 3, 4]);
  });
});

describe('bandMatrix', () => {
  it('returns all 20 cells, zeros included, with counts', () => {
    const cells = bandMatrix([
      row({ targetBand: 'EXPERT', judgedBand: 'ADVANCED' }),
      row({ targetBand: 'EXPERT', judgedBand: 'ADVANCED' }),
      row({ targetBand: 'BEGINNER', judgedBand: 'UNREVIEWED' }),
    ]);
    expect(cells).toHaveLength(20);
    const count = (t: string, j: string) => cells.find((c) => c.targetBand === t && c.judgedBand === j)!.count;
    expect(count('EXPERT', 'ADVANCED')).toBe(2);
    expect(count('BEGINNER', 'UNREVIEWED')).toBe(1);
    expect(count('BEGINNER', 'BEGINNER')).toBe(0);
    expect(cells[0]).toEqual({ targetBand: 'BEGINNER', judgedBand: 'BEGINNER', count: 0 });
  });
});

describe('funnel', () => {
  it('counts entered and stopped per stage, in order', () => {
    const rows = [
      ...Array.from({ length: 3 }, () => row({ stoppedAt: 'stage0' })),
      row({ stoppedAt: 'review' }),
      row({ stoppedAt: 'stage2' }),
      row({ stoppedAt: 'fact_check' }),
      ...Array.from({ length: 4 }, () => row({ stoppedAt: 'qualified' })),
    ];
    expect(funnel(rows)).toEqual([
      { stage: 'stage0', entered: 10, stopped: 3 },
      { stage: 'review', entered: 7, stopped: 1 },
      { stage: 'stage2', entered: 6, stopped: 1 },
      { stage: 'fact_check', entered: 5, stopped: 1 },
      { stage: 'qualified', entered: 4, stopped: 4 },
    ]);
  });

  it('handles an empty bank', () => {
    expect(funnel([]).every((s) => s.entered === 0 && s.stopped === 0)).toBe(true);
  });
});

describe('topicBand', () => {
  it('lists reviewed topics alphabetically with a cell per band', () => {
    const result = topicBand([
      row({ topic: 'Rivers', judgedBand: 'EXPERT' }),
      row({ topic: 'Rivers', judgedBand: 'EXPERT' }),
      row({ topic: 'Deserts', judgedBand: 'BEGINNER' }),
      row({ topic: 'Oceans', judgedBand: 'UNREVIEWED', scores: null }),
    ]);
    expect(result.topics).toEqual(['Deserts', 'Rivers']);
    expect(result.cells).toHaveLength(8);
    expect(result.cells.find((c) => c.topic === 'Rivers' && c.band === 'EXPERT')!.count).toBe(2);
    expect(result.cells.find((c) => c.topic === 'Deserts' && c.band === 'EXPERT')!.count).toBe(0);
  });
});

describe('judgeScores', () => {
  it('buckets each dimension score by judged band, reviewed questions only', () => {
    const buckets = judgeScores([
      row({ judgedBand: 'EXPERT', scores: { AK: 5, CL: 5, OD: 5, TS: 5 } }),
      row({ judgedBand: 'EXPERT', scores: { AK: 5, CL: 4, OD: 3, TS: 2 } }),
      row({ judgedBand: 'UNREVIEWED', scores: null }),
    ]);
    expect(buckets).toHaveLength(4 * 5 * 4);
    const count = (d: string, s: number, b: string) =>
      buckets.find((x) => x.dimension === d && x.score === s && x.band === b)!.count;
    expect(count('AK', 5, 'EXPERT')).toBe(2);
    expect(count('CL', 4, 'EXPERT')).toBe(1);
    expect(count('TS', 2, 'EXPERT')).toBe(1);
    expect(count('AK', 5, 'BEGINNER')).toBe(0);
  });
});

describe('drilldown', () => {
  it('returns list fields for the matching rows only', () => {
    const result = drilldown(
      [row({ id: 1, stoppedAt: 'stage0', status: 'REJECTED' }), row({ id: 2 })],
      { stoppedAt: 'stage0' }
    );
    expect(result).toEqual([
      {
        id: 1,
        uuid: 'u-1',
        questionText: 'Q?',
        topic: 'Capitals',
        targetBand: 'EXPERT',
        judgedBand: 'EXPERT',
        status: 'REJECTED',
        stoppedAt: 'stage0',
        lengthBias: null,
      },
    ]);
  });
});

describe('lengthFlagged filter', () => {
  const flagged = { position: 'longest' as const, ratio: 2, flagged: true };
  const plain = { position: 'middle' as const, ratio: 1, flagged: false };
  const rows = [row({ id: 1, lengthBias: flagged }), row({ id: 2, lengthBias: plain }), row({ id: 3, lengthBias: null })];

  it('keeps only flagged questions when true, and the rest when false', () => {
    expect(filterRows(rows, { lengthFlagged: true }).map((r) => r.id)).toEqual([1]);
    expect(filterRows(rows, { lengthFlagged: false }).map((r) => r.id)).toEqual([2, 3]);
  });
});

describe('lengthBiasByBand', () => {
  const lb = (position: 'longest' | 'middle' | 'shortest', ratio: number) => ({
    position,
    ratio,
    flagged: position === 'longest' && ratio >= 1.5,
  });

  const groups = lengthBiasByBand([
    row({ judgedBand: 'EXPERT', lengthBias: lb('longest', 2) }),
    row({ judgedBand: 'EXPERT', lengthBias: lb('longest', 1.2) }),
    row({ judgedBand: 'EXPERT', lengthBias: lb('shortest', 0.5) }),
    row({ judgedBand: 'ADVANCED', lengthBias: lb('middle', 1) }),
    row({ judgedBand: 'UNREVIEWED', scores: null, lengthBias: lb('longest', 3) }),
    row({ judgedBand: 'EXPERT', lengthBias: null }),
  ]);
  const group = (g: string) => groups.find((x) => x.group === g)!;

  it('returns ALL first, then each band, then Unreviewed', () => {
    expect(groups.map((g) => g.group)).toEqual(['ALL', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT', 'UNREVIEWED']);
  });

  it('counts positions and flags over measurable questions only', () => {
    expect(group('ALL')).toEqual({ group: 'ALL', measured: 5, longest: 3, middle: 1, shortest: 1, flagged: 2, medianRatio: 1.2 });
    expect(group('EXPERT')).toMatchObject({ measured: 3, longest: 2, shortest: 1, flagged: 1, medianRatio: 1.2 });
    expect(group('UNREVIEWED')).toMatchObject({ measured: 1, flagged: 1, medianRatio: 3 });
  });

  it('takes the mean of the two middle values for an even count', () => {
    const g = lengthBiasByBand([row({ lengthBias: lb('middle', 1) }), row({ lengthBias: lb('longest', 2) })])[0];
    expect(g.medianRatio).toBe(1.5);
  });

  it('reports a null median for an empty group', () => {
    expect(group('BEGINNER')).toEqual({
      group: 'BEGINNER', measured: 0, longest: 0, middle: 0, shortest: 0, flagged: 0, medianRatio: null,
    });
  });
});
