import { describe, it, expect, vi, beforeEach } from 'vitest';

const { prisma } = vi.hoisted(() => ({ prisma: { question: { findMany: vi.fn() } } }));
vi.mock('../../../../libs/db/src', () => ({ prisma }));

import {
  getBandMatrix,
  getDrilldown,
  getFunnel,
  getJudgeScores,
  getLengthBias,
  getTopicBand,
} from './analytics.controller';

const question = (id: number, overrides: Record<string, unknown> = {}) => ({
  id,
  uuid: `u-${id}`,
  questionText: `Question ${id}?`,
  options: ['a) w', 'b) x', 'c) y', 'd) z'],
  correctOption: 'a',
  answerExplanation: 'Because.',
  answerSources: ['source'],
  topic: 'Rivers',
  targetDifficultyLabel: 'EXPERT',
  createdAt: new Date('2026-07-01'),
  reviews: [
    { isValid: true, topicMismatch: false, styleViolations: [], factualConcerns: [], difficultyLabel: 'EXPERT', ak: 4, cl: 4, od: 4, ts: 4 },
  ],
  qualifications: [],
  ...overrides,
});

/** Minimal Koa context: ctx.throw raises an error carrying the status, like Koa. */
const ctx = (query: Record<string, string> = {}): any => ({
  query,
  throw(status: number, message: string) {
    throw Object.assign(new Error(message), { status });
  },
});

beforeEach(() => {
  prisma.question.findMany.mockReset();
  prisma.question.findMany.mockResolvedValue([
    question(1),
    question(2, { answerSources: [] }),
    question(3, { reviews: [], topic: 'Deserts' }),
  ]);
});

describe('analytics query', () => {
  it('loads questions with their latest review and qualification', async () => {
    await getFunnel(ctx());
    expect(prisma.question.findMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { id: 'asc' },
      include: {
        reviews: { orderBy: { createdAt: 'desc' }, take: 1 },
        qualifications: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
  });

  it('pushes topic and date range into the database query', async () => {
    await getFunnel(ctx({ topic: 'Rivers', from: '2026-01-01', to: '2026-12-31' }));
    expect(prisma.question.findMany.mock.calls[0][0].where).toEqual({
      topic: 'Rivers',
      createdAt: { gte: new Date('2026-01-01'), lte: new Date('2026-12-31') },
    });
  });
});

describe('aggregate endpoints', () => {
  it('funnel', async () => {
    const c = ctx();
    await getFunnel(c);
    expect(c.body.data.map((s: any) => [s.stage, s.stopped])).toEqual([
      ['stage0', 1],
      ['review', 1],
      ['stage2', 0],
      ['fact_check', 0],
      ['qualified', 1],
    ]);
  });

  it('funnel split by target band keeps unreviewed questions', async () => {
    prisma.question.findMany.mockResolvedValue([
      question(1),
      question(2, { reviews: [], targetDifficultyLabel: 'BEGINNER' }),
      question(3, { answerSources: [], reviews: [], targetDifficultyLabel: 'BEGINNER' }),
    ]);
    const c = ctx({ targetBand: 'BEGINNER' });
    await getFunnel(c);
    expect(c.body.data.map((s: any) => [s.stage, s.entered, s.stopped])).toEqual([
      ['stage0', 2, 1],
      ['review', 1, 1],
      ['stage2', 0, 0],
      ['fact_check', 0, 0],
      ['qualified', 0, 0],
    ]);
  });

  it('band matrix', async () => {
    const c = ctx();
    await getBandMatrix(c);
    const count = (t: string, j: string) =>
      c.body.data.find((x: any) => x.targetBand === t && x.judgedBand === j).count;
    expect(count('EXPERT', 'EXPERT')).toBe(2);
    expect(count('EXPERT', 'UNREVIEWED')).toBe(1);
  });

  it('topic × band applies the status filter', async () => {
    const c = ctx({ status: 'qualified' });
    await getTopicBand(c);
    expect(c.body.data.topics).toEqual(['Rivers']);
    expect(c.body.data.cells.find((x: any) => x.band === 'EXPERT').count).toBe(1);
  });

  it('judge scores', async () => {
    const c = ctx({ band: 'EXPERT' });
    await getJudgeScores(c);
    const ak4 = c.body.data.find((x: any) => x.dimension === 'AK' && x.score === 4 && x.band === 'EXPERT');
    expect(ak4.count).toBe(2);
  });
});

describe('length bias', () => {
  it('summarises overall and per judged band', async () => {
    prisma.question.findMany.mockResolvedValue([
      question(1, { options: ['a) The Amazon River', 'b) Nile', 'c) Congo', 'd) Niger'] }),
      question(2),
    ]);
    const c = ctx();
    await getLengthBias(c);
    expect(c.body.data[0]).toMatchObject({ group: 'ALL', measured: 2, longest: 1, flagged: 1 });
    expect(c.body.data.find((g: any) => g.group === 'EXPERT')).toMatchObject({ measured: 2, flagged: 1 });
  });

  it('drills down to flagged questions in a band', async () => {
    prisma.question.findMany.mockResolvedValue([
      question(1, { options: ['a) The Amazon River', 'b) Nile', 'c) Congo', 'd) Niger'] }),
      question(2),
    ]);
    const c = ctx({ lengthFlagged: 'true', judgedBand: 'EXPERT' });
    await getDrilldown(c);
    expect(c.body.data.map((q: any) => q.uuid)).toEqual(['u-1']);
    expect(c.body.data[0].lengthBias).toMatchObject({ position: 'longest', flagged: true });
  });

  it('rejects a non-boolean lengthFlagged', async () => {
    await expect(getDrilldown(ctx({ lengthFlagged: 'yes' }))).rejects.toMatchObject({ status: 400 });
  });
});

describe('drill-down', () => {
  it('returns the questions behind a cell', async () => {
    const c = ctx({ targetBand: 'EXPERT', judgedBand: 'UNREVIEWED' });
    await getDrilldown(c);
    expect(c.body.data.map((q: any) => q.uuid)).toEqual(['u-3']);
  });

  it('filters by funnel stage', async () => {
    const c = ctx({ stoppedAt: 'stage0' });
    await getDrilldown(c);
    expect(c.body.data.map((q: any) => q.uuid)).toEqual(['u-2']);
  });

  it('filters by score', async () => {
    const c = ctx({ scoreDimension: 'AK', score: '4' });
    await getDrilldown(c);
    expect(c.body.data.map((q: any) => q.uuid)).toEqual(['u-1', 'u-2']);
  });
});

describe('validation', () => {
  it.each([
    [{ status: 'bogus' }, /status/],
    [{ band: 'HARD' }, /band/],
    [{ targetBand: 'HARD' }, /targetBand/],
    [{ from: 'not-a-date' }, /from/],
  ])('rejects %j with a 400', async (query, message) => {
    await expect(getFunnel(ctx(query))).rejects.toMatchObject({ status: 400, message: expect.stringMatching(message) });
    expect(prisma.question.findMany).not.toHaveBeenCalled();
  });

  it.each([
    [{ stoppedAt: 'nowhere' }],
    [{ score: '6', scoreDimension: 'AK' }],
    [{ score: '3' }],
    [{ scoreDimension: 'AK' }],
  ])('rejects drill-down query %j with a 400', async (query) => {
    await expect(getDrilldown(ctx(query))).rejects.toMatchObject({ status: 400 });
  });
});
