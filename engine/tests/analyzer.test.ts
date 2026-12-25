import { describe, expect, it } from 'vitest';
import { analyzeGame } from '../src/analyzer.js';
import { createOpeningBook } from '../src/openings.js';
import type { EngineAdapter, EngineLine } from '../src/types.js';

describe('analyzeGame', () => {
  it('analyzes a game with opening book and caches FEN evaluations', async () => {
    const pgn = `[White "Alice"]
[Black "Bob"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0`;

    const book = createOpeningBook([`eco\tname\tpgn\nC60\tRuy Lopez\t1. e4 e5 2. Nf3 Nc6 3. Bb5\n`]);

    let evalCalls = 0;
    const mockEngine: EngineAdapter = {
      async init() {},
      async evaluate(fen: string): Promise<EngineLine[]> {
        evalCalls++;
        // Black's move a6 drops eval slightly from +0.30 to +0.50 (Win% loss ~1.8% -> excellent)
        const cp = fen.includes(' w ') ? 50 : 30;
        return [
          { multipv: 1, depth: 12, score: { type: 'cp', value: cp }, pv: ['b5a4'] },
          { multipv: 2, depth: 12, score: { type: 'cp', value: 20 }, pv: ['b5c6'] },
        ];
      },
      async quit() {},
    };

    const report = await analyzeGame(pgn, mockEngine, { openingBook: book, depth: 12 });

    expect(report.opening).toEqual({ eco: 'C60', name: 'Ruy Lopez' });
    expect(report.moves).toHaveLength(6);
    expect(report.moves.slice(0, 5).every((m) => m.classification === 'book')).toBe(true);
    expect(report.moves[5]?.classification).toBe('excellent');
    // Only ply 6's fenBefore and fenAfter should be evaluated (2 calls total)
    expect(evalCalls).toBe(2);
    expect(report.white.counts.book).toBe(3);
    expect(report.black.counts.book).toBe(2);
  });
});
