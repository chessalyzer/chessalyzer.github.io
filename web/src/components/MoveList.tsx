import type { MoveAnalysis } from '@chessalyzer/engine';
import { CLASSIFICATION_META } from '../badges.js';

export interface MoveListProps {
  moves: MoveAnalysis[];
  selectedPly: number;
  onSelectPly: (ply: number) => void;
}

export function MoveList({ moves, selectedPly, onSelectPly }: MoveListProps) {
  const rows: Array<{ moveNumber: number; white?: MoveAnalysis; black?: MoveAnalysis }> = [];

  for (const move of moves) {
    const last = rows[rows.length - 1];
    if (move.color === 'w' || !last || last.moveNumber !== move.moveNumber) {
      rows.push({
        moveNumber: move.moveNumber,
        ...(move.color === 'w' ? { white: move } : { black: move }),
      });
    } else {
      last.black = move;
    }
  }

  return (
    <div className="move-list">
      {rows.map((row) => (
        <div key={row.moveNumber} className="move-row">
          <span className="move-num">{row.moveNumber}.</span>
          {row.white ? (
            <button
              type="button"
              className={`move-btn ${selectedPly === row.white.ply ? 'active' : ''}`}
              onClick={() => onSelectPly(row.white!.ply)}
            >
              <span>{row.white.san}</span>
              <img
                className="move-badge-img"
                src={CLASSIFICATION_META[row.white.classification].iconUrl}
                alt={CLASSIFICATION_META[row.white.classification].label}
                title={CLASSIFICATION_META[row.white.classification].label}
              />
            </button>
          ) : (
            <span className="move-empty">...</span>
          )}
          {row.black && (
            <button
              type="button"
              className={`move-btn ${selectedPly === row.black.ply ? 'active' : ''}`}
              onClick={() => onSelectPly(row.black!.ply)}
            >
              <span>{row.black.san}</span>
              <img
                className="move-badge-img"
                src={CLASSIFICATION_META[row.black.classification].iconUrl}
                alt={CLASSIFICATION_META[row.black.classification].label}
                title={CLASSIFICATION_META[row.black.classification].label}
              />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
