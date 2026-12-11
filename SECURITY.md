# Velora Astrology: Security Guide

This is a living document: audit summary, what was fixed, what remains, deployment checklist, maintenance plan and incident response.
No application is ever "100% secure". This reduces risk; it does not remove it.

## 1. What was fixed (code)

| Area | Fix | Where |
|---|---|---|
| Sessions | Access token in memory only; refresh token in HttpOnly + Secure + SameSite cookie scoped to `/api/auth`; rotation + reuse detection | `routes/auth.js`, `frontend/src/api/client.js` |
| JWT | HS256 pinned, issuer/audience, minimal payload (`sub`,`tv`), instant revocation via `tokenVersion` | `middleware/auth.js` |
| Brute force | Per IP+email and per IP limiters on login, register/refresh limiters, per-account lockout, timing equalisation | `middleware/rateLimits.js`, `routes/auth.js` |
| CSRF | Custom header + Origin allow-list on cookie endpoints | `middleware/csrf.js` |
| NoSQL injection | Zod validation, ObjectId param checks, `express-mongo-sanitize`, Mongoose `sanitizeFilter` | `app.js`, `config/db.js`, routes |
| Passwords | Min 10 chars, common-password and email-name checks, bcrypt cost 12 | `utils/passwordPolicy.js` |
| Account deletion | `DELETE /api/auth/me` with password, removes profiles, predictions, feedback, chat, user | `routes/auth.js` |
| Headers / CORS | Strict CSP for the API, frame-ancestors none, HSTS (prod), no-referrer, strict CORS, 100kb body limit | `app.js` |
| HTTPS | Production rejects/redirects plain HTTP (never from the Host header) | `app.js` |
| Secrets | Production refuses weak/placeholder/identical secrets, non-HTTPS CORS, missing MongoDB URI | `config/env.js` |
| AI | Key in header (not URL), request timeouts, prompt-injection delimiters, per-user AI/compute rate limits | `services/aiInterpreter.js`, routes |
| Errors / logs | No stack traces or internal messages in production; no query strings, cookies or auth headers in logs | `middleware/errorHandler.js`, `app.js` |
| Dependencies | `zod` upgraded to 4.6.7 (fixes high advisory) | `backend/package.json` |

## 1b. Registration with email + mobile, verified by one-time code

- Sign-up collects **both** an email and a mobile number (E.164, validated with libphonenumber). The account can use the app only after **at least one** of them is verified by a 6-digit code; every product API returns `403 VERIFICATION_REQUIRED` until then (enforced on the server, not just in the UI).
- Codes: `crypto.randomInt`, stored only as an HMAC bound to user + channel + email/number, valid 10 minutes, single use, 5 attempts (counted atomically before comparing, constant-time compare), 60 s resend cooldown, 5 sends per hour per channel, plus per-IP/user rate limits.
- Squatting: an unverified, data-less sign-up is released after 30 minutes if someone else registers with the same email/number. Older accounts (no mobile number) are never released and are asked to add and verify one.
- Delivery: SMTP (`OTP_EMAIL_PROVIDER=smtp`), Twilio or MSG91 for SMS. `console` prints codes in the terminal in development only and is refused in production. Production needs `OTP_HMAC_SECRET` and at least one real provider.
- India SMS needs DLT-registered sender/template (MSG91 or similar); email OTP works without it, so start with SMTP.

## 1c. Forgotten password

- `POST /api/auth/password/forgot` always answers the same way, whether or not the account exists, and does its work after replying (no timing oracle). The code goes **only to a verified email or mobile number** of that account (the one typed if verified, otherwise the other verified channel); never to an unverified address.
- `POST /api/auth/password/reset` needs the 6-digit code (single use, 10 minutes, 5 attempts, bound to its purpose so a verification code can never reset a password) and a new password that meets the policy. Success revokes every refresh token and access token, clears login lockouts, and does not sign the user in.
- Reset codes live in their own collection (`PasswordReset`) and are deleted with the account.

## 2. Remaining risks (be honest)

1. **Not yet done: password reset.** Needs an email provider. Until then users who forget their password cannot recover the account.
2. **No "Delete account" button in the UI** (backend endpoint is ready). Adding it is a small UI change that needs your approval.
3. **Dev-only advisories:** Vite/esbuild (fix needs Vite 8, a major upgrade). Dev server only; never expose `npm run dev` to a network.
4. **Build-time advisories:** `swisseph` -> node-gyp/tar. Install-time toolchain only, not loaded at runtime. Build in CI/Docker; do not run untrusted tarballs.
5. **Birth data is stored in plaintext in MongoDB** (Atlas encrypts disks at rest). Field-level encryption is a future option.
6. **bcrypt** (cost 12) is acceptable; migrating to Argon2id is optional.
7. **Account enumeration** remains on registration (409 "already exists"). Login and lockout use generic messages.
8. **Account lockout can be abused** to lock a known email for 15 minutes. IP limits reduce this; add CAPTCHA/email alerts later if it happens.
9. **Git history not scanned** (no `.git` was provided). Run the commands in section 4.
10. **No automated monitoring/alerting** is configured yet (see section 6).
11. **MongoDB driver advisories (runtime, `npm audit`: critical).** Mongoose 8 bundles driver 6.20, which is affected by GHSA-qmhq-mh7j-xr7c (SRV validation) and GHSA-77w5-j825-v4qm (timeout can expose another request's reply). The only fix is Mongoose 9 (`npm install mongoose@9.13.3`, driver 7.9, Node 20.19+). In a trial copy all 98 unit tests passed on Mongoose 9, but those tests mock the database, so **verify against your Atlas dev cluster (register, login, create chart, delete account) before deploying it**. Until then keep the Atlas IP allowlist tight and avoid very short operation time-outs.

## 3. Production deployment checklist

**Secrets**
- [ ] Generate NEW `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (different, 48+ random bytes). Never reuse dev values.
- [ ] Set secrets in the host's environment-variable manager, not in files.
- [ ] Revoke and re-issue any API key that was ever in a file you shared, zipped or committed.
- [ ] `.env` and `.mongo-data/` are not in git, zips or Docker images.

**Server**
- [ ] `NODE_ENV=production`, `TRUST_PROXY=1` behind one proxy, `CORS_ORIGIN=https://your-frontend` (exact origin).
- [ ] HTTPS everywhere; HTTP redirects to HTTPS at the CDN/proxy. HSTS is sent by the API.
- [ ] Prefer same-site hosting (`app.example.com` + `api.example.com`) so `COOKIE_SAMESITE=lax` works. Cross-site needs `none` and is blocked by some browsers.
- [ ] Frontend host sends: `Content-Security-Policy` (self + your API origin + required fonts), `X-Frame-Options: DENY` (or `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, HSTS.
- [ ] No debug endpoints, no admin UI exposed, no source maps if you do not want them public.

**MongoDB Atlas**
- [ ] Dedicated DB user with `readWrite` on the app database only (no `atlasAdmin`).
- [ ] Network Access: allow only your server's static IP(s). Never `0.0.0.0/0`.
- [ ] TLS enforced (default `mongodb+srv`), strong unique DB password, MFA on the Atlas account.
- [ ] Continuous/automated backups enabled; **test a restore** into a scratch cluster before launch.
- [ ] Atlas alerts enabled (connections, failed auth, disk, replication).

**Release**
- [ ] `npm ci && npm test` in `backend`, `npm run build` in `frontend`.
- [ ] `npm audit --omit=dev` reviewed; no new High/Critical in runtime deps.
- [ ] Manual smoke test: register, login, refresh page (session restores), logout, wrong-password lockout, delete account.
- [ ] Privacy policy (`PRIVACY.md`) published and linked in the app footer.

## 4. Check git history for leaked secrets

```bash
git log --all --full-history -- "**/.env" "**/*.pem"
git log -p --all -S "mongodb+srv" -S "AIza" -S "sk-" | head -50
npx gitleaks detect --source . --log-opts="--all"
```
If anything appears, treat the secret as compromised: rotate it first, then (optionally) rewrite history.

## 5. Secret rotation procedure

- **JWT secrets** (every 6-12 months, or immediately on suspicion): generate new values, deploy, all users must log in again (this is expected).
- **MongoDB password**: create the new DB user, update `MONGODB_URI`, deploy, confirm, delete the old user.
- **AI keys**: create the new key in the provider console, deploy, delete the old key. Set a spend limit on the provider account.

## 6. Monitoring and logging

- Security events already logged (no PII): account locked, refresh-token reuse, account deleted (`[security]` prefix). Alert on a spike of these.
- Add: Sentry (or similar) for errors, uptime monitor on `/api/health`, host log alerts for many 401/429 responses.
- Never log request bodies, passwords, tokens, cookies or birth details.

## 7. Maintenance plan

**Daily:** check error dashboard and uptime; glance at `[security]` log lines and 429/401 spikes.
**Weekly:** review auth/API logs; `npm audit` for backend and frontend; check AI provider spend.
**Monthly:** OWASP ZAP baseline scan against staging; review Atlas access list and DB users; apply patch updates (`npm outdated`, test, deploy); verify backups exist.
**Quarterly:** full audit (re-run this checklist); restore a backup into a scratch cluster and verify; review who has access to hosting, Atlas, domain and AI consoles; rotate secrets if due.

## 8. Incident response (short version)

1. **Detect and contain:** disable the affected feature or take the site offline; rotate JWT secrets (logs out everyone) and any exposed keys.
2. **Assess:** what data, which users, what time window (logs, Atlas audit).
3. **Eradicate:** patch the root cause; redeploy from a clean build.
4. **Recover:** restore from backup if data was altered; monitor closely for 48 hours.
5. **Notify:** if personal data was exposed, inform affected users and, where applicable, authorities (India DPDP Act 2023 requires notifying the Data Protection Board and affected users).
6. **Learn:** write a short post-mortem and add a regression test.

## 9. Security testing tools

- `npm test` in `backend` (includes `tests/security.test.js`).
- OWASP ZAP baseline: `docker run -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://staging.example.com`.
- Burp Suite Community, Snyk and Lighthouse against your own staging site only.
