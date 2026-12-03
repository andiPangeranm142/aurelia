/**
 * Pure game logic — no Devvit imports, so it runs in unit tests.
 *
 * One day, one sky: every player gets the same three target glyphs and
 * the same starting positions. Targets rotate through a fixed 50-day
 * list with no repeats inside a cycle; difficulty cycles easy / medium /
 * hard; starting offsets are date-seeded and always satisfy the day's
 * difficulty bounds.
 */
import type {
  DailyPuzzle,
  Difficulty,
  GlyphId,
  PlayerStats,
  StartTriple,
  TargetTriple,
  TodayResponse,
} from './api';

/** Day 1 of the game. Game numbers count up from here. */
export const GAME_EPOCH = '2026-11-30';

/** The eight celestial glyphs — the same set on every ring. */
export const GLYPHS: ReadonlyArray<GlyphId> = [
  'sun',
  'moon',
  'star',
  'comet',
  'planet',
  'eclipse',
  'meteor',
  'constellation',
];

/** Steps per ring: eight glyphs, one every 45 degrees. */
export const STEPS_PER_RING = 8;

export const GLYPH_LABELS: Record<GlyphId, string> = {
  sun: 'Sun',
  moon: 'Moon',
  star: 'Star',
  comet: 'Comet',
  planet: 'Planet',
  eclipse: 'Eclipse',
  meteor: 'Meteor',
  constellation: 'Constellation',
};

export const RING_LABELS: ReadonlyArray<string> = [
  'Outer ring',
  'Middle ring',
  'Inner ring',
];

export const POINTS_PER_RING = 100;
export const MAX_SPEED_BONUS = 50;
export const SPEED_BONUS_DECAY_PER_SECOND = 5;
export const PERFECT_BONUS = 100;
/** Three rings at 100 points each, plus the two bonuses. */
export const MAX_DAILY_SCORE =
  3 * POINTS_PER_RING + MAX_SPEED_BONUS + PERFECT_BONUS;

/** Days in one no-repeat target rotation. */
export const ROTATION_DAYS = 50;

/** Streak milestones and the flair text they earn. */
export const FLAIR_MILESTONES: ReadonlyArray<{
  days: number;
  text: string;
}> = [
  { days: 3, text: '✦ Stargazer' },
  { days: 7, text: '✦ Celestial Navigator' },
  { days: 30, text: '✦ Master of the Heavens' },
];

/** FNV-1a 32-bit hash — stable across runtimes. */
export const hashSeed = (value: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

/** Deterministic PRNG (mulberry32). */
export const mulberry32 = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const shuffle = <T>(items: ReadonlyArray<T>, rand: () => number): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) {
      throw new Error('Shuffle index out of bounds');
    }
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
};

/** Today's date as a UTC `YYYY-MM-DD` string. */
export const utcDateString = (when: Date = new Date()): string =>
  when.toISOString().slice(0, 10);

/** Add (or subtract) whole days to a `YYYY-MM-DD` date, in UTC. */
export const addDays = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Game number for a date: 1 on the epoch day, counting up daily. */
export const gameNumberForDate = (date: string): number => {
  const epoch = new Date(`${GAME_EPOCH}T00:00:00.000Z`).getTime();
  const day = new Date(`${date}T00:00:00.000Z`).getTime();
  return Math.floor((day - epoch) / 86_400_000) + 1;
};

/**
 * Whether a date has a game at all. Days before the epoch have none:
 * gameNumberForDate returns 0 (or negative) there, and no post must ever
 * be created for them — the 29 Nov 2026 install created a "Game #0" post
 * because nothing checked this.
 */
export const isGameDay = (date: string): boolean =>
  gameNumberForDate(date) >= 1;

export const glyphIndex = (glyph: GlyphId): number => GLYPHS.indexOf(glyph);

/** Shortest rotation between two ring positions, in snap-steps (0-4). */
export const shortestDistance = (from: number, to: number): number => {
  const clockwise = (((to - from) % STEPS_PER_RING) + STEPS_PER_RING) % STEPS_PER_RING;
  return Math.min(clockwise, STEPS_PER_RING - clockwise);
};

/** Clockwise snap-steps from one position to another (0-7). */
export const clockwiseSteps = (from: number, to: number): number =>
  (((to - from) % STEPS_PER_RING) + STEPS_PER_RING) % STEPS_PER_RING;

/** Fewest total snap-steps that solve a puzzle from its start. */
export const minMovesFor = (
  start: ReadonlyArray<number>,
  target: ReadonlyArray<GlyphId>
): number =>
  start.reduce((sum, position, i) => {
    const glyph = target[i];
    if (glyph === undefined) {
      throw new Error('Target triple is short');
    }
    return sum + shortestDistance(position, glyphIndex(glyph));
  }, 0);

/**
 * The 50-day target rotation: every possible triple (8 x 8 x 8 = 512),
 * shuffled once with a fixed seed, first 50 taken. Within one cycle no
 * target triple ever repeats; later cycles repeat the same order.
 */
export const buildRotation = (): TargetTriple[] => {
  const all: TargetTriple[] = [];
  for (const outer of GLYPHS) {
    for (const middle of GLYPHS) {
      for (const inner of GLYPHS) {
        all.push([outer, middle, inner]);
      }
    }
  }
  const rand = mulberry32(hashSeed('aurelia:rotation'));
  return shuffle(all, rand).slice(0, ROTATION_DAYS);
};

export const ROTATION: ReadonlyArray<TargetTriple> = buildRotation();

const DIFFICULTIES: ReadonlyArray<Difficulty> = ['easy', 'medium', 'hard'];

/** Difficulty for a day inside the cycle: easy, medium, hard, repeating. */
export const difficultyForDayInCycle = (dayInCycle: number): Difficulty => {
  const difficulty = DIFFICULTIES[dayInCycle % 3];
  if (difficulty === undefined) {
    throw new Error('Difficulty index out of bounds');
  }
  return difficulty;
};

/**
 * Starting positions for a day. Each ring starts a few snap-steps away
 * from its target, inside the day's difficulty bounds:
 * - easy: every ring 1-2 steps away (shortest distance).
 * - medium: every ring 1-4 steps away, at least one ring 3+, total 6-9.
 * - hard: every ring 1-4 steps away, total 10 or more.
 * Every ring always needs at least one step — no ring starts aligned.
 */
export const buildStart = (
  target: TargetTriple,
  difficulty: Difficulty,
  rand: () => number
): StartTriple => {
  const toStart = (clockwise: number[]): StartTriple => {
    const first = target[0];
    const second = target[1];
    const third = target[2];
    const step0 = clockwise[0];
    const step1 = clockwise[1];
    const step2 = clockwise[2];
    if (
      first === undefined ||
      second === undefined ||
      third === undefined ||
      step0 === undefined ||
      step1 === undefined ||
      step2 === undefined
    ) {
      throw new Error('Start build out of bounds');
    }
    const at = (glyph: GlyphId, step: number): number =>
      (((glyphIndex(glyph) - step) % STEPS_PER_RING) + STEPS_PER_RING) %
      STEPS_PER_RING;
    return [at(first, step0), at(second, step1), at(third, step2)];
  };

  const satisfies = (distances: number[]): boolean => {
    const total = distances.reduce((sum, d) => sum + d, 0);
    if (difficulty === 'easy') {
      return distances.every((d) => d >= 1 && d <= 2);
    }
    if (difficulty === 'medium') {
      return (
        distances.every((d) => d >= 1 && d <= 4) &&
        distances.some((d) => d >= 3) &&
        total >= 6 &&
        total <= 9
      );
    }
    return (
      distances.every((d) => d >= 1 && d <= 4) && total >= 10
    );
  };

  for (let attempt = 0; attempt < 40; attempt++) {
    const distances = [0, 1, 2].map(() => 1 + Math.floor(rand() * 4));
    if (!satisfies(distances)) {
      continue;
    }
    const clockwise = distances.map((d) =>
      rand() < 0.5 ? d : STEPS_PER_RING - d
    );
    return toStart(clockwise);
  }
  // Deterministic fallback (unreachable in practice: the draw succeeds
  // within a handful of attempts for every difficulty).
  const fallback: Record<Difficulty, number[]> = {
    easy: [1, 2, 1],
    medium: [3, 2, 2],
    hard: [4, 4, 3],
  };
  const distances = fallback[difficulty];
  const clockwise = distances.map((d) =>
    rand() < 0.5 ? d : STEPS_PER_RING - d
  );
  return toStart(clockwise);
};

/**
 * The full daily puzzle for a date: target triple, starting positions,
 * difficulty, and the minimum move count. Deterministic — the same date
 * always yields the same puzzle for every player.
 */
export const getDailyPuzzle = (date: string): DailyPuzzle => {
  const gameNumber = gameNumberForDate(date);
  const dayInCycle =
    (((gameNumber - 1) % ROTATION_DAYS) + ROTATION_DAYS) % ROTATION_DAYS;
  const target = ROTATION[dayInCycle];
  if (target === undefined) {
    throw new Error('Rotation index out of bounds');
  }
  const difficulty = difficultyForDayInCycle(dayInCycle);
  const rand = mulberry32(hashSeed(`aurelia:start:${date}`));
  const start = buildStart(target, difficulty, rand);
  return {
    date,
    gameNumber,
    dayInCycle,
    target,
    start,
    difficulty,
    minMoves: minMovesFor(start, target),
  };
};

/** Speed bonus: +50 instantly, −5 per second, floor 0. */
export const speedBonus = (elapsedMs: number): number => {
  const clamped = Math.max(0, Math.min(30_000, elapsedMs));
  return Math.max(
    0,
    MAX_SPEED_BONUS -
      SPEED_BONUS_DECAY_PER_SECOND * Math.floor(clamped / 1000)
  );
};

/** True when the solve counts as perfect: within minimum moves + 3. */
export const isPerfectSolve = (moves: number, minMoves: number): boolean =>
  moves <= minMoves + 3;

/** Total score for a finished game: 100 per ring + speed + perfect. */
export const solveScore = (args: {
  moves: number;
  elapsedMs: number;
  minMoves: number;
}): number => {
  const bonus = speedBonus(args.elapsedMs);
  const perfect = isPerfectSolve(args.moves, args.minMoves)
    ? PERFECT_BONUS
    : 0;
  return 3 * POINTS_PER_RING + bonus + perfect;
};

/**
 * Next streak after finishing a game today, from the stored record.
 * Finished yesterday → extend; finished today already → unchanged;
 * anything else → restart at 1.
 */
export const nextStreak = (args: {
  lastPlayed: string | undefined;
  current: number;
  date: string;
}): number => {
  if (args.lastPlayed === addDays(args.date, -1)) {
    return args.current + 1;
  }
  if (args.lastPlayed === args.date) {
    return args.current;
  }
  return 1;
};

/** Shareable result text for copy-to-clipboard / comments. */
export const buildShareText = (args: {
  gameNumber: number;
  score: number;
  moves: number;
  streak: number;
  difficulty: Difficulty;
}): string => {
  const lines = [
    `✦✦✦ Aurelia #${args.gameNumber} — ${args.score}/${MAX_DAILY_SCORE} in ${args.moves} moves (${args.difficulty}). The heavens are aligned.`,
  ];
  if (args.streak > 1) {
    lines.push(`✦ ${args.streak}-day streak`);
  }
  lines.push(`Can you beat ${args.moves} moves?`);
  return lines.join('\n');
};

/**
 * Refresh a /today snapshot with the post-game stats from a finished
 * /solve response. The snapshot is taken at mount, before the game is
 * played — for a first game its stats are all zeros. The result screen
 * reads stats from that snapshot, so the snapshot must be updated when
 * the game finishes or the stats row shows 0 games even though the
 * score, streak, and rank (which come from the fresh GameResult) are
 * correct. The header streak comes from the same snapshot, so it
 * refreshes too.
 */
export const applyFinishedStats = (
  today: TodayResponse,
  stats: PlayerStats
): TodayResponse => ({
  ...today,
  stats,
  streak: stats.currentStreak,
});
