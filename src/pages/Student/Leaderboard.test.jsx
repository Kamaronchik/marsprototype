// @vitest-environment jsdom
// The ranking pages with answers shaped like the real server's.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '../../i18n/i18n';
import StudentLeaderboard from './Leaderboard';
import StaffLeaderboard from '../shared/Leaderboard';

const row = (id, name, xp, place, rankKey, isMe = false) => ({ id, name, xp, place, rankKey, isMe });

const answers = {
  '/api/leaderboard/mine': {
    me: { rank: { key: 'pilot', xp: 150, nextKey: 'navigator', xpIntoRank: 50, xpForNext: 200 }, schoolPlace: 2, schoolTotal: 3 },
    school: [row('s2', 'Bek Top', 400, 1, 'navigator'), row('s1', 'Me Student', 150, 2, 'pilot', true), row('s3', 'Cora Low', 20, 3, 'cadet')],
    groups: [{ id: 'g1', name: 'nF-2631', place: 1, rows: [row('s1', 'Me Student', 150, 1, 'pilot', true), row('s3', 'Cora Low', 20, 2, 'cadet')] }],
  },
  '/api/leaderboard': {
    canSeeSchool: true,
    groups: [{ id: 'g1', name: 'nF-2631' }],
    groupId: null,
    rows: [row('s2', 'Bek Top', 400, 1, 'navigator'), row('s1', 'Me Student', 150, 2, 'pilot')],
  },
  '/api/leaderboard?groupId=g1': {
    canSeeSchool: true,
    groups: [{ id: 'g1', name: 'nF-2631' }],
    groupId: 'g1',
    rows: [row('s1', 'Me Student', 150, 1, 'pilot')],
  },
};

const fakeServer = () => vi.fn(async (url) => {
  const body = answers[url];
  return { ok: !!body, status: body ? 200 : 404, json: async () => body ?? { message: 'Not found' } };
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Ranking', () => {
  it('student sees own rank, the group table, then the school table', async () => {
    vi.stubGlobal('fetch', fakeServer());
    render(<StudentLeaderboard />);

    expect(await screen.findByText('150 XP до звания «Штурман»')).toBeTruthy();
    expect(screen.getByText('Место 1 из 2')).toBeTruthy(); // first tab = own group
    expect(screen.queryByText('Bek Top')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Вся школа' }));
    expect(screen.getByText('Bek Top')).toBeTruthy();
    expect(screen.getByText('Место 2 из 3')).toBeTruthy();
  });

  it('staff switch from the school to one group', async () => {
    vi.stubGlobal('fetch', fakeServer());
    render(<StaffLeaderboard />);

    expect(await screen.findByText('Bek Top')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Группа'), { target: { value: 'g1' } });
    await screen.findByText('Me Student');
    expect(screen.queryByText('Bek Top')).toBeNull();
  });
});
