# Competitor pass: tab-grouping extensions (Dec 2026)

Written 10 Dec 2026 during an unattended run. Sources are store listings,
Google's own pages and comparison blogs, read on that date; listings are the
developers' own claims and were not installed or tested. Nothing here is
decided: every idea that changes what the user sees is a product call, listed
at the end.

## Who else does this

| Product | Grouping | Duplicates | Other | Data |
|---|---|---|---|---|
| Chrome's built-in Tab organizer ("Organize similar tabs") | AI suggests groups with names and emoji, from the tab right-click menu or tab search | none | US, 18+, signed in only | Sends titles, URLs and group data of the window's tabs to Google |
| Tab Groups Extension (~100K users, 4.3★) | Custom matching rules (add, edit, import/export); shortcut "auto group by domain" | not listed | Save/restore groups as snapshots; many group shortcuts (collapse, move, close) | Says it collects nothing |
| Auto Tab Grouper (tiny, new) | By domain/subdomain, special cases for Google, Microsoft etc.; one-click "Clean Now"; ungrouped tabs moved to the end | Detects them | Group list: focus, collapse, close, ungroup | Local only; `tabs`, `tabGroups`, `storage` |
| Manage Tabs – Auto Group, Sort and Clean (tiny, new) | By topic from title/URL, optionally page content; or by domain; topic sensitivity setting | Close all in one click | Sort A–Z or by last visited; collapse all; **undo recent actions**; auto-collapse after grouping | Says "local", but its store privacy section declares web history and website content |
| SuperchargeNavigation (per its own blog) | Alt+G groups by domain | Removes automatically | Alt+K command bar; snapshots every 5 min | Local-first, no telemetry |
| Workona, OneTab, Tab Manager Plus | Workspaces / save-and-close lists; Tab Manager Plus uses native groups lightly | Workona and Tab Manager Plus flag duplicates | Workona needs an account; OneTab's share feature uploads the list | Server-side for Workona/OneTab sharing |

## What this says about Tab Daddy

- **Domain grouping is table stakes; content grouping is rare.** Four of the
  six group by site. Only one small, new extension tries topic grouping from
  page content, which Tab Daddy already does with use cases first.
- **Chrome's own organizer is the real competitor**, and its weak spot is the
  one Tab Daddy is built on: it sends tab titles and URLs to Google and is
  limited to signed-in US adults. Tab Daddy is local and works everywhere.
  This is worth saying in the listing (without naming Google's product,
  per the 2026-10-15 keyword-spam rejection).
- **Duplicates are common but shallow.** Others "detect" or "close in one
  click"; none of the listings mention tracking-parameter or `www.`
  normalisation, which `canonicalUrl` already does.
- **Undo and shortcuts are where Tab Daddy is behind.** Undo for grouping
  (one product) and a keyboard shortcut (two) are the gaps a power user would
  notice first. Tab Daddy's undo covers only closed duplicates, and only while
  the popup is open.
- **Privacy claims are cheap.** One "local only" product declares web history
  and site content in its store privacy section. Tab Daddy's claim is
  checked by `npm run package` (no network calls in shipped files), which is
  worth keeping.

## Ideas, in the order I'd do them

All need Shivank's call; none is built.

1. **Keyboard shortcut to open the popup** (manifest `commands`,
   `_execute_action`; no new permission). Users can set one in
   chrome://extensions/shortcuts today, but a suggested default makes it
   discoverable. Call: which key, and whether to mention it in the popup.
2. **Undo the last grouping**, while the popup is open (same rule as duplicate
   undo: memory only, so the privacy policy holds). Call: wording and where
   the button sits.
3. **Collapse groups after creating them**, as an option. Call: default on or
   off, and whether Tab Daddy should have settings at all (it has none today,
   and adding `storage` needs a store justification).
4. **Listing copy about the built-in organizer's limits**: "works without
   signing in, nothing leaves your computer". Call: listing copy is his.
5. **Sort tabs inside a group** (by site, then title) when applying. Call:
   whether reordering a user's tabs is welcome.

Not recommended: rule editors and saved snapshots (they turn a one-click tool
into a tab manager, and snapshots need disk storage, which breaks "Nothing is
written to disk").

## Related bug found earlier, still open

In "All windows", a planned group whose tabs sit in two windows becomes two
groups, possibly one tab each, because `chrome.tabs.group` takes one window
at a time. The split now lives in `lib/analyze.js:splitByWindow` with tests,
so whichever behaviour is chosen is a one-line change. Question raised in the
away-run backlog.

## Sources

- Chrome Help, Tab organizer: https://support.google.com/chrome/answer/14519765?hl=en
- Google blog, Chrome generative AI features (Jan 2024): https://blog.google/products/chrome/google-chrome-generative-ai-features-january-2024/
- Tab Groups Extension: https://chromewebstore.google.com/detail/tab-groups-extension/nplimhmoanghlebhdiboeellhgmgommi
- Auto Tab Grouper: https://chromewebstore.google.com/detail/eonkegcbjcpbkppojhjjlohfofgapibh
- Manage Tabs – Auto Group, Sort and Clean: https://chromewebstore.google.com/detail/manage-tabs-auto-group-so/cfbefjgkggbpmfajhngjbambkcaeegkg
- SuperchargeNavigation comparison (vendor blog, favours its own product): https://www.superchargebrowser.com/library/best-tab-organizer-chrome-2026/
- Tab Manager by Workona: https://chromewebstore.google.com/detail/tab-manager-by-workona/ailcmbgekjpnablpdkmaaccecekgdhlh
- Workona's own roundup: https://workona.com/reviews/best-tab-manager-extensions-for-chrome
- Android Authority roundup: https://androidauthority.com/best-tab-management-extensions-google-chrome-3298801
