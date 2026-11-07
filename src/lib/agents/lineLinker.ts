/**
 * Links a past question to the NCERT line(s) it tests when the word-matching linker (scripts/data/line_links.py) was
 * not sure enough (pure, tested). Code shortlists the lines; an AI picks the line(s) that state the tested fact (or
 * none); a second AI must agree that each picked line really states it. Links are saved as linked_by 'ai'
 * (the weekly loader only replaces 'auto' links). The answer key is never touched.
 */
import type { LLMRequest } from "@/lib/llm";
import { extractJson } from "./generator";

export interface LinkLine {
  id: string;
  chapterId: string;
  text: string;
}
export interface LinkQuestion {
  id: string;
  text: string; // stem + correct option(s)
  chapterId: string | null;
}

const STOP = new Set(
  "the and for with that this which from are was were been have has had not but all any can its their them they these those into onto than then there where when what who whom whose also such only both each other some most more less very many much one two three four given following correct incorrect statement statements option options choose answer below above true false regarding about between among during after before under over".split(" "),
);
const toks = (s: string) => (s.toLowerCase().match(/[a-z][a-z0-9]{2,}/g) ?? []).filter((w) => !STOP.has(w));

/** Shortlist: the k lines sharing the rarest words with the question (lines of its chapter count 25% more). */
export function shortlist(q: LinkQuestion, pool: LinkLine[], k = 10): LinkLine[] {
  const df = new Map<string, number>();
  const lineToks = pool.map((l) => new Set(toks(l.text)));
  for (const s of lineToks) for (const w of s) df.set(w, (df.get(w) ?? 0) + 1);
  const n = pool.length || 1;
  const qw = new Set(toks(q.text));
  return pool
    .map((l, i) => {
      let s = 0;
      for (const w of lineToks[i]) if (qw.has(w)) s += Math.log(1 + n / (df.get(w) ?? 1));
      s /= Math.sqrt(Math.max(4, lineToks[i].size));
      if (q.chapterId && l.chapterId === q.chapterId) s *= 1.25;
      return { l, s };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((x) => x.l);
}

export function linkRequest(items: { q: LinkQuestion; cands: LinkLine[] }[]): LLMRequest {
  return {
    system: [
      "You link NEET past questions to the NCERT textbook. For each question you get its text with the correct answer, and numbered NCERT lines.",
      "Pick the line(s) (1 to 3) that state the fact or idea the question tests — what a student must know to answer it. If none of the lines states it, pick none.",
      'Return JSON only: {"l":[{"id":"<question id>","lines":[<numbers>]}]} with every question once.',
    ].join("\n"),
    messages: [
      {
        role: "user",
        content: items
          .map(({ q, cands }) => `### ${q.id}\n${q.text}\n${cands.map((c, i) => `${i + 1}. ${c.text.replace(/\s+/g, " ").slice(0, 300)}`).join("\n")}`)
          .join("\n\n"),
      },
    ],
    json: true,
    maxTokens: 1200,
    temperature: 0,
  };
}

/** The writer's picks as line ids (unknown numbers dropped, at most 3). */
export function parseLinks(raw: string, items: { q: LinkQuestion; cands: LinkLine[] }[]): Map<string, LinkLine[]> {
  const j = extractJson(raw) as { l?: { id?: unknown; lines?: unknown }[] } | null;
  const byId = new Map(items.map((x) => [x.q.id, x.cands]));
  const out = new Map<string, LinkLine[]>();
  for (const r of j?.l ?? []) {
    const cands = typeof r?.id === "string" ? byId.get(r.id) : undefined;
    if (!cands || !Array.isArray(r.lines)) continue;
    const picked = [...new Set((r.lines as unknown[]).map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= cands.length).slice(0, 3);
    out.set(r.id as string, picked.map((n) => cands[n - 1]));
  }
  return out;
}

export function linkCheckRequest(items: { q: LinkQuestion; lines: LinkLine[] }[]): LLMRequest {
  return {
    system: [
      "You check links between NEET questions and NCERT lines. For each question say ok = true only if EVERY listed line states (part of) the fact the question tests, so a student who learnt these lines could answer it.",
      'Return JSON only: {"c":[{"id":"<question id>","ok":true|false}]} with every question once.',
    ].join("\n"),
    messages: [{ role: "user", content: items.map(({ q, lines }) => `### ${q.id}\n${q.text}\nLINES:\n${lines.map((l) => `- ${l.text.replace(/\s+/g, " ").slice(0, 300)}`).join("\n")}`).join("\n\n") }],
    json: true,
    maxTokens: 600,
    temperature: 0,
  };
}

export function parseLinkCheck(raw: string): Set<string> {
  const j = extractJson(raw) as { c?: { id?: unknown; ok?: unknown }[] } | null;
  return new Set((j?.c ?? []).filter((c) => c?.ok === true && typeof c.id === "string").map((c) => c.id as string));
}
