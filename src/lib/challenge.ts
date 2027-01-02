import { randomInt } from "node:crypto";

/** Challenge a friend (pure parts). No O, I, 0 or 1 in codes: they look alike. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;
export const newCode = (): string => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
export const MAX_PLAYERS = 20;

export interface PlayerResult {
  me: boolean;
  /** first name of a player aged 18 or over; null for under-18s and players without a name */
  name: string | null;
  /** null while the round is not finished */
  right: number | null;
  /** per question, in the order of the test: right, wrong, or left blank */
  marks: ("right" | "wrong" | "blank")[];
}

/** A name other players may see. Under-18s (and unknown age) stay without a name. */
export const publicName = (displayName: string | null, isMinor: boolean | null): string | null => (isMinor === false ? displayName?.trim().split(/\s+/)[0]?.slice(0, 20) || null : null);

/** Finished players first, most right answers on top; equal results share a place. */
export function ranking(players: PlayerResult[]): (PlayerResult & { place: number | null })[] {
  const done = players.filter((p) => p.right !== null).sort((a, b) => b.right! - a.right! || Number(b.me) - Number(a.me));
  return [...done.map((p) => ({ ...p, place: 1 + done.filter((x) => x.right! > p.right!).length })), ...players.filter((p) => p.right === null).map((p) => ({ ...p, place: null }))];
}
