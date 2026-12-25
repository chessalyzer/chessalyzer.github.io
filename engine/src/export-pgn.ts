import type { EngineScore, GameReport, MoveClassification } from './types.js';

const CLASSIFICATION_NAG: Partial<Record<MoveClassification, string>> = {
  great: '$1',
  mistake: '$2',
  brilliant: '$3',
  blunder: '$4',
  inaccuracy: '$6',
};

function formatEvalComment(score: EngineScore): string {
  if (score.type === 'mate') {
    return score.value > 0 ? `#${score.value}` : `#-${Math.abs(score.value)}`;
  }
  const pawns = (score.value / 100).toFixed(2);
  return score.value >= 0 ? `+${pawns}` : pawns;
}

/**
 * Exports an analyzed `GameReport` as an annotated PGN with NAGs and `[%eval ...]` comments.
 */
export function exportAnnotatedPgn(report: GameReport): string {
  const headers: Record<string, string> = { ...report.headers };
  if (report.opening?.eco && !headers.ECO) {
    headers.ECO = report.opening.eco;
  }
  if (report.opening?.name && !headers.Opening) {
    headers.Opening = report.opening.name;
  }

  const lines: string[] = [];
  for (const [key, value] of Object.entries(headers)) {
    lines.push(`[${key} "${value.replace(/"/g, '\\"')}"]`);
  }
  if (lines.length > 0) {
    lines.push('');
  }

  const tokens: string[] = [];
  for (let i = 0; i < report.moves.length; i++) {
    const move = report.moves[i];
    if (!move) continue;

    if (move.color === 'w') {
      tokens.push(`${move.moveNumber}.`);
    } else if (i === 0) {
      tokens.push(`${move.moveNumber}...`);
    }

    const nag = CLASSIFICATION_NAG[move.classification];
    tokens.push(nag ? `${move.san} ${nag}` : move.san);

    const commentParts: string[] = [];
    if (move.evalAfter) {
      commentParts.push(`[%eval ${formatEvalComment(move.evalAfter)}]`);
    }
    if (
      move.classification === 'mistake' ||
      move.classification === 'blunder' ||
      move.classification === 'miss'
    ) {
      const label = move.classification.charAt(0).toUpperCase() + move.classification.slice(1);
      commentParts.push(
        move.bestMoveUci ? `${label}. Best: ${move.bestMoveUci}` : `${label}.`
      );
    }

    if (commentParts.length > 0) {
      tokens.push(`{ ${commentParts.join(' ')} }`);
    }
  }

  const result = headers.Result ?? '*';
  tokens.push(result);

  lines.push(tokens.join(' '));
  return lines.join('\n') + '\n';
}
