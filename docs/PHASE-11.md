# Phase 11 — Identity & Homepage

## Scope
- Replace the prior blue/teal-forward theme tokens with the approved deep navy, warm ivory, bronze and burgundy palette.
- Keep light and dark themes.
- Refresh the public header, navigation and footer.
- Rebuild the homepage into a responsive editorial landing page.
- Preserve existing Supabase-backed content queries, favorites, personal library, player, categories, live setting, popular items and recent listening.
- Respect reduced-motion preferences and RTL layout.

## Database
No schema or data changes. No SQL migration is required.

## Assets and typography
No locally licensed Arabic font files or approved photographic assets were present in the project snapshot. The UI uses a system font stack with optional IBM Plex Sans Arabic/Alexandria if those fonts are already available on the device. Existing platform-managed hero/logo assets continue to be used when configured; a geometric SVG treatment is the fallback.

## Validation
The phase test verifies theme tokens, RTL, use of real archive data, account/theme navigation and responsive/reduced-motion styles. Full ESLint, TypeScript and Next.js production build must be run in the user's installed project environment.
