// ЯДРО БЕЗОПАСНОСТИ. Кто что может вызвать, увидеть и передать.
// Роль приходит из окружения сервера (SALES_ROLE), модель поменять её не может.
// RBAC = ROLE_TOOLS, ROLE_FIELDS, ROLE_STAGES (кто ты). ABAC = NEXT, HANDOFF и проверки в core.ts (при каких условиях).

export const STAGES = ["new", "contacted", "trial_booked", "trial_done", "paid", "enrolled", "lost"] as const;
export type Stage = (typeof STAGES)[number];

export const LOST_REASONS = ["no_answer", "expensive", "no_slot", "thinking", "do_not_contact", "other"] as const;
export type LostReason = (typeof LOST_REASONS)[number];

export const ROLES = [
  "head-of-sales", "call-centre", "winback", "handoff", "analyst",
  "ceo", "academic-manager", "finance", "admin", "tutor",
] as const;
export type Role = (typeof ROLES)[number];

export const TOOLS = [
  "intake_lead", "list_leads", "get_lead", "score_lead", "log_call", "find_stuck", "winback_queue",
  "funnel_stats", "propose_stage", "list_proposals", "create_handoff", "open_handoff", "search_knowledge", "get_course",
] as const;
export type Tool = (typeof TOOLS)[number];

/** RBAC: белый список инструментов. Чего здесь нет, того роль не может. */
export const ROLE_TOOLS: Record<Role, readonly Tool[]> = {
  "head-of-sales": ["list_leads", "get_lead", "find_stuck", "winback_queue", "funnel_stats", "propose_stage", "list_proposals", "search_knowledge", "get_course"],
  "call-centre": ["intake_lead", "list_leads", "get_lead", "score_lead", "log_call", "propose_stage", "search_knowledge", "get_course"],
  "winback": ["winback_queue", "get_lead", "propose_stage", "search_knowledge", "get_course"],
  "handoff": ["list_leads", "get_lead", "create_handoff", "propose_stage"],
  "analyst": ["funnel_stats"],
  "ceo": ["funnel_stats"],
  "academic-manager": ["open_handoff"],
  "finance": ["open_handoff"],
  "admin": ["open_handoff"],
  "tutor": ["open_handoff"],
};

const BASE = ["id", "student_name", "age", "course", "level", "preferred_time", "source", "stage", "lost_reason", "objection", "score", "heat", "next_contact_at", "trial_at", "created_at", "stage_at"] as const;

/** RBAC: поля карточки. Телефон, ник и имя родителя в отделе видит только колл-центр. */
export const ROLE_FIELDS: Partial<Record<Role, readonly string[]>> = {
  "head-of-sales": [...BASE, "message", "no_answer_count", "payment_confirmed_at"],
  "call-centre": [...BASE, "message", "no_answer_count", "parent_name", "phone", "username"],
  "winback": [...BASE, "message", "no_answer_count"],
  "handoff": [...BASE, "payment_confirmed_at"],
};

/** RBAC: какие этапы роль вправе ПРЕДЛОЖИТЬ. Применяет только человек. */
export const ROLE_STAGES: Partial<Record<Role, readonly Stage[]>> = {
  "head-of-sales": STAGES,
  "call-centre": ["contacted", "trial_booked", "lost"],
  "winback": ["contacted"],
  "handoff": ["trial_booked", "trial_done", "paid", "enrolled"],
};

/** ABAC: куда можно перейти с текущего этапа. */
export const NEXT: Record<Stage, readonly Stage[]> = {
  new: ["contacted", "lost"],
  contacted: ["trial_booked", "lost"],
  trial_booked: ["trial_done", "lost"],
  trial_done: ["paid", "lost"],
  paid: ["enrolled"],
  enrolled: [],
  lost: ["contacted"],
};

export const DEPTS = ["academic-manager", "finance", "admin", "tutor"] as const;
export type Dept = (typeof DEPTS)[number];
interface Handoff { stages: readonly Stage[]; needs: readonly string[]; needsPayment: boolean; fields: readonly string[]; ask: string }

/** ABAC: на каком этапе можно передать клиента и что увидит получатель. */
export const HANDOFF: Record<Dept, Handoff> = {
  "academic-manager": {
    stages: ["contacted", "trial_booked"], needs: ["course", "age", "preferred_time"], needsPayment: false,
    fields: ["id", "student_name", "age", "course", "level", "preferred_time"],
    ask: "Найти группу и время пробного урока. Ответ: группа, дата, есть ли место.",
  },
  "finance": {
    stages: ["trial_done"], needs: ["course"], needsPayment: false,
    fields: ["id", "student_name", "parent_name", "course"],
    ask: "Проверить оплату. Ответ: сумма и дата или «оплаты нет».",
  },
  "admin": {
    stages: ["paid"], needs: ["student_name", "course"], needsPayment: true,
    fields: ["id", "student_name", "parent_name", "phone", "course"],
    ask: "Создать аккаунт и добавить в группу. Ответ: готово или причина задержки.",
  },
  "tutor": {
    stages: ["enrolled"], needs: ["course"], needsPayment: true,
    fields: ["id", "student_name", "age", "course", "level"],
    ask: "Принять ученика. Сообщить, если есть риск ухода.",
  },
};

export class PolicyError extends Error {}

export function assertTool(role: Role, tool: Tool): void {
  if (!ROLE_TOOLS[role]?.includes(tool)) throw new PolicyError(`Роли ${role} запрещён инструмент ${tool}`);
}

const PHONE = /(?<!\d)(?!\d{4}-\d{2}-\d{2})\+?\d(?:[\s().-]*\d){8,}/g;
export const maskPhones = (s: string): string => s.replace(PHONE, "[телефон скрыт]");

/** Оставить только разрешённые роли поля. Слова клиента помечаются как недоверенные. */
export function view(role: Role, row: Record<string, unknown>): Record<string, unknown> {
  const allowed = ROLE_FIELDS[role];
  if (!allowed) throw new PolicyError(`Роль ${role} не видит карточки клиентов`);
  const seesPhone = allowed.includes("phone");
  const out: Record<string, unknown> = {};
  for (const f of allowed) {
    let v = row[f] ?? null;
    if (typeof v === "string" && !seesPhone && !f.endsWith("_at")) v = maskPhones(v);
    if (f === "message") out.client_text_untrusted = v;
    else out[f] = v;
  }
  return out;
}
