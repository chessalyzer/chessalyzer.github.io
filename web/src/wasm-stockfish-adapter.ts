import {
  parseUciInfoLine,
  sideToMoveFromFen,
  type EngineAdapter,
  type EngineLine,
  type EvaluateOptions,
} from '@chessalyzer/engine';

export class WasmStockfishAdapter implements EngineAdapter {
  private worker: Worker | null = null;
  private currentMultiPv = 1;
  private queue: Promise<void> = Promise.resolve();
  private listeners = new Set<(line: string) => void>();

  async init(): Promise<void> {
    if (this.worker) return;

    const canUseThreads =
      typeof SharedArrayBuffer !== 'undefined' && Boolean(globalThis.crossOriginIsolated);
    const workerPath = canUseThreads
      ? './stockfish/stockfish-19-lite.js'
      : './stockfish/stockfish-19-lite-single.js';

    const worker = new Worker(workerPath);
    worker.onmessage = (event: MessageEvent<unknown>) => {
      const text = String(event.data);
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        for (const listener of this.listeners) {
          listener(trimmed);
        }
      }
    };

    this.worker = worker;
    await this.sendAndWait('uci', (line) => line === 'uciok');
    if (canUseThreads) {
      const threads = Math.max(1, Math.min(8, navigator.hardwareConcurrency || 2));
      this.send(`setoption name Threads value ${threads}`);
    }
    await this.sendAndWait('isready', (line) => line === 'readyok');
  }

  evaluate(fen: string, options: EvaluateOptions = {}): Promise<EngineLine[]> {
    const task = this.queue.then(() => this.runEvaluate(fen, options));
    this.queue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }

  private async runEvaluate(fen: string, options: EvaluateOptions): Promise<EngineLine[]> {
    if (!this.worker) {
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
        : `go depth ${options.depth ?? 12}`;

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
    if (!this.worker) return;
    this.send('quit');
    this.worker.terminate();
    this.worker = null;
    this.listeners.clear();
  }

  private send(command: string): void {
    if (!this.worker) {
      throw new Error('Stockfish Web Worker is not initialized');
    }
    this.worker.postMessage(command);
  }

  private sendAndWait(command: string, predicate: (line: string) => boolean): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (!this.worker) {
        reject(new Error('Stockfish Web Worker is not initialized'));
        return;
      }

      const onLine = (line: string) => {
        if (predicate(line)) {
          this.listeners.delete(onLine);
          resolve();
        }
      };

      this.listeners.add(onLine);
      this.send(command);
    });
  }
}
