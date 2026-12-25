#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  analyzeGame,
  exportAnnotatedPgn,
  parsePgn,
  type EngineAdapter,
  type EngineScore,
  type GameReport,
  type MoveClassification,
} from '@chessalyzer/engine';
import { CachedEngineAdapter } from './eval-cache.js';
import { loadDefaultOpeningBook } from './openings-loader.js';
import { NodeStockfishAdapter } from './stockfish-adapter.js';

type OutputFormat = 'summary' | 'table' | 'json' | 'pgn';

function formatScore(score: EngineScore): string {
  if (score.type === 'mate') {
    return score.value > 0 ? `+M${score.value}` : `-M${Math.abs(score.value)}`;
  }
  const pawns = (score.value / 100).toFixed(2);
  return score.value >= 0 ? `+${pawns}` : pawns;
}

function getArgString(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function getArgNumber(args: string[], flag: string): number | undefined {
  const raw = getArgString(args, flag);
  if (raw === undefined) return undefined;
  const val = Number(raw);
  return Number.isFinite(val) ? val : undefined;
}

const KEY_CLASSIFICATIONS = new Set<MoveClassification>([
  'brilliant',
  'great',
  'miss',
  'mistake',
  'blunder',
]);

function formatSummary(report: GameReport): string {
  const lines: string[] = [];
  const white = report.headers.White ?? 'White';
  const black = report.headers.Black ?? 'Black';
  lines.push(`${white} vs ${black}`);
  if (report.opening) {
    lines.push(`Opening: [${report.opening.eco}] ${report.opening.name}`);
  }
  lines.push(`Accuracy: White ${report.white.accuracy}% | Black ${report.black.accuracy}%`);
  lines.push(`White counts: ${JSON.stringify(report.white.counts)}`);
  lines.push(`Black counts: ${JSON.stringify(report.black.counts)}`);

  const keyMoves = report.moves.filter((m) => KEY_CLASSIFICATIONS.has(m.classification));
  if (keyMoves.length > 0) {
    lines.push('');
    lines.push('Key moments:');
    for (const m of keyMoves) {
      const prefix = m.color === 'w' ? `${m.moveNumber}.` : `${m.moveNumber}...`;
      const evalStr = m.evalAfter ? ` (${formatScore(m.evalAfter)})` : '';
      lines.push(
        `  ${prefix} ${m.san} [${m.classification.toUpperCase()}]${evalStr}` +
          (m.bestMoveUci ? ` — best: ${m.bestMoveUci}` : '')
      );
    }
  }
  return lines.join('\n') + '\n';
}

function formatTable(report: GameReport): string {
  const header = 'Move      | Phase      | Eval    | WinLoss | Class       | Best';
  const divider = '----------|------------|---------|---------|-------------|------';
  const rows = report.moves.map((m) => {
    const moveLabel = (m.color === 'w' ? `${m.moveNumber}. ${m.san}` : `${m.moveNumber}... ${m.san}`).padEnd(9);
    const phase = m.phase.padEnd(10);
    const evalStr = (m.evalAfter ? formatScore(m.evalAfter) : 'book').padEnd(7);
    const loss = `${m.winPercentLoss.toFixed(1)}%`.padEnd(7);
    const cls = m.classification.padEnd(11);
    const best = m.bestMoveUci ?? '-';
    return `${moveLabel} | ${phase} | ${evalStr} | ${loss} | ${cls} | ${best}`;
  });
  return [header, divider, ...rows].join('\n') + '\n';
}

function findTargetPgnArg(args: string[]): string | undefined {
  const valueFlags = new Set(['--ply', '--depth', '--multipv', '--format', '--out']);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) continue;
    if (valueFlags.has(arg)) {
      i++;
      continue;
    }
    if (!arg.startsWith('--')) {
      return arg;
    }
  }
  return undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const target = findTargetPgnArg(args);
  if (!target) {
    console.error(
      'Usage: chessalyzer <path-to-pgn> [--analyze] [--format summary|table|json|pgn] [--out <file>] [--no-cache] [--eval] [--ply <n>] [--depth <n>] [--multipv <n>]'
    );
    process.exit(1);
  }

  const pgn = readFileSync(resolve(target), 'utf8');
  const book = loadDefaultOpeningBook();

  if (args.includes('--analyze')) {
    const depth = getArgNumber(args, '--depth') ?? 10;
    const multiPv = getArgNumber(args, '--multipv') ?? 2;
    const format = (getArgString(args, '--format') ?? 'summary') as OutputFormat;
    const outPath = getArgString(args, '--out');
    const useCache = !args.includes('--no-cache');

    const baseEngine = new NodeStockfishAdapter();
    const engine: EngineAdapter = useCache ? new CachedEngineAdapter(baseEngine) : baseEngine;

    try {
      await engine.init();
      const report = await analyzeGame(pgn, engine, {
        depth,
        multiPv,
        ...(book ? { openingBook: book } : {}),
        onProgress(done, total) {
          if (format !== 'json' && !outPath) {
            process.stderr.write(`\rAnalyzing... ${done}/${total} half-moves`);
          }
        },
      });
      if (format !== 'json' && !outPath) {
        process.stderr.write('\n\n');
      }

      let output: string;
      if (format === 'json') {
        output = JSON.stringify(report, null, 2) + '\n';
      } else if (format === 'pgn') {
        output = exportAnnotatedPgn(report);
      } else if (format === 'table') {
        output = formatTable(report);
      } else {
        output = formatSummary(report);
      }

      if (outPath) {
        writeFileSync(resolve(outPath), output, 'utf8');
        console.log(`Wrote ${format} output to ${outPath}`);
      } else {
        process.stdout.write(output);
      }
    } finally {
      await engine.quit();
    }
    return;
  }

  const game = parsePgn(pgn);
  const white = game.headers.White ?? 'White';
  const black = game.headers.Black ?? 'Black';
  console.log(`Loaded game: ${white} vs ${black} (${game.moves.length} half-moves)`);

  if (book) {
    const opening = book.matchGame(game.moves);
    if (opening) {
      console.log(`Opening: [${opening.eco}] ${opening.name} (book through ply ${opening.bookPlyCount})`);
    }
  }

  const shouldEval = args.includes('--eval') || args.includes('--ply');
  if (!shouldEval) return;

  const ply = getArgNumber(args, '--ply') ?? game.moves.length;
  const depth = getArgNumber(args, '--depth') ?? 12;
  const multiPv = getArgNumber(args, '--multipv') ?? 3;

  const move = ply === 0 ? undefined : game.moves[ply - 1];
  const fen = ply === 0 ? game.initialFen : move?.fenAfter;
  if (!fen) {
    console.error(`Invalid ply ${ply} (game has ${game.moves.length} half-moves)`);
    process.exit(1);
  }

  const engine = new NodeStockfishAdapter();
  try {
    await engine.init();
    const lines = await engine.evaluate(fen, { depth, multiPv });
    console.log(`\nEvaluation at ply ${ply}${move ? ` (after ${move.san})` : ''} [depth ${depth}]:`);
    for (const line of lines) {
      console.log(`  #${line.multipv} (${formatScore(line.score)}): ${line.pv.slice(0, 6).join(' ')}`);
    }
  } finally {
    await engine.quit();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
