import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabaseServer", () => ({ getSupabaseAdminServer: () => ({}) }));
import { errorRow, topPaths } from "./errors";

describe("error log", () => {
  it("keeps no query string, no personal data and a short message", () => {
    const e = Object.assign(new Error("boom\n  at line 3"), { digest: "123" });
    const r = errorRow(e, "/attempts/abc/report?token=secret&email=a@b.c#x", "GET", "render");
    expect(r.path).toBe("/attempts/abc/report");
    expect(r.message).toBe("Error: boom at line 3");
    expect(r.digest).toBe("123");
    expect(errorRow("x".repeat(900), "", "POST").message.length).toBe(500);
    expect(errorRow("x", "", "POST").path).toBe("/");
  });
  it("counts the paths that fail most", () => {
    expect(topPaths(["/a", "/b", "/a", "/c", "/b", "/a"], 2)).toEqual([["/a", 3], ["/b", 2]]);
  });
});
