# Working on Taskmon

Taskmon is a standalone Cloudflare Workers application with a plain JavaScript frontend and D1 storage. Read README.md and docs/SETUP.md before making changes. For PC or NAS execution, also read docs/LOCAL_INSTALL.md.

## Repository map

- public/ contains browser modules, CSS, HTML, translations and a local favicon.
- src/worker.js handles routing, sessions and user management.
- src/boards.js handles board authorization and task mutations.
- src/collaboration.js handles comments and board activity.
- src/mfa.js handles TOTP, recovery codes and encrypted authenticator storage.
- migrations/ contains ordered SQL migrations applied by Wrangler.
- scripts/ contains setup, build and private SQL-user tooling.
- compose.local.yaml runs the private local runtime on PCs or NAS devices with Docker. It binds the host port to loopback.
- tests/ uses node:test and node:sqlite.

The public path is /taskmon/. Preserve it unless the user explicitly requests a coordinated routing change. Public assets and API requests must retain the origin guard in src/worker.js.

## Local workflow

Use Node.js 24 or newer. Run npm ci, npm run setup, npm run db:local and npm run dev for local work. User provisioning is documented in docs/SETUP.md.

Run npm test for API, permission, migration or task-behavior changes. Run npm run build for asset or packaging changes. Inspect the diff and run git diff --check before committing. For UI behavior, verify the normal entry point with synthetic local data.

## Boundaries and secrets

Work only in this repository. Local checks are authorized by an ordinary implementation request. Production deployments, remote database changes and pushes require authorization from the user. An instruction to commit alone does not authorize a push.

Never read, print, commit or send .dev.vars, .env, .taskmon-private/, .wrangler/, database exports, production logs, cookies, recovery codes or secret values. Generated user SQL contains private account data even though passwords are hashed.

Use wrangler.example.jsonc to document configuration. wrangler.jsonc is a local, ignored operational file. Do not copy a maintainer's account ID, database ID, origin, email or file paths into examples. Use example.com and synthetic users.

Do not weaken MFA, login challenges, origin enforcement, CSP, session flags, request limits or board authorization to make a test pass.

## Data and access rules

Application administration and board membership are separate. Every task operation must respect board membership. Personal boards remain private to their owner. Readers may comment but cannot edit task content. Preserve optimistic version checks and handle conflicts without discarding the user's draft.

Preserve compatibility with existing D1 data. Add a new numbered migration when needed. Never rewrite a released migration, reset a remote database or import fixtures into production. Document migration and secret requirements before deployment.

Reuse the shared normalization and authorization logic. Preserve task IDs, subtask IDs, assignments and rich-text data. Keep SQL parameterized and render user content through existing escape/formatting helpers.

## Interface and translations

Translate fixed UI labels through public/i18n.js and the German and French dictionaries. Spanish strings are the source keys. Do not translate user-authored board names, sections, tasks, subtasks, comments or names.

New controls must work with existing reader/editor permissions, task autosave and mobile layout. Keep generated output in .deploy-assets/ untracked. Build third-party browser assets from the pinned npm packages.

## Delivery

Summarize behavior, tests and remaining limitations. Identify any production migration or secret configuration the operator must perform. Commit only scoped, reviewed files. Never push or deploy when the user has reserved those steps for themselves.
