"use client";

import { useSyncExternalStore } from "react";

/** Print size × this: small, normal (text ~14px on every screen), large. "fit" = as wide as the screen. */
const SIZES = ["fit", "normal", "large"] as const;
type Size = (typeof SIZES)[number];
const ZOOM: Record<Size, number | undefined> = { fit: undefined, normal: 0.625, large: 0.9 };
const LABEL: Record<Size, string> = { fit: "A", normal: "A", large: "A" };
const NAME: Record<Size, string> = { fit: "Fit to the screen", normal: "Normal size", large: "Large" };
const KEY = "question-size";
let size: Size | null = null;
const listeners = new Set<() => void>();
function read(): Size {
  if (size) return size;
  try {
    const s = localStorage.getItem(KEY);
    size = (SIZES as readonly string[]).includes(s ?? "") ? (s as Size) : "normal";
  } catch {
    size = "normal";
  }
  return size;
}
function set(s: Size) {
  size = s;
  try {
    localStorage.setItem(KEY, s);
  } catch {
    // the choice then lasts until the page is closed
  }
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));

/**
 * A picture that belongs to a question. `whole` = the picture is the complete question as printed by NTA (JEE Main):
 * it keeps a readable size on phones (scrolls sideways), three sizes to choose from (kept on this phone), and opens full size when tapped.
 */
export function QuestionPicture({ src, whole, alt = "", className = "" }: { src: string; whole?: boolean; alt?: string; className?: string }) {
  const s = useSyncExternalStore(subscribe, read, () => "normal" as Size);
  if (!whole) {
    // Diagrams are cropped question figures of varying size; a plain img keeps their natural aspect ratio.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={`max-h-80 w-auto max-w-full self-start rounded border border-zinc-200 bg-white ${className}`} />;
  }
  return (
    <div className={`flex max-w-full flex-col gap-1 self-start ${className}`}>
      <div className="flex gap-1 self-end" role="group" aria-label="Size of the question">
        {SIZES.map((x, i) => (
          <button key={x} type="button" aria-label={NAME[x]} title={NAME[x]} aria-pressed={s === x} onClick={() => set(x)} className={`flex h-11 w-11 items-center justify-center rounded-md border font-semibold ${s === x ? "border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200" : "border-zinc-300 dark:border-zinc-700"}`} style={{ fontSize: 12 + 5 * i }}>
            {LABEL[x]}
          </button>
        ))}
      </div>
      <a href={src} target="_blank" rel="noopener" className="block max-w-full overflow-x-auto rounded border border-zinc-200 bg-white">
        {/* cut at 2x print size */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className={s === "fit" ? "h-auto max-w-full" : "h-auto max-w-none"} style={{ zoom: ZOOM[s] }} />
      </a>
    </div>
  );
}
