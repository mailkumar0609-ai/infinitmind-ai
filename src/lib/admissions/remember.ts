/**
 * "Remember on this phone" for the JEE college form: kept in this browser only, under the student's own id, never sent to
 * the server to be stored. The PwD rank is never kept: disability details stay out of a phone that a family may share.
 */
export const REMEMBERED = ["exam", "rank", "percentile", "marks", "category", "categoryRank", "state", "gender", "kind", "branch", "biharRank", "biharCategory", "biharCategoryRank"] as const;
export type Remembered = Partial<Record<(typeof REMEMBERED)[number], string>>;
const key = (id: string) => `im-colleges:${id}`;

export function readRemembered(id: string): Remembered | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key(id)) ?? "null");
    if (!raw || typeof raw !== "object") return null;
    return Object.fromEntries(REMEMBERED.flatMap((k) => (typeof raw[k] === "string" ? [[k, raw[k].slice(0, 60)]] : [])));
  } catch {
    return null;
  }
}

/** Saves, or with null deletes. False: the browser did not allow it. */
export function writeRemembered(id: string, fd: FormData | null): boolean {
  try {
    if (!fd) localStorage.removeItem(key(id));
    else localStorage.setItem(key(id), JSON.stringify(Object.fromEntries(REMEMBERED.flatMap((k) => (fd.get(k) ? [[k, String(fd.get(k))]] : [])))));
    return true;
  } catch {
    return false;
  }
}
