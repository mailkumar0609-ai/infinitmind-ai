import { CHEMISTRY } from "./chemistry";
import { MATHS } from "./maths";
import { PHYSICS } from "./physics";
import type { JeeNote } from "./types";

/** Chapters with JEE notes, most asked first inside each subject. */
export const JEE_NOTES: JeeNote[] = [...MATHS, ...PHYSICS, ...CHEMISTRY];
export const jeeNote = (chapterId: string) => JEE_NOTES.find((n) => n.chapterId === chapterId) ?? null;
/** Chapters that have a note, for client code and lists that do not need the text. */
export const JEE_NOTE_IDS: ReadonlySet<string> = new Set(JEE_NOTES.map((n) => n.chapterId));
