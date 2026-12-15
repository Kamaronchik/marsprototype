import { useTranslation } from 'react-i18next';
import { useFetch } from '../../lib/useFetch';
import LevelBadge from '../Owner/LevelBadge';
import { effectText, sectionKey } from '../Owner/ruleText';

// A mentor or a tutor reads the rules of Mars they must keep, grouped by section, with the level and what happens.
const MyRules = () => {
  const { t } = useTranslation();
  const { data, loading } = useFetch('/api/rules/mine');
  const rules = data?.rules ?? [];

  // Sections in the order of the table: 2, 3, 4, 5.
  const sections = [];
  for (const rule of rules) {
    const key = sectionKey(rule);
    let section = sections.find((s) => s.key === key);
    if (!section) {
      section = { key, rules: [] };
      sections.push(section);
    }
    section.rules.push(rule);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-2xl font-semibold text-ink">{t('penalty.myRulesTitle')}</h1>
      <p className="mt-1 text-sm text-ink-soft">{t('penalty.myRulesHint')}</p>

      {loading && <p className="mt-6 text-sm text-ink-faint">{t('common.loading')}</p>}

      {sections.map((section) => (
        <section key={section.key} className="mt-8">
          <h2 className="font-display text-lg font-semibold text-ink">{t(`penalty.section.${section.key}`)}</h2>
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-card">
            {section.rules.map((rule) => (
              <li key={rule.code} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink">
                    <span className="font-semibold">{rule.number}</span> · {t(`penalty.rule.${rule.code}`)}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-faint">{effectText(t, rule)}</p>
                </div>
                <div className="flex gap-1">
                  {rule.levels.map((level) => <LevelBadge key={level} level={level} />)}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

export default MyRules;
