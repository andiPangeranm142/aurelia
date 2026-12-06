/**
 * Unit tests for the pure community aggregation in ./community.
 *
 * Same loader pattern as game.test.ts: the shared tsconfig does not allow
 * '.ts' import extensions, so the module under test is dynamically imported
 * after registering ./test-loader.ts.
 */
/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises -- node:test's test()
   returns a promise the test runner manages; awaiting every call would be noise. */
import { register } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

register('./test-loader.ts', import.meta.url);

const { summarizeCommunity } = await import('./community');

test('empty day: zero finishers and zero average moves', () => {
  assert.deepEqual(summarizeCommunity([]), { finishers: 0, avgMoves: 0 });
});

test('one finisher: the average is that player\u2019s move count', () => {
  assert.deepEqual(summarizeCommunity([6]), { finishers: 1, avgMoves: 6 });
});

test('several finishers: mean rounded to one decimal', () => {
  assert.deepEqual(summarizeCommunity([6, 8, 10]), {
    finishers: 3,
    avgMoves: 8,
  });
  assert.deepEqual(summarizeCommunity([6, 7]), {
    finishers: 2,
    avgMoves: 6.5,
  });
  assert.deepEqual(summarizeCommunity([6, 7, 7]), {
    finishers: 3,
    avgMoves: 6.7,
  });
});
