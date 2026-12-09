import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT, SUBMITTED, shippedFiles, compareVersions, importsOf, htmlRefsOf, checkPackage,
} from '../tools/package.mjs';

const readReal = (f) => readFileSync(join(ROOT, f), 'utf8');

test('the repo as it stands passes the package check', () => {
  const { version } = JSON.parse(readReal(SUBMITTED));
  assert.deepEqual(checkPackage({ files: shippedFiles(), read: readReal, lastSubmitted: version }), []);
});

test('the package never ships tests, tools, docs or the privacy page', () => {
  for (const f of shippedFiles()) {
    assert.match(f, /^(manifest\.json|background\.js|popup\.(html|css|js)|lib\/[^/]+\.js|icons\/[^/]+\.png)$/, f);
  }
});

test('compareVersions orders Chrome-style versions', () => {
  assert.equal(compareVersions('2.0.1', '2.0.0'), 1);
  assert.equal(compareVersions('2.0', '2.0.0'), 0);
  assert.equal(compareVersions('2.0.0', '2.0.1'), -1);
  assert.equal(compareVersions('2.10.0', '2.9.9'), 1);
});

test('import and html reference parsing', () => {
  assert.deepEqual(importsOf("import { a } from './lib/x.js';\nimport './y.js';\nconst s = 'import z from \"q\"';"), ['./lib/x.js', './y.js']);
  assert.deepEqual(htmlRefsOf('<link rel="stylesheet" href="popup.css"><script type="module" src="popup.js"></script>'), ['popup.css', 'popup.js']);
});

// A small fake package to show each check firing.
function fake(overrides = {}) {
  const files = {
    'manifest.json': JSON.stringify({
      version: '2.0.1', permissions: ['tabs', 'tabGroups', 'scripting'],
      optional_host_permissions: ['<all_urls>'],
      background: { service_worker: 'background.js' }, action: { default_popup: 'popup.html' },
    }),
    'background.js': "import { a } from './lib/a.js';",
    'popup.html': '<script type="module" src="popup.js"></script>',
    'popup.js': "import { a } from './lib/a.js';",
    'lib/a.js': 'export const a = 1;',
    ...overrides,
  };
  for (const [k, v] of Object.entries(files)) if (v === null) delete files[k];
  return { files: Object.keys(files), read: (f) => files[f] };
}

test('a clean fake package passes', () => {
  assert.deepEqual(checkPackage({ ...fake(), lastSubmitted: '2.0.0' }), []);
});

test('a version that is not higher than the last submitted is refused', () => {
  const p = checkPackage({ ...fake(), lastSubmitted: '2.0.1' });
  assert.equal(p.length, 1);
  assert.match(p[0], /not higher/);
});

test('a network call in a shipped file is caught', () => {
  const p = checkPackage({ ...fake({ 'lib/a.js': "export const a = fetch('https://x.example');" }), lastSubmitted: '2.0.0' });
  assert.ok(p.some((x) => /network/.test(x)), p.join('\n'));
});

test('an import that is not in the package is caught', () => {
  const p = checkPackage({ ...fake({ 'lib/a.js': null }), lastSubmitted: '2.0.0' });
  assert.ok(p.some((x) => /lib\/a\.js, which is not in the package/.test(x)), p.join('\n'));
});

test('an extra permission is caught', () => {
  const m = JSON.parse(fake().read('manifest.json'));
  m.permissions.push('storage');
  const p = checkPackage({ ...fake({ 'manifest.json': JSON.stringify(m) }), lastSubmitted: '2.0.0' });
  assert.ok(p.some((x) => /permissions are/.test(x)), p.join('\n'));
});

test('a remote script in the popup is caught', () => {
  const p = checkPackage({ ...fake({ 'popup.html': '<script src="https://cdn.example/x.js"></script><script type="module" src="popup.js"></script>' }), lastSubmitted: '2.0.0' });
  assert.ok(p.some((x) => /remote resource/.test(x)), p.join('\n'));
});
