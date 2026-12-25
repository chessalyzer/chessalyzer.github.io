import { useEffect, useRef } from 'react';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Key } from 'chessground/types';
import type { DrawShape } from 'chessground/draw';
import type { MoveClassification } from '@chessalyzer/engine';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import { CLASSIFICATION_META } from '../badges.js';

export interface ChessboardProps {
  fen: string;
  orientation: 'white' | 'black';
  lastMoveUci?: string;
  bestMoveUci?: string;
  classification?: MoveClassification;
}

function buildBadgeSvg(classification: MoveClassification): string {
  const meta = CLASSIFICATION_META[classification];
  if (meta.iconUrl) {
    return `<svg viewBox="0 0 100 100"><image href="${meta.iconUrl}" x="62" y="2" width="36" height="36" /></svg>`;
  }
  return `<svg viewBox="0 0 100 100">
    <circle cx="80" cy="20" r="17" fill="${meta.color}" stroke="#ffffff" stroke-width="3" />
    <text x="80" y="25" text-anchor="middle" font-family="system-ui, sans-serif" font-size="17" font-weight="700" fill="#ffffff">${meta.symbol}</text>
  </svg>`;
}

export function Chessboard({
  fen,
  orientation,
  lastMoveUci,
  bestMoveUci,
  classification,
}: ChessboardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<Api | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    apiRef.current = Chessground(containerRef.current, {
      fen,
      orientation,
      viewOnly: true,
      animation: { enabled: true, duration: 180 },
      drawable: { enabled: false, visible: true },
    });

    return () => {
      apiRef.current?.destroy();
      apiRef.current = null;
    };
    // Initialize Chessground once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;

    const lastMove: [Key, Key] | undefined =
      lastMoveUci && lastMoveUci.length >= 4
        ? [lastMoveUci.slice(0, 2) as Key, lastMoveUci.slice(2, 4) as Key]
        : undefined;

    const shapes: DrawShape[] = [];
    if (bestMoveUci && bestMoveUci.length >= 4 && bestMoveUci !== lastMoveUci) {
      shapes.push({
        orig: bestMoveUci.slice(0, 2) as Key,
        dest: bestMoveUci.slice(2, 4) as Key,
        brush: 'green',
      });
    }

    if (classification && lastMove) {
      shapes.push({
        orig: lastMove[1],
        customSvg: { html: buildBadgeSvg(classification) },
      });
    }

    api.set({
      fen,
      orientation,
      lastMove: lastMove ?? [],
      drawable: { autoShapes: shapes },
    });
  }, [fen, orientation, lastMoveUci, bestMoveUci, classification]);

  return <div ref={containerRef} className="chessboard-container" />;
}
