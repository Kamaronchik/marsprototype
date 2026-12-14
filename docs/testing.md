# Tests and the test database

Server tests (`npm test`, `server/tests/`) and the check scripts (`npm run test-shop`, `test-platform` and the rest)
create accounts, groups, orders and battles. They must never run on the real school database.

So in a test the server switches to a **separate Supabase project** (see `server/config/supabase.js`):

| Variable in `.env` | What |
|---|---|
| `TEST_SUPABASE_URL` | the URL of the test project |
| `TEST_SUPABASE_SECRET_KEY` | its secret key (`sb_secret_...` or `service_role`) |

Without them, or if the URL is the same as `SUPABASE_URL`, the test stops with an error and touches nothing.
Page tests (`npm run test:ui`) use a fake server and need no database.

## Make the test database (once)

1. On supabase.com create a second project (the free plan allows two), for example `mars-test`.
2. Put its URL and secret key into `.env` as `TEST_SUPABASE_URL` and `TEST_SUPABASE_SECRET_KEY`.
3. Copy the structure of the real database into it (tables, functions, no data):

```bash
pg_dump "$DATABASE_URL" --schema=public --schema-only --no-owner --no-privileges > schema.sql
psql "$TEST_DATABASE_URL" --single-transaction -v ON_ERROR_STOP=1 -f schema.sql
```

   Or run the files of `supabase/migrations/` in order in its SQL Editor.
4. `npm run seed-test-users` creates the `zz_test_*` accounts of every role there.

The test project is not backed up and may be wiped at any time.
