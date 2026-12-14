const supabase = require('../config/supabase');

// Brute-force protection: at most `max` requests from one IP in 15 minutes.
// The counter lives in the database (table rate_limits, migration 023), so it is shared by all
// copies of the server on Vercel and survives a restart.
const WINDOW_SECONDS = 15 * 60;

// Counts one hit for the key and returns the number of hits in the current window.
const hit = async (key, windowSeconds) => {
  const { data, error } = await supabase.rpc('hit_rate_limit', { p_key: key, p_window_seconds: windowSeconds });
  if (error) throw error;
  return data;
};

// name keeps the counters apart: 'login' and 'shop-code' are counted separately.
const limiter = (name, max, message) => async (req, res, next) => {
  try {
    const hits = await hit(`${name}:${req.ip}`, WINDOW_SECONDS);
    if (hits > max) {
      res.set('Retry-After', String(WINDOW_SECONDS));
      return res.status(429).json({ message });
    }
  } catch (error) {
    // The database did not answer: let the request through, the handler will meet the same problem.
    console.error('Rate limit error:', error.message);
  }
  next();
};

module.exports = { limiter, hit };
