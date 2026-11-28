# CodeNest progress

Updated 13 September 2026. Branch: `codex/private-learning`.

## Status: complete — 100%

The approved private collaborative learning revision is implemented, deployed
and live-verified. Google sign-in is published for external users with the
minimal OpenID, email and profile scopes.

## Verified release candidate

- Production Vite build and Cloudflare dry run passed. The release binds only to
  the new `codenest-private` D1 database; the old guest database is absent from
  the release configuration.
- Six Chrome browser journeys passed in 6.4 minutes: encrypted accounts and
  profiles, MFA/recovery/session revocation, unsupported AI, ten reviewed
  missions, private progress, a real five-minute deadline, frozen submissions,
  role and chat-author spoof resistance, three-member simultaneous editing,
  severed-WebSocket reconnect, key rotation, vault recovery and three-file
  Python imports.
- The isolated Python runner passed 52/52 checks. User code cannot access the
  application origin, network, WebSockets or app storage; loop, output and
  message limits terminate abusive runs; a fresh runner recovers afterward.
- Six focused crypto and model-download tests passed. D1 inspection confirmed
  encrypted personal fields and password verifiers for the synthetic accounts.
- Qwen2.5-Coder 1.5B loaded from its completed 880,931,516-byte cache with zero
  model requests. It generated a task, CodeNest validated the reference in
  isolated Python, froze a submission, produced feedback out of 10, and reused
  the cache without downloading again. It also restored automatically after a
  full reload and returned both editors to an editable Practice Mode.
- Google OAuth is configured with only OpenID, email and profile. The owner test
  account completed the real Google consent flow and reached encrypted vault
  onboarding. The OAuth app now shows `In production`; production secrets are
  stored in Cloudflare, outside Git and D1.
- Production dependency audit reports zero known vulnerabilities.

## Live deployment

- URL: https://codenest-pilot.mwaqarsaghir.workers.dev
- Cloudflare version: `d5b9c3b0-d79e-4bf2-94fa-edd661199d05`
- Live home, privacy and health requests returned 200. HSTS, CSP, frame denial,
  no-sniff and referrer protections are active.
- Live Google OAuth reached encrypted-vault onboarding. The first production D1
  account profile is encrypted; a query found zero plaintext email matches.

## Release complete

The Google OAuth app was published on 13 September 2026. The public pilot now
accepts external Google accounts. Google shows no sensitive or restricted
scopes; its console still displays the standard lifetime user-cap meter, which
does not apply to the basic scopes requested by CodeNest.

## Reliability repair — 13 September 2026

The post-release audit reproduced and repaired the editor lock after returning
from Learning Mode. Live practice files can now change while the encrypted
submission snapshot remains immutable for its report. The Local AI choice is
remembered across rooms and tabs, cached files restore automatically, partial
downloads have a clear resume state, and long generation or review work can be
stopped without deleting completed model files. See
[docs/RELIABILITY-AUDIT.md](docs/RELIABILITY-AUDIT.md) for the defect list and
verification record.

Eleven further AI lifecycle/report tests cover stop/timeout recovery, cancelled cache
restoration, room changes during inference, stale worker results and GPU loss.
API responses and OAuth redirects now repeat the HTTPS transport protections.
The final reliability release is deployed and live-verified. Public app/editor
assets match the tested build byte for byte. JSON and OAuth transport headers,
unauthenticated access rejection, and cross-origin rejection passed. The real
browser reaches the encrypted-vault gate. The six multi-user browser journeys
ran against the local release with synthetic accounts; the existing user vault
was not unlocked during the public smoke check.

## Product boundaries

The pilot supports three active learners and three Python files per room. Local
AI requires WebGPU shader-f16, about 881 MB download, roughly 1.63 GB GPU memory
plus overhead and around 1.2 GB browser storage. Reviewed missions and hints work
without AI. AI reports are learning feedback, not certified grades. Firefox could
not launch on this Windows installation, so current browser evidence is Chrome.

The service remains on Cloudflare's Free plan with $0 additional spending. Free
quota exhaustion returns errors and never authorizes a paid upgrade.
