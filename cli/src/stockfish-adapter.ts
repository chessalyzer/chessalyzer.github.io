import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface, type Interface } from 'node:readline';
import {
  parseUciInfoLine,
  sideToMoveFromFen,
  type EngineAdapter,
  type EngineLine,
  type EvaluateOptions,
} from '@chessalyzer/engine';

export interface NodeStockfishOptions {
  /** Path to a native Stockfish binary. Defaults to `STOCKFISH_PATH` or the bundled `stockfish` npm package. */
  enginePath?: string;
  threads?: number;
  hashMb?: number;
}

function resolveDefaultStockfishScript(): string {
  const require = createRequire(import.meta.url);
  const findEngine = require('stockfish/scripts/findEngine.js') as (path?: string) => string;
  return findEngine();
}

export class NodeStockfishAdapter implements EngineAdapter {
  private readonly options: NodeStockfishOptions;
  private proc: ChildProcessWithoutNullStreams | null = null;
  private rl: Interface | null = null;
  private currentMultiPv = 1;
  private queue: Promise<void> = Promise.resolve();
  private lineListeners = new Set<(line: string) => void>();

  constructor(options: NodeStockfishOptions = {}) {
    this.options = options;
  }

  async init(): Promise<void> {
    if (this.proc) return;

    const customBinary = this.options.enginePath ?? process.env.STOCKFISH_PATH;
    const proc = customBinary
      ? spawn(customBinary, [], { stdio: ['pipe', 'pipe', 'pipe'] })
      : spawn(process.execPath, [resolveDefaultStockfishScript()], {
          stdio: ['pipe', 'pipe', 'pipe'],
        });

    this.proc = proc;
    this.rl = createInterface({ input: proc.stdout, crlfDelay: Infinity });
    this.rl.on('line', (line) => {
      for (const listener of this.lineListeners) {
        listener(line);
      }
    });

    await this.sendAndWait('uci', (line) => line === 'uciok');

    if (this.options.threads !== undefined) {
      this.send(`setoption name Threads value ${this.options.threads}`);
    }
    if (this.options.hashMb !== undefined) {
      this.send(`setoption name Hash value ${this.options.hashMb}`);
    }

    await this.sendAndWait('isready', (line) => line === 'readyok');
  }

  evaluate(fen: string, options: EvaluateOptions = {}): Promise<EngineLine[]> {
    const task = this.queue.then(() => this.runEvaluate(fen, options));
    // Keep the queue alive even if a single evaluation rejects.
    this.queue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }

  private async runEvaluate(fen: string, options: EvaluateOptions): Promise<EngineLine[]> {
    if (!this.proc) {
      await this.init();
    }

    const multiPv = options.multiPv ?? 1;
    if (multiPv !== this.currentMultiPv) {
      this.send(`setoption name MultiPV value ${multiPv}`);
      await this.sendAndWait('isready', (line) => line === 'readyok');
      this.currentMultiPv = multiPv;
    }

    const sideToMove = sideToMoveFromFen(fen);
    const linesByPv = new Map<number, EngineLine>();

    this.send(`position fen ${fen}`);

    const goCmd =
      options.movetimeMs !== undefined
        ? `go movetime ${options.movetimeMs}`
        : `go depth ${options.depth ?? 14}`;

    await this.sendAndWait(goCmd, (line) => {
      const parsed = parseUciInfoLine(line, sideToMove);
      if (parsed) {
        linesByPv.set(parsed.multipv, parsed);
      }
      return line.startsWith('bestmove ');
    });

    return Array.from(linesByPv.values()).sort((a, b) => a.multipv - b.multipv);
  }

  async quit(): Promise<void> {
    if (!this.proc) return;

    const proc = this.proc;
    this.proc = null;

    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        proc.kill();
        resolve();
      }, 500);

      proc.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });

      try {
        proc.stdin.write('quit\n');
      } catch {
        clearTimeout(timer);
        resolve();
      }
    });

    this.rl?.close();
    this.rl = null;
    this.lineListeners.clear();
  }

  private send(command: string): void {
    if (!this.proc) {
      throw new Error('Stockfish process is not initialized');
    }
    this.proc.stdin.write(`${command}\n`);
  }

  private sendAndWait(command: string, predicate: (line: string) => boolean): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const proc = this.proc;
      if (!proc) {
        reject(new Error('Stockfish process is not initialized'));
        return;
      }

      const onLine = (line: string) => {
        if (predicate(line)) {
          cleanup();
          resolve();
        }
      };

      const onExit = (code: number | null) => {
        cleanup();
        reject(new Error(`Stockfish exited unexpectedly with code ${code ?? 'null'}`));
      };

      const cleanup = () => {
        this.lineListeners.delete(onLine);
        proc.off('exit', onExit);
      };

      this.lineListeners.add(onLine);
      proc.once('exit', onExit);
      this.send(command);
    });
  }
}
