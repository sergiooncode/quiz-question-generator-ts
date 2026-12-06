import { Context } from 'koa';
import { z } from 'zod';
import { prisma } from '../../../../libs/db/src';
import {
  AnalyticsRow,
  BANDS,
  FUNNEL_STAGES,
  QuestionRecord,
  SCORE_DIMENSIONS,
  bandMatrix,
  drilldown,
  filterRows,
  funnel,
  judgeScores,
  lengthBiasByBand,
  toAnalyticsRow,
  topicBand,
} from '../../../../libs/analytics/src';

const band = z.enum(BANDS as [string, ...string[]]);

const filtersSchema = z.object({
  band: band.optional(),
  targetBand: band.optional(),
  topic: z.string().min(1).optional(),
  status: z.enum(['pending', 'qualified', 'rejected']).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

const drilldownSchema = filtersSchema
  .extend({
    judgedBand: z.enum(['UNREVIEWED', ...BANDS] as [string, ...string[]]).optional(),
    stoppedAt: z.enum(FUNNEL_STAGES as [string, ...string[]]).optional(),
    scoreDimension: z.enum(SCORE_DIMENSIONS as [string, ...string[]]).optional(),
    score: z.coerce.number().int().min(1).max(5).optional(),
    lengthFlagged: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  })
  .refine((f) => (f.scoreDimension === undefined) === (f.score === undefined), {
    message: 'scoreDimension and score must be given together',
  });

function parse<T extends z.ZodTypeAny>(ctx: Context, schema: T): z.infer<T> {
  const result = schema.safeParse(ctx.query);
  if (!result.success) {
    const message = result.error.issues.map((i) => `${i.path.join('.') || 'query'}: ${i.message}`).join('; ');
    ctx.throw(400, message);
  }
  return result.data;
}

/** Load every question matching the filters, as analytics rows. */
async function loadRows(filters: z.infer<typeof filtersSchema>): Promise<AnalyticsRow[]> {
  const questions = await prisma.question.findMany({
    where: {
      ...(filters.topic ? { topic: filters.topic } : {}),
      ...(filters.from || filters.to ? { createdAt: { gte: filters.from, lte: filters.to } } : {}),
    },
    orderBy: { id: 'asc' },
    include: {
      reviews: { orderBy: { createdAt: 'desc' }, take: 1 },
      qualifications: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });
  return (questions as unknown as QuestionRecord[]).map(toAnalyticsRow);
}

async function filtered(ctx: Context) {
  const filters = parse(ctx, filtersSchema);
  return filterRows(await loadRows(filters), filters as never);
}

export async function getBandMatrix(ctx: Context) {
  ctx.body = { data: bandMatrix(await filtered(ctx)) };
}

export async function getFunnel(ctx: Context) {
  ctx.body = { data: funnel(await filtered(ctx)) };
}

export async function getTopicBand(ctx: Context) {
  ctx.body = { data: topicBand(await filtered(ctx)) };
}

export async function getJudgeScores(ctx: Context) {
  ctx.body = { data: judgeScores(await filtered(ctx)) };
}

export async function getLengthBias(ctx: Context) {
  ctx.body = { data: lengthBiasByBand(await filtered(ctx)) };
}

export async function getDrilldown(ctx: Context) {
  const filters = parse(ctx, drilldownSchema);
  ctx.body = { data: drilldown(await loadRows(filters), filters as never) };
}
