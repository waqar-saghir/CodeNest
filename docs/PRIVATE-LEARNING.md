# CodeNest room and account boundaries

## Data and trust boundaries

- Account sign-in: Google OAuth or an email/password account. Passwords are verified with Argon2id; raw passwords are never stored. Email/profile and authentication metadata use the server's account-data encryption key.
- Rooms: authenticated members send readable room names, one shared Python file, challenges, submissions and reports through a Durable Object. The service can read and store this workspace content. HTTPS protects it in transit; it is not end-to-end encrypted.
- Invitations: the host creates a revocable random invite capability. Share the full link only with the intended team. Removing a member ends future room access but cannot erase copies they already viewed or downloaded.
- Progress: individual learning progress is readable data in D1 and is returned only to the signed-in account that owns it.
- Python: opaque iframe and dedicated worker, no app origin/storage/network access, bounded runtime and output. Three named `.py` files only; no arbitrary paths or remote package installation.
- AI: the optional tutor runs in the browser. Code used for local task generation and evaluation is not sent to a model API. Model feedback is practice advice, never a security decision or certified assessment.

## Reset of former encrypted workspaces

Migration `0003_remove_workspace_vault.sql` intentionally deletes saved progress and room memberships, removes vault columns, and records old room IDs for cleanup. The Worker clears those old Durable Object records in batches after deployment. Users start with empty rooms and progress; their accounts and sign-in methods remain.

## Free compute choice

Memory-hard password verification runs in a SQLite Durable Object, outside the Free Worker's 10 ms request allowance. Rate limits protect registration and login.

## Release gate

Before deployment, apply the D1 migration and verify account onboarding, room creation/join, three-user editing, reconnects, removal, session revocation, code isolation, reviewed curriculum, local AI and generated-task validation. This release deliberately resets prior encrypted workspace data.
