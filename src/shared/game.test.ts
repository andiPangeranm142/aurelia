/**
 * Unit tests for the pure game logic in ./game.
 *
 * Node's type-stripping runner cannot resolve the extensionless relative
 * imports the shared modules use (game.ts imports './api'), so this file
 * registers ./test-loader.ts first and then dynamically imports the module
 * under test (static imports are linked before any module code runs, so a
 * static import of ./game would bypass the hook).
 */
// The shared tsconfig does not include Node types, so this file pulls them
// in itself for node:test / node:assert / node:module.
/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises -- node:test's test()
   returns a promise the test runner manages; awaiting every call would be noise. */
import { register } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Difficulty, PlayerStats, TodayResponse } from './api';

register('./test-loader.ts', import.meta.url);

const {
  FLAIR_MILESTONES,
  GLYPHS,
  MAX_DAILY_SCORE,
  ROTATION,
  ROTATION_DAYS,
  addDays,
  applyFinishedStats,
  buildShareText,
  difficultyForDayInCycle,
  gameNumberForDate,
  getDailyPuzzle,
  glyphIndex,
  isGameDay,
  isPerfectSolve,
  minMovesFor,
  nextStreak,
  shortestDistance,
  solveScore,
  speedBonus,
  utcDateString,
} = await import('./game');

/** All dates of the first 50-day cycle, starting on the epoch. */
const cycleDates = (): string[] => {
  const dates: string[] = [];
  for (let i = 0; i < ROTATION_DAYS; i++) {
    dates.push(addDays('2026-11-30', i));
  }
  return dates;
};

test('game numbers count up from the epoch', () => {
  assert.equal(gameNumberForDate('2026-11-30'), 1);
  assert.equal(gameNumberForDate('2026-12-01'), 2);
  assert.equal(gameNumberForDate('2026-12-30'), 31);
});

test('days before the epoch have no game', () => {
  // Regression: the 29 Nov 2026 install created a "Game #0" post because
  // nothing checked that the day before the epoch has no game.
  assert.equal(gameNumberForDate('2026-11-29'), 0);
  assert.equal(isGameDay('2026-11-29'), false);
  assert.equal(isGameDay('2026-11-30'), true);
  assert.equal(isGameDay('2026-12-01'), true);
});

test('daily puzzle is deterministic: same date gives the same puzzle', () => {
  const first = getDailyPuzzle('2026-11-30');
  const second = getDailyPuzzle('2026-11-30');
  assert.deepEqual(first, second);
  assert.equal(first.gameNumber, 1);
  assert.equal(first.target.length, 3);
  assert.equal(first.start.length, 3);
});

test('rotation holds 50 unique target triples', () => {
  assert.equal(ROTATION.length, ROTATION_DAYS);
  const keys = new Set(ROTATION.map((t) => t.join('|')));
  assert.equal(keys.size, ROTATION_DAYS);
  for (const triple of ROTATION) {
    for (const glyph of triple) {
      assert.ok(GLYPHS.includes(glyph), `unknown glyph ${glyph}`);
    }
  }
});

test('no target repeats inside one 50-day cycle; the cycle then repeats', () => {
  const seen = new Set<string>();
  for (const date of cycleDates()) {
    const key = getDailyPuzzle(date).target.join('|');
    assert.ok(!seen.has(key), `target repeats on ${date}: ${key}`);
    seen.add(key);
  }
  assert.equal(seen.size, ROTATION_DAYS);
  assert.deepEqual(
    getDailyPuzzle(addDays('2026-11-30', ROTATION_DAYS)).target,
    getDailyPuzzle('2026-11-30').target
  );
});

test('difficulty cycles easy / medium / hard across the 50 days', () => {
  const counts: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  for (let i = 0; i < ROTATION_DAYS; i++) {
    counts[difficultyForDayInCycle(i)] += 1;
  }
  assert.deepEqual(counts, { easy: 17, medium: 17, hard: 16 });
});

test('starting offsets satisfy the difficulty bounds every day of the cycle', () => {
  for (const date of cycleDates()) {
    const puzzle = getDailyPuzzle(date);
    const distances: number[] = [];
    for (let i = 0; i < 3; i++) {
      const glyph = puzzle.target[i];
      const position = puzzle.start[i];
      if (glyph === undefined || position === undefined) {
        throw new Error(`puzzle triple is short on ${date}`);
      }
      distances.push(shortestDistance(position, glyphIndex(glyph)));
    }
    // Every ring needs at least one step — no ring starts aligned.
    for (const d of distances) {
      assert.ok(d >= 1, `${date}: a ring starts aligned`);
      assert.ok(d <= 4, `${date}: distance ${d} exceeds the ring maximum`);
    }
    const total = distances.reduce((sum, d) => sum + d, 0);
    assert.equal(total, puzzle.minMoves);
    if (puzzle.difficulty === 'easy') {
      assert.ok(
        distances.every((d) => d <= 2),
        `${date}: easy day has a ring ${Math.max(...distances)} steps away`
      );
    }
    if (puzzle.difficulty === 'medium') {
      assert.ok(
        distances.some((d) => d >= 3),
        `${date}: medium day has no ring 3+ steps away`
      );
      assert.ok(total >= 6 && total <= 9, `${date}: medium total ${total}`);
    }
    if (puzzle.difficulty === 'hard') {
      assert.ok(total >= 10, `${date}: hard total ${total} is below 10`);
    }
  }
});

test('shortest distance wraps around the ring', () => {
  assert.equal(shortestDistance(0, 0), 0);
  assert.equal(shortestDistance(0, 1), 1);
  assert.equal(shortestDistance(0, 7), 1);
  assert.equal(shortestDistance(0, 4), 4);
  assert.equal(shortestDistance(7, 3), 4);
  assert.equal(shortestDistance(2, 6), 4);
});

test('minMovesFor sums the per-ring shortest distances', () => {
  assert.equal(minMovesFor([0, 0, 0], ['sun', 'sun', 'sun']), 0);
  assert.equal(minMovesFor([7, 0, 0], ['sun', 'moon', 'star']), 1 + 1 + 2);
  assert.equal(minMovesFor([4, 4, 4], ['sun', 'sun', 'sun']), 12);
});

test('speed bonus decays 5 per second from 50, floored at 0', () => {
  assert.equal(speedBonus(0), 50);
  assert.equal(speedBonus(999), 50);
  assert.equal(speedBonus(1000), 45);
  assert.equal(speedBonus(5000), 25);
  assert.equal(speedBonus(10000), 0);
  assert.equal(speedBonus(60000), 0);
  assert.equal(speedBonus(-500), 50);
});

test('perfect bonus applies at minimum moves + 3, not at + 4', () => {
  assert.equal(isPerfectSolve(9, 6), true);
  assert.equal(isPerfectSolve(10, 6), false);
  assert.equal(isPerfectSolve(3, 3), true);
  assert.equal(solveScore({ moves: 9, elapsedMs: 0, minMoves: 6 }), 450);
  assert.equal(solveScore({ moves: 10, elapsedMs: 0, minMoves: 6 }), 350);
  assert.equal(
    solveScore({ moves: 9, elapsedMs: 2000, minMoves: 6 }),
    300 + 40 + 100
  );
  assert.equal(MAX_DAILY_SCORE, 450);
});

test('streak extends only across consecutive days', () => {
  assert.equal(
    nextStreak({ lastPlayed: '2026-11-30', current: 4, date: '2026-12-01' }),
    5
  );
  assert.equal(
    nextStreak({ lastPlayed: '2026-12-01', current: 4, date: '2026-12-01' }),
    4
  );
  assert.equal(
    nextStreak({ lastPlayed: '2026-11-28', current: 4, date: '2026-12-01' }),
    1
  );
  assert.equal(
    nextStreak({ lastPlayed: undefined, current: 0, date: '2026-12-01' }),
    1
  );
});

test('flair milestones are 3, 7, and 30 with the Aurelia texts', () => {
  assert.deepEqual(
    FLAIR_MILESTONES.map((m) => m.days),
    [3, 7, 30]
  );
  assert.equal(FLAIR_MILESTONES[0]?.text, '✦ Stargazer');
  assert.equal(FLAIR_MILESTONES[1]?.text, '✦ Celestial Navigator');
  assert.equal(FLAIR_MILESTONES[2]?.text, '✦ Master of the Heavens');
});

test('share text carries the game number, score, moves, and streak', () => {
  const text = buildShareText({
    gameNumber: 1,
    score: 450,
    moves: 9,
    streak: 3,
    difficulty: 'easy',
  });
  assert.ok(text.includes('Aurelia #1'));
  assert.ok(text.includes('450/450'));
  assert.ok(text.includes('9 moves'));
  assert.ok(text.includes('3-day streak'));
  assert.ok(text.includes('Can you beat 9 moves?'));
  const solo = buildShareText({
    gameNumber: 2,
    score: 340,
    moves: 12,
    streak: 1,
    difficulty: 'hard',
  });
  assert.ok(!solo.includes('streak'));
  assert.ok(solo.includes('Can you beat 12 moves?'));
});

test('applyFinishedStats refreshes the snapshot streak and stats', () => {
  const today: TodayResponse = {
    type: 'today',
    date: '2026-11-30',
    gameNumber: 1,
    target: ['sun', 'moon', 'star'],
    start: [0, 0, 0],
    difficulty: 'easy',
    minMoves: 3,
    alreadyPlayed: false,
    previousResult: undefined,
    username: 'DemoPlayer',
    anonymous: false,
    streak: 0,
    stats: {
      gamesPlayed: 0,
      avgScore: 0,
      bestStreak: 0,
      currentStreak: 0,
      perfectDays: 0,
      avgMoves: 0,
    },
  };
  const stats: PlayerStats = {
    gamesPlayed: 1,
    avgScore: 450,
    bestStreak: 1,
    currentStreak: 1,
    perfectDays: 1,
    avgMoves: 9,
  };
  const updated = applyFinishedStats(today, stats);
  assert.equal(updated.streak, 1);
  assert.equal(updated.stats.gamesPlayed, 1);
});

test('utcDateString formats a UTC date', () => {
  assert.equal(utcDateString(new Date('2026-11-30T00:00:00.000Z')), '2026-11-30');
});
