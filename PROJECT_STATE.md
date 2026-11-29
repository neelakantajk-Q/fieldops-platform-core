# FieldOps — Project State & Continuity Log

> **READ THIS FILE FIRST.** It is the single source of truth for the deployed
> architecture, the decisions we made, the live state, and where to resume.
> Update the **Change Log** and **Resume Point** on every change. Do not rely on
> remembering a previous session or on re-reading `git diff`.

Last updated: **2026-11-30**

| 2026-11-28 | CAPA/TFR/CQA phase 1: added schema, external hook, API actions, job-card TFR, book-style CAPA action UI; build + node check OK. | `backend/pb_migrations/1700000180_capa_tfr_cqa_external.js`, `backend/pb_hooks/api_capa.pb.js`, `backend/pb_hooks/api_capa_external.pb.js`, `web-client/src/pages/Capa.jsx`, `web-client/src/pages/Jobs.jsx`, `web-client/src/components/JobDetail.jsx` | uncommitted | `node --check` OK; `npm run build` OK |
| 2026-11-28 | CAPA phase 2: added public external CAPA route/page, external response submit docs, CQA 8D/5 Why/2H save action, warranty approve/reject actions; web build OK. | `web-client/src/App.jsx`, `web-client/src/pages/ExternalCapa.jsx`, `backend/pb_hooks/api_capa_external.pb.js`, `web-client/src/pages/Capa.jsx` | uncommitted | `npm run build` OK; `node --check` OK |
| 2026-11-28 | CAPA phase 2 shipped: commit `706a900`, Render deploy `dep-dc5hi1qjnfac73d8285g` live; post-deploy health/login/CAPA list OK (3 CAPAs). | `backend/pb_migrations/1700000180_capa_tfr_cqa_external.js`, `backend/pb_hooks/api_capa.pb.js`, `backend/pb_hooks/api_capa_external.pb.js`, `web-client/src/App.jsx`, `web-client/src/pages/ExternalCapa.jsx`, `web-client/src/pages/Capa.jsx`, `web-client/src/pages/Jobs.jsx`, `web-client/src/components/JobDetail.jsx` | `706a900` | live |
| 2026-11-28 | Added a clearly labeled demo job card `JC-DEMO-CAPA-001` and relinked `CAPA-26-DEMO-EXT`, 8D, warranty claim and 5 custody events to it; deployed `cc6a3f0` as `dep-dc5i1bs9v7es73alhit0`; verified sample CAPA job code, demo job card, 5 custody links and external open. | `backend/pb_migrations/1700000182_demo_capa_job_card.js` | `cc6a3f0` | live |
| 2026-11-28 | Refreshed Android bundled portal assets to live bundle `index-Y9l1G9Tx.js` and rebuilt `FieldOps-v2.2.0-debug.apk`. | `app/android/app/src/main/assets/portal`, `FieldOps-v2.2.0-debug.apk` | `f709ad8` | Gradle `assembleDebug` OK |
| 2026-11-29 | Short numbering applied: complaint `C{YY}{INITIALS}{NNNN}`, job card `J{YY}{INITIALS}{NNNN}` (both first+last initials), CAPA number = complaint number; demo job/CAPA relabeled to `J26TE0001` / `C26TE0001`; deployed `4d90205` as `dep-dc5s8ccipgvc73auv0fg` and verified live. | `backend/pb_hooks/record_defaults.pb.js`, `backend/pb_hooks/record_defaults_job_cards.pb.js`, `backend/pb_hooks/record_defaults_complaints.pb.js`, `backend/pb_hooks/capa_autocreate.pb.js`, `backend/pb_hooks/api_capa.pb.js`, `backend/pb_migrations/1700000183_short_numbering_capa_from_complaint.js`, `web-client/src/lib/utils.js`, `SCHEMA_MAPPING.md` | `4d90205` | live |
| 2026-11-29 | Any HTTP 401 outside login now clears the saved session and dispatches `fieldops:session-ended`; `App.jsx` listens and renders Login instead of leaving a stale shell with a "Sign in again" toast. Deployed `3c26c22` as `dep-dc5sl9d6e07s73c00gbg`; live JS `index-BBF6N8Ti.js`; Android portal rebuilt. | `web-client/src/lib/pb.js`, `web-client/src/api.js`, `web-client/src/App.jsx`, `app/android/app/src/main/assets/portal`, `FieldOps-v2.2.0-debug.apk` | `3c26c22` | live |
| 2026-11-29 | Diagnosed missing 28 Nov attendance: live attendance, Drive backup and all collections have no rows after 26 Nov; APK used correct Render URL and showed native success. Root cause: `entrypoint.sh` restored the stale Drive snapshot on every boot/deploy, overwriting recent punches. Changed restore to run only when local `data.db` is missing (or `FORCE_DRIVE_RESTORE=1`). | `backend/entrypoint.sh`, `PROJECT_STATE.md` | `0bd82b6` | live `dep-dc5tan4ipgvc73b2lkl0`; health 200; assets unchanged; 33 attendance rows preserved |
| 2026-11-29 | Job-card detail panel now sticks while scrolling the job list; detail card scrolls internally on desktop and becomes static on narrow screens. | `web-client/src/pages/Jobs.jsx`, `web-client/src/styles.css` | `0ead487` | live `dep-dc5u73k9v7es73c1nhlg`; build OK |
| 2026-11-29 | Merged Team/Live Map into one Teams tab with an in-page Teams/Maps toggle; added map Edit mode with clickable hub markers, editable hub details, hub in-charge editor and bulk people transfer/assign. Added guarded `/api/fieldops/hub-update`. | `backend/pb_hooks/api_fieldops.pb.js`, `web-client/src/lib/pb.js`, `web-client/src/pages/TeamsWorkspace.jsx`, `web-client/src/pages/Map.jsx`, `web-client/src/pages/Team.jsx`, `web-client/src/components/MapHubEditor.jsx`, `web-client/src/nav.js`, `web-client/src/App.jsx`, `web-client/src/mobile/tree.js`, `web-client/src/mobile/util.js`, `web-client/src/styles.css`, APK portal/APK | `0ead487` | live `dep-dc5u73k9v7es73c1nhlg`; health 200; bundle strings verified; hub-update guard 401/404 OK |
| 2026-11-29 | Post-deploy checks: APK contains `index-6YkdlUbw.css` + `index-Cw7T3RJd.js`; `alert-broadcast` reassignment payload accepted with `applied=0`/`notified=0` on invalid IDs; continuity updated. | `PROJECT_STATE.md` | pending | APK zip index verified; live smoke OK |
| 2026-11-29 | Fixed job search to filter instantly across job code, complaint, vehicle/VIN, client, technician, notes, checklist, parts, root cause and hub; wired missing `tfr-submit` adapter; repaired `RepairCreate` toast wiring; required complete manager fields before repair/TFR; persisted edited client/vehicle/user/hub/root cause/resolution notes; added backend validation and duplicate-TFR guard. | `web-client/src/pages/Jobs.jsx`, `web-client/src/lib/pb.js`, `web-client/src/components/JobDetail.jsx`, `web-client/src/pages/Repairs.jsx`, `backend/pb_hooks/api_capa.pb.js`, `backend/pb_hooks/api_asset_flow.pb.js`, APK portal/APK | `27b44b6` | live `dep-dc5uir17lnhs73ddi72g`; health 200; bundle strings verified; TFR/repair 400 validation messages verified; `assembleDebug` OK |
| 2026-11-29 | ERP Masters phase 1: dealer/location/vehicle/device CRUD APIs, global custom-column and option-list APIs, OSM/Google geocoding fallback, dealer pins on Masters + Live Map, XLSX template/mapping/dry-run/apply/report flow, demo dealers/locations/vehicles/devices, and removal of frontend Google Maps key config. | `backend/pb_hooks/api_masters.pb.js`, `backend/pb_migrations/1700000190_masters_erp.js`, `backend/pb_migrations/1700000191_masters_demo_data.js`, `web-client/src/pages/Masters.jsx`, `web-client/src/pages/Map.jsx`, `web-client/src/lib/pb.js`, `web-client/src/pages/Admin.jsx`, `web-client/src/nav.js`, `web-client/src/mobile/tree.js`, `web-client/package.json` | `69cbe8c` | live `dep-dc5vbnmc6qcc73aisnp0`; `npm run build` OK (`index-C4uSgMDg.js`, `xlsx-Cznzrv2E.js`) |
| 2026-11-29 | ERP Masters e2e fixes: serialize master rows through PocketBase schema fields so derived dealer/location/vehicle names survive JSON, and reject duplicate VINs when creating vehicles without an id. Restored demo vehicle `DEMO-EV-001` after the earlier failed guard mutated its plate. | `backend/pb_hooks/api_masters.pb.js` | `7619746`, `7a515cd` | live `dep-dc5vgbt6e07s73c9p1eg`; e2e 24/24 pass; health/login/assets/CRUD/geocode/import/report verified |
| 2026-11-29 | Browser smoke on live app: admin login, Masters nav, all 8 tabs render, and Dealer map shows 9 pins with B2B/B2C/BOTH/inactive colours, primary/branch symbols, legend and popup. | `PROJECT_STATE.md` | `a659253` | live `dep-dc5vgbt6e07s73c9p1eg`; headless Chrome 20/20 checks pass; no uncaught page exceptions |
| 2026-11-29 | Repair asset chain phase 1: added schema/hooks for buffer/original serial ledger, hashed challenge/handoff OTP, public complaint QR tokens/form, 48h overdue and daily digest; added web `AssetChain` + `PublicComplaint`; wired native Android hidden-SMS repair OTP dialog; refreshed bundled portal and installed APK on `7d34f6121222`. | `backend/pb_migrations/1700000200_repair_asset_chain.js`, `backend/pb_hooks/api_repair_chain.pb.js`, `backend/pb_hooks/repair_asset_overdue.pb.js`, `web-client/src/pages/AssetChain.jsx`, `web-client/src/pages/PublicComplaint.jsx`, `web-client/src/App.jsx`, `web-client/src/nav.js`, `web-client/src/styles.css`, `web-client/package.json`, Android `Api.kt`/`MainActivity.kt`/`activity_main.xml`, portal assets | `1c7d9a7` | `node --check` OK; web build `index-Bfs-gwHX.js` + `index-BKpsdrzk.css`; `assembleDebug` OK; `adb install -r` OK; `PortalActivity` resumed; native repair OTP screens verified via adb; final APK copied to `FieldOps-v2.2.0-debug.apk`; no FATAL logs; deployed `c0b9894` as `dep-dc65h0ijnfac73do29og` |
| 2026-11-29 | Job status model fixed: canonical `Open/InProgress/OnHold/Completed/Cancelled` with derived `Delayed`; added explicit hold `decision` fields/backfill, corrected approve/reject/resume semantics and hold queues, added desktop + mobile status/hold actions, enabled mobile Repairs/CAPA/Asset Custody with stage actions and corrected filters. | `backend/pb_migrations/1700000210_job_hold_decisions.js`, `web-client/src/lib/pb.js`, `web-client/src/pages/Jobs.jsx`, `web-client/src/components/JobDetail.jsx`, `web-client/src/pages/Pending.jsx`, `web-client/src/mobile/Actions.jsx`, `web-client/src/mobile/ModuleScreen.jsx`, `web-client/src/mobile/MobileShell.jsx`, `web-client/src/mobile/RecordDetail.jsx`, `web-client/src/mobile/tree.js`, `web-client/src/mobile/mobile.css`, `SCHEMA_MAPPING.md`, portal assets | uncommitted | `node --check` OK; web build `index-DYOGm-fo.js` + `index-Dj6sk6As.css`; `assembleDebug` OK; `adb install -r` OK; PortalActivity focused with no FATAL logs; migration not run/deployed |
---

## 0. TL;DR — current snapshot

| Item | Value |
|---|---|
| Canonical app (UI + API) | **Render** — https://fieldops-pb.onrender.com |
| Render service | `fieldops-pb` · id `srv-dc1h5n2jnfac738ov5f0` |
| Render repo / branch | `github.com/neelakantajk-Q/fieldops-platform-core` / `main` |
| Render `autoDeploy` flag | `yes` but **GitHub pushes do NOT trigger deploys** (see §4) |
| Live deploy | `dep-dc67h356e07s73d2gt70` @ `f30138f` — **live** 2026-11-29 (sliding sessions + heartbeat) |
| Live asset hash | `assets/index-CtcU5Qd_.css` + `assets/index-CjuSOhEY.js` |
| Source HEAD | `main` continuity docs after `f30138f`; live app code `f30138f` |
| PocketBase version | 0.22.32 |
| GitHub Pages | **Retired** (workflow still present; only `main` may deploy) |
| PocketBase Cloud (`wzc6…pwz5`) | **Retired** (`paused`, health 502) |
| Data persistence | Render free disk is ephemeral → Google Drive backup/restore + keep-alive pinger |
| Repo visibility | **PUBLIC** — never commit secrets to this file or the repo |

Render API key + service id live **outside the repo** in
`C:\Users\Ashok\Desktop\open_code\open_code\workspace\ccc.txt`
(`rnd_…` key and `tea-…` scope id). Do **not** copy the key into the repo.

---

## 1. Architecture (decided 2026-11-26)

Render runs **one** Docker web service from `render.yaml` + `backend/Dockerfile.render`:

1. Stage 1 builds the React web client with `VITE_SAME_ORIGIN_API=true`.
2. Stage 2 runs PocketBase 0.22.32 and copies the build into `/pb/pb_public`.

One public URL, no CORS:

- `/`   → React web app
- `/api/` → PocketBase REST + `fieldops` routes
- `/_/` → PocketBase admin panel

`backend/entrypoint.sh` on boot:

1. Uses the existing local `pb_data/data.db` when present; restores the latest
   Google Drive backup only when local data is missing (or
   `FORCE_DRIVE_RESTORE=1`).
2. Applies `pb_migrations` (idempotent).
3. Ensures the superuser from `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD`.
4. Serves PocketBase.

Android points at the same Render URL. Backend source of truth is
`backend/pb_hooks/*.pb.js` + `backend/pb_migrations/*.js`.

**Deploy rule:** feature work on a branch → commit → fast-forward `main` → push →
trigger the Render deploy through the API. Only `main` should reach production.

---

## 2. Product logic (decided)

- **Roles / scopes:** `Platform` (99) → `Administrator` (4, ALL) → `Moderator`
  (3, REGION) → `Supervisor` (2, HUB) → `Technician` (1, SELF).
- **Org hierarchy:** **Zone → Region → Hub → Supervisor → Technician.**
  A zone is the `regions.zone` text field (migration `1700000130_region_zone`).
- **Admin-only operations:**
  - Map regions to zones: `POST /api/fieldops/region-zone`
  - Broadcast an alert to a zone / region / hub:
    `POST /api/fieldops/alert-broadcast`
- **Performance page:** "Hub Performance", "Your Performance", "Hub TAT".
  TAT is computed from `job_cards.gross_tat_minutes` / `tat_minutes` for
  `CLOSED` jobs, grouped by hub and by engineer.
- **Demo logins (seeded):** `admin` / `admin`, `mod` / `1`,
  `user1` / `password`.
- **API rules:** demo-open collections remain for the pilot. Production must
  replace them with scope-aware rules (see `HANDOFF.md` §W5).

---

## 3. Decision log (append-only)

| Date | Decision | Rationale |
|---|---|---|
| 2026-11-26 | **Render is the single canonical host.** GitHub Pages and PocketBase Cloud are retired. | One URL for UI + API, no CORS, one deploy target. PB Cloud trial expired/paused. |
| 2026-11-26 | **Data durability = Google Drive backup/restore + free keep-alive pinger.** | Render free disk is ephemeral; Drive backup code already exists and needs no card. |
| 2026-11-26 | **Deploy = push `main`, then trigger Render via API.** | Render's GitHub auto-deploy has not fired since 2026-11-23; we drive it explicitly until the webhook is fixed. |
| 2026-11-26 | **Finish and ship Zone + broadcast + TAT work.** | Already partially implemented; complete and deploy. |
| 2026-11-11 | IST (`ist_date`, +05:30) for reports; raw timestamps UTC. | Reporting day boundaries. |
| 2026-11-11 | Breach = radius + 100 m buffer; punch validation uses strict radius. | User requirement + hysteresis. |
| 2026-11-11 | PocketBase pinned **0.22.32**; hooks use 0.22 JSVM idioms. | Do not move to 0.23+ without porting hooks. |
| 2026-11-11 | Keep legacy login contract (SHA-256 hash + deviceUUID + single-device session). | Android client parity. |

---

## 4. Render deployment — findings & fix

**Finding (2026-11-26):** the service is `autoDeploy: yes`, branch `main`, but the
deploy history contains **only `api` and `manual` triggers — no GitHub-triggered
deploys**. The last auto-triggered deploy was `2418593` (2026-11-23); commits
`515e1b0`…`9d8c2b9` never reached Render. On 2026-11-26 we shipped `061a82b`
with an **API-triggered** deploy (`dep-dc43cph7lnhs73f9mhog`, live). The
`b4eaafd` zone-backfill fix still needs one more API deploy.

**Implication:** pushing to GitHub alone is not enough. Trigger a deploy through
the Render REST API after pushing. (Long-term fix: reconnect the GitHub webhook /
confirm the Render integration has access to the repo.)

**Render REST quick reference** (key from workspace `ccc.txt`, not committed):

```powershell
$key = "<RENDER_API_KEY>"           # rnd_…
$h   = @{ Authorization = "Bearer $key" }
$id  = "srv-dc1h5n2jnfac738ov5f0"

# list services / deploys
Invoke-RestMethod "https://api.render.com/v1/services?limit=50" -Headers $h
Invoke-RestMethod "https://api.render.com/v1/services/$id/deploys?limit=20" -Headers $h

# trigger a deploy (after pushing main)
$body = @{ clearCache = "do_not_clear" } | ConvertTo-Json
Invoke-RestMethod "https://api.render.com/v1/services/$id/deploys" -Method Post -Headers $h -ContentType 'application/json' -Body $body
```

First request after idle can take ~60 s (free instance wake-up). Allow timeouts
of at least 60–90 s when checking the live site.

---

## 5. Data durability & keep-alive

Environment variables expected on the Render service:

| Variable | Purpose |
|---|---|
| `PB_ADMIN_EMAIL`, `PB_ADMIN_PASSWORD` | superuser created/updated on boot |
| `BACKUP_WEBAPP_URL` | Google Apps Script Web App that stores/returns the snapshot |
| `BACKUP_WEBAPP_TOKEN` | shared secret for the Web App |
| `BACKUP_CRON` | backup cadence (default `*/5 * * * *`) |

`backend/pb_hooks/api_drive_backup.pb.js` uploads a full `pb_data` snapshot while
the service is awake; `entrypoint.sh` restores it only when local `data.db` is
missing (or `FORCE_DRIVE_RESTORE=1`). Data written in the last ~5 minutes before
an instance recycle can still be lost. Do not restore on every redeploy: that
overwrites newer punches with an older Drive snapshot.

Keep-alive: point a free pinger (cron-job.org / UptimeRobot) at
`https://fieldops-pb.onrender.com/api/fieldops/health` every 5–10 minutes.

---

## 6. Deploy runbook

```powershell
# 0. from the repo root
# 1. build + syntax checks
cd web-client; $env:VITE_SAME_ORIGIN_API="true"; npm run build; cd ..
node --check backend/pb_hooks/api_fieldops.pb.js
node --check backend/pb_migrations/1700000130_region_zone.js
node --check backend/pb_migrations/1700000140_backfill_zones.js

# 2. commit on a feature branch, then fast-forward main
git add -A
git commit -m "<message>"
git push origin HEAD                    # feature branch
git push origin HEAD:main               # fast-forward main (it is an ancestor)

# 3. trigger Render + poll until live
$key = (Select-String <ccc.txt> -Pattern 'rnd_[A-Za-z0-9]+').Matches[0].Value
$h = @{ Authorization = "Bearer $key"; 'Content-Type' = 'application/json' }
Invoke-RestMethod "https://api.render.com/v1/services/srv-dc1h5n2jnfac738ov5f0/deploys" `
  -Method Post -Headers $h -Body '{"clearCache":"do_not_clear"}'
# GET /v1/services/<id>/deploys/<deployId> until status = live
```

Note: `regions.zone` backfill must query with a non-empty filter
(`"id != ''"`); an empty filter returns no rows on PB 0.22.

`git checkout main` / merge steps assume `main` is an ancestor of the feature
branch (it is when the branch was cut from `main`).

---

## 7. Open questions / risks

1. **Secrets in a public repo.** `KEYS_AND_ACCESS.md` is committed; the repo is
   public. Rotate/remove real credentials before production.
2. **Render GitHub auto-deploy is dead.** Fix the webhook or keep using the API
   trigger in §4.
3. **Demo-open API rules.** Scope enforcement is not yet enforced by PocketBase
   rules; hooks guard the new admin routes only.
4. **Drive backup env vars** — confirm they are set on Render, and confirm the
   Apps Script sink returns a snapshot.
5. **Pinger** — confirm an external keep-alive is configured.
6. **Real accounts vs demo logins** — decide before sharing the URL widely.
7. **Android** — default server URL should be the Render URL; confirm before a
   new APK release.

---

## 8. Change log (append-only)

| Date | Change | Files | Commit | Verified |
|---|---|---|---|---|
| 2026-11-26 | Session 1: mapped Render architecture; found stale live deploy (`2418593`) and dead GitHub auto-deploy; created continuity files. | `PROJECT_STATE.md`, `AGENTS.md` | `061a82b` | n/a |
| 2026-11-26 | Zone + broadcast + TAT: backend `region-zone` + `alert-broadcast`, `regions.zone` migration, directory zone, TAT analytics; web Zone tree + broadcast modal, Performance/Team/Home renames; `reports_to` on create; company-scoped region-zone. | `backend/pb_hooks/api_fieldops.pb.js`, `backend/pb_migrations/1700000130_region_zone.js`, `web-client/src/lib/pb.js`, `web-client/src/pages/Team.jsx`, `web-client/src/pages/Performance.jsx`, `web-client/src/mobile/Home.jsx`, `web-client/src/mobile/tree.js`, `web-client/src/nav.js` | `061a82b` | build OK; deploy live `dep-dc43cph7lnhs73f9mhog` |
| 2026-11-26 | Verified live: new assets (`index-BBadGAa4.css`, `index-COVdV1GU.js`), health 200, admin login, directory (12 users/4 regions), `region-zone` updated 4 (zones North/South/South/East), `alert-broadcast` empty-message 400. | — | `061a82b` | live |
| 2026-11-26 | Fixed zone backfill: 130 used an empty filter (0 rows); added idempotent 140 safety-net. `node --check` OK. | `backend/pb_migrations/1700000130_region_zone.js`, `backend/pb_migrations/1700000140_backfill_zones.js` | `b4eaafd` | syntax OK; deploy pending |
| 2026-11-26 | Shipped rich JobDetail + J26 complaint numbering + user First/Last names; live deploy `dep-dc4526bl550s73879kn0` @ `53b12d1`. | backend pb_hooks + pb.js + Jobs/Admin/JobDetail/mobile + migrations + portal assets | `53b12d1` | live |
| 2026-11-26 | Redeployed `b4eaafd` + docs (`eee51e5`). Verified health 200, admin login, zones persisted after restore (North; South-2=South; South-1=South; East), assets unchanged. | `PROJECT_STATE.md` | `eee51e5` | live `dep-dc4526bl550s73879kn0` |
| 2026-11-26 | Mobile tabs: Home first, Jobs, scan FAB, Explore replacing Alerts, Profile; rebuilt portal bundle (`index-CdyulsNI.js`) and installed fresh APK on `7d34f6121222`. | `web-client/src/mobile/MobileShell.jsx`, Android portal assets | `42f8d51` | build OK; APK installed; live `dep-dc477sgu01pc73f36mgg` |
| 2026-11-26 | Attendance/proof fixes: date-range `getAttendance`, 30-day mobile history, hub roster with attendance badges, proof-pending card → native checkout, mandatory photo checkout for pending auto rows, bubble day-pass toast/request flow with real GPS. | `web-client/src/lib/pb.js`, `web-client/src/mobile/tree.js`, `web-client/src/mobile/Home.jsx`, `PortalActivity.kt`, `CameraOcrActivity.kt`, `OverlayBubbleService.kt` | `42f8d51` | `npm run build` OK; `gradlew assembleDebug` OK; APK installed; live `dep-dc477sgu01pc73f36mgg` |
| 2026-11-26 | Made attendance history visible by default: mobile Attendance opens on `History 30d`; desktop Attendance has Today/7 days/30 days range selector. Rebuilt portal bundle (`index-IxRGVvck.js`) and installed fresh APK on `7d34f6121222`. | `web-client/src/mobile/tree.js`, `web-client/src/pages/Attendance.jsx`, Android portal assets | `4458721` | `npm run build` OK; `gradlew assembleDebug` OK; APK installed; live `dep-dc47kdtg1s2s73diic8g` |
| 2026-11-27 | Added a next-session memory trigger so a future session can resume today's attendance-history context from one word. | `PROJECT_STATE.md` | uncommitted | memory trigger below |
| 2026-11-27 | Dealer-visit SMS: GAS web app `sms` action (Twilio), backend `dealer-visits/issue-code` `sendSms`, Android manager mode `Send dealer verification SMS` wired. | `gas-drive/Code.js`, `backend/pb_hooks/api_fieldops.pb.js`, `app/android/.../Api.kt`, `MainActivity.kt` | uncommitted | `node --check` OK; `assembleDebug` OK; APK installed |]
| 2026-11-27 | Dealer-visit SMS v2: native Android SmsManager sends 6-digit code to dealer phone; backend `/api/fieldops/dealer-visits/verify` added (manager OTP check, marks code USED). | `app/android/.../AndroidManifest.xml`, `Api.kt`, `MainActivity.kt`, `backend/pb_hooks/api_fieldops.pb.js` | uncommitted | `assembleDebug` OK; APK installed |]
| 2026-11-27 | Full-module screen: added React error boundary in ScreenFrame so full module render errors show fallback instead of blank white screen. | `web-client/src/mobile/ScreenFrame.jsx` | uncommitted | `npm run build` OK; `assembleDebug` OK; APK installed |]
| 2026-11-27 | Job card full view: mapped snake_case job fields (checklist/parts_used/service_notes/root_cause/resolution_notes) in `joinStatus` so admin-entered job details render in JobDetail full view. | `web-client/src/lib/pb.js` | uncommitted | `npm run build` OK; `gradlew assembleDebug` OK; APK installed |
| 2026-11-28 | Repair workflow: added `POST /api/fieldops/repair/find-job` (resolve vehicle by vehicleId/VIN/plate + best-match open job by fault). Error boundary + job field mapping verified: `npm run build` OK; `gradlew assembleDebug` OK; APK installed. | `backend/pb_hooks/api_asset_flow.pb.js` | uncommitted | `node --check` OK; web build OK; assembleDebug OK; install OK |]
| 2026-11-27 | Repair workflow: activated job-card -> repair-order relationship (jobCardId create/list, JobDetail `New repair`). | `web-client/src/pages/Jobs.jsx`, `web-client/src/pages/Repairs.jsx`, `web-client/src/components/JobDetail.jsx`, `backend/pb_hooks/api_asset_flow.pb.js` | uncommitted | `npm run build` OK; `assembleDebug` OK; APK installed |]
| 2026-11-29 | ERP Masters phase 1: added migration `1700000190` (dealer/location/vehicle extra fields, `dealer_type`, `vehicle_devices`, `master_options`, `master_field_defs`, `master_import_profiles`, `geocode_cache`, seed options, VIN registry backfill) and `/api/fieldops/masters/*` + `/api/fieldops/master-import/*` hooks. Added idempotent `1700000191` demo data: 3 dealers (B2B/B2C/BOTH), 4 geocoded locations, 3 vehicles with warranty/VIN registry rows, 3 IoT devices, plus state/provider options. | `backend/pb_migrations/1700000190_masters_erp.js`, `backend/pb_migrations/1700000191_masters_demo_data.js`, `backend/pb_hooks/api_masters.pb.js` | uncommitted | `node --check` OK |
| 2026-11-29 | Masters UI: dealer/location/vehicle/IoT tabs, custom columns + option lists, dealer map colors/shapes with state filter, XLSX template/mapping/validate/apply/batches/report; adapter actions added; Live Map gained Dealers mode; nav labels renamed to `Masters`; frontend Google Maps key config removed. | `web-client/src/pages/Masters.jsx`, `web-client/src/pages/Map.jsx`, `web-client/src/lib/pb.js`, `web-client/src/pages/Admin.jsx`, `web-client/src/nav.js`, `web-client/src/mobile/tree.js`, `web-client/package.json`, `web-client/package-lock.json` | `69cbe8c` | `npm run build` OK; XLSX split into lazy chunk; live `dep-dc5vbnmc6qcc73aisnp0` |
| 2026-11-29 | Shipped ERP Masters phase 1 and demo data; first e2e run found two defects: derived dealer/location/vehicle display fields were absent from API JSON, and vehicle create with a duplicate VIN updated the existing row instead of returning 409. | `backend/pb_hooks/api_masters.pb.js`, `PROJECT_STATE.md` | `69cbe8c` | live `dep-dc5vbnmc6qcc73aisnp0`; e2e issues identified |
| 2026-11-29 | Fixed master row serialization by reading field names with `col.schema.fields()` and copying values into plain objects; fixed duplicate-VIN guard for creates; restored demo vehicle plate to `DEMO-EV-001`. Final e2e passed 24/24 checks. | `backend/pb_hooks/api_masters.pb.js`, `PROJECT_STATE.md` | `7619746`, `7a515cd` | live `dep-dc5vgbt6e07s73c9p1eg`; health 200; login/admin OK; asset hashes and all master/import actions verified |
| 2026-11-29 | Headless Chrome UI smoke on the live app: admin login, `#masters`, all 8 tabs (Dealers 7 rows, Locations 9, Vehicles 13, IoT devices 3, Columns/Options 5, XLSX import cards/batch table, Region/hub), Dealer map 9 pins with blue/green/purple/grey colours, ★/● symbols, four-item legend, working popup, no exceptions. | `PROJECT_STATE.md` | `a659253` | live `dep-dc5vgbt6e07s73c9p1eg`; 20/20 checks pass |
| 2026-11-29 | Repair asset chain phase 1 implemented locally: migration `1700000200`, `api_repair_chain.pb.js`, `repair_asset_overdue.pb.js`, web `AssetChain`/`PublicComplaint`, nav/routes/styles, `qrcode` dependency, Android `Api.kt` chain helpers and native hidden-SMS repair OTP dialog/button. Portal assets refreshed to `index-Bfs-gwHX.js` and APK installed on device `7d34f6121222`. | `backend/pb_migrations/1700000200_repair_asset_chain.js`, `backend/pb_hooks/api_repair_chain.pb.js`, `backend/pb_hooks/repair_asset_overdue.pb.js`, `web-client/src/pages/AssetChain.jsx`, `web-client/src/pages/PublicComplaint.jsx`, `web-client/src/App.jsx`, `web-client/src/nav.js`, `web-client/src/styles.css`, `web-client/package.json`, `web-client/package-lock.json`, `app/android/.../Api.kt`, `app/android/.../MainActivity.kt`, `app/android/.../activity_main.xml`, portal assets | uncommitted | `node --check` OK for 3 backend files; `$env:VITE_SAME_ORIGIN_API="true"; npm run build` OK; `.\gradlew assembleDebug` OK; `adb install -r` Success; app launch resumed `PortalActivity`; native `REPAIR HANDOFF OTP` dialog/dealer/handoff/input screens verified via adb; temporary test export reverted; final APK copied to `FieldOps-v2.2.0-debug.apk`; no FATAL/AndroidRuntime crash logs |
| 2026-11-29 | Job status/hold fix implemented locally: migration `1700000210` adds `decision`/`decided_at`/`decided_by`/`decision_note` and backfills holds; `pb.js` now maps canonical statuses, validates transitions, derives `Delayed`, resumes holds correctly and splits pending/on-hold/history queues; desktop Jobs/JobDetail/Pending and mobile Jobs/Pending/Repairs/CAPA/Custody gained status and stage actions. Mobile Repairs/CAPA/Custody `soon` flags removed; repair/CAPA filters aligned with desktop. | `backend/pb_migrations/1700000210_job_hold_decisions.js`, `web-client/src/lib/pb.js`, `web-client/src/pages/Jobs.jsx`, `web-client/src/components/JobDetail.jsx`, `web-client/src/pages/Pending.jsx`, `web-client/src/mobile/Actions.jsx`, `web-client/src/mobile/ModuleScreen.jsx`, `web-client/src/mobile/MobileShell.jsx`, `web-client/src/mobile/RecordDetail.jsx`, `web-client/src/mobile/tree.js`, `web-client/src/mobile/mobile.css`, `SCHEMA_MAPPING.md`, portal assets | `1c7d9a7` | `node --check` OK; `$env:VITE_SAME_ORIGIN_API="true"; npm run build` OK (`index-DYOGm-fo.js`, `index-Dj6sk6As.css`); `.\gradlew assembleDebug` OK; `adb install -r` Success on `7d34f6121222`; PortalActivity focused; no FATAL logs; deployed `c0b9894` as `dep-dc65h0ijnfac73do29og`; migrations 1700000200/1700000210 applied and live schema/list probes OK |
| 2026-11-29 | Pushed `1c7d9a7` + docs to `main`, triggered Render API deploy `dep-dc65h0ijnfac73do29og`, and verified live assets/health/login/directory zones/broadcast/repair-chain hooks. | `PROJECT_STATE.md` | `c0b9894` | live `dep-dc65h0ijnfac73do29og`; assets `index-Dj6sk6As.css` + `index-DYOGm-fo.js`; health OK; admin login role Administrator; directory 12 users/4 regions/4 zones; broadcast `notified=0 applied=0` on invalid hub; repair-chain `assets`/`movements`/`public-tokens` OK; digest `jobsOnHold=4 pendingRepairs=2`; public complaint invalid token 404; hold decision fields present on live records |
| 2026-11-30 | Fixed mobile full-module blank/error path (`PageHeader` children, direct-view `soon` gate, session propagation, Inventory latent errors), added workflow custom fields (CAPA/repair/custody/asset/movement) and dealer transaction drill-down (desktop modal + mobile Dealer Hub). | `backend/pb_migrations/1700000220_custom_fields_extended.js`, `backend/pb_hooks/api_capa.pb.js`, `backend/pb_hooks/api_asset_flow.pb.js`, `backend/pb_hooks/api_repair_chain.pb.js`, `backend/pb_hooks/api_dealer_transactions.pb.js`, `web-client/src/components.jsx`, `web-client/src/components/CustomFieldsForm.jsx`, `web-client/src/components/DealerDrilldownModal.jsx`, `web-client/src/mobile/DealerTransactions.jsx`, `web-client/src/mobile/MobileShell.jsx`, `web-client/src/mobile/ScreenFrame.jsx`, `web-client/src/mobile/tree.js`, `web-client/src/nav.js`, `web-client/src/pages/{Masters,Capa,Repairs,Custody,AssetChain,Inventory}.jsx`, `web-client/src/styles.css`, `web-client/src/mobile/mobile.css`, `SCHEMA_MAPPING.md` | `9ea85a9` | `node --check` OK for 5 backend files; web build OK (`index-CP294Nbm.js`, `index-CtcU5Qd_.css`); portal assets refreshed; `assembleDebug` OK; APK installed on `7d34f6121222`; headless Chrome 6/6 full-module routes render (`repairs`, `capa`, `custody`, `assetchain`, `inventory`, `dealers`) with no app error boundary; deployed `dep-dc670mk9v7es73ctpq70` |
| 2026-11-30 | Pushed `9ea85a9` to `main` and triggered Render deploy `dep-dc670mk9v7es73ctpq70`; live verification passed assets `index-CtcU5Qd_.css` + `index-CP294Nbm.js`, health, admin login, all five workflow `fields-list` entities, dealer-transactions `dealers`, custom-fields on CAPA/repair/custody records, and broadcast guard. | `PROJECT_STATE.md` | `9ea85a9` | live `dep-dc670mk9v7es73ctpq70`; `dealers` count 1; `repair_assets`/`repair_asset_movements` currently have no records so schema field presence inferred from migration success and empty record list; real-data drill-down smoke still pending |
| 2026-11-30 | Final continuity update: docs-only commit `dd8980a` pushed and deployed as `dep-dc6741ijnfac73dsou30`; live assets/health unchanged and OK. | `PROJECT_STATE.md` | `dd8980a` | live `dep-dc6741ijnfac73dsou30`; assets `index-CtcU5Qd_.css` + `index-CP294Nbm.js`; health OK |
| 2026-11-30 | Sliding sessions: added authenticated `/api/fieldops/session-status` (12h rolling expiry + 12h revival grace), 5-min web heartbeat with foreground ping, 5-min native Android foreground keep-alive service, and selective 401 expiry so domain errors like `OTP_INVALID` no longer force logout. | `backend/pb_hooks/api_fieldops.pb.js`, `web-client/src/lib/pb.js`, `web-client/src/App.jsx`, `app/android/app/src/main/java/com/fieldops/mobile/{Api.kt,Prefs.kt,FieldOpsApp.kt,LoginActivity.kt,BootReceiver.kt,Notify.kt,SessionKeepAliveService.kt}`, `app/android/app/src/main/AndroidManifest.xml`, portal assets, `SCHEMA_MAPPING.md` | `f30138f` | live `dep-dc67h356e07s73d2gt70`; `node --check` OK; web build `index-CjuSOhEY.js` + `index-CtcU5Qd_.css`; `assembleDebug` OK; APK installed on `7d34f6121222`; launch showed LoginActivity and no FATAL logs; live assets/health/login/session-status OK |

---

## 9. Resume point (next steps)

If the user's first message contains **`PUNCHHISTORY`**, read §10 first, then resume from step 1.

1. Log in on the device (`admin` / `admin`) and visually verify the new Home/Explore tab bar, Attendance `History 30d` default view, hub roster, proof-pending card and bubble day-pass toast flow.
2. ~~Commit/push and trigger a Render deploy.~~ **Done** (`4458721`, live `dep-dc47kdtg1s2s73diic8g`, bundle `index-IxRGVvck.js`).
3. Add `scripts/verify_live.ps1` (asset hash + health + admin login + directory).
4. Retire the GitHub Pages workflow; align `KEYS_AND_ACCESS.md`, `HANDOFF.md`, `NEXT_SESSION.md` to the Render-canonical setup.
5. Confirm the Drive backup env vars are set and a keep-alive pinger is active.
6. Real accounts vs demo logins: decide before sharing the URL widely.
7. Job-card full view: pending confirm JobDetail renders checklist/partsUsed/serviceNotes/rootCause/resolutionNotes (joinStatus mapping added locally; retest admin job edit -> open full view); then CAPA linkage (`capa_records.job_card_id -> job_cards.id`) and deploy + smoke test.
8. Repair workflow: activated job-card -> repair-order relationship (jobCardId accepted by repair create/list; JobDetail `New repair` wired). Next: map QEL Service HUB CSV repair rows to job cards (vehicle+fault) and deploy + smoke test.
9. Next: wire frontend/admin `repair/find-job` usage for QEL CSV mapping -> repair order (find-job now accepts QEL-style fault fields: `fault` / `issueDescription` / `defectDescription`); then deploy + smoke test; remaining: CAPA linkage (`capa_records.job_card_id -> job_cards.id`) and final deploy.
10. Next: finish public external CAPA route/page for token+code submissions, complete CQA 8D/5 Why/2H form and warranty decision UI, then deploy + smoke test.
11. Completed phase 2: public external CAPA route/page, external response documents, CQA 8D save, warranty approve/reject UI; shipped as commit `706a900`, Render deploy `dep-dc5hi1qjnfac73d8285g` live; post-deploy health/login/CAPA list OK.
12. Job-card blank-screen fix + demo data: `Jobs.jsx` now defines `selected`/`selectedId` and accepts `onNavigate`; migration `1700000181_capa_custody_sample_data.js` seeds `CAPA-26-DEMO-EXT`, external link `TOK-DEMO-CAPA-EXT-001` code `482913`, 8D, warranty claim `WC-26-DEMO-001`, and custody chain `SEED-CUST-DEMO-001..005`. Deployed as `e9e981b` / `dep-dc5hrkd6e07s73ar958g`; live smoke OK.
13. Dedicated linked sample: `1700000182_demo_capa_job_card.js` creates job card `JC-DEMO-CAPA-001` and relinks CAPA/8D/warranty/custody to it. Deployed as `cc6a3f0` / `dep-dc5i1bs9v7es73alhit0`; verified live. Android portal bundle refreshed to `index-Y9l1G9Tx.js`; `FieldOps-v2.2.0-debug.apk` rebuilt.
14. Short numbering: complaint `C{YY}{INITIALS}{NNNN}`, job card `J{YY}{INITIALS}{NNNN}` using first+last name initials (fallback short code), CAPA number = complaint number. Migration `1700000183_short_numbering_capa_from_complaint.js` relabels the demo job `J26TE0001` and CAPA/complaint `C26TE0001`. Deployed as `4d90205` / `dep-dc5s8ccipgvc73auv0fg`; live demo verified.
15. Session expiry now wipes local session on any non-login HTTP 401 and renders the Login page (`onSessionExpired` in `lib/pb.js` + `fieldops:session-ended` listener in `App.jsx`). Deployed as `3c26c22` / `dep-dc5sl9d6e07s73c00gbg`; APK rebuilt with `index-BBF6N8Ti.js`.
16. Missing 28 Nov attendance: live DB, Drive backup (`fieldops_latest.zip`) and all collections have no records after 26 Nov; user used APK on Render and saw native success. Fixed `entrypoint.sh` so deploys no longer restore stale Drive data over newer local data. Deployed as `0bd82b6` / `dep-dc5tan4ipgvc73b2lkl0`; next: take one fresh APK punch and confirm it survives a redeploy.
17. Job-card detail panel is sticky on desktop (`jobs-detail-sticky`, top 96px, internal scroll) and static below 1100px; shipped in `0ead487` / `dep-dc5u73k9v7es73c1nhlg`.
18. Teams/Maps workspace: single nav item `Teams` with a SegTabs toggle; map Edit mode opens hub detail/in-charge/people transfer editor. Shipped in `0ead487` / `dep-dc5u73k9v7es73c1nhlg`; reassignment API payload accepted. Still needs manual UI smoke test with admin: toggle views, click a hub, edit hub, save manager, transfer one person.
19. Job card search + TFR/repair: search now filters locally across all displayed fields; TFR adapter now calls `/api/fieldops/capa/tfr-submit`; repair/TFR buttons stay disabled until manager fields are complete. Shipped in `27b44b6` / `dep-dc5uir17lnhs73ddi72g`; backend validation messages verified. Still needs manual UI test: search by plate/client/notes, edit a job to fill all fields, then submit TFR and create a repair.
20. ERP Masters phase 1 is shipped live at `7a515cd` / `dep-dc5vgbt6e07s73c9p1eg`. Final API e2e passed 24/24: health, assets, admin login, dealer CRUD, derived fields, locations, vehicles, options, geocode route, duplicate-VIN 409, XLSX template → validate → apply → report → batches, and final demo plate. Verifiable demo data: dealers `DEMO-B2B-001`, `DEMO-B2C-001`, `DEMO-BOTH-001`, `DEMO-E2E-API-001`, `DEMO-E2E-XLSX-001`; locations `DEMO-LOC-B2B-P`, `DEMO-LOC-B2B-B`, `DEMO-LOC-B2C-P`, `DEMO-LOC-BOTH-P`; vehicles `DEMO-EV-001`..`003`; devices `IOT-DEMO-001`..`003`. Browser smoke also passed 20/20 in headless Chrome: all 8 tabs render, Dealer map has 9 pins with correct category colours, ★/● shapes, legend and popup, with no uncaught page exceptions.
21. Repair asset chain phase 1 is local/uncommitted and not deployed: `1700000200` migration + chain/public-token/digest hooks + web `AssetChain`/`PublicComplaint` + native hidden-SMS repair OTP are built and the APK is installed on `7d34f6121222`; PortalActivity resumed with no FATAL logs; native `REPAIR HANDOFF OTP` button, dealer list, handoff list and challenge input dialog were verified via adb; WebView text could not be read by uiautomator and screenshots were not visually inspected by the model. Next: commit/push + Render API deploy, run migration, smoke-test `assets/list`, `challenge` hash flow, `handoff`, `public-token`/`public/complaint`, digest, then manually tap the bundled portal `Repair Asset Chain` nav item on-device.
22. Job status/hold fix shipped in `1c7d9a7` / live `dep-dc65h0ijnfac73do29og`: migration `1700000210`, canonical status maps/validation, derived `Delayed`, corrected approve/reject/resume + hold queues, desktop + mobile status/hold actions, and enabled mobile Repairs/CAPA/Asset Custody with stage actions. Live decision fields verified; APK with bundle `index-DYOGm-fo.js` installed on `7d34f6121222`; no FATAL logs. Next: manually smoke-test status edits on desktop and mobile, Hold → Approve/Reject/Resume queues, and the three newly enabled mobile modules with real records.
23. Repair asset chain phase 1 also shipped in `1c7d9a7` / live `dep-dc65h0ijnfac73do29og`: migration `1700000200`, chain/public-token/digest hooks, web `AssetChain`/`PublicComplaint`, native hidden-SMS OTP dialog. Live assets/movements/public-token/digest hooks return success; invalid public token returns 404. Next: smoke-test `assets/list`, hashed challenge flow, `handoff`, `public-token`/`public/complaint` with real data, then manually tap the bundled portal `Repair Asset Chain` nav item on-device.
24. Latest work shipped in `9ea85a9` / live `dep-dc670mk9v7es73ctpq70`: mobile full-module fix, workflow custom fields, and dealer transaction drill-down. Build, APK, portal, headless render, live assets/health/login/API guards all passed. Next: define actual workflow custom-field options in Masters, create/assign a real repair-asset record, and manually smoke `#m/view/dealers` → transactions → detail → `View CAPA` plus full-module screens on-device.
25. Sliding-session work shipped in `f30138f` / live `dep-dc67h356e07s73d2gt70`: `session-status` heartbeat, web 5-min ping, native Android 5-min foreground keep-alive service, and selective 401 expiry. Live assets/health/admin login/session-status OK; bad token 401 OK; expiry did not advance in a 3s check because the endpoint only extends when within 30 min of the 12h ceiling. Next: log in on-device and confirm `Session keep-alive` service remains active, then soak-test after 30+ min and confirm `OTP_INVALID` no longer clears session.

**Demo data note:** the 4 live regions now have zones (North, South×2, East).

[**Dealer-visit SMS (2026-11-27):** manager sends dealer visit verification SMS from native app (mode `Send dealer verification SMS` -> issue code w/ `sendSms`). Pending: set GAS `SMS_SID`/`SMS_TOKEN`/`SMS_FROM`, real Twilio send, dealer-side code entry + verify UI.]


If a restore reverts them, migration 140 re-derives zones from region names.

---

## 10. Tomorrow's memory trigger

**Trigger word:** `PUNCHHISTORY`

When the user says `PUNCHHISTORY`, treat it as "resume today's attendance-history work":

- Canonical app: **Render** `https://fieldops-pb.onrender.com`; live deploy
  `dep-dc47kdtg1s2s73diic8g` @ `4458721`; assets `index-BBadGAa4.css` +
  `index-IxRGVvck.js` verified live.
- Most recent code: mobile Attendance opens on **`History 30d`**; desktop
  Attendance has **Today / 7 days / 30 days** range selector.
- Attendance data: 32 live records in the last 30 days; **0 for 2026-11-26**;
  latest rows are 2026-11-24, 2026-11-23 and 2026-11-21. No demo punches seeded.
- APK rebuilt/installed on device `7d34f6121222`; bundled portal asset is
  `assets/index-IxRGVvck.js`; strings `History 30d`, `30 days`,
  `Attendance history`, `dateFrom` verified in both live and APK bundles.
- Still pending: manual UI check with `admin` / `admin` → Explore → Attendance;
  confirm `History 30d` rows render, plus hub roster, proof-pending card and
  bubble day-pass flow.
- If history still appears missing, check route child/default tab and
  browser/WebView cache before changing code; code/data were verified present.
