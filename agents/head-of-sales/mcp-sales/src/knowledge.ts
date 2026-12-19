// RAG: поиск по файлам knowledge/. База маленькая, поэтому поиск по словам, без векторов.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./db.ts";
import type { Role } from "./policy.ts";
import type { Course } from "./rules.ts";

const DIR = join(ROOT, "knowledge");
interface Chunk { source: string; access: string[]; text: string; stems: string[] }
const stems = (s: string): string[] =>
  (s.toLowerCase().replaceAll("ё", "е").match(/[\p{L}\p{N}]{3,}/gu) ?? []).map((w) => w.slice(0, 5));

let cache: Chunk[] | undefined;
function chunks(): Chunk[] {
  return (cache ??= readdirSync(DIR).filter((f) => f.endsWith(".md")).flatMap((file) => {
    const raw = readFileSync(join(DIR, file), "utf8").replaceAll("\r\n", "\n");
    const access = /^access:\s*(.+)$/m.exec(raw)?.[1]?.split(",").map((s) => s.trim());
    if (!access) throw new Error(`knowledge/${file}: нет строки access`);
    return raw.split(/^## /m).slice(1).map((text) => ({
      source: `${file} › ${text.split("\n")[0]}`, access, text: text.trim(), stems: stems(text),
    }));
  }));
}

export function search(role: Role, query: string): { source: string; text: string }[] {
  const q = [...new Set(stems(query))];
  return chunks().filter((c) => c.access.includes(role))
    .map((c) => ({ c, hits: q.filter((w) => c.stems.includes(w)).length }))
    .filter((x) => x.hits > 0).sort((a, b) => b.hits - a.hits).slice(0, 3)
    .map(({ c }) => ({ source: c.source, text: c.text }));
}

export function findCourse(name: string | null): Course | undefined {
  const n = name?.trim().toLowerCase();
  if (!n) return undefined;
  const { courses } = JSON.parse(readFileSync(join(DIR, "courses.json"), "utf8")) as { courses: Course[] };
  return courses.find((c) => c.id === n || c.name.toLowerCase() === n);
}
