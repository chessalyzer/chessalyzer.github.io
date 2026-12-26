import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type {
  Color,
  EngineScore,
  GamePhase,
  MoveClassification,
} from './types.js';

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export interface CoachMessageInput {
  san: string;
  uci: string;
  color: Color;
  fenBefore: string;
  fenAfter: string;
  classification: MoveClassification;
  phase: GamePhase;
  winPercentLoss: number;
  bestMoveUci?: string;
  bestMoveSan?: string;
  bestPv?: ReadonlyArray<string>;
  playedPv?: ReadonlyArray<string>;
  evalBefore?: EngineScore;
  evalAfter?: EngineScore;
  openingName?: string;
}

export interface PvMaterialResult {
  /** Net material change for `perspective` after playing `pv` (in pawns). */
  netGain: number;
  capturedByPerspective: PieceSymbol[];
  lostByPerspective: PieceSymbol[];
}

export interface CoachMotifs {
  isCheckmate: boolean;
  isCheck: boolean;
  isCastling: boolean;
  promotionPiece?: PieceSymbol;
  mateInForMover?: number;
  mateInAgainstMover?: number;
  missedMateIn?: number;
  forkedTargets: PieceSymbol[];
  missedForkTargets: PieceSymbol[];
  hangingLoss: number;
  lostPiece?: PieceSymbol;
  refutationSan?: string;
  bestWinsMaterial: number;
  bestWonPiece?: PieceSymbol;
}

function parseUciMove(uci: string): {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
} | null {
  if (uci.length < 4) return null;
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promoChar = uci.length > 4 ? (uci[4] as PieceSymbol) : undefined;
  return promoChar ? { from, to, promotion: promoChar } : { from, to };
}

/**
 * Converts a UCI move string (e.g. `"g1f3"`) to SAN (e.g. `"Nf3"`) in the given FEN.
 */
export function uciToSan(fen: string, uci: string): string | undefined {
  const parsed = parseUciMove(uci);
  if (!parsed) return undefined;
  try {
    const chess = new Chess(fen);
    const move = chess.move(parsed);
    return move.san;
  } catch {
    return undefined;
  }
}

/**
 * Converts a UCI principal variation into SAN moves, stopping at the first invalid move or `maxPlies`.
 */
export function pvToSan(
  fen: string,
  pv: ReadonlyArray<string>,
  maxPlies = 6
): string[] {
  const result: string[] = [];
  try {
    const chess = new Chess(fen);
    for (let i = 0; i < Math.min(pv.length, maxPlies); i++) {
      const uci = pv[i];
      if (!uci) break;
      const parsed = parseUciMove(uci);
      if (!parsed) break;
      const move = chess.move(parsed);
      result.push(move.san);
    }
  } catch {
    // Return whatever valid SAN moves were collected before the failure
  }
  return result;
}

function materialBalance(chess: Chess, perspective: Color): number {
  let total = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      const val = PIECE_VALUES[sq.type];
      total += sq.color === perspective ? val : -val;
    }
  }
  return total;
}

/**
 * Simulates a PV line from `fen` and computes the net material change from `perspective`'s point of view.
 */
export function simulatePvMaterialDelta(
  fen: string,
  pv: ReadonlyArray<string>,
  perspective: Color,
  maxPlies = 6
): PvMaterialResult {
  const capturedByPerspective: PieceSymbol[] = [];
  const lostByPerspective: PieceSymbol[] = [];

  try {
    const chess = new Chess(fen);
    const startBalance = materialBalance(chess, perspective);

    for (let i = 0; i < Math.min(pv.length, maxPlies); i++) {
      const uci = pv[i];
      if (!uci) break;
      const parsed = parseUciMove(uci);
      if (!parsed) break;
      const move = chess.move(parsed);
      if (move.captured) {
        if (move.color === perspective) {
          capturedByPerspective.push(move.captured);
        } else {
          lostByPerspective.push(move.captured);
        }
      }
    }

    const endBalance = materialBalance(chess, perspective);
    return {
      netGain: endBalance - startBalance,
      capturedByPerspective,
      lostByPerspective,
    };
  } catch {
    return {
      netGain: 0,
      capturedByPerspective,
      lostByPerspective,
    };
  }
}

/**
 * Detects whether the piece sitting on `toSquare` after `mover` plays forks two or more
 * valuable or undefended enemy pieces.
 */
export function detectFork(
  fenAfter: string,
  toSquare: Square,
  mover: Color
): PieceSymbol[] {
  try {
    const chess = new Chess(fenAfter);
    const attackerPiece = chess.get(toSquare);
    if (!attackerPiece || attackerPiece.color !== mover) return [];

    const attackerValue = PIECE_VALUES[attackerPiece.type];
    const opponent: Color = mover === 'w' ? 'b' : 'w';
    const targets: PieceSymbol[] = [];

    for (const row of chess.board()) {
      for (const sq of row) {
        if (!sq || sq.color !== opponent || sq.type === 'p') continue;
        const attackers = chess.attackers(sq.square, mover);
        if (!attackers.includes(toSquare)) continue;

        const targetValue = PIECE_VALUES[sq.type];
        const isDefended = chess.isAttacked(sq.square, opponent);
        if (sq.type === 'k' || targetValue > attackerValue || !isDefended) {
          targets.push(sq.type);
        }
      }
    }

    return targets.length >= 2 ? targets : [];
  } catch {
    return [];
  }
}

function mateForSide(score: EngineScore | undefined, side: Color): number | undefined {
  if (!score || score.type !== 'mate' || score.value === 0) return undefined;
  const moverIsWhite = side === 'w';
  if (moverIsWhite && score.value > 0) return score.value;
  if (!moverIsWhite && score.value < 0) return Math.abs(score.value);
  return undefined;
}

function mateAgainstSide(score: EngineScore | undefined, side: Color): number | undefined {
  if (!score || score.type !== 'mate' || score.value === 0) return undefined;
  const moverIsWhite = side === 'w';
  if (moverIsWhite && score.value < 0) return Math.abs(score.value);
  if (!moverIsWhite && score.value > 0) return score.value;
  return undefined;
}

function highestValuePiece(pieces: ReadonlyArray<PieceSymbol>): PieceSymbol | undefined {
  let best: PieceSymbol | undefined;
  let bestVal = -1;
  for (const p of pieces) {
    const val = PIECE_VALUES[p];
    if (val > bestVal) {
      bestVal = val;
      best = p;
    }
  }
  return best;
}

function formatPieceList(pieces: ReadonlyArray<PieceSymbol>): string {
  const unique = [...new Set(pieces)];
  const names = unique.slice(0, 2).map((p) => PIECE_NAMES[p]);
  if (names.length === 2) {
    return `${names[0]} and ${names[1]}`;
  }
  return names[0] ?? 'pieces';
}

function isMinorDevelopment(fenBefore: string, uci: string, san: string): boolean {
  if (san.startsWith('O-O')) return false;
  const parsed = parseUciMove(uci);
  if (!parsed) return false;
  try {
    const chess = new Chess(fenBefore);
    const piece = chess.get(parsed.from);
    if (!piece) return false;
    if (piece.type === 'n' || piece.type === 'b') {
      const fromRank = parsed.from[1];
      return (piece.color === 'w' && fromRank === '1') || (piece.color === 'b' && fromRank === '8');
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Extracts tactical and positional motifs for a move from its board states and engine PVs.
 */
export function detectMotifs(input: CoachMessageInput): CoachMotifs {
  const parsedPlayed = parseUciMove(input.uci);
  const toSquare = parsedPlayed?.to;

  let isCheckmate = input.san.endsWith('#');
  let isCheck = input.san.endsWith('+');
  try {
    const afterChess = new Chess(input.fenAfter);
    isCheckmate = afterChess.isCheckmate();
    isCheck = afterChess.isCheck();
  } catch {
    // Keep SAN-derived flags if FEN parsing fails
  }

  const isCastling = input.san === 'O-O' || input.san === 'O-O-O' || input.san.startsWith('O-O');
  const promotionPiece = parsedPlayed?.promotion;

  const mateInForMover = mateForSide(input.evalAfter, input.color);
  const mateInAgainstMover = mateAgainstSide(input.evalAfter, input.color);
  const prevMateForMover = mateForSide(input.evalBefore, input.color);
  const missedMateIn =
    prevMateForMover !== undefined && mateInForMover === undefined ? prevMateForMover : undefined;

  const forkedTargets = toSquare ? detectFork(input.fenAfter, toSquare, input.color) : [];

  let missedForkTargets: PieceSymbol[] = [];
  if (input.bestMoveUci && input.bestMoveUci !== input.uci) {
    const bestParsed = parseUciMove(input.bestMoveUci);
    if (bestParsed) {
      try {
        const bestChess = new Chess(input.fenBefore);
        bestChess.move(bestParsed);
        missedForkTargets = detectFork(bestChess.fen(), bestParsed.to, input.color);
      } catch {
        // Ignore invalid best move
      }
    }
  }

  let hangingLoss = 0;
  let lostPiece: PieceSymbol | undefined;
  let refutationSan: string | undefined;

  if (input.playedPv && input.playedPv.length > 0) {
    const refutation = simulatePvMaterialDelta(input.fenAfter, input.playedPv, input.color);
    if (refutation.netGain < 0) {
      hangingLoss = Math.abs(refutation.netGain);
      lostPiece = highestValuePiece(refutation.lostByPerspective);
    }
    const firstRef = input.playedPv[0];
    if (firstRef) {
      refutationSan = uciToSan(input.fenAfter, firstRef);
    }
  }

  let bestWinsMaterial = 0;
  let bestWonPiece: PieceSymbol | undefined;
  if (input.bestPv && input.bestPv.length > 0) {
    const bestSim = simulatePvMaterialDelta(input.fenBefore, input.bestPv, input.color);
    if (bestSim.netGain > 0) {
      bestWinsMaterial = bestSim.netGain;
      bestWonPiece = highestValuePiece(bestSim.capturedByPerspective);
    }
  }

  return {
    isCheckmate,
    isCheck,
    isCastling,
    ...(promotionPiece !== undefined ? { promotionPiece } : {}),
    ...(mateInForMover !== undefined ? { mateInForMover } : {}),
    ...(mateInAgainstMover !== undefined ? { mateInAgainstMover } : {}),
    ...(missedMateIn !== undefined ? { missedMateIn } : {}),
    forkedTargets,
    missedForkTargets,
    hangingLoss,
    ...(lostPiece !== undefined ? { lostPiece } : {}),
    ...(refutationSan !== undefined ? { refutationSan } : {}),
    bestWinsMaterial,
    ...(bestWonPiece !== undefined ? { bestWonPiece } : {}),
  };
}

/**
 * Generates a Chess.com-style natural-language coaching message for a single analyzed move.
 */
export function generateCoachMessage(input: CoachMessageInput): string {
  const bestSan =
    input.bestMoveSan ??
    (input.bestMoveUci ? uciToSan(input.fenBefore, input.bestMoveUci) : undefined);

  if (input.classification === 'book') {
    return input.openingName
      ? `${input.san} is a book move in the ${input.openingName}.`
      : `${input.san} is a standard book move.`;
  }

  const motifs = detectMotifs(input);

  if (motifs.isCheckmate) {
    return `${input.san} delivers checkmate!`;
  }

  const isError =
    input.classification === 'inaccuracy' ||
    input.classification === 'mistake' ||
    input.classification === 'blunder' ||
    input.classification === 'miss';

  if (isError) {
    return buildErrorMessage(input, motifs, bestSan);
  }

  return buildPositiveMessage(input, motifs);
}

function buildErrorMessage(
  input: CoachMessageInput,
  motifs: CoachMotifs,
  bestSan: string | undefined
): string {
  const lead =
    input.classification === 'blunder'
      ? `${input.san} is a blunder`
      : input.classification === 'mistake'
        ? `${input.san} is a mistake`
        : input.classification === 'miss'
          ? `${input.san} misses a key opportunity`
          : `${input.san} is an inaccuracy`;

  const reasons: string[] = [];

  if (motifs.mateInAgainstMover !== undefined) {
    reasons.push(`it allows forced checkmate in ${motifs.mateInAgainstMover}`);
  } else if (motifs.missedMateIn !== undefined) {
    reasons.push(`you had a forced checkmate in ${motifs.missedMateIn}`);
  } else if (motifs.hangingLoss >= 3 && motifs.lostPiece) {
    reasons.push(`it loses a ${PIECE_NAMES[motifs.lostPiece]}`);
  } else if (motifs.hangingLoss >= 1) {
    reasons.push('it loses material');
  }

  if (motifs.missedForkTargets.length >= 2 && bestSan) {
    reasons.push(
      `${bestSan} would have forked the ${formatPieceList(motifs.missedForkTargets)}`
    );
  } else if (motifs.bestWinsMaterial >= 3 && motifs.bestWonPiece && bestSan) {
    reasons.push(`${bestSan} wins a ${PIECE_NAMES[motifs.bestWonPiece]}`);
  } else if (bestSan && bestSan !== input.san) {
    if (motifs.refutationSan && motifs.mateInAgainstMover === undefined && motifs.hangingLoss === 0) {
      reasons.push(`your opponent can respond with ${motifs.refutationSan}. Better was ${bestSan}`);
    } else {
      reasons.push(`better was ${bestSan}`);
    }
  }

  if (reasons.length === 0) {
    return `${lead}.`;
  }

  if (reasons.length === 1) {
    const first = reasons[0]!;
    if (first.startsWith('better was') || first.startsWith('your opponent')) {
      return `${lead}; ${first}.`;
    }
    return `${lead} — ${first}.`;
  }

  return `${lead} — ${reasons[0]} (${reasons[1]}).`;
}

function buildPositiveMessage(input: CoachMessageInput, motifs: CoachMotifs): string {
  if (input.classification === 'brilliant') {
    if (motifs.mateInForMover !== undefined) {
      return `${input.san} is a brilliant sacrifice leading to checkmate in ${motifs.mateInForMover}!`;
    }
    if (motifs.forkedTargets.length >= 2) {
      return `${input.san} is a brilliant sacrifice that forks the ${formatPieceList(motifs.forkedTargets)}!`;
    }
    return `${input.san} is a brilliant sacrifice for a decisive advantage!`;
  }

  if (input.classification === 'great') {
    if (motifs.forkedTargets.length >= 2) {
      return `Great move! ${input.san} was the only move, forking the ${formatPieceList(motifs.forkedTargets)}.`;
    }
    return `Great move! ${input.san} was the only move to maintain the position.`;
  }

  if (motifs.mateInForMover !== undefined) {
    return `${input.san} is ${articleFor(input.classification)} ${input.classification} move, setting up checkmate in ${motifs.mateInForMover}.`;
  }

  if (motifs.forkedTargets.length >= 2) {
    return `${input.san} is ${articleFor(input.classification)} ${input.classification} move, forking the ${formatPieceList(motifs.forkedTargets)}.`;
  }

  if (motifs.promotionPiece) {
    return `${input.san} promotes a pawn to a ${PIECE_NAMES[motifs.promotionPiece]}!`;
  }

  if (motifs.isCastling) {
    return `${input.san} castles to bring the king to safety.`;
  }

  if (motifs.isCheck) {
    return `${input.san} is ${articleFor(input.classification)} ${input.classification} move that puts the king in check.`;
  }

  if (input.phase === 'opening' && isMinorDevelopment(input.fenBefore, input.uci, input.san)) {
    return `${input.san} develops a piece toward the center.`;
  }

  if (input.classification === 'best') {
    return `${input.san} is the best move in this position.`;
  }
  if (input.classification === 'excellent') {
    return `${input.san} is an excellent move.`;
  }
  return `${input.san} is a solid move.`;
}

function articleFor(classification: MoveClassification): 'a' | 'an' {
  return classification === 'excellent' ? 'an' : 'a';
}
