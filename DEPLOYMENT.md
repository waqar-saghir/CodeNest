# CodeNest private pilot deployment

Additional service spending: **$0**. Do not enable a paid plan, billing trial,
paid API, purchased domain, or automatic upgrade.

## Current state

The private revision is deployed at
https://codenest-pilot.mwaqarsaghir.workers.dev, version
d5b9c3b0-d79e-4bf2-94fa-edd661199d05. Live checks passed for HTTPS/security
headers, the privacy page, health/release metadata, the Google redirect and real
Google sign-in. The external Google OAuth app
is published and shows `In production`.

Cloudflare account: ac9de0d62f86d7e346694d28ac27bd5a. Free plan confirmed in the
dashboard on 13 September 2026. Wrangler account/Workers/D1 authorization works.
Missing unrelated OAuth scopes are intentional; do not broaden them.

A separate Free D1 database, **codenest-private**, was created on 12 September:
c1242f84-089a-4332-954b-a569e10a1662, APAC. Its private account schema is applied.
The earlier codenest-pilot database is retained for the old release; do not
import its plaintext guest records into the private database.

Local development uses the new private database binding. Existing local fixtures
from the earlier guest binding must be recreated with the local-only seed script;
the old database identifier is intentionally absent from the release config.

## Architecture

Workers Static Assets serve React/Vite. Worker routes verify accounts and room
membership. Hibernating SQLite Durable Objects store readable Yjs snapshots,
chat, tasks and reports. The server enforces three members, host controls,
revision checks and deadlines. HTTPS protects data in transit; the service can
read workspace content.

D1 stores encrypted email/profile/password verifiers and readable individual
progress. Unique email/provider indexes are keyed HMACs. Password verification
uses Argon2id in a dedicated Durable Object (19 MiB, two iterations, one lane),
outside the Free Worker's 10 ms CPU budget. Secrets stay outside D1.

Python uses packaged Pyodide 0.26.4 (~14 MB), an opaque iframe and worker, with no
app storage or network access. Qwen2.5-Coder 1.5B runs locally using WebLLM:
880,931,516 bytes, ~1.63 GB GPU memory plus overhead, shader-f16 WebGPU, ~1.2 GB
storage. Model assets are pinned and verified; saved 8 MiB portions resume after
interruptions. No model request is made before download consent.

## Google sign-in and secrets

Google project: codenest-508407. CodeNest is registered with an external audience,
the account owner's support/contact email, public application/privacy links and
the approved Google API Services User Data Policy. The app was published on 13
September 2026 and Google shows its status as `In production`. The Web OAuth
client is enabled and its credentials are stored only in ignored local/Cloudflare
secret stores. No billing is enabled.

Configure a Web application OAuth client for these callbacks:

- https://codenest-pilot.mwaqarsaghir.workers.dev/api/v2/auth/google/callback
- http://localhost:8787/api/v2/auth/google/callback

Only openid, email and profile scopes are configured; Google shows no sensitive
or restricted scopes. The displayed lifetime 100-user meter applies to OAuth
requests with unapproved sensitive or restricted scopes, which CodeNest does not
request. New pilot accounts must use a Google-authoritative Gmail or Workspace
address. The account owner completed the real local OAuth flow. Public privacy URL:
https://codenest-pilot.mwaqarsaghir.workers.dev/privacy.

Required Worker secrets: DATA_ENCRYPTION_KEY, IDENTITY_INDEX_KEY,
GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Use independent random 256-bit
production encryption/index keys; do not reuse .dev.vars keys. Keep a secure
backup outside the database. Lost server keys make encrypted account fields
inaccessible. Never print secrets, commit them, or change keys on a populated
database without a migration plan.

## Release gate

1. Build the final source, run source/browser/runner checks, and finish
   actual AI generation, reference validation, frozen evaluation and cache reuse.
2. Verify Google onboarding and email/password signup and login.
3. Back up D1, inspect that the account is Free, then apply migration 0003. This
   migration intentionally deletes old room memberships and progress.
4. Record current source fingerprint and actual outcomes in the ignored
   deployment-evidence.local.json. The named checks in scripts/deploy-guard.mjs
   are mandatory; never mark an incomplete check passed.
5. Configure production secrets, then use npm run deploy. The guard checks the
   matching account, $0 spending, fingerprint and test evidence.
6. Record the returned Worker version and verify the live HTTPS experience:
   account creation, three real learner sessions, reconnects, permissions,
    workspace persistence, Python, unsupported AI and security headers.

The older guest tests/load scripts are historical. Current browser tests are
tests/e2e/private.spec.mjs and tests/e2e/private-security.spec.mjs; the deadline
case uses an actual five-minute timer. Run the first journey before helpers that
use the synthetic test accounts. Keep test-results/ out of Git.

## Free allocations

Checked against Cloudflare documentation on 13 September 2026:

| Service | Free allocation |
| --- | --- |
| Workers | 100,000 dynamic requests/day; 10 ms CPU/invocation; 128 MB memory |
| Static assets | Unlimited free asset requests; 20,000 files/version; 25 MiB/file |
| SQLite Durable Objects | 100,000 metered requests/day; 13,000 GB-seconds/day; 5 million rows read/day; 100,000 rows written/day; 5 GB account storage |
| D1 | 5 million rows read/day; 100,000 rows written/day; 5 GB account storage; 500 MB/database; 10 databases |
| D1 Time Travel | Seven days |

[Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[static assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/),
[DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/),
[DO limits](https://developers.cloudflare.com/durable-objects/platform/limits/),
[D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and
[D1 limits](https://developers.cloudflare.com/d1/platform/limits/).

These quotas are shared with other account projects. Limit exhaustion causes
errors while the account remains Free; it does not authorize an upgrade.
Incoming WebSocket messages are metered at 20:1 and outgoing messages are free.
SQLite DO key/value pairs and SQL rows support up to 2 MB; the app keeps room
snapshots below 1.8 million JSON characters. Large records can consume multiple
storage rows/pages, so request caps are not a guarantee against quota exhaustion.

Application caps: 1,000 accounts total; 100 new accounts/day; 1,000 auth
attempts/day; 30/IP/hour and 10/email/15 minutes; 2,000 rooms total, 40/day and
10/account/day; 40 saved room memberships/account; 15,000 shared saves/day,
3,000 chat sends/day, 5,000 progress saves/day and 300/account/hour.
Each room has three active and at most 12 historical members, three fixed
Python files, 50 chat messages and one current challenge/submission/report.
Files are limited to 12,000 code characters each; Python runs at most 30,000
combined characters, and the small tutor reviews up to 6,000 combined.

## Recovery and limitations

Before changing an existing schema, export D1 privately and record its Time
Travel bookmark. Test restore into separate local storage, never overwrite real
learner data as a rehearsal. D1 export does not include Durable Object rooms or
Worker secrets. Migration 0003 intentionally resets old workspace data; there is
no recovery path for the removed client-side encrypted room format.

The guest release and private release use different D1 databases. A rollback
must use the matching recorded code, bindings and secrets; it is not a database
rollback. Do not reconnect guest routes to private account tables.

Chrome has current local test evidence. Firefox could not launch on this
Windows installation and is not verified. Local AI can be slow, unsupported or
incorrect; passing a generated reference's own checks does not prove a task is
correct. Browser practice grades can be manipulated and are not certified.
There is no self-service account deletion or comprehensive server-side room
restore interface yet. Browser/device compromise remains outside what browser
encryption and timeouts can guarantee. See PROGRESS.md for current test status.
