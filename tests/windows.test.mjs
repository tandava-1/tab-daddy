import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitByWindow } from '../lib/analyze.js';

const tab = (id, windowId) => ({ id, windowId });

test('one window: one piece with every tab, in order', () => {
  assert.deepEqual(splitByWindow([tab(1, 7), tab(2, 7), tab(3, 7)]), [[7, [1, 2, 3]]]);
});

test('two windows: one piece per window, first-seen window first', () => {
  const tabs = [tab(1, 9), tab(2, 7), tab(3, 9), tab(4, 7)];
  assert.deepEqual(splitByWindow(tabs), [[9, [1, 3]], [7, [2, 4]]]);
});

test('closed tabs are left out, and a window with none left gets no piece', () => {
  const tabs = [tab(1, 9), tab(2, 7), tab(3, 9)];
  assert.deepEqual(splitByWindow(tabs, new Set([1, 3])), [[9, [1, 3]]]);
});

// Pins current behaviour while the question is open: a planned group of two
// tabs in two windows becomes two one-tab pieces (two one-tab groups).
test('open question: a two-window group can split into one-tab pieces', () => {
  const pieces = splitByWindow([tab(1, 9), tab(2, 7)]);
  assert.deepEqual(pieces.map(([, ids]) => ids.length), [1, 1]);
});
