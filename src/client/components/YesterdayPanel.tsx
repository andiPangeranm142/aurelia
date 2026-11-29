/**
 * Yesterday's puzzle, with the alignment revealed: target glyphs,
 * starting positions, difficulty, and the minimum move count.
 */
import { useEffect, useState } from 'react';
import type { YesterdayResponse } from '../../shared/api';
import { GLYPHS, GLYPH_LABELS } from '../../shared/game';
import { fetchYesterday, toErrorMessage } from '../lib/api';
import { formatDate } from '../lib/format';
import { GlyphIcon } from './GlyphIcon';
import { EmptyState, ErrorState, LoadingState } from './States';

export const YesterdayPanel = () => {
  const [data, setData] = useState<YesterdayResponse | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setData(await fetchYesterday());
      setError('');
    } catch (err) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchYesterday()
      .then((response) => {
        if (cancelled) {
          return;
        }
        setData(response);
        setError('');
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        setError(toErrorMessage(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section
      aria-label="Yesterday's alignment"
      className="rounded-2xl border border-track bg-panel/60 p-4"
    >
      <h2 className="text-center font-display text-lg font-bold tracking-widest text-ivory">
        YESTERDAY&apos;S ALIGNMENT
      </h2>
      {loading ? (
        <LoadingState label="Consulting the charts…" />
      ) : error !== '' ? (
        <ErrorState
          message="The stars are cloudy — try again."
          onRetry={() => {
            setLoading(true);
            void load();
          }}
        />
      ) : data === undefined || data.gameNumber < 1 ? (
        <EmptyState
          title="No chart for yesterday"
          body="The first sky arrives November 30 — yesterday there was no game yet."
        />
      ) : (
        <div className="mt-3 flex animate-fade-in flex-col items-center gap-3 text-center">
          <p className="text-base text-muted">
            Game #{data.gameNumber} · {formatDate(data.date)} ·{' '}
            {data.difficulty} · minimum {data.minMoves} moves
          </p>
          <div className="flex items-center gap-4">
            {data.target.map((glyph, i) => (
              <span key={i} className="flex flex-col items-center gap-1">
                <GlyphIcon
                  glyph={glyph}
                  className="h-8 w-8 text-bright-gold"
                />
                <span className="font-body text-base text-ivory">
                  {GLYPH_LABELS[glyph]}
                </span>
              </span>
            ))}
          </div>
          <p className="text-base text-muted">
            The rings began at{' '}
            {data.start
              .map((position) => {
                const glyph = GLYPHS[position] ?? 'sun';
                return GLYPH_LABELS[glyph];
              })
              .join(' · ')}
            .
          </p>
        </div>
      )}
    </section>
  );
};
