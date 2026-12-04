# Install on a PC or NAS

Taskmon can run on your own computer using Wrangler's local Workers runtime. Its D1 binding uses a persistent local SQLite database. No Cloudflare account, hosted database or deployment is required for this workflow.

This is the local development runtime, intended for private local use and testing. An independently hardened PC/NAS production server is not included in this release. The Cloudflare production workflow is documented separately in [SETUP.md](SETUP.md#deploy-to-cloudflare).

## Choose an installation

| Environment | Recommended route |
| --- | --- |
| Windows 11 PC | Native Node.js installation using PowerShell |
| macOS 13.5+ or supported Linux | Native Node.js installation using a terminal |
| 64-bit NAS with Docker and Compose | Container workflow below, accessed through an SSH tunnel |
| NAS without a compatible container runtime | Run Taskmon on a supported PC, or use Cloudflare |

Use Node.js 24 or newer. Wrangler's native runtime has OS and CPU requirements. Linux needs glibc 2.35 or newer. Prebuilt Linux runtimes exist for x86-64 and ARM64; older 32-bit NAS models are outside this guide. Check the [Wrangler requirements](https://developers.cloudflare.com/workers/wrangler/install-and-update/) and [workerd supported platforms](https://github.com/cloudflare/workerd#supported-platforms) for your device.

An internet connection is needed initially to download the project, npm dependencies and, for Docker, the base image. Local task storage stays on your device.

## Windows PC

### 1. Install the tools

Install Node.js 24 or newer and Git. Open PowerShell in a folder where you want to keep Taskmon, then run the following commands.

```powershell
git clone https://github.com/Pegaxsus/Taskmon.git
Set-Location Taskmon
npm.cmd ci
npm.cmd run setup
npm.cmd run db:local
```

Using `npm.cmd` avoids a PowerShell execution-policy restriction on npm's script wrapper.

### 2. Create your administrator

```powershell
npm.cmd run setup:sql
```

Enter your own name and email, choose `admin`, and set a new password. No administrator account or default password is supplied.

The assistant prints a generated filename. Use that exact filename in this command.

```powershell
npx.cmd wrangler d1 execute DB --local --config wrangler.local.jsonc --file ".taskmon-private/user-YOUR-GENERATED-ID.sql"
```

### 3. Start the application

```powershell
npm.cmd run dev -- --ip 127.0.0.1 --port 8787
```

Open **http://localhost:8787/taskmon/** in your browser. Keep the terminal open while using the app. Press Ctrl+C to stop it.

Sign in with the account you just created. Use **Team and access** to create additional users with temporary passwords. Each new user receives a personal board and access to the general board.

### 4. Start it again later

Open PowerShell in the same Taskmon folder and run the start command again. Existing data remains in `.wrangler/state/`. You do not need to recreate the database or import the administrator a second time.

If port 8787 is already in use, choose another port, for example `--port 8790`, and open `http://localhost:8790/taskmon/`.

## Linux or macOS PC

Install Node.js 24 or newer and Git, then run the following commands from a terminal.

```sh
git clone https://github.com/Pegaxsus/Taskmon.git
cd Taskmon
npm ci
npm run setup
npm run db:local
npm run setup:sql
```

Choose `admin` for the first user and import the generated SQL file.

```sh
npx wrangler d1 execute DB --local --config wrangler.local.jsonc --file ".taskmon-private/user-YOUR-GENERATED-ID.sql"
npm run dev -- --ip 127.0.0.1 --port 8787
```

Open **http://localhost:8787/taskmon/**. Restart with the same command and the same project folder to keep using your existing local database.

## NAS or PC with Docker Compose

This workflow runs the local runtime in a Debian-based Node.js container. The included `compose.local.yaml` publishes port 8787 only on the host's loopback interface. The NAS's LAN IP is not the application URL in this configuration.

The host needs Docker Engine, Docker Compose, a compatible 64-bit CPU, sufficient memory for Node.js and workerd, and SSH access for using the NAS from another computer. Prefer a current Docker release. On Docker releases older than 28, published localhost ports have a documented same-network exposure caveat. See [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/).

### 1. Put the repository on the NAS

Use SSH or your NAS's terminal to clone the repository into a dedicated private folder on a persistent volume.

```sh
git clone https://github.com/Pegaxsus/Taskmon.git
cd Taskmon
```

If Git is unavailable, download the repository ZIP from GitHub, extract it, then open a shell in the extracted folder. The folder should contain `compose.local.yaml`.

### 2. Initialize the container environment

Run all these commands from that folder on the Docker host.

```sh
docker compose -f compose.local.yaml run --rm taskmon npm ci
docker compose -f compose.local.yaml run --rm taskmon npm run setup
docker compose -f compose.local.yaml run --rm taskmon npm run db:local
docker compose -f compose.local.yaml run --rm taskmon npm run setup:sql
```

The account assistant is interactive, so use a terminal. Choose `admin` for the first account, then import the generated file with its exact name.

```sh
docker compose -f compose.local.yaml run --rm taskmon npx wrangler d1 execute DB --local --config wrangler.local.jsonc --file ".taskmon-private/user-YOUR-GENERATED-ID.sql"
```

Run `npm ci` through the container even if the host already has Node.js dependencies. The container uses its own named dependency volume so that Linux native binaries match the container's architecture.

### 3. Start the service

```sh
docker compose -f compose.local.yaml up -d taskmon
docker compose -f compose.local.yaml logs --tail 30 taskmon
```

Wait for Wrangler to report that it is listening on port 8787.

If Docker is on the PC whose browser you are using, open **http://localhost:8787/taskmon/**.

If Docker is on a NAS, use the SSH tunnel in the next step.

### 4. Open it from another computer

On your PC, open a terminal and connect to the NAS using your own SSH username and NAS address.

```sh
ssh -N -L 127.0.0.1:8787:127.0.0.1:8787 YOUR_NAS_USER@YOUR_NAS_ADDRESS
```

Keep that connection open and browse to **http://localhost:8787/taskmon/** on the PC. The SSH connection carries traffic to the NAS. This also preserves the localhost origin required by Taskmon's local mode.

If port 8787 is occupied on the PC, change only the first port.

```sh
ssh -N -L 127.0.0.1:8790:127.0.0.1:8787 YOUR_NAS_USER@YOUR_NAS_ADDRESS
```

Then use `http://localhost:8790/taskmon/`.

Use each person's own Taskmon account when multiple authorized people connect through their own tunnels. Access to SSH and access to Taskmon are separate.

Changing the URL to the NAS's raw LAN address will not work with the local origin restriction. Do not remove that restriction just to expose the development runtime. For a shared HTTPS deployment, follow the Cloudflare guide.

### 5. Stop or restart

```sh
docker compose -f compose.local.yaml stop taskmon
docker compose -f compose.local.yaml start taskmon
```

The app runs only while the host and its container runtime are available.

## Persistence and backups

| Local item | What it contains |
| --- | --- |
| `.wrangler/state/` | Your local database and runtime state |
| `.dev.vars` | Your local MFA encryption key and any locally configured secrets |
| `.taskmon-private/` | Privately generated user SQL records, if you keep them |
| `wrangler.jsonc` | Your ignored deployment configuration |
| Docker `taskmon_node_modules` volume | Installed dependencies that can be recreated with npm ci |

The container bind-mounts the checkout at `/workspace`, so database state and the local MFA key survive container replacement in that same folder. A completely new checkout starts without that state.

Stop Taskmon before making a filesystem backup of its state. Keep a protected backup of `.wrangler/state/` and `.dev.vars` together, outside the Git repository. Preserve the MFA key when restoring enrolled accounts. Do not publish these backups or grant guest access to the folder containing them.

NAS containers may create files owned by a different user than your normal NAS account. Manage the dedicated folder's permissions through your NAS's normal administration tools.

## Updates

On a native installation, stop the app, update the checkout, run `npm ci` and `npm run db:local`, then start it again.

With Docker, stop the service first, update the checkout, and run these commands before restarting.

```sh
docker compose -f compose.local.yaml run --rm taskmon npm ci
docker compose -f compose.local.yaml run --rm taskmon npm run db:local
docker compose -f compose.local.yaml up -d taskmon
```

Back up your state before updates. Do not rerun administrator provisioning for an existing account.

## Login challenges and MFA

The local setup creates a unique MFA encryption key. You can enable authenticator-based MFA in your account options.

After repeated failed sign-ins, Turnstile is required. The basic local setup does not configure Turnstile credentials, so further attempts may be blocked until the 15-minute window expires. See [local login failures](SETUP.md#local-login-failures-and-turnstile) for the local-only recovery command.

## What a fresh install contains

The repository has seven schema migrations. Applying them to an empty database creates tables, indexes and triggers, with no user, task, comment, session or MFA enrollment records.

The first administrator is created only when you generate and explicitly import your own account SQL. Database triggers then create the default boards and sections. Additional accounts are created by your administrator or by explicitly importing more private account SQL.

Tests use synthetic data in memory. Running the application does not import test fixtures.

Read the [published-data review](DATA_REVIEW.md) for the repository audit.
