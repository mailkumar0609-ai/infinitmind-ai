import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { labsFor } from "@/lib/labs/defs";
import { t } from "@/lib/i18n";
import { Loading, Shell, linkCls, secondaryButtonCls } from "@/app/ui";
import { LabView } from "../LabView";

export const metadata = { title: "See it move" };

export default function LabPage({ params }: { params: Promise<{ labId: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Lab params={params} />
    </Suspense>
  );
}

async function Lab({ params }: { params: Promise<{ labId: string }> }) {
  const { labId } = await params;
  const { profile } = await requireStudent(`/lab/${labId}`);
  const lang = profile.preferredLanguage;
  const lab = labsFor(profile.exam).find((l) => l.id === labId);
  if (!lab) notFound();
  return (
    <Shell nav title={lab.title[lang]} lang={lang}>
      <LabView lang={lang} id={lab.id} />
      <div className="flex flex-wrap items-center gap-4">
        <Link href={`/journey/${lab.chapters[0]}`} className={secondaryButtonCls}>
          {t(lang, "lbPractise")}
        </Link>
        <Link href="/lab" className={`${linkCls} inline-flex min-h-11 items-center`}>
          {t(lang, "lbAll")}
        </Link>
      </div>
    </Shell>
  );
}
