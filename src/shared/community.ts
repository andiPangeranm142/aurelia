/**
 * Community solve summary: a read-only aggregation over today's finishers.
 *
 * The server reads the per-finisher move counts from the daily leaderboard
 * meta hash (lbmeta:{date}) and summarizes them here. Pure function, so the
 * unit tests can cover the rounding without touching Redis. No scoring
 * logic lives here — the moves are recorded at solve time and only read.
 */

export type CommunitySummary = {
  /** Number of players who finished today's puzzle. */
  finishers: number;
  /** Mean moves across finishers, rounded to one decimal. 0 when nobody finished. */
  avgMoves: number;
};

export const summarizeCommunity = (moves: number[]): CommunitySummary => {
  const finishers = moves.length;
  if (finishers === 0) {
    return { finishers: 0, avgMoves: 0 };
  }
  const total = moves.reduce((sum, value) => sum + value, 0);
  return {
    finishers,
    avgMoves: Math.round((total / finishers) * 10) / 10,
  };
};
