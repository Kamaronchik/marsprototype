// A student's rank and experience (XP), earned by showing up, by winning battles and by good marks.
const XP_PER_LESSON = 10;
const XP_PER_WIN = 25;

// The most XP one mark can give (for a full score). Half the score = half the XP.
const XP_PER_GRADE = { lesson: 5, homework: 10, test: 20, project: 30 };

// The lowest XP of each rank, in order.
const RANKS = [
  { key: 'cadet', from: 0 },
  { key: 'pilot', from: 100 },
  { key: 'navigator', from: 300 },
  { key: 'commander', from: 700 },
];

// XP from marks: each mark gives its share of the XP for its kind.
const gradeXpOf = (grades) => grades.reduce((sum, g) => {
  const most = XP_PER_GRADE[g.kind] ?? 0;
  return sum + Math.round((g.score / g.max_score) * most);
}, 0);

const xpOf = ({ lessonsAttended, battlesWon, gradeXp = 0 }) =>
  lessonsAttended * XP_PER_LESSON + battlesWon * XP_PER_WIN + gradeXp;

// Where this XP puts the student: the rank, the next rank, and the progress between them.
const rankFor = (xp) => {
  let index = 0;
  RANKS.forEach((rank, i) => { if (xp >= rank.from) index = i; });

  const current = RANKS[index];
  const next = RANKS[index + 1] ?? null;
  return {
    key: current.key,
    xp,
    nextKey: next?.key ?? null,
    xpIntoRank: xp - current.from,
    xpForNext: next ? next.from - current.from : null, // null at the top rank
  };
};

// Places in a list sorted by XP: equal XP shares a place (1, 2, 2, 4).
const withPlaces = (rows) => {
  const sorted = [...rows].sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
  return sorted.map((row, i) => {
    const firstSame = sorted.findIndex((r) => r.xp === row.xp);
    return { ...row, place: firstSame === -1 ? i + 1 : firstSame + 1 };
  });
};

module.exports = { XP_PER_LESSON, XP_PER_WIN, XP_PER_GRADE, RANKS, gradeXpOf, xpOf, rankFor, withPlaces };
