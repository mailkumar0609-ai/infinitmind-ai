import { Suspense } from "react";
import Link from "next/link";
import { EXAM_SUBJECTS } from "@/config/neetPattern";
import { requireStudent } from "@/lib/auth/dal";
import { labsFor } from "@/lib/labs/defs";
import { t } from "@/lib/i18n";
import { Loading, Shell } from "@/app/ui";

export const metadata = { title: "See it move" };

export default function LabsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Labs />
    </Suspense>
  );
}

async function Labs() {
  const { profile } = await requireStudent("/lab");
  const lang = profile.preferredLanguage;
  const labs = labsFor(profile.exam);
  return (
    <Shell nav title={t(lang, "lbTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "lbHelp")}</p>
      {EXAM_SUBJECTS[profile.exam].map((s) => {
        const list = labs.filter((l) => l.subject === s);
        return list.length ? (
          <section key={s} className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, s)}</h2>
            <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
              {list.map((l) => (
                <li key={l.id}>
                  <Link href={`/lab/${l.id}`} className="flex min-h-12 items-center py-2 font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-brand-600 dark:text-brand-300">
                    {l.title[lang]}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </Shell>
  );
}
