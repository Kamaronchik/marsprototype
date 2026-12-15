-- =============================================================================
-- MARS SPACE - RULES OF MARS 14.10.2026: the rules of mentors and tutors from the table qoidalar_tyutor_mentor_uz.xlsx.
-- 1) A new role 'Tutor' (works in the coworking; keeps the rules of tutors).
-- 2) The new rules: MENTOR_x_y (role Teacher, 37 rules) and TUTOR_x_y (role Tutor, 32 rules).
-- 3) The old rules MARS_x_y (version 27.04.2026) are switched off. A rule that already has a penalty is kept,
--    so the old penalty still shows its rule; a rule without penalties is deleted.
-- The server also adds the new rows by itself (penaltyController.ensureMarsRules), so step 2 is for a fresh database.
-- Run once in Supabase -> SQL Editor, AFTER 024_cron_rules.sql. Safe to run again.
-- =============================================================================

DO $$
DECLARE
  old_name TEXT;
BEGIN
  FOR old_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'users'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', old_name);
  END LOOP;
END $$;

ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('Admin', 'Teacher', 'Tutor', 'Financier', 'Student', 'AcademicManager', 'Owner', 'Auditor'));

INSERT INTO audit_rules (code, title, severity, levels, fine_amount) VALUES
  ('MENTOR_2_1', 'Mars mentor rule 2.1', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_2_2', 'Mars mentor rule 2.2', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_2_3', 'Mars mentor rule 2.3', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_2_4', 'Mars mentor rule 2.4', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_2_5', 'Mars mentor rule 2.5', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_2_6', 'Mars mentor rule 2.6', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_2_7', 'Mars mentor rule 2.7', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_2_8', 'Mars mentor rule 2.8', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_2_9', 'Mars mentor rule 2.9', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_2_10', 'Mars mentor rule 2.10', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_1', 'Mars mentor rule 3.1', 'low', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_2', 'Mars mentor rule 3.2', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_3', 'Mars mentor rule 3.3', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_4', 'Mars mentor rule 3.4', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_5', 'Mars mentor rule 3.5', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_6', 'Mars mentor rule 3.6', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_7', 'Mars mentor rule 3.7', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_8', 'Mars mentor rule 3.8', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_9', 'Mars mentor rule 3.9', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_10', 'Mars mentor rule 3.10', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_11', 'Mars mentor rule 3.11', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_12', 'Mars mentor rule 3.12', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_13', 'Mars mentor rule 3.13', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_14', 'Mars mentor rule 3.14', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_15', 'Mars mentor rule 3.15', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_16', 'Mars mentor rule 3.16', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_17', 'Mars mentor rule 3.17', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_3_18', 'Mars mentor rule 3.18', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_4_1', 'Mars mentor rule 4.1', 'low', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_4_2', 'Mars mentor rule 4.2', 'low', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_4_3', 'Mars mentor rule 4.3', 'low', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_4_4', 'Mars mentor rule 4.4', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_4_5', 'Mars mentor rule 4.5', 'low', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_4_6', 'Mars mentor rule 4.6', 'low', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_4_7', 'Mars mentor rule 4.7', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_4_8', 'Mars mentor rule 4.8', 'low', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('MENTOR_4_9', 'Mars mentor rule 4.9', 'low', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_1', 'Mars tutor rule 2.1', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_2', 'Mars tutor rule 2.2', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_3', 'Mars tutor rule 2.3', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_4', 'Mars tutor rule 2.4', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_5', 'Mars tutor rule 2.5', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_6', 'Mars tutor rule 2.6', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_7', 'Mars tutor rule 2.7', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_8', 'Mars tutor rule 2.8', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_9', 'Mars tutor rule 2.9', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_10', 'Mars tutor rule 2.10', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_2_11', 'Mars tutor rule 2.11', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_1', 'Mars tutor rule 3.1', 'low', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_2', 'Mars tutor rule 3.2', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_3', 'Mars tutor rule 3.3', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_4', 'Mars tutor rule 3.4', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_5', 'Mars tutor rule 3.5', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_6', 'Mars tutor rule 3.6', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_7', 'Mars tutor rule 3.7', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_8', 'Mars tutor rule 3.8', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_9', 'Mars tutor rule 3.9', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_10', 'Mars tutor rule 3.10', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_11', 'Mars tutor rule 3.11', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_3_12', 'Mars tutor rule 3.12', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_4_1', 'Mars tutor rule 4.1', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_4_2', 'Mars tutor rule 4.2', 'critical', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_5_1', 'Mars tutor rule 5.1', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_5_2', 'Mars tutor rule 5.2', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_5_3', 'Mars tutor rule 5.3', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_5_4', 'Mars tutor rule 5.4', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_5_5', 'Mars tutor rule 5.5', 'medium', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_5_6', 'Mars tutor rule 5.6', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0),
  ('TUTOR_5_7', 'Mars tutor rule 5.7', 'high', '[{"afterMinutes":0,"to":["Owner"]}]', 0)
ON CONFLICT (code) DO NOTHING;

DELETE FROM audit_rules r
WHERE r.code LIKE 'MARS\_%'
  AND NOT EXISTS (SELECT 1 FROM violations v WHERE v.rule_code = r.code)
  AND NOT EXISTS (SELECT 1 FROM fines f WHERE f.rule_code = r.code);

UPDATE audit_rules SET enabled = false WHERE code LIKE 'MARS\_%';
