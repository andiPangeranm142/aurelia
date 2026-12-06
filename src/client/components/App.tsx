/**
 * Aurelia — the expanded (game) view.
 *
 * Flow: load today's puzzle → drag / nudge the three rings until each
 * glyph meets the golden marker → rings lock one by one → all three
 * locked sends one /solve call → results screen with score, streak,
 * leaderboards, yesterday's alignment, and stats.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameResult, TodayResponse } from '../../shared/api';
import {
  applyFinishedStats,
  buildShareText,
  GLYPH_LABELS,
  glyphIndex,
  STEPS_PER_RING,
} from '../../shared/game';
import { Astrolabe } from './Astrolabe';
import { Countdown } from './Countdown';
import { GlyphIcon } from './GlyphIcon';
import { LeaderboardPanel } from './LeaderboardPanel';
import { ResultScreen } from './ResultScreen';
import { ErrorState, LoadingState } from './States';
import { YesterdayPanel } from './YesterdayPanel';
import { fetchToday, submitSolve, toErrorMessage } from '../lib/api';
import { formatDate, formatDuration } from '../lib/format';
import { playLockChime } from '../lib/sound';
import {
  reportAppReady,
  reportGameEnd,
  reportGameStart,
  reportProgress,
} from '../lib/telemetry';

type SolveAttempt = {
  positions: number[];
  moves: number;
  elapsedMs: number;
};

/** First-visit flag: the How to Play overlay shows until it is dismissed once. */
const HOWTO_KEY = 'aurelia:howto-seen';

const HowToOverlay = ({ onClose }: { onClose: () => void }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-midnight/90 p-6"
    role="dialog"
    aria-label="How to play"
  >
    <div className="animate-slide-up flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-track bg-panel p-6">
      <h2 className="font-display text-2xl font-bold text-ivory">How to play</h2>
      <ol className="flex list-decimal flex-col gap-2 pl-5 font-body text-lg leading-relaxed text-ivory">
        <li>
          Drag a ring, or tap the chevrons to nudge it one step at a time.
        </li>
        <li>
          A ring locks gold when its glyph meets the golden marker at the
          top.
        </li>
        <li>Align all three rings. Fewest moves wins.</li>
      </ol>
      <button
        type="button"
        onClick={onClose}
        className="cursor-pointer rounded-full bg-gold px-4 py-3 font-display text-base font-bold text-midnight transition hover:bg-bright-gold active:scale-95"
      >
        Start aligning
      </button>
    </div>
  </div>
);

export const App = () => {
  const [today, setToday] = useState<TodayResponse | undefined>(undefined);
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [error, setError] = useState('');
  const [positions, setPositions] = useState<number[]>([0, 0, 0]);
  const [locked, setLocked] = useState<boolean[]>([false, false, false]);
  const [moves, setMoves] = useState(0);
  const [startedAt, setStartedAt] = useState<number | undefined>(undefined);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState<GameResult | undefined>(undefined);
  const [showHowTo, setShowHowTo] = useState(() => {
    // First visit only: read once at mount, never in an effect.
    try {
      return window.localStorage.getItem(HOWTO_KEY) === null;
    } catch {
      return false;
    }
  });
  const startedAtRef = useRef<number | undefined>(undefined);
  const lastAttemptRef = useRef<SolveAttempt | undefined>(undefined);
  const journeyEndedRef = useRef(false);

  const closeHowTo = useCallback(() => {
    setShowHowTo(false);
    try {
      window.localStorage.setItem(HOWTO_KEY, '1');
    } catch {
      // Ignore storage failures.
    }
  }, []);

  const applyToday = useCallback((response: TodayResponse) => {
    setToday(response);
    if (response.alreadyPlayed && response.previousResult !== undefined) {
      setResult(response.previousResult);
      setPositions(response.target.map((glyph) => glyphIndex(glyph)));
      setLocked([true, true, true]);
      setMoves(response.previousResult.moves);
      setElapsedMs(response.previousResult.timeMs);
    } else {
      setPositions([...response.start]);
      setLocked([false, false, false]);
      setMoves(0);
    }
    setStatus('ready');
  }, []);

  const load = useCallback(async () => {
    try {
      applyToday(await fetchToday());
    } catch (err) {
      setError(toErrorMessage(err));
      setStatus('error');
    }
  }, [applyToday]);

  useEffect(() => {
    reportAppReady();
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchToday()
      .then((response) => {
        if (!cancelled) {
          applyToday(response);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        setError(toErrorMessage(err));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [applyToday]);

  // Live timer, from the first interaction until the game finishes.
  useEffect(() => {
    if (startedAt === undefined || result !== undefined) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 250);
    return () => window.clearInterval(timer);
  }, [startedAt, result]);

  const finish = useCallback(
    async (attempt: SolveAttempt) => {
      if (today === undefined) {
        return;
      }
      lastAttemptRef.current = attempt;
      setSubmitting(true);
      setSubmitError('');
      setElapsedMs(attempt.elapsedMs);
      try {
        const response = await submitSolve({
          moves: attempt.moves,
          elapsedMs: attempt.elapsedMs,
          positions: attempt.positions,
        });
        // The game ends here for both branches below: logged-in players
        // get a persisted result, anonymous players a local one. Aurelia
        // finishes only when solved, so win is always true. The ref guard
        // keeps a submit retry ("Try saving again") from ending the
        // journey twice. Use the response's score, not stale state.
        if (!journeyEndedRef.current) {
          journeyEndedRef.current = true;
          reportGameEnd(true, response.score);
        }
        if (response.result !== undefined) {
          setResult(response.result);
          if (response.stats !== undefined) {
            setToday(applyFinishedStats(today, response.stats));
          }
        } else {
          // Anonymous: scored, but nothing persists — build the result
          // screen locally from the scored response.
          setResult({
            score: response.score,
            moves: response.moves,
            minMoves: response.minMoves,
            perfect: response.perfect,
            timeMs: attempt.elapsedMs,
            grid: [true, true, true],
            rank: undefined,
            totalPlayers: 0,
            streak: 0,
            bestStreak: today.stats.bestStreak,
            flairEarned: undefined,
            flairAwarded: false,
            shareText: buildShareText({
              gameNumber: today.gameNumber,
              score: response.score,
              moves: response.moves,
              streak: 0,
              difficulty: today.difficulty,
            }),
          });
        }
      } catch (err) {
        setSubmitError(toErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
    },
    [today]
  );

  const applyMove = useCallback(
    (ring: number, newPosition: number, stepsMoved: number) => {
      if (today === undefined || result !== undefined) {
        return;
      }
      if (startedAtRef.current === undefined) {
        startedAtRef.current = Date.now();
        setStartedAt(startedAtRef.current);
        reportGameStart();
      }
      const nextPositions = [...positions];
      nextPositions[ring] = newPosition;
      setPositions(nextPositions);
      const nextMoves = moves + stepsMoved;
      setMoves(nextMoves);
      const nextLocked = [...locked];
      if (newPosition === glyphIndex(today.target[ring] ?? 'sun')) {
        if (nextLocked[ring] !== true) {
          nextLocked[ring] = true;
          playLockChime();
          reportProgress(
            nextLocked.filter(Boolean).length / 3,
            'ring_locked',
            `ring_${ring}_locked`
          );
        }
      }
      setLocked(nextLocked);
      if (nextLocked.every(Boolean)) {
        const elapsed = Date.now() - (startedAtRef.current ?? Date.now());
        void finish({
          positions: nextPositions,
          moves: nextMoves,
          elapsedMs: elapsed,
        });
      }
    },
    [today, result, positions, moves, locked, finish]
  );

  const handleRotate = useCallback(
    (ring: number, newPosition: number, stepsMoved: number) => {
      applyMove(ring, newPosition, stepsMoved);
    },
    [applyMove]
  );

  const handleNudge = useCallback(
    (ring: number, direction: 1 | -1) => {
      const current = positions[ring] ?? 0;
      const newPosition =
        (((current + direction) % STEPS_PER_RING) + STEPS_PER_RING) %
        STEPS_PER_RING;
      applyMove(ring, newPosition, 1);
    },
    [positions, applyMove]
  );

  if (status === 'loading' || today === undefined) {
    return (
      <div className="flex min-h-screen flex-col bg-midnight">
        <LoadingState label="Reading the stars…" />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen flex-col bg-midnight">
        <ErrorState
          message={error === '' ? 'The stars are cloudy — try again.' : error}
          onRetry={() => {
            setStatus('loading');
            setError('');
            void load();
          }}
        />
      </div>
    );
  }

  const finished = result !== undefined;
  const stats = today.stats;

  return (
    <div className="relative min-h-screen bg-midnight pb-10">
      {showHowTo ? <HowToOverlay onClose={closeHowTo} /> : undefined}
      <div className="starfield pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
      <main className="relative mx-auto flex w-full max-w-[640px] flex-col gap-4 px-4 pt-6">
        {/* Header */}
        <header className="flex flex-col items-center gap-1 text-center">
          <h1 className="font-display text-3xl font-bold tracking-[0.18em] text-ivory">
            AURELIA
          </h1>
          <p className="font-body text-lg italic text-muted">
            The Gilded Astrolabe
          </p>
          <p className="mt-1 flex flex-wrap items-center justify-center gap-2 font-display text-xs tracking-widest text-gold">
            <span>
              GAME #{today.gameNumber} · {formatDate(today.date)}
            </span>
            <span className="rounded-full border border-brass px-2 py-0.5 uppercase">
              {today.difficulty}
            </span>
            {today.streak > 0 ? (
              <span className="rounded-full border border-brass px-2 py-0.5">
                ✦ {today.streak}-DAY STREAK
              </span>
            ) : undefined}
          </p>
          <button
            type="button"
            onClick={() => setShowHowTo(true)}
            className="mt-2 cursor-pointer rounded-full border border-brass px-3 py-1.5 font-display text-xs font-bold tracking-wide text-gold transition hover:bg-track active:scale-95"
          >
            How to play
          </button>
        </header>

        {finished && result !== undefined ? (
          <ResultScreen
            result={result}
            target={today.target}
            anonymous={today.anonymous}
          />
        ) : (
          <>
            {/* Target row */}
            <section
              aria-label="Today's alignment"
              className="flex flex-col items-center gap-2 rounded-2xl border border-track bg-panel/60 px-4 py-3"
            >
              <p className="font-display text-xs font-bold tracking-[0.25em] text-muted">
                TODAY&apos;S ALIGNMENT
              </p>
              <div className="flex items-center gap-5">
                {today.target.map((glyph, i) => (
                  <span key={i} className="flex flex-col items-center gap-1">
                    <GlyphIcon
                      glyph={glyph}
                      className="h-9 w-9 text-bright-gold"
                    />
                    <span className="font-body text-base leading-none text-ivory">
                      {GLYPH_LABELS[glyph]}
                    </span>
                  </span>
                ))}
              </div>
            </section>

            {/* The instrument */}
            <Astrolabe
              positions={positions}
              target={today.target}
              locked={locked}
              interactive={!finished}
              onRotate={handleRotate}
              onNudge={handleNudge}
            />

            {moves === 0 ? (
              <p className="text-center font-body text-lg italic text-muted">
                Drag each ring until its glyph meets the golden marker.
              </p>
            ) : undefined}

            {/* Moves + timer */}
            <div className="flex items-center justify-center gap-4 text-center font-body text-lg text-ivory">
              <span>
                Moves <strong className="font-display text-gold">{moves}</strong>
              </span>
              <span aria-hidden="true" className="text-muted">
                ·
              </span>
              <span>
                Time{' '}
                <strong className="font-display text-gold">
                  {formatDuration(elapsedMs)}
                </strong>
              </span>
              <span aria-hidden="true" className="text-muted">
                ·
              </span>
              <span>
                Minimum{' '}
                <strong className="font-display text-gold">
                  {today.minMoves}
                </strong>
              </span>
            </div>

            {today.anonymous ? (
              <p className="text-center font-body text-base text-muted">
                Playing as a guest — log in to Reddit to save your streak and
                leaderboard rank.
              </p>
            ) : undefined}

            {submitting ? (
              <div className="flex items-center justify-center gap-3 rounded-2xl border border-gold/50 bg-panel px-4 py-3">
                <div className="brass-spinner" aria-hidden="true" />
                <p className="font-body text-lg text-ivory">
                  Sealing the alignment…
                </p>
              </div>
            ) : undefined}

            {submitError !== '' ? (
              <div className="rounded-2xl border border-ember/50 bg-panel px-4 py-3 text-center">
                <p className="font-body text-lg text-ember">
                  The stars are cloudy — your alignment is safe, but the
                  score did not save: {submitError}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const attempt = lastAttemptRef.current;
                    if (attempt !== undefined) {
                      void finish(attempt);
                    }
                  }}
                  className="mt-2 cursor-pointer rounded-full bg-gold px-6 py-2.5 font-display text-sm font-bold tracking-wide text-midnight transition hover:bg-bright-gold active:scale-95"
                >
                  Try saving again
                </button>
              </div>
            ) : undefined}

            {!finished ? <Countdown /> : undefined}
          </>
        )}

        {finished ? (
          <section aria-label="Today's alignment" className="flex flex-col items-center gap-2">
            <p className="font-display text-xs font-bold tracking-[0.25em] text-muted">
              TODAY&apos;S ALIGNMENT
            </p>
            <Astrolabe
              positions={today.target.map((glyph) => glyphIndex(glyph))}
              target={today.target}
              locked={[true, true, true]}
              interactive={false}
              onRotate={() => undefined}
              onNudge={() => undefined}
            />
          </section>
        ) : undefined}

        {/* Stats — plain rows, not a dashboard of tiles. */}
        <section
          aria-label="Your stats"
          className="rounded-2xl border border-track bg-panel/60 px-4 py-1"
        >
          {[
            { label: 'Games', value: String(stats.gamesPlayed) },
            { label: 'Avg score', value: String(stats.avgScore) },
            { label: 'Best streak', value: `${stats.bestStreak}d` },
            { label: 'Perfect days', value: String(stats.perfectDays) },
            { label: 'Avg moves', value: String(stats.avgMoves) },
            {
              label: 'Streak',
              value: stats.currentStreak > 0 ? `${stats.currentStreak}d` : '—',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="flex items-center justify-between gap-4 border-b border-track/60 py-2 font-body text-lg last:border-b-0"
            >
              <span className="text-muted">{stat.label}</span>
              <span className="font-display font-bold tabular-nums text-bright-gold">
                {stat.value}
              </span>
            </div>
          ))}
        </section>

        <LeaderboardPanel key={finished ? 'done' : 'playing'} />
        <YesterdayPanel />

        <footer className="pt-2 text-center font-body text-base text-muted">
          A new sky every day at midnight UTC. Align the heavens. One puzzle
          a day.
        </footer>
      </main>
    </div>
  );
};
