# Security and deployment notes

Taskmon stores account and task data in the operator's D1 database. Each deployment needs its own configuration and secrets.

## Included controls

- Salted PBKDF2 password hashes and HttpOnly, SameSite session cookies.
- Secure cookies and HTTPS requirements outside explicit local development.
- Server-side board authorization, including personal-board ownership.
- Version checks for concurrent task and comment edits.
- Parameterized SQL, escaped user content and a restrictive Content Security Policy.
- Login rate limiting and Turnstile checks after repeated password failures.
- Optional TOTP-based MFA with encrypted authenticator secrets, replay checks and one-time recovery codes.
- A configured canonical origin and rejection of API access through alternate hosts.

These controls do not replace operational review. This public extraction has not undergone an independent security audit.

## Operating an installation

Keep dependencies current, review Cloudflare access to Workers and D1, protect database exports and preserve a protected backup of the MFA encryption key. Restrict application-administrator accounts to people who need account-management access.

Session expiration is currently absolute at seven days. The application does not implement a separate inactivity timeout. Team changes are polled in the background.

Never commit .dev.vars, .env, wrangler.jsonc, .wrangler/, .taskmon-private/ or database dumps. A generated user SQL file contains private account information and a password hash. Remove private task content and identifiers from issue reports and screenshots.

Use a separate local database for tests. Configure Turnstile, HTTPS and the canonical origin before opening production access.

## Reporting a vulnerability

Use the repository's private vulnerability reporting feature if available. If it is unavailable, open an issue asking for a private reporting channel, without including exploit details, credentials or user data.

Never post a working secret or a production database export in a public issue.
