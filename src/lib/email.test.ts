import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { emailConfigured, sendEmail } = await import("./email");

const mail = { to: "parent@example.in", subject: "s", text: "t" };

describe("sendEmail", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("never throws when email is not set up in production (the student sees a message, not a crash)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("EMAIL_PROVIDER", "console");
    const r = await sendEmail(mail);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("EMAIL_PROVIDER");
    expect(err.mock.calls[0][0]).not.toContain("parent@example.in"); // the address is masked in the log
    err.mockRestore();
  });

  it("reports missing provider settings as not sent", async () => {
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("RESEND_API_KEY", "");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await sendEmail(mail)).ok).toBe(false);
    err.mockRestore();
  });
});

describe("emailConfigured", () => {
  it("knows when parent emails can go out", () => {
    expect(emailConfigured({ NODE_ENV: "production" })).toBe(false); // defaults to console: not allowed live
    expect(emailConfigured({ NODE_ENV: "development" })).toBe(true);
    expect(emailConfigured({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: "k", EMAIL_FROM: "a@b.in" })).toBe(true);
    expect(emailConfigured({ EMAIL_PROVIDER: "smtp", SMTP_HOST: "h", SMTP_USER: "u" })).toBe(false);
    expect(emailConfigured({ EMAIL_PROVIDER: "carrier-pigeon" })).toBe(false);
  });
});
