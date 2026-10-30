import { describe, expect, it } from "vitest";
import { confirmPathFor } from "./appLink";

describe("app return link", () => {
  it("opens /auth/confirm with the code", () => {
    expect(confirmPathFor("com.infinitemindai.app://auth/callback?code=abc-123")).toBe("/auth/confirm?code=abc-123&next=%2Ftoday");
  });
  it("shows the sign-in error when Google returned an error", () => {
    expect(confirmPathFor("com.infinitemindai.app://auth/callback?error=access_denied")).toBe("/login?error=link");
  });
  it("ignores other links", () => {
    expect(confirmPathFor("https://example.com/?code=x")).toBeNull();
  });
});
