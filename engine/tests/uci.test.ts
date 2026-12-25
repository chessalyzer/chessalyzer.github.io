import { describe, expect, it } from 'vitest';
import { parseUciInfoLine, sideToMoveFromFen } from '../src/uci.js';

describe('sideToMoveFromFen', () => {
  it('extracts w or b from a valid FEN', () => {
    expect(sideToMoveFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe('w');
    expect(sideToMoveFromFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toBe('b');
  });

  it('throws on invalid FEN', () => {
    expect(() => sideToMoveFromFen('invalid')).toThrow();
  });
});

describe('parseUciInfoLine', () => {
  it('parses cp score for White without flipping', () => {
    const line =
      'info depth 18 seldepth 24 multipv 1 score cp 42 nodes 123456 nps 987654 pv e2e4 e7e5 g1f3';
    expect(parseUciInfoLine(line, 'w')).toEqual({
      multipv: 1,
      depth: 18,
      score: { type: 'cp', value: 42 },
      pv: ['e2e4', 'e7e5', 'g1f3'],
      nodes: 123456,
      nps: 987654,
    });
  });

  it('normalizes cp score to White perspective when Black is to move', () => {
    const line = 'info depth 15 multipv 2 score cp 135 pv d7d5 e4d5';
    expect(parseUciInfoLine(line, 'b')).toEqual({
      multipv: 2,
      depth: 15,
      score: { type: 'cp', value: -135 },
      pv: ['d7d5', 'e4d5'],
    });
  });

  it('normalizes mate scores for both sides', () => {
    const whiteMate = 'info depth 20 score mate 3 pv d1h5 g7g6 h5e5';
    expect(parseUciInfoLine(whiteMate, 'w')?.score).toEqual({ type: 'mate', value: 3 });

    const blackMate = 'info depth 20 score mate 2 pv d8h4 g2g3 h4e4';
    expect(parseUciInfoLine(blackMate, 'b')?.score).toEqual({ type: 'mate', value: -2 });
  });

  it('returns null for non-evaluation info lines', () => {
    expect(parseUciInfoLine('info string NNUE evaluation using nn-123.nnue', 'w')).toBeNull();
    expect(parseUciInfoLine('info depth 12 currmove e2e4 currmovenumber 1', 'w')).toBeNull();
    expect(parseUciInfoLine('bestmove e2e4 ponder e7e5', 'w')).toBeNull();
  });
});
