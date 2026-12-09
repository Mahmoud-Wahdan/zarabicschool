# Batch 6 — WAHA GOWS release runbook (owner)

Design: [2026-12-09-batch-6-waha-design.md](../superpowers/specs/2026-12-09-batch-6-waha-design.md). Every step is
performed by the owner, one approval at a time. Never paste a secret into chat, a ticket or a commit. Commands are for
PowerShell from `G:\programming\zarabicschool` unless marked otherwise.

## Facts this runbook relies on (verified 2026-12-09)

- **Deploy triggers:** no repository workflow deploys (the only workflow is `webapp/.github/workflows/playwright.yml`,
  which GitHub never runs from that folder); no `vercel.json`/`railway.*` file; `npm run build` = `next build` (no
  migration on deploy). Deploys come only from the Vercel and Railway GitHub integrations: **a push to a connected
  branch deploys it.**
- **Interim hold gate:** works only on builds that contain commit `18911a8` (2026-11-29). Every commit on
  `origin/remove_overTime_addsomeFetueres` from `18911a8` to `a60c3b1` has it (adapter returns `waitingForSession` on an
  unreachable probe; worker re-queues without using an attempt). **`origin/main` (`43b2eb3`) does not:** there an
  unreachable gateway is an ordinary transient error — 3 attempts over ~12 minutes, then FAILED permanently, with a
  different error text that the recovery script does not match. On such a build the hold values only make things worse.
- **WAHA 2026.11.1 (source commit `985aa2de`, 2026-12-02):** webhook headers `X-Webhook-Hmac` (hex HMAC of the raw
  body) and `X-Webhook-Hmac-Algorithm: sha512`; `entrypoint.sh` hashes a plain `WAHA_API_KEY` to `sha512:` at start,
  so the Railway variable may hold the plain key and the worker may reference it. `WAHA_LOCAL_STORE_BASE_DIR`
  overrides the session directory (default `/app/.sessions`); `WHATSAPP_FILES_FOLDER` the media directory.
- **Delivery semantics:** gateway acceptance stores the message id and leaves `delivery_status` empty (history shows
  "Accepted by gateway"); `SENT` / `DELIVERED` / `READ` / `FAILED` come only from signed `message.ack` events
  (`SERVER`, `DEVICE`, `READ`/`PLAYED`, `ERROR`). Unconfirmed sends and jobs interrupted in `PROCESSING` are FAILED
  and never re-sent automatically.

## Phase A — read-only checks (no production change)

1. **Where each service deploys from.** Vercel → Project → Settings → Git → *Production Branch*. Railway → worker
   service → Settings → Source → *Branch* and *Wait for CI*; same for the WAHA service (usually an image, not Git).
   Record both, and the commit SHA of the *active* Vercel production deployment and Railway worker deployment.
2. **Does the deployed worker support the hold gate?**
   ```powershell
   git merge-base --is-ancestor 18911a8 <worker-deployed-sha>; if ($?) { "hold gate supported" } else { "NOT supported — skip A3" }
   ```
3. **Hold gate (only if supported).** Railway → worker → Variables: add `OPENWA_URL=http://127.0.0.1:9`,
   `OPENWA_API_KEY=hold`, `OPENWA_SESSION_ID=hold` → *Deploy*. A variable change only takes effect through that
   deployment; confirm the new deployment shows **the same commit SHA**. Worker logs then show no new
   "OpenWA is not configured." failures. If not supported: skip; the jobs that fail meanwhile are recovered in Phase F.
4. **WAHA identity** (trusted shell, key from a local env var, never typed into history):
   ```sh
   curl -s -H "X-Api-Key: $WAHA_API_KEY" https://<waha-public-domain>/api/server/version
   curl -s -H "X-Api-Key: $WAHA_API_KEY" https://<waha-public-domain>/api/sessions/primary
   ```
   Expect `engine: GOWS`, the deployed version, session `status: WORKING`. Record version and tier.
5. **Storage.** WAHA variables `WAHA_LOCAL_STORE_BASE_DIR=/app/data/sessions` and
   `WHATSAPP_FILES_FOLDER=/app/data/media` must both lie inside the volume: Railway → WAHA → Volumes → mount path
   `/app/data` (or a parent). Keep these values; no change to `/app/.sessions` and no new session.
6. **Private network from the worker** (Railway → worker → a shell, e.g. `railway ssh`):
   ```sh
   node -e "fetch(process.env.WAHA_URL+'/api/server/version',{headers:{'X-Api-Key':process.env.WAHA_API_KEY}}).then(r=>console.log('HTTP',r.status)).catch(e=>console.log('ERR',e.cause?.code??e.message))"
   ```
   `HTTP 200` = ready. `HTTP 401` = reachable, wrong key. `ERR` = not reachable: check the service name in the reference,
   the port (`PORT`/`WHATSAPP_API_PORT`, default 3000) and, in a Railway environment whose private network is IPv6-only,
   that WAHA listens on all interfaces.

## Phase B — local commits (after approval; nothing pushed)

Follow `.superpowers/sdd/2026-12-09-batch-6/split/STAGING-PLAN.md` (git-ignored folder; three commits: Batch 5
dependency update, Batch 5 features, Batch 6). It only writes the index; the working tree is never changed. Dry-run
verified on a temporary index.

## Phase C — database (Batch 5 migrations)

1. Supabase backup or `pg_dump --format=custom` with the direct URL; note the time.
2. Run `docs/specs/tenant-isolation-audit.sql` (read-only); every count must be 0.
3. Migrate (direct URL; the running services keep working — all nine migrations are additive):
   ```powershell
   cd webapp
   $env:DIRECT_URL = "<direct connection URL>"; $env:DATABASE_URL = $env:DIRECT_URL
   npx prisma migrate status        # expect 9 pending, listed in HANDOFF
   npx prisma migrate deploy
   npx prisma migrate status        # expect: Database schema is up to date
   npm run db:verify                # read-only, expect 31/31
   Remove-Item Env:DIRECT_URL, Env:DATABASE_URL
   ```
   Batch 5's release notes pause the worker for this window; with additive migrations that pause is optional (D9 keeps
   the worker running). Never run `prisma migrate dev` or `db push` against production.

## Phase D — configuration that is safe for both old and new code

1. **Vercel → Production** variables: add `WAHA_URL=https://<waha-public-domain>`, `WAHA_API_KEY=<plain key>`,
   `WAHA_SESSION=primary`, `WAHA_WEBHOOK_HMAC_KEY=<new random secret, ≥32 bytes>`. Confirm `WORKER_MODE=separate`
   in **Production and Preview** (otherwise a Vercel instance starts its own worker). Do **not** add `WAHA_*` to
   Preview: previews must never send. Vercel variable changes apply to the next deployment only.
2. **Railway → worker** variables: add `WAHA_SESSION=primary`; keep the existing `WAHA_URL`/`WAHA_API_KEY`
   (`WAHA_URL=http://${{<waha-service>.RAILWAY_PRIVATE_DOMAIN}}:<port>`, `WAHA_API_KEY=${{<waha-service>.WAHA_API_KEY}}`).
   Leave `WAHA_PRIMARY_SESSION` and any hold values until Phase F. These additions are ignored by the old build.

## Phase E — release (one push)

1. Push the three local commits together to the branch both services deploy from (if production deploys from
   `main`, merge `remove_overTime_addsomeFetueres` into `main` and push `main`):
   ```powershell
   git push origin remove_overTime_addsomeFetueres
   # only if production deploys from main:
   git switch main; git pull --ff-only; git merge --no-ff remove_overTime_addsomeFetueres; git push origin main; git switch remove_overTime_addsomeFetueres
   ```
   Vercel and Railway build the tip only. Pushing the feature branch alone also creates a Vercel *preview* (harmless with
   no `WAHA_*` in Preview and `WORKER_MODE=separate`).
2. Wait until the Vercel production deployment and the Railway worker deployment show the new SHA. Until WAHA hooks are
   set, the new code holds nothing back: it sends through WAHA and simply receives no acks yet.

## Phase F — switch-over of the remaining settings

1. **WAHA** variables (applying them redeploys WAHA; the session reloads from `/app/data/sessions` without a QR scan
   because `WHATSAPP_RESTART_ALL_SESSIONS=True`):

   | Variable | Value |
   |---|---|
   | `WHATSAPP_DEFAULT_ENGINE` | `GOWS` |
   | `WAHA_API_KEY` | plain key (hashed at start) or `sha512:<hex>` — if hashed, set the worker's key directly instead of referencing |
   | `WAHA_LOCAL_STORE_BASE_DIR` | `/app/data/sessions` (unchanged) |
   | `WHATSAPP_FILES_FOLDER` | `/app/data/media` (unchanged) |
   | `WHATSAPP_RESTART_ALL_SESSIONS` | `True` |
   | `WAHA_DASHBOARD_ENABLED` | `true`, with strong unique `WAHA_DASHBOARD_USERNAME` / `WAHA_DASHBOARD_PASSWORD` |
   | `WHATSAPP_SWAGGER_ENABLED` | `false` |
   | `WHATSAPP_API_KEY_EXCLUDE_PATH` | not set |
   | `WHATSAPP_HOOK_URL` | `https://<vercel-production-domain>/api/whatsapp/status` |
   | `WHATSAPP_HOOK_EVENTS` | `message.ack,session.status` |
   | `WHATSAPP_HOOK_HMAC_KEY` | same value as Vercel `WAHA_WEBHOOK_HMAC_KEY` |
   | `WHATSAPP_HOOK_RETRIES_POLICY` / `_DELAY_SECONDS` / `_ATTEMPTS` | `exponential` / `2` / `6` |

2. **Railway → worker:** delete `WAHA_PRIMARY_SESSION`, and `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID` if
   set → *Deploy* (same SHA).
3. **Vercel → Production:** delete `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID`, `OPENWA_WEBHOOK_SECRET`,
   `OPENWA_BACKUP_SESSION_ID`, `OPENWA_BACKUP_WEBHOOK_SECRET` (and from Preview/Development if present). No redeploy
   needed; the new code never reads them.

## Phase G — verification (≈10 minutes)

- Worker logs: no `whatsapp.gateway.down`; one `whatsapp.gateway.recovered` is normal if it was down. No `UNREACHABLE`.
- Admin → WhatsApp: session **Connected**, gateway version/engine/tier, "Last worker check" under a minute old; no
  dashboard banner.
- Admin → WhatsApp → Individual message to your own phone, then read-only:
  `SELECT status, provider_message_id IS NOT NULL AS has_id, delivery_status FROM notification_jobs WHERE id = '<job id>';`
  Expect `SENT`, `true`, then within seconds `SENT` → `DELIVERED`/`READ`. This proves the GOWS send id equals the
  `message.ack` id on this installation. If `delivery_status` stays empty: check Vercel logs for 401 on
  `/api/whatsapp/status` (HMAC key mismatch) or acks for another session name.
- Vercel logs: `webhook.waha.session_status`, no 401.

## Phase H — failed-message audit (read-only until the owner approves recovery)

```powershell
cd webapp
$env:DATABASE_URL = "<connection URL>"
npx tsx scripts/whatsapp-failed-audit.ts --since=<ISO time the OPENWA variables were removed>
Remove-Item Env:DATABASE_URL
```

Counts per kind and first/last failure only. **Do not pass `--apply`** until recovery is explicitly approved; the
approved command will then be `… --since=<ISO> --kinds=<KIND,…> --apply`. Credentials and security notices are never
re-queued (re-issue credentials from the Admin UI).

## Phase I — OpenWA removal (after Phase G passes and explicit approval)

| Resource | Where | Note |
|---|---|---|
| OpenWA Railway service and its volume | Railway | Delete last |
| `openwa/OpenWA` | local, git-ignored | Clone of `Mahmoud-Wahdan/OpenWA` at `94080e5f6` with uncommitted, obsolete bridge-fix changes (lost on delete) |
| `openwa/openwa-railway` | local, git-ignored | Old read-only copy |
| `docs/openwa-credentials-direct.patch`, `docs/openwa-multi-session.patch`, `docs/whatsapp-delivery-fix.patch`, `docs/whatsapp-local-config.patch` | repository | `git rm` in a cleanup commit |
| `.gitignore` line `OpenWA` | repository | Same commit |
| `OPENWA_*` lines | `webapp/.env`, `.env.production.recovered` (local, git-ignored) | Contain secrets; delete the lines |

Kept: all notification rows (provider ids, the legacy `"OpenWA acceptance unconfirmed."` text, which the worker still
honours), audit logs, git history, the GitHub fork, historical docs. No backup session.
