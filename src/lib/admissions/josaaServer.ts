import "server-only";
import raw from "../../../data/processed/josaa_closing.json";
import type { JosaaData } from "./josaa";

/** Official JoSAA closing ranks (scripts/extract/josaa_ranks.py). Server only: 0.5 MB. */
export const JOSAA = raw as unknown as JosaaData;
