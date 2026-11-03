import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PHOTO_SOLVES_PER_READ, PHOTO_TICKET_MS, photoTicket, spendTicket, ticketUses } from "./photoTicket";

const env = { ...process.env };
beforeEach(() => {
  process.env.PHOTO_TICKET_SECRET = "test-secret";
  ticketUses.clear();
});
afterEach(() => {
  process.env = { ...env };
});

describe("photo tickets", () => {
  it("allows a few solves for the same student, then stops", () => {
    const tk = photoTicket("s1", 1000);
    for (let i = 0; i < PHOTO_SOLVES_PER_READ; i++) expect(spendTicket(tk, "s1", 2000)).toBe(true);
    expect(spendTicket(tk, "s1", 2000)).toBe(false);
  });
  it("refuses another student, an expired ticket, a changed ticket and no secret", () => {
    const tk = photoTicket("s1", 1000);
    expect(spendTicket(tk, "s2", 2000)).toBe(false);
    expect(spendTicket(tk, "s1", 1000 + PHOTO_TICKET_MS + 1)).toBe(false);
    expect(spendTicket(tk.replace("s1.", "s2."), "s2", 2000)).toBe(false);
    expect(spendTicket("junk", "s1", 2000)).toBe(false);
    delete process.env.PHOTO_TICKET_SECRET;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(spendTicket(tk, "s1", 2000)).toBe(false);
  });
});
