#!/usr/bin/env node
// Builds the Chrome Web Store zip into docs/product/store/, after checking the
// things a store upload gets wrong: the version must be higher than the last
// one submitted, every shipped file must exist and every import must resolve
// inside the zip, permissions must be the ones the listing justifies, and no
// shipped file may make a network request.
//
//   node tools/package.mjs            check, then build tab-daddy-<version>.zip
//   node tools/package.mjs --check    check only
//   node tools/package.mjs --force    overwrite an existing zip of this version
//
// Never uploads anything. Submission is done by hand in the Developer Dashboard.

import { readFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const STORE_DIR = join('docs', 'product', 'store');
export const SUBMITTED = join(STORE_DIR, 'submitted.json');

const TOP_FILES = ['manifest.json', 'background.js', 'popup.html', 'popup.css', 'popup.js'];
export const EXPECTED_PERMISSIONS = ['scripting', 'tabGroups', 'tabs'];
export const EXPECTED_OPTIONAL_HOSTS = ['<all_urls>'];

// Anything that could send data off the machine. The listing and privacy policy
// promise there is none.
const NETWORK_PATTERNS = [
  /\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bWebSocket\b/, /\bsendBeacon\b/,
  /\bEventSource\b/, /\bimportScripts\s*\(/, /\bimport\s*\(\s*['"`]https?:/,
];

/** The files that go into the zip, relative to the repo root, sorted. */
export function shippedFiles(root = ROOT) {
  const list = [...TOP_FILES];
  for (const dir of ['lib', 'icons']) {
    for (const name of readdirSync(join(root, dir))) {
      if (dir === 'lib' ? name.endsWith('.js') : name.endsWith('.png')) list.push(`${dir}/${name}`);
    }
  }
  return list.sort();
}

/** -1, 0 or 1. Chrome versions are up to four dot-separated integers. */
export function compareVersions(a, b) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** Relative import specifiers in a JS module. */
export function importsOf(source) {
  const out = [];
  for (const m of source.matchAll(/^\s*import\s[^'"]*?from\s*['"]([^'"]+)['"]/gm)) out.push(m[1]);
  for (const m of source.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) out.push(m[1]);
  return out;
}

/** Local files an HTML page loads with <script src> or <link href>. */
export function htmlRefsOf(html) {
  const out = [];
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) out.push(m[1]);
  return out;
}

export function networkUses(source) {
  return NETWORK_PATTERNS.filter((re) => re.test(source)).map((re) => re.source);
}

/**
 * Returns a list of problems (empty when the package is fine).
 * `read(path)` returns a shipped file's text; `files` is the shipped list.
 */
export function checkPackage({ files, read, lastSubmitted }) {
  const problems = [];
  const have = new Set(files);
  const manifest = JSON.parse(read('manifest.json'));

  if (lastSubmitted && compareVersions(manifest.version, lastSubmitted) <= 0) {
    problems.push(`manifest version ${manifest.version} is not higher than the last submitted ${lastSubmitted}`);
  }

  const perms = [...(manifest.permissions ?? [])].sort();
  if (perms.join() !== EXPECTED_PERMISSIONS.join()) {
    problems.push(`permissions are [${perms}], expected [${EXPECTED_PERMISSIONS}] (the listing justifies only these)`);
  }
  const hosts = [...(manifest.optional_host_permissions ?? [])].sort();
  if (hosts.join() !== EXPECTED_OPTIONAL_HOSTS.join()) {
    problems.push(`optional host permissions are [${hosts}], expected [${EXPECTED_OPTIONAL_HOSTS}]`);
  }
  if (manifest.host_permissions?.length) problems.push('host_permissions must stay empty (site access is optional)');

  const referenced = [
    manifest.background?.service_worker,
    manifest.action?.default_popup,
    ...Object.values(manifest.icons ?? {}),
    ...Object.values(manifest.action?.default_icon ?? {}),
  ].filter(Boolean);
  for (const f of referenced) if (!have.has(f)) problems.push(`manifest refers to ${f}, which is not in the package`);

  for (const f of files) {
    if (f.endsWith('.html')) {
      for (const ref of htmlRefsOf(read(f))) {
        if (/^[a-z]+:/i.test(ref)) { problems.push(`${f} loads a remote resource: ${ref}`); continue; }
        const target = normalize(join(dirname(f), ref));
        if (!have.has(target)) problems.push(`${f} loads ${ref}, which is not in the package`);
      }
    }
    if (f.endsWith('.js')) {
      const src = read(f);
      for (const spec of importsOf(src)) {
        if (!spec.startsWith('.')) { problems.push(`${f} imports ${spec}, which is not a packaged file`); continue; }
        const target = normalize(join(dirname(f), spec));
        if (!have.has(target)) problems.push(`${f} imports ${spec}, which is not in the package`);
      }
      for (const use of networkUses(src)) problems.push(`${f} has a possible network call (${use})`);
    }
  }
  return problems;
}

function main(args) {
  const checkOnly = args.includes('--check');
  const force = args.includes('--force');
  const files = shippedFiles();
  const read = (f) => readFileSync(join(ROOT, f), 'utf8');
  const submitted = JSON.parse(readFileSync(join(ROOT, SUBMITTED), 'utf8'));
  const missing = files.filter((f) => !existsSync(join(ROOT, f)));
  const problems = missing.length
    ? missing.map((f) => `${f} is missing`)
    : checkPackage({ files, read, lastSubmitted: submitted.version });

  if (problems.length) {
    console.error('Package check failed:');
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  const { version } = JSON.parse(read('manifest.json'));
  console.log(`Package check passed: ${files.length} files, version ${version} (last submitted ${submitted.version}).`);
  if (checkOnly) return;

  const out = join(STORE_DIR, `tab-daddy-${version}.zip`);
  const outAbs = join(ROOT, out);
  if (existsSync(outAbs)) {
    if (!force) {
      console.error(`${out} already exists. Bump the version, or pass --force to rebuild it.`);
      process.exit(1);
    }
    rmSync(outAbs);
  }
  // -X drops macOS extra attributes; -D skips directory entries.
  execFileSync('zip', ['-X', '-D', '-q', outAbs, ...files], { cwd: ROOT, stdio: 'inherit' });
  const listed = execFileSync('unzip', ['-Z1', outAbs], { encoding: 'utf8' }).trim().split('\n').sort();
  if (listed.join('\n') !== files.join('\n')) {
    console.error('The zip does not hold exactly the shipped files:', listed);
    process.exit(1);
  }
  const sha = createHash('sha256').update(readFileSync(outAbs)).digest('hex');
  console.log(`Built ${out}\n  ${listed.length} files, ${readFileSync(outAbs).length} bytes\n  sha256 ${sha}`);
  console.log('Not uploaded. Submit it by hand: docs/product/store/listing.md, "Release steps".');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) main(process.argv.slice(2));
