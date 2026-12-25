import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { winPercentForSide } from './eval.js';
import type { Color, EngineLine, EngineScore, MoveClassification } from './types.js';

const MATERIAL_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function materialForColor(chess: Chess, color: Color): number {
  let total = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color) {
        total += MATERIAL_VALUES[sq.type];
      }
    }
  }
  return total;
}

/**
 * Heuristic check for whether playing `uci` leaves material sacrificed or hanging
 * for tactical compensation (e.g., moving a higher-value piece onto a square attacked
 * by a lower-value piece or an undefended square).
 */
export function isMaterialSacrifice(fenBefore: string, uci: string): boolean {
  const chess = new Chess(fenBefore);
  const mover = chess.turn() as Color;
  const opponent: Color = mover === 'w' ? 'b' : 'w';

  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promotion = uci.length > 4 ? (uci[4] as PieceSymbol) : undefined;

  const matBefore = materialForColor(chess, mover) - materialForColor(chess, opponent);

  const move = chess.move({ from, to, ...(promotion ? { promotion } : {}) });
  if (!move) return false;

  // Check if opponent can immediately capture on `to` for a net material gain
  const opponentMoves = chess.moves({ verbose: true });
  const capturesOnTo = opponentMoves.filter((m) => m.to === to && m.captured);
  if (capturesOnTo.length === 0) {
    return false;
  }

  for (const cap of capturesOnTo) {
    const afterCap = new Chess(chess.fen());
    afterCap.move(cap.san);
    const matAfterCap = materialForColor(afterCap, mover) - materialForColor(afterCap, opponent);

    // If mover loses at least 2 points of material on the capture, check if it's uncompensated statically
    if (matBefore - matAfterCap >= 2) {
      return true;
    }

    // Also count sacrificing a piece onto an undefended square (net >= 1 point drop after capture)
    const pieceValue = MATERIAL_VALUES[move.piece];
    const attackerValue = MATERIAL_VALUES[cap.piece];
    if (pieceValue > attackerValue && matBefore - matAfterCap >= 1) {
      return true;
    }
  }

  return false;
}

export interface ClassifyMoveInput {
  isBook: boolean;
  playedUci: string;
  bestMoveUci?: string;
  linesBefore: EngineLine[];
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  winPercentLoss: number;
  mover: Color;
  previousMoveClassification?: MoveClassification;
  isSacrifice?: boolean;
}

export function classifyMove(input: ClassifyMoveInput): MoveClassification {
  if (input.isBook) {
    return 'book';
  }

  const isBestMove =
    (input.bestMoveUci !== undefined && input.playedUci === input.bestMoveUci) ||
    input.winPercentLoss <= 0.5;

  const winBefore = winPercentForSide(input.evalBefore, input.mover);
  const winAfter = winPercentForSide(input.evalAfter, input.mover);

  // Brilliant: best/near-best move that sacrifices material in a non-trivial position
  if (
    input.isSacrifice &&
    (isBestMove || input.winPercentLoss <= 1.5) &&
    winBefore < 90 &&
    winAfter >= 45
  ) {
    return 'brilliant';
  }

  // Great (only move): best move when the 2nd-best option drops Win% sharply
  if (isBestMove && input.linesBefore.length >= 2 && winBefore < 92) {
    const secondLine = input.linesBefore[1];
    if (secondLine) {
      const secondWin = winPercentForSide(secondLine.score, input.mover);
      if (winBefore - secondWin >= 12) {
        return 'great';
      }
    }
  }

  if (isBestMove) {
    return 'best';
  }

  // Miss: opponent just made a mistake or blunder, and player failed to punish it
  if (
    (input.previousMoveClassification === 'mistake' ||
      input.previousMoveClassification === 'blunder') &&
    input.winPercentLoss >= 10
  ) {
    return 'miss';
  }

  if (input.winPercentLoss <= 2) return 'excellent';
  if (input.winPercentLoss <= 5) return 'good';
  if (input.winPercentLoss <= 10) return 'inaccuracy';
  if (input.winPercentLoss <= 20) return 'mistake';
  return 'blunder';
}
