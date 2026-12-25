import type { MoveClassification } from '@chessalyzer/engine';

export interface ClassificationBadgeMeta {
  label: string;
  symbol: string;
  color: string;
  iconUrl: string;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationBadgeMeta> = {
  brilliant: { label: 'Brilliant', symbol: '!!', color: '#1baca6', iconUrl: './assets/badges/brilliant.svg' },
  great: { label: 'Great', symbol: '!', color: '#5c8bb0', iconUrl: './assets/badges/great.svg' },
  best: { label: 'Best', symbol: '★', color: '#81b64c', iconUrl: './assets/badges/best.svg' },
  excellent: { label: 'Excellent', symbol: '✓', color: '#96bc4b', iconUrl: './assets/badges/excellent.svg' },
  good: { label: 'Good', symbol: '•', color: '#7fa650', iconUrl: './assets/badges/good.svg' },
  book: { label: 'Book', symbol: 'B', color: '#a88865', iconUrl: './assets/badges/book.svg' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', color: '#e6b800', iconUrl: './assets/badges/inaccuracy.svg' },
  mistake: { label: 'Mistake', symbol: '?', color: '#e6912c', iconUrl: './assets/badges/mistake.svg' },
  miss: { label: 'Miss', symbol: '✕', color: '#ee6b55', iconUrl: './assets/badges/miss.svg' },
  blunder: { label: 'Blunder', symbol: '??', color: '#ca3431', iconUrl: './assets/badges/blunder.svg' },
};
