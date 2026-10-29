import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { embedTexts } from "@/lib/llm";
import { SEMANTIC_MIN_SIM } from "@/config/content";

/** One NCERT passage (ncert_chunks row) found for a query. */
export interface Passage {
  id: string;
  chapterId: string;
  sectionId: string | null;
  heading: string | null;
  content: string;
  rank: number;
}

interface Row {
  id: string;
  chapter_id: string;
  section_id: string | null;
  heading: string | null;
  content: string;
  rank: number;
}

const toPassage = (r: Row): Passage => ({
  id: r.id,
  chapterId: r.chapter_id,
  sectionId: r.section_id,
  heading: r.heading,
  content: r.content,
  rank: Number(r.rank),
});

/** Devanagari letters: the embedding model is English-only, so such queries are translated (tutor) or keyword-only. */
export const hasDevanagari = (s: string) => /[ऀ-ॿ]/.test(s);

/**
 * NCERT passages for a query: keyword + meaning search fused (search_ncert_hybrid, migration 0026). `meaningQuery` is
 * the English text to embed (defaults to the query; skipped for Devanagari). Embedding failure or a database error on
 * the hybrid search falls back to the keyword search, so a result list never depends on the embedding service.
 */
export async function searchPassages(
  db: SupabaseClient,
  query: string,
  opts: { chapter?: string | null; limit?: number; meaningQuery?: string } = {},
): Promise<Passage[]> {
  const q = query.trim().slice(0, 500);
  if (!q) return [];
  const limit = Math.min(Math.max(opts.limit ?? 8, 1), 20);
  const toEmbed = (opts.meaningQuery ?? q).trim();
  const vec = toEmbed && !hasDevanagari(toEmbed) ? await embedTexts([toEmbed]) : null;
  const hybrid = await db.rpc("search_ncert_hybrid", {
    p_query: q,
    p_embedding: vec ? JSON.stringify(vec[0]) : null,
    p_chapter: opts.chapter ?? null,
    p_limit: limit,
    p_min_sim: SEMANTIC_MIN_SIM,
  });
  if (!hybrid.error) return ((hybrid.data ?? []) as Row[]).map(toPassage);
  const kw = await db.rpc("search_ncert", { p_query: q, p_chapter: opts.chapter ?? null, p_limit: limit });
  return ((kw.data ?? []) as Row[]).map(toPassage);
}
