import { useTranslation } from 'react-i18next';
import { ChevronUp } from 'lucide-react';

const RANK_ORDER = ['cadet', 'pilot', 'navigator', 'commander'];

// Colour of the place: gold, silver and bronze for the first three.
const placeTone = (place) => {
  if (place === 1) return 'bg-ochre-tint text-ochre';
  if (place === 2) return 'bg-line text-ink-soft';
  if (place === 3) return 'bg-brick-tint text-brick';
  return 'text-ink-faint';
};

// A list of students by XP: place, name, rank stripes and XP. A row with isMe is the viewer's own.
const LeaderboardTable = ({ rows }) => {
  const { t } = useTranslation();

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-ink-faint/40 bg-card px-6 py-14 text-center">
        <p className="font-display text-xl font-semibold text-ink">{t('leaderboard.empty')}</p>
      </div>
    );
  }

  return (
    <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
      {rows.map((row) => {
        const isMe = !!row.isMe;
        const stripes = RANK_ORDER.indexOf(row.rankKey) + 1;
        return (
          <li key={row.id} className={`flex items-center gap-4 px-5 py-3 ${isMe ? 'bg-mars-tint/60' : ''}`}>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold ${placeTone(row.place)}`}>
              {row.place}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">
                {row.name}
                {isMe && <span className="ml-2 text-xs font-semibold uppercase tracking-wider text-mars">{t('leaderboard.you')}</span>}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-ink-faint">
                <span className="flex flex-col text-mars" aria-hidden="true">
                  {Array.from({ length: stripes }, (_, i) => <ChevronUp key={i} size={10} strokeWidth={3.2} className="-my-[3px]" />)}
                </span>
                {t(`ranks.${row.rankKey}`)}
              </p>
            </div>
            <span className="shrink-0 font-display text-lg font-semibold text-ink">{t('home.xpValue', { xp: row.xp })}</span>
          </li>
        );
      })}
    </ol>
  );
};

export default LeaderboardTable;
