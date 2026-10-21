import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./dal", () => ({ getSessionUser: vi.fn(), requireUser: vi.fn() }));

const { isAdminEmail } = await import("./admin");

describe("isAdminEmail", () => {
  it("matches listed emails, ignoring case and spaces", () => {
    expect(isAdminEmail("Mail.Kumar@Example.com", " mail.kumar@example.com , other@x.in")).toBe(true);
    expect(isAdminEmail("other@x.in", "mail.kumar@example.com,other@x.in")).toBe(true);
  });
  it("refuses everyone when the list is empty or the email is missing", () => {
    expect(isAdminEmail("a@b.c", "")).toBe(false);
    expect(isAdminEmail(null, "a@b.c")).toBe(false);
    expect(isAdminEmail("evil@b.c", "a@b.c")).toBe(false);
  });
});
