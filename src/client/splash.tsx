import './index.css';

import { useEffect, useState } from 'react';
import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { SplashResponse } from '../shared/api';
import { MAX_DAILY_SCORE } from '../shared/game';
import { fetchSplash } from './lib/api';
import { formatDate } from './lib/format';

/**
 * Inline feed view — kept deliberately light: one small fetch, no game
 * logic. The play button always works, even if the fetch fails.
 */
export const Splash = () => {
  const [data, setData] = useState<SplashResponse | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void fetchSplash()
      .then((response) => {
        if (!cancelled) {
          setData(response);
        }
      })
      .catch(() => {
        // The play button still works without splash data.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const played = data?.played ?? false;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-4 overflow-hidden bg-midnight px-6 py-8 text-center">
      <div className="starfield pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
      <div className="relative flex flex-col items-center gap-4">
        <p className="font-display text-sm tracking-[0.3em] text-gold" aria-hidden="true">
          ✦ ✦ ✦
        </p>
        <div>
          <h1 className="font-display text-4xl font-bold tracking-[0.18em] text-ivory">
            AURELIA
          </h1>
          <p className="mt-1 font-body text-xl italic text-muted">
            The Gilded Astrolabe
          </p>
        </div>
        <p className="font-display text-base font-bold tracking-wide text-bright-gold">
          Align the heavens. One puzzle a day.
        </p>

        {data !== undefined ? (
          <p className="inline-flex items-center gap-1.5 rounded-full border border-brass bg-panel px-4 py-1.5 font-display text-xs font-bold tracking-widest text-gold">
            GAME #{data.gameNumber} · {formatDate(data.date)}
          </p>
        ) : undefined}

        {data !== undefined && data.streak > 0 ? (
          <p className="inline-flex items-center gap-1.5 rounded-full border border-brass bg-panel px-4 py-1.5 font-display text-xs font-bold tracking-widest text-gold">
            ✦ {data.streak}-DAY STREAK
          </p>
        ) : undefined}

        {played ? (
          <div className="flex animate-fade-in flex-col items-center gap-1">
            <p className="font-display text-lg font-bold text-ivory">
              {data?.score !== undefined
                ? `You scored ${data.score}/${MAX_DAILY_SCORE} today`
                : "Today's heavens are aligned."}
            </p>
            <p className="font-body text-lg text-muted">
              Return at midnight UTC for a new sky.
            </p>
          </div>
        ) : (
          <p className="max-w-xs font-body text-lg leading-relaxed text-ivory">
            Drag each ring until its glyph meets the golden marker.
          </p>
        )}

        <button
          type="button"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
          className="cursor-pointer rounded-full bg-gold px-8 py-3.5 font-display text-base font-bold tracking-wide text-midnight shadow-lg transition hover:bg-bright-gold active:scale-95"
        >
          {played ? "See today's results" : 'Begin the alignment'}
        </button>

        {data !== undefined && data.totalPlayers > 0 ? (
          <p className="font-body text-base text-muted">
            {data.totalPlayers}{' '}
            {data.totalPlayers === 1 ? 'player has' : 'players have'} aligned
            the heavens today
            {data.topScore !== undefined ? ` · top score ${data.topScore}` : ''}
          </p>
        ) : undefined}
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
