import type { Color, EngineScore } from './types.js';

/** Logistic multiplier used by Lichess/Chess.com Win% models. */
const WIN_PERCENT_COEFF = -0.00368208;

/**
 * Converts a White-perspective `EngineScore` into White's expected Win% in `[0, 100]`.
 */
export function scoreToWinPercent(score: EngineScore): number {
  if (score.type === 'mate') {
    if (score.value > 0) return 100;
    if (score.value < 0) return 0;
    return 50;
  }

  // Clamp extreme centipawns to avoid IEEE-754 overflow in Math.exp
  const cp = Math.max(-10000, Math.min(10000, score.value));
  const winPct = 100 / (1 + Math.exp(WIN_PERCENT_COEFF * cp));
  return Math.max(0, Math.min(100, winPct));
}

/**
 * Returns expected Win% in `[0, 100]` from `color`'s perspective.
 */
export function winPercentForSide(score: EngineScore, color: Color): number {
  const whiteWin = scoreToWinPercent(score);
  return color === 'w' ? whiteWin : 100 - whiteWin;
}

/**
 * Computes how much Win% `mover` lost on a move (clamped to `>= 0`).
 */
export function computeWinPercentLoss(
  evalBefore: EngineScore,
  evalAfter: EngineScore,
  mover: Color
): number {
  const before = winPercentForSide(evalBefore, mover);
  const after = winPercentForSide(evalAfter, mover);
  return Math.max(0, before - after);
}

/**
 * Converts an `EngineScore` (White-perspective) into a comparable number from `side`'s perspective.
 * Winning mates outrank all centipawn scores, with shorter mates scoring higher.
 */
export function scoreToComparable(score: EngineScore, side: Color): number {
  const signedValue = side === 'w' ? score.value : -score.value;
  if (score.type === 'mate') {
    if (signedValue > 0) return 1_000_000 - signedValue;
    if (signedValue < 0) return -1_000_000 - signedValue;
    return 0;
  }
  return signedValue;
}
