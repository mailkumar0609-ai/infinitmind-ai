import { ADVANCED_SET } from "./advanced";
import { ADVANCED_SET2 } from "./advanced2";
import { CHEMISTRY } from "./chemistry";
import { CHEMISTRY2 } from "./chemistry2";
import { MATHS } from "./maths";
import { MATHS2 } from "./maths2";
import { PHYSICS } from "./physics";
import { PHYSICS2 } from "./physics2";
import type { JeeNote } from "./types";

/** Chapters with JEE notes, most asked first inside each subject. */
export const JEE_NOTES: JeeNote[] = [...MATHS, ...MATHS2, ...PHYSICS, ...PHYSICS2, ...CHEMISTRY, ...CHEMISTRY2].map((n) => ({ ...n, practice: [...n.practice, ...(ADVANCED_SET[n.chapterId] ?? []), ...(ADVANCED_SET2[n.chapterId] ?? [])] }));
export const jeeNote = (chapterId: string) => JEE_NOTES.find((n) => n.chapterId === chapterId) ?? null;
/** Chapters that have a note, for client code and lists that do not need the text. */
export const JEE_NOTE_IDS: ReadonlySet<string> = new Set(JEE_NOTES.map((n) => n.chapterId));
