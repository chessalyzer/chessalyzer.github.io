import type { ParsedMove } from './types.js';

export interface OpeningEntry {
  eco: string;
  name: string;
  moves: string[];
}

export interface OpeningMatch {
  eco: string;
  name: string;
  /** Number of half-moves from the start of the game that match the opening book. */
  bookPlyCount: number;
}

function normalizePgnMoves(pgnMoves: string): string[] {
  return pgnMoves
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0 && !/^\d+\.+$/.test(token));
}

/**
 * Parses a Lichess `chess-openings` TSV string (`eco\tname\tpgn`).
 */
export function parseOpeningTsv(tsv: string): OpeningEntry[] {
  const lines = tsv.split(/\r?\n/);
  const entries: OpeningEntry[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]?.trim();
    if (!line) continue;

    // Skip header row
    if (i === 0 && line.toLowerCase().startsWith('eco\t')) {
      continue;
    }

    const parts = line.split('\t');
    const eco = parts[0]?.trim();
    const name = parts[1]?.trim();
    const pgn = parts[2]?.trim();

    if (!eco || !name || !pgn) continue;

    const moves = normalizePgnMoves(pgn);
    if (moves.length === 0) continue;

    entries.push({ eco, name, moves });
  }

  return entries;
}

export class OpeningBook {
  private readonly byMoveSequence = new Map<string, OpeningEntry>();

  constructor(entries: OpeningEntry[]) {
    for (const entry of entries) {
      const key = entry.moves.join(' ');
      if (!this.byMoveSequence.has(key)) {
        this.byMoveSequence.set(key, entry);
      }
    }
  }

  get size(): number {
    return this.byMoveSequence.size;
  }

  /**
   * Finds the longest opening prefix matching the given game's SAN moves.
   */
  matchGame(moves: ReadonlyArray<Pick<ParsedMove, 'san'>>): OpeningMatch | null {
    let bestMatch: OpeningMatch | null = null;
    const prefix: string[] = [];

    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      if (!move) break;

      prefix.push(move.san);
      const entry = this.byMoveSequence.get(prefix.join(' '));
      if (entry) {
        bestMatch = {
          eco: entry.eco,
          name: entry.name,
          bookPlyCount: i + 1,
        };
      }
    }

    return bestMatch;
  }
}

export function createOpeningBook(tsvContents: string[]): OpeningBook {
  const entries: OpeningEntry[] = [];
  for (const tsv of tsvContents) {
    entries.push(...parseOpeningTsv(tsv));
  }
  return new OpeningBook(entries);
}
