import { Chess } from 'chess.js';
import type { Color, ParsedGame, ParsedMove } from './types.js';

/**
 * Parses a PGN string into headers and a flat list of moves with before/after FENs.
 */
export function parsePgn(pgn: string): ParsedGame {
  const chess = new Chess();
  chess.loadPgn(pgn);

  const rawHeaders = chess.getHeaders();
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (value !== undefined) {
      headers[key] = value;
    }
  }

  const history = chess.history({ verbose: true });
  const replay = new Chess();
  const initialFen = headers.FEN ?? replay.fen();
  if (headers.FEN) {
    replay.load(headers.FEN);
  }

  const moves: ParsedMove[] = [];
  for (let i = 0; i < history.length; i++) {
    const move = history[i];
    if (!move) continue;

    const fenBefore = replay.fen();
    const played = replay.move(move.san);
    const fenAfter = replay.fen();

    const uci = `${played.from}${played.to}${played.promotion ?? ''}`;
    moves.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: played.color as Color,
      san: played.san,
      uci,
      fenBefore,
      fenAfter,
    });
  }

  return { headers, initialFen, moves };
}
