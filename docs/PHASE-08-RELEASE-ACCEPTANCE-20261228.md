# Phase 8: release-acceptance report — 2026-12-28

## Release candidate, not a production deployment

All development changes are on `work/audit-repair-20261228`. Keep production `main` and the two current Vercel deployments unchanged until the owner explicitly initiates the release. Both apps disable Git-triggered deployments for this development branch. Do not switch off maintenance until the release checklist below is satisfied.

## Implemented and verified

- Added stable pagination for public course search (12 items) and administrative course directory (40 items), retaining public search/status/category filters.
- Applied two additive Supabase maintenance migrations to the intended project: 17 missing foreign-key covering indexes, equivalent predicate optimizations for 28 RLS policies, and restrictive active-member gates on library lists/items.
- Live metadata confirms 68 public tables, zero without RLS, 17 phase-8 indexes, and 15 active-member gate policies. Live course count is zero. No synthetic courses, accounts, answers, payments, or certificates were added to production.
- Supabase performance advisors no longer report the unindexed foreign keys or RLS initialization-plan issues reviewed in this phase. Remaining 114 unused-index informational findings require real workload observation; do not delete new FK indexes just because they are unused before launch. The 18 multiple-permissive-policy findings concern intentional role/operation access separation.
- Health advisor: zero findings. Security advisor: no ERROR-level findings; 5 RLS-without-policy INFO findings are intentionally service-only; six anonymous callable SECURITY DEFINER RPCs serve public archive/catalog or high-entropy lookup tokens, and 67 authenticated SECURITY DEFINER warnings remain (reviewed fixed search paths, permission/ownership checks and isolated tests, not a blanket security certification). Leaked-password detection warning remains because the provider feature is not available on the required free plan; no paid upgrade made.

## Verified tests

- ESLint and TypeScript pass for both workspaces; production builds for public and admin pass with isolated fixture configuration.
- 225 automated tests, including local HTTP checks: 225 passed, 0 failed, 0 skipped.
- Full isolated integration test: two units and three lessons, enrollment request and admin approval, blocked access before enrollment, partial timed video playback and exit/resume, completion, linked unit exam, final exam with manual grading/approval, certificate approval/public verification, student detail and separate student access denial. PGlite snapshot exported and restored in a second isolated instance; restored course lessons and issued certificate verified. This is a synthetic test database, not a copy of the real Supabase project.
- 90 successful local Chromium page visits across 390, 768 and 1366 px (30 routes, public and administrative), zero horizontal overflow or recorded page errors, all expected HTTP 200/no unexpected redirects. Maximum measured fixture DOM/font readiness 380 ms, not a real-network production benchmark.
- Previous phase verified actual XLSX structure, scoped exports, protection checks, and light/dark/navigation across the same three viewport sizes.
- npm audit (all dependencies, not production-only): 0 known vulnerabilities in the current dependency audit results.
- Production environment variable names present for both Supabase clients and public site URL, and both configured Vercel domains are verified. Values were not extracted or printed.

## Owner-controlled release checklist (not yet complete)

1. **Real backup:** export a complete production database backup using the existing backup script and correct direct/session-pooler PostgreSQL connection, keep it encrypted and private, and independently back up actual stored media. Restore the production backup into a separate controlled database and verify counts, files, ownership, and key workflows. The connected Windows workstation has the project, but no database connection URI in the relevant environment files or process environment and no pg_dump/pg_restore/psql installed. No actual production backup or production restore was claimed. Do not send database credentials via chat or commit them to GitHub.
2. Confirm real production environment values and provider settings with the owner; verify the actual owner account and MFA, Google login/redirects, email signup verification and password recovery on real accounts, and the storage configuration. Google was enabled in Auth configuration; Facebook is not enabled; optional educational email is explicitly off pending configured sender. No paid services were activated.
3. Smoke-test real physical devices and real network performance with the owner. Isolated browser emulation is not a substitute for that check.
4. After the above, review and merge the development branch into production `main` only when the owner chooses. This may trigger the two linked Vercel projects' builds. Check both builds and domains, then run the final public and administration smoke tests while maintenance is still enabled. Remove maintenance using the authorized owner setting only after verification. Keep the previous deployment available and a documented rollback plan.

## Reproducing the isolated integration

From repository root, with the PGlite package installed in a local test environment:

```sh
ATHARI_PGLITE_MODULE=/absolute/path/to/@electric-sql/pglite/dist/index.js node scripts/phase8-full-acceptance.mjs
npm run lint
npm run typecheck
npm run build
npm test
```

The test uses only synthetic records and never contacts live Supabase. Run local HTTP tests with isolated test fixtures and `ATHARI_HTTP_TEST=1`.
