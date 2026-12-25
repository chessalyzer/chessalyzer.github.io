import { describe, expect, it } from 'vitest';
import { moveAccuracy } from '../src/accuracy.js';
import { classifyMove, isMaterialSacrifice } from '../src/classify.js';
import { detectGamePhase } from '../src/phase.js';
import type { EngineLine } from '../src/types.js';

describe('detectGamePhase', () => {
  it('detects opening, middlegame, and endgame', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(detectGamePhase(startFen, 4)).toBe('opening');
    expect(detectGamePhase(startFen, 20)).toBe('middlegame');

    const endgameFen = '4k3/8/8/8/8/8/4R3/4K3 w - - 0 40';
    expect(detectGamePhase(endgameFen, 79)).toBe('endgame');
  });
});

describe('moveAccuracy', () => {
  it('returns 100 for 0 win% loss and decays smoothly', () => {
    expect(moveAccuracy(0)).toBe(100);
    expect(moveAccuracy(5)).toBeGreaterThan(75);
    expect(moveAccuracy(5)).toBeLessThan(85);
    expect(moveAccuracy(25)).toBeLessThan(35);
  });
});

describe('classifyMove', () => {
  const baseLine: EngineLine = {
    multipv: 1,
    depth: 16,
    score: { type: 'cp', value: 50 },
    pv: ['e2e4'],
  };

  it('classifies book and best moves', () => {
    expect(
      classifyMove({
        isBook: true,
        playedUci: 'e2e4',
        linesBefore: [baseLine],
        evalBefore: { type: 'cp', value: 20 },
        evalAfter: { type: 'cp', value: 20 },
        winPercentLoss: 0,
        mover: 'w',
      })
    ).toBe('book');

    expect(
      classifyMove({
        isBook: false,
        playedUci: 'e2e4',
        bestMoveUci: 'e2e4',
        linesBefore: [baseLine],
        evalBefore: { type: 'cp', value: 50 },
        evalAfter: { type: 'cp', value: 50 },
        winPercentLoss: 0,
        mover: 'w',
      })
    ).toBe('best');
  });

  it('classifies standard win% loss tiers', () => {
    const make = (winPercentLoss: number) =>
      classifyMove({
        isBook: false,
        playedUci: 'd2d4',
        bestMoveUci: 'e2e4',
        linesBefore: [baseLine],
        evalBefore: { type: 'cp', value: 50 },
        evalAfter: { type: 'cp', value: 0 },
        winPercentLoss,
        mover: 'w',
      });

    expect(make(1.5)).toBe('excellent');
    expect(make(4)).toBe('good');
    expect(make(8)).toBe('inaccuracy');
    expect(make(15)).toBe('mistake');
    expect(make(25)).toBe('blunder');
  });

  it('classifies great (only move) when 2nd best line drops sharply', () => {
    const lines: EngineLine[] = [
      { multipv: 1, depth: 16, score: { type: 'cp', value: 150 }, pv: ['d1h5'] },
      { multipv: 2, depth: 16, score: { type: 'cp', value: -50 }, pv: ['e2e4'] },
    ];
    expect(
      classifyMove({
        isBook: false,
        playedUci: 'd1h5',
        bestMoveUci: 'd1h5',
        linesBefore: lines,
        evalBefore: { type: 'cp', value: 150 },
        evalAfter: { type: 'cp', value: 150 },
        winPercentLoss: 0,
        mover: 'w',
      })
    ).toBe('great');
  });

  it('classifies miss after opponent mistake or blunder', () => {
    expect(
      classifyMove({
        isBook: false,
        playedUci: 'a2a3',
        bestMoveUci: 'd1h5',
        linesBefore: [baseLine],
        evalBefore: { type: 'cp', value: 250 },
        evalAfter: { type: 'cp', value: 20 },
        winPercentLoss: 15,
        mover: 'w',
        previousMoveClassification: 'blunder',
      })
    ).toBe('miss');
  });

  it('classifies brilliant when sacrificing material as the best move', () => {
    // White sacrifices bishop on h7 (Bxh7+ with Kxh7 possible)
    const fenBefore = 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1';
    expect(isMaterialSacrifice(fenBefore, 'c4f7')).toBe(true);

    expect(
      classifyMove({
        isBook: false,
        playedUci: 'c4f7',
        bestMoveUci: 'c4f7',
        linesBefore: [{ multipv: 1, depth: 16, score: { type: 'cp', value: 120 }, pv: ['c4f7'] }],
        evalBefore: { type: 'cp', value: 120 },
        evalAfter: { type: 'cp', value: 120 },
        winPercentLoss: 0,
        mover: 'w',
        isSacrifice: true,
      })
    ).toBe('brilliant');
  });
});
