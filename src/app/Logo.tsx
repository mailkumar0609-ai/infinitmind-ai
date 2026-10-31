/**
 * InfiniteMind AI logo (original drawing, 2026-10-30): an infinity loop — the blue loop is learning, the mint loop is a
 * mind drawn as connected nodes — meeting at the student (the centre dot). `simple` drops the nodes for tiny sizes.
 * Wordmark: "InfiniteMind" bold in Deep ink + "AI" regular in Signal blue, Sora (SIL OFL, self-hosted).
 */
export function LogoMark({ className = "h-6 w-12", simple = false }: { className?: string; simple?: boolean }) {
  const mint = "stroke-[#14B89A] dark:stroke-[#3FE0C0]";
  const node = "fill-[#14B89A] dark:fill-[#3FE0C0]";
  const ink = "fill-[#0E1440] dark:fill-white";
  return (
    <svg viewBox="0 0 200 100" className={className} aria-hidden="true">
      <path d="M100 50 C 70 80, 30 80, 30 50 C 30 20, 70 20, 100 50" fill="none" strokeWidth={simple ? 11 : 9} strokeLinecap="round" className="stroke-[#3A5BFF] dark:stroke-[#7D93FF]" />
      <path d="M100 50 C 130 20, 170 20, 170 50 C 170 80, 130 80, 100 50" fill="none" strokeWidth={simple ? 11 : 9} strokeLinecap="round" className={mint} />
      {!simple && (
        <>
          <path d="M133 34 L146 46 L160 40 M146 46 L144 63 M144 63 L129 62" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={mint} />
          <circle cx="133" cy="34" r="4.5" className={node} />
          <circle cx="160" cy="40" r="4" className={node} />
          <circle cx="144" cy="63" r="4.5" className={node} />
          <circle cx="129" cy="62" r="3.5" className={node} />
        </>
      )}
      <circle cx="146" cy="46" r={simple ? 7 : 5.5} className={ink} />
      <circle cx="100" cy="50" r={simple ? 8 : 6.5} className={ink} />
    </svg>
  );
}

/** Logo + name, as on the logo sheet. `size` sets the mark height; the name scales with it. */
export function Logo({ size = "md", stacked = false, className = "" }: { size?: "sm" | "md" | "lg" | "xl"; stacked?: boolean; className?: string }) {
  const s = {
    sm: { mark: "h-6 w-12", text: "text-[15px]", gap: "gap-2" },
    md: { mark: "h-8 w-16", text: "text-lg", gap: "gap-2.5" },
    lg: { mark: "h-10 w-20", text: "text-2xl", gap: "gap-3" },
    xl: { mark: "h-20 w-40", text: "text-3xl", gap: "gap-4" },
  }[size];
  return (
    <span className={`flex items-center ${stacked ? "flex-col text-center" : ""} ${s.gap} ${className}`}>
      <LogoMark className={s.mark} />
      <span className={`whitespace-nowrap font-[Sora,system-ui,sans-serif] ${s.text} tracking-tight`}>
        <span className="font-bold text-[#0E1440] dark:text-white">InfiniteMind</span>{" "}
        <span className="font-normal text-[#3A5BFF] dark:text-[#7D93FF]">AI</span>
      </span>
    </span>
  );
}
