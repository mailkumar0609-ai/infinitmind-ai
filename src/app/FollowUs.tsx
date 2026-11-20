import { SOCIAL_LINKS } from "@/config/legal";

const ICON_IG = (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" />
  </svg>
);

const ICON_X = (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
    <path d="M18.2 2.25h3.4l-7.4 8.5 8.7 11.5h-6.8l-5.3-7-6.1 7H1.4l7.9-9.1L1 2.25h7l4.8 6.4 5.4-6.4Zm-1.2 18h1.9L7.1 4.2H5.1l11.9 16.05Z" />
  </svg>
);

/** "Follow us" row with the Instagram and X logos. Used on the home, sign-in and sign-up pages. */
export function FollowUs() {
  return (
    <nav aria-label="Follow us" className="flex flex-wrap items-center justify-center gap-3 text-sm font-semibold text-brand-800 dark:text-brand-200">
      <span>Follow us</span>
      {SOCIAL_LINKS.map((l) => (
        <a
          key={l.name}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`InfiniteMind AI on ${l.name}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-brand-200 px-4 hover:bg-brand-50 dark:border-brand-800 dark:hover:bg-brand-950/60"
        >
          {l.name === "X" ? ICON_X : ICON_IG}
          {l.name}
        </a>
      ))}
    </nav>
  );
}
