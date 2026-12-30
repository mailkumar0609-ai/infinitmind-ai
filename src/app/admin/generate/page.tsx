import { llmConfigured } from "@/lib/llm";
import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { listSections } from "@/lib/admin/generation";
import { Shell, Loading, linkCls } from "@/app/ui";
import { GenerateForm } from "./GenerateForm";

export default function GeneratePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Generate />
    </Suspense>
  );
}

async function Generate() {
  await requireAdmin("/admin/generate");
  const sections = await listSections();
  const llmReady = llmConfigured();
  const top = sections
    .filter((s) => s.forecast !== null)
    .sort((a, b) => (b.forecast ?? 0) - (a.forecast ?? 0))
    .slice(0, 8);
  return (
    <Shell title="Generate practice questions" lang="en" wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Claude writes original questions from one NCERT passage of the section you pick. Drafts that fail the hard checks
        are dropped. The rest go through the quality gate (a blind solver and a strict checker): those that pass go live by
        themselves, the others are held back on the review page. The daily Content Agent does this on its own.
      </p>
      {!llmReady && (
        <p className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
          Set the AI key (<code>OPENROUTER_API_KEY</code> or <code>ANTHROPIC_API_KEY</code>) and <code>LLM_MODEL</code> in <code>.env.local</code> and restart the app.
        </p>
      )}
      {sections.length === 0 && (
        <p className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
          No NCERT passages yet. Run <code>npm run db:load-ncert</code> first.
        </p>
      )}
      {top.length > 0 && (
        <section className="text-sm">
          <h2 className="font-semibold">High-probability sections for the next exam</h2>
          <ul className="list-disc pl-5">
            {top.map((s) => (
              <li key={s.id}>
                {s.chapterName} · {s.heading} — {Math.round((s.forecast ?? 0) * 100)}% · {s.generated} generated
              </li>
            ))}
          </ul>
        </section>
      )}
      <GenerateForm sections={sections} defaultSection={top[0]?.id ?? sections[0]?.id ?? ""} disabled={!llmReady || sections.length === 0} />
      <Link href="/admin/review" className={linkCls}>
        Review drafts →
      </Link>
      <Link href="/admin/cards" className={linkCls}>
        Review NCERT line cards →
      </Link>
    </Shell>
  );
}
