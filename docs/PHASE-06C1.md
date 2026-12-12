# Phase 6C.1 — build fix and domain configuration

Apply over 6C, not a fresh project. No SQL or npm installs. Keep existing .env.local files.

- Public .env.local: NEXT_PUBLIC_SITE_URL=http://localhost:3000
- Admin .env.local: ADMIN_SITE_URL=http://localhost:3001 (reserved for deployment; no current runtime consumer).
- Production: configure NEXT_PUBLIC_SITE_URL=https://imam-alathari.com and ADMIN_SITE_URL=https://admin.imam-alathari.com in the respective hosting projects, after domain purchase. Configure DNS and Supabase Auth Site URL/redirect allowlist for the public origin and /auth/callback, /auth/confirm as appropriate to email templates. Keep local callbacks for development. Rebuild after changing environment variables.
- Existing Supabase Storage and YouTube remain unchanged. R2 is not enabled by this patch; provider migration requires secure upload/read integration and access-policy tests.
- Run npm run typecheck, npm run lint, node --test tests/phase6c-offline.test.mjs, npm run build. Then test login, card images, playback, favorites, queue and offline.
