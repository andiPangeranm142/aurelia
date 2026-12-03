/**
 * Results screen: score, moves, time, the three locked rings, share text,
 * leaderboard position, streak, flair, and the countdown to tomorrow.
 */
import { useState } from 'react';
import type { GameResult, GlyphId } from '../../shared/api';
import { MAX_DAILY_SCORE } from '../../shared/game';
import { postShareComment, postSubscribe, toErrorMessage } from '../lib/api';
import { copyText } from '../lib/clipboard';
import { formatDuration, rankLabel } from '../lib/format';
import { notify } from '../lib/notify';
import { reportInteraction } from '../lib/telemetry';
import { Countdown } from './Countdown';
import { GlyphIcon } from './GlyphIcon';

export type ResultScreenProps = {
  result: GameResult;
  target: GlyphId[];
  anonymous: boolean;
};

export const ResultScreen = ({ result, target, anonymous }: ResultScreenProps) => {
  const [sharing, setSharing] = useState(false);
  const [shared, setShared] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [subscribeNote, setSubscribeNote] = useState('');
  const perfect = result.moves <= result.minMoves + 3;

  const handleCopy = async () => {
    const ok = await copyText(result.shareText);
    notify(ok ? 'Result copied to clipboard' : 'Copy failed — select the text manually');
  };

  const handleShareComment = async () => {
    setSharing(true);
    setShareNote('');
    try {
      const response = await postShareComment({ text: result.shareText });
      if (response.ok) {
        setShared(true);
        reportInteraction('share_score', 'pinned_comment');
        notify('Posted to the comments!');
      } else {
        setShareNote(
          response.reason ?? 'Could not post the comment — result copied instead.'
        );
        await copyText(result.shareText);
        notify('Could not post the comment — result copied instead');
      }
    } catch (err) {
      setShareNote(toErrorMessage(err));
      await copyText(result.shareText);
      notify('Could not post the comment — result copied instead');
    } finally {
      setSharing(false);
    }
  };

  const handleSubscribe = async () => {
    setSubscribing(true);
    setSubscribeNote('');
    try {
      const response = await postSubscribe();
      if (response.ok) {
        setSubscribed(true);
        notify("Subscribed! You'll be notified of each new daily post.");
      } else {
        const reason = response.reason ?? 'Could not subscribe.';
        setSubscribeNote(reason);
        notify(reason);
      }
    } catch (err) {
      const message = toErrorMessage(err);
      setSubscribeNote(message);
      notify(message);
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <section
      aria-label="Results"
      className="animate-slide-up rounded-2xl border border-gold/50 bg-panel p-5 text-center"
    >
      <p className="font-display text-sm tracking-[0.3em] text-gold">✦ ✦ ✦</p>
      <h2 className="mt-2 font-display text-2xl font-bold tracking-wide text-ivory">
        The heavens are aligned.
      </h2>

      <p className="mt-3 font-display text-5xl font-bold tabular-nums text-bright-gold">
        {result.score}
        <span className="text-2xl text-muted">/{MAX_DAILY_SCORE}</span>
      </p>

      <p className="mt-2 font-body text-lg text-muted">
        {result.moves} moves · {formatDuration(result.timeMs)} · minimum{' '}
        {result.minMoves} moves
      </p>

      {perfect ? (
        <p className="mt-2 inline-block rounded-full border border-gold bg-track px-4 py-1 font-display text-sm font-bold tracking-wide text-bright-gold">
          PERFECT ALIGNMENT · +100
        </p>
      ) : undefined}

      <div className="mt-4 flex flex-col gap-1 font-body text-lg text-ivory">
        {result.rank !== undefined ? (
          <p>
            Rank {rankLabel(result.rank)} of {result.totalPlayers}{' '}
            {result.totalPlayers === 1 ? 'player' : 'players'} today
          </p>
        ) : anonymous ? (
          <p className="text-muted">
            Guest play — log in to Reddit to save your rank and streak.
          </p>
        ) : undefined}
        {result.streak > 0 ? (
          <p>
            {result.streak}-day streak
            {result.bestStreak > result.streak
              ? ` · best ${result.bestStreak}`
              : ''}
          </p>
        ) : undefined}
        {result.flairEarned !== undefined ? (
          <p className="text-bright-gold">
            New flair earned: {result.flairEarned}
            {result.flairAwarded ? '' : ' (flair could not be set — try again tomorrow)'}
          </p>
        ) : undefined}
      </div>

      <div className="mt-4 flex items-center justify-center gap-3">
        {result.grid.map((_locked, i) => {
          const glyph = target[i] ?? 'sun';
          return (
            <span
              key={i}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-gold bg-track text-gold"
              aria-label={`Ring ${i + 1} locked on ${glyph}`}
            >
              <GlyphIcon glyph={glyph} className="h-6 w-6" />
            </span>
          );
        })}
      </div>

      <pre className="mt-4 whitespace-pre-wrap break-words rounded-xl border border-track bg-midnight px-4 py-3 text-left font-body text-lg leading-snug text-ivory">
        {result.shareText}
      </pre>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="cursor-pointer rounded-full bg-gold px-6 py-3 font-display text-sm font-bold tracking-wide text-midnight shadow-md transition hover:bg-bright-gold active:scale-95"
        >
          Copy result
        </button>
        <button
          type="button"
          onClick={() => void handleShareComment()}
          disabled={sharing || shared}
          className="cursor-pointer rounded-full border border-brass px-6 py-3 font-display text-sm font-bold tracking-wide text-gold transition hover:bg-track active:scale-95 disabled:cursor-default disabled:opacity-50"
        >
          {shared
            ? 'Shared to comments'
            : sharing
              ? 'Sharing…'
              : 'Share to comments'}
        </button>
      </div>
      {shareNote !== '' ? (
        <p className="mt-2 text-base text-muted">{shareNote}</p>
      ) : undefined}

      {!anonymous ? (
        <div className="mt-4 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSubscribe()}
            disabled={subscribing || subscribed}
            className="cursor-pointer rounded-full border border-brass px-6 py-3 font-display text-sm font-bold tracking-wide text-gold transition hover:bg-track active:scale-95 disabled:cursor-default disabled:opacity-50"
          >
            {subscribed
              ? 'Subscribed ✓'
              : subscribing
                ? 'Subscribing…'
                : '🔔 Subscribe for daily reminders'}
          </button>
          {subscribeNote !== '' ? (
            <p className="text-base text-muted">{subscribeNote}</p>
          ) : undefined}
        </div>
      ) : undefined}

      <div className="mt-5">
        <Countdown />
      </div>
    </section>
  );
};
