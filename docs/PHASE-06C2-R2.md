# Phase 6C.2 — optional private R2 storage

Apply after 6C.1. Overlay these files only, preserving all .env.local files. Run `supabase/migrations/20261212001000_r2_storage.sql`, then `supabase/checks/phase6c2_acceptance.sql` in SQL Editor (five true values expected). Run `node --test tests/phase6c2-r2.test.mjs`, `npm run typecheck`, `npm run lint`, `npm run build`. No new npm dependencies. The default remains Supabase, even without an R2 account. Test upload/publish/playback and covers with default storage first.

## Activate only when ready
R2 may require enabling usage-based billing and a payment method even for its free allowance. Do not enable if unwilling to accept possible charges. No custom domain is required. Create a **new dedicated private Standard bucket** (e.g. athari-media); do not enable public r2.dev or public domain. Do not reuse an existing populated bucket. In Cloudflare create bucket-scoped S3 API credentials: Object Read & Write for admin, Object Read Only for public. Keep credentials server-side, never use NEXT_PUBLIC_ prefix. The public app must not receive the Supabase service role key. Add to apps/admin/.env.local:

```env
STORAGE_PROVIDER=r2
R2_ACCOUNT_ID=your_account_id
R2_BUCKET=athari-media
R2_ACCESS_KEY_ID=your_admin_key_id
R2_SECRET_ACCESS_KEY=your_admin_secret
SUPABASE_SERVICE_ROLE_KEY=your_existing_server_only_service_role_key
```

Add to apps/public/.env.local (same account and bucket, separate read-only key):

```env
R2_ACCOUNT_ID=your_account_id
R2_BUCKET=athari-media
R2_ACCESS_KEY_ID=your_read_only_key_id
R2_SECRET_ACCESS_KEY=your_read_only_secret
```

Configure bucket CORS (replace origins with your real origins at deployment, keeping localhost only when needed):

```json
[
  {"AllowedOrigins":["http://localhost:3001"],"AllowedMethods":["PUT"],"AllowedHeaders":["Content-Type","If-None-Match"],"MaxAgeSeconds":3600},
  {"AllowedOrigins":["http://localhost:3000"],"AllowedMethods":["GET","HEAD"],"AllowedHeaders":["Range"],"ExposeHeaders":["Content-Length","Content-Range","Accept-Ranges","ETag"],"MaxAgeSeconds":3600}
]
```

Restart both apps. Upload a small audio file, cover and PDF. Verify 0–100 progress, save/publish, playback, seek, artwork, offline saving if allowed, existing Supabase files, YouTube, unpublished content not retrievable through the public app, and R2 quota in owner media screen. Test publisher permissions. R2 PUT is direct, not resumable: retries restart the transfer; after URL expiry (15 min), cancel and select again. Old reservations remain counted, including failed uploads, by design. Do not remove reservation records unless independently verified object absence/deletion and all issued upload links expired. Never delete bucket objects just to free quota without auditing references and backup. Signed reads expire after one hour; reload the page or re-open a track when needed. A signed read already issued remains usable until expiry. As with existing Supabase downloads, allow_download controls the interface, not DRM.

## Cost and rollback
8,000,000,000 byte application cap counts all reservations, including incomplete attempts; it is not the actual R2 account usage nor a billing cap. 50 MB per file, 100,000 reservations total. Other bucket writers, reads/writes, storage classes and other services can incur costs. Monitor Cloudflare usage; do not create objects outside this app. No automatic cleanup or migration of existing files. To stop new R2 writes set `STORAGE_PROVIDER=supabase` and restart admin; retain R2 read credentials in public for existing R2 content. Changing the R2 account/bucket itself requires migrating objects and updating references; this patch supports one active R2 bucket alongside Supabase, not arbitrary historical R2 buckets. No change to domain settings. No local FFmpeg/Python required.

## Verification limits
The signer was compared against botocore for GET, HEAD and PUT. The test suite uses fixed synthetic credentials. Actual R2 uploads, browser Content-Length signing compatibility, CORS, SQL execution and full production builds must be verified with the real deployment before enabling R2 for production.
