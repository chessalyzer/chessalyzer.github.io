import { describe, expect, it } from 'vitest';
import {
  computeWinPercentLoss,
  scoreToComparable,
  scoreToWinPercent,
  winPercentForSide,
} from '../src/eval.js';

describe('scoreToWinPercent', () => {
  it('returns 50% at 0 cp', () => {
    expect(scoreToWinPercent({ type: 'cp', value: 0 })).toBeCloseTo(50, 5);
  });

  it('increases toward 100% for positive cp and decreases toward 0% for negative cp', () => {
    const plus100 = scoreToWinPercent({ type: 'cp', value: 100 });
    const minus100 = scoreToWinPercent({ type: 'cp', value: -100 });
    expect(plus100).toBeGreaterThan(55);
    expect(plus100).toBeLessThan(65);
    expect(plus100 + minus100).toBeCloseTo(100, 5);
  });

  it('maps mate scores to 100% or 0%', () => {
    expect(scoreToWinPercent({ type: 'mate', value: 3 })).toBe(100);
    expect(scoreToWinPercent({ type: 'mate', value: -2 })).toBe(0);
  });
});

describe('computeWinPercentLoss', () => {
  it('computes loss for White and Black', () => {
    const lossWhite = computeWinPercentLoss(
      { type: 'cp', value: 100 },
      { type: 'cp', value: -200 },
      'w'
    );
    expect(lossWhite).toBeGreaterThan(20);

    const lossBlack = computeWinPercentLoss(
      { type: 'cp', value: -150 },
      { type: 'cp', value: 50 },
      'b'
    );
    expect(lossBlack).toBeGreaterThan(15);
  });

  it('clamps negative loss (improvement) to 0', () => {
    expect(
      computeWinPercentLoss({ type: 'cp', value: 0 }, { type: 'cp', value: 50 }, 'w')
    ).toBe(0);
  });

  it('handles winPercentForSide symmetry', () => {
    const score = { type: 'cp', value: 250 } as const;
    expect(winPercentForSide(score, 'w') + winPercentForSide(score, 'b')).toBeCloseTo(100, 5);
  });
});

describe('scoreToComparable', () => {
  it('ranks faster mates higher than slower mates and any mate above cp', () => {
    const mateIn2 = scoreToComparable({ type: 'mate', value: 2 }, 'w');
    const mateIn5 = scoreToComparable({ type: 'mate', value: 5 }, 'w');
    const plus2000 = scoreToComparable({ type: 'cp', value: 2000 }, 'w');

    expect(mateIn2).toBeGreaterThan(mateIn5);
    expect(mateIn5).toBeGreaterThan(plus2000);
  });
});
