import type { Color, EngineLine, EngineScore } from './types.js';

/**
 * Extracts the side to move ('w' or 'b') from a FEN string.
 */
export function sideToMoveFromFen(fen: string): Color {
  const parts = fen.trim().split(/\s+/);
  const turn = parts[1];
  if (turn === 'w' || turn === 'b') {
    return turn;
  }
  throw new Error(`Invalid FEN (missing or invalid side to move): "${fen}"`);
}

/**
 * Parses a single UCI `info` line into an `EngineLine` normalized to White's perspective.
 * Returns `null` for non-evaluation lines (e.g., `currmove`, `info string`, or `bestmove`).
 */
export function parseUciInfoLine(line: string, sideToMove: Color): EngineLine | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('info ')) {
    return null;
  }

  const tokens = trimmed.split(/\s+/);
  if (tokens[1] === 'string') {
    return null;
  }

  let depth: number | undefined;
  let multipv = 1;
  let score: EngineScore | undefined;
  let nodes: number | undefined;
  let nps: number | undefined;
  let pv: string[] | undefined;

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === 'depth') {
      const val = Number(tokens[i + 1]);
      if (Number.isFinite(val)) {
        depth = val;
        i++;
      }
    } else if (token === 'multipv') {
      const val = Number(tokens[i + 1]);
      if (Number.isFinite(val) && val >= 1) {
        multipv = val;
        i++;
      }
    } else if (token === 'nodes') {
      const val = Number(tokens[i + 1]);
      if (Number.isFinite(val)) {
        nodes = val;
        i++;
      }
    } else if (token === 'nps') {
      const val = Number(tokens[i + 1]);
      if (Number.isFinite(val)) {
        nps = val;
        i++;
      }
    } else if (token === 'score') {
      const kind = tokens[i + 1];
      const rawVal = Number(tokens[i + 2]);
      if ((kind === 'cp' || kind === 'mate') && Number.isFinite(rawVal)) {
        // UCI scores are from the side-to-move's perspective; flip for Black to normalize to White.
        const normalized = sideToMove === 'b' ? -rawVal : rawVal;
        score = { type: kind, value: normalized };
        i += 2;
      }
    } else if (token === 'pv') {
      pv = tokens.slice(i + 1);
      break;
    }
  }

  if (depth === undefined || score === undefined || !pv || pv.length === 0) {
    return null;
  }

  const result: EngineLine = {
    multipv,
    depth,
    score,
    pv,
  };

  if (nodes !== undefined) {
    result.nodes = nodes;
  }
  if (nps !== undefined) {
    result.nps = nps;
  }

  return result;
}
