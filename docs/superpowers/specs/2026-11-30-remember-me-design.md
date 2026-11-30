# Remember Me — Design

## Intent

Let a person on a trusted device explicitly keep their ZarabicSchool session longer, without changing the existing login layout or weakening privileged-account policy.

## Confirmed requirements

- Add an unchecked-by-default checkbox labeled `Remember me` / `تذكرني`.
- Leave the existing normal session duration and behavior unchanged when unchecked.
- Persist a substantially longer session only when selected; do not display session duration or expiration.
- Keep Admin and Supervisor sessions restricted to the existing normal policy, even if selected. A forced-password-change session also stays at the normal policy.
- Keep JWT expiry, the browser's HttpOnly cookie expiry, and the session's exposed `expires` timestamp aligned.
- Preserve database-backed active-account and `sessionVersion` checks, password-change revocation, deactivation revocation and logout.
- Never store passwords or tokens in localStorage. Support the existing Arabic/English, RTL/LTR, theme, responsive and login design.

## Approach

Keep NextAuth v4 credentials/JWT architecture. Carry the checkbox only as a boolean credential and encrypted JWT claim. Keep the current 8-hour normal duration; use a 30-day duration for opted-in non-privileged accounts. Use NextAuth's JWT encoder with a role-aware maximum age, set `session.expires` from that policy, and normalize the `Set-Cookie` expiry on the App Router auth response to the encoded JWT's `exp`. NextAuth remains authoritative for JWT signature/expiry; the existing DAL continues checking account activation and `sessionVersion`.

The checkbox stays visually integrated into the current form using existing design tokens and native form semantics. It is not shown for roles or states that are not known before authentication; instead the server enforces the restricted policy regardless of the submitted value.

## Non-goals

- Authentication redesign, OTP, remember-me token/localStorage, changed login copy beyond the checkbox, changed login throttling, or changed password/deactivation/logout semantics.
- Extending persistence for Admin/Supervisor or for sessions requiring a password change.

## Verification

Use focused policy/JWT/cookie tests, a rendered login-form test for unchecked default and credential forwarding, existing auth/session-revocation tests, TypeScript, relevant ESLint, full Jest, a safe browser check if the app can be run without a production database, the production build, and the Impeccable detector. Do not use the configured remote database for tests.
