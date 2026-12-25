import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createOpeningBook, type OpeningBook } from '@chessalyzer/engine';

export function loadDefaultOpeningBook(): OpeningBook | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(process.cwd(), 'data', 'openings'),
    resolve(here, '..', '..', 'data', 'openings'),
  ];

  const openingsDir = candidates.find((dir) => existsSync(dir));
  if (!openingsDir) return null;

  const tsvFiles = readdirSync(openingsDir)
    .filter((file) => file.endsWith('.tsv'))
    .sort();

  if (tsvFiles.length === 0) return null;

  const contents = tsvFiles.map((file) => readFileSync(resolve(openingsDir, file), 'utf8'));
  return createOpeningBook(contents);
}
