import { describe, expect, it } from 'vitest';
import { exportAnnotatedPgn } from '../src/export-pgn.js';
import type { GameReport } from '../src/types.js';

describe('exportAnnotatedPgn', () => {
  it('includes headers, NAGs, eval comments, and game result', () => {
    const report: GameReport = {
      headers: {
        Event: 'Test',
        White: 'Alice',
        Black: 'Bob',
        Result: '1-0',
      },
      opening: { eco: 'C20', name: "King's Pawn Game" },
      white: {
        accuracy: 95,
        counts: {
          book: 1,
          best: 0,
          excellent: 0,
          good: 0,
          inaccuracy: 0,
          mistake: 0,
          blunder: 0,
          great: 0,
          brilliant: 0,
          miss: 0,
        },
      },
      black: {
        accuracy: 40,
        counts: {
          book: 0,
          best: 0,
          excellent: 0,
          good: 0,
          inaccuracy: 0,
          mistake: 0,
          blunder: 1,
          great: 0,
          brilliant: 0,
          miss: 0,
        },
      },
      moves: [
        {
          ply: 1,
          moveNumber: 1,
          color: 'w',
          san: 'e4',
          uci: 'e2e4',
          fenBefore: 'start',
          fenAfter: 'after-e4',
          classification: 'book',
          phase: 'opening',
          winPercentBefore: 50,
          winPercentAfter: 50,
          winPercentLoss: 0,
          accuracy: 100,
        },
        {
          ply: 2,
          moveNumber: 1,
          color: 'b',
          san: 'f6',
          uci: 'f7f6',
          fenBefore: 'after-e4',
          fenAfter: 'after-f6',
          classification: 'blunder',
          phase: 'opening',
          winPercentBefore: 48,
          winPercentAfter: 20,
          winPercentLoss: 28,
          accuracy: 25,
          bestMoveUci: 'e7e5',
          evalAfter: { type: 'cp', value: 210 },
        },
      ],
    };

    const pgn = exportAnnotatedPgn(report);

    expect(pgn).toContain('[ECO "C20"]');
    expect(pgn).toContain('[Opening "King\'s Pawn Game"]');
    expect(pgn).toContain('1. e4 f6 $4 { [%eval +2.10] Blunder. Best: e7e5 } 1-0');
  });
});
