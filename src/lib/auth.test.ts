import { describe, expect, it } from "vitest";
import {
  canTrack,
  consentExpiry,
  consentView,
  hashConsentToken,
  isWellFormedToken,
  newConsentToken,
  adultBirthYear,
  hashIp,
  isParentRelation,
  CONSENT_TTL_DAYS,
} from "./consent";
import { messageKeys, t, toLang } from "./i18n";
import { parseEmail, parseOnboarding, parseOtp, parseProfileUpdate, safeNextPath, targetYearOptions } from "./validation/profile";
import { consentConfirmEmail, consentEmail } from "./emailTemplates";

const NOW = new Date("2026-10-21T08:00:00Z");

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const adult = { displayName: "Asha", preferredLanguage: "hi", studyStage: "class12", targetYear: "2027", age: "adult", privacy: "on" };

describe("consent tokens", () => {
  it("are 43-char base64url, unique, and only their sha256 is stored", () => {
    const a = newConsentToken();
    const b = newConsentToken();
    expect(isWellFormedToken(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(hashConsentToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashConsentToken(a)).toBe(hashConsentToken(a));
    expect(hashConsentToken(a)).not.toContain(a);
  });

  it("rejects malformed tokens before any lookup", () => {
    expect(isWellFormedToken("")).toBe(false);
    expect(isWellFormedToken("x".repeat(42))).toBe(false);
    expect(isWellFormedToken(`${"a".repeat(42)}'`)).toBe(false);
  });

  it(`expire after ${CONSENT_TTL_DAYS} days`, () => {
    expect(consentExpiry(NOW).getTime() - NOW.getTime()).toBe(CONSENT_TTL_DAYS * 86_400_000);
  });
});

describe("tracking gate (mirrors can_track in the database)", () => {
  it("allows adults and consented minors only", () => {
    expect(canTrack({ onboarded: true, isMinor: false, parentalConsentAt: null })).toBe(true);
    expect(canTrack({ onboarded: true, isMinor: true, parentalConsentAt: null })).toBe(false);
    expect(canTrack({ onboarded: true, isMinor: true, parentalConsentAt: "2026-10-21" })).toBe(true);
    expect(canTrack({ onboarded: false, isMinor: false, parentalConsentAt: null })).toBe(false);
    expect(canTrack({ onboarded: true, isMinor: null, parentalConsentAt: null })).toBe(false);
  });

  it("explains the consent state to the student", () => {
    const minor = { onboarded: true, isMinor: true, parentalConsentAt: null };
    expect(consentView({ ...minor, isMinor: false }, null, NOW)).toBe("not_needed");
    expect(consentView(minor, null, NOW)).toBe("not_requested");
    expect(consentView(minor, { status: "pending", expiresAt: "2026-10-25T00:00:00Z" }, NOW)).toBe("waiting");
    expect(consentView(minor, { status: "pending", expiresAt: "2026-10-20T00:00:00Z" }, NOW)).toBe("expired");
    expect(consentView(minor, { status: "declined", expiresAt: "2026-10-25T00:00:00Z" }, NOW)).toBe("declined");
    expect(consentView(minor, { status: "withdrawn", expiresAt: "2026-10-25T00:00:00Z" }, NOW)).toBe("withdrawn");
    expect(consentView({ ...minor, parentalConsentAt: "x" }, null, NOW)).toBe("granted");
  });
});

describe("form validation", () => {
  it("normalises emails and 6–10 digit codes", () => {
    expect(parseEmail("  Asha@Example.IN ")).toEqual({ ok: true, email: "asha@example.in" });
    expect(parseEmail("not-an-email").ok).toBe(false);
    expect(parseOtp("123 456")).toEqual({ ok: true, code: "123456" });
    expect(parseOtp("12345678")).toEqual({ ok: true, code: "12345678" });
    expect(parseOtp("12345").ok).toBe(false);
    expect(parseOtp("12345678901").ok).toBe(false);
    expect(parseOtp("abcdef").ok).toBe(false);
  });

  it("offers NEET years from the next exam onwards", () => {
    expect(targetYearOptions(new Date("2026-10-21"))).toEqual([2027, 2028, 2029, 2030]);
    expect(targetYearOptions(new Date("2027-02-01"))).toEqual([2027, 2028, 2029, 2030]);
  });

  it("accepts an adult without parent details", () => {
    const r = parseOnboarding(form(adult), "asha@example.in", NOW);
    expect(r).toEqual({
      ok: true,
      data: { displayName: "Asha",
        exam: "neet", jeeGoal: "main", preferredLanguage: "hi", studyStage: "class12", targetYear: 2027, isMinor: false, parentEmail: null, parentName: null, targetScore: null },
    });
  });

  it("requires a parent email for a minor, different from the student's own", () => {
    const minor = { ...adult, age: "minor" };
    expect(parseOnboarding(form(minor), "asha@example.in", NOW)).toEqual({ ok: false, error: "errParentEmail" });
    expect(parseOnboarding(form({ ...minor, parentEmail: "ASHA@example.in" }), "asha@example.in", NOW)).toEqual({ ok: false, error: "errParentEmail" });
    const ok = parseOnboarding(form({ ...minor, parentEmail: "Papa@Example.in", parentName: "  Ravi <b> " }), "asha@example.in", NOW);
    expect(ok.ok && ok.data).toMatchObject({ isMinor: true, parentEmail: "papa@example.in", parentName: "Ravi b" });
  });

  it("rejects missing age, missing privacy consent, bad language and impossible years", () => {
    expect(parseOnboarding(form({ ...adult, age: "" }), "a@b.in", NOW)).toEqual({ ok: false, error: "errAge" });
    expect(parseOnboarding(form({ ...adult, privacy: "" }), "a@b.in", NOW)).toEqual({ ok: false, error: "errPrivacy" });
    expect(parseOnboarding(form({ ...adult, preferredLanguage: "fr" }), "a@b.in", NOW).ok).toBe(false);
    expect(parseOnboarding(form({ ...adult, targetYear: "2026" }), "a@b.in", NOW).ok).toBe(false);
    expect(parseProfileUpdate(form({ ...adult, studyStage: "phd" }), NOW).ok).toBe(false);
  });

  it("treats an empty name as no name and strips angle brackets", () => {
    const r = parseProfileUpdate(form({ ...adult, displayName: "   " }), NOW);
    expect(r.ok && r.data.displayName).toBe(null);
    const r2 = parseProfileUpdate(form({ ...adult, displayName: "<script>x" }), NOW);
    expect(r2.ok && r2.data.displayName).toBe("scriptx");
  });

  it("only allows same-site relative redirects after sign-in", () => {
    expect(safeNextPath("/profile")).toBe("/profile");
    expect(safeNextPath("//evil.com")).toBe("/");
    expect(safeNextPath("https://evil.com")).toBe("/");
    expect(safeNextPath("/a?b=c")).toBe("/");
    expect(safeNextPath(undefined)).toBe("/");
  });
});

describe("i18n", () => {
  it("has every key in both English and Hindi", () => {
    expect(messageKeys("hi").sort()).toEqual(messageKeys("en").sort());
    for (const k of messageKeys("en")) expect(t("hi", k as never).length).toBeGreaterThan(0);
  });
  it("defaults unknown languages to English", () => {
    expect(toLang("hi")).toBe("hi");
    expect(toLang("fr")).toBe("en");
    expect(toLang(undefined)).toBe("en");
  });
});

describe("consent email", () => {
  it("contains the link, both languages, and no student email", () => {
    const m = consentEmail({ to: "papa@example.in", studentName: "Asha", link: "https://app/consent/TOKEN", lang: "hi", ttlDays: 7 });
    expect(m.to).toBe("papa@example.in");
    expect(m.subject).toContain("Asha");
    expect(m.text.split("https://app/consent/TOKEN").length - 1).toBe(2);
    expect(m.text).toContain(t("hi", "parentTitle"));
    expect(m.text).toContain(t("en", "parentTitle"));
    expect(m.text.indexOf(t("hi", "parentTitle"))).toBeLessThan(m.text.indexOf(t("en", "parentTitle")));
  });
});

describe("parent declaration (migration 0025)", () => {
  it("accepts only an adult's four-digit year of birth", () => {
    expect(adultBirthYear("1980", NOW)).toBe(1980);
    expect(adultBirthYear(" 2008 ", NOW)).toBe(2008); // turns 18 in 2026
    expect(adultBirthYear("2009", NOW)).toBeNull(); // under 18
    expect(adultBirthYear("1899", NOW)).toBeNull();
    expect(adultBirthYear("80", NOW)).toBeNull();
    expect(adultBirthYear(null, NOW)).toBeNull();
  });
  it("accepts parent or guardian only", () => {
    expect(isParentRelation("parent")).toBe(true);
    expect(isParentRelation("guardian")).toBe(true);
    expect(isParentRelation("uncle")).toBe(false);
    expect(isParentRelation(null)).toBe(false);
  });
  it("stores a hash, never the IP address", () => {
    const h = hashIp("203.0.113.9, 10.0.0.1");
    expect(h).toMatch(/^[0-9a-f]{32}$/);
    expect(h).toBe(hashIp("203.0.113.9"));
    expect(h).not.toContain("203");
    expect(hashIp(null)).toBeNull();
    expect(hashIp("")).toBeNull();
  });
  it("confirms a grant with the withdrawal link in both languages", () => {
    const m = consentConfirmEmail({ to: "papa@example.in", studentName: "Asha", link: "https://app/consent/TOKEN", lang: "en", noticeVersion: "2026-10-25" });
    expect(m.subject).toContain("Asha");
    expect(m.text.split("https://app/consent/TOKEN").length - 1).toBe(2);
    expect(m.text).toContain("2026-10-25");
    expect(m.text.indexOf(t("en", "parentConfirmTitle"))).toBeLessThan(m.text.indexOf(t("hi", "parentConfirmTitle")));
  });
});

describe("onboarding target score", () => {
  it("keeps a valid target and drops a bad one without blocking sign-up", async () => {
    const { parseOnboarding } = await import("./validation/profile");
    const base = { displayName: "Asha", preferredLanguage: "en", studyStage: "class12", targetYear: "2027", age: "adult", privacy: "on" };
    const fd = (o: Record<string, string>) => {
      const f = new FormData();
      for (const [k, v] of Object.entries(o)) f.set(k, v);
      return f;
    };
    const now = new Date("2026-11-06T00:00:00Z");
    const good = parseOnboarding(fd({ ...base, targetScore: "620" }), "a@b.in", now);
    expect(good.ok && good.data.targetScore).toBe(620);
    const bad = parseOnboarding(fd({ ...base, targetScore: "9999" }), "a@b.in", now);
    expect(bad.ok && bad.data.targetScore).toBeNull();
  });
});
