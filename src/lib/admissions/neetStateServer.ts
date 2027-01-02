import "server-only";
import data from "../../../data/processed/neet_state_closing.json";
import type { NeetStateData } from "./neetState";

export const NEET_STATE = data as unknown as NeetStateData;
