const supabase = require('../config/supabase');
const { handleDbError } = require('../utils/apiErrors');
const { isUuid } = require('../utils/validate');
const { logAction } = require('../utils/audit');
const { runAttendanceRule } = require('../utils/violations');
const { loadNames } = require('../utils/auditNames');
const { tashkentNow } = require('../utils/schedule');
const { afterCancel } = require('./penaltyController');
const { hiddenFor, withoutIds } = require('../utils/bots');
const { fetchAll } = require('../utils/fetchAll');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../databaseService');

const MAX_PAGE_SIZE = 100;
const OPEN_STATUSES = ['open', 'acknowledged', 'escalated'];
const STAFF_ROLES = ['Teacher', 'Tutor', 'AcademicManager', 'Financier', 'Admin'];
const LEVEL_ROLES = ['Teacher', 'AcademicManager', 'Admin', 'Owner'];

const pageOf = (query) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(query.pageSize, 10) || 25));
  return { page, pageSize };
};

// --- Journal entries (shown in the profile of a worker) ---------------------------------

const LOG_COLUMNS = `id, actor_id, actor_role, action, entity, entity_id, details, old_value, new_value,
  reason_code, reason_comment, ip_address, user_agent, created_at,
  actor:users!audit_log_actor_id_fkey(full_name)`;

const toEntry = (row, names) => ({
  id: row.id,
  at: row.created_at,
  actor: row.actor_id ? { id: row.actor_id, name: row.actor?.full_name ?? null, role: row.actor_role } : null,
  action: row.action,
  entity: row.entity,
  entityId: row.entity_id,
  targetName: names.get(row.entity_id) ?? null,
  details: row.details ?? {},
  oldValue: row.old_value,
  newValue: row.new_value,
  reasonCode: row.reason_code,
  reasonComment: row.reason_comment,
  ip: row.ip_address,
  userAgent: row.user_agent,
});

// --- Overview ----------------------------------------------------------------------

const overview = async (req, res) => {
  // The rules also run here, so the owner never looks at stale numbers.
  try { await runAttendanceRule(); } catch (e) { console.error('Rules error:', e.message); }

  const dayStart = `${tashkentNow().date}T00:00:00+05:00`;
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString();

  // Violations of test and demo accounts are not counted.
  const hidden = await hiddenFor(req.user);
  const real = (query) => withoutIds(query, 'user_id', hidden);
  const [open, today, recent, resolved] = await Promise.all([
    real(supabase.from('violations').select('id', { count: 'exact', head: true }).in('status', OPEN_STATUSES)),
    real(supabase.from('violations').select('id', { count: 'exact', head: true }).gte('detected_at', dayStart)),
    fetchAll(() => real(supabase.from('violations').select('user_id').gte('detected_at', monthAgo).not('user_id', 'is', null)).order('id')),
    fetchAll(() => real(supabase.from('violations').select('reaction_seconds').eq('status', 'resolved').gte('detected_at', monthAgo).not('reaction_seconds', 'is', null)).order('id')),
  ]);
  const failed = [open, today, recent, resolved].find((r) => r.error);
  if (failed) return handleDbError(failed.error, res);

  const counts = new Map();
  recent.data.forEach((v) => counts.set(v.user_id, (counts.get(v.user_id) ?? 0) + 1));
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const { data: people } = top.length
    ? await supabase.from('users').select('id, full_name, role').in('id', top.map(([id]) => id))
    : { data: [] };

  const seconds = resolved.data.map((v) => v.reaction_seconds);
  res.json({
    openViolations: open.count ?? 0,
    violationsToday: today.count ?? 0,
    averageReactionMinutes: seconds.length ? Math.round(seconds.reduce((a, b) => a + b, 0) / seconds.length / 60) : null,
    topOffenders: top.map(([id, count]) => {
      const person = people.find((p) => p.id === id);
      return { id, name: person?.full_name ?? null, role: person?.role ?? null, count };
    }),
  });
};

// --- Violations --------------------------------------------------------------------

const VIOLATION_COLUMNS = `id, rule_code, user_id, entity_id, subject_date, details, status, level, detected_at, resolved_at,
  resolution_comment, reaction_seconds, user:users!violations_user_id_fkey(full_name, role), rule:audit_rules(title, severity)`;

const toViolation = (v) => ({
  id: v.id,
  ruleCode: v.rule_code,
  severity: v.rule?.severity ?? 'medium',
  person: v.user_id ? { id: v.user_id, name: v.user?.full_name ?? null, role: v.user?.role ?? null } : null,
  date: v.subject_date,
  details: v.details,
  status: v.status,
  level: v.level,
  detectedAt: v.detected_at,
  resolvedAt: v.resolved_at,
  comment: v.resolution_comment,
  reactionSeconds: v.reaction_seconds,
});

const STATUS_FILTERS = ['open', 'acknowledged', 'escalated', 'resolved', 'dismissed'];

// ?status=open|acknowledged|escalated|resolved|dismissed|active (active = not closed yet)
// ?source=audit shows only the penalties given by auditors.
const listViolations = async (req, res) => {
  const { status, userId, source } = req.query;
  if ((status && status !== 'active' && !STATUS_FILTERS.includes(status)) || (userId && !isUuid(userId)) || (source && source !== 'audit')) {
    return res.status(400).json({ message: 'Invalid filter' });
  }
  const { page, pageSize } = pageOf(req.query);

  let q = supabase.from('violations').select(VIOLATION_COLUMNS, { count: 'exact' })
    .order('detected_at', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);
  if (status === 'active') q = q.in('status', OPEN_STATUSES);
  else if (status) q = q.eq('status', status);
  if (userId) q = q.eq('user_id', userId);
  if (source) q = q.eq('details->>source', source);
  q = withoutIds(q, 'user_id', await hiddenFor(req.user)); // test and demo accounts

  const { data, error, count } = await q;
  if (error) return handleDbError(error, res);
  res.json({ page, pageSize, total: count ?? 0, violations: data.map(toViolation) });
};

// One violation with its whole chain: found, told, escalated, closed.
const getViolation = async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(400).json({ message: 'Invalid violation' });

  const { data, error } = await supabase.from('violations').select(VIOLATION_COLUMNS).eq('id', id).maybeSingle();
  if (error) return handleDbError(error, res);
  if (!data) return res.status(404).json({ message: 'Violation not found' });

  const { data: events } = await supabase
    .from('violation_events').select('id, kind, level, channel, comment, created_at, recipient:users!violation_events_recipient_id_fkey(full_name, role)')
    .eq('violation_id', id).order('created_at', { ascending: true });

  res.json({
    violation: toViolation(data),
    events: (events ?? []).map((e) => ({
      id: e.id, kind: e.kind, level: e.level, channel: e.channel, comment: e.comment, at: e.created_at,
      recipient: e.recipient ? { name: e.recipient.full_name, role: e.recipient.role } : null,
    })),
  });
};

const acknowledge = async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(400).json({ message: 'Invalid violation' });

  const { data, error } = await supabase.from('violations')
    .update({ status: 'acknowledged' }).eq('id', id).in('status', ['open', 'escalated']).select('id').maybeSingle();
  if (error) return handleDbError(error, res);
  if (!data) return res.status(404).json({ message: 'Violation not found' });

  await supabase.from('violation_events').insert({ violation_id: id, kind: 'acknowledged', recipient_id: req.user.id });
  await logAction(req.user.id, 'violation.acknowledge', 'violation', id);
  res.json({ message: 'Done' });
};

// Closing by hand is possible only with a comment: "resolved" (it was fixed) or "dismissed" (a false alarm).
// The CEO closes anything. The auditor may only take back (dismiss) a penalty that an auditor gave.
const closeViolation = async (req, res) => {
  const { id } = req.params;
  const { outcome } = req.body;
  const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';
  if (!isUuid(id)) return res.status(400).json({ message: 'Invalid violation' });
  if (!['resolved', 'dismissed'].includes(outcome)) return res.status(400).json({ message: 'Invalid outcome' });
  if (comment.length < 3 || comment.length > 500) return res.status(400).json({ message: 'A comment is required (3 to 500 characters)' });

  const { data: before } = await supabase.from('violations').select('detected_at, user_id, details').eq('id', id).in('status', OPEN_STATUSES).maybeSingle();
  if (!before) return res.status(404).json({ message: 'Violation not found' });
  if (req.user.role !== 'Owner' && (outcome !== 'dismissed' || before.details?.source !== 'audit')) {
    return res.status(403).json({ message: 'Forbidden' });
  }

  const seconds = Math.round((Date.now() - Date.parse(before.detected_at)) / 1000);
  const { error } = await supabase.from('violations').update({
    status: outcome, resolved_at: new Date().toISOString(), resolved_by: req.user.id, resolution_comment: comment, reaction_seconds: seconds,
  }).eq('id', id);
  if (error) return handleDbError(error, res);

  await supabase.from('violation_events').insert({ violation_id: id, kind: outcome, recipient_id: req.user.id, comment });
  // A false alarm must not cost the worker money.
  if (outcome === 'dismissed') {
    await supabase.from('fines')
      .update({ status: 'cancelled', closed_at: new Date().toISOString(), closed_by: req.user.id, comment })
      .eq('violation_id', id).eq('status', 'issued');
  }
  if (outcome === 'dismissed') await afterCancel({ ...before, id }, req.user, comment);
  await logAction(req.user.id, `violation.${outcome === 'resolved' ? 'resolve' : 'dismiss'}`, 'violation', id, { auto: false }, { reasonComment: comment });
  res.json({ message: 'Done' });
};

// --- Staff -------------------------------------------------------------------------

// Everybody who works at the school, with the number of violations of each.
const listStaff = async (req, res) => {
  const hidden = await hiddenFor(req.user); // test and demo accounts are not staff
  const [{ data: people, error }, { data: violations }] = await Promise.all([
    withoutIds(supabase.from('users').select('id, full_name, role, status').in('role', STAFF_ROLES), 'id', hidden).order('full_name'),
    fetchAll(() => supabase.from('violations').select('user_id, status').not('user_id', 'is', null).order('id')),
  ]);
  if (error) return handleDbError(error, res);

  res.json({
    staff: people.map((p) => {
      const mine = (violations ?? []).filter((v) => v.user_id === p.id);
      return {
        id: p.id, fullName: p.full_name, role: p.role, status: p.status,
        violations: mine.length, open: mine.filter((v) => OPEN_STATUSES.includes(v.status)).length,
      };
    }),
  });
};

// The profile of one person: the latest actions, violations, how fast they react, logins and devices.
const getStaff = async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(400).json({ message: 'Invalid user' });

  const { data: person, error } = await supabase.from('users').select('id, full_name, role, status, email').eq('id', id).maybeSingle();
  if (error) return handleDbError(error, res);
  if (!person || !STAFF_ROLES.includes(person.role)) return res.status(404).json({ message: 'User not found' });

  const [actions, violations, devices] = await Promise.all([
    supabase.from('audit_log').select(LOG_COLUMNS).eq('actor_id', id).order('created_at', { ascending: false }).limit(50),
    supabase.from('violations').select(VIOLATION_COLUMNS).eq('user_id', id).order('detected_at', { ascending: false }).limit(50),
    supabase.from('audit_log').select('ip_address, user_agent, created_at').eq('actor_id', id).like('action', 'auth.login*')
      .order('created_at', { ascending: false }).limit(200),
  ]);
  const names = await loadNames(actions.data ?? []);
  const reactions = (violations.data ?? []).filter((v) => v.reaction_seconds != null).map((v) => v.reaction_seconds);

  // Devices: the different IP + browser pairs seen at sign-in, newest first.
  const seen = new Map();
  (devices.data ?? []).forEach((d) => {
    const key = `${d.ip_address}|${d.user_agent}`;
    if (!seen.has(key)) seen.set(key, { ip: d.ip_address, userAgent: d.user_agent, lastSeen: d.created_at });
  });

  res.json({
    person: { id: person.id, fullName: person.full_name, role: person.role, status: person.status },
    averageReactionMinutes: reactions.length ? Math.round(reactions.reduce((a, b) => a + b, 0) / reactions.length / 60) : null,
    actions: (actions.data ?? []).map((row) => toEntry(row, names)),
    violations: (violations.data ?? []).map(toViolation),
    devices: [...seen.values()].slice(0, 10),
  });
};

// --- Rules -------------------------------------------------------------------------

const toRule = (r) => ({ code: r.code, title: r.title, enabled: r.enabled, severity: r.severity, levels: r.levels, fineAmount: r.fine_amount ?? 0, updatedAt: r.updated_at });

const listRules = async (req, res) => {
  // The rules of Mars (MENTOR_..., TUTOR_..., and the old MARS_...) are picked by auditors by hand,
  // so they are not on the page of the engine rules.
  const { data, error } = await supabase.from('audit_rules').select('*').not('code', 'like', 'MARS%').not('code', 'like', 'MENTOR%').not('code', 'like', 'TUTOR%').order('code');
  if (error) return handleDbError(error, res);
  res.json({ rules: data.map(toRule) });
};

// null when the levels are fine: 1 to 5 steps, the time grows, every step has someone to tell.
const checkLevels = (levels) => {
  if (!Array.isArray(levels) || levels.length < 1 || levels.length > 5) return 'Invalid levels';
  let last = -1;
  for (const level of levels) {
    const minutes = level?.afterMinutes;
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 10080 || minutes <= last) return 'Invalid levels';
    if (!Array.isArray(level.to) || !level.to.length || level.to.some((role) => !LEVEL_ROLES.includes(role))) return 'Invalid levels';
    last = minutes;
  }
  return null;
};

const updateRule = async (req, res) => {
  const { code } = req.params;
  const { enabled, severity, levels, fineAmount } = req.body;
  if (!Number.isInteger(fineAmount) || fineAmount < 0 || fineAmount > 100000000) return res.status(400).json({ message: 'Invalid fine amount' });
  if (typeof enabled !== 'boolean') return res.status(400).json({ message: 'Invalid rule' });
  if (!['low', 'medium', 'high', 'critical'].includes(severity)) return res.status(400).json({ message: 'Invalid rule' });
  if (checkLevels(levels)) return res.status(400).json({ message: 'Invalid levels' });

  const { data: before } = await supabase.from('audit_rules').select('*').eq('code', code).maybeSingle();
  if (!before) return res.status(404).json({ message: 'Rule not found' });

  const clean = levels.map((l) => ({ afterMinutes: l.afterMinutes, to: [...new Set(l.to)] }));
  const { error } = await supabase.from('audit_rules')
    .update({ enabled, severity, levels: clean, fine_amount: fineAmount, updated_by: req.user.id, updated_at: new Date().toISOString() }).eq('code', code);
  if (error) return handleDbError(error, res);

  await logAction(req.user.id, 'rule.update', 'rule', null, { code }, {
    oldValue: { enabled: before.enabled, severity: before.severity, levels: before.levels, fineAmount: before.fine_amount },
    newValue: { enabled, severity, levels: clean, fineAmount },
  });
  res.json({ message: 'Done' });
};

// --- Accounts: the CEO creates and manages Admin, Financier and Auditor ---------------

const MANAGED_ROLES = ['Admin', 'AcademicManager', 'Financier', 'Auditor'];
const ACCOUNT_COLUMNS = 'id, username, full_name, email, role, status, created_at';

const toAccount = (u) => ({ id: u.id, username: u.username, fullName: u.full_name, email: u.email, role: u.role, status: u.status, createdAt: u.created_at });

const listAccounts = async (req, res) => {
  const { data, error } = await supabase.from('users').select(ACCOUNT_COLUMNS).in('role', MANAGED_ROLES).order('created_at', { ascending: false });
  if (error) return handleDbError(error, res);
  res.json({ accounts: data.map(toAccount) });
};

const createAccount = async (req, res) => {
  const { username, email, fullName, password, role } = req.body;
  if (!MANAGED_ROLES.includes(role)) return res.status(400).json({ message: 'Invalid role' });
  if (!/^[a-zA-Z0-9._-]{3,30}$/.test(username || '')) return res.status(400).json({ message: 'Username: 3-30 chars (letters, digits . _ -)' });
  if (!/^\S+@\S+\.\S+$/.test((email || '').trim())) return res.status(400).json({ message: 'Invalid email' });
  if (!fullName || !fullName.trim()) return res.status(400).json({ message: 'Full name is required' });
  if (!password || password.length < 12) return res.status(400).json({ message: 'Password must be at least 12 characters' });

  const { data, error } = await supabase.from('users').insert({
    username, email: email.trim().toLowerCase(), full_name: fullName.trim(), role, status: 'active',
    password_hash: await bcrypt.hash(password, 12), email_verified: false,
  }).select(ACCOUNT_COLUMNS).single();
  if (error) {
    if (error.code === '23505') return res.status(409).json({ message: 'Username already exists' });
    return handleDbError(error, res);
  }
  await logAction(req.user.id, 'user.create', 'user', data.id, { role });
  res.status(201).json({ account: toAccount(data) });
};

// Block, unblock or give a new password. Only the three managed roles can be reached from here.
const updateAccount = async (req, res) => {
  const { id } = req.params;
  const { status, password } = req.body;
  if (!isUuid(id)) return res.status(400).json({ message: 'Invalid user' });
  if (status !== undefined && !['active', 'blocked'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
  if (password !== undefined && (typeof password !== 'string' || password.length < 12)) {
    return res.status(400).json({ message: 'Password must be at least 12 characters' });
  }
  if (status === undefined && password === undefined) return res.status(400).json({ message: 'Nothing to update' });

  const { data: before } = await supabase.from('users').select('role, status').eq('id', id).in('role', MANAGED_ROLES).maybeSingle();
  if (!before) return res.status(404).json({ message: 'User not found' });

  const updates = {};
  if (status !== undefined) updates.status = status;
  if (password !== undefined) updates.password_hash = await bcrypt.hash(password, 12);
  const { data, error } = await supabase.from('users').update(updates).eq('id', id).select(ACCOUNT_COLUMNS).single();
  if (error) return handleDbError(error, res);

  if (status !== undefined && status !== before.status) await logAction(req.user.id, 'user.status_change', 'user', id, { from: before.status, to: status });
  if (password !== undefined) await logAction(req.user.id, 'user.password_change', 'user', id);
  // A blocked person or a new password ends every open session at once.
  if (status === 'blocked' || password !== undefined) {
    await supabase.from('sessions').delete().eq('user_id', id);
    db.clearSessionCache();
  }
  res.json({ account: toAccount(data) });
};

// --- Your own password -----------------------------------------------------------------

// The CEO or the auditor changes their own password. The old one is asked, and every other session is closed.
const changeOwnPassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 12) {
    return res.status(400).json({ message: 'Password must be at least 12 characters' });
  }
  const { data: me } = await supabase.from('users').select('password_hash').eq('id', req.user.id).maybeSingle();
  if (!me || !(await bcrypt.compare(currentPassword, me.password_hash))) {
    return res.status(403).json({ message: 'Current password is wrong' });
  }

  const { error } = await supabase.from('users').update({ password_hash: await bcrypt.hash(newPassword, 12) }).eq('id', req.user.id);
  if (error) return handleDbError(error, res);

  const current = crypto.createHash('sha256').update(req.cookies.sessionId ?? '').digest('hex');
  await supabase.from('sessions').delete().eq('user_id', req.user.id).neq('session_hash', current);
  db.clearSessionCache();
  await logAction(req.user.id, 'user.password_change', 'user', req.user.id);
  res.json({ message: 'Done' });
};

// --- Fines: made by the system when a warning is ignored; the CEO reads and decides -----

const FINE_COLUMNS = 'id, user_id, rule_code, amount, status, details, issued_at, closed_at, comment, user:users!fines_user_id_fkey(full_name, role)';

const toFine = (f) => ({
  id: f.id,
  person: { id: f.user_id, name: f.user?.full_name ?? null, role: f.user?.role ?? null },
  ruleCode: f.rule_code,
  amount: f.amount,
  status: f.status,
  details: f.details,
  issuedAt: f.issued_at,
  closedAt: f.closed_at,
  comment: f.comment,
});

// ?status=issued|deducted|cancelled (nothing = all). Also the sums of the current month.
const listFines = async (req, res) => {
  const { status, userId } = req.query;
  if ((status && !['issued', 'deducted', 'cancelled'].includes(status)) || (userId && !isUuid(userId))) {
    return res.status(400).json({ message: 'Invalid filter' });
  }
  const { page, pageSize } = pageOf(req.query);
  const monthStart = `${tashkentNow().date.slice(0, 7)}-01T00:00:00+05:00`;

  const hidden = await hiddenFor(req.user); // fines of test and demo accounts
  let list = supabase.from('fines').select(FINE_COLUMNS, { count: 'exact' })
    .order('issued_at', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);
  if (status) list = list.eq('status', status);
  if (userId) list = list.eq('user_id', userId);

  const [{ data, error, count }, month] = await Promise.all([
    withoutIds(list, 'user_id', hidden),
    fetchAll(() => withoutIds(supabase.from('fines').select('user_id, amount, status, user:users!fines_user_id_fkey(full_name)')
      .gte('issued_at', monthStart).neq('status', 'cancelled'), 'user_id', hidden).order('id')),
  ]);
  if (error) return handleDbError(error, res);

  // The month: how much, how many, and who has the most.
  const perPerson = new Map();
  (month.data ?? []).forEach((f) => {
    const row = perPerson.get(f.user_id) ?? { id: f.user_id, name: f.user?.full_name ?? null, amount: 0, count: 0 };
    perPerson.set(f.user_id, { ...row, amount: row.amount + f.amount, count: row.count + 1 });
  });
  const monthRows = month.data ?? [];

  res.json({
    page, pageSize, total: count ?? 0,
    fines: data.map(toFine),
    month: {
      count: monthRows.length,
      amount: monthRows.reduce((sum, f) => sum + f.amount, 0),
      waiting: monthRows.filter((f) => f.status === 'issued').reduce((sum, f) => sum + f.amount, 0),
      topPeople: [...perPerson.values()].sort((a, b) => b.amount - a.amount).slice(0, 5),
    },
  });
};

// The CEO decides: "deducted" (taken from the salary) or "cancelled". A cancel needs a comment.
const closeFine = (outcome) => async (req, res) => {
  const { id } = req.params;
  const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';
  if (!isUuid(id)) return res.status(400).json({ message: 'Invalid fine' });
  if (outcome === 'cancelled' && (comment.length < 3 || comment.length > 500)) {
    return res.status(400).json({ message: 'A comment is required (3 to 500 characters)' });
  }

  const { data, error } = await supabase.from('fines')
    .update({ status: outcome, closed_at: new Date().toISOString(), closed_by: req.user.id, comment: comment || null })
    .eq('id', id).eq('status', 'issued').select('id, user_id, amount').maybeSingle();
  if (error) return handleDbError(error, res);
  if (!data) return res.status(404).json({ message: 'Fine not found' });

  await logAction(req.user.id, outcome === 'cancelled' ? 'fine.cancel' : 'fine.deduct', 'fine', id,
    { amount: data.amount, userId: data.user_id }, { reasonComment: comment || null });
  res.json({ message: 'Done' });
};

// "Check now": runs the rules at once and tells what happened.
const runRules = async (req, res) => {
  const result = await runAttendanceRule();
  await logAction(req.user.id, 'owner.run_rules', 'owner', null, result);
  res.json(result);
};

module.exports = {
  overview, listViolations, getViolation, acknowledge, closeViolation,
  listStaff, getStaff, listRules, updateRule, runRules, checkLevels,
  listAccounts, createAccount, updateAccount, changeOwnPassword,
  listFines, cancelFine: closeFine('cancelled'), deductFine: closeFine('deducted'),
};
