import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/PageHeader';
import LeaderboardTable from '../../components/LeaderboardTable';
import { SkeletonCard } from '../../components/Skeleton';
import { useFetch } from '../../lib/useFetch';

// Teacher, admin, academic manager: students by XP in one group, or in the whole school
// (the teacher sees only their own groups).
const Leaderboard = () => {
  const { t } = useTranslation();
  const [groupId, setGroupId] = useState('');
  const { data, loading } = useFetch(groupId ? `/api/leaderboard?groupId=${groupId}` : '/api/leaderboard');

  const groups = data?.groups ?? [];
  const shown = data?.groupId ?? '';

  return (
    <>
      <PageHeader
        title={t('leaderboard.title')}
        action={data && (data.canSeeSchool || groups.length > 1) && (
          <select className="field !w-auto" value={shown} onChange={(e) => setGroupId(e.target.value)} aria-label={t('leaderboard.group')}>
            {data.canSeeSchool && <option value="">{t('leaderboard.school')}</option>}
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        )}
      >
        {t('leaderboard.staffSubtitle')}
      </PageHeader>

      {loading && !data && <SkeletonCard lines={5} />}
      {data && <LeaderboardTable rows={data.rows} />}
    </>
  );
};

export default Leaderboard;
