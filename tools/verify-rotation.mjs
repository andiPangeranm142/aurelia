// verify-rotation.mjs — validates the Aurelia 50-day target rotation.
// Plain node, no dependencies. Exits 0 on pass, 1 on any failure, printing
// a report.
//
// Checks:
//   1. ROTATION holds exactly 50 target triples, all unique, all glyphs valid.
//   2. No target repeats inside one 50-day cycle; day 51 repeats day 1.
//   3. Difficulty split across the cycle is 17 easy / 17 medium / 16 hard.
//   4. Starting offsets satisfy the difficulty bounds every day:
//      easy: every ring 1-2 steps away; medium: at least one ring 3+,
//      total 6-9; hard: total 10+. No ring ever starts aligned.
//   5. minMoves equals the sum of per-ring shortest distances.
//   6. The daily puzzle is deterministic (same date, same puzzle).

import { register } from 'node:module';

register('../src/shared/test-loader.ts', import.meta.url);

const {
  GLYPHS,
  ROTATION,
  ROTATION_DAYS,
  addDays,
  difficultyForDayInCycle,
  getDailyPuzzle,
  glyphIndex,
  minMovesFor,
  shortestDistance,
} = await import('../src/shared/game.ts');

const errors = [];
const fail = (msg) => errors.push(msg);

const dates = [];
for (let i = 0; i < ROTATION_DAYS; i++) {
  dates.push(addDays('2026-11-30', i));
}

// --- 1. Rotation size + uniqueness ------------------------------------------
if (ROTATION.length !== ROTATION_DAYS) {
  fail(`Rotation has ${ROTATION.length} triples, expected ${ROTATION_DAYS}`);
}
const seenTargets = new Set();
for (const triple of ROTATION) {
  for (const glyph of triple) {
    if (!GLYPHS.includes(glyph)) {
      fail(`Unknown glyph in rotation: ${glyph}`);
    }
  }
  const key = triple.join('|');
  if (seenTargets.has(key)) {
    fail(`Duplicate target triple: ${key}`);
  }
  seenTargets.add(key);
}

// --- 2-5. Per-day checks across the cycle -----------------------------------
const difficultyCounts = { easy: 0, medium: 0, hard: 0 };
const seenDaily = new Set();
const rows = [];
for (const date of dates) {
  const first = getDailyPuzzle(date);
  const second = getDailyPuzzle(date);
  if (JSON.stringify(first) !== JSON.stringify(second)) {
    fail(`${date}: puzzle is not deterministic`);
  }
  const key = first.target.join('|');
  if (seenDaily.has(key)) {
    fail(`${date}: target repeats inside the cycle (${key})`);
  }
  seenDaily.add(key);
  difficultyCounts[first.difficulty] += 1;

  const distances = [];
  for (let i = 0; i < 3; i++) {
    const glyph = first.target[i];
    const position = first.start[i];
    const d = shortestDistance(position, glyphIndex(glyph));
    distances.push(d);
    if (d < 1) {
      fail(`${date}: ring ${i} starts aligned on its target`);
    }
    if (d > 4) {
      fail(`${date}: ring ${i} is ${d} steps away (ring maximum is 4)`);
    }
  }
  const total = distances.reduce((sum, d) => sum + d, 0);
  if (total !== first.minMoves) {
    fail(`${date}: minMoves ${first.minMoves} != summed distances ${total}`);
  }
  if (
    minMovesFor(first.start, first.target) !== first.minMoves
  ) {
    fail(`${date}: minMovesFor disagrees with puzzle minMoves`);
  }
  if (first.difficulty === 'easy' && !distances.every((d) => d <= 2)) {
    fail(`${date}: easy day has a ring ${Math.max(...distances)} steps away`);
  }
  if (first.difficulty === 'medium') {
    if (!distances.some((d) => d >= 3)) {
      fail(`${date}: medium day has no ring 3+ steps away`);
    }
    if (total < 6 || total > 9) {
      fail(`${date}: medium total ${total} outside 6-9`);
    }
  }
  if (first.difficulty === 'hard' && total < 10) {
    fail(`${date}: hard total ${total} is below 10`);
  }
  rows.push({ date, ...first, distances });
}

// --- 2b. Cycle repeats after 50 days ----------------------------------------
const day51 = getDailyPuzzle(addDays('2026-11-30', ROTATION_DAYS));
if (day51.target.join('|') !== getDailyPuzzle('2026-11-30').target.join('|')) {
  fail('Day 51 does not repeat the day 1 target');
}

// --- 3. Difficulty split ------------------------------------------------------
const EXPECTED_SPLIT = { easy: 17, medium: 17, hard: 16 };
for (const [difficulty, expected] of Object.entries(EXPECTED_SPLIT)) {
  if (difficultyCounts[difficulty] !== expected) {
    fail(
      `Difficulty "${difficulty}" count is ${difficultyCounts[difficulty]}, expected ${expected}`
    );
  }
}

// --- Report -------------------------------------------------------------------
console.log('=== Aurelia — target rotation verification ===');
console.log(`Rotation triples: ${ROTATION.length} (unique: ${seenTargets.size})`);
console.log(
  `Difficulty: easy ${difficultyCounts.easy} / medium ${difficultyCounts.medium} / hard ${difficultyCounts.hard}`
);
console.log(`Cycle days checked: ${dates.length}`);
console.log('');
console.log('First 5 days:');
for (const row of rows.slice(0, 5)) {
  console.log(
    `  #${String(row.gameNumber).padStart(2, '0')} ${row.date} ${row.difficulty.padEnd(6)} ` +
      `target ${row.target.join(',')} start [${row.start.join(',')}] ` +
      `distances [${row.distances.join(',')}] minMoves ${row.minMoves}`
  );
}
console.log(
  `  ... day 50: #50 ${rows[49].date} ${rows[49].difficulty} minMoves ${rows[49].minMoves}`
);
console.log(`Day 51 repeats day 1: ${day51.target.join(',')}`);

if (errors.length > 0) {
  console.log(`\nFAIL — ${errors.length} error(s):`);
  for (const e of errors) {
    console.log(`  ✗ ${e}`);
  }
  process.exit(1);
}
console.log('\nPASS — all checks passed.');
