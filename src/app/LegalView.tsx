import Link from "next/link";
import { LEGAL_VERSION, SOCIAL_LINKS, grievanceEmail, type LegalPage } from "@/config/legal";
import { Shell } from "@/app/ui";

/** Plain public page (no sign-in needed): used by terms, refund and contact. */
export function LegalView({ page, showGrievance }: { page: LegalPage; showGrievance?: boolean }) {
  return (
    <Shell title={page.title} lang="en">
      <p className="text-xs text-zinc-500">Updated {LEGAL_VERSION}</p>
      {page.sections.map(([h, body]) => (
        <section key={h} className="flex flex-col gap-1">
          <h2 className="font-semibold">{h}</h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">{body}</p>
        </section>
      ))}
      {showGrievance && (
        <p className="text-sm font-medium">
          <a className="inline-flex min-h-11 items-center text-brand-700 underline dark:text-brand-400" href={`mailto:${grievanceEmail()}`}>
            {grievanceEmail()}
          </a>
        </p>
      )}
      <nav aria-label="Follow us" className="flex flex-wrap items-center gap-x-5 text-sm">
        <span className="font-semibold">Follow us</span>
        {SOCIAL_LINKS.map((l) => (
          <a key={l.name} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-brand-700 underline dark:text-brand-400">
            {l.name}
          </a>
        ))}
      </nav>
      <LegalLinks />
    </Shell>
  );
}

export function LegalLinks() {
  return (
    <nav className="flex flex-wrap gap-x-5 border-t border-zinc-200 pt-4 text-sm text-zinc-500 dark:border-zinc-800">
      <Link href="/terms" className="inline-flex min-h-11 items-center">Terms</Link>
      <Link href="/privacy" className="inline-flex min-h-11 items-center">Privacy</Link>
      <Link href="/refund" className="inline-flex min-h-11 items-center">Refunds</Link>
      <Link href="/contact" className="inline-flex min-h-11 items-center">Contact</Link>
    </nav>
  );
}
