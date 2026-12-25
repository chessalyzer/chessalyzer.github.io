import type { GamePhase } from './types.js';

const PIECE_VALUES: Record<string, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
};

/**
 * Estimates game phase ('opening' | 'middlegame' | 'endgame') from piece material and ply.
 */
export function detectGamePhase(fen: string, ply: number): GamePhase {
  const boardPart = fen.split(' ')[0] ?? '';
  let nonPawnMaterial = 0;
  let hasQueen = false;

  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    const val = PIECE_VALUES[lower];
    if (val !== undefined) {
      nonPawnMaterial += val;
      if (lower === 'q') hasQueen = true;
    }
  }

  if (nonPawnMaterial <= 24 || (!hasQueen && nonPawnMaterial <= 28)) {
    return 'endgame';
  }

  if (ply <= 16 && nonPawnMaterial >= 48) {
    return 'opening';
  }

  return 'middlegame';
}
