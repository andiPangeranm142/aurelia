/**
 * Game API (plain Hono REST + shared types from ../../shared/api).
 *
 * The server owns the daily puzzle and all scoring — the client knows the
 * target glyphs (they are the puzzle goal) but the server verifies the
 * submitted ring positions before any points are awarded.
 *
 * Logged-in users (context.userId set) get persistence: a finished game
 * lands on the leaderboard and updates streaks and stats. Anonymous users
 * can play the full game and see their score, but nothing persists: /solve
 * is stateless for them (the client builds the result screen itself from
 * the scored response, with rank undefined and streak 0), and /stats
 * returns zeros.
 */
import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  CommunityResponse,
  ErrorResponse,
  GameResult,
  LeaderboardEntry,
  LeaderboardResponse,
  ShareCommentResponse,
  SolveRequest,
  SolveResponse,
  SplashResponse,
  StatsResponse,
  StreakLeaderboardResponse,
  SubscribeResponse,
  TodayResponse,
  YesterdayResponse,
} from '../../shared/api';
import {
  addDays,
  buildShareText,
  gameNumberForDate,
  getDailyPuzzle,
  glyphIndex,
  isPerfectSolve,
  nextStreak,
  solveScore,
  speedBonus,
  utcDateString,
} from '../../shared/game';
import { awardStreakFlair } from '../core/flair';
import { ensurePinnedComment, PINNED_COMMENT_TEXT } from '../core/pin';
import {
  addLeaderboardEntry,
  emptyPlayerStats,
  getCommunitySolves,
  getLeaderboardMeta,
  getLeaderboardRank,
  getLeaderboardSize,
  getPlay,
  getStats,
  getStreak,
  getTopEntries,
  getTopScore,
  getTopStreaks,
  newPlayRecord,
  savePlay,
  saveStats,
  saveStreak,
  toPlayerStats,
  updateStreakLeaderboard,
  type PlayRecord,
  type StatsRecord,
  type StreakRecord,
} from '../core/store';

export const api = new Hono();

api.onError((error, c) => {
  console.error('API error:', error);
  return c.json<ErrorResponse>(
    { status: 'error', message: 'Internal server error' },
    500
  );
});

type CurrentUser = {
  userId: string;
  username: string | undefined;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Logged-in user, or undefined for anonymous (logged-out) visitors. */
const getCurrentUser = async (): Promise<CurrentUser | undefined> => {
  const userId = context.userId;
  if (!userId) {
    return undefined;
  }
  let username = context.username;
  if (!username) {
    try {
      username = await reddit.getCurrentUsername();
    } catch (error) {
      console.error('Failed to resolve current username:', error);
      username = undefined;
    }
  }
  return { userId, username };
};

/** Snoovatar URL, best-effort — falls back to undefined on any failure. */
const getSnoovatar = async (
  username: string
): Promise<string | undefined> => {
  try {
    return await reddit.getSnoovatarUrl(username);
  } catch (error) {
    console.error(`Failed to fetch snoovatar for u/${username}:`, error);
    return undefined;
  }
};

/** Rebuild a full GameResult from a finished play record + live standings. */
const buildResult = (args: {
  record: PlayRecord;
  date: string;
  rank: number | undefined;
  totalPlayers: number;
  bestStreak: number;
}): GameResult => ({
  score: args.record.score,
  moves: args.record.moves,
  minMoves: args.record.minMoves,
  perfect: isPerfectSolve(args.record.moves, args.record.minMoves),
  timeMs: args.record.timeMs,
  grid: [true, true, true],
  rank: args.rank,
  totalPlayers: args.totalPlayers,
  streak: args.record.streak,
  bestStreak: args.bestStreak,
  flairEarned: args.record.flairEarned,
  flairAwarded: args.record.flairAwarded,
  shareText: buildShareText({
    gameNumber: gameNumberForDate(args.date),
    score: args.record.score,
    moves: args.record.moves,
    streak: args.record.streak,
    difficulty: getDailyPuzzle(args.date).difficulty,
  }),
});

const parseSolveRequest = (body: unknown): SolveRequest | undefined => {
  if (!isRecord(body)) {
    return undefined;
  }
  const { moves, elapsedMs, positions } = body;
  if (
    typeof moves !== 'number' ||
    !Number.isInteger(moves) ||
    moves < 0 ||
    typeof elapsedMs !== 'number' ||
    !Number.isFinite(elapsedMs) ||
    elapsedMs < 0 ||
    !Array.isArray(positions) ||
    positions.length !== 3
  ) {
    return undefined;
  }
  for (const position of positions) {
    if (
      typeof position !== 'number' ||
      !Number.isInteger(position) ||
      position < 0 ||
      position > 7
    ) {
      return undefined;
    }
  }
  return { moves, elapsedMs, positions };
};

const badRequest = (message: string): ErrorResponse => ({
  status: 'error',
  message,
});

// ---------------------------------------------------------------------------
// GET /api/today — today's puzzle, resume state, and player snapshot
// ---------------------------------------------------------------------------

api.get('/today', async (c) => {
  const date = utcDateString();
  const puzzle = getDailyPuzzle(date);
  const user = await getCurrentUser();
  if (!user) {
    return c.json<TodayResponse>({
      type: 'today',
      date,
      gameNumber: puzzle.gameNumber,
      target: puzzle.target,
      start: puzzle.start,
      difficulty: puzzle.difficulty,
      minMoves: puzzle.minMoves,
      alreadyPlayed: false,
      previousResult: undefined,
      username: undefined,
      anonymous: true,
      streak: 0,
      stats: emptyPlayerStats,
    });
  }
  const [record, streak, stats] = await Promise.all([
    getPlay(user.userId, date),
    getStreak(user.userId),
    getStats(user.userId),
  ]);
  const playerStats = toPlayerStats(streak, stats);
  if (!record || !record.finished) {
    return c.json<TodayResponse>({
      type: 'today',
      date,
      gameNumber: puzzle.gameNumber,
      target: puzzle.target,
      start: puzzle.start,
      difficulty: puzzle.difficulty,
      minMoves: puzzle.minMoves,
      alreadyPlayed: false,
      previousResult: undefined,
      username: user.username,
      anonymous: false,
      streak: streak.current,
      stats: playerStats,
    });
  }
  const [rank, totalPlayers] = await Promise.all([
    getLeaderboardRank(date, user.userId),
    getLeaderboardSize(date),
  ]);
  return c.json<TodayResponse>({
    type: 'today',
    date,
    gameNumber: puzzle.gameNumber,
    target: puzzle.target,
    start: puzzle.start,
    difficulty: puzzle.difficulty,
    minMoves: puzzle.minMoves,
    alreadyPlayed: true,
    previousResult: buildResult({
      record,
      date,
      rank,
      totalPlayers,
      bestStreak: streak.best,
    }),
    username: user.username,
    anonymous: false,
    streak: streak.current,
    stats: playerStats,
  });
});

// ---------------------------------------------------------------------------
// POST /api/solve — verify the alignment, score it, persist for logged-in users
// ---------------------------------------------------------------------------

api.post('/solve', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json<ErrorResponse>(
      badRequest('Request body must be valid JSON'),
      400
    );
  }
  const parsed = parseSolveRequest(body);
  if (!parsed) {
    return c.json<ErrorResponse>(
      badRequest(
        'Invalid solve request: expected {moves, elapsedMs, positions[3]}'
      ),
      400
    );
  }
  const date = utcDateString();
  const puzzle = getDailyPuzzle(date);
  const aligned = parsed.positions.every((position, i) => {
    const glyph = puzzle.target[i];
    return glyph !== undefined && position === glyphIndex(glyph);
  });
  if (!aligned) {
    return c.json<ErrorResponse>(
      badRequest('The rings are not aligned yet'),
      400
    );
  }
  if (parsed.moves < puzzle.minMoves) {
    return c.json<ErrorResponse>(
      badRequest('Moves cannot be fewer than the minimum for today'),
      400
    );
  }
  const perfect = isPerfectSolve(parsed.moves, puzzle.minMoves);
  const bonus = speedBonus(parsed.elapsedMs);
  const score = solveScore({
    moves: parsed.moves,
    elapsedMs: parsed.elapsedMs,
    minMoves: puzzle.minMoves,
  });

  const user = await getCurrentUser();
  if (!user) {
    // Anonymous: scored, but stateless by design — nothing persists.
    return c.json<SolveResponse>({
      type: 'solve',
      score,
      moves: parsed.moves,
      minMoves: puzzle.minMoves,
      perfect,
      speedBonus: bonus,
      finished: true,
      result: undefined,
      stats: undefined,
    });
  }

  const record = (await getPlay(user.userId, date)) ?? newPlayRecord();
  if (record.finished) {
    return c.json<ErrorResponse>(
      badRequest("You have already finished today's game"),
      400
    );
  }
  const finishedAt = Date.now();
  const [streak, stats] = await Promise.all([
    getStreak(user.userId),
    getStats(user.userId),
  ]);
  const newCurrent = nextStreak({
    lastPlayed: streak.lastPlayed,
    current: streak.current,
    date,
  });
  const newBest = Math.max(streak.best, newCurrent);
  const newStreak: StreakRecord = {
    current: newCurrent,
    best: newBest,
    lastPlayed: date,
  };
  const newStats: StatsRecord = {
    games: stats.games + 1,
    totalScore: stats.totalScore + score,
    totalMoves: stats.totalMoves + parsed.moves,
    perfectDays: stats.perfectDays + (perfect ? 1 : 0),
  };
  const username = user.username ?? 'unknown';
  const flair = await awardStreakFlair({
    subredditName: context.subredditName,
    username: user.username,
    streak: newCurrent,
  });
  record.finished = true;
  record.score = score;
  record.moves = parsed.moves;
  record.minMoves = puzzle.minMoves;
  record.timeMs = parsed.elapsedMs;
  record.finishedAt = finishedAt;
  record.streak = newCurrent;
  record.flairEarned = flair.flairEarned;
  record.flairAwarded = flair.flairAwarded;
  await Promise.all([
    savePlay(user.userId, date, record),
    saveStreak(user.userId, newStreak),
    saveStats(user.userId, newStats),
    addLeaderboardEntry(
      date,
      user.userId,
      score,
      finishedAt,
      username,
      parsed.moves
    ),
    updateStreakLeaderboard(user.userId, newBest, username),
  ]);
  const [rank, totalPlayers] = await Promise.all([
    getLeaderboardRank(date, user.userId),
    getLeaderboardSize(date),
  ]);
  return c.json<SolveResponse>({
    type: 'solve',
    score,
    moves: parsed.moves,
    minMoves: puzzle.minMoves,
    perfect,
    speedBonus: bonus,
    finished: true,
    result: buildResult({
      record,
      date,
      rank,
      totalPlayers,
      bestStreak: newBest,
    }),
    // The client shows stats from its mount-time /today snapshot, so the
    // finish response must carry the post-game stats — otherwise the result
    // screen keeps showing the pre-game (all-zero, for a first game) values.
    stats: toPlayerStats(newStreak, newStats),
  });
});

// ---------------------------------------------------------------------------
// GET /api/leaderboard — today's top 10 + the caller's own entry
// ---------------------------------------------------------------------------

api.get('/leaderboard', async (c) => {
  const date = utcDateString();
  const [top, totalPlayers, user] = await Promise.all([
    getTopEntries(date, 10),
    getLeaderboardSize(date),
    getCurrentUser(),
  ]);
  const entries: LeaderboardEntry[] = await Promise.all(
    top.map(async (entry, index) => ({
      rank: index + 1,
      username: entry.username,
      score: entry.score,
      moves: entry.moves,
      snoovatar: await getSnoovatar(entry.username),
    }))
  );
  let me: LeaderboardEntry | undefined;
  if (user && !top.some((entry) => entry.userId === user.userId)) {
    const [meta, rank] = await Promise.all([
      getLeaderboardMeta(date, user.userId),
      getLeaderboardRank(date, user.userId),
    ]);
    if (meta && rank !== undefined) {
      me = {
        rank,
        username: meta.username,
        score: meta.score,
        moves: meta.moves,
        snoovatar: await getSnoovatar(meta.username),
      };
    }
  }
  return c.json<LeaderboardResponse>({
    type: 'leaderboard',
    date,
    entries,
    me,
    totalPlayers,
  });
});

// ---------------------------------------------------------------------------
// GET /api/leaderboard/streaks — all-time top 10 by best streak
// ---------------------------------------------------------------------------

api.get('/leaderboard/streaks', async (c) => {
  const top = await getTopStreaks(10);
  const entries = await Promise.all(
    top.map(async (entry, index) => ({
      rank: index + 1,
      username: entry.username,
      bestStreak: entry.bestStreak,
      snoovatar: await getSnoovatar(entry.username),
    }))
  );
  return c.json<StreakLeaderboardResponse>({
    type: 'streak-leaderboard',
    entries,
  });
});

// ---------------------------------------------------------------------------
// GET /api/community — today's community solve stat (read-only aggregate)
// ---------------------------------------------------------------------------

api.get('/community', async (c) => {
  const date = utcDateString();
  const summary = await getCommunitySolves(date);
  return c.json<CommunityResponse>({
    type: 'community',
    date,
    finishers: summary.finishers,
    avgMoves: summary.avgMoves,
  });
});

// ---------------------------------------------------------------------------
// GET /api/stats — the caller's stats (zeros for anonymous users)
// ---------------------------------------------------------------------------

api.get('/stats', async (c) => {
  const user = await getCurrentUser();
  if (!user) {
    return c.json<StatsResponse>({ type: 'stats', stats: emptyPlayerStats });
  }
  const [streak, stats] = await Promise.all([
    getStreak(user.userId),
    getStats(user.userId),
  ]);
  return c.json<StatsResponse>({
    type: 'stats',
    stats: toPlayerStats(streak, stats),
  });
});

// ---------------------------------------------------------------------------
// GET /api/yesterday — yesterday's puzzle, with the alignment revealed
// ---------------------------------------------------------------------------

api.get('/yesterday', async (c) => {
  const date = addDays(utcDateString(), -1);
  const puzzle = getDailyPuzzle(date);
  return c.json<YesterdayResponse>({
    type: 'yesterday',
    date,
    gameNumber: puzzle.gameNumber,
    target: puzzle.target,
    start: puzzle.start,
    difficulty: puzzle.difficulty,
    minMoves: puzzle.minMoves,
  });
});

// ---------------------------------------------------------------------------
// POST /api/share-comment — post the result as a comment on the current post
// ---------------------------------------------------------------------------

api.post('/share-comment', async (c) => {
  const postId = context.postId;
  if (!postId) {
    return c.json<ErrorResponse>(
      badRequest('This action requires opening the game from a post'),
      400
    );
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json<ErrorResponse>(
      badRequest('Request body must be valid JSON'),
      400
    );
  }
  if (
    !isRecord(body) ||
    typeof body.text !== 'string' ||
    body.text.trim().length === 0
  ) {
    return c.json<ErrorResponse>(
      badRequest('Share text must be a non-empty string'),
      400
    );
  }
  const text = body.text.trim();
  if (!context.userId) {
    return c.json<ShareCommentResponse>({
      type: 'share-comment',
      ok: false,
      reason: 'Log in to Reddit to share your result as a comment.',
      commentId: undefined,
      pinned: false,
    });
  }
  try {
    // Best-effort: the share lands as a reply to the pinned discussion
    // comment when one exists, and falls back to a top-level comment on
    // the post when pinning failed — the share must never break.
    const pinnedId = await ensurePinnedComment(postId, PINNED_COMMENT_TEXT);
    const comment = await reddit.submitComment({
      id: pinnedId ?? postId,
      text,
      runAs: 'USER',
    });
    return c.json<ShareCommentResponse>({
      type: 'share-comment',
      ok: true,
      reason: undefined,
      commentId: comment.id,
      pinned: pinnedId !== undefined,
    });
  } catch (error) {
    // Never a 500: the client falls back to clipboard copy on ok:false.
    console.error('Failed to post share comment:', error);
    const reason =
      error instanceof Error
        ? error.message
        : 'Could not post the comment.';
    return c.json<ShareCommentResponse>({
      type: 'share-comment',
      ok: false,
      reason,
      commentId: undefined,
      pinned: false,
    });
  }
});

// ---------------------------------------------------------------------------
// POST /api/subscribe — subscribe the caller to this subreddit
// ---------------------------------------------------------------------------

api.post('/subscribe', async (c) => {
  if (!context.userId) {
    return c.json<SubscribeResponse>({
      type: 'subscribe',
      ok: false,
      reason: 'Log in to Reddit to subscribe.',
    });
  }
  try {
    await reddit.subscribeToCurrentSubreddit();
    return c.json<SubscribeResponse>({
      type: 'subscribe',
      ok: true,
      reason: undefined,
    });
  } catch (error) {
    console.error('Failed to subscribe to subreddit:', error);
    const reason =
      error instanceof Error ? error.message : 'Could not subscribe.';
    return c.json<SubscribeResponse>({
      type: 'subscribe',
      ok: false,
      reason,
    });
  }
});

// ---------------------------------------------------------------------------
// GET /api/splash — light payload for the inline (feed) view
// ---------------------------------------------------------------------------

api.get('/splash', async (c) => {
  const date = utcDateString();
  const user = await getCurrentUser();
  const [topScore, totalPlayers] = await Promise.all([
    getTopScore(date),
    getLeaderboardSize(date),
  ]);
  if (!user) {
    return c.json<SplashResponse>({
      type: 'splash',
      date,
      gameNumber: gameNumberForDate(date),
      played: false,
      score: undefined,
      topScore,
      totalPlayers,
      streak: 0,
    });
  }
  const [record, streak] = await Promise.all([
    getPlay(user.userId, date),
    getStreak(user.userId),
  ]);
  const played = record?.finished ?? false;
  return c.json<SplashResponse>({
    type: 'splash',
    date,
    gameNumber: gameNumberForDate(date),
    played,
    score: played ? record?.score : undefined,
    topScore,
    totalPlayers,
    streak: streak.current,
  });
});
