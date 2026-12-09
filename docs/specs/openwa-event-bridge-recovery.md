# OpenWA event-bridge recovery (P0, Batch 5 gate)

> **Superseded (2026-12-09):** OpenWA is replaced by WAHA GOWS in Batch 6 ([design](../superpowers/specs/2026-12-09-batch-6-waha-design.md)). Kept as a historical record; do not resume this work.

Status: **implemented locally and checked with targeted mock tests. Not committed, pushed, built or deployed. No real session was tested.**
Date: 2026-12-08.

## Where the change lives

- Repository: `G:\programming\zarabicschool\OPENWA\OpenWA`, a clone of `https://github.com/Mahmoud-Wahdan/OpenWA`.
- Branch `main`, base commit `41166949f` (OpenWA 0.36.0, whatsapp-web.js 1.34.8, Puppeteer 25.19.0). All changes are uncommitted in the working tree.
- The old local copies (`OPENWA/openwa-railway`, including its nested `OpenWA/` 0.32.1 clone) were read during the investigation and were not modified.
- The owner commits, pushes and deploys to Railway.

## Problem

Production logged:

> WhatsApp Web stayed connected but its event bridge never attached within the readiness deadline.
> Session engine failed: … The saved session was kept — restart the session to relaunch the browser.

After authentication, whatsapp-web.js runs LoadUtils → waits up to 30 s for `window.WWebJS` → builds ClientInfo → `attachEventListeners()` → emits `ready`, all inside a page callback (`onAppStateHasSyncedEvent`). If any step throws, Puppeteer's exposed-function binding swallows the error. The library only re-attaches when `window.WWebJS` is missing, so a page whose attach failed partway never retries. OpenWA already detects this (the `eventsAttached` marker from `scripts/patch-wwebjs-ready-sync.js`), reloads the page once after 45 s and gives up at 90 s.

### Confirmed root cause of the manual restarts (code, unchanged in 0.36.0)

At the 90 s deadline the adapter set the engine to `FAILED` and reported `onError`. Outside a service-level reconnect's init window, the session layer treats every `onError` as terminal. It cancels any reconnect, marks the session FAILED and kills the browser. The bridge reason was never on the terminal list, but nothing retried it: the liveness watchdog only watches READY sessions, and a parked failure is applied unconditionally once a reconnect's init resolves. So every occurrence needed a manual restart.

### Not confirmed: why the listeners fail to attach

The library swallows the exception, so no log has ever recorded it. Remaining hypotheses: an incompatible WhatsApp Web build, a navigation during the attach, a browser timeout under memory pressure, or two attaches at once. Railway logs and resource metrics were not available. The new diagnostics (below) record the failing step and error the next time it happens.

## Approved fix (items a–d of the 2026-12-08 proposal)

| Item | Change | Files |
|---|---|---|
| a. Retry through the existing reconnect | At the deadline, a connected-but-bridge-dead page is reported as **DISCONNECTED** through `onDisconnected`, the same path a crashed browser already takes. The service-level reconnect destroys the browser (with SIGKILL escalation) and relaunches it with the saved session. It uses its existing jittered exponential backoff, `maxReconnectAttempts`, loop alerts and exhaustion → FAILED. A stop or delete cancels it. No new retry loop. No timeout changed. `eventsAttached` is never forced. Credentials are never cleared. Auth failure, 403, 440, LOGOUT and unlink stay terminal. | `src/engine/adapters/wwebjs-reconcile.ts`, `src/engine/terminal-engine-failure.ts` (new `EVENT_BRIDGE_DEAD_REASON`, deliberately not terminal) |
| a. Keep the diagnosis | The bridge reason is held in the session error store while the reconnect runs. If the reconnect budget is spent, `lastError` reads `Max reconnect attempts … Last error: <bridge reason with step and error>`. READY clears it. `lastError` is still projected only for FAILED / ACTION_REQUIRED / INITIALIZING, which is existing API behaviour. | `src/modules/session/session-engine-event-wiring.ts` |
| b. Record the failing step | The whatsapp-web.js patch now records `attachDiagnostics` on the client: `stage` (`load_utils`, `wait_helpers`, `client_info`, `attach_listeners`, `attached`), `startedAt`/`finishedAt`, `generation` (page load number), `webVersion`, and for a failed step `error: { name, message (≤300 chars) }`. The error is rethrown unchanged. | `scripts/patch-wwebjs-ready-sync.js` |
| c. One attach per page | `inject()` numbers each page load (`injectGeneration`). The post-auth callback claims its page's generation before resetting the marker. A second callback for the same page returns without touching anything. The running attach emits `ready` itself. A failed attach releases the claim. | `scripts/patch-wwebjs-ready-sync.js` |
| d. Structured log | `ready_reconcile_bridge_dead` now carries `sessionId`, `attachStage`, `attachError`, `attachDurationMs`, `attachGeneration`, `webVersion`, `navigationCount`, `reloadAttempted`. The existing `reconnect_scheduled` / `reconnect_error` / `reconnect_failed` lines carry the attempt number. No credentials, QR data, message content or account details are logged. | `src/engine/adapters/wwebjs-reconcile.ts` |

Docs updated in the OpenWA repo: `docs/12-troubleshooting-faq.md` (readiness-deadline paragraph), `docs/29-engine-capability-matrix.md` (patcher row), `CHANGELOG.md` (Unreleased → Fixed).

## Problems met during implementation and their solutions

1. **The new patch could not coexist with the old one.** The `try/catch` around the attach has to close between `eventsAttached = true;` and the block's closing brace, which breaks the previous patch's exact replacement text. Docker installs a pristine tree, so the image is unaffected. A developer tree already patched by the old release would have been refused, and the strict build step fails on refusal. **Solution:** the patcher recognises the previous three-edit form (`LEGACY_EDITS`), restores the pristine text and applies the new group. It was tested on fixtures and on the real 1.34.8 `Client.js`: pristine → old patch → upgraded → re-run skipped.
2. **Ordering bug found in self-review.** The first draft put the single-flight `return` after the `eventsAttached = false` reset. A late duplicate callback would have flipped a completed attach back to "not attached", which the adapter reads as a dead bridge. **Solution:** the claim now precedes the reset. A spec asserts the order, plus a behavioural test where a late callback leaves a completed marker alone.
3. **`lastError` is not shown while DISCONNECTED.** This is by design in `SessionErrorStore.attachTo`. The API projection was not changed. The test asserts that the reason is held for the exhaustion report.
4. **`scripts/patch-write-failure.spec.js` fails 25 tests on this Windows machine.** The same 25 fail on clean HEAD (file-mode/chmod behaviour across every patcher, including untouched Baileys ones). The failures predate this change and do not come from it.
5. **Local toolchain differs from the pin.** `.nvmrc` says Node 22. The checks ran on Node 26.12.1 / npm 11.20.0. `npm ci` was run with `PUPPETEER_SKIP_DOWNLOAD=1`, so no browser is installed locally.

## Verification evidence (2026-12-08, local, mocks only)

| Check | Result |
|---|---|
| `node --test scripts/patch-wwebjs-ready-sync.spec.js` | 16/16 pass, including the behaviour of the patched real 1.34.8 `Client.js` (single attach, diagnostics, marker per page) |
| `node --test scripts/postinstall.spec.js` | 18/18 pass |
| `npx jest src/modules/session/event-bridge-dead-recovery.spec.ts src/modules/session/reconnect-disabled-reason.spec.ts` | 5/5 pass: the bridge reason is not terminal; it relaunches through the reconnect (second engine created, first destroyed, no credential purge); exhaustion → FAILED with the bridge diagnosis; stop cancels the relaunch |
| `npx jest src/engine/adapters/whatsapp-web-js.adapter.spec.ts -t "bridge\|reconcil\|deadline\|premature\|reload"` | 71/71 pass (732 others in that file not run) |
| `npx jest src/engine/docs-29` | 2/2 pass |
| `npx tsc --noEmit -p tsconfig.json` | clean |
| ESLint + Prettier on changed TS/JS/MD files | clean (the `scripts/*.js` files are outside the lint project, as all repo scripts are) |

Not run (owner instruction: no extensive suites): the full Jest suite, e2e, the Docker image build, a real WhatsApp session, a soak test.

**Mock tests do not prove that the production bridge is stable.** They prove the recovery path and the diagnostics wiring.

## ZarabicSchool compatibility

`webapp/lib/messaging/openwa-provider.ts` sends only through a session whose status is `ready` with `engineLoaded`. For anything else it tries the next session (primary/backup), then returns a transient `waitingForSession` result for the worker to retry. A recovering session (`disconnected` → `initializing` → `authenticating`) is treated exactly as a `failed` one was, except that it returns to `ready` without a manual restart. No webapp change is needed. No send happens during recovery, because no session is `ready`, and the relaunch does not resend anything, so no duplicate outbound messages are introduced. The API, authentication, API keys, session persistence and existing configuration are unchanged.

## Resource and reliability notes

- Each relaunch starts a new Chromium on the same profile. The existing teardown (destroy → SIGKILL escalation) and profile fence run first, so one browser at a time uses the profile.
- With the default `maxReconnectAttempts` (unset = unlimited), a fault that never clears keeps relaunching at the reconnect's capped backoff. It raises the existing `session.reconnect_loop` webhook/log alert every few attempts. A crash-looping browser is already handled this way. Whether to cap it for ZarabicSchool's sessions is an owner decision (see DECISIONS.md).

## Owner steps (not done here)

1. Review the diff in `G:\programming\zarabicschool\OPENWA\OpenWA` (9 modified files, 1 new spec). Commit, push and deploy.
2. After deploy, check the startup log for **no** "unapplied patches" error for `patch-wwebjs-ready-sync`. The Dockerfile runs the patcher strictly, so a mismatch fails the image build.
3. When the incident recurs, search the logs for `action=ready_reconcile_bridge_dead` and note `attachStage`, `attachError`, `webVersion` and `attachDurationMs`. Then follow the `reconnect_scheduled` → READY lines. Those fields confirm or rule out the open hypotheses.
4. With separate approval: a controlled real-session check (restore after a container restart, then send and receive), then a 24–48 h soak watching reconnect counts, Chromium memory and any `reconnect_failed`.

## Rollback

Redeploy the previous image. In code, revert the 9 modified files and delete `src/modules/session/event-bridge-dead-recovery.spec.ts`. No database, credential or configuration migration is involved.

## Incident 2026-12-09 (reported by the owner; deferred until Batch 5 is closed)

- WhatsApp Web connected, but the event bridge failed to attach.
- Reconcile action `ready_reconcile_bridge_dead`, followed by an engine error with `engineLoaded: false`.
- The session was marked failed. The owner recreated and paired the session manually.

Status: recorded only. Root-cause investigation and a permanent reliability fix are a separate task, after
Batch 5 is finalized and approved, and must not be mixed into the Batch 5 commit. Check first whether the
running deployment includes the uncommitted fix items a–d above; the incident may predate them.
