/**
 * Leaderboard panel with Daily / Streaks tabs. Every fetch has loading,
 * empty, success, and error states.
 */
import { useCallback, useEffect, useState } from 'react';
import type {
  CommunityResponse,
  LeaderboardEntry,
  StreakLeaderboardEntry,
} from '../../shared/api';
import {
  fetchCommunity,
  fetchLeaderboard,
  fetchStreakLeaderboard,
  toErrorMessage,
} from '../lib/api';
import { rankLabel } from '../lib/format';
import { EmptyState, ErrorState, LoadingState } from './States';

type Tab = 'daily' | 'streaks';

const Row = (props: {
  rank: number;
  username: string;
  detail: string;
  snoovatar: string | undefined;
  highlight: boolean;
}) => (
  <li
    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
      props.highlight
        ? 'border border-gold/60 bg-track/60'
        : 'border border-transparent bg-panel'
    }`}
  >
    <span className="w-8 shrink-0 font-display text-sm font-bold text-gold">
      {rankLabel(props.rank)}
    </span>
    {props.snoovatar !== undefined ? (
      <img
        src={props.snoovatar}
        alt=""
        className="h-8 w-8 shrink-0 rounded-full border border-brass object-cover"
      />
    ) : (
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brass bg-track font-display text-sm font-bold text-gold"
      >
        {props.username.slice(0, 1).toUpperCase()}
      </span>
    )}
    <span className="min-w-0 flex-1 truncate font-body text-lg text-ivory">
      u/{props.username}
    </span>
    <span className="shrink-0 font-display text-sm font-bold text-bright-gold">
      {props.detail}
    </span>
  </li>
);

export const LeaderboardPanel = () => {
  const [tab, setTab] = useState<Tab>('daily');
  const [daily, setDaily] = useState<LeaderboardEntry[] | undefined>(undefined);
  const [dailyMe, setDailyMe] = useState<LeaderboardEntry | undefined>(undefined);
  const [dailyTotal, setDailyTotal] = useState(0);
  const [community, setCommunity] = useState<CommunityResponse | undefined>(
    undefined
  );
  const [streaks, setStreaks] = useState<StreakLeaderboardEntry[] | undefined>(
    undefined
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (currentTab: Tab) => {
    try {
      if (currentTab === 'daily') {
        const response = await fetchLeaderboard();
        setDaily(response.entries);
        setDailyMe(response.me);
        setDailyTotal(response.totalPlayers);
        try {
          setCommunity(await fetchCommunity());
        } catch {
          // The community line is decorative; a failed fetch must not
          // break the leaderboard.
        }
      } else {
        const response = await fetchStreakLeaderboard();
        setStreaks(response.entries);
      }
      setError('');
    } catch (err) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (tab === 'daily') {
      fetchLeaderboard()
        .then((response) => {
          if (cancelled) {
            return;
          }
          setDaily(response.entries);
          setDailyMe(response.me);
          setDailyTotal(response.totalPlayers);
          void fetchCommunity()
            .then((communityResponse) => {
              if (!cancelled) {
                setCommunity(communityResponse);
              }
            })
            .catch(() => {
              // The community line is decorative; a failed fetch must not
              // break the leaderboard.
            });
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
    } else {
      fetchStreakLeaderboard()
        .then((response) => {
          if (cancelled) {
            return;
          }
          setStreaks(response.entries);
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
    }
    return () => {
      cancelled = true;
    };
  }, [tab]);

  const tabButton = (value: Tab, label: string) => (
    <button
      key={value}
      type="button"
      onClick={() => {
        setLoading(true);
        setTab(value);
      }}
      aria-pressed={tab === value}
      className={`flex-1 cursor-pointer rounded-full px-4 py-2.5 font-display text-sm font-bold tracking-wide transition active:scale-95 ${
        tab === value
          ? 'bg-gold text-midnight'
          : 'border border-brass text-gold hover:bg-track'
      }`}
    >
      {label}
    </button>
  );

  return (
    <section
      aria-label="Leaderboards"
      className="rounded-2xl border border-track bg-panel/60 p-4"
    >
      <h2 className="text-center font-display text-lg font-bold tracking-widest text-ivory">
        LEADERBOARD
      </h2>
      <div className="mt-3 flex gap-2">
        {tabButton('daily', 'Daily')}
        {tabButton('streaks', 'Streaks')}
      </div>
      <div className="mt-3">
        {loading ? (
          <LoadingState label="Reading the standings…" />
        ) : error !== '' ? (
          <ErrorState
            message="The stars are cloudy — try again."
            onRetry={() => {
              setLoading(true);
              void load(tab);
            }}
          />
        ) : tab === 'daily' ? (
          daily !== undefined && daily.length > 0 ? (
            <>
              <ol className="flex flex-col gap-2">
                {daily.map((entry) => (
                  <Row
                    key={entry.username}
                    rank={entry.rank}
                    username={entry.username}
                    detail={`${entry.score} pts · ${entry.moves} moves`}
                    snoovatar={entry.snoovatar}
                    highlight={false}
                  />
                ))}
                {dailyMe !== undefined ? (
                  <Row
                    key={`me-${dailyMe.username}`}
                    rank={dailyMe.rank}
                    username={dailyMe.username}
                    detail={`${dailyMe.score} pts · ${dailyMe.moves} moves`}
                    snoovatar={dailyMe.snoovatar}
                    highlight
                  />
                ) : undefined}
              </ol>
              <p className="mt-3 text-center text-base text-muted">
                {dailyTotal} {dailyTotal === 1 ? 'player' : 'players'} today
              </p>
              {community !== undefined && community.finishers > 0 ? (
                <p className="mt-1 text-center text-base text-muted">
                  {community.finishers}{' '}
                  {community.finishers === 1 ? 'stargazer' : 'stargazers'}{' '}
                  aligned today, averaging {community.avgMoves} moves.
                </p>
              ) : undefined}
            </>
          ) : (
            <EmptyState
              title="No one has aligned the heavens yet"
              body="Be the first to solve today's puzzle and take the top of the board."
            />
          )
        ) : streaks !== undefined && streaks.length > 0 ? (
          <ol className="flex flex-col gap-2">
            {streaks.map((entry) => (
              <Row
                key={entry.username}
                rank={entry.rank}
                username={entry.username}
                detail={`${entry.bestStreak}-day best`}
                snoovatar={entry.snoovatar}
                highlight={false}
              />
            ))}
          </ol>
        ) : (
          <EmptyState
            title="No streaks yet"
            body="Play day after day to build a streak and appear here."
          />
        )}
      </div>
    </section>
  );
};
