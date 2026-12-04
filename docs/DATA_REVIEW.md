# Published repository data review

Reviewed on 2026-12-04 against the published main branch at commit `9f6eac9`.

## Scope

The review fetched origin/main from GitHub and inspected all three commits reachable from that published branch. It checked the tracked file paths and the contents of 68 unique file blobs for SQLite database signatures.

The review also loaded the seven published SQL migrations, in order, into a new in-memory SQLite database and counted the rows in every application table.

## Results

- No database files or SQLite binaries were found in the published history.
- No database dumps, account-provisioning SQL files, .wrangler state, .taskmon-private files, .dev.vars or .env files were found in the published history.
- The only published SQL files were the seven numbered schema migrations.
- All 14 application tables were empty after applying the migrations.
- There were no pre-created users, passwords, sessions, boards, tasks, comments or MFA enrollments.

The migrations include triggers that generate default boards and sections after an operator creates their own account. Those triggers define application behavior and do not contain records from an earlier installation.

## Synthetic test data

The tests intentionally include fictional example.com accounts, test passwords and bootstrap tokens. They are used in automated in-memory tests. The build and startup commands do not execute or import those fixtures.

The setup assistant generates a new private account SQL file from the operator's own input. It contains a salted password hash and is excluded from Git. No default administrator password is distributed.

## Local generated files

A developer may have ignored runtime state, configuration and a generated MFA key in their local checkout. Those files are separate from the published repository. A fresh clone does not include them.

## Limits

This review covers files reachable from the fetched published branch, including its initial history. It does not inspect private operator databases, GitHub Releases, external storage, unreachable Git objects or other installations. The supplied README screenshots are documentation assets and were reviewed separately when added.

The test suite includes an empty-installation check so that future migrations cannot silently introduce seeded user or task records.
