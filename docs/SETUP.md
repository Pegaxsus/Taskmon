# Set up Taskmon

This guide covers a fresh local installation and a separate production installation on your own Cloudflare account. Commands run from the repository root and work in PowerShell, Bash or a comparable terminal.

## Requirements

- Node.js 24 or newer and npm.
- Git to clone the repository.
- A Cloudflare account for production, with access to Workers, D1 and Turnstile.
- An HTTPS origin for production. You can use your Worker's assigned workers.dev hostname or your own domain.

The app is served at `/taskmon/`. Configure an origin such as `https://your-worker.your-subdomain.workers.dev`, without a path or trailing slash.

## Start locally

For OS-specific PC instructions, Docker on a NAS, persistence and SSH access, read [LOCAL_INSTALL.md](LOCAL_INSTALL.md). The steps below are the shorter native-PC workflow.

### 1. Install and initialize

```sh
npm ci
npm run setup
npm run db:local
```

The setup command creates two Git-ignored files if they do not already exist.

| File | Purpose |
| --- | --- |
| `wrangler.jsonc` | Your editable production configuration, copied from the example |
| `.dev.vars` | A fresh MFA encryption key for your local environment |

Running setup again preserves both existing files. It does not create users or contact a production database. The committed `wrangler.local.jsonc` uses a placeholder database identifier for local development.

### 2. Create your first user

```sh
npm run setup:sql
```

Enter your name, email, application role and a password of 12–256 characters. Password entry is hidden. Use `admin` for your first user.

The assistant prints the path to `.taskmon-private/user-<generated-id>.sql`. The file contains your email, name and a salted password hash. Treat it as private account data.

Apply this file using the exact generated filename.

```sh
npx wrangler d1 execute DB --local --config wrangler.local.jsonc --file ".taskmon-private/user-YOUR-GENERATED-ID.sql"
```

Database triggers create the personal board and general-board membership automatically. Do not edit the schema to add these records yourself.

### 3. Open the app

```sh
npm run dev
```

Visit `http://localhost:8787/taskmon/`. The root URL also redirects there.

The first application administrator can create additional users from **Team and access**. Those users must change their temporary password at the next sign-in. Board permissions are managed separately in board settings.

### Local login failures and Turnstile

The IP rate limiter is available through Wrangler's local binding. After five failed password attempts for an email address, the app requires Turnstile. The local setup does not supply Turnstile credentials, so further attempts return a temporary verification error until the 15-minute window expires.

For an isolated development database you can clear these attempt counters with the following local-only command.

```sh
npx wrangler d1 execute DB --local --config wrangler.local.jsonc --command "DELETE FROM login_attempts;"
```

A correctly configured local MFA key allows you to test authenticator enrollment and recovery codes. Keep that key if you want to retain access to enrolled local accounts.

## Deploy to Cloudflare

### 1. Authenticate and create a database

```sh
npx wrangler login
npx wrangler d1 create taskmon
```

Choose a different database name if your account already has one with that name. Copy the new database ID into your local `wrangler.jsonc`.

Set these values in that file.

- `name` to your chosen Worker name.
- `d1_databases[0].database_name` and `database_id` to your new database.
- `vars.TASKMON_ORIGIN` to the exact HTTPS origin you will use.
- `ratelimits[0].namespace_id` to a numeric namespace unique to this rate limiter in your account.

Keep `DB`, `ASSETS` and `TASKMON_LOGIN_LIMIT` as the binding names. Keep `migrations_dir` pointing to `migrations`. The production configuration must not contain `TASKMON_LOCAL=true`.

Your production config is ignored by Git. The committed example contains placeholders and is safe to share.

### 2. Apply the production schema

```sh
npm run db:remote
```

Check that all pending migrations succeed. This command targets the remote D1 configured in `wrangler.jsonc`. Do not point it at another application's database.

### 3. Create your production administrator

Run the SQL assistant again and create a dedicated production account with a new password.

```sh
npm run setup:sql
npx wrangler d1 execute DB --remote --file ".taskmon-private/user-YOUR-GENERATED-ID.sql"
```

Choose the production file just generated. Do not import test accounts or a local database export into production.

The HTTP bootstrap endpoint stays disabled when `BOOTSTRAP_TOKEN` is absent. The SQL workflow requires no bootstrap token.

### 4. Set up Turnstile

Create a **Managed** widget in Cloudflare Turnstile and authorize the hostname in `TASKMON_ORIGIN`. Enter only the hostname in Hostname Management, without HTTPS or a path. Pre-clearance is not required.

Store the widget's site key and secret using Wrangler's prompts.

```sh
npx wrangler secret put TASKMON_TURNSTILE_SITE_KEY
npx wrangler secret put TASKMON_TURNSTILE_SECRET
```

The site key is sent to the browser when a challenge is required. The Turnstile secret remains on the Worker.

Taskmon validates the challenge result, hostname and action `taskmon_login`. Configure this before allowing production sign-ins to avoid blocking users after repeated failed attempts.

### 5. Generate a production MFA encryption key

Generate a unique 32-byte key and pass it directly to the Worker secret command.

```sh
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))" | npx wrangler secret put TASKMON_MFA_KEY
```

Store a protected backup of the production key through your normal secret-management process. Losing or replacing it prevents decryption of existing authenticator secrets. A routine update must preserve the key.

Authenticator enrollment remains optional for each account. Recovery codes are shown once and consumed once.

### 6. Check and publish

```sh
npm test
npm run build
npm run check:deploy
npm run deploy
```

If you use a custom domain, configure it for the Worker in Cloudflare and make sure it matches `TASKMON_ORIGIN`. Wrangler's assigned workers.dev hostname can also be the canonical origin.

Open `https://YOUR-HOST/taskmon/` and sign in with your production administrator. Confirm that you can create a task, change its section, sign out and sign back in.

The configured origin is enforced for Taskmon. Alternative entry-page hosts redirect to it. API calls and assets on an unapproved host return 404. Missing or invalid production origin configuration returns 503.

## Useful commands

| Command | Result |
| --- | --- |
| `npm run setup` | Initialize ignored config and a local MFA key |
| `npm run dev` | Start the local Worker and app |
| `npm run build` | Prepare deployable public assets |
| `npm test` | Run local automated tests |
| `npm run db:local` | Apply pending migrations locally |
| `npm run db:remote` | Apply pending migrations to your configured remote D1 |
| `npm run setup:sql` | Generate a private SQL user record |
| `npm run deploy` | Check configuration and publish your Worker |

Read [UPGRADING.md](UPGRADING.md) before updating an existing installation.

## Cloudflare references

- [Worker assets and bindings](https://developers.cloudflare.com/workers/static-assets/binding/)
- [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/)
- [D1 commands](https://developers.cloudflare.com/workers/wrangler/commands/d1/)
- [Turnstile widget setup](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/)
