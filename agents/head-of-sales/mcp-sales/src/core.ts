import type { DatabaseSync } from "node:sqlite";
import { assertTool, DEPTS, HANDOFF, LOST_REASONS, NEXT, PolicyError, ROLE_STAGES, STAGES, view } from "./policy.ts";
import type { Dept, LostReason, Role, Stage, Tool } from "./policy.ts";
import { score, stuck, winback } from "./rules.ts";
import type { Lead } from "./rules.ts";
import { findCourse, search } from "./knowledge.ts";

type Args = Record<string, any>;
const phoneKey = (p?: string | null) => { const d = (p ?? "").replace(/\D/g, ""); return d.length >= 7 ? d.slice(-9) : null; };
const userKey = (u?: string | null) => u?.trim().replace(/^@/, "").toLowerCase() || null;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export class Sales {
  readonly db: DatabaseSync;
  readonly clock: () => number;
  constructor(db: DatabaseSync, clock: () => number = Date.now) { this.db = db; this.clock = clock; }

  private now(): string { return new Date(this.clock()).toISOString(); }
  private leads(): Lead[] { return this.db.prepare("SELECT * FROM leads ORDER BY created_at").all() as unknown as Lead[]; }
  lead(id: string): Lead {
    const row = this.db.prepare("SELECT * FROM leads WHERE id = ?").get(id);
    if (!row) throw new PolicyError(`Клиент ${id} не найден`);
    return row as unknown as Lead;
  }
  setting(key: string): string | null {
    return (this.db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined)?.value ?? null;
  }

  /** Единственный вход для агентов: проверка роли, выполнение, запись в журнал. */
  call(role: Role, tool: Tool, a: Args = {}): unknown {
    let error: string | null = null;
    try {
      assertTool(role, tool);
      return this.run(role, tool, a);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      this.db.prepare("INSERT INTO audit (at, role, tool, lead_id, ok, error) VALUES (?,?,?,?,?,?)")
        .run(this.now(), role, tool, typeof a.lead_id === "string" ? a.lead_id.slice(0, 40) : null, error ? 0 : 1, error);
    }
  }

  private run(role: Role, tool: Tool, a: Args): unknown {
    const now = this.clock();
    switch (tool) {
      case "intake_lead": return this.intake(a);
      case "list_leads":
        return this.leads().filter((l) => !a.stage || l.stage === a.stage).slice(0, a.limit ?? 20).map((l) => view(role, { ...l }));
      case "get_lead": return view(role, { ...this.lead(a.lead_id) });
      case "score_lead": return this.score(a);
      case "log_call": return this.logCall(role, a);
      case "find_stuck":
        return this.leads().flatMap((l) => { const why = stuck(l, now); return why ? [{ lead_id: l.id, stage: l.stage, since: l.stage_at, why }] : []; });
      case "winback_queue": {
        const promo = this.setting("promo_approved") === "yes";
        return this.leads().flatMap((l) => { const w = winback(l, now, promo); return w ? [{ lead_id: l.id, reason: l.lost_reason, ...w }] : []; });
      }
      case "funnel_stats": return this.stats();
      case "propose_stage": return this.propose(role, a);
      case "list_proposals":
        return this.db.prepare("SELECT id, lead_id, role, to_stage, reason, status, at FROM proposals WHERE status = 'pending'").all();
      case "create_handoff": return this.handoff(a);
      case "open_handoff": return this.openHandoff(role, a);
      case "search_knowledge": { const found = search(role, String(a.query)); return found.length ? found : "нет данных"; }
      case "get_course": { const c = findCourse(a.course); return c ? { ...c, price: c.price ?? "нет данных" } : "нет данных"; }
    }
  }

  private intake(a: Args) {
    const pk = phoneKey(a.phone), uk = userKey(a.username);
    if (a.phone && !pk) throw new PolicyError("Телефон неполный, уточни номер");
    const dup = this.db.prepare("SELECT id, stage FROM leads WHERE phone_key = ? OR username_key = ?").get(pk, uk) as { id: string; stage: string } | undefined;
    if (dup) return { created: false, duplicate_of: dup.id, stage: dup.stage };
    const now = this.now();
    const { id } = this.db.prepare(`INSERT INTO leads
      (id, student_name, parent_name, age, phone, phone_key, username, username_key, course, level, preferred_time, source, message, objection, created_at, stage_at)
      VALUES ((SELECT 'L' || printf('%04d', coalesce(max(CAST(substr(id, 2) AS INTEGER)), 0) + 1) FROM leads), ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`)
      .get(a.student_name ?? null, a.parent_name ?? null, a.age ?? null, a.phone ?? null, pk, a.username ?? null, uk,
        a.course ?? null, a.level ?? null, a.preferred_time ?? null, a.source ?? null, a.message ?? null, a.objection ?? null, now, now) as { id: string };
    return { created: true, lead_id: id, duplicate_of: null };
  }

  private score(a: Args) {
    const l = this.lead(a.lead_id);
    const quote = a.asks_trial_quote ? norm(a.asks_trial_quote) : "";
    // Модель обязана показать слова клиента. Нет такой цитаты в тексте — баллов нет.
    if (quote && (quote.length < 4 || !norm(l.message ?? "").includes(quote))) throw new PolicyError("Такой цитаты нет в сообщении клиента");
    const r = score(l, findCourse(l.course), !!quote);
    this.db.prepare("UPDATE leads SET score = ?, heat = ? WHERE id = ?").run(r.score, r.heat, l.id);
    return { lead_id: l.id, ...r };
  }

  private logCall(role: Role, a: Args) {
    const l = this.lead(a.lead_id);
    if (l.lost_reason === "do_not_contact") throw new PolicyError("Клиент просил не звонить");
    if (a.next_contact_at && !(Date.parse(a.next_contact_at) > this.clock())) throw new PolicyError("Дата следующего контакта должна быть в будущем");
    const next = a.next_contact_at ? new Date(a.next_contact_at).toISOString() : null;
    this.db.prepare("UPDATE leads SET no_answer_count = ?, next_contact_at = ?, objection = coalesce(?, objection) WHERE id = ?")
      .run(a.result === "no_answer" ? l.no_answer_count + 1 : 0, next, a.objection ?? null, l.id);
    this.db.prepare("INSERT INTO notes (lead_id, role, text, at) VALUES (?,?,?,?)").run(l.id, role, `${a.result}: ${a.note ?? ""}`, this.now());
    return { lead_id: l.id, saved: true, next_contact_at: next };
  }

  private checkTransition(l: Lead, to: Stage, lostReason?: string | null) {
    if (l.lost_reason === "do_not_contact") throw new PolicyError("Клиент просил не звонить, карточка закрыта");
    if (!NEXT[l.stage].includes(to)) throw new PolicyError(`Нельзя перейти ${l.stage} → ${to}`);
    if (to === "lost" && !LOST_REASONS.includes(lostReason as LostReason)) throw new PolicyError("Для lost нужна причина");
    if (to === "paid" && !l.payment_confirmed_at) throw new PolicyError("Финансы не подтвердили оплату");
  }

  private propose(role: Role, a: Args) {
    const to = a.to_stage as Stage;
    if (!STAGES.includes(to) || !ROLE_STAGES[role]?.includes(to)) throw new PolicyError(`Роль ${role} не может предложить этап ${to}`);
    this.checkTransition(this.lead(a.lead_id), to, a.lost_reason);
    const trial = a.trial_at ? Date.parse(a.trial_at) : NaN;
    if (to === "trial_booked" && Number.isNaN(trial)) throw new PolicyError("Для пробного нужна дата trial_at");
    const r = this.db.prepare("INSERT INTO proposals (lead_id, role, to_stage, reason, lost_reason, trial_at, at) VALUES (?,?,?,?,?,?,?)")
      .run(a.lead_id, role, to, a.reason ?? null, a.lost_reason ?? null, Number.isNaN(trial) ? null : new Date(trial).toISOString(), this.now());
    return { proposal_id: Number(r.lastInsertRowid), status: "pending", note: "Этап НЕ изменён. Ждёт решения Имрона." };
  }

  private checkHandoff(dept: Dept, l: Lead) {
    const h = HANDOFF[dept];
    if (!h.stages.includes(l.stage)) throw new PolicyError(`Отделу ${dept} клиент доступен на этапе ${h.stages.join(" или ")}, сейчас ${l.stage}`);
    if (h.needsPayment && !l.payment_confirmed_at) throw new PolicyError("Финансы не подтвердили оплату");
  }

  private handoff(a: Args) {
    const dept = a.dept as Dept;
    if (!DEPTS.includes(dept)) throw new PolicyError(`Нет отдела ${dept}`);
    const l = this.lead(a.lead_id), h = HANDOFF[dept];
    this.checkHandoff(dept, l);
    const missing = h.needs.filter((f) => (l as unknown as Args)[f] == null);
    if (missing.length) throw new PolicyError(`Не хватает: ${missing.join(", ")}`);
    this.db.prepare("INSERT OR REPLACE INTO handoffs (lead_id, dept, at) VALUES (?,?,?)").run(l.id, dept, this.now());
    // Доску Kanban читают все агенты, поэтому в карточке только номер клиента.
    return { kanban_card: { assignee: dept, title: `Клиент ${l.id}: ${dept}`, body: `${h.ask}\nДанные: open_handoff, lead_id ${l.id}.\nСрок: 1 день.` } };
  }

  private openHandoff(role: Role, a: Args) {
    const dept = role as Dept;
    if (!this.db.prepare("SELECT 1 FROM handoffs WHERE lead_id = ? AND dept = ?").get(a.lead_id, dept)) throw new PolicyError("Этого клиента вам не передавали");
    const l = this.lead(a.lead_id);
    this.checkHandoff(dept, l); // доступ действует, только пока клиент на этапе этого отдела
    return { task: HANDOFF[dept].ask, client: Object.fromEntries(HANDOFF[dept].fields.map((f) => [f, (l as unknown as Args)[f] ?? null])) };
  }

  private stats() {
    const all = this.leads();
    const count = (key: (l: Lead) => string | null) => {
      const m: Record<string, number> = {};
      for (const l of all) { const k = key(l); if (k) m[k] = (m[k] ?? 0) + 1; }
      return m;
    };
    const paid = all.filter((l) => l.payment_confirmed_at).length;
    const plan = this.setting("plan_paid");
    return {
      total: all.length, by_stage: count((l) => l.stage), by_source: count((l) => l.source ?? "не указан"), lost_reasons: count((l) => l.lost_reason),
      paid, conversion_percent: all.length ? Math.round((paid / all.length) * 1000) / 10 : "нет данных",
      plan_paid: plan ? Number(plan) : "нет данных",
    };
  }

  // ---- Только для человека: src/approve.ts. Через MCP недоступно. ----
  decide(proposalId: number, yes: boolean): void {
    const p = this.db.prepare("SELECT * FROM proposals WHERE id = ? AND status = 'pending'").get(proposalId) as Args | undefined;
    if (!p) throw new PolicyError(`Нет открытого предложения ${proposalId}`);
    const now = this.now();
    if (yes) {
      this.checkTransition(this.lead(p.lead_id), p.to_stage, p.lost_reason); // клиент мог измениться, пока предложение ждало
      this.db.prepare(`UPDATE leads SET stage = ?, stage_at = ?, lost_reason = ?, next_contact_at = NULL, trial_at = coalesce(?, trial_at),
        no_answer_count = CASE WHEN ? = 'contacted' THEN 0 ELSE no_answer_count END WHERE id = ?`)
        .run(p.to_stage, now, p.to_stage === "lost" ? p.lost_reason : null, p.trial_at, p.to_stage, p.lead_id);
    }
    this.db.prepare("UPDATE proposals SET status = ?, decided_at = ? WHERE id = ?").run(yes ? "approved" : "rejected", now, proposalId);
  }
  confirmPayment(leadId: string, amount: number): void {
    if (!Number.isInteger(amount) || amount <= 0) throw new PolicyError("Сумма должна быть целым числом больше нуля");
    if (this.lead(leadId).stage !== "trial_done") throw new PolicyError("Оплату подтверждают после пробного урока");
    this.db.prepare("UPDATE leads SET payment_amount = ?, payment_confirmed_at = ? WHERE id = ?").run(amount, this.now(), leadId);
  }
}
