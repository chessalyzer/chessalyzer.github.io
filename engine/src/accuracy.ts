import type { Color, MoveAnalysis } from './types.js';

/**
 * Converts Win% loss on a single move into a 0-100 accuracy score.
 */
export function moveAccuracy(winPercentLoss: number): number {
  if (winPercentLoss <= 0) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * winPercentLoss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Aggregates per-move accuracies for a given side, rounded to 1 decimal place.
 */
export function aggregatePlayerAccuracy(moves: ReadonlyArray<MoveAnalysis>, color: Color): number {
  const sideMoves = moves.filter((m) => m.color === color);
  if (sideMoves.length === 0) return 100;

  let sum = 0;
  for (const move of sideMoves) {
    sum += move.accuracy;
  }

  return Math.round((sum / sideMoves.length) * 10) / 10;
}
