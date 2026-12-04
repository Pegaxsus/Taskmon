<div align="center">

# Taskmon

### A shared task board with room for personal work.

Drag tasks between sections, break them into subtasks, discuss progress and keep track of who changed what.

[![License MIT](https://img.shields.io/badge/license-MIT-0d426f.svg)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020.svg)](https://developers.cloudflare.com/workers/)
[![Database D1](https://img.shields.io/badge/database-D1%20SQLite-0d426f.svg)](https://developers.cloudflare.com/d1/)
[![Interface languages](https://img.shields.io/badge/interface-ES%20%C2%B7%20EN%20%C2%B7%20DE%20%C2%B7%20FR-0d426f.svg)](#make-it-your-workspace)

[Try it locally](#run-it-locally) · [PC & NAS installation](docs/LOCAL_INSTALL.md) · [Cloudflare deployment](docs/SETUP.md#deploy-to-cloudflare) · [Contributing](CONTRIBUTING.md) · [AI agent guide](AGENTS.md)

</div>

---

Taskmon is a self-hosted task manager for small teams. It brings a Kanban board, a mobile-friendly list view and a task editor together in a lightweight web application.

Each account has access to a general board and a private personal board. Teams can create additional shared boards, choose their own sections and invite existing users with board-level permissions. Your installation runs on your Cloudflare account, using Workers for the API and D1 for storage.

## From a task to a conversation

- **Move work naturally.** Drag cards between sections, rearrange them, or choose another section from the task editor. Drag the board background to navigate wide boards.
- **Add enough detail.** Write descriptions with bold, italic, underline and strikethrough formatting. Assign multiple people and set a priority and due date.
- **Break down the work.** Add subtasks, tick them off, edit their titles and drag them into a useful order.
- **Discuss in context.** Leave comments on a task, mark them as seen and follow the board activity history.
- **Follow team changes.** Background checks normally refresh changes about every three seconds while the app is visible. This uses polling.
- **Find what matters.** Search tasks, filter by assignee and sort by priority, creation date, due date or assignee. Longer sections offer a “Show more” control.
- **Share a snapshot.** Download a PNG of the current board view, including its summary, visible sections and a surrounding margin.

## Make it your workspace

Choose dark or light mode and switch the interface between **Spanish, English, German and French**. Task titles, descriptions, comments and custom section names retain the language in which they were written.

Give each board a name, icon and color. Reorder or hide boards for your own account, and return to your last workspace view when you reopen the app. Mobile screens use the list view automatically.

Language and workspace-view preferences are stored per account in the browser. Theme, board order and hidden-board preferences are stored in D1.

## Access that matches the team

| Role | What it controls |
| --- | --- |
| Application administrator | Creates and manages user accounts |
| Board administrator | Manages a board, its sections and member access |
| Board editor | Edits tasks and the board appearance |
| Board reader | Reads tasks and participates in comments |

Application administration and board permissions are separate. A personal board is private to its owner. New accounts are provisioned with their own personal board and access to the general board.

Taskmon includes optional authenticator-app MFA with recovery codes, password hashing, HttpOnly session cookies, API permission checks and login throttling. Production login challenges use Cloudflare Turnstile after repeated failed attempts. Read the [security notes](SECURITY.md) before operating a public installation.

## Screenshots

**Desktop board** — summary cards, board sections, task search and personal navigation in dark mode.

![Taskmon desktop board in dark mode with task summary and Kanban sections](docs/screenshots/board-dark.png)

| Task details | Mobile navigation |
| --- | --- |
| <img src="docs/screenshots/task-detail.png" width="720" alt="Task editor with rich-text controls, subtasks, assignees and section selection"> | <img src="docs/screenshots/mobile-navigation.png" width="260" alt="Taskmon mobile navigation with shared boards and personal tasks"> |
| Edit task content, manage subtasks and choose a section, priority or due date. | Switch boards and open your personal tasks from the mobile menu. |

Custom board, section and task text keeps its original language when the interface language changes.

## Run it locally

For complete Windows, Linux, macOS and NAS instructions, use the [PC and NAS installation guide](docs/LOCAL_INSTALL.md). It includes Docker Compose, persistence, backups and SSH access from another computer.

The local workflow uses Wrangler’s development runtime. The production deployment described below runs on Cloudflare.

You need **Node.js 24 or newer** and npm. The local environment uses Wrangler and a local SQLite-backed D1 database.

```sh
git clone https://github.com/Pegaxsus/Taskmon.git
cd Taskmon
npm ci
npm run setup
npm run db:local
npm run setup:sql
```

The last command asks for your own account details and generates a private SQL file. Choose `admin` for the first account, then import the file using the exact path printed by the assistant.

```sh
npx wrangler d1 execute DB --local --config wrangler.local.jsonc --file ".taskmon-private/user-YOUR-GENERATED-ID.sql"
npm run dev
```

Open **http://localhost:8787/taskmon/** and sign in with the account you just created. Local development works without a Cloudflare login.

The [setup guide](docs/SETUP.md) walks through every step, explains generated files and covers production deployment, Turnstile and MFA.

## Deploy your own installation

1. Create a D1 database in your Cloudflare account.
2. Configure your own Worker name, D1 database ID and HTTPS origin in the generated, Git-ignored `wrangler.jsonc`.
3. Apply the migrations and create your first production administrator.
4. Configure Turnstile and a unique MFA encryption key as Worker secrets.
5. Run the deployment checks and deploy.

Follow the complete [Cloudflare deployment instructions](docs/SETUP.md#deploy-to-cloudflare). This repository contains an example configuration, an empty schema and synthetic test fixtures. It supplies no operational account, password or production database.

A fresh install has no seeded accounts or tasks. Create your own administrator, then add your users. See the [published-data review](docs/DATA_REVIEW.md).

The default application path is **/taskmon/**. The standalone Worker redirects its root URL to this path.

## Inside the project

```text
public/       Browser interface, translations and styles
src/          Worker API, authentication and authorization
migrations/   Ordered D1 schema migrations
scripts/      Local setup, assets and user provisioning
tests/        Permissions, migrations and UI logic
docs/         Setup, maintenance and screenshot instructions
```

The frontend uses browser-native JavaScript modules. Wrangler bundles the Worker. The build copies only public assets and the PNG renderer into the deployment directory.

```sh
npm test
npm run build
```

For changes, start with [CONTRIBUTING.md](CONTRIBUTING.md). Coding assistants should read [AGENTS.md](AGENTS.md).

## License

Taskmon is available under the [MIT license](LICENSE), copyright © 2026 Pegaxsus. Dependency acknowledgments are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
