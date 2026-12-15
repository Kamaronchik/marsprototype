// The internal rules of Mars, version of 14.10.2026 (the table qoidalar_tyutor_mentor_uz.xlsx, see docs/mars-rules.md).
// Two sets: MENTOR (role Teacher) and TUTOR (role Tutor). The general principles (1.1-1.3) are not here:
// nobody gets a penalty for them.
// An auditor picks a rule when giving a penalty. The texts are in the language files (penalty.rule.MENTOR_3_7 ...).
//
// levels: the levels the auditor may choose; the first one is the usual one.
// effect: what happens, from the table: [key, pct] or key. The text is penalty.effect.<key>. null = see the level.

const MENTOR = [
  ['2.1', ['black'], 'dismissal'],
  ['2.2', ['black'], 'dismissal'],
  ['2.3', ['red'], ['monthPct', 50]],
  ['2.4', ['red'], ['lessonPct', 10]],
  ['2.5', ['red'], ['monthPct', 10]],
  ['2.6', ['red'], ['lessonPct', 10]],
  ['2.7', ['red'], ['monthPct', 30]],
  ['2.8', ['red'], ['monthPct', 10]],
  ['2.9', ['yellow'], null],
  ['2.10', ['red', 'black'], 'dismissal'],
  ['3.1', ['reminder', 'yellow'], null],
  ['3.2', ['yellow'], null],
  ['3.3', ['yellow', 'red'], 'late'],
  ['3.4', ['yellow'], null],
  ['3.5', ['red'], ['lessonPct', 100]],
  ['3.6', ['red'], ['lessonPct', 100]],
  ['3.7', ['red'], ['lessonPct', 30]],
  ['3.8', ['red'], ['lessonPct', 50]],
  ['3.9', ['red'], ['lessonPct', 50]],
  ['3.10', ['red'], ['lessonPct', 50]],
  ['3.11', ['yellow'], null],
  ['3.12', ['yellow'], null],
  ['3.13', ['yellow'], null],
  ['3.14', ['yellow'], null],
  ['3.15', ['yellow'], null],
  ['3.16', ['red'], ['monthPct', 10]],
  ['3.17', ['black'], 'dismissal'],
  ['3.18', ['black'], 'dismissal'],
  ['4.1', ['reminder'], null],
  ['4.2', ['reminder'], null],
  ['4.3', ['reminder'], null],
  ['4.4', ['black'], 'dismissal'],
  ['4.5', ['reminder', 'yellow'], ['groupPct', 5]],
  ['4.6', ['reminder'], null],
  ['4.7', ['black'], 'dismissal'],
  ['4.8', ['reminder'], null],
  ['4.9', ['reminder', 'yellow', 'red', 'black'], 'asBroken'],
];

const TUTOR = [
  ['2.1', ['black'], 'dismissal'],
  ['2.2', ['black'], 'dismissal'],
  ['2.3', ['red'], 'valid12m'],
  ['2.4', ['red'], 'valid12m'],
  ['2.5', ['red'], 'valid12m'],
  ['2.6', ['red'], 'valid12m'],
  ['2.7', ['red'], 'valid12m'],
  ['2.8', ['red'], 'valid12m'],
  ['2.9', ['yellow'], 'valid3m'],
  ['2.10', ['red', 'black'], 'dismissal'],
  ['2.11', ['black'], 'dismissal'],
  ['3.1', ['reminder', 'yellow'], 'badge'],
  ['3.2', ['red'], 'valid12m'],
  ['3.3', ['red'], 'valid12m'],
  ['3.4', ['red'], 'valid12m'],
  ['3.5', ['yellow'], 'valid3m'],
  ['3.6', ['yellow'], 'valid3m'],
  ['3.7', ['yellow'], 'valid3m'],
  ['3.8', ['yellow'], 'valid3m'],
  ['3.9', ['yellow'], 'valid3m'],
  ['3.10', ['red'], 'valid12m'],
  ['3.11', ['black'], 'dismissal'],
  ['3.12', ['black'], 'dismissal'],
  ['4.1', ['black'], 'dismissal'],
  ['4.2', ['black'], 'dismissal'],
  ['5.1', ['red', 'yellow'], ['salaryPct', 5]],
  ['5.2', ['red'], 'valid12m'],
  ['5.3', ['yellow'], 'valid3m'],
  ['5.4', ['red'], 'valid12m'],
  ['5.5', ['yellow'], 'valid3m'],
  ['5.6', ['red'], 'valid12m'],
  ['5.7', ['red'], 'valid12m'],
];

// Which role each set is for.
const SET_ROLE = { MENTOR: 'Teacher', TUTOR: 'Tutor' };

// How serious a level is, in the words of the audit_rules table.
const SEVERITY = { reminder: 'low', green: 'low', yellow: 'medium', red: 'high', black: 'critical' };

const toRule = (set) => ([number, levels, effect]) => ({
  code: `${set}_${number.replace('.', '_')}`,
  set,
  number,
  levels,
  level: levels[0],
  severity: SEVERITY[levels[0]],
  effect: Array.isArray(effect) ? { key: effect[0], pct: effect[1] } : effect ? { key: effect } : null,
});

const MARS_RULES = [...MENTOR.map(toRule('MENTOR')), ...TUTOR.map(toRule('TUTOR'))];

const findMarsRule = (code) => MARS_RULES.find((rule) => rule.code === code) ?? null;

// The rules a person of this role must keep (an empty list for other roles).
const rulesForRole = (role) => MARS_RULES.filter((rule) => SET_ROLE[rule.set] === role);

module.exports = { MARS_RULES, SET_ROLE, SEVERITY, findMarsRule, rulesForRole };
