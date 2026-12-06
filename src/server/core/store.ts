/**
 * Redis persistence layer for Aurelia.
 *
 * Keys:
 * - play:{userId}:{date}  JSON PlayRecord (finished game for one day)
 * - lb:{date}             sorted set userId -> composite score (see below)
 * - lbmeta:{date}         hash userId -> JSON LeaderboardMeta
 * - streak:{userId}       JSON StreakRecord (persists, no TTL)
 * - stats:{userId}        JSON StatsRecord (persists, no TTL)
 * - streaklb              sorted set userId -> best streak (all time)
 * - streakmeta            hash userId -> username
 * - posted:{date}         marker set by the scheduler once the daily post exists
 *
 * Daily keys expire after 48h. Streak/stats keys persist indefinitely.
 *
 * Leaderboard ordering is score desc, finish time asc. The sorted-set score
 * is a composite: `score * 1e13 - finishedAtMs`. The scale (1e13) exceeds any
 * realistic finish timestamp in ms (~1.8e12 in 2026), so the game score
 * always dominates the ordering and the earlier finisher wins ties. The
 * composite stays below 2^53 (max 450 * 1e13 = 4.5e15), so it is exact in a
 * double. The true score is also stored in lbmeta and is authoritative; the
 * composite is only ever decoded as a fallback if the meta entry is missing.
 */
import { redis } from '@devvit/web/server';
import type { PlayerStats } from '../../shared/api';
import { summarizeCommunity, type CommunitySummary } from '../../shared/community';

/** A player's finished game for one day. */
export type PlayRecord = {
  finished: boolean;
  /** Final total (100 per ring + speed bonus + perfect bonus). */
  score: number;
  moves: number;
  minMoves: number;
  timeMs: number;
  finishedAt: number | undefined;
  /** Streak after this game — stored at finish so /today can rebuild the result exactly. */
  streak: number;
  flairEarned: string | undefined;
  flairAwarded: boolean;
};

export type StreakRecord = {
  current: number;
  best: number;
  /** UTC date (YYYY-MM-DD) of the last finished game, if any. */
  lastPlayed: string | undefined;
};

export type StatsRecord = {
  games: number;
  totalScore: number;
  totalMoves: number;
  perfectDays: number;
};

export type LeaderboardMeta = {
  username: string;
  finishedAt: number;
  moves: number;
  score: number;
};

export type TopEntry = {
  userId: string;
  score: number;
  username: string;
  finishedAt: number;
  moves: number;
};

export type StreakTopEntry = {
  userId: string;
  username: string;
  bestStreak: number;
};

/** Daily keys live 48h — long enough for the next day's "yesterday" view. */
export const DAY_TTL_SECONDS = 48 * 60 * 60;

/** Composite-score scale for lb:{date}. See the header comment. */
const LEADERBOARD_SCALE = 10_000_000_000_000;

export const STREAK_LEADERBOARD_KEY = 'streaklb';
export const STREAK_META_KEY = 'streakmeta';

export const playKey = (userId: string, date: string): string =>
  `play:${userId}:${date}`;

export const leaderboardKey = (date: string): string => `lb:${date}`;

export const leaderboardMetaKey = (date: string): string => `lbmeta:${date}`;

export const streakKey = (userId: string): string => `streak:${userId}`;

export const statsKey = (userId: string): string => `stats:${userId}`;

export const postedKey = (date: string): string => `posted:${date}`;

// ---------------------------------------------------------------------------
// Stored-JSON parsing (defensive: corrupt data logs and falls back, never throws)
// ---------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parseStoredJson = (raw: string | undefined, label: string): unknown => {
  if (raw === undefined) {
    return undefined;
  }
  try {
    // JSON.parse returns any; the declared unknown return type keeps it
    // untrusted until the per-type validators below narrow it.
    return JSON.parse(raw);
  } catch (error) {
    console.error(`Corrupt stored JSON for ${label}:`, error);
    return undefined;
  }
};

const parsePlayRecord = (raw: string | undefined): PlayRecord | undefined => {
  const parsed = parseStoredJson(raw, 'play record');
  if (parsed === undefined || !isRecord(parsed)) {
    return undefined;
  }
  const { finished, score, moves, minMoves, timeMs, finishedAt, streak } =
    parsed;
  if (
    typeof finished !== 'boolean' ||
    typeof score !== 'number' ||
    typeof moves !== 'number' ||
    typeof minMoves !== 'number' ||
    typeof timeMs !== 'number' ||
    typeof streak !== 'number'
  ) {
    return undefined;
  }
  if (finishedAt !== undefined && typeof finishedAt !== 'number') {
    return undefined;
  }
  const flairEarned =
    typeof parsed.flairEarned === 'string' ? parsed.flairEarned : undefined;
  return {
    finished,
    score,
    moves,
    minMoves,
    timeMs,
    finishedAt: typeof finishedAt === 'number' ? finishedAt : undefined,
    streak,
    flairEarned,
    flairAwarded: parsed.flairAwarded === true,
  };
};

const parseStreakRecord = (raw: string | undefined): StreakRecord => {
  const parsed = parseStoredJson(raw, 'streak record');
  if (!isRecord(parsed)) {
    return emptyStreakRecord();
  }
  const { current, best, lastPlayed } = parsed;
  if (typeof current !== 'number' || typeof best !== 'number') {
    return emptyStreakRecord();
  }
  return {
    current,
    best,
    lastPlayed: typeof lastPlayed === 'string' ? lastPlayed : undefined,
  };
};

const parseStatsRecord = (raw: string | undefined): StatsRecord => {
  const parsed = parseStoredJson(raw, 'stats record');
  if (!isRecord(parsed)) {
    return emptyStatsRecord();
  }
  const { games, totalScore, totalMoves, perfectDays } = parsed;
  if (
    typeof games !== 'number' ||
    typeof totalScore !== 'number' ||
    typeof totalMoves !== 'number' ||
    typeof perfectDays !== 'number'
  ) {
    return emptyStatsRecord();
  }
  return { games, totalScore, totalMoves, perfectDays };
};

const parseLeaderboardMeta = (
  raw: string | undefined
): LeaderboardMeta | undefined => {
  const parsed = parseStoredJson(raw, 'leaderboard meta');
  if (!isRecord(parsed)) {
    return undefined;
  }
  const { username, finishedAt, moves, score } = parsed;
  if (
    typeof username !== 'string' ||
    typeof finishedAt !== 'number' ||
    typeof moves !== 'number' ||
    typeof score !== 'number'
  ) {
    return undefined;
  }
  return { username, finishedAt, moves, score };
};

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

export const newPlayRecord = (): PlayRecord => ({
  finished: false,
  score: 0,
  moves: 0,
  minMoves: 0,
  timeMs: 0,
  finishedAt: undefined,
  streak: 0,
  flairEarned: undefined,
  flairAwarded: false,
});

export const emptyStreakRecord = (): StreakRecord => ({
  current: 0,
  best: 0,
  lastPlayed: undefined,
});

export const emptyStatsRecord = (): StatsRecord => ({
  games: 0,
  totalScore: 0,
  totalMoves: 0,
  perfectDays: 0,
});

export const emptyPlayerStats: PlayerStats = {
  gamesPlayed: 0,
  avgScore: 0,
  bestStreak: 0,
  currentStreak: 0,
  perfectDays: 0,
  avgMoves: 0,
};

export const toPlayerStats = (
  streak: StreakRecord,
  stats: StatsRecord
): PlayerStats => ({
  gamesPlayed: stats.games,
  avgScore:
    stats.games > 0
      ? Math.round((stats.totalScore / stats.games) * 10) / 10
      : 0,
  bestStreak: streak.best,
  currentStreak: streak.current,
  perfectDays: stats.perfectDays,
  avgMoves:
    stats.games > 0
      ? Math.round((stats.totalMoves / stats.games) * 10) / 10
      : 0,
});

// ---------------------------------------------------------------------------
// Play records
// ---------------------------------------------------------------------------

export const getPlay = async (
  userId: string,
  date: string
): Promise<PlayRecord | undefined> =>
  parsePlayRecord(await redis.get(playKey(userId, date)));

export const savePlay = async (
  userId: string,
  date: string,
  record: PlayRecord
): Promise<void> => {
  const key = playKey(userId, date);
  await redis.set(key, JSON.stringify(record));
  await redis.expire(key, DAY_TTL_SECONDS);
};

// ---------------------------------------------------------------------------
// Streaks and stats (persist, no TTL)
// ---------------------------------------------------------------------------

export const getStreak = async (userId: string): Promise<StreakRecord> =>
  parseStreakRecord(await redis.get(streakKey(userId)));

export const saveStreak = async (
  userId: string,
  record: StreakRecord
): Promise<void> => {
  await redis.set(streakKey(userId), JSON.stringify(record));
};

export const getStats = async (userId: string): Promise<StatsRecord> =>
  parseStatsRecord(await redis.get(statsKey(userId)));

export const saveStats = async (
  userId: string,
  record: StatsRecord
): Promise<void> => {
  await redis.set(statsKey(userId), JSON.stringify(record));
};

// ---------------------------------------------------------------------------
// Daily leaderboard
// ---------------------------------------------------------------------------

export const addLeaderboardEntry = async (
  date: string,
  userId: string,
  score: number,
  finishedAt: number,
  username: string,
  moves: number
): Promise<void> => {
  const composite = score * LEADERBOARD_SCALE - finishedAt;
  const key = leaderboardKey(date);
  const metaKey = leaderboardMetaKey(date);
  await redis.zAdd(key, { member: userId, score: composite });
  await redis.hSet(metaKey, {
    [userId]: JSON.stringify({
      username,
      finishedAt,
      moves,
      score,
    } satisfies LeaderboardMeta),
  });
  await redis.expire(key, DAY_TTL_SECONDS);
  await redis.expire(metaKey, DAY_TTL_SECONDS);
};

/** Top N entries for a day, ordered score desc, finish time asc. */
export const getTopEntries = async (
  date: string,
  limit: number
): Promise<TopEntry[]> => {
  const rows = await redis.zRange(leaderboardKey(date), 0, limit - 1, {
    reverse: true,
    by: 'rank',
  });
  if (rows.length === 0) {
    return [];
  }
  const meta = await redis.hGetAll(leaderboardMetaKey(date));
  const entries: TopEntry[] = [];
  for (const row of rows) {
    const parsed = parseLeaderboardMeta(meta[row.member]);
    entries.push({
      userId: row.member,
      // Meta holds the authoritative score; the composite decode is only a
      // fallback for entries whose meta row is missing.
      score: parsed?.score ?? Math.round(row.score / LEADERBOARD_SCALE),
      username: parsed?.username ?? 'unknown',
      finishedAt: parsed?.finishedAt ?? 0,
      moves: parsed?.moves ?? 0,
    });
  }
  return entries;
};

/** 1-based rank for a day (score desc, finish time asc), if the user finished. */
export const getLeaderboardRank = async (
  date: string,
  userId: string
): Promise<number | undefined> => {
  const [ascendingRank, total] = await Promise.all([
    redis.zRank(leaderboardKey(date), userId),
    redis.zCard(leaderboardKey(date)),
  ]);
  if (ascendingRank === undefined) {
    return undefined;
  }
  return total - ascendingRank;
};

export const getLeaderboardSize = async (date: string): Promise<number> =>
  redis.zCard(leaderboardKey(date));

export const getTopScore = async (
  date: string
): Promise<number | undefined> => {
  const top = await getTopEntries(date, 1);
  return top[0]?.score;
};

export const getLeaderboardMeta = async (
  date: string,
  userId: string
): Promise<LeaderboardMeta | undefined> =>
  parseLeaderboardMeta(
    await redis.hGet(leaderboardMetaKey(date), userId)
  );

/**
 * Community solve summary for a day: finisher count + mean moves, read
 * from the daily leaderboard meta hash (one entry per finisher, written at
 * solve time). Read-only — no write path, no scoring path.
 */
export const getCommunitySolves = async (
  date: string
): Promise<CommunitySummary> => {
  const meta = await redis.hGetAll(leaderboardMetaKey(date));
  const moves: number[] = [];
  for (const raw of Object.values(meta)) {
    const parsed = parseLeaderboardMeta(raw);
    if (parsed !== undefined) {
      moves.push(parsed.moves);
    }
  }
  return summarizeCommunity(moves);
};

// ---------------------------------------------------------------------------
// All-time streak leaderboard
// ---------------------------------------------------------------------------

export const updateStreakLeaderboard = async (
  userId: string,
  bestStreak: number,
  username: string
): Promise<void> => {
  await redis.zAdd(STREAK_LEADERBOARD_KEY, {
    member: userId,
    score: bestStreak,
  });
  await redis.hSet(STREAK_META_KEY, { [userId]: username });
};

export const getTopStreaks = async (
  limit: number
): Promise<StreakTopEntry[]> => {
  const rows = await redis.zRange(STREAK_LEADERBOARD_KEY, 0, limit - 1, {
    reverse: true,
    by: 'rank',
  });
  if (rows.length === 0) {
    return [];
  }
  const meta = await redis.hGetAll(STREAK_META_KEY);
  return rows.map((row) => ({
    userId: row.member,
    username: meta[row.member] ?? 'unknown',
    bestStreak: row.score,
  }));
};

// ---------------------------------------------------------------------------
// Scheduler marker
// ---------------------------------------------------------------------------

export const isPosted = async (date: string): Promise<boolean> =>
  (await redis.get(postedKey(date))) !== undefined;

export const markPosted = async (date: string): Promise<void> => {
  const key = postedKey(date);
  await redis.set(key, '1');
  await redis.expire(key, DAY_TTL_SECONDS);
};

/**
 * Release a claim made by markPosted. Used when the post creation that
 * followed the claim fails, so a later run (or a moderator) can still
 * post that day instead of the day staying blocked with no post.
 */
export const unmarkPosted = async (date: string): Promise<void> => {
  await redis.del(postedKey(date));
};
