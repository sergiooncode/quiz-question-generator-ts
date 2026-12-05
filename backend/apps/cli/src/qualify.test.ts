import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runQualify, formatQualifySummary } from './qualify';
import { decideQualification } from '../../../libs/qualification/src';

const goodQuestion = (id: number, overrides: Record<string, unknown> = {}) => ({
  id,
  questionText: `Question ${id}?`,
  options: ['a) w', 'b) x', 'c) y', 'd) z'],
  correctOption: 'a',
  answerExplanation: 'Because.',
  answerSources: ['source'],
  topic: 'Rivers',
  reviews: [{ isValid: true, topicMismatch: false, styleViolations: [], factualConcerns: [] }],
  qualifications: [] as unknown[],
  ...overrides,
});

/** A stored qualification equal to what the decision would produce today. */
const storedFor = (q: ReturnType<typeof goodQuestion>) =>
  JSON.parse(JSON.stringify(decideQualification(q as any, (q.reviews[0] as any) ?? null, null)));

let prisma: any;
const setQuestions = (qs: unknown[]) => prisma.question.findMany.mockResolvedValue(qs);

beforeEach(() => {
  prisma = {
    question: { findMany: vi.fn().mockResolvedValue([]) },
    questionQualification: { createMany: vi.fn().mockResolvedValue({ count: 0 }) },
  };
});

describe('runQualify', () => {
  it('loads questions with their latest review and latest qualification', async () => {
    await runQualify(prisma);
    expect(prisma.question.findMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { id: 'asc' },
      include: {
        reviews: { orderBy: { createdAt: 'desc' }, take: 1 },
        qualifications: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
  });

  it('filters by topic in the query', async () => {
    await runQualify(prisma, { topic: 'Deserts' });
    expect(prisma.question.findMany.mock.calls[0][0].where).toEqual({ topic: 'Deserts' });
  });

  it('writes one row per question that has never been qualified', async () => {
    setQuestions([goodQuestion(1), goodQuestion(2, { reviews: [] })]);
    const summary = await runQualify(prisma);
    expect(prisma.questionQualification.createMany).toHaveBeenCalledTimes(1);
    const data = prisma.questionQualification.createMany.mock.calls[0][0].data;
    expect(data).toEqual([
      expect.objectContaining({ questionId: 1, publicationStatus: 'QUALIFIED', stage0Passed: true }),
      expect.objectContaining({ questionId: 2, publicationStatus: 'CANDIDATE' }),
    ]);
    expect(summary).toMatchObject({ considered: 2, changed: 2, unchanged: 0 });
  });

  it('is idempotent: an unchanged outcome writes nothing', async () => {
    const q = goodQuestion(1);
    setQuestions([{ ...q, qualifications: [storedFor(q)] }]);
    const summary = await runQualify(prisma);
    expect(prisma.questionQualification.createMany).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ changed: 0, unchanged: 1 });
    expect(summary.byStatus.QUALIFIED).toBe(1);
  });

  it('writes a new row when the outcome changed', async () => {
    const q = goodQuestion(1);
    const stale = { ...storedFor(q), publicationStatus: 'CANDIDATE' };
    setQuestions([{ ...q, qualifications: [stale] }]);
    const summary = await runQualify(prisma);
    expect(prisma.questionQualification.createMany).toHaveBeenCalledTimes(1);
    expect(summary.changed).toBe(1);
  });

  it('never touches PUBLISHED questions', async () => {
    const q = goodQuestion(1, { answerSources: [] }); // would now be rejected
    setQuestions([{ ...q, qualifications: [{ ...storedFor(q), publicationStatus: 'PUBLISHED' }] }]);
    const summary = await runQualify(prisma);
    expect(prisma.questionQualification.createMany).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ considered: 1, skippedPublished: 1, changed: 0 });
    expect(summary.byStatus.PUBLISHED).toBe(1);
  });

  it('passes the previous fact-check result into the decision', async () => {
    const q = goodQuestion(1, {
      reviews: [{ isValid: true, topicMismatch: false, styleViolations: [], factualConcerns: ['dubious'] }],
    });
    const previous = { ...storedFor(q), factCheckStatus: 'REFUTED', publicationStatus: 'CANDIDATE' };
    setQuestions([{ ...q, qualifications: [previous] }]);
    await runQualify(prisma);
    const [row] = prisma.questionQualification.createMany.mock.calls[0][0].data;
    expect(row).toMatchObject({ publicationStatus: 'QUALIFIED', factCheckStatus: 'REFUTED' });
  });

  describe('--dry-run', () => {
    it('writes nothing but reports what would change', async () => {
      setQuestions([goodQuestion(1), goodQuestion(2)]);
      const summary = await runQualify(prisma, { dryRun: true });
      expect(prisma.questionQualification.createMany).not.toHaveBeenCalled();
      expect(summary).toMatchObject({ dryRun: true, changed: 2 });
    });
  });

  describe('--status', () => {
    const qualified = goodQuestion(1);
    const rejected = goodQuestion(2, { answerSources: [] });
    const fresh = goodQuestion(3);

    beforeEach(() => {
      setQuestions([
        { ...qualified, qualifications: [storedFor(qualified)] },
        { ...rejected, qualifications: [storedFor(rejected)] },
        fresh,
      ]);
    });

    it('only considers questions whose current status matches', async () => {
      const summary = await runQualify(prisma, { status: 'REJECTED' });
      expect(summary.considered).toBe(1);
      expect(summary.byStatus.REJECTED).toBe(1);
    });

    it('treats never-qualified questions as CANDIDATE', async () => {
      const summary = await runQualify(prisma, { status: 'CANDIDATE' });
      expect(summary.considered).toBe(1);
      expect(prisma.questionQualification.createMany.mock.calls[0][0].data).toEqual([
        expect.objectContaining({ questionId: 3 }),
      ]);
    });

    it('accepts lowercase', async () => {
      expect((await runQualify(prisma, { status: 'qualified' })).considered).toBe(1);
    });

    it('rejects an unknown status before querying', async () => {
      await expect(runQualify(prisma, { status: 'DONE' })).rejects.toThrow(/Invalid --status "DONE"/);
      expect(prisma.question.findMany).not.toHaveBeenCalled();
    });
  });

  it('counts outcomes and ranks rejection reasons', async () => {
    setQuestions([
      goodQuestion(1),
      goodQuestion(2, { answerSources: [] }),
      goodQuestion(3, { answerSources: [], answerExplanation: null }),
      goodQuestion(4, {
        reviews: [{ isValid: false, topicMismatch: false, styleViolations: [], factualConcerns: [] }],
      }),
      goodQuestion(5, { reviews: [] }),
    ]);
    const summary = await runQualify(prisma);
    expect(summary.byStatus).toEqual({ CANDIDATE: 1, QUALIFIED: 1, REJECTED: 3, PUBLISHED: 0 });
    expect(summary.topReasons).toEqual([
      ['missing_sources', 2],
      ['judge_invalid', 1],
      ['missing_explanation', 1],
    ]);
  });
});

describe('formatQualifySummary', () => {
  const base = {
    dryRun: false,
    considered: 5,
    changed: 3,
    unchanged: 2,
    skippedPublished: 0,
    byStatus: { CANDIDATE: 1, QUALIFIED: 1, REJECTED: 3, PUBLISHED: 0 },
    topReasons: [['missing_sources', 2]] as Array<[string, number]>,
  };

  it('prints counts, outcomes and reasons', () => {
    const text = formatQualifySummary(base);
    expect(text).toContain('Qualification complete.');
    expect(text).toContain('Written: 3  Unchanged: 2  Skipped (published): 0');
    expect(text).toMatch(/REJECTED\s+3/);
    expect(text).toMatch(/missing_sources\s+2/);
  });

  it('says nothing was written in a dry run', () => {
    const text = formatQualifySummary({ ...base, dryRun: true });
    expect(text).toContain('Dry run: nothing was written.');
    expect(text).toContain('Would write: 3');
  });

  it('omits the reasons section when there are none', () => {
    expect(formatQualifySummary({ ...base, topReasons: [] })).not.toContain('Top rejection reasons');
  });
});
