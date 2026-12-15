const { handleDbError } = require('../utils/apiErrors');
const { hiddenFor } = require('../utils/bots');
const { isUuid } = require('../utils/validate');
const { rankFor } = require('../utils/ranks');
const { loadSchoolXp, loadGroupMembers, groupTable, withPlaces } = require('../utils/leaderboard');

const SCHOOL_TOP = 10;

// Both lists at once: XP of everyone and the groups.
const loadAll = async (viewer) => {
  const [school, groups] = await Promise.all([loadSchoolXp(await hiddenFor(viewer)), loadGroupMembers()]);
  return { error: school.error || groups.error, rows: school.rows, groups: groups.groups };
};

// Student: my rank, my place in the school (top 10 shown) and in each of my groups.
const getMyLeaderboard = async (req, res) => {
  const { error, rows, groups } = await loadAll(req.user);
  if (error) return handleDbError(error, res);

  const me = req.user.id;
  const school = withPlaces(rows).map((r) => ({ ...r, isMe: r.id === me }));
  const mine = school.find((r) => r.id === me);

  res.json({
    me: {
      rank: rankFor(mine?.xp ?? 0),
      schoolPlace: mine?.place ?? null,
      schoolTotal: school.length,
    },
    school: school.filter((r, i) => i < SCHOOL_TOP || r.id === me),
    groups: groups
      .filter((g) => g.studentIds.includes(me))
      .map((g) => {
        const table = groupTable(rows, g).map((r) => ({ ...r, isMe: r.id === me }));
        return { id: g.id, name: g.name, place: table.find((r) => r.id === me)?.place ?? null, rows: table };
      }),
  });
};

// Staff: the table of one group, or of the whole school (admin and academic manager only).
// A teacher sees only their own groups. ?groupId= picks the group; without it: the school, or a teacher's first group.
const getLeaderboard = async (req, res) => {
  const { groupId } = req.query;
  if (groupId && !isUuid(groupId)) return res.status(400).json({ message: 'Invalid group' });

  const { error, rows, groups } = await loadAll(req.user);
  if (error) return handleDbError(error, res);

  const isTeacher = req.user.role === 'Teacher';
  const allowed = isTeacher ? groups.filter((g) => g.teacherId === req.user.id) : groups;
  const list = allowed.map((g) => ({ id: g.id, name: g.name }));

  if (!groupId && !isTeacher) {
    return res.json({ canSeeSchool: true, groups: list, groupId: null, rows: withPlaces(rows) });
  }

  const group = groupId ? allowed.find((g) => g.id === groupId) : allowed[0];
  if (groupId && !group) return res.status(404).json({ message: 'Group not found' });

  res.json({ canSeeSchool: !isTeacher, groups: list, groupId: group?.id ?? null, rows: group ? groupTable(rows, group) : [] });
};

module.exports = { getMyLeaderboard, getLeaderboard };
