import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseHebrewDate } from '../src/parse.js';

test('reads a day, a month and a year', () => {
  assert.deepEqual(parseHebrewDate('ט״ו בשבט תשפ״ד'), { day: 15, month: 'שבט', year: 784 });
});

test('works without a year', () => {
  assert.deepEqual(parseHebrewDate('כ״ה כסלו'), { day: 25, month: 'כסלו', year: null });
});

test('reads Adar I and Adar II without a geresh', () => {
  assert.deepEqual(parseHebrewDate('ט״ו אדר א'), { day: 15, month: 'אדר א', year: null });
  assert.deepEqual(parseHebrewDate('ט״ו אדר ב'), { day: 15, month: 'אדר ב', year: null });
});

test('returns null when there is no month', () => {
  assert.equal(parseHebrewDate('ט״ו'), null);
});
