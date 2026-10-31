import Link from "next/link";
import { LEGAL_VERSION, grievanceEmail, type LegalPage } from "@/config/legal";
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
          <a className="text-brand-700 underline dark:text-brand-400" href={`mailto:${grievanceEmail()}`}>
            {grievanceEmail()}
          </a>
        </p>
      )}
      <LegalLinks />
    </Shell>
  );
}

export function LegalLinks() {
  return (
    <nav className="flex flex-wrap gap-4 border-t border-zinc-200 pt-4 text-sm text-zinc-500 dark:border-zinc-800">
      <Link href="/terms">Terms</Link>
      <Link href="/privacy">Privacy</Link>
      <Link href="/refund">Refunds</Link>
      <Link href="/contact">Contact</Link>
    </nav>
  );
}
