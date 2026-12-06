import { describe, it, expect } from 'vitest';
import { FLAG_RATIO, measureLengthBias } from './length-bias';

describe('measureLengthBias', () => {
  it('finds a correct answer that is clearly the longest and flags it', () => {
    const b = measureLengthBias(['a) Nile', 'b) The Amazon River in South America', 'c) Congo', 'd) Niger'], 'b')!;
    expect(b.position).toBe('longest');
    // 33 characters against Nile, Congo, Niger (4 + 5 + 5) / 3
    expect(b.ratio).toBeCloseTo(33 / (14 / 3));
    expect(b.flagged).toBe(true);
  });

  it('does not flag a longest answer below the ratio threshold', () => {
    const b = measureLengthBias(['abcdef', 'abcde', 'abcde', 'abcde'], 'a')!;
    expect(b.position).toBe('longest');
    expect(b.ratio).toBeCloseTo(1.2);
    expect(b.flagged).toBe(false);
  });

  it('flags exactly at the threshold', () => {
    expect(FLAG_RATIO).toBe(1.5);
    expect(measureLengthBias(['xxx', 'xx', 'xx', 'xx'], 'a')!.flagged).toBe(true);
  });

  it('never flags a shortest or middle answer, however lopsided', () => {
    expect(measureLengthBias(['x', 'xxxxxxxx', 'xxxxxxxx', 'xxxxxxxx'], 'a')).toMatchObject({ position: 'shortest', flagged: false });
    expect(measureLengthBias(['xxxx', 'xx', 'xxxxxx', 'xxxx'], 'a')).toMatchObject({ position: 'middle', flagged: false });
  });

  it('counts a tie for longest as middle', () => {
    expect(measureLengthBias(['xxxxxx', 'xxxxxx', 'x', 'x'], 'a')!.position).toBe('middle');
  });

  it('strips "a)" labels before measuring, but not text like "D-Day"', () => {
    expect(measureLengthBias(['a) Paris', 'b) Rome', 'c) Oslo', 'd) Bern'], 'a')!.ratio).toBeCloseTo(5 / 4);
    expect(measureLengthBias(['D-Day', 'Rome', 'Oslo', 'Bern'], 'a')!.ratio).toBeCloseTo(5 / 4);
  });

  it('accepts an uppercase or padded correct option', () => {
    expect(measureLengthBias(['xx', 'x', 'x', 'x'], ' A ')!.position).toBe('longest');
  });

  it.each([
    [null, 'a'],
    [['a', 'b', 'c'], 'a'],
    [['a', 'b', 'c', 'd', 'e'], 'a'],
    [['a', 'b', 'c', 4], 'a'],
    [['a', 'b', 'c', 'd'], 'e'],
    [['a', 'b', 'c', 'd'], ''],
    [['abc', '', '', ''], 'a'],
  ])('returns null when it cannot measure %j / %j', (options, correct) => {
    expect(measureLengthBias(options, correct as string)).toBeNull();
  });
});
