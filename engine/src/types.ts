export type Color = 'w' | 'b';

export type MoveClassification =
  | 'book'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'great'
  | 'brilliant'
  | 'miss';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

/**
 * Engine evaluation score normalized to White's perspective.
 * Positive values favor White; negative values favor Black.
 */
export type EngineScore =
  | { type: 'cp'; value: number }
  | { type: 'mate'; value: number };

export interface EngineLine {
  /** 1-based principal variation index (1 = best line). */
  multipv: number;
  depth: number;
  score: EngineScore;
  /** Principal variation as UCI move strings (e.g. ["e2e4", "e7e5"]). */
  pv: string[];
  nodes?: number;
  nps?: number;
}

export interface EvaluateOptions {
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
}

/**
 * Environment-agnostic chess engine interface.
 * Implement with Node child_process for CLI or stockfish.wasm Web Worker for the browser.
 */
export interface EngineAdapter {
  init(): Promise<void>;
  evaluate(fen: string, options?: EvaluateOptions): Promise<EngineLine[]>;
  quit(): Promise<void>;
}

export interface ParsedMove {
  /** 1-based half-move index. */
  ply: number;
  /** 1-based full move number. */
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
}

export interface ParsedGame {
  headers: Record<string, string>;
  initialFen: string;
  moves: ParsedMove[];
}

export interface MoveAnalysis extends ParsedMove {
  classification: MoveClassification;
  phase: GamePhase;
  winPercentBefore: number;
  winPercentAfter: number;
  winPercentLoss: number;
  accuracy: number;
  bestMoveUci?: string;
  bestMoveSan?: string;
  bestPv?: string[];
  playedPv?: string[];
  evalBefore?: EngineScore;
  evalAfter?: EngineScore;
  coachMessage?: string;
}

export interface PlayerSummary {
  accuracy: number;
  counts: Record<MoveClassification, number>;
}

export interface GameReport {
  headers: Record<string, string>;
  opening?: {
    eco?: string;
    name?: string;
  };
  white: PlayerSummary;
  black: PlayerSummary;
  moves: MoveAnalysis[];
}
