import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { EngineAdapter, EngineLine, EvaluateOptions } from '@chessalyzer/engine';

export class CachedEngineAdapter implements EngineAdapter {
  private readonly inner: EngineAdapter;
  private readonly cachePath: string;
  private cache: Record<string, EngineLine[]> = {};
  private dirty = false;

  constructor(inner: EngineAdapter, cachePath = resolve(process.cwd(), '.chessalyzer-cache.json')) {
    this.inner = inner;
    this.cachePath = cachePath;
  }

  async init(): Promise<void> {
    if (existsSync(this.cachePath)) {
      try {
        const raw = readFileSync(this.cachePath, 'utf8');
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          this.cache = parsed as Record<string, EngineLine[]>;
        }
      } catch {
        this.cache = {};
      }
    }
    await this.inner.init();
  }

  async evaluate(fen: string, options: EvaluateOptions = {}): Promise<EngineLine[]> {
    const key = [
      fen,
      `d${options.depth ?? 14}`,
      `t${options.movetimeMs ?? ''}`,
      `pv${options.multiPv ?? 1}`,
    ].join('|');

    const hit = this.cache[key];
    if (hit) {
      return hit;
    }

    const lines = await this.inner.evaluate(fen, options);
    this.cache[key] = lines;
    this.dirty = true;
    return lines;
  }

  async quit(): Promise<void> {
    if (this.dirty) {
      mkdirSync(dirname(this.cachePath), { recursive: true });
      writeFileSync(this.cachePath, JSON.stringify(this.cache), 'utf8');
      this.dirty = false;
    }
    await this.inner.quit();
  }
}
