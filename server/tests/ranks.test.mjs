// XP and places in the ranking. Pure math: no database needed.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { xpOf, gradeXpOf, rankFor, withPlaces } = require('../utils/ranks.js');

describe('ranks', () => {
  it('lessons and battles give XP as before', () => {
    expect(xpOf({ lessonsAttended: 4, battlesWon: 2 })).toBe(90);
  });

  it('a mark gives its share of the XP for its kind', () => {
    const grades = [
      { kind: 'test', score: 10, max_score: 10 }, // 20
      { kind: 'project', score: 5, max_score: 10 }, // 15
      { kind: 'homework', score: 7, max_score: 10 }, // 7
      { kind: 'lesson', score: 3, max_score: 5 }, // 3
    ];
    expect(gradeXpOf(grades)).toBe(45);
    expect(xpOf({ lessonsAttended: 1, battlesWon: 0, gradeXp: 45 })).toBe(55);
  });

  it('ranks change at 100, 300 and 700 XP', () => {
    expect(rankFor(99).key).toBe('cadet');
    expect(rankFor(100).key).toBe('pilot');
    expect(rankFor(300).key).toBe('navigator');
    expect(rankFor(700).nextKey).toBe(null);
  });

  it('equal XP shares a place', () => {
    const rows = withPlaces([
      { id: 'a', name: 'Ali', xp: 50 },
      { id: 'b', name: 'Bek', xp: 80 },
      { id: 'c', name: 'Cora', xp: 50 },
      { id: 'd', name: 'Dan', xp: 10 },
    ]);
    expect(rows.map((r) => [r.id, r.place])).toEqual([['b', 1], ['a', 2], ['c', 2], ['d', 4]]);
  });
});
