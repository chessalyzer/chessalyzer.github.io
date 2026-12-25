import { aggregatePlayerAccuracy, moveAccuracy } from './accuracy.js';
import { classifyMove, isMaterialSacrifice } from './classify.js';
import { computeWinPercentLoss, winPercentForSide } from './eval.js';
import type { OpeningBook } from './openings.js';
import { parsePgn } from './pgn.js';
import { detectGamePhase } from './phase.js';
import type {
  EngineAdapter,
  EngineLine,
  EngineScore,
  GameReport,
  MoveAnalysis,
  MoveClassification,
  PlayerSummary,
} from './types.js';

export interface AnalyzeGameOptions {
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  openingBook?: OpeningBook;
  onProgress?: (completedPlies: number, totalPlies: number) => void;
}

const ALL_CLASSIFICATIONS: MoveClassification[] = [
  'book',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
  'great',
  'brilliant',
  'miss',
];

function createEmptyCounts(): Record<MoveClassification, number> {
  const counts = {} as Record<MoveClassification, number>;
  for (const key of ALL_CLASSIFICATIONS) {
    counts[key] = 0;
  }
  return counts;
}

function buildPlayerSummary(
  moves: ReadonlyArray<MoveAnalysis>,
  color: 'w' | 'b'
): PlayerSummary {
  const counts = createEmptyCounts();
  for (const move of moves) {
    if (move.color === color) {
      counts[move.classification]++;
    }
  }
  return {
    accuracy: aggregatePlayerAccuracy(moves, color),
    counts,
  };
}

/**
 * Analyzes a PGN game using the provided `EngineAdapter`.
 * Caches FEN evaluations so each position is evaluated at most once.
 */
export async function analyzeGame(
  pgn: string,
  engine: EngineAdapter,
  options: AnalyzeGameOptions = {}
): Promise<GameReport> {
  const game = parsePgn(pgn);
  const openingMatch = options.openingBook ? options.openingBook.matchGame(game.moves) : null;
  const bookPlyCount = openingMatch?.bookPlyCount ?? 0;

  const evalCache = new Map<string, EngineLine[]>();
  const evalOptions = {
    ...(options.depth !== undefined ? { depth: options.depth } : { depth: 12 }),
    ...(options.movetimeMs !== undefined ? { movetimeMs: options.movetimeMs } : {}),
    multiPv: options.multiPv ?? 2,
  };

  async function evaluateCached(fen: string): Promise<EngineLine[]> {
    const cached = evalCache.get(fen);
    if (cached) return cached;
    const lines = await engine.evaluate(fen, evalOptions);
    evalCache.set(fen, lines);
    return lines;
  }

  const analyzedMoves: MoveAnalysis[] = [];
  let prevClassification: MoveClassification | undefined;

  for (let i = 0; i < game.moves.length; i++) {
    const move = game.moves[i];
    if (!move) continue;

    const isBook = move.ply <= bookPlyCount;
    const phase = detectGamePhase(move.fenBefore, move.ply);

    if (isBook) {
      const analysis: MoveAnalysis = {
        ...move,
        classification: 'book',
        phase,
        winPercentBefore: 50,
        winPercentAfter: 50,
        winPercentLoss: 0,
        accuracy: 100,
      };
      analyzedMoves.push(analysis);
      prevClassification = 'book';
      options.onProgress?.(i + 1, game.moves.length);
      continue;
    }

    const linesBefore = await evaluateCached(move.fenBefore);
    const linesAfter = await evaluateCached(move.fenAfter);

    const evalBefore: EngineScore = linesBefore[0]?.score ?? { type: 'cp', value: 0 };
    const evalAfter: EngineScore = linesAfter[0]?.score ?? evalBefore;
    const bestMoveUci = linesBefore[0]?.pv[0];

    const winBefore = winPercentForSide(evalBefore, move.color);
    const winAfter = winPercentForSide(evalAfter, move.color);
    const winLoss = computeWinPercentLoss(evalBefore, evalAfter, move.color);
    const accuracy = moveAccuracy(winLoss);
    const isSacrifice = isMaterialSacrifice(move.fenBefore, move.uci);

    const classification = classifyMove({
      isBook: false,
      playedUci: move.uci,
      ...(bestMoveUci !== undefined ? { bestMoveUci } : {}),
      linesBefore,
      evalBefore,
      evalAfter,
      winPercentLoss: winLoss,
      mover: move.color,
      ...(prevClassification !== undefined
        ? { previousMoveClassification: prevClassification }
        : {}),
      isSacrifice,
    });

    const analysis: MoveAnalysis = {
      ...move,
      classification,
      phase,
      winPercentBefore: winBefore,
      winPercentAfter: winAfter,
      winPercentLoss: winLoss,
      accuracy,
      ...(bestMoveUci !== undefined ? { bestMoveUci } : {}),
      evalBefore,
      evalAfter,
    };

    analyzedMoves.push(analysis);
    prevClassification = classification;
    options.onProgress?.(i + 1, game.moves.length);
  }

  const report: GameReport = {
    headers: game.headers,
    ...(openingMatch ? { opening: { eco: openingMatch.eco, name: openingMatch.name } } : {}),
    white: buildPlayerSummary(analyzedMoves, 'w'),
    black: buildPlayerSummary(analyzedMoves, 'b'),
    moves: analyzedMoves,
  };

  return report;
}
