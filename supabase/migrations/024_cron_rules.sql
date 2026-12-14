-- =============================================================================
-- MARS SPACE - THE RULES TIMER inside the database.
-- The rules (for example "the teacher did not mark the attendance") used to run only while somebody
-- had the site open. Now the database itself calls GET /api/cron/rules every 5 minutes.
-- Vercel Cron on the free plan can run only once a day, so the timer lives here (pg_cron + pg_net).
--
-- BEFORE this file, put two secrets into Supabase Vault (Project -> Vault, or this SQL), once:
--   SELECT vault.create_secret('https://your-site.vercel.app', 'site_url');
--   SELECT vault.create_secret('<the same CRON_SECRET as on Vercel>', 'cron_secret');
-- They are not written here: this file is in a public git repository.
-- Run once in Supabase -> SQL Editor, AFTER 023_rate_limits.sql. Safe to run again.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- A job with the same name is replaced, so running the file again does not add a second timer.
SELECT cron.schedule(
  'mars-rules',
  '*/5 * * * *',
  $job$
    SELECT net.http_get(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'site_url') || '/api/cron/rules',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
      ),
      timeout_milliseconds := 30000
    );
  $job$
);

-- To check:   SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 5;
--             SELECT status_code, created FROM net._http_response ORDER BY created DESC LIMIT 5;
-- To stop:    SELECT cron.unschedule('mars-rules');
