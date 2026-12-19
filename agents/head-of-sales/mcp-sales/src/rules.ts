// Правила без ИИ: баллы, сроки, возврат. Все числа здесь — предложения, утверждает Имрон.
import type { Stage } from "./policy.ts";

export interface Lead {
  id: string; student_name: string | null; parent_name: string | null; age: number | null;
  phone: string | null; username: string | null; course: string | null; level: string | null;
  preferred_time: string | null; source: string | null; message: string | null; objection: string | null;
  stage: Stage; lost_reason: string | null; no_answer_count: number; next_contact_at: string | null;
  trial_at: string | null; score: number | null; heat: string | null;
  payment_amount: number | null; payment_confirmed_at: string | null; created_at: string; stage_at: string;
}
export interface Course { id: string; name: string; age_min: number | null; age_max: number | null; price: number | null }

export const POINTS = { asks_trial: 35, contact: 20, age_fits: 20, course: 15, time: 10 };
export const HOT = 70, WARM = 40;
const HOUR = 3_600_000, DAY = 24 * HOUR;
const TZ = 5 * HOUR, OPEN = 9, CLOSE = 19; // Ташкент, рабочее время

export function score(lead: Lead, course: Course | undefined, asksTrial: boolean) {
  const reasons: string[] = [], missing: string[] = [];
  let total = 0;
  const add = (ok: boolean, pts: number, yes: string, no?: string) => {
    if (ok) { total += pts; reasons.push(`${yes}: +${pts}`); } else if (no) missing.push(no);
  };
  const min = course?.age_min, max = course?.age_max;
  const ageFits = lead.age != null && min != null && max != null && lead.age >= min && lead.age <= max;
  add(asksTrial, POINTS.asks_trial, "просит пробный или запись");
  add(!!(lead.phone || lead.username), POINTS.contact, "есть контакт", "контакт");
  add(ageFits, POINTS.age_fits, "возраст подходит", lead.age == null ? "возраст" : undefined);
  add(!!course, POINTS.course, "назван курс", "курс");
  add(!!lead.preferred_time, POINTS.time, "названо время", "удобное время");
  return { score: total, heat: total >= HOT ? "hot" : total >= WARM ? "warm" : "cold", reasons, missing };
}

/** Рабочие миллисекунды между двумя моментами (09:00–19:00 по Ташкенту). */
export function workingMs(from: number, to: number): number {
  let sum = 0;
  for (let d = Math.floor((from + TZ) / DAY) * DAY; d <= to + TZ; d += DAY) {
    const a = Math.max(from + TZ, d + OPEN * HOUR), b = Math.min(to + TZ, d + CLOSE * HOUR);
    if (b > a) sum += b - a;
  }
  return sum;
}

export function stuck(lead: Lead, now: number): string | null {
  const since = Date.parse(lead.stage_at);
  if (lead.next_contact_at && Date.parse(lead.next_contact_at) > now) return null; // звонок уже назначен
  switch (lead.stage) {
    case "new": return workingMs(since, now) > 2 * HOUR ? "новый, не связались больше 2 рабочих часов" : null;
    case "contacted": return now - since > 2 * DAY ? "после разговора нет шага больше 2 дней" : null;
    case "trial_booked": return now - Date.parse(lead.trial_at ?? lead.stage_at) > DAY ? "нет итога пробного больше 1 дня" : null;
    case "trial_done": return now - since > 2 * DAY ? "после пробного нет решения больше 2 дней" : null;
    case "paid": return now - since > DAY ? "оплатил, но не зачислен больше 1 дня" : null;
    default: return null;
  }
}

export interface Winback { action: "call" | "wait" | "close" | "manual"; due_at: string | null; why: string }
export function winback(lead: Lead, now: number, promoApproved: boolean): Winback | null {
  if (lead.stage !== "lost" || lead.lost_reason === "do_not_contact") return null;
  const n = lead.no_answer_count;
  const after = (days: number, why: string): Winback => {
    const due = Date.parse(lead.stage_at) + days * DAY;
    return { action: due <= now ? "call" : "wait", due_at: new Date(due).toISOString(), why };
  };
  switch (lead.lost_reason) {
    case "no_answer":
      return n >= 3 ? { action: "close", due_at: null, why: "3 попытки без ответа" } : after([1, 3, 7][n]!, `не отвечает, попытка ${n + 1} из 3`);
    case "thinking":
      return n >= 1 ? { action: "close", due_at: null, why: "думал, после повтора не ответил" } : after(3, "обещал подумать");
    case "expensive":
      return promoApproved ? { action: "call", due_at: null, why: "CEO утвердил акцию" } : { action: "wait", due_at: null, why: "дорого: ждём акцию от CEO" };
    case "no_slot": return { action: "manual", due_at: null, why: "спросить академ. менеджера о группе в нужное время" };
    default: return { action: "manual", due_at: null, why: "решает Имрон" };
  }
}
