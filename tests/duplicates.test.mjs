import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicates, displayTitle, stillOpen } from '../lib/analyze.js';
import { isReadable } from '../lib/tabs.js';
import * as F from './helpers.mjs';

test('regression: blank New Tab pages are not duplicates', () => {
  assert.equal(findDuplicates([F.tab('chrome://newtab/', 'New Tab'), F.tab('chrome://newtab/', 'New Tab')]).length, 0);
});

test('the same page at different-looking addresses is a duplicate', () => {
  const t = [F.tab('https://github.com/x/y', 'a'), F.tab('http://www.github.com/x/y/?utm_source=n#readme', 'b')];
  assert.equal(findDuplicates(t).length, 1);
});

test('which tabs can be read', () => {
  assert.equal(isReadable({ url: 'https://a.com', status: 'complete' }), true);
  assert.equal(isReadable({ url: 'https://a.com', discarded: true }), false);
  assert.equal(isReadable({ url: 'https://a.com', status: 'unloaded' }), false);
  assert.equal(isReadable({ url: 'chrome://newtab' }), false);
  assert.equal(isReadable({ url: 'https://chromewebstore.google.com/detail/x' }), false);
});

test('a duplicate set is named by a copy that has a real title, not a loading one', () => {
  const url = 'https://github.com/x/y';
  const loading = F.tab(url, url, { active: true });
  const loaded = F.tab(url, 'x/y: a repo');
  const [set] = findDuplicates([loading, loaded]);
  assert.equal(set.keep, loading);
  assert.equal(displayTitle(set), 'x/y: a repo');
});

test('a duplicate set whose copies are all loading falls back to the address', () => {
  const url = 'https://github.com/x/z';
  const [set] = findDuplicates([F.tab(url, url), F.tab(url, '')]);
  assert.equal(displayTitle(set), url);
});

test('tabs closed since the last refresh are dropped before acting on them', () => {
  const a = F.tab('https://a.example/', 'a');
  const b = F.tab('https://b.example/', 'b');
  assert.deepEqual(stillOpen([a.id, b.id, 999999], [a, b]), [a.id, b.id]);
  assert.deepEqual(stillOpen([a.id], []), []);
});
