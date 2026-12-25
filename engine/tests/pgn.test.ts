import { describe, expect, it } from 'vitest';
import { parsePgn } from '../src/pgn.js';

describe('parsePgn', () => {
  it('parses headers and moves with before/after FENs', () => {
    const pgn = `[Event "Test Game"]
[White "Alice"]
[Black "Bob"]

1. e4 e5 2. Nf3 Nc6 1-0`;

    const game = parsePgn(pgn);

    expect(game.headers.Event).toBe('Test Game');
    expect(game.headers.White).toBe('Alice');
    expect(game.moves).toHaveLength(4);

    expect(game.moves[0]).toMatchObject({
      ply: 1,
      moveNumber: 1,
      color: 'w',
      san: 'e4',
      uci: 'e2e4',
    });

    expect(game.moves[3]).toMatchObject({
      ply: 4,
      moveNumber: 2,
      color: 'b',
      san: 'Nc6',
      uci: 'b8c6',
    });

    expect(game.moves[0]?.fenAfter).toBe(game.moves[1]?.fenBefore);
  });

  it('throws on invalid PGN', () => {
    expect(() => parsePgn('1. Zz9')).toThrow();
  });
});
