import "server-only";
import raw from "../../../data/processed/state_closing.json";
import type { OtherData } from "./otherSeats";

/** Official closing ranks of CSAB special rounds and state counsellings (scripts/extract/state_ranks.py). Server only: 0.4 MB. */
export const OTHER = raw as unknown as OtherData;
