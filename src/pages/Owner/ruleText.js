// Texts of a rule of Mars, shared by the penalty form and the "My rules" page.

// The section of a rule: "3.7" -> "MENTOR_3" (penalty.section.MENTOR_3 = "Work discipline").
export const sectionKey = (rule) => `${rule.set}_${rule.number.split('.')[0]}`;

// What happens when the rule is broken: the text from the table, or the usual meaning of the level.
export const effectText = (t, rule, level = rule.levels[0]) => (
  rule.effect ? t(`penalty.effect.${rule.effect.key}`, { pct: rule.effect.pct }) : t(`penalty.consequence.${level}`)
);
