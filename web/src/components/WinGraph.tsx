import type { MoveAnalysis } from '@chessalyzer/engine';
import { scoreToWinPercent } from '@chessalyzer/engine';

export interface WinGraphProps {
  moves: MoveAnalysis[];
  selectedPly: number;
  onSelectPly: (ply: number) => void;
}

export function WinGraph({ moves, selectedPly, onSelectPly }: WinGraphProps) {
  if (moves.length === 0) return null;

  const width = 400;
  const height = 84;
  const points = [
    { ply: 0, whitePct: 50 },
    ...moves.map((m) => ({
      ply: m.ply,
      whitePct: m.evalAfter ? scoreToWinPercent(m.evalAfter) : 50,
    })),
  ];

  const xFor = (ply: number) => (ply / moves.length) * width;
  const yFor = (whitePct: number) => height - (whitePct / 100) * height;

  const polyPoints = points.map((p) => `${xFor(p.ply).toFixed(1)},${yFor(p.whitePct).toFixed(1)}`).join(' ');
  const areaPoints = `0,${height} ${polyPoints} ${width},${height}`;
  const active = points[selectedPly] ?? points[0];

  return (
    <div className="win-graph-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="win-graph"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          onSelectPly(Math.round(ratio * moves.length));
        }}
      >
        <rect x="0" y="0" width={width} height={height / 2} fill="#262421" />
        <rect x="0" y={height / 2} width={width} height={height / 2} fill="#1c1a18" />
        <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke="#444" strokeDasharray="3 3" />
        <polygon points={areaPoints} fill="rgba(255, 255, 255, 0.22)" />
        <polyline points={polyPoints} fill="none" stroke="#ffffff" strokeWidth="1.8" />
        {active && (
          <circle
            cx={xFor(active.ply)}
            cy={yFor(active.whitePct)}
            r="4"
            fill="#81b64c"
            stroke="#fff"
            strokeWidth="1.5"
          />
        )}
      </svg>
    </div>
  );
}
