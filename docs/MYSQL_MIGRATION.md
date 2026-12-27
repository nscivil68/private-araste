# MySQL migration status

Arasteh now targets the managed MySQL-compatible database supplied by WebDev. The application keeps the existing product state model while flattening PostgreSQL schema-qualified names into stable table names.

## Database mapping

- `identity.users` → `identity_users`
- `identity.user_security` → `identity_user_security`
- `booking.bookings` → `booking_bookings`
- `billing.payments` → `billing_payments`
- `platform.audit_logs` → `platform_audit_logs`
- `platform.documents` → `platform_documents`
- `platform.outbox` → `platform_outbox`
- `platform.schema_migrations` → `platform_schema_migrations`

JSONB and PostgreSQL arrays are stored as MySQL JSON. Timestamp columns use `DATETIME(3)`. The application serializes JSON consistently and normalizes JSON results returned by `mysql2`.

## Concurrency and change propagation

Booking overlap checks use a MySQL named resource lock plus a transaction. Payment settlement uses an atomic `init` to `paid` update. Ordinary state writes use optimistic versions. Redis pub/sub carries committed insert, update and delete events across instances, and reconnects trigger a full hydration reconciliation.

TiDB does not support the trigger DDL used by the original PostgreSQL audit design. Audit records are therefore append-only in the application persistence path. No sync update or delete is issued for the immutable audit collection.

## Validation

Use the isolated WebDev test runner for any migration or write test because the managed development and published applications share their database:

```sh
manus-webdev-test run --empty-db --db arasteh_migration_test --setup "npm run db:migrate" -- npm test
```

Do not point destructive tests at the resident Preview database. The committed unit and contract tests are safe to run without database credentials. Full HTTP smoke tests use the same isolated runner with `--server "npm run dev" --health /healthz`.

## Production prerequisites

Production needs the managed `DATABASE_URL`, `REDIS_URL`, a 32-character `SESSION_SECRET` and an HTTPS `APP_URL`. Live OTP needs the SMS provider settings. Live payment collection needs the selected gateway settings and merchant configuration.
