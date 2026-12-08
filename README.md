# EasyMove – Smart Rehabilitation Support Kit

**Move Better... Live Healthier...**

A complete, offline-first rehabilitation support web app for **elderly people, physiotherapy patients and caregivers**, with dedicated portals for **physiotherapists** and **administrators**.

> Safety rule baked into the product: EasyMove **never prescribes exercises automatically**. Every exercise reaches a patient only through an explicit rehabilitation plan created by their physiotherapist. Demonstration data lives in a strictly separate demo environment.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Styling | Tailwind CSS v4 (custom pastel design tokens in `globals.css`) |
| Local database | Dexie.js 4 (IndexedDB) — offline-first, schema mirrors PostgreSQL |
| Cloud database | Supabase PostgreSQL (migration + client ready, env-driven) |
| Auth | Server-verified accounts, salted PBKDF2-SHA256, HMAC-signed sync tokens |
| Charts | Recharts |
| Icons | Lucide React |
| PWA | `manifest.json` + service worker (offline shell, registered in production builds) |
| Tests | Vitest (unit) + Playwright (end-to-end, incl. full offline flow) |

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

### Exercise library v2 & guided player

**Library** — 8 official categories (Neck · Shoulder and arm · Wrist and hand · Back and posture · Knee and leg · Ankle and foot · Balance and mobility · General rehabilitation) with 20 fully-illustrated exercises. Every detail page includes purpose, starting position, step-by-step instructions, correct movement, common mistakes, safety precautions, breathing guidance and the prescribed sets/reps/duration/rest. Five exercises use an elastic resistance band (Band Pull-Apart, Seated Band Row, Band Wrist Extension, Seated Band Knee Extension, Ankle Dorsiflexion with Band).

**Educational demonstration content** — 8 records (5 band-based) carry `educational_status: "pending_review"` and are clearly badged in the library, detail page and admin table until an administrator marks them reviewed on behalf of a qualified physiotherapist. Existing databases are upgraded in place by `src/lib/db/libraryMigration.ts` (stable exercise IDs keep plans and history intact).

**Interactive player** (`/patient/exercises/[id]/play`) — start/pause/resume session timer, repetition counter, per-rep hold timer, rest timer between sets with skip, previous/next exercise inside today's plan, browser text-to-speech (read one step or all, with a player-level voice toggle), and session saving with pain/effort/notes.

**Smart check-in** — before AND after every exercise the patient answers: Comfortable / A little tired / Mild discomfort / Too painful / Need assistance. Reporting "Too painful" stops the session immediately, stores a `check_ins` record and shows a contact-your-physiotherapist screen. EasyMove never recommends another exercise and never changes a plan automatically — pre/post answers also pre-fill the pain slider for the session log. (Supabase table in `supabase/migrations/002_check_ins_and_library.sql` with RLS.)

## EasyMove Buddy

A friendly, rule-based assistant (`/patient/buddy` + floating widget on patient screens):

- **Languages**: English, Kannada (ಕನ್ನಡ) and Hindi (हिन्दी) — UI strings, preset questions and answers.
- **Offline-first FAQ engine** (`src/lib/buddy/knowledge.ts`): multilingual keyword intents for app features (starting exercises, reminders, progress, accessibility, resistance-band safety, privacy), plus automatic "how do I do <exercise>" answers built from the approved library, including pending-review notices.
- **Optional online AI**: unmatched questions are proxied through `/api/buddy` (z-ai-web-dev-sdk, server-side only) with a strict system prompt. The same guardrail detector runs server-side BEFORE the model is called, so pain, diagnosis, prescription and medication questions never reach the AI. If the service is unavailable the client silently falls back to the offline engine.
- **Hard boundaries**: Buddy never diagnoses, never prescribes, never modifies treatment plans — enforced in the UI copy, the rule engine and the server route.

---

## Demo environment (isolated, opt-in)

Tap **“Try the demo environment”** on the landing page or login page. Demo accounts (password `demo1234`):

| Role | Email |
| --- | --- |
| Patient | `priya@demo.easymove.app` (rich 3-week history), also `ravi@…`, `lakshmi@…` |
| Physiotherapist | `meena@demo.easymove.app` (Dr. Meena Sharma) |
| Administrator | `admin@demo.easymove.app` |

Demo data is stored in a **separate IndexedDB database (`easymove-demo`)**, every demo row carries `is_demo: true`, and real users never see demo accounts in the live environment. Exit any time from the sidebar.

---

## Offline-first & synchronization (PWA)

EasyMove keeps working without internet. The full stack is tested end-to-end with Playwright (`npm run test:offline`) — see "Verified offline behaviour" below.

### How it works

| Layer | Technology | Role |
| --- | --- | --- |
| PWA | `public/manifest.json`, installable standalone app | Install to home screen, open offline |
| Service worker | `public/sw.js` — Workbox-style strategies | Precaches the app shell; CacheFirst for immutable `/_next/static` assets; NetworkFirst (8s timeout) for navigations with `/offline` fallback; StaleWhileRevalidate for misc; **never** caches `/api/*` |
| Local database | Dexie.js 4 / IndexedDB (`easymove`) | Every table + `sync_queue`, `sync_meta`, `offline_content`, `conflicts` (schema v3) |
| Sync engine | `src/lib/sync/engine.ts` | Connectivity probing, batch push, incremental pull, conflict resolution, retries |
| Sync API | `/api/sync/batch` · `/api/sync/pull` · `/api/sync/auth-lookup` · `/api/health` | Server-side "cloud" store (`src/lib/server/syncStore.ts`) — mirrors the PostgreSQL tables so the same interface maps 1:1 onto Supabase |
| Offline content | `src/lib/offline/contentDownloader.ts` | Downloads the active plan, every exercise page (instructions + inline-SVG illustrations) and the player into the SW cache |

### When online

- The service worker precaches the application shell (`/`, `/login`, `/offline`, manifest, icons) on install.
- First-time sign-in fetches the account from the server (`/api/sync/auth-lookup`) and caches it locally for future offline sign-ins.
- The engine **always pulls** server changes since its cursor — a fresh device downloads the patient's plan, assigned exercises and approved instructions automatically after login.
- The patient can press **"Download for offline"** in Settings → *Offline & synchronization*: this saves the active plan, all exercise detail + player pages (including their JS chunks and illustrations) into the service-worker cache and registers them in the `offline_content` table.
- Preferences (pull cursor, last sync, last download, accessibility settings) are stored on device.

### When offline

Patients can still: open the installed app, view downloaded exercises, read instructions and illustrations, run timers, complete exercise sessions with pre/post check-ins, record notes, submit feedback, manage reminder settings, and view their full progress history. Every mutation writes **the record and a durable sync op inside one IndexedDB transaction**, so a completed session can never be half-lost.

### Synchronization engine guarantees

- **Unique IDs** — every record is a UUID generated on the device.
- **Idempotency keys** — each op carries `device_id:table:record_id:op_uuid`. The server keeps a permanent index and **replays the original outcome** for retried ops, so a session can never be recorded twice.
- **Server acknowledgements** — ops are marked `synced` only after an explicit per-op ack (`applied` / `duplicate` / `conflict` / `error`); anything unacked stays pending.
- **Conflicts** — clinical content (exercises, categories) is server-authoritative; patient-generated records (sessions, check-ins, notes, feedback, reminders) are client-authoritative and always preserved. Every resolution is logged to the `conflicts` table (visible count in the UI).
- **Safe retries** — exponential backoff with jitter, max 8 attempts, then a visible "Sync failed" state with a manual Retry; "Sync now" clears backoff and forces an immediate run.
- **Wake triggers** — `online` event, Background Sync API (tag `easymove-sync`), tab visibility, a 45s safety interval, and a manual button.

### Visible indicators

Header chip (click for detail panel with pending/failed/conflict counts, last sync time, "Sync now"):

`Online · Synced` → `Saved on device (N)` → `Synchronizing` → `Synced` — or `Offline` / `Sync failed`.

Per-record badges in Progress → Session history: *Saved on device / Synchronizing / Synced / Sync failed / Needs review*. The session-player save screen states exactly where the record is.

### Security of local data

- **No passwords** are ever stored — only salted PBKDF2-SHA256 hashes (one-way) for offline sign-in.
- **No authentication tokens** in localStorage or IndexedDB: the local session record holds only userId/email/role/expiry and is **AES-GCM encrypted** with a non-extractable key kept in a separate IndexedDB database (`src/lib/secureStore.ts`); the Supabase client uses `persistSession: false` (tokens stay in memory).
- `/api/*` responses are never cached by the service worker.

### Verified offline behaviour (Playwright E2E — 21/21 checks passed)

```bash
npm run build
npm run seed:test-fixture /tmp/easymove-e2e-data
npx next start -p 3100 &      # with EASYMOVE_DATA_DIR=/tmp/easymove-e2e-data
npm run test:offline http://localhost:3100
```

The test: logs in online (empty device) → plan + exercises pulled → downloads 11 pages for offline use → **disconnects the internet** → reloads (app opens from cache) → completes a full exercise offline (check-ins + timer + session, 5 pending ops) → reloads again (history visible offline) → **reconnects** → queue drains, session shows "Synced", server holds exactly 1 session → kills the next push mid-flight and retries with the same idempotency keys → server still holds exactly 2 sessions (no duplicates).

**Honest limitations** (by design, not 100% offline): first-ever visit, first-time sign-in, registration, caregiver invite redemption across devices and the initial content download need internet; account deletion needs internet (server confirmation); the AI Buddy needs internet (offline FAQ engine still answers); fresh pages that were never downloaded show the `/offline` fallback. The service worker is active in production builds only (`npm run build && npm start`); `npm run dev` unregisters it so hot reloads always reach the browser.

---

## Role portals

**Patient** — dashboard, exercise library, guided player with pre/post check-ins, progress tracker, reminders, Buddy, settings (offline manager, encrypted backup, caregiver invites, consent withdrawal, account deletion).

**Physiotherapist** — patient roster with real 7-day adherence (computed from the doses the active plan actually schedules), patient detail (charts, sessions, plans, notes), plan builder (approved exercises only, sets/reps/hold/per-day/weekday doses), plan editing with an **append-only change history** on every plan, **patient feedback review** (feedback triage, too-painful/need-assistance check-in alerts, session notes), **weekly reports** with one-click PDF export (browser print pipeline), professional profile.

**Caregiver** — own portal (`/caregiver/*`): connect via a patient-generated 8-character invite code, then see ONLY the scopes the patient granted — `view_schedule` (weekly plan + today's checklist), `view_progress` (sessions/comfort summaries; never notes or feedback), `manage_reminders` (pause/resume/add/delete reminders). The patient creates invites in Settings → Family & caregivers, chooses the scopes, and can revoke instantly; every link is backed by a `caregiver_access` consent record.

**Administrator** — platform overview, user management (approve pending physiotherapists, suspend/reactivate, change roles, cascade **account deletion**), exercise management (CRUD + categories), approvals queue (accounts, exercise submissions with rejection reason, feedback triage), **content version history** (every approval/edit is snapshotted; restoring creates a NEW version), monitoring (application **error reports** captured automatically from every device, audit log viewer with search/filters, per-table data health).

---

## ⚠️ Clinical scope – read before real-world use

EasyMove is a **support tool, not a medical device**:

- It has **no clinical validation** and **no regulatory clearance** (no CE mark, no CDSCO/DGCA approval, not FDA-listed). Do not present it to patients or clinics as a validated therapeutic system.
- Adherence percentages, pain charts and weekly reports are **informational summaries of patient-entered data** — they are not outcome measures and never drive treatment. Every plan, progression and stop is the treating physiotherapist's professional decision. EasyMove never modifies a plan automatically and never prescribes.
- The exercise library content (including the demonstration exercises marked `pending_review`) must be **reviewed by a qualified physiotherapist** before clinical use — the admin badge is an editorial status, not a clinical endorsement.
- The Buddy assistant is rule-based + optional AI with hard guardrails (never diagnoses, never prescribes) — its answers are general guidance, not medical advice.
- Features that clearly need clinical/professional sign-off before supervised use: the exercise library content itself, the weekly-report format, the check-in escalation wording, and any future decision-support logic.

## Preparing for supervised real-world testing

1. Deploy with HTTPS (HSTS and security headers ship in `next.config.ts`).
2. Connect Supabase (below) and run all three migrations — Row Level Security then enforces the same rules the sync API enforces in this build.
3. Seed **real staff accounts** first: register an administrator, verify physiotherapist accounts from Admin → Approvals, then let physios create real plans.
4. Do **not** use the demo environment with real patients — demo data is isolated, clearly badged, and unrealistic.
5. Recommended pilot protocol: 3–5 patients per physiotherapist, 2 weeks, weekly review of the physio Feedback + Reports pages, all errors watched in Admin → Monitoring.

## Testing (all 16 final-test areas automated)

```bash
npm test            # Vitest unit suite – 40 tests
npm run test:e2e    # Playwright end-to-end suite – 59 tests (builds + seeds a fresh fixture server)
```

E2E coverage by area: 1 registration/login (`auth.spec`), 2–3 role permissions + 16 security — API auth, row-level scoping, forged tokens, validation, HSTS/X-Frame-Options, rate limiting, no plaintext tokens (`permissions.spec`), 4 assignments + change history (`assignments.spec`), 5–6 completion + progress math (`completion.spec`, unit `calcs.test`), 7 PDF reports (`reports.spec`), 8 reminders incl. caregiver help (`reminders.spec`), 9–13 offline launch / offline completion / IndexedDB persistence / sync / duplicate prevention (`offline.spec`, full offline-first acceptance flow), 14 responsive (`responsive.spec`, 320–390 px, ≥40 px targets), 15 accessibility (`a11y.spec`, axe critical rules + keyboard + landmarks + a11y panel).

Admin/caregiver portals: `admin.spec` (physio verification, user management, versions, error monitoring, audit, cascade deletion) and `caregiver.spec` (invite → redeem → scoped views → revocation).

---

## Security architecture

| Layer | Implementation |
| --- | --- |
| Authentication | Server-side password verification (`/api/auth/login`) against salted PBKDF2-SHA256 verifiers; physiotherapist accounts pending until an admin verifies them; 14-day HMAC-signed sync tokens |
| API authorization | Every `/api/sync/*` and `/api/account/*` request requires a valid token (`Authorization: Bearer`); row-level rules per role in `src/lib/server/scope.ts` mirror the Supabase RLS policies; schema validation per table in `validators.ts`; sliding-window rate limiting |
| Token storage | The sync token lives in module memory and ONLY inside the AES-GCM-encrypted session envelope (non-extractable key in a separate IndexedDB database) — never in plaintext storage; passwords are never stored (only the user's own salted PBKDF2 verifier, needed for offline sign-in) |
| Payload safety | Per-table validation (ranges, enums, lengths); `users` pushes cannot change roles or carry password hashes; `audit_logs` are append-only |
| Account deletion | Patient self-service (Settings → Delete my account, e-mail + server confirmation, cascade tombstones, local wipe) and admin-side cascade deletion; audit trail preserved |
| Backups | Encrypted device backup: AES-GCM with a passphrase-derived key (PBKDF2, 310k iterations) — no plaintext export exists |
| Transport | HSTS, `X-Content-Type-Options`, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy; production must run behind HTTPS |
| Audit | Client actions, server sync actions, registrations, approvals and deletions recorded in `audit_logs` (append-only), reviewable in Admin → Monitoring |

---

### Connecting Supabase (production)

1. Create a Supabase project and run the full schema:
   `supabase/migrations/001_initial_schema.sql` (tables, enums, indexes, triggers, **Row Level Security policies for all roles**).
2. Add `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
   ```
3. `src/lib/supabase/client.ts` exposes the client only when configured; `src/lib/supabase/auth-adapter.ts` mirrors the local auth interface, so swapping from IndexedDB to Supabase requires **no UI changes**.

## Architecture

```
easymove/
├── supabase/migrations/001_initial_schema.sql   # PostgreSQL schema + RLS
├── scripts/  seed-server-store.mjs · offline-e2e.mjs · debug-db.mjs
├── public/
│   ├── manifest.json · sw.js · icons/           # PWA (Workbox-style SW)
└── src/
    ├── app/
    │   ├── page.tsx                             # Landing (brand, roles, demo entry)
    │   ├── login · register · onboarding/       # Auth + 5-step patient setup
    │   ├── offline/                             # SW fallback page
    │   ├── api/  sync/batch · sync/pull · sync/auth-lookup · health · buddy
    │   ├── patient/  dashboard · exercises · exercises/[id] (session player)
    │   │              progress · reminders · settings (offline manager)
    │   ├── physio/   dashboard · patients · patients/[id]
    │   │              plans · plans/new (builder) · plans/[id] · settings
    │   └── admin/    dashboard · users · exercises · approvals · monitoring
    ├── components/
    │   ├── ui/kit.tsx                           # Buttons, cards, toggles, modal…
    │   ├── sync/  SyncIndicator · OfflineManagerCard
    │   └── layout/  AppShell · Logo · A11yPanel · ServiceWorkerRegistrar
    ├── lib/
    │   ├── db/        dexie.ts (schema v3 + sync tables) · useQuery.ts
    │   │              starterContent.ts · demo.ts · repositories/ (users,
    │   │              exercises, plans, sessions, misc, system — write-through)
    │   ├── sync/      engine.ts · queue.ts · device.ts · SyncProvider.tsx · types.ts
    │   ├── offline/   contentDownloader.ts
    │   ├── server/    syncStore.ts              # idempotent cloud store (JSON file)
    │   ├── auth/      AuthProvider · RouteGuard · crypto (PBKDF2) · audit
    │   ├── secureStore.ts                       # AES-GCM encrypted local session
    │   ├── a11y/      A11yProvider (text size / contrast / voice / motion)
    │   └── supabase/  client.ts (persistSession:false) · auth-adapter.ts
    └── types/database.ts                        # Single source of schema types
```

### Database schema (18 tables)

`users` (roles: patient · physiotherapist · admin · caregiver), `patient_profiles`, `physiotherapists`, `caregivers` (scoped, consent-backed), `caregiver_invites`, `categories`, `exercises` (draft → pending → approved/rejected workflow), `content_versions`, `rehabilitation_plans` (+ append-only `change_log`), `assigned_exercises` (sets/reps/hold/per-day/days), `exercise_sessions` (pain 0–10, effort 1–5), `check_ins`, `feedback`, `reminders`, `progress_notes`, `consents`, `error_reports`, `audit_logs`.

The same shape is declared twice, intentionally:
- **Dexie** (`src/lib/db/dexie.ts`) → instant, offline, zero-config runtime.
- **PostgreSQL** (`supabase/migrations/…`) → production, with RLS:
  patients see only their data, physios only their patients' data, caregivers only their granted scopes, admins everything; audit logs are append-only. The same rules are enforced in application form by the sync API (`src/lib/server/scope.ts`), unit-tested in `tests/unit/scope.test.ts`.

### Accessibility (first-class, not a settings afterthought)

- **Text size**: Normal / Large / Extra-large (root font-scale 100/112.5/125%)
- **High contrast** mode (stronger text + borders)
- **Voice guidance** — Web Speech API; reads steps aloud in the session player and can read dashboard summaries
- **Reduce movement** — calms animations
- 44px+ touch targets, large rounded cards, plain language, keyboard focus rings
- Reachable from **every** screen via the accessibility button in the header

## Feature map

**Patient** — registration/login, guided onboarding (profile, conditions, mobility, consent, physio pick, first reminder), dashboard (streak, today’s plan, weekly chart), exercise library (search, category & difficulty filters), step-by-step session player (timer, set/rep counters, voice), session logging (pain/effort/notes), progress tracker (14-day area chart, weekly bars, pain trend, history), reminders (per-day schedule, pause/delete), profile/privacy settings incl. consent withdrawal, feedback form.

**Physiotherapist** — patient roster with 7-day adherence + “needs attention” flags, patient detail (chart, sessions, plans, clinical notes), rehabilitation plan builder (approved-exercise picker only, dosing, weekly schedule, per-exercise notes, draft/activate), plan lifecycle (active/completed/archived/delete), professional profile.

**Administrator** — platform overview (users, content, activity chart), user management (approve pending physios, suspend/reactivate, change roles), exercise management (CRUD + categories, approve/publish), approvals queue (accounts, exercise submissions with rejection reason, feedback triage), monitoring (audit log viewer with search/filters, per-table data health).

**Audit trail** — registration, logins, plan creation, approvals, exercise edits, note additions are recorded in `audit_logs` (visible in Admin → Monitoring).
