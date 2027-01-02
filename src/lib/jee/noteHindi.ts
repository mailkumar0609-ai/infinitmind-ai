/** JEE notes as single lines for the translator, and back (pure). A line without approved Hindi stays in English. */
import type { JeeNote } from "@/content/jee/types";
import type { TranslateItem } from "@/lib/agents/translator";

/** From this share of Hindi lines on, a note is shown in Hindi; below it a mix would be harder to read than English. */
export const HINDI_MIN = 0.9;

type Mapper = (id: string, text: string) => string;

/** Every text of the notes' reading part and of its practice, with a stable name. */
function mapNote(n: JeeNote, f: Mapper): JeeNote {
  const k = n.chapterId;
  return {
    ...n,
    asks: f(`${k}:asks`, n.asks),
    ideas: n.ideas.map((x, i) => ({ h: f(`${k}:i${i}`, x.h), p: x.p.map((p, j) => f(`${k}:i${i}.${j}`, p)) })),
    spot: n.spot.map(([a, b], i) => [f(`${k}:s${i}.0`, a), f(`${k}:s${i}.1`, b)]),
    traps: n.traps.map((x, i) => f(`${k}:t${i}`, x)),
    practice: n.practice.map((p) => ({
      ...p,
      q: f(`${k}:p.${p.id}.q`, p.q),
      ...(p.options ? { options: p.options.map((o, i) => f(`${k}:p.${p.id}.o${i}`, o)) as JeeNote["practice"][number]["options"] } : {}),
      sol: f(`${k}:p.${p.id}.s`, p.sol),
    })),
  };
}

export function noteItems(n: JeeNote): TranslateItem[] {
  const out: TranslateItem[] = [];
  mapNote(n, (id, text) => (out.push({ id, text }), text));
  return out;
}

/** The note in Hindi, or null while too few lines are ready. A practice question is Hindi only when all its parts are. */
export function hindiNote(n: JeeNote, hi: Map<string, string>): JeeNote | null {
  const reading = noteItems({ ...n, practice: [] });
  if (reading.filter((i) => hi.has(i.id)).length < HINDI_MIN * reading.length) return null;
  const whole = new Set(n.practice.filter((p) => noteItems({ ...n, asks: "", ideas: [], spot: [], traps: [], practice: [p] }).every((i) => !i.text || hi.has(i.id))).map((p) => p.id));
  return mapNote(n, (id, text) => {
    const practice = id.match(/:p\.(.+)\.[a-z0-9]+$/)?.[1];
    return practice && !whole.has(practice) ? text : (hi.get(id) ?? text);
  });
}
