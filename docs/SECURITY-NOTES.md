# Security review & hardening — Kritin Sahayak (Nov 2026)

Evidence-based review of auth, rate limiting, uploads, secrets, and the AI
surface, followed by the smallest safe fixes. **A code review alone cannot
prove an application secure** — run the manual verification checklist below in
your own environment before relying on any claim here.

## Findings (reviewed → fixed on this branch unless noted)

| # | Severity | Finding | Location | Status |
|---|----------|---------|----------|--------|
| 1 | **High** | Self-serve signups created accounts with `email_confirm: true` — no email verification before use (Supabase is configured to require confirmation: `mailer_autoconfirm=false`, unverified sign-ins blocked, but the admin API was bypassing it) | `src/actions/auth-actions.ts` (`requestIndependentAccess`) | **Fixed**: accounts now created unconfirmed; confirmation link + email; middleware gate to `/verify-email` |
| 2 | **High** | Signup/invite rate limits failed **open** when the limiter DB errored — unlimited account creation during an outage | `src/lib/ratelimit.ts`, all actions/routes | **Fixed**: `failClosed` option; account creation + AI generation + public lookups fail closed |
| 3 | **High** | Answer-store hits bypassed ALL rate limits and wrote 2 message rows + a chat update per hit — replaying one cached question in a loop created unbounded DB writes | `src/app/api/tutor/route.ts` | **Fixed**: per-student hourly limit (`TUTOR_HOURLY_LIMIT`, default 60/h) applies to every request including store hits; separate model burst/daily limits remain for GPU work |
| 4 | **High** | `/api/keepalive` was unauthenticated and echoed the raw Supabase error message (infrastructure detail leak) | `src/app/api/keepalive/route.ts` | **Fixed**: requires `Authorization: Bearer $CRON_SECRET` (timing-safe compare) when configured; generic responses only |
| 5 | **Medium** | Rate limits keyed on client-spoofable `x-forwarded-for` | `src/app/api/school-classes/route.ts` | **Fixed**: `src/lib/request-ip.ts` trusts only Vercel platform headers (`x-vercel-id` marker + `x-real-ip` / `x-vercel-forwarded-for` / first `xff` entry); non-Vercel requests share one "unknown" bucket |
| 6 | **Medium** | Public signup endpoints had email-only limits — one machine could mint unlimited accounts by rotating emails | `src/actions/auth-actions.ts` | **Fixed**: per-IP limits added (10/h access requests, 5/h independent signups) on top of per-email limits |
| 7 | **Medium** | No CSP or clickjacking protection | `next.config.mjs` | **Fixed**: CSP (self + Supabase + ElevenLabs/unpkg only), `frame-ancestors 'none'`, `X-Frame-Options: DENY`, HSTS, `object-src 'none'`, `base-uri`, `form-action` |
| 8 | **Medium** | Demo seed scripts ran anywhere with a hardcoded default password (`ChangeMe-Demo-Only-123`) | `scripts/seed-users.mjs`, `scripts/apply-demo-seed.mjs`, `scripts/build-answer-store.mjs` | **Fixed**: scripts refuse production/preview environments (no override); `DEMO_SEED_PASSWORD` required (≥12 chars), known defaults blacklisted |
| 9 | **Medium** | Temp passwords used `Math.random()` (predictable PRNG) | `src/lib/form.ts` | **Fixed**: `crypto.randomInt`, 14 chars |
| 10 | **Medium** | PDF uploads validated only by name/MIME string and had no platform-wide quota | `src/actions/master-actions.ts` | **Fixed**: `%PDF-` magic-byte check + `MAX_DOCUMENT_COUNT` (default 300) quota; bucket already enforces 25 MB + `application/pdf` server-side and is private |
| 11 | **Low** | Tutor could burn GPU time on questions with zero relation to the enabled subject even when retrieval matched nothing | `src/lib/ai/tutor.ts` | **Fixed**: deterministic curriculum-relevance gate (lexical overlap with enabled subject/chapters/topics + study-words allowlist) refuses clearly off-syllabus questions without a model call; retrieval-matched questions always pass; model classification remains the final authority |
| 12 | **Low** | Model-health endpoint exposed configured model names to any signed-in user | `src/app/api/model-health/route.ts` | Accepted: product information shown in the UI by design; no credentials or infra details |

## Verified-good (no change needed)

- **Authorization**: every page uses `requireRole` (roles always from the
  trusted `profiles` row); every API route re-checks role; server actions
  verify teacher↔class assignment, chat/message/submission/quiz ownership
  (`student_id` / `teacher_assignments` scoping) **before** touching the
  service-role client. Middleware validates JWTs with `auth.getUser()` and
  gates role areas from server records.
- **RLS** (migrations 07–09) preserved untouched: read-own-or-staff policies,
  read-only public curriculum, master-only platform tables; storage bucket is
  private with server-side size/MIME limits; browsers never touch storage.
- **Secrets**: only `.env.example` with placeholders is committed; the
  service-role key is used exclusively inside `'server-only'` modules
  (`src/lib/supabase/admin.ts`, imported nowhere client-side); no real keys in
  the repo.
- **Zod validation** on every API body; `maxDuration`/message length caps in
  place; tutor GET caps history at 200 messages.
- Quiz/answer ownership on `/api/learning` (quizzes and chats scoped by
  `student_id`) — no IDOR found.

## Remaining risks (honest list)

1. `script-src 'unsafe-inline'` is required by Next.js hydration without a
   nonce-based CSP — this weakens XSS protection. Moving to nonce/strict-dynamic
   CSP is a larger change (middleware-generated nonces on every page).
2. Client IP trust depends on the Vercel platform. Self-hosted deployments
   share one "unknown" limiter bucket (coarse but safe).
3. The email-verification flow depends on Supabase's built-in email sender
   (strict per-hour quota, deliverability varies) until custom SMTP is
   configured; the direct verification link fallback covers delivery failures.
4. Rate limiting is in the same Postgres project as the app — a full DB outage
   fails closed (requests denied) rather than degrading to allow.
5. Upload DoS: `pdf-parse` is exposed to parsing attacker-influenced files
   only from trusted master admins; size caps limit blast radius, but parsing
   still happens in-process.
6. The ElevenLabs widget (third-party script from unpkg) is trusted script
   code; CSP allows it deliberately. Removing it would tighten the CSP.

## Manual steps (cannot be done from code without touching live settings)

1. **Rotate or disable the shared demo accounts** (no live change made by this
   branch): in Supabase Dashboard → Authentication → Users, either delete
   `master@demo.sahayak`, `admin@demo.sahayak`, `teacher@demo.sahayak`,
   `student1@demo.sahayak`–`student3@demo.sahayak` (and their `profiles` rows
   cascade via trigger/policies) or use "Send password recovery"/edit to give
   each a unique strong password. If demo accounts must remain for demos,
   change their passwords and treat them as real accounts.
2. **Set `CRON_SECRET`** in Vercel → Project → Settings → Environment
   Variables (any long random value). Vercel Cron will then send it and
   `/api/keepalive` will require it.
3. **Set Supabase Site URL** to `https://sahayak-study.vercel.app`
   (Dashboard → Authentication → URL Configuration) so email confirmation
   links redirect to the app instead of `localhost:3000`.
4. **Configure SMTP** in Supabase (Authentication → SMTP) with a real sender
   so verification emails deliver reliably (the built-in sender is heavily
   rate-limited).
5. **Consider rotating** `SUPABASE_SERVICE_ROLE_KEY` if it ever appeared in
   logs or on any machine outside this repo (Dashboard → Settings → API).
6. **Review `DEMO_SEED_PASSWORD`** in the Vercel env — it exists there only
   from the earlier demo provisioning; the app never reads it at runtime, so
   it can be deleted from Vercel entirely.

## Manual verification checklist

- [ ] `node --env-file=.env.local scripts/seed-users.mjs` **refuses** to run
      with `NODE_ENV=production` (or `VERCEL_ENV=production`) and without a
      strong `DEMO_SEED_PASSWORD`.
- [ ] `curl -s https://<prod>/api/keepalive` → 401 once `CRON_SECRET` is set;
      `curl -s -H "Authorization: Bearer $CRON_SECRET" ...` → `{"ok":true}`.
      The response never contains a Supabase error string.
- [ ] Independent signup: account is created, **sign-in is refused** until the
      email is verified; the shown verification link activates the account;
      middleware redirects any signed-in-but-unconfirmed session to
      `/verify-email`.
- [ ] Signing up 4+ times in an hour from one email — and 6+ times from one
      network (independent) — is refused; temporarily breaking the DB
      connection makes signups fail **closed** with a retry message.
- [ ] Answer-store hit: ask a question that has a stored answer repeatedly
      (e.g. 61+ times in an hour with a second account or after limits reset)
      → the 61st request is rate-limited. Model limits (5/5 min, 30/day) still
      apply to fresh generation.
- [ ] Tutor guardrail: while scoped to Maths, ask something clearly unrelated
      ("write a poem about cricket") with no matching material → friendly
      out-of-scope refusal listing enabled topics, and the model never runs
      (fast response). Ask a real syllabus question → answered normally.
- [ ] Security headers: `curl -sI https://<prod>/` shows
      `content-security-policy`, `x-frame-options: DENY`,
      `strict-transport-security`, and `permissions-policy: ... microphone=(self)`;
      the ElevenLabs help widget still opens (voice works), login/signup work.
- [ ] PDF upload as master admin: uploading a renamed non-PDF file (e.g. a
      `.pdf`-suffixed text file) is rejected with "does not look like a valid
      PDF"; the 301st document is refused with the quota message.
- [ ] All existing flows still work: school student request → admin approval →
      temp password; invite redemption; teacher review/verdicts; learning path
      level checks; chapter-test gating; mistake notebook; open-access toggle.
