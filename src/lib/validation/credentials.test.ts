import { describe, expect, it } from "vitest";
import { loginIdentity, parsePassword, parseUsername } from "./credentials";

describe("credentials", () => {
  it("accepts good usernames and lower-cases them", () => {
    expect(parseUsername(" Riya_2027 ")).toEqual({ ok: true, username: "riya_2027" });
    expect(parseUsername("a.b.c")).toEqual({ ok: true, username: "a.b.c" });
    for (const bad of ["ab", "a".repeat(21), ".riya", "riya.", "ri..ya", "riya kumar", "रिया", "riya@x"]) expect(parseUsername(bad).ok).toBe(false);
  });
  it("needs 8+ characters with a letter and a digit, and a matching confirm", () => {
    expect(parsePassword("neet2027")).toEqual({ ok: true, password: "neet2027" });
    expect(parsePassword("short1")).toMatchObject({ ok: false, error: "errPasswordWeak" });
    expect(parsePassword("onlyletters")).toMatchObject({ ok: false, error: "errPasswordWeak" });
    expect(parsePassword("12345678")).toMatchObject({ ok: false, error: "errPasswordWeak" });
    expect(parsePassword("neet2027", "neet2028")).toMatchObject({ ok: false, error: "errPasswordMismatch" });
  });
  it("tells an email from a username", () => {
    expect(loginIdentity(" Riya@Mail.com ")).toEqual({ kind: "email", value: "riya@mail.com" });
    expect(loginIdentity("Riya_2027")).toEqual({ kind: "username", value: "riya_2027" });
    expect(loginIdentity("x")).toBeNull();
    expect(loginIdentity("bad@")).toBeNull();
  });
});
