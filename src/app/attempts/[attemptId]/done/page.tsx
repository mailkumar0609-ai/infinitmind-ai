import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getPlayerData } from "@/lib/tests/data";
import { paletteCounts } from "@/lib/player";
import { t } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";

type Params = Promise<{ attemptId: string }>;

export default function DonePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading />}>
      <Done params={params} />
    </Suspense>
  );
}

async function Done({ params }: { params: Params }) {
  const { attemptId } = await params;
  const { user, profile } = await requireStudent(`/attempts/${attemptId}/done`);
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const data = await getPlayerData(attemptId, user.id);
  if (!data) notFound();
  if (!data.submitted) redirect(`/attempts/${attemptId}`);
  const lang = profile.preferredLanguage;
  const c = paletteCounts(data.questions.map((q) => q.id), data.responses);
  const rows: [string, number][] = [
    [t(lang, "doneAnswered"), c.answered + c["answered-marked"]],
    [t(lang, "doneMarked"), c.marked],
    [t(lang, "doneSkipped"), c["not-answered"]],
    [t(lang, "doneNotVisited"), c["not-visited"]],
  ];
  return (
    <Shell title={t(lang, "doneTitle")} lang={lang}>
      <p className="font-medium">{data.title}</p>
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt>{k}</dt>
            <dd className="text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "doneMarksSoon")}</p>
      <Link href="/tests" className={linkCls}>
        {t(lang, "backToTests")}
      </Link>
    </Shell>
  );
}
