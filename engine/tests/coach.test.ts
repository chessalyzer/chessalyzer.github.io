import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  detectFork,
  generateCoachMessage,
  pvToSan,
  uciToSan,
} from '../src/coach.js';

describe('coach', () => {
  it('converts UCI moves and PVs to SAN', () => {
    const startFen = new Chess().fen();
    expect(uciToSan(startFen, 'e2e4')).toBe('e4');
    expect(uciToSan(startFen, 'g1f3')).toBe('Nf3');
    expect(pvToSan(startFen, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])).toEqual([
      'e4',
      'e5',
      'Nf3',
      'Nc6',
    ]);
  });

  it('formats book moves with optional opening name', () => {
    const chess = new Chess();
    const fenBefore = chess.fen();
    chess.move('e4');
    const fenAfter = chess.fen();

    expect(
      generateCoachMessage({
        san: 'e4',
        uci: 'e2e4',
        color: 'w',
        fenBefore,
        fenAfter,
        classification: 'book',
        phase: 'opening',
        winPercentLoss: 0,
        openingName: 'Ruy Lopez',
      })
    ).toBe('e4 is a book move in the Ruy Lopez.');
  });

  it('detects checkmate', () => {
    // Fool's mate: 1. f3 e5 2. g4 Qh4#
    const chess = new Chess();
    chess.move('f3');
    chess.move('e5');
    chess.move('g4');
    const fenBefore = chess.fen();
    chess.move('Qh4#');
    const fenAfter = chess.fen();

    expect(
      generateCoachMessage({
        san: 'Qh4#',
        uci: 'd8h4',
        color: 'b',
        fenBefore,
        fenAfter,
        classification: 'best',
        phase: 'opening',
        winPercentLoss: 0,
      })
    ).toBe('Qh4# delivers checkmate!');
  });

  it('explains a blunder that hangs a piece via playedPv', () => {
    // White plays Nf3?? leaving the knight hanging to Bxf3 or Qxf3; here let's set up a clear hanging rook
    // White rook on a1 moves to d4, where black bishop on g7 can capture it: Bxf3/Bxd4
    const fenBefore = '4k3/6b1/8/8/8/8/8/3R2K1 w - - 0 1';
    const chess = new Chess(fenBefore);
    chess.move('Rd4');
    const fenAfter = chess.fen();

    const msg = generateCoachMessage({
      san: 'Rd4',
      uci: 'd1d4',
      color: 'w',
      fenBefore,
      fenAfter,
      classification: 'blunder',
      phase: 'endgame',
      winPercentLoss: 45,
      bestMoveUci: 'g1f2',
      bestMoveSan: 'Kf2',
      playedPv: ['g7d4'],
      evalBefore: { type: 'cp', value: 400 },
      evalAfter: { type: 'cp', value: -200 },
    });

    expect(msg).toContain('Rd4 is a blunder');
    expect(msg).toContain('loses a rook');
    expect(msg).toContain('better was Kf2');
  });

  it('detects a knight fork', () => {
    // White knight moves to c7, forking Black king on e8 and Black rook on a8
    const fenBefore = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
    const chess = new Chess(fenBefore);
    chess.move('Nc7+');
    const fenAfter = chess.fen();

    const targets = detectFork(fenAfter, 'c7', 'w');
    expect(targets).toContain('k');
    expect(targets).toContain('r');

    const msg = generateCoachMessage({
      san: 'Nc7+',
      uci: 'b5c7',
      color: 'w',
      fenBefore,
      fenAfter,
      classification: 'great',
      phase: 'endgame',
      winPercentLoss: 0,
    });

    expect(msg).toContain('forking');
  });

  it('detects missed forced checkmate', () => {
    const fenBefore = '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1';
    const chess = new Chess(fenBefore);
    chess.move('Kf1');
    const fenAfter = chess.fen();

    const msg = generateCoachMessage({
      san: 'Kf1',
      uci: 'g1f1',
      color: 'w',
      fenBefore,
      fenAfter,
      classification: 'blunder',
      phase: 'endgame',
      winPercentLoss: 50,
      bestMoveUci: 'e1e8',
      bestMoveSan: 'Re8#',
      evalBefore: { type: 'mate', value: 1 },
      evalAfter: { type: 'cp', value: 0 },
    });

    expect(msg).toContain('forced checkmate in 1');
    expect(msg).toContain('Re8#');
  });

  it('detects castling in positive moves', () => {
    const fenBefore = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const chess = new Chess(fenBefore);
    chess.move('O-O');
    const fenAfter = chess.fen();

    const msg = generateCoachMessage({
      san: 'O-O',
      uci: 'e1g1',
      color: 'w',
      fenBefore,
      fenAfter,
      classification: 'best',
      phase: 'opening',
      winPercentLoss: 0,
    });

    expect(msg).toBe('O-O castles to bring the king to safety.');
  });
});
