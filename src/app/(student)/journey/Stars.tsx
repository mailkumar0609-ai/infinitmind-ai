/** Up to three stars; the text for screen readers comes from the caller. */
export function Stars({ n, of = 3, label, className = "h-4 w-4" }: { n: number; of?: number; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className="inline-flex gap-0.5">
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" aria-hidden className={`${className} ${i < n ? "fill-amber-400 stroke-amber-600" : "fill-none stroke-zinc-400 dark:stroke-zinc-500"}`} strokeWidth={1.8} strokeLinejoin="round">
          <path d="m12 3 2.7 5.7 6.2.8-4.5 4.3 1.1 6.2L12 17l-5.5 3 1.1-6.2L3.1 9.5l6.2-.8z" />
        </svg>
      ))}
    </span>
  );
}
