/** PostgREST returns at most 1,000 rows per request. */
export const PAGE = 1000;
/** Pages fetched at once: one round trip per 4,000 rows instead of one per 1,000 keeps first page loads fast. */
export const PARALLEL_PAGES = 4;

type Page = (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>;

/** Every row of a paged query, in order. Embedded joins come back loosely typed, so rows are cast to T. */
export async function pageAll<T>(q: Page, errorMessage = "database read failed"): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE * PARALLEL_PAGES) {
    const pages = await Promise.all(Array.from({ length: PARALLEL_PAGES }, (_, i) => q(from + i * PAGE, from + (i + 1) * PAGE - 1)));
    for (const { data, error } of pages) {
      if (error) throw new Error(errorMessage);
      out.push(...((data ?? []) as T[]));
      if (!data || data.length < PAGE) return out;
    }
  }
}
