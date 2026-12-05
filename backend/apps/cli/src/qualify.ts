/**
 * The `qualify` command: run Stages 0–2 over the question bank and record the
 * outcome in `QuestionQualification`.
 *
 * Kept out of quiz.ts so it can be tested with a mocked Prisma client.
 */

import type { PrismaClient } from '../../../libs/db/src';
import {
  decideQualification,
  isSameOutcome,
  PUBLICATION_STATUSES,
  PublicationStatus,
  QualificationOutcome,
} from '../../../libs/qualification/src';

export interface QualifyOptions {
  topic?: string;
  /** Current publication status. Never-qualified questions count as CANDIDATE. */
  status?: string;
  dryRun?: boolean;
}

export interface QualifySummary {
  dryRun: boolean;
  /** Questions matching the filters. */
  considered: number;
  /** Rows written, or that would be written in a dry run. */
  changed: number;
  unchanged: number;
  skippedPublished: number;
  /** Outcome counts across all considered questions, after this run. */
  byStatus: Record<PublicationStatus, number>;
  /** Rejection reasons by frequency, most common first. */
  topReasons: Array<[string, number]>;
}

type StoredQualification = QualificationOutcome & { publicationStatus: PublicationStatus };

export async function runQualify(prisma: PrismaClient, options: QualifyOptions = {}): Promise<QualifySummary> {
  const status = options.status?.toUpperCase();
  if (status !== undefined && !PUBLICATION_STATUSES.includes(status as PublicationStatus)) {
    throw new Error(`Invalid --status "${options.status}". Expected one of: ${PUBLICATION_STATUSES.join(', ')}`);
  }

  const questions = await prisma.question.findMany({
    where: options.topic ? { topic: options.topic } : {},
    orderBy: { id: 'asc' },
    include: {
      reviews: { orderBy: { createdAt: 'desc' }, take: 1 },
      qualifications: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });

  const summary: QualifySummary = {
    dryRun: Boolean(options.dryRun),
    considered: 0,
    changed: 0,
    unchanged: 0,
    skippedPublished: 0,
    byStatus: { CANDIDATE: 0, QUALIFIED: 0, REJECTED: 0, PUBLISHED: 0 },
    topReasons: [],
  };
  const reasonCounts = new Map<string, number>();
  const toWrite = [];

  for (const question of questions) {
    const previous = (question.qualifications[0] ?? null) as StoredQualification | null;
    const currentStatus: PublicationStatus = previous?.publicationStatus ?? 'CANDIDATE';
    if (status && currentStatus !== status) continue;

    summary.considered++;

    // Published questions are in the book; qualification never touches them.
    if (currentStatus === 'PUBLISHED') {
      summary.skippedPublished++;
      summary.byStatus.PUBLISHED++;
      continue;
    }

    const decision = decideQualification(question, question.reviews[0] ?? null, previous);
    summary.byStatus[decision.publicationStatus]++;
    for (const reason of decision.rejectionReasons) {
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
    }

    if (previous && isSameOutcome(decision, previous)) {
      summary.unchanged++;
      continue;
    }

    summary.changed++;
    toWrite.push({
      questionId: question.id,
      stage0Passed: decision.stage0Passed,
      stage0Failures: decision.stage0Failures as unknown as object[],
      publicationStatus: decision.publicationStatus,
      factCheckStatus: decision.factCheckStatus,
      rejectionReasons: decision.rejectionReasons,
    });
  }

  if (!summary.dryRun && toWrite.length > 0) {
    await prisma.questionQualification.createMany({ data: toWrite });
  }

  summary.topReasons = [...reasonCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return summary;
}

export function formatQualifySummary(summary: QualifySummary): string {
  const lines = [
    summary.dryRun ? 'Dry run: nothing was written.' : 'Qualification complete.',
    `Considered: ${summary.considered}`,
    `${summary.dryRun ? 'Would write' : 'Written'}: ${summary.changed}  Unchanged: ${summary.unchanged}  Skipped (published): ${summary.skippedPublished}`,
    '',
    'By outcome:',
    ...PUBLICATION_STATUSES.map((s) => `  ${s.padEnd(10)} ${summary.byStatus[s]}`),
  ];
  if (summary.topReasons.length > 0) {
    lines.push('', 'Top rejection reasons:');
    for (const [reason, count] of summary.topReasons.slice(0, 10)) {
      lines.push(`  ${reason.padEnd(28)} ${count}`);
    }
  }
  return lines.join('\n');
}
