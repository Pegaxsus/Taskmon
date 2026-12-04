# Updating an existing installation

Back up the target D1 database and record the current deployed revision before a production update. Keep the production MFA encryption key available through protected secret storage.

1. Review the release diff, migration files and configuration changes.
2. Update the checkout and run npm ci.
3. Run npm test and npm run build.
4. Apply new migrations to your local database and verify the feature using test accounts.
5. Review your ignored wrangler.jsonc against wrangler.example.jsonc. Preserve your own Worker name, database and origin.
6. With authorization to update production, apply npm run db:remote.
7. Deploy with npm run deploy and check sign-in, permissions and task operations.

Never reinitialize an existing production database. Wrangler tracks applied migrations. Leave previously released migration files unchanged and add the next numbered file for schema changes.

Running npm run setup preserves existing configuration and the local MFA key. It does not rotate production secrets.

## Migration baseline

This initial public version includes migrations 0001–0007. They create the initial schema, user preferences and board appearance, labels, personal board visibility, task collaboration, subtasks and MFA storage.

If you import an installation that originated outside this repository, first compare its schema and migration history. Do not apply an initial schema to an existing populated database without a migration plan.

## Rollback

A code rollback can fail if it expects an older schema. Review migration compatibility before rolling back and use the database recovery options appropriate to your own Cloudflare account. Never restore a backup over production without explicit operator approval.
