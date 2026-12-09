# Batch 6 — Replace OpenWA with WAHA GOWS (design)

Status: approved by the owner on 2026-12-09 (DECISIONS "Batch 6"). Infrastructure migration and reliability work only —
no notification business rule changes.

## Topology

```
Railway worker ──private http (WAHA_URL)──▶ WAHA (GOWS, session "primary", volume /app/.sessions)
Vercel direct sends ──public https + X-Api-Key──▶ WAHA
WAHA ──public https, X-Webhook-Hmac (sha512)──▶ Vercel POST /api/whatsapp/status
```

Direct sends from Vercel stay direct (credentials on application/teacher approval, account security notice to the old
phone): a temporary password is never written to the queue.

## WAHA API used (verified against the official docs, `devlikeapro/waha-docs`; confirm on the installed version)

| Purpose | Call |
|---|---|
| Send | `POST /api/sendText {session, chatId, text}` with `X-Api-Key` → message object; its `id` (string, or `id._serialized`) is stored as `providerMessageId` |
| Session health | `GET /api/sessions/{session}` → `status` ∈ `STOPPED, STARTING, SCAN_QR_CODE, PASSKEY_REQUIRED, PASSKEY_CONFIRMATION_REQUIRED, WORKING, FAILED` |
| Bounded recovery | `POST /api/sessions/{session}/restart` (stop + start; keeps auth data) |
| Version | `GET /api/server/version` → `{version, engine, tier}` |
| Webhooks | `message.ack` (`payload.id`, `payload.ackName` ∈ `ERROR, PENDING, SERVER, DEVICE, READ, PLAYED`) and `session.status` (`payload.status`, `payload.statuses[].timestamp`) |
| Webhook auth | `X-Webhook-Hmac` = hex HMAC-SHA512 of the raw body keyed with `WHATSAPP_HOOK_HMAC_KEY`; `X-Webhook-Hmac-Algorithm: sha512` |

WAHA has no idempotency header: duplicate prevention stays in our queue (unique `dedupKey`, atomic `PENDING →
PROCESSING` claim, ambiguous results never re-sent).

## Provider adapter (`lib/messaging/waha-provider.ts`)

Same `MessagingProvider` interface; callers unchanged. Result mapping:

| WAHA outcome | Result | Worker effect (existing rules) |
|---|---|---|
| not configured, session not `WORKING`, probe unreachable, 404 session | `waitingForSession` | stays PENDING, no attempt consumed |
| 2xx with id | `ok` + `providerMessageId` | SENT (acceptance only — delivery comes from acks) |
| 2xx without id, timeout, network error, 5xx, 408 | `uncertain` | FAILED "Delivery unconfirmed…", never re-sent automatically |
| 429 | `transient` | existing retry delays |
| other 4xx | permanent | FAILED |
| error text indicating a ban/restriction | permanent + `restricted` | sending paused for every job until an Admin resumes |

## Gateway supervision (`lib/messaging/gateway-state.ts`, `gateway-monitor.ts`)

State is persisted as the `whatsapp_gateway_state` row in `academy_settings` (no migration; written for each academy,
since the gateway is shared). Fields: observed status, reason, `statusAt`, `lastWorkingAt`, `outageSince`,
`recoveredAt`, `restartAttempts[]`, `manualActionRequired`, `restricted`, `workerTickAt`.

Each worker tick, before claiming jobs, the worker reads the session once and applies a pure policy:

- `WORKING` → sendable (unless restricted); closes an outage (`recoveredAt`).
- `STARTING` → wait for native reconnection; restart only after 15 minutes.
- `FAILED` → wait 5 minutes for native reconnection, then restart.
- Restarts: ≤ 3 per rolling hour, ≥ 5 minutes apart, persisted across worker restarts; at the limit → manual action.
- `STOPPED`, `SCAN_QR_CODE`, `PASSKEY_*`, unauthorized key, missing configuration → never restarted; manual action.
- Unreachable gateway → hold; manual action after 15 minutes (Railway restarts the container itself).

When not sendable, no job is claimed: jobs stay PENDING and every existing send-time rule (session-ended
cancellation, late-start re-check, 08:00 daily-schedule cut-off, throttles) applies unchanged when sending resumes.
Non-WhatsApp worker steps keep running. A `waitingForSession` or `restricted` result mid-tick stops the rest of that
tick's sends.

The webhook updates the same state from `session.status` (ignoring events older than the stored `statusAt`) but never
restarts anything.

## Webhook (`app/api/whatsapp/status/route.ts`)

Raw body ≤ 64 KB → HMAC-SHA512 verified timing-safe → JSON → only `session === WAHA_SESSION`. Ack mapping: `SERVER →
SENT`, `DEVICE → DELIVERED`, `READ`/`PLAYED → READ`, `ERROR → FAILED`, `PENDING` ignored. Forward-only conditional
update (replays and out-of-order acks are no-ops; `FAILED` never overwrites `DELIVERED`/`READ`). The existing 503
"ack before the send was saved" path stays; WAHA retries it.

## Admin visibility

- WhatsApp page: live probe (gateway version/engine/tier, session status) plus the persisted state: reason, last working
  connection, outage and recovery times, restart attempts in the last hour, worker heartbeat, restriction; "Resume
  sending" clears a restriction (`POST /api/admin/whatsapp/gateway`, ADMIN, same-origin).
- Admin dashboard: warning banner when the gateway is down, needs manual action, is restricted, or the worker heartbeat
  is older than 5 minutes; links to `/admin/whatsapp`.
- Structured logs (`service: "whatsapp"`): `whatsapp.gateway.{down,recovered,restart,restart_failed,manual_action}`,
  `whatsapp.send.{unconfirmed,restricted}`, `webhook.waha.*`. Ids and statuses only.

## Transition and recovery of failed jobs

- Interim gate for the currently deployed (OpenWA) build, no deploy needed: set `OPENWA_URL=http://127.0.0.1:9`,
  `OPENWA_API_KEY=hold`, `OPENWA_SESSION_ID=hold` on the worker. The old adapter's probe fails, returns
  `waitingForSession`, and jobs stay PENDING without consuming attempts. Remove them at cutover.
- `scripts/whatsapp-failed-audit.ts`: read-only report of jobs failed with `"OpenWA is not configured."` (the adapter
  returned before any HTTP call, so they were never accepted). `--apply --kinds=… --since=…` re-queues only those kinds
  and only worker-sent kinds (never `CREDENTIALS` or `ACCOUNT_SECURITY_NOTICE`); the worker's send-time checks then
  cancel anything no longer valid.

## Out of scope

Backup sessions, other providers, OTP, new expiry rules, new statuses, Redis, extra databases, browser E2E.
