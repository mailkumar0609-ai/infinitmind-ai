/**
 * A chapter's top misunderstandings (pure, tested): the many single-question traps of the mistake map
 * (trapTagger.ts) grouped into the 5–15 misunderstandings NEET keeps testing in this chapter, each with the right idea
 * that fixes it and the past questions that test it. This is what the AI teacher warns about in class and re-explains
 * when a student falls for one.
 *
 *   clusterRequest()  the writer groups the chapter's traps (each with its question and option ref)
 *   checkClusters()   code: only known refs, each ref in one group at most, 2+ refs a group, sane lengths, enough of
 *                     the traps covered
 *   clusterCheckRequest()  a second AI judges each group: same misunderstanding throughout, and the fix is right.
 *                     Groups it rejects are dropped; the rest are kept.
 */
import type { LLMRequest } from "@/lib/llm";
import { extractJson } from "./generator";

export const CLUSTER_VERSION = "clusters-v1";
export const MIN_TRAPS = 12;
export interface ChapterTrap {
  ref: string; // "<question id>:<label>"
  trap: string;
  kind: string;
}
export interface Misconception {
  name: string;
  fix: string;
  refs: string[];
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function clusterRequest(chapterName: string, traps: ChapterTrap[]): LLMRequest {
  return {
    system: [
      `You are the most experienced NEET teacher in India. Below are the reasons students picked wrong options in past NEET questions of the chapter "${chapterName}". Each has a ref.`,
      "Group them into the 5 to 15 misunderstandings that NEET keeps testing in this chapter, most frequent first.",
      "For each group: name = the misunderstanding as a student's mistake (4 to 12 words, e.g. 'Mixes up the sites of light and dark reactions'); fix = the correct idea that clears it (8 to 30 words, a fact from NCERT); refs = the refs that are truly this mistake (at least 2).",
      "A ref goes in one group at most. Leave out refs that fit no group.",
      'Return JSON only: {"m":[{"name":"...","fix":"...","refs":["..."]}]}',
    ].join("\n"),
    messages: [{ role: "user", content: JSON.stringify(traps.map((t) => ({ ref: t.ref, kind: t.kind, why_picked: t.trap }))) }],
    json: true,
    maxTokens: 4000,
    temperature: 0,
  };
}

export function checkClusters(raw: string, traps: ChapterTrap[]): { groups: Misconception[] } | { why: string } {
  const j = extractJson(raw) as { m?: { name?: unknown; fix?: unknown; refs?: unknown }[] } | null;
  const known = new Set(traps.map((t) => t.ref));
  const used = new Set<string>();
  const groups: Misconception[] = [];
  for (const g of j?.m ?? []) {
    const name = typeof g?.name === "string" ? g.name.trim() : "";
    const fix = typeof g?.fix === "string" ? g.fix.trim() : "";
    const refs = Array.isArray(g?.refs) ? [...new Set((g.refs as unknown[]).map(String))] : [];
    if (words(name) < 3 || words(name) > 15 || words(fix) < 6 || words(fix) > 36) continue;
    if (refs.some((r) => !known.has(r) || used.has(r)) || refs.length < 2) continue;
    refs.forEach((r) => used.add(r));
    groups.push({ name, fix, refs });
  }
  if (groups.length < 3) return { why: "too few groups" };
  if (used.size < traps.length * 0.4) return { why: "too few traps covered" };
  return { groups: groups.sort((a, b) => b.refs.length - a.refs.length).slice(0, 15) };
}

export function clusterCheckRequest(chapterName: string, groups: Misconception[], traps: ChapterTrap[]): LLMRequest {
  const text = new Map(traps.map((t) => [t.ref, t.trap]));
  return {
    system: [
      `You check a list of common NEET misunderstandings for the chapter "${chapterName}".`,
      "For each group say ok = true only if (1) every listed student reason really is this misunderstanding, and (2) the fix is scientifically correct as NCERT teaches it.",
      'Return JSON only: {"c":[{"i":<group index>,"ok":true|false,"why":"<a few words when false>"}]} with every group once.',
    ].join("\n"),
    messages: [{ role: "user", content: JSON.stringify(groups.map((g, i) => ({ i, name: g.name, fix: g.fix, student_reasons: g.refs.map((r) => text.get(r)) }))) }],
    json: true,
    maxTokens: 1500,
    temperature: 0,
  };
}

/** Indexes of the groups the checker accepted (a group it skipped is not accepted). */
export function acceptedGroups(raw: string, n: number): Set<number> {
  const j = extractJson(raw) as { c?: { i?: unknown; ok?: unknown }[] } | null;
  return new Set((j?.c ?? []).filter((c) => c?.ok === true && Number.isInteger(c.i) && (c.i as number) >= 0 && (c.i as number) < n).map((c) => c.i as number));
}

/** Rebuild a chapter's groups when its tagged traps grew by a quarter since the last build. */
export const needsRebuild = (trapsNow: number, trapsAtBuild: number | null) => trapsNow >= MIN_TRAPS && (trapsAtBuild === null || trapsNow >= trapsAtBuild * 1.25);
