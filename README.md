# Sync E-Card

Node.js/PostgreSQL digital business cards, subscription payments, NFC orders, and administration.

- [Current deployment status](docs/deployment-status.md)
- [Application architecture and module boundaries](docs/architecture.md)
- [Prioritized launch readiness checklist](docs/launch-readiness.md)
- [cPanel deployment for test.syncecard.com](docs/cpanel-deployment.md)
- [Alternative VPS deployment](docs/namecheap-vps-deployment.md)
- [LKR revenue reporting](docs/revenue-reporting.md)
- [Card-owner inbox, appointments and email delivery](docs/owner-lead-workflows.md)

Local development: install dependencies with `npm ci` and `npm --prefix backend ci`, configure `backend/.env` using `.env.example`, and run `npm --prefix backend start`. Open `http://localhost:5000/`. VS Code Live Server on ports 5500/5501 is also supported while the backend is running.

Before deploying, run `npm test` against a local disposable database. On the deployment host, run `npm run check:production -- --smtp` with the intended production environment. This verifies configuration, migration state, required business settings, receipt storage permissions and SMTP connectivity; it does not send email or prove inbox delivery. Startup refuses invalid runtime configuration and unwritable receipt storage. Complete the launch checklist and verify the live HTTPS journeys before opening production traffic.

Run `npm test` for isolated database and regression checks, `npm run check:deployment` for read-only smoke checks, and `npm run check:browser` for public desktop/mobile checks using an installed Microsoft Edge browser. The database tests create and remove disposable schemas; do not use production credentials for tests.

Build a private-data-free release archive on Windows with `powershell -File deploy/build-release.ps1`. For the current hosting target, follow the cPanel guide. The release includes the root `app.js` entry point and dependency manifest for cPanel's Run NPM Install action.

## Two-step verification

All card users, company administrators and super administrators must use an authenticator app. On first sign-in, scan the QR code (or enter the setup key), verify a six-digit code, and save the ten single-use recovery codes. Later sign-ins accept an authenticator code or a recovery code after the password. Registration no longer creates a signed-in session; password resets do not remove MFA. Existing password-only sessions must sign in again after deployment.

Before starting the updated server, run `npm run db:migrate` to apply migration 088 and set `MFA_ENCRYPTION_KEY` in `backend/.env` or the hosting environment. Generate the key once with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Store it securely, back it up separately from the database, and use the same key on every application instance. Replacing or losing it makes existing MFA secrets unreadable. Production configuration checks reject a missing or malformed key.

MFA challenges expire after five minutes. Five incorrect codes lock verification for 15 minutes; starting a new sign-in does not reset this limit. Setup secrets are encrypted with AES-256-GCM, recovery codes and challenge tokens are stored as hashes, and successful codes cannot be replayed. Keep the server clock synchronized. Users who lose their authenticator should sign in with a saved recovery code; this release has no self-service authenticator replacement or recovery-code regeneration. Losing both requires an operator-assisted identity verification process; a password reset alone cannot bypass MFA.

Run `node tests/mfa.test.js` against a local disposable PostgreSQL database for MFA regression checks, or add `--browser` for the first-sign-in browser journey in Microsoft Edge. The tests use an isolated schema and do not enroll real accounts.
