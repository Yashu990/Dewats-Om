# DEWATS O&M Monitoring App — Execution Plan (v1)

Source: `DEWATS_OM_Monitoring_App_Design_Document_v3.docx` (the "design doc"). Section names below refer to it.
This plan turns the design doc into work that several coding agents can run at the same time without stepping on each other.

---

## 0. Decisions and assumptions

| # | Decision | Why | Status |
|---|----------|-----|--------|
| D1 | **One React PWA** for every role on web, Android and iOS (installed to home screen). No native app. | User decision. Replaces the design doc's "Flutter / React Native + SQLite" suggestion. | Decided |
| D2 | **Backend: Node.js 22 + TypeScript** (Fastify), **PostgreSQL 16**, **pg-boss** for timed jobs (runs on Postgres, so no Redis), **S3-compatible object storage** (MinIO locally). | One language across frontend, backend and shared contracts; design doc asks for "REST API with background job workers" + PostgreSQL + object storage. | Assumed — confirm |
| D3 | **Contract-first**: every API request/response is a zod schema in `packages/contracts`. Frontend agents build against mocks generated from it; backend agents implement it. | This is what lets frontend and backend lanes work in parallel. | Decided by plan |
| D4 | **Offline store: IndexedDB** (Dexie) + Cache Storage for pictures/audio, managed by a service worker (Workbox via `vite-plugin-pwa`). | PWA equivalent of "SQLite + file cache". | Decided by plan |
| D5 | **UI follows Ember Studio** (`.claude/DESIGN.md`), with one override for operator screens: every touch target ≥ 48px (use the "large" button size), one decision per screen. | Design doc's low-literacy rules beat the design system where they clash. | Decided by plan |
| D6 | Languages at launch: English + Kannada. All strings in i18n files from day one. | Design doc NFR. | Decided |

### PWA limits the team must design around (mostly iOS)
These are real platform constraints, not bugs to fix later. CDD should accept them before build.

1. **No Background Sync on iOS Safari.** The outbox must flush on app open, on `online` events, on visibility change, and on a timer while the app is open. On Android/Chrome also register Background Sync as a bonus. "Sent automatically when network returns" therefore means *the next time the app is open* on iOS.
2. **Web Push on iOS only works when the PWA is installed to the home screen** (iOS 16.4+). Onboarding must walk operators through "Add to Home Screen". WhatsApp covers people who don't install.
3. **Storage eviction.** Call `navigator.storage.persist()`; installed PWAs are far less likely to be evicted. 7-day offline (NFR) needs: 14 days of occurrences + all reference pictures/audio for assigned systems + queued photos (~300 KB each) + voice-notes. Budget and test this on a 2 GB-RAM Android phone and an iPhone.
4. **Camera:** live QR scan and in-app photo use `getUserMedia` (no `<input type=file>` anywhere in operator flows — this is how "no gallery upload" is enforced).
5. **Voice-notes:** `MediaRecorder`; iOS records `audio/mp4`, Chrome `audio/webm`. Backend must accept both and transcode if the STT provider needs it.

---

## 1. Repository layout and ownership

```
/                         (this folder; run `git init` before agents start)
├─ apps/
│  ├─ api/                Backend: REST API + job workers
│  │  ├─ src/modules/<area>/   one folder per backend lane (see §3)
│  │  ├─ src/jobs/             pg-boss workers (scheduler, escalation, STT, WhatsApp)
│  │  ├─ src/db/               Drizzle schema + migrations
│  │  └─ seed/                 taxonomy, catalogue, defaults, LGD loader
│  └─ web/                Frontend: React PWA (Vite)
│     ├─ src/ui/               Ember Studio components (lane F1)
│     ├─ src/offline/          IndexedDB, sync engine, outbox (lane F2)
│     ├─ src/features/operator/    (lane F3)
│     ├─ src/features/admin/       (lane F4)
│     ├─ src/features/supervisor/  + dashboards for higher tiers (lane F5)
│     ├─ src/i18n/{en,kn}.json
│     └─ src/mocks/            MSW handlers built from contracts
├─ packages/
│  └─ contracts/          zod schemas, enums, API route table, QR payload format
├─ docker-compose.yml     postgres, minio, (mailhog-style fake for WhatsApp/STT)
├─ PLAN.md                this file
└─ CLAUDE.md
```

**Ownership rules for agents (read before starting any lane):**
1. Each lane owns only the folders listed for it. Do not edit another lane's folders; open a note in your PR instead.
2. `packages/contracts` and `apps/api/src/db` (schema/migrations) are owned by the **Lead** lane. Other lanes propose changes in a small separate PR titled `contract: …`; the Lead merges them. Migrations are numbered by the Lead to avoid collisions.
3. `src/i18n/*.json`: add keys only under your lane's namespace (`operator.*`, `admin.*`, …). Never reorder or rewrite others' keys.
4. Each agent works in its own git worktree on branch `lane/<id>` and merges to `main` through a PR that passes `typecheck`, `lint` and tests.
5. Follow `main-coding-skill`: smallest change that meets the lane's "Done when", no speculative abstractions, verify before claiming done.

---

## 2. Phases at a glance

```
Phase 0  Lead (1 agent)        Scaffold + contracts + DB schema + seed          ── gate G0
Phase 1  Wave 1 (4 agents)     B1 Platform · B2 Catalogue · F1 Shell/UI · F2 Offline
         Wave 2 (4 agents)     B3 Onboarding · B4 Scheduler/Sync · F3 Operator · F4 Admin
         Wave 3 (3 agents)     B5 Rules/Escalation/Notify · B6 Voice/Reports/Dashboards · F5 Supervisor & tiers
         QA lane (1 agent)     Runs alongside from Wave 2
Phase 2  Integration           Mocks off, end-to-end loop on real API           ── gate G2
Phase 3  Hardening             Kannada, low-end phone perf, UAT fixes           ── UAT
```

Waves overlap: a Wave 2 lane can start as soon as the Wave 1 lanes it depends on have merged their *first* slice (listed per lane). With mocks from contracts, frontend lanes never wait for the matching backend lane.

Mapping to the design doc's sprint plan: Phase 0 + Wave 1 ≈ Sprint 1–2, Wave 2 ≈ Sprint 2–4, Wave 3 ≈ Sprint 5–6, Phase 3 ≈ Sprint 7.

### Blocking external inputs (design doc "Inputs the client supplies")
Agents use placeholders until these arrive. Track them; Phase 3 cannot close without them.

| Input | Needed by | Placeholder until then |
|-------|-----------|------------------------|
| Frozen module taxonomy + 33 seed tasks with step text (Stage 1 gate) | B2 | Seed from the tables in the design doc |
| Reference pictures + Kannada audio per step | B2, F3 | Grey placeholder image + "no audio" |
| LGD location master extract (Karnataka at least) | B1 | Small hand-made sample (1 state, 2 districts) |
| Site-code nomenclature agreed with Construction Monitoring team | B3 | `KA-<district>-<seq>` — must be swappable |
| STT provider account (Bhashini / Google / Azure) | B6 | Fake adapter returning canned transcripts |
| WhatsApp Business account + Meta-approved templates | B5 | Fake adapter that logs messages |
| Hosting choice (India region) | Phase 3 | docker-compose locally |

---

## 3. Phase 0 — Lead (one agent, must finish first)

**Owns:** repo root, `packages/contracts`, `apps/api/src/db`, `apps/api/seed`, CI config.

**Build:**
1. Monorepo (pnpm workspaces), TypeScript strict, ESLint/Prettier, Vitest, Playwright; `docker-compose.yml` with Postgres + MinIO.
2. **DB schema v1** for every entity in design doc "Core data entities": System, Jurisdiction, ModuleType, ModuleInstance, TaskDefinition (+ steps, PPE, preconditions, evidence flags), ReadingDefinition + Rule, Media, TaskOccurrence, Completion (+ CompletionMedia), HandOverRecord, ExternalReference, LoadLog, AlertEvent / EscalationEvent, PerformanceReport, User / Assignment, ConfigDefault + per-system override, AuditLog (append-only: DB trigger blocks UPDATE/DELETE). All ids UUID; every row has `source` + timestamps.
3. **Contracts** in `packages/contracts`:
   - zod schemas for every entity DTO and every endpoint (route table with method, path, role(s) allowed).
   - Enums: roles (7), module codes (18), task origins, occurrence statuses (Scheduled, Due, Completed, Synced, Reviewed, Overdue, ClosedWithReason, Returned), frequency rule types, alert types, symptoms.
   - **Sync protocol** (see §6) and **QR payload** format (see §6).
   - **Hand-over JSON schema** (design doc "Integration readiness") — fixed and versioned.
4. **Seed**: 18 module types, the seed task list, reading rules, emergency playbooks, configurable defaults table (all from the design doc), sample LGD, one demo system per type (DEWATS full train, greywater), one user per role.
5. MSW mock generator in `apps/web/src/mocks` from the contracts, with seed-shaped fake data.

**Done when (G0):** `pnpm i && docker compose up -d && pnpm db:migrate && pnpm db:seed` works on a clean checkout; `pnpm typecheck` passes; the web app boots against mocks and shows "hello"; contracts reviewed by the user.

---

## 4. Backend lanes

Each lane implements the endpoints in its part of the route table, with tests. All endpoints enforce role + jurisdiction + assigned-system scope through B1's middleware, and write state changes through B1's audit helper.

### B1 — Platform: auth, users, access, audit, locations  *(Wave 1)*
**Owns:** `apps/api/src/modules/{auth,users,access,audit,locations}`
- Phone OTP login (SMS provider adapter; fake in dev), sessions/JWT with refresh, PIN reset by Admin.
- Users, roles, assignments to systems and jurisdictions; language; WhatsApp consent flag; availability.
- **Access middleware**: role × capability matrix from design doc "Permissions", scoped by jurisdiction / assigned systems, plus the **CDD view-only rule after the support period ends** (Admin keeps users + hand-over).
- Audit helper `audit(actor, entity, before, after, reason)` used by all lanes; audit read API.
- LGD location master import + lookup API.
- **First slice others need:** auth + access middleware + audit helper.
- **Done when:** permission matrix has one test per cell; a CDD Engineer is blocked from changing parameters on a system past its support period and allowed before it.

### B2 — Catalogue and media  *(Wave 1)*
**Owns:** `apps/api/src/modules/{catalogue,media}`
- CRUD for module types (versioned code table + mapping table for Construction Monitoring codes), task definitions with steps, reading definitions, rules, PPE/preconditions.
- Catalogue change flow: Engineer **proposes**, Admin **approves**; every change audited.
- Media library: upload via presigned URL, server-side compress reference pictures to ~200 KB, per-language captions, per-state variants; signed read URLs.
- Media manifest endpoint for device caching (ids, hashes, sizes, URLs).
- **Done when:** seed catalogue loads and round-trips through the API; an Engineer proposal is invisible to operators until approved.

### B3 — Systems, onboarding, placards, hand-over  *(Wave 2; needs B1 first slice, B2 catalogue read)*
**Owns:** `apps/api/src/modules/{systems,onboarding,placards,handover}`
- Register system (paths New / Existing / Commissioned), site-code generator (unique, never reused, format configurable), capacity, source, load-capture method.
- Train builder API: ordered module instances, counts (ABR-1, ABR-2), upstream/downstream links, sub-assets, per-instance parameters with defaults.
- Catalogue binding per system: switch off a task, change its frequency.
- **QR placards**: sign payload with server Ed25519 private key; render printable PDF sheet (one per module instance + SITE); reprint.
- Walk-through: bind placard by scan, confirm module, baseline photo, baseline sludge (Existing path), set **Monitoring Active** (triggers B4 to generate the first occurrences).
- Hand-over record + commissioning certificate PDF + support period + extension; external references.
- **Done when:** a demo greywater system can be registered, trained, placards printed, walked through and activated entirely via API tests.

### B4 — Scheduler, task lifecycle, sync  *(Wave 2; needs B2, B3 activation event)*
**Owns:** `apps/api/src/modules/{scheduler,occurrences,completions,sync}`, `apps/api/src/jobs/scheduler.ts`
- Frequency engine for every rule type in design doc "Frequency rules" (daily+window, weekly weekday, every-n-days from last completion, monthly by date, every-n-months, yearly/multi-year range with reminder at range start, on-condition, follow-up). Long tasks float from last completion.
- Rolling **14-day** generation job; idempotent (re-running never duplicates).
- Lifecycle transitions incl. Returned → Due, Overdue at 18:00 (config), ClosedWithReason.
- **Sync endpoints** (§6): pull with cursor, push with idempotent batched completions; device time vs server time skew flag; last-write-wins with overwritten record kept and a Sync conflict alert event.
- QR check on completion: payload signature valid, module matches occurrence, same site; placard override path.
- Geofence flag (off by default; 100 m; flags never blocks).
- Emits a `completion.synced` event that B5 consumes.
- **Done when:** one test per seed task for scheduling + completion (design doc "Catalogue-driven tests"); a completion with device time 17:50 synced next day is not Overdue.

### B5 — Rules, emergency bundles, load/mode, escalation, notifications  *(Wave 3; needs B4)*
**Owns:** `apps/api/src/modules/{rules,load,escalation,alerts,notifications}`, `apps/api/src/jobs/{escalation,whatsapp}.ts`
- Rules engine on `completion.synced`: seed reading rules (sludge > 50 cm, residual band, ΔP ≥ 1, swivel off target, grease "excess", unusual flow 3-day follow-up, UV, pumps). Rules are data, not code.
- Emergency playbooks: symptom → task bundle due today on affected / downstream / all-anaerobic modules + supervisor alert.
- Load log (flow meter, pump run-hours × rated flow, operator estimate) → operating mode with per-system thresholds.
- **Escalation ladder** Day 0 18:00 → WD1 → WD2 → WD3, additive, Sundays skipped, stops on completion/close; 30-day lead reminder for multi-year tasks. Uses an **injectable clock** so tests can run across a Sunday.
- Alerts table from the design doc incl. no-sync 3 days, placard override, outside geofence, sync conflict.
- Notification service: **Web Push (VAPID)** + **WhatsApp adapter** (Meta Cloud API or BSP; endpoint/credentials/templates are config), consent check, failure logged, in-app inbox is the record of truth.
- **Done when:** escalation timing test across a Sunday passes; each seed rule has a test; WhatsApp adapter swap needs no code change (fake ↔ real by config).

### B6 — Voice-notes, lab reports, dashboards API, exports  *(Wave 3; needs B4 media on completions)*
**Owns:** `apps/api/src/modules/{voice,reports,dashboards,exports}`, `apps/api/src/jobs/stt.ts`
- STT job: on voice-note upload → provider adapter (Bhashini / Google / Azure; India-region) → transcript in spoken language + English translation + confidence; "check the audio" when low; supervisor correction stored beside original + audited. 2-minute cap enforced server-side.
- Lab report repository: upload PDF/photo, source lab, sample date, period, sampling point, optional parameters; reporting-gap flag. Never scores or links to operator tasks.
- Dashboard read APIs: systems list (mode, last sync, 30-day compliance, open problems), system page (train, next due, last reading), escalation queue, inbox, review queue, jurisdiction roll-ups for Block/District/State.
- Data export (CSV) for Admin.
- **Done when:** a Kannada fake transcript flows to the inbox with English translation; dashboard queries respect jurisdiction scope (tested per role).

---

## 5. Frontend lanes (React PWA, `apps/web`)

All lanes: React + TypeScript + Vite, React Router, TanStack Query for online reads, i18next, Ember Studio tokens. Develop against MSW mocks until the matching backend lane merges.

### F1 — App shell, PWA, design system, auth  *(Wave 1)*
**Owns:** `src/ui/`, `src/app/` (router, layouts, role switch), `src/auth/`, `vite.config.ts`, manifest, icons, `src/i18n/` setup
- PWA: manifest, Workbox service worker (precache app shell; runtime cache for media), install prompt + iOS "Add to Home Screen" guide, update-available toast.
- **Ember Studio component set**: Button (sm/md/lg, primary/secondary/ghost/destructive), Card (incl. left stripe, selected), Input, NumberStepper, PickList, Chip, ProgressBar, Avatar stack, Tabs, Sidebar nav, Modal, Toast, StatusBadge, SyncStalenessBadge, EmptyState. Fonts self-hosted (offline) — Playfair Display, Source Sans 3, Fira Code.
- Layouts: operator = bottom tab bar (Today, Modules, Flag, Me) with 48px+ targets; all other roles = 256px sidebar per DESIGN.md; responsive on phone.
- OTP login screens, role-based routing, language switch (en/kn).
- **First slice others need:** tokens + Button/Card/Input + layouts + router.
- **Done when:** Lighthouse PWA installable on Chrome Android; install guide works on iOS Safari; component page renders every component in en and kn.

### F2 — Offline data layer and sync engine  *(Wave 1; headless, no screens)*
**Owns:** `src/offline/`, service-worker sync/push handlers
- Dexie schema mirroring the cache list in the design doc: assigned systems, module instances, 14 days of occurrences, catalogue text, media manifest; outbox for completions, photos, voice-notes, flags, load entries, availability.
- Sync engine (§6): pull with cursor, push outbox in order, upload media via presigned URLs with retry, idempotent client UUIDs, triggers on open / online / visibility / timer (+ Background Sync on Android).
- Media pre-cache from manifest into Cache Storage; `storage.persist()`; storage usage meter.
- Offline QR verification: Ed25519 signature check with the public key + cached module list.
- Hooks for features: `useToday()`, `useModule(id)`, `useOccurrence(id)`, `submitCompletion()`, `useSyncState()` (sent / saved on phone / last sync time).
- **Done when:** Vitest + fake-indexeddb tests cover: airplane mode 3 days → reconnect → nothing lost, device times preserved, no duplicates after a retry storm.

### F3 — Operator app  *(Wave 2; needs F1 first slice + F2 hooks)*
**Owns:** `src/features/operator/`
- **Today** list (overdue → due in window → later), **Modules** (reference picture, site photo, guide), **Me** (availability toggle, language, help, sync status).
- **QR scan**: live camera only (zxing / BarcodeDetector), wrong-module message ("This is ABR-1 — this task is for SET-1"), other-site refusal, "Can't scan" → photo + override request.
- **Task card flow**, one decision per screen: safety gate (PPE ticks + preconditions + safety picture) → steps (picture, audio, short text, Where/Why on tap) → readings (pick-lists, steppers, plausible ranges) → photo(s) via in-app camera with time + GPS stamp, before/after when flagged, compressed to ~300 KB → optional voice-note ≤ 2 min → submit with instant rule message.
- **Flag a problem** (module → symptom → photo → voice-note), disposal log, load entry (per system method), Help.
- **Done when:** Playwright on a mobile viewport completes the GT daily inspection end-to-end offline; no `<input type=file>` exists under `features/operator`.

### F4 — Admin and Engineer console  *(Wave 2; needs F1)*
**Owns:** `src/features/admin/`
- Catalogue editor (module types, tasks, steps, readings, rules) with Engineer propose / Admin approve; media library with per-language captions.
- System onboarding wizard: path → LGD location picker → capacity → **train builder** (drag to order, counts, sub-assets) → per-instance parameters → catalogue binding → people, placards (print PDF), geofence, hand-over + support period.
- Users and roles, PIN reset, WhatsApp templates and consent, languages, global defaults.
- Audit trail viewer with filters; data export.
- **Done when:** a new greywater system can be onboarded in the UI end-to-end against mocks, and later against B3.

### F5 — Supervisor and higher tiers  *(Wave 3; needs F1, B6 contracts)*
**Owns:** `src/features/supervisor/`, `src/features/oversight/`
- Supervisor: systems list, system page (module train drawn inlet → outlet with site photos, next due, last reading), escalation queue (close with reason, reassign), inbox (audio player + transcript + English + correct transcript, reply, resolve), review (photo beside reference picture; accept / return), overrides (placard, alert dismissal, reschedule — each with reason), walk-through mode on phone (scan-to-bind placards, baseline photos, activate), lab report upload.
- Block / ULB, District, State: same views filtered to jurisdiction, roll-ups, State audit trail.
- CDD Engineer: technical alerts view, per-system parameter tuning, lab report review; read-only banner after support period.
- **Done when:** each role's home screen renders from mocks with correct scope; review → return reopens the task as Due on the operator side (after integration).

---

## 6. Cross-cutting specs (Lead writes these into contracts in Phase 0)

**Sync protocol**
- `GET /sync/pull?cursor=` → `{ systems, moduleInstances, occurrences(next 14d), catalogue, mediaManifest, config, cursor }`, deltas only after the first pull.
- `POST /sync/push` → `{ deviceId, items: [{ clientId(uuid), kind, deviceTime, payload }] }` → per-item `accepted | duplicate | rejected(reason)`. Idempotent on `clientId`.
- Media: `POST /media/presign` → upload directly to object storage → reference `mediaId` in the completion. A completion may sync before its media; status "media pending" until uploaded.
- Completion time = device time; server stores both and flags skew > configurable minutes.

**QR payload**: `DWQR1.<siteCode>.<moduleInstanceId>.<ed25519-signature-base64url>`. Device verifies with the public key shipped in config; server re-verifies on sync.

**Time**: all times stored UTC; scheduling and 18:00 cut-off evaluated in the system's local time zone (IST); escalation uses working days with Sundays skipped (holiday calendar deferred).

**Config over code**: every value in design doc "Configurable defaults to seed" lives in `config_default` with per-system override; no thresholds hard-coded in rules or UI.

---

## 7. QA lane (one agent, from Wave 2 onward)
**Owns:** `e2e/`, test fixtures
- Turns design doc "Testing" into automated suites: catalogue-driven tests, network tests (Playwright offline mode, 3-day airplane), QR tests, geofence flag, transcription fakes, escalation timing with controllable clock across a Sunday, hand-over view-only switch.
- Device test checklist for manual runs: low-cost Android (2 GB RAM) Chrome, iPhone Safari installed PWA; storage after 7 days offline; push delivery on iOS installed vs not.

---

## 8. Phase 2 — Integration (gate G2)
1. Switch each frontend lane from MSW to the real API, lane by lane.
2. Run the core loop end-to-end on docker-compose: onboard → activate → occurrences → operator scan + complete offline → reconnect → rule fires → alert + WhatsApp (fake) → supervisor review → missed task escalates through Day 3.
**G2 passes when** that loop runs green in Playwright for one DEWATS and one greywater demo system.

## 9. Phase 3 — Hardening (→ UAT)
- Kannada strings, audio and captions from CDD; accessibility pass; performance on a 2 GB Android (first load, task card, camera); bundle size budget.
- Swap fakes for real STT and WhatsApp providers; Meta template approval must be done before the pilot.
- Deploy to the India-region host; backups; monitoring of job queues.
- UAT with CDD → pilot (2–3 systems, 6–8 weeks, design doc Stage 8).

---

## 10. Open questions for the user / CDD
1. Confirm backend stack D2 (Node + TypeScript), or name another.
2. Accept the iOS PWA limits in §0 (sync only while app is open; push only when installed)?
3. Hosting provider (India region) and who runs it.
4. DESIGN.md conflicts still open: pure white text on buttons vs "no pure white"; bold Playfair headings vs "two weights per screen".
5. Ember Studio's medium button is 40px; operator screens will use 48px. OK?
