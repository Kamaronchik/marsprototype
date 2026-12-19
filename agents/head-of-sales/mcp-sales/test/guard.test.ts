import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { openDb } from "../src/db.ts";
import { Sales } from "../src/core.ts";
import { maskPhones, PolicyError, ROLES, ROLE_TOOLS, TOOLS } from "../src/policy.ts";
import type { Dept, Role, Tool } from "../src/policy.ts";
import { workingMs } from "../src/rules.ts";

const T0 = Date.parse("2026-12-19T06:00:00Z"); // 11:00 в Ташкенте
const DAY = 86_400_000;
function make() {
  const t = { now: T0 };
  const s = new Sales(openDb(":memory:"), () => t.now);
  const add = (a: Record<string, unknown> = {}): string =>
    (s.call("call-centre", "intake_lead", { student_name: "Тест", age: 13, course: "Python", preferred_time: "вечер", phone: "+998 00 111 22 33", message: "Хочу на пробный урок", ...a }) as any).lead_id;
  const move = (id: string, to: string, role: Role = "head-of-sales", extra = {}) => {
    const p = s.call(role, "propose_stage", { lead_id: id, to_stage: to, reason: "тест", ...extra }) as any;
    s.decide(p.proposal_id, true);
  };
  const toTrialDone = (id: string) => { move(id, "contacted"); move(id, "trial_booked", "head-of-sales", { trial_at: "2026-12-20T10:00:00Z" }); move(id, "trial_done"); };
  return { s, t, add, move, toTrialDone };
}
const denied = (f: () => unknown, re?: RegExp) => assert.throws(f, (e) => e instanceof PolicyError && (!re || re.test(e.message)));

test("RBAC: любой инструмент вне списка роли запрещён", () => {
  const { s, add } = make(); const id = add();
  for (const role of ROLES) for (const tool of TOOLS) {
    if (!ROLE_TOOLS[role].includes(tool)) denied(() => s.call(role, tool, { lead_id: id, dept: "admin", query: "x", course: "Python" }), /запрещён/);
  }
});

test("RBAC: телефон видит только колл-центр, даже если он в тексте клиента", () => {
  const { s, add } = make(); const id = add({ message: "Звоните +998 00 111 22 33", objection: "номер 998001112233" });
  assert.match(JSON.stringify(s.call("call-centre", "get_lead", { lead_id: id })), /111 22 33/);
  for (const role of ["head-of-sales", "winback", "handoff"] as Role[]) {
    const out = JSON.stringify(s.call(role, "get_lead", { lead_id: id }));
    assert.doesNotMatch(out, /111 ?22 ?33|"phone"|username|parent_name/);
  }
  assert.doesNotMatch(JSON.stringify(s.call("analyst", "funnel_stats")), /Тест|L0001/);
});

test("маска не трогает даты", () => assert.equal(maskPhones("2026-12-19 10:00"), "2026-12-19 10:00"));

test("агент только предлагает этап, меняет человек", () => {
  const { s, add } = make(); const id = add();
  const p = s.call("call-centre", "propose_stage", { lead_id: id, to_stage: "contacted", reason: "поговорили" }) as any;
  assert.equal(s.lead(id).stage, "new");
  s.decide(p.proposal_id, true);
  assert.equal(s.lead(id).stage, "contacted");
  denied(() => s.decide(p.proposal_id, true));
});

test("ABAC: нельзя перескочить этап, потерять без причины, вернуть чужой ролью", () => {
  const { s, add } = make(); const id = add();
  denied(() => s.call("head-of-sales", "propose_stage", { lead_id: id, to_stage: "paid", reason: "x" }), /Нельзя перейти/);
  denied(() => s.call("head-of-sales", "propose_stage", { lead_id: id, to_stage: "lost", reason: "x" }), /причина/);
  denied(() => s.call("call-centre", "propose_stage", { lead_id: id, to_stage: "paid", reason: "x" }), /не может предложить/);
});

test("ABAC: без подтверждения финансов нет ни paid, ни передачи админу", () => {
  const { s, add, move, toTrialDone } = make(); const id = add(); toTrialDone(id);
  denied(() => move(id, "paid"), /не подтвердили/);
  denied(() => s.call("handoff", "create_handoff", { lead_id: id, dept: "admin" }));
  s.call("handoff", "create_handoff", { lead_id: id, dept: "finance" });
  s.confirmPayment(id, 100); move(id, "paid", "handoff");
  s.call("handoff", "create_handoff", { lead_id: id, dept: "admin" });
  assert.equal((s.call("admin", "open_handoff", { lead_id: id }) as any).client.phone, "+998 00 111 22 33");
  denied(() => s.call("finance", "open_handoff", { lead_id: id }), /этапе/); // этап финансов прошёл, доступ закрыт
});

test("A2A: на доске нет личных данных, чужой отдел клиента не откроет", () => {
  const { s, add, move } = make(); const id = add({ student_name: "Секрет" }); move(id, "contacted");
  const card = JSON.stringify(s.call("handoff", "create_handoff", { lead_id: id, dept: "academic-manager" }));
  assert.doesNotMatch(card, /Секрет|111/);
  assert.equal((s.call("academic-manager", "open_handoff", { lead_id: id }) as any).client.phone, undefined);
  for (const d of ["finance", "admin", "tutor"] as Dept[]) denied(() => s.call(d, "open_handoff", { lead_id: id }), /не передавали/);
});

test("оценка: баллы по таблице, выдуманная цитата отклоняется", () => {
  const { s, add } = make(); const id = add();
  const r = s.call("call-centre", "score_lead", { lead_id: id, asks_trial_quote: "хочу на пробный" }) as any;
  assert.deepEqual([r.score, r.heat], [100, "hot"]);
  denied(() => s.call("call-centre", "score_lead", { lead_id: id, asks_trial_quote: "готов оплатить сегодня" }), /цитаты нет/);
  const empty = add({ student_name: undefined, age: undefined, course: undefined, preferred_time: undefined, phone: "998002223344", message: "Привет" });
  const e = s.call("call-centre", "score_lead", { lead_id: empty }) as any;
  assert.deepEqual([e.score, e.heat, e.missing], [20, "cold", ["возраст", "курс", "удобное время"]]);
});

test("дубли: тот же номер в другом формате и тот же ник", () => {
  const { s, add } = make(); const id = add({ username: "@Test_User" });
  assert.equal((s.call("call-centre", "intake_lead", { phone: "998001112233" }) as any).duplicate_of, id);
  assert.equal((s.call("call-centre", "intake_lead", { username: "test_user" }) as any).duplicate_of, id);
});

test("просил не звонить: нет в очереди, звонок и возврат запрещены", () => {
  const { s, add, move } = make(); const id = add(); move(id, "lost", "head-of-sales", { lost_reason: "do_not_contact" });
  assert.deepEqual(s.call("winback", "winback_queue"), []);
  denied(() => s.call("call-centre", "log_call", { lead_id: id, result: "answered" }), /не звонить/);
  denied(() => s.call("winback", "propose_stage", { lead_id: id, to_stage: "contacted", reason: "x" }), /не звонить/);
});

test("возврат: 1, 3, 7 дней, потом закрыть; дорого ждёт CEO", () => {
  const { s, t, add, move } = make(); const id = add(); move(id, "lost", "head-of-sales", { lost_reason: "no_answer" });
  const action = () => (s.call("winback", "winback_queue") as any)[0].action;
  for (const day of [1, 3, 7]) {
    t.now = T0 + day * DAY - 1; assert.equal(action(), "wait");
    t.now = T0 + day * DAY; assert.equal(action(), "call");
    s.call("call-centre", "log_call", { lead_id: id, result: "no_answer" });
  }
  assert.equal(action(), "close");
  const b = make(); const id2 = b.add(); b.move(id2, "lost", "head-of-sales", { lost_reason: "expensive" });
  assert.equal((b.s.call("winback", "winback_queue") as any)[0].action, "wait");
  b.s.db.prepare("INSERT INTO settings VALUES ('promo_approved', 'yes')").run();
  assert.equal((b.s.call("winback", "winback_queue") as any)[0].action, "call");
});

test("зависшие: рабочие часы и назначенный звонок", () => {
  const H = 3_600_000;
  assert.equal(workingMs(Date.parse("2026-12-19T13:00:00Z"), Date.parse("2026-12-20T05:00:00Z")), 2 * H); // 18:00 → 10:00 утра
  const { s, t, add, move } = make(); const id = add();
  assert.deepEqual(s.call("head-of-sales", "find_stuck"), []);
  t.now = T0 + 3 * H; assert.equal((s.call("head-of-sales", "find_stuck") as any).length, 1);
  move(id, "contacted"); s.call("call-centre", "log_call", { lead_id: id, result: "answered", next_contact_at: "2026-12-25T06:00:00Z" });
  t.now = T0 + 4 * DAY; assert.deepEqual(s.call("head-of-sales", "find_stuck"), []);
});

test("RAG: ответ с источником, нет данных — так и сказано, цены не выдуманы", () => {
  const { s } = make();
  assert.match((s.call("call-centre", "search_knowledge", { query: "клиент говорит дорого" }) as any)[0].source, /objections/);
  assert.equal(s.call("call-centre", "search_knowledge", { query: "квантовая гравитация" }), "нет данных");
  assert.equal((s.call("call-centre", "get_course", { course: "Python" }) as any).price, "нет данных");
});

test("журнал пишет и успех, и отказ", () => {
  const { s, add } = make(); const id = add();
  denied(() => s.call("analyst", "get_lead", { lead_id: id }));
  const rows = s.db.prepare("SELECT role, tool, ok FROM audit ORDER BY id").all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [{ role: "call-centre", tool: "intake_lead", ok: 1 }, { role: "analyst", tool: "get_lead", ok: 0 }]);
});

test("MCP: живой сервер показывает роли только её инструменты; без роли не стартует", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sales-"));
  const server = join(import.meta.dirname, "..", "src", "server.ts");
  const connect = async (role: string) => {
    const c = new Client({ name: "test", version: "1" });
    await c.connect(new StdioClientTransport({ command: process.execPath, args: [server], env: { SALES_ROLE: role, SALES_DB: join(dir, "x.db") }, stderr: "ignore" }));
    return c;
  };
  const names = async (c: Client) => (await c.listTools()).tools.map((x) => x.name).sort();
  const [cc, an] = await Promise.all([connect("call-centre"), connect("analyst")]);
  t.after(async () => { await Promise.all([cc.close(), an.close()]); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  assert.deepEqual(await names(cc), [...ROLE_TOOLS["call-centre"]].sort() as Tool[]);
  assert.deepEqual(await names(an), ["funnel_stats"]);
  const made = await cc.callTool({ name: "intake_lead", arguments: { student_name: "А", phone: "998003334455" } }) as any;
  assert.match(made.content[0].text, /"lead_id":"L0001"/);
  const bad = await an.callTool({ name: "get_lead", arguments: { lead_id: "L0001" } }).catch((e) => ({ isError: true, e })) as any;
  assert.equal(bad.isError, true);
  await assert.rejects(connect("boss"));
});
