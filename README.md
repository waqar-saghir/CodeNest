# CodeNest — private collaborative Python learning

CodeNest is a React application for learning Python alone or with two friends.
It has Google or email/password accounts, shared rooms with one Python file,
ten reviewed beginner missions, individual progress, and an optional coding
tutor that runs on the learner's device. Room content is stored as readable data
in Cloudflare; it is protected in transit by HTTPS, not end-to-end encryption.

**Release status:** the private revision is deployed at
https://codenest-pilot.mwaqarsaghir.workers.dev (Cloudflare version
`d5b9c3b0-d79e-4bf2-94fa-edd661199d05`) with public Google account onboarding.
See [PROGRESS.md](PROGRESS.md) for the completed verification record.

## Product flow

```mermaid
flowchart TD
  A[Sign in / create account] --> C[Create or join a room]
  C --> D[Local AI setup and device requirements]
  D -->|Skip AI| E[Practice workspace]
  D -->|Consent / download or reuse cache| F[Local tutor ready]
  F --> E
  E --> G[Shared Python editor and isolated Python]
  G --> H[Ten reviewed missions and private checks]
  E -->|Start Learning Mode| I{Local tutor available?}
  I -->|No| D
  I -->|Yes| J[Host chooses topic, level and time]
  J --> K[Generate task and test its reference solution]
  K --> L[Host starts shared timer]
  L --> M[All members edit and run]
  M -->|Host submits or time expires| N[Freeze exact saved files]
  N --> O[Local Python checks and AI feedback /10]
  O --> H
```

## Run locally

Use Node 22 or newer and Chrome or Edge with WebGPU for optional local AI.

```sh
npm ci
node scripts/setup-local-secrets.mjs
npm run dev
```

Google sign-in requires OAuth configuration; email/password signup works without
it. Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in ignored .dev.vars,
with a callback of
http://localhost:8787/api/v2/auth/google/callback. Never commit credentials.
For isolated development tests, `node scripts/seed-private-tests.mjs` prepares
four synthetic local accounts; it cannot seed production and adds no test login
endpoint. Fixtures stay in ignored test-results/.

## Verify

With the local Worker running on port 8787:

```sh
npm run check
node --test tests/security.test.mjs
node --experimental-vm-modules --test tests/ai-lifecycle.mjs
npx playwright test tests/e2e/private.spec.mjs --project=chromium
npx playwright test tests/e2e/private-security.spec.mjs --project=chromium
node scripts/runner-harness.mjs
# In another terminal:
node scripts/validate-runner.mjs --chrome
```

The browser journeys use synthetic test accounts and require no workspace recovery keys.
The deadline test uses a real five-minute timer. Repeated suites share the local
emulator's normal 30-login-attempts/IP/hour limit; allow it to expire or reset
only the stopped local emulator's synthetic test authentication state. Do not
weaken production limits to run tests. Legacy guest UI tests and load
scripts apply only to the previous release.

`node scripts/validate-private-ai.mjs` tests the consented 881 MB model download,
generation, evaluation and reuse in a dedicated persistent test browser profile.
Keep that profile to retain downloaded files. Do not reseed synthetic accounts
mid-run. The final local run verified generation, isolated reference checks,
frozen evaluation, editable Practice Mode, automatic reload, and cache reuse
with zero model requests. The browser-wide setup choice prevents repeated setup
prompts in other rooms and tabs.

## Privacy and limits

- Passwords use Argon2id; the verifier, email and profile are encrypted in D1.
  A keyed index enforces email uniqueness. Optional two-step verification has
  recovery codes.
- Room code, challenges, reports and progress are readable by the
  CodeNest service and stored in Cloudflare. HTTPS protects network traffic.
  Invitations restrict room access; member IDs, roles, timestamps and deadlines
  remain operational data.
- A room holds three active members and one shared file: main.py. Everyone can
  edit/run; the host controls invitations and challenges.
- Python executes in an opaque iframe and worker with network and app-storage
  access blocked. Runs have time/output limits; no remote package installation.
- Qwen2.5-Coder 0.5B requires 289,982,567 download bytes, around 945 MB GPU memory
  plus overhead, WebGPU shader-f16 and roughly 420 MB storage. Downloads resume
  saved portions and verify pinned hashes. Cache removal or a different browser
  or device requires downloading again. There is no paid AI fallback.
- Generated Learning Mode requires a working local tutor. Reviewed missions and
  hints do not. Local evaluation supports 6,000 code characters in the shared
  file and is practice feedback, not a certified or tamper-proof grade.

See [docs/PRIVATE-LEARNING.md](docs/PRIVATE-LEARNING.md) for trust boundaries,
[docs/RELIABILITY-AUDIT.md](docs/RELIABILITY-AUDIT.md) for the resolved defect
record, and
[DEPLOYMENT.md](DEPLOYMENT.md) for release instructions and $0 service limits.
Migration `0003_remove_workspace_vault.sql` resets old rooms and progress because
their former client-side keys were removed. Accounts remain intact. The Worker
clears old Durable Object room records in batches after deployment.

Change client/src/private/theme.css and reusable private UI components for
future visual changes. The Express/MongoDB/Gemini and guest implementations are
retained as history and are not the private release's entry point.
