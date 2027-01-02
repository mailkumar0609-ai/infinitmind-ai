import { EXAM_SUBJECTS } from "@/config/neetPattern";
/** Every subject of every exam, once. */
export const SUBJECT_IDS_FOR_TEACHERS: string[] = [...new Set(Object.values(EXAM_SUBJECTS).flat())];
