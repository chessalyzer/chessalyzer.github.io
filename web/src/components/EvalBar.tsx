import { scoreToWinPercent, type EngineScore } from '@chessalyzer/engine';

export interface EvalBarProps {
  score?: EngineScore;
  orientation: 'white' | 'black';
}

function formatEvalLabel(score?: EngineScore): string {
  if (!score) return '0.0';
  if (score.type === 'mate') {
    return `M${Math.abs(score.value)}`;
  }
  const pawns = Math.abs(score.value) / 100;
  return pawns >= 10 ? pawns.toFixed(0) : pawns.toFixed(1);
}

export function EvalBar({ score, orientation }: EvalBarProps) {
  const whitePct = score ? scoreToWinPercent(score) : 50;
  const clamped = Math.max(4, Math.min(96, whitePct));
  const label = formatEvalLabel(score);
  const whiteAhead = !score || (score.type === 'mate' ? score.value > 0 : score.value >= 0);

  return (
    <div className="eval-bar" aria-label={`Evaluation ${label}`}>
      <div
        className="eval-bar-fill"
        style={{
          height: `${clamped}%`,
          top: orientation === 'white' ? 'auto' : 0,
          bottom: orientation === 'white' ? 0 : 'auto',
        }}
      />
      <span className={`eval-bar-label ${whiteAhead ? 'white-ahead' : 'black-ahead'}`}>
        {label}
      </span>
    </div>
  );
}
