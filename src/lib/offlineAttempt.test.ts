import { describe, expect, it } from "vitest";
import { attemptIdsOf, attemptKey, lessonIdsOf, lessonKey, emptyState, overlayQueue, parseState, queueMap, serializeState, staleKeys, MAX_AGE_MS } from "./offlineAttempt";
import type { PendingSave } from "./player";

const save = (id: string, chosen: PendingSave["chosen"], marked = false, addSeconds = 5): PendingSave => ({ questionId: id, chosen, marked, addSeconds });

describe("stored attempt state", () => {
  it("round-trips answers, offset and the submit flag", () => {
    const text = serializeState([save("q1", "B"), save("q2", null, true, 12)], -4200, true, 1000);
    expect(parseState(text)).toEqual({ v: 1, updatedAt: 1000, offset: -4200, queue: [save("q1", "B"), save("q2", null, true, 12)], submit: true });
  });

  it("treats missing, broken or foreign text as empty instead of failing", () => {
    for (const raw of [null, undefined, "", "not json", "{}", '{"v":2,"queue":[]}', '{"v":1,"queue":"x"}']) expect(parseState(raw as string)).toEqual(emptyState());
  });

  it("drops entries that could not have come from the player", () => {
    const raw = JSON.stringify({ v: 1, updatedAt: 1, offset: "x", submit: "yes", queue: [save("ok", "A"), { questionId: "../etc", chosen: "A" }, { questionId: "q", chosen: "Z" }, null, save("q9", "D", false, 99999)] });
    const s = parseState(raw);
    expect(s.queue.map((q) => q.questionId)).toEqual(["ok", "q9"]);
    expect(s.queue[1].addSeconds).toBe(600); // one visit is capped at 10 minutes
    expect(s.offset).toBeNull();
    expect(s.submit).toBe(false);
  });

  it("stored answers win over what the server last sent", () => {
    const server = { q1: { chosen: "A" as const, marked: false }, q2: { chosen: null, marked: false } };
    const out = overlayQueue(server, [save("q1", "C", true), save("q3", "B")]);
    expect(out).toEqual({ q1: { chosen: "C", marked: true }, q2: { chosen: null, marked: false }, q3: { chosen: "B", marked: false } });
    expect(server.q1.chosen).toBe("A");
    expect(queueMap([save("q1", "C")]).get("q1")?.chosen).toBe("C");
  });

  it("finds old and unreadable entries to delete, and only ours", () => {
    const now = 10 * MAX_AGE_MS;
    const fresh = serializeState([], 0, false, now - 1000);
    const old = serializeState([], 0, false, now - MAX_AGE_MS - 1);
    const out = staleKeys(
      [
        { key: attemptKey("a"), raw: fresh },
        { key: attemptKey("b"), raw: old },
        { key: attemptKey("c"), raw: "junk" },
        { key: "other-app-key", raw: "junk" },
      ],
      now,
    );
    expect(out).toEqual([attemptKey("b"), attemptKey("c")]);
  });

  it("lists attempt ids from storage keys", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(attemptIdsOf([attemptKey(id), attemptKey("bad id"), "theme", `${attemptKey(id)}x`])).toEqual([id]);
  });
});

describe("saved lessons", () => {
  it("lists only well-formed lesson keys", () => {
    expect(lessonIdsOf([lessonKey("phy-ray-optics"), lessonKey("bio-cell"), "im-lesson-bad id!", "im-attempt-x", "other"])).toEqual(["bio-cell", "phy-ray-optics"]);
  });
});
