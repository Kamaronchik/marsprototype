-- =============================================================================
-- MARS SPACE - RATE LIMITS in the database.
-- On Vercel the server runs as many short-lived copies. A counter in the memory of one copy
-- is not seen by the others and is lost on every cold start, so the limits did not really hold.
-- Now every copy counts in this one table.
-- Run once in Supabase -> SQL Editor, AFTER 022_mars_penalties.sql. Safe to run again.
-- =============================================================================

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,               -- what is counted, e.g. 'login:203.0.113.5' or 'rules:attendance'
  hits INTEGER NOT NULL,              -- how many times in the current window
  window_end TIMESTAMPTZ NOT NULL     -- when the window closes and the counter starts again from 1
);

ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

-- Adds one hit and returns how many hits the key has in its window (1 = the first one).
-- One statement, so two copies of the server at the same moment cannot both get "1".
CREATE OR REPLACE FUNCTION public.hit_rate_limit(p_key TEXT, p_window_seconds INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  result INTEGER;
BEGIN
  INSERT INTO rate_limits AS r (key, hits, window_end)
  VALUES (p_key, 1, now() + make_interval(secs => p_window_seconds))
  ON CONFLICT (key) DO UPDATE SET
    hits = CASE WHEN r.window_end <= now() THEN 1 ELSE r.hits + 1 END,
    window_end = CASE WHEN r.window_end <= now() THEN now() + make_interval(secs => p_window_seconds) ELSE r.window_end END
  RETURNING r.hits INTO result;

  -- Old counters are removed now and then, so the table stays small.
  IF random() < 0.01 THEN
    DELETE FROM rate_limits WHERE window_end < now() - INTERVAL '1 day';
  END IF;

  RETURN result;
END;
$$;

-- Only the server (service_role) may call it: otherwise anyone with the public key could fill
-- somebody else's counter and lock them out.
REVOKE ALL ON FUNCTION public.hit_rate_limit(TEXT, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.hit_rate_limit(TEXT, INTEGER) FROM anon;
REVOKE ALL ON FUNCTION public.hit_rate_limit(TEXT, INTEGER) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.hit_rate_limit(TEXT, INTEGER) TO service_role;
