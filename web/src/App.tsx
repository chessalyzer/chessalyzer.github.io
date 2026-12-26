import { useEffect, useMemo, useRef, useState } from 'react';
import {
  analyzeGame,
  createOpeningBook,
  exportAnnotatedPgn,
  type GameReport,
  type OpeningBook,
} from '@chessalyzer/engine';
import { CLASSIFICATION_META } from './badges.js';
import { Chessboard } from './components/Chessboard.js';
import { EvalBar } from './components/EvalBar.js';
import { MoveList } from './components/MoveList.js';
import { WinGraph } from './components/WinGraph.js';
import { WasmStockfishAdapter } from './wasm-stockfish-adapter.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const SAMPLE_PGN = `[Event "World Chess Championship 2014"]
[White "Carlsen, Magnus"]
[Black "Anand, Viswanathan"]
[Result "1-0"]

1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 a6 5. c4 Nf6 6. Nc3 Bb4 7. Qd3 Nc6 8. Nxc6 dxc6 9. Qxd8+ Kxd8 10. e5 Nd7 11. Bf4 Bxc3+ 12. bxc3 Kc7 13. h4 b6 14. h5 h6 15. O-O-O Bb7 16. Rd3 c5 17. Rg3 Rag8 18. Bd3 Nf8 19. Be3 g6 20. hxg6 Nxg6 21. Rh5 Bc6 22. Bc2 Kb7 23. Rg4 a5 24. Bd1 Rd8 25. Bc2 Rdg8 26. Kd2 a4 27. Ke2 a3 28. f3 Rd8 29. Ke1 Rd7 30. Bc1 Ra8 31. Ke2 Ba4 32. Be4+ Bc6 33. Bxg6 fxg6 34. Rxg6 Ba4 35. Rxe6 Rd1 36. Bxa3 Ra1 37. Ke3 Bc2 38. Re7+ 1-0`;

async function fetchOpeningBook(): Promise<OpeningBook | undefined> {
  try {
    const files = ['a.tsv', 'b.tsv', 'c.tsv', 'd.tsv', 'e.tsv'];
    const contents = await Promise.all(
      files.map(async (f) => {
        const res = await fetch(`./openings/${f}`);
        return res.ok ? res.text() : '';
      })
    );
    const nonEmpty = contents.filter((c) => c.length > 0);
    return nonEmpty.length > 0 ? createOpeningBook(nonEmpty) : undefined;
  } catch {
    return undefined;
  }
}

export function App() {
  const [pgn, setPgn] = useState(SAMPLE_PGN);
  const [depth, setDepth] = useState(10);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [report, setReport] = useState<GameReport | null>(null);
  const [selectedPly, setSelectedPly] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const openingBookRef = useRef<OpeningBook | undefined>(undefined);

  useEffect(() => {
    void fetchOpeningBook().then((book) => {
      openingBookRef.current = book;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!report) return;
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedPly((p) => Math.min(report.moves.length, p + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setSelectedPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setSelectedPly(report.moves.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [report]);

  const currentMove = useMemo(() => {
    if (!report || selectedPly === 0) return undefined;
    return report.moves[selectedPly - 1];
  }, [report, selectedPly]);

  const currentFen = currentMove ? currentMove.fenAfter : START_FEN;

  async function handleAnalyze() {
    setAnalyzing(true);
    setError(null);
    setProgress(null);
    const engine = new WasmStockfishAdapter();

    try {
      await engine.init();
      const result = await analyzeGame(pgn, engine, {
        depth,
        multiPv: 2,
        ...(openingBookRef.current ? { openingBook: openingBookRef.current } : {}),
        onProgress(done, total) {
          setProgress({ done, total });
        },
      });
      setReport(result);
      setSelectedPly(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze game');
    } finally {
      await engine.quit();
      setAnalyzing(false);
    }
  }

  function handleDownloadPgn() {
    if (!report) return;
    const text = exportAnnotatedPgn(report);
    const blob = new Blob([text], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'annotated-game.pgn';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Chessalyzer</h1>
        <div className="header-actions">
          <label className="depth-control">
            Depth
            <select value={depth} onChange={(e) => setDepth(Number(e.target.value))} disabled={analyzing}>
              <option value={8}>8 (Fast)</option>
              <option value={10}>10 (Balanced)</option>
              <option value={12}>12 (Deep)</option>
              <option value={14}>16 (Very Deep)</option>
              <option value={20}>24 (Extremely Deep)</option>
              <option value={30}>32 (Maximum)</option>
            </select>
          </label>
          <button
            type="button"
            className="btn secondary"
            onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
          >
            Flip Board
          </button>
          <button type="button" className="btn primary" onClick={handleAnalyze} disabled={analyzing}>
            {analyzing && progress
              ? `Analyzing ${progress.done}/${progress.total}...`
              : analyzing
                ? 'Starting Stockfish...'
                : 'Analyze Game'}
          </button>
        </div>
      </header>

      <main className="main-grid">
        <section className="board-section">
          <div className="board-with-eval">
            <EvalBar
              {...(currentMove?.evalAfter ? { score: currentMove.evalAfter } : {})}
              orientation={orientation}
            />
            <Chessboard
              fen={currentFen}
              orientation={orientation}
              {...(currentMove ? { lastMoveUci: currentMove.uci } : {})}
              {...(currentMove?.bestMoveUci ? { bestMoveUci: currentMove.bestMoveUci } : {})}
              {...(currentMove ? { classification: currentMove.classification } : {})}
            />
          </div>

          {report && (
            <div className="nav-controls">
              <button type="button" className="btn secondary" onClick={() => setSelectedPly(0)}>
                |&lt;
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setSelectedPly((p) => Math.max(0, p - 1))}
              >
                &lt;
              </button>
              <span className="ply-indicator">
                Move {selectedPly} / {report.moves.length}
              </span>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setSelectedPly((p) => Math.min(report.moves.length, p + 1))}
              >
                &gt;
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setSelectedPly(report.moves.length)}
              >
                &gt;|
              </button>
            </div>
          )}
        </section>

        <section className="sidebar-section">
          {error && <div className="error-banner">{error}</div>}

          {report && (
            <div className="report-card">
              <div className="players-row">
                <div>
                  <strong>{report.headers.White ?? 'White'}</strong>
                  <span className="acc-pill">{report.white.accuracy}%</span>
                </div>
                <div>
                  <strong>{report.headers.Black ?? 'Black'}</strong>
                  <span className="acc-pill">{report.black.accuracy}%</span>
                </div>
              </div>

              {report.opening && (
                <div className="opening-line">
                  [{report.opening.eco}] {report.opening.name}
                </div>
              )}

              {currentMove && (
                <div className="current-move-banner">
                  <img
                    className="move-badge-img"
                    src={CLASSIFICATION_META[currentMove.classification].iconUrl}
                    alt={CLASSIFICATION_META[currentMove.classification].label}
                  />
                  <div className="coach-text">
                    <div className="coach-message">
                      {currentMove.coachMessage ?? (
                        <>
                          <strong>{currentMove.san}</strong> is{' '}
                          {CLASSIFICATION_META[currentMove.classification].label}
                          {currentMove.bestMoveSan && currentMove.bestMoveSan !== currentMove.san
                            ? ` (Best: ${currentMove.bestMoveSan})`
                            : currentMove.bestMoveUci && currentMove.bestMoveUci !== currentMove.uci
                              ? ` (Best: ${currentMove.bestMoveUci})`
                              : ''}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <WinGraph
                moves={report.moves}
                selectedPly={selectedPly}
                onSelectPly={setSelectedPly}
              />

              <MoveList
                moves={report.moves}
                selectedPly={selectedPly}
                onSelectPly={setSelectedPly}
              />

              <button type="button" className="btn secondary full-width" onClick={handleDownloadPgn}>
                Download Annotated PGN
              </button>
            </div>
          )}

          <div className="pgn-card">
            <div className="pgn-header">
              <span>PGN Input</span>
              <label className="upload-link">
                Upload .pgn
                <input
                  type="file"
                  accept=".pgn,.txt"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void file.text().then((text) => setPgn(text));
                  }}
                />
              </label>
            </div>
            <textarea
              value={pgn}
              onChange={(e) => setPgn(e.target.value)}
              rows={6}
              spellCheck={false}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
