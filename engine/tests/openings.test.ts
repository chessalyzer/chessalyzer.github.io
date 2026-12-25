import { describe, expect, it } from 'vitest';
import { createOpeningBook, parseOpeningTsv } from '../src/openings.js';

const SAMPLE_TSV = `eco\tname\tpgn
C20\tKing's Pawn Game\t1. e4 e5
C44\tKing's Knight Opening\t1. e4 e5 2. Nf3 Nc6
C60\tRuy Lopez\t1. e4 e5 2. Nf3 Nc6 3. Bb5
`;

describe('parseOpeningTsv & OpeningBook', () => {
  it('parses Lichess TSV rows and strips move numbers', () => {
    const entries = parseOpeningTsv(SAMPLE_TSV);
    expect(entries).toHaveLength(3);
    expect(entries[2]).toEqual({
      eco: 'C60',
      name: 'Ruy Lopez',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
    });
  });

  it('matches the longest opening prefix in a game', () => {
    const book = createOpeningBook([SAMPLE_TSV]);
    const match = book.matchGame([
      { san: 'e4' },
      { san: 'e5' },
      { san: 'Nf3' },
      { san: 'Nc6' },
      { san: 'Bb5' },
      { san: 'a6' },
    ]);

    expect(match).toEqual({
      eco: 'C60',
      name: 'Ruy Lopez',
      bookPlyCount: 5,
    });
  });

  it('returns null when no opening matches', () => {
    const book = createOpeningBook([SAMPLE_TSV]);
    expect(book.matchGame([{ san: 'd4' }])).toBeNull();
  });
});
