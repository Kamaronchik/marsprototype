const { createClient } = require('@supabase/supabase-js');
const path = require('path');

// Ensure environment variables are loaded
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
require('dotenv').config({ quiet: true });

// Tests create accounts, orders and battles, so they must never touch the real school.
// In a test (vitest sets VITEST, the test scripts set MARS_TEST) the server uses a separate database:
// TEST_SUPABASE_URL and TEST_SUPABASE_SECRET_KEY from .env. Without them the test stops right here.
const isTest = !!process.env.VITEST || process.env.MARS_TEST === '1';

const pickTestDatabase = () => {
  const url = (process.env.TEST_SUPABASE_URL || '').trim();
  const key = (process.env.TEST_SUPABASE_SECRET_KEY || '').trim();
  const realUrl = (process.env.SUPABASE_URL || '').trim();
  if (!url || !key) {
    throw new Error('Tests need a separate database: set TEST_SUPABASE_URL and TEST_SUPABASE_SECRET_KEY in .env (see docs/testing.md).');
  }
  if (url === realUrl) {
    throw new Error('TEST_SUPABASE_URL is the real database. Tests must use a separate Supabase project.');
  }
  // Everything else in the server (for example hasDatabase in the tests) reads these two.
  process.env.SUPABASE_URL = url;
  process.env.SUPABASE_SECRET_KEY = key;
  return { url, key };
};

const pickRealDatabase = () => {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'https://placeholder.supabase.co'
  ).trim();
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    'placeholder-key'
  ).trim();

  if (!process.env.SUPABASE_URL && !process.env.VITE_SUPABASE_URL && !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    console.warn('[Supabase] Missing SUPABASE_URL in environment variables. Database queries will not succeed until set.');
  }
  if (!process.env.SUPABASE_SECRET_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY && !process.env.SUPABASE_KEY) {
    console.warn('[Supabase] Missing SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in environment variables.');
  }
  return { url, key };
};

const { url, key } = isTest ? pickTestDatabase() : pickRealDatabase();
const supabase = createClient(url, key);

module.exports = supabase;
