import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

export const ROOT = join(import.meta.dirname, "..", "..");
export const DB_PATH = process.env.SALES_DB ?? join(ROOT, "data", "sales.test.db");

export function openDb(path: string = DB_PATH): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY, student_name TEXT, parent_name TEXT, age INTEGER, phone TEXT, phone_key TEXT UNIQUE,
      username TEXT, username_key TEXT UNIQUE, course TEXT, level TEXT, preferred_time TEXT, source TEXT, message TEXT,
      objection TEXT, stage TEXT NOT NULL DEFAULT 'new', lost_reason TEXT, no_answer_count INTEGER NOT NULL DEFAULT 0,
      next_contact_at TEXT, trial_at TEXT, score INTEGER, heat TEXT, payment_amount INTEGER, payment_confirmed_at TEXT,
      created_at TEXT NOT NULL, stage_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY, lead_id TEXT NOT NULL REFERENCES leads(id), role TEXT, text TEXT, at TEXT);
    CREATE TABLE IF NOT EXISTS proposals (
      id INTEGER PRIMARY KEY, lead_id TEXT NOT NULL REFERENCES leads(id), role TEXT, to_stage TEXT,
      reason TEXT, lost_reason TEXT, trial_at TEXT, status TEXT NOT NULL DEFAULT 'pending', at TEXT, decided_at TEXT);
    CREATE TABLE IF NOT EXISTS handoffs (
      lead_id TEXT NOT NULL REFERENCES leads(id), dept TEXT, at TEXT, PRIMARY KEY (lead_id, dept));
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, at TEXT, role TEXT, tool TEXT, lead_id TEXT, ok INTEGER, error TEXT);
  `);
  return db;
}
