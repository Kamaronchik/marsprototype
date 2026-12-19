// Пульт Имрона. В MCP этих действий нет, а терминал агентам отключён.
import { openDb } from "./db.ts";
import { Sales } from "./core.ts";

const [cmd, a, b] = process.argv.slice(2);
const s = new Sales(openDb());
try {
  if (cmd === "list") {
    console.table(s.db.prepare(`SELECT p.id, p.lead_id, l.stage AS now, p.to_stage, p.role, p.reason
      FROM proposals p JOIN leads l ON l.id = p.lead_id WHERE p.status = 'pending'`).all());
  } else if (cmd === "yes" || cmd === "no") {
    s.decide(Number(a), cmd === "yes");
    console.log(cmd === "yes" ? "Применено" : "Отклонено");
  } else if (cmd === "payment") {
    s.confirmPayment(a!, Number(b));
    console.log("Оплата подтверждена");
  } else if (cmd === "log") {
    console.table(s.db.prepare("SELECT at, role, tool, lead_id, ok, error FROM audit ORDER BY id DESC LIMIT 30").all());
  } else {
    console.log("npm run approve -- list | yes ID | no ID | payment КЛИЕНТ СУММА | log");
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
