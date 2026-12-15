import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/PageHeader';
import RankBadge from '../../components/RankBadge';
import LeaderboardTable from '../../components/LeaderboardTable';
import { SkeletonCard } from '../../components/Skeleton';
import { useFetch } from '../../lib/useFetch';

const SCHOOL = 'school';

// Student: my rank and XP, my place in each of my groups and in the whole school.
const Leaderboard = () => {
  const { t } = useTranslation();
  const { data, loading } = useFetch('/api/leaderboard/mine');
  const [tab, setTab] = useState(null); // a group id or SCHOOL; null = the first group

  const groups = data?.groups ?? [];
  const activeTab = tab ?? groups[0]?.id ?? SCHOOL;
  const activeGroup = groups.find((g) => g.id === activeTab);
  const rows = activeTab === SCHOOL ? data?.school ?? [] : activeGroup?.rows ?? [];

  const tabs = [...groups.map((g) => ({ id: g.id, label: g.name })), { id: SCHOOL, label: t('leaderboard.school') }];

  return (
    <>
      <PageHeader title={t('leaderboard.title')}>{t('leaderboard.studentSubtitle')}</PageHeader>

      {loading && <SkeletonCard lines={3} />}

      {data && (
        <>
          <section className="mb-6 grid gap-4 md:grid-cols-[1fr_1fr]">
            <div className="flex items-center gap-5 rounded-xl border border-line bg-card px-5 py-4">
              <RankBadge rank={data.me.rank} size={72} />
              <div>
                <p className="font-display text-2xl font-semibold text-ink">{t(`ranks.${data.me.rank.key}`)}</p>
                <p className="text-sm text-ink-soft">{t('home.xpValue', { xp: data.me.rank.xp })}</p>
                <p className="mt-1 text-xs text-ink-faint">
                  {data.me.rank.nextKey
                    ? t('leaderboard.toNext', { xp: data.me.rank.xpForNext - data.me.rank.xpIntoRank, rank: t(`ranks.${data.me.rank.nextKey}`) })
                    : t('leaderboard.topRank')}
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-card px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">{t('leaderboard.howTitle')}</p>
              <ul className="mt-2 space-y-1 text-sm text-ink-soft">
                <li>{t('leaderboard.howLesson')}</li>
                <li>{t('leaderboard.howBattle')}</li>
                <li>{t('leaderboard.howGrades')}</li>
              </ul>
            </div>
          </section>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="tablist">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={item.id === activeTab}
                  onClick={() => setTab(item.id)}
                  className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${item.id === activeTab ? 'border-mars bg-mars text-white' : 'border-line bg-card text-ink-soft hover:border-mars'}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="text-sm text-ink-soft">
              {activeTab === SCHOOL
                ? data.me.schoolPlace && t('leaderboard.placeOf', { place: data.me.schoolPlace, total: data.me.schoolTotal })
                : activeGroup?.place && t('leaderboard.placeOf', { place: activeGroup.place, total: activeGroup.rows.length })}
            </p>
          </div>

          <LeaderboardTable rows={rows} />
        </>
      )}
    </>
  );
};

export default Leaderboard;
