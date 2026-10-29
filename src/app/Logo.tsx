/** InfiniteMind AI mark: an infinity loop (learning, blue; a mind of connected nodes, mint) meeting at the student.
 * Original drawing (2026-10-30). Colours adapt to dark mode. */
export function LogoMark({ className = "h-6 w-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 100" className={className} aria-hidden="true">
      <path d="M100 50 C 70 80, 30 80, 30 50 C 30 20, 70 20, 100 50" fill="none" strokeWidth="11" strokeLinecap="round" className="stroke-[#3A5BFF] dark:stroke-[#7D93FF]" />
      <path d="M100 50 C 130 20, 170 20, 170 50 C 170 80, 130 80, 100 50" fill="none" strokeWidth="11" strokeLinecap="round" className="stroke-[#14B89A] dark:stroke-[#3FE0C0]" />
      <circle cx="146" cy="46" r="7" className="fill-[#0E1440] dark:fill-white" />
      <circle cx="100" cy="50" r="8" className="fill-[#0E1440] dark:fill-white" />
    </svg>
  );
}
