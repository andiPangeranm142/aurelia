/**
 * Creates the daily game post: a dated custom post whose postData carries
 * the UTC date and game number, so the client always knows which day's game
 * a post belongs to.
 */
import { reddit } from '@devvit/web/server';
import { gameNumberForDate, isGameDay, utcDateString } from '../../shared/game';

export const createPost = async () => {
  const date = utcDateString();
  if (!isGameDay(date)) {
    // Defense in depth: the scheduler and install trigger skip pre-epoch
    // days before claiming the marker, but no caller may ever create a
    // "Game #0" post (the 29 Nov 2026 install did exactly that).
    throw new Error(
      `Cannot create a daily post before the epoch (${date} has no game)`
    );
  }
  const gameNumber = gameNumberForDate(date);
  return await reddit.submitCustomPost({
    title: `✦ Aurelia #${gameNumber} — Align the heavens`,
    entry: 'default',
    postData: { date, gameNumber },
  });
};
