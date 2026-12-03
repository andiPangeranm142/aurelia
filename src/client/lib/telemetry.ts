/**
 * Thin wrapper around the Devvit Journeys client telemetry.
 *
 * Telemetry must NEVER break gameplay: every call is guarded (once-guards
 * for app-ready, game start, and game end) and every failure is swallowed.
 * The underlying client posts to /api/telemetry and keeps the journey id
 * alive in session storage across the game view.
 */
import { telemetry } from '@devvit/analytics/client/reddit';

let appReadyReported = false;
let gameStarted = false;
let gameEnded = false;

/** Swallow any telemetry failure — sync throw or rejected promise. */
const swallow = (promise: Promise<unknown>): void => {
  promise.catch(() => undefined);
};

/** The app mounted and is visible — once per page load. */
export const reportAppReady = (): void => {
  if (appReadyReported) {
    return;
  }
  appReadyReported = true;
  try {
    swallow(telemetry.appReady());
  } catch {
    // Telemetry never breaks gameplay.
  }
};

/** The player made their first move — starts the journey, once. */
export const reportGameStart = (): void => {
  if (gameStarted) {
    return;
  }
  gameStarted = true;
  try {
    swallow(telemetry.startJourney());
  } catch {
    // Telemetry never breaks gameplay.
  }
};

/** A ring locked on its target glyph — progress is locked rings / 3. */
export const reportProgress = (
  progress: number,
  action: string,
  actionDetails: string
): void => {
  try {
    swallow(telemetry.progress({ progress, action, actionDetails }));
  } catch {
    // Telemetry never breaks gameplay.
  }
};

/**
 * The game was solved — ends the journey, once. Aurelia finishes only
 * when solved, so win is always true. A submit retry must not end the
 * journey twice.
 */
export const reportGameEnd = (win: boolean, score: number): void => {
  if (gameEnded) {
    return;
  }
  gameEnded = true;
  try {
    swallow(telemetry.endJourney({ complete: true, game: { win, score } }));
  } catch {
    // Telemetry never breaks gameplay.
  }
};

/** A player interaction worth recording (e.g. sharing a score). */
export const reportInteraction = (
  action: string,
  actionDetails?: string
): void => {
  try {
    swallow(
      telemetry.interaction(
        actionDetails === undefined ? { action } : { action, actionDetails }
      )
    );
  } catch {
    // Telemetry never breaks gameplay.
  }
};
