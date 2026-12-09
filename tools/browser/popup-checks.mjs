// Checks the popup's edge cases in the real extension, with no outside network:
// pages come from a tiny local server, so it runs offline and the same each time.
//
//   node popup-checks.mjs [--shots=<dir>]
//
// 1. Duplicates: a copy that is still loading doesn't name the card; every
//    checkbox has a label; the danger button is legible in dark mode.
// 2. Closing duplicates after one of them was closed elsewhere still closes the rest.
// 3. When every tab is already in a group, the Groups panel says so.
// Exits non-zero on the first failed check.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { launch, REPO } from './chrome.mjs';

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const shots = arg('shots');
if (shots) fs.mkdirSync(shots, { recursive: true });

let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

const server = http.createServer((req, res) => {
  const name = req.url.replace(/\W/g, ' ').trim() || 'home';
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(`<!doctype html><title>Page ${name}</title><h1>${name}</h1>`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tabdaddy-checks-'));
const browser = await launch({ profile, extensions: true });
const id = await browser.installExtension(arg('ext') || REPO);
const sw = await (await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().includes(id))).worker();

async function openTabs(urls) {
  for (const u of urls) {
    const p = await browser.newPage();
    await p.goto(u, { waitUntil: 'domcontentloaded' });
  }
}

async function openPopup({ dark = false } = {}) {
  const popup = await browser.newPage();
  await popup.setViewport({ width: 400, height: 600, deviceScaleFactor: 2 });
  await popup.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
  popup.on('pageerror', (e) => check(false, `popup error: ${e.message}`));
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.waitForFunction(() => document.querySelectorAll('#groupsList .card, #groupsList .empty').length
    && !/Reading|Scanning/.test(document.getElementById('groupsSummary').textContent), { timeout: 15000 });
  return popup;
}

// The popup opened as a page queries "this window", which is the popup's own
// window here; "All windows" makes it see the tabs opened above.
const allWindows = (popup) => popup.click('input[name="scope"][value="all"]').then(() => new Promise((r) => setTimeout(r, 800)));

/* ---------- 1. duplicates panel ---------- */
await openTabs([`${base}/alpha`, `${base}/alpha`, `${base}/alpha`, `${base}/beta`]);
let popup = await openPopup({ dark: true });
await allWindows(popup);
await popup.click('[data-panel="duplicates"]');
const dup = await popup.evaluate(() => ({
  titles: [...document.querySelectorAll('#dupList .card-title')].map((t) => t.textContent),
  unlabelled: [...document.querySelectorAll('input[type=checkbox]')].filter((b) => !b.getAttribute('aria-label')).length,
  button: (() => { const s = getComputedStyle(document.getElementById('closeDupBtn')); return [s.color, s.backgroundColor]; })()
}));
check(dup.titles.length === 1 && dup.titles[0] === 'Page alpha', `duplicate card named by page title (${dup.titles})`);
check(dup.unlabelled === 0, `every checkbox has a label (${dup.unlabelled} missing)`);
check(dup.button[0] === 'rgb(16, 17, 26)', `dark-mode danger button uses dark text (${dup.button.join(' on ')})`);
if (shots) {
  await popup.evaluate(() => document.querySelector('#dupList .card')?.classList.add('is-open'));
  await popup.screenshot({ path: path.join(shots, 'duplicates-dark.png') });
}

/* ---------- 2. stale tab when closing duplicates ---------- */
const victim = await sw.evaluate(async (url) => {
  const [, second] = await chrome.tabs.query({ url });
  await chrome.tabs.remove(second.id);
  return second.id;
}, `${base}/alpha`);
await popup.click('#closeDupBtn');
await new Promise((r) => setTimeout(r, 1000));
const left = await sw.evaluate((url) => chrome.tabs.query({ url }).then((t) => t.length), `${base}/alpha`);
check(victim && left === 1, `closing duplicates after one closed elsewhere leaves one copy (${left} left)`);
await popup.close();

/* ---------- 3. everything already grouped ---------- */
await sw.evaluate(async (prefix) => {
  const ids = (await chrome.tabs.query({})).filter((t) => t.url.startsWith(prefix)).map((t) => t.id);
  for (const t of await chrome.tabs.query({})) if (!t.url.startsWith(prefix) && !t.url.startsWith('chrome-extension:')) await chrome.tabs.remove(t.id).catch(() => {});
  const g = await chrome.tabs.group({ tabIds: ids });
  await chrome.tabGroups.update(g, { title: 'Mine', color: 'blue' });
}, base);
popup = await openPopup();
await allWindows(popup);
const empty = await popup.evaluate(() => document.querySelector('#groupsList .empty strong')?.textContent);
check(empty === 'Everything is grouped', `all-grouped empty state (${empty})`);
if (shots) await popup.screenshot({ path: path.join(shots, 'all-grouped-light.png') });

await browser.close();
server.close();
fs.rmSync(profile, { recursive: true, force: true });
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
