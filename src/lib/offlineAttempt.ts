/**
 * What the test player keeps on the student's own device while a test is open, so a lost connection, a refresh or a
 * closed tab never loses answers. Pure functions (storage is passed in), unit-tested in offlineAttempt.test.ts.
 * Only answers, review marks, time per question and the clock offset are stored: nothing is marked here (marking is
 * done on the server when the test is submitted). The entry is removed after submitting and after 7 days.
 */
import { clampVisitSeconds, isOptionLabel, type PendingSave, type PlayerResponse } from "@/lib/player";

export const ATTEMPT_PREFIX = "im-attempt-";
export const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const MAX_QUEUE = 300;
const QID = /^[A-Za-z0-9_\-]{1,80}$/;

export interface OfflineState {
  v: 1;
  updatedAt: number;
  /** Server time minus device time when the test page first loaded; kept so the timer stays right after a reload. */
  offset: number | null;
  /** Answers not yet confirmed saved by the server. */
  queue: PendingSave[];
  /** The student pressed Submit (or time ran out) and it has not gone through yet. */
  submit: boolean;
}

export const emptyState = (): OfflineState => ({ v: 1, updatedAt: 0, offset: null, queue: [], submit: false });

export const attemptKey = (attemptId: string) => `${ATTEMPT_PREFIX}${attemptId}`;

/** Reads stored text; anything unexpected gives an empty state, never an error. */
export function parseState(raw: string | null | undefined): OfflineState {
  if (!raw) return emptyState();
  try {
    const o = JSON.parse(raw) as Partial<OfflineState>;
    if (o.v !== 1 || !Array.isArray(o.queue)) return emptyState();
    const queue: PendingSave[] = [];
    for (const s of o.queue.slice(0, MAX_QUEUE)) {
      if (!s || typeof s.questionId !== "string" || !QID.test(s.questionId)) continue;
      if (!(s.chosen === null || isOptionLabel(s.chosen))) continue;
      queue.push({ questionId: s.questionId, chosen: s.chosen, marked: Boolean(s.marked), addSeconds: clampVisitSeconds(Number(s.addSeconds)) });
    }
    return {
      v: 1,
      updatedAt: Number.isFinite(o.updatedAt) ? Number(o.updatedAt) : 0,
      offset: typeof o.offset === "number" && Number.isFinite(o.offset) ? o.offset : null,
      queue,
      submit: o.submit === true,
    };
  } catch {
    return emptyState();
  }
}

export function serializeState(queue: Iterable<PendingSave>, offset: number | null, submit: boolean, now: number): string {
  const s: OfflineState = { v: 1, updatedAt: now, offset, queue: [...queue].slice(0, MAX_QUEUE), submit };
  return JSON.stringify(s);
}

/** The answers on screen: what the server sent, with locally stored (newer) answers on top. */
export function overlayQueue(responses: Record<string, PlayerResponse>, queue: PendingSave[]): Record<string, PlayerResponse> {
  const out = { ...responses };
  for (const s of queue) out[s.questionId] = { chosen: s.chosen, marked: s.marked };
  return out;
}

export function queueMap(queue: PendingSave[]): Map<string, PendingSave> {
  return new Map(queue.map((s) => [s.questionId, s]));
}

/** Keys of attempts that should be removed: older than a week, or unreadable. */
export function staleKeys(entries: { key: string; raw: string | null }[], now: number): string[] {
  return entries
    .filter((e) => e.key.startsWith(ATTEMPT_PREFIX))
    .filter((e) => {
      const s = parseState(e.raw);
      return s.updatedAt === 0 || now - s.updatedAt > MAX_AGE_MS;
    })
    .map((e) => e.key);
}

export function attemptIdsOf(keys: string[]): string[] {
  return keys.filter((k) => k.startsWith(ATTEMPT_PREFIX)).map((k) => k.slice(ATTEMPT_PREFIX.length)).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
}

// ── browser side (all calls guarded: storage can be missing or full) ────────────────────────────────────────────

export function readRaw(attemptId: string): string {
  try {
    return window.localStorage.getItem(attemptKey(attemptId)) ?? "";
  } catch {
    return "";
  }
}

export function writeState(attemptId: string, text: string): void {
  try {
    window.localStorage.setItem(attemptKey(attemptId), text);
  } catch {
    /* storage full or blocked: the player still works, it just cannot survive a reload */
  }
}

function allKeys(): string[] {
  try {
    return Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i) ?? "");
  } catch {
    return [];
  }
}

export function storedAttemptIds(): string[] {
  return attemptIdsOf(allKeys());
}

/** Remove one attempt's data (or all of it) from this device, and tell the service worker to drop its saved page. */
export function forgetAttempts(attemptId?: string): void {
  try {
    for (const k of allKeys()) if (k.startsWith(ATTEMPT_PREFIX) && (!attemptId || k === attemptKey(attemptId))) window.localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "forget-attempts", id: attemptId ?? null });
  } catch {
    /* ignore */
  }
}

export function pruneOldAttempts(now = Date.now()): void {
  try {
    const entries = allKeys().map((key) => ({ key, raw: window.localStorage.getItem(key) }));
    for (const k of staleKeys(entries, now)) window.localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}
