const supabase = require('../config/supabase');
const { fetchAll } = require('./fetchAll');
const { gradeXpOf, xpOf, rankFor, withPlaces } = require('./ranks');

// The XP of every active student of the school, from three lists: lessons attended, battles won, marks.
// hiddenIds = test and demo accounts this viewer must not see (from bots.hiddenFor).
// Returns { error } or { rows: [{ id, name, xp, rankKey }] } without places.
const loadSchoolXp = async (hiddenIds) => {
  const [students, attendance, battles, grades] = await Promise.all([
    fetchAll(() => supabase.from('users').select('id, full_name').eq('role', 'Student').eq('status', 'active').order('id')),
    fetchAll(() => supabase.from('attendance').select('id, student_id').eq('status', 'present').order('id')),
    fetchAll(() => supabase.from('battles').select('id, creator_id, opponent_id, winner_side').eq('status', 'finished').order('id')),
    fetchAll(() => supabase.from('grades').select('id, student_id, kind, score, max_score').order('id')),
  ]);
  const failed = [students, attendance, battles, grades].find((r) => r.error);
  if (failed) return { error: failed.error };

  // Counters per student id.
  const lessons = {};
  attendance.data.forEach((a) => { lessons[a.student_id] = (lessons[a.student_id] ?? 0) + 1; });

  const wins = {};
  battles.data.forEach((b) => {
    const winner = b.winner_side === 'creator' ? b.creator_id : b.winner_side === 'opponent' ? b.opponent_id : null;
    if (winner) wins[winner] = (wins[winner] ?? 0) + 1;
  });

  const marks = {};
  grades.data.forEach((g) => {
    if (!marks[g.student_id]) marks[g.student_id] = [];
    marks[g.student_id].push(g);
  });

  const rows = students.data
    .filter((s) => !hiddenIds.includes(s.id))
    .map((s) => {
      const xp = xpOf({ lessonsAttended: lessons[s.id] ?? 0, battlesWon: wins[s.id] ?? 0, gradeXp: gradeXpOf(marks[s.id] ?? []) });
      return { id: s.id, name: s.full_name, xp, rankKey: rankFor(xp).key };
    });
  return { rows };
};

// The active groups with the ids of their students: [{ id, name, teacherId, studentIds }].
const loadGroupMembers = async () => {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, teacher_id, status, members:group_students(student_id)')
    .eq('status', 'active')
    .order('name');
  if (error) return { error };
  return {
    groups: data.map((g) => ({ id: g.id, name: g.name, teacherId: g.teacher_id, studentIds: g.members.map((m) => m.student_id) })),
  };
};

// The table of one group: only its students, with places among them.
const groupTable = (schoolRows, group) => withPlaces(schoolRows.filter((r) => group.studentIds.includes(r.id)));

module.exports = { loadSchoolXp, loadGroupMembers, groupTable, withPlaces };
