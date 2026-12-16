# Backup and restore

## What holds data

| Data | Where | Covered by Supabase database backups |
|---|---|---|
| Accounts, profiles, Circles, messages | Postgres | yes, on paid plans |
| Selfies, photos, voice notes | Storage | **no** (only their records) |
| Code, schema, seeds | git | n/a |
| Secrets | `.env.local`, `.env.secrets`, Supabase secrets | **no**; keep them in a password manager |

Check the current plan's backup retention in Dashboard → Database → Backups. Point-in-time recovery is a paid add-on. Do not assume a free project has backups.

## Manual backup

```bash
# connection string from Dashboard → Connect; do not save it in the repo
pg_dump "$DB_URL" --no-owner --format=custom --schema=public --schema=auth --file=circlesync-$(date +%F).dump
```

The file contains personal data: encrypt it, store it outside the repo and delete it on schedule. Copy the storage buckets separately (Storage API or the S3-compatible endpoint).

## Restore

1. Create a new project; never restore over production first.
2. `npm run db:apply` to build the schema.
3. `pg_restore --data-only --disable-triggers` from the dump into the new project.
4. Copy storage objects back to the same bucket paths.
5. Set secrets, deploy functions, recreate auth provider settings.
6. Run `npm run audit:security` and `npm run db:drift`, then point the app at the new URL and key.

This procedure has **not been rehearsed**. Rehearse it once before launch and record the time it took.
