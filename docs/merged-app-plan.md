# Merged app plan: TripShare + Pocket Ledger (branch feature/merged-app)

Decided with the user on 2026-12-26 (see memory `project-merged-app`). This file is the working plan; engineering-review.md records what actually shipped.

## Goals
One app for phone and desktop: shared trips/expenses/settlement plus a personal ledger. Faster, steadier, one visual system (direction A, neutral glass, light + dark). Chinese and English, switchable.

## Information architecture
- Bottom bar (phone): Home | Spaces | + | Settle | Me. Desktop: sidebar with the same entries plus the space list; right rail for due/settle items.
- Home: all spaces combined (you owe / you're owed per currency), this month's personal spending, due soon, recent.
- Space (trip or everyday group): Home, Itinerary (trips only), Expenses, Settle up, More. Already shipped as one navigation per space (a2bdeda).
- Me (personal ledger): transactions, recurring items, life bills (confirm / ignore period), monthly summary + source chart, budgets, CSV export, my payables and receivables.

## Kept from Pocket Ledger
Income/expense/refund entries; 9 fixed categories with icons; multi-currency (no conversion); recurring rules; recurring income due/confirm; life bills (confirm paid, ignore period); monthly summary and source chart; monthly budgets; CSV export; payables/receivables from spaces.
Cut: custom categories, templates, ICS export, platform instalments, deposits, prepaid/postpaid, credit cards, savings goals, six palettes/neon worlds, WebMCP.

## Architecture decisions
1. Same repo and database. Personal tables are added with additive Drizzle migrations: personal_transactions, personal_rules, personal_occurrences, personal_budgets, personal_commitments (all keyed by owner). Nothing in the shared ledger tables changes.
2. No sync layer. "My payables/receivables" are computed on read from each space's canonical settlement transfers for the member the user confirmed as themselves. Removes the token, lease, staged resync and delivery machinery (trip-sync, payable_delivery, trip_payables). Consumption stays by bill date; payments and Undo never create or delete consumption (AGENTS.md).
3. Identity: Cloudflare Access (email one-time code). The Worker must verify the `Cf-Access-Jwt-Assertion` JWT against the team's public keys and audience; the plain email header is not trusted on its own, and the workers.dev URL must be disabled so Access cannot be bypassed.
4. Offline: a durable write queue in IndexedDB with idempotent retry (existing request ids), shown as a sync state in the header. Reads use stale-while-revalidate with ETag (already present).
5. i18n: message catalogue (zh, en) with the device language as default; amounts and dates stay locale-neutral as today.
6. Design system: tokens for colour, radius, spacing, glass layers (max 3 blur layers, reduced-transparency and reduced-motion fallbacks), 44px targets, one CSS file set replacing globals.css/overrides.css page by page. Old CSS is deleted only when its page is migrated.

## Phases (each shipped and verified on its own, previous version kept for rollback)
1. Design system A and new shell (tokens, bottom bar, desktop sidebar, sheets, language switch). No data change.
2. Home and Spaces list across all spaces.
3. Me: personal ledger pages and tables, with import preview from the exported Pocket Ledger data.
4. Payables/receivables inside the app; retire the sync code.
5. Auth swap (Cloudflare Access + JWT verification), offline queue, performance pass (bundle size, request count, list virtualisation).
6. Deploy to the new Cloudflare account, import real data with preview + user confirmation, user acceptance on a phone.

## Verification rules
Types, build and the full suite per phase; browser checks at 375 and 1280 in light and dark with synthetic QA data only; real data is touched only by the import step and only after the user confirms the preview. No claim of device or Cloudflare testing that was not done.

## Risks
- Login replacement is the highest-risk step (bypass or lock-out); tested with a second email before cutover.
- Pocket Ledger logic (recurring rules, life-bill confirmation, due dates) is non-trivial and was not read yet beyond its API surface; phase 3 starts by porting its tests.
- Both apps keep running unchanged on the old platform until the user accepts the new one.
