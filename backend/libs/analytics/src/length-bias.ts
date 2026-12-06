/**
 * Answer-length bias (QUI-46): does the correct answer give itself away by
 * being longer than the wrong ones? Computed from stored options only.
 */

/** Where the correct answer's length falls among the four options. Ties count as middle. */
export type LengthPosition = 'longest' | 'middle' | 'shortest';

export interface LengthBias {
  position: LengthPosition;
  /** Correct answer length / average wrong answer length. */
  ratio: number;
  /** Longest, and long enough to stand out (see FLAG_RATIO). */
  flagged: boolean;
}

/**
 * A correct answer this many times the average wrong answer, and the longest
 * option, is flagged as likely to give itself away.
 */
export const FLAG_RATIO = 1.5;

const LETTERS = ['a', 'b', 'c', 'd'] as const;

/**
 * Strip a leading "a)"-style label before measuring. Deliberately requires the
 * closing parenthesis (like the malformed-prefix gate), so text such as
 * "D-Day" is measured in full.
 */
function stripLabel(option: string): string {
  return option.replace(/^\s*[a-dA-D]\)\s*/, '').trim();
}

/**
 * Length bias for one question, or null when it can't be measured: not exactly
 * four string options, an invalid correct option, or empty wrong answers.
 */
export function measureLengthBias(options: unknown, correctOption: string): LengthBias | null {
  if (!Array.isArray(options) || options.length !== 4 || !options.every((o) => typeof o === 'string')) {
    return null;
  }
  const index = LETTERS.indexOf(correctOption?.trim().toLowerCase() as (typeof LETTERS)[number]);
  if (index < 0) return null;

  const lengths = (options as string[]).map((o) => stripLabel(o).length);
  const correct = lengths[index];
  const wrong = lengths.filter((_, i) => i !== index);
  const averageWrong = wrong.reduce((a, b) => a + b, 0) / wrong.length;
  if (averageWrong === 0) return null;

  const position: LengthPosition =
    correct > Math.max(...wrong) ? 'longest' : correct < Math.min(...wrong) ? 'shortest' : 'middle';
  const ratio = correct / averageWrong;

  return { position, ratio, flagged: position === 'longest' && ratio >= FLAG_RATIO };
}
