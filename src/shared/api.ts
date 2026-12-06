/**
 * Shared API contract between the Devvit server (Hono routes) and the
 * React client. The server owns the daily target and all scoring; the
 * client knows the target glyphs (they are the puzzle goal) but never
 * scores itself — the server verifies the submitted positions.
 */

export type GlyphId =
  | 'sun'
  | 'moon'
  | 'star'
  | 'comet'
  | 'planet'
  | 'eclipse'
  | 'meteor'
  | 'constellation';

export type Difficulty = 'easy' | 'medium' | 'hard';

/** One ring's state: the glyph index (0-7) sitting under the top marker. */
export type RingPosition = number;

/** The three target glyphs, outer ring first, in ring order. */
export type TargetTriple = [GlyphId, GlyphId, GlyphId];

/** The three starting positions, outer ring first, in ring order. */
export type StartTriple = [number, number, number];

/** One day's puzzle, as computed by the shared daily logic. */
export type DailyPuzzle = {
  date: string;
  gameNumber: number;
  dayInCycle: number;
  target: TargetTriple;
  start: StartTriple;
  difficulty: Difficulty;
  minMoves: number;
};

export type PlayerStats = {
  gamesPlayed: number;
  avgScore: number;
  bestStreak: number;
  currentStreak: number;
  perfectDays: number;
  avgMoves: number;
};

export type GameResult = {
  score: number;
  moves: number;
  minMoves: number;
  /** Server-authoritative: true when moves <= minMoves + 3 (see isPerfectSolve). */
  perfect: boolean;
  /** Milliseconds from first interaction to the final lock. */
  timeMs: number;
  /** One entry per ring: true = locked on its target glyph. */
  grid: boolean[];
  rank: number | undefined;
  totalPlayers: number;
  streak: number;
  bestStreak: number;
  /** Flair text earned by this game's streak milestone, if any. */
  flairEarned: string | undefined;
  /** True only when the Reddit flair API call actually succeeded. */
  flairAwarded: boolean;
  shareText: string;
};

export type LeaderboardEntry = {
  rank: number;
  username: string;
  score: number;
  moves: number;
  snoovatar: string | undefined;
};

export type StreakLeaderboardEntry = {
  rank: number;
  username: string;
  bestStreak: number;
  snoovatar: string | undefined;
};

export type TodayResponse = {
  type: 'today';
  date: string;
  gameNumber: number;
  target: TargetTriple;
  start: StartTriple;
  difficulty: Difficulty;
  minMoves: number;
  alreadyPlayed: boolean;
  previousResult: GameResult | undefined;
  username: string | undefined;
  anonymous: boolean;
  streak: number;
  stats: PlayerStats;
};

export type SolveRequest = {
  /** Total snap-steps the player rotated, across all three rings. */
  moves: number;
  /** Milliseconds from first interaction to the final lock. */
  elapsedMs: number;
  /** Final ring positions, outer ring first. Must equal the target. */
  positions: number[];
};

export type SolveResponse = {
  type: 'solve';
  score: number;
  moves: number;
  minMoves: number;
  perfect: boolean;
  speedBonus: number;
  finished: boolean;
  result: GameResult | undefined;
  /**
   * Post-game stats, present only when a logged-in game finishes. The
   * client shows stats from its mount-time /today snapshot, so without
   * these the result screen would keep showing pre-game values.
   */
  stats: PlayerStats | undefined;
};

export type LeaderboardResponse = {
  type: 'leaderboard';
  date: string;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | undefined;
  totalPlayers: number;
};

export type StreakLeaderboardResponse = {
  type: 'streak-leaderboard';
  entries: StreakLeaderboardEntry[];
};

/** Read-only community aggregate for today: finisher count + mean moves. */
export type CommunityResponse = {
  type: 'community';
  date: string;
  finishers: number;
  avgMoves: number;
};

export type StatsResponse = {
  type: 'stats';
  stats: PlayerStats;
};

export type YesterdayResponse = {
  type: 'yesterday';
  date: string;
  gameNumber: number;
  target: TargetTriple;
  start: StartTriple;
  difficulty: Difficulty;
  minMoves: number;
};

export type ShareCommentRequest = {
  text: string;
};

export type ShareCommentResponse = {
  type: 'share-comment';
  ok: boolean;
  reason: string | undefined;
  /** Id of the posted share comment, when one was created. */
  commentId: string | undefined;
  /** True when the share landed as a reply to the pinned discussion comment. */
  pinned: boolean;
};

export type SubscribeResponse = {
  type: 'subscribe';
  ok: boolean;
  reason: string | undefined;
};

export type SplashResponse = {
  type: 'splash';
  date: string;
  gameNumber: number;
  played: boolean;
  score: number | undefined;
  topScore: number | undefined;
  totalPlayers: number;
  /** Current consecutive-day streak (0 for anonymous players). */
  streak: number;
};

export type ErrorResponse = {
  status: 'error';
  message: string;
};
