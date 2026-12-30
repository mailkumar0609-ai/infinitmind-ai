import { Suspense } from "react";
import { GROUPS, groupOfChapter } from "@/config/neetPattern";
import { JeeChances } from "@/app/jee/JeeChances";
import Link from "next/link";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import {
  DEFAULT_BUDGET,
  coverageByChapter,
  coverageByTier,
  highYieldShare,
  type CoverageRow,
} from "@/lib/lines";
import { readFirstSummary } from "@/lib/lines/server";
import { t, tf, type MsgKey } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls } from "@/app/ui";

export default function CoveragePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Coverage />
    </Suspense>
  );
}

const pct = (x: number) => Math.round(x * 100);

function Bar({ share, fading = 0 }: { share: number; fading?: number }) {
  return (
    <div
      className="flex h-2 overflow-hidden rounded bg-zinc-200 dark:bg-zinc-800"
      aria-hidden
    >
      <div className="bg-emerald-600" style={{ width: `${pct(share)}%` }} />
      <div className="bg-orange-400" style={{ width: `${pct(fading)}%` }} />
    </div>
  );
}

async function Coverage() {
  const { user, profile } = await requireStudent("/coverage");
  if (profile.exam === "jee-main") return <JeeChances studentId={user.id} profile={profile} />;
  const lang = profile.preferredLanguage;
  const supabase = await getSupabaseServer();
  const [{ data }, { data: chapters }, first] = await Promise.all([
    supabase.rpc("line_coverage"),
    supabase
      .from("chapters")
      .select("id, name_en, name_hi, ncert_class, ncert_chapter_no")
      .order("ncert_class")
      .order("ncert_chapter_no"),
    readFirstSummary(DEFAULT_BUDGET),
  ]);
  const firstTotal = first.reduce((a, c) => a + c.total, 0);
  const firstMastered = first.reduce((a, c) => a + c.mastered, 0);
  const firstFading = first.reduce((a, c) => a + c.fading, 0);
  const rows = (data ?? []) as CoverageRow[];
  const tiers = coverageByTier(rows);
  const hy = highYieldShare(tiers);
  const byChapter = new Map(
    coverageByChapter(rows).map((c) => [c.chapterId, c]),
  );

  return (
    <Shell nav title={t(lang, "coverageTitle")} lang={lang} wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t(lang, "coverageHelp")}
      </p>

      <section className="flex flex-col gap-2 rounded-2xl border border-brand-100 bg-brand-50 p-5 dark:border-brand-900 dark:bg-brand-950/30">
        <p className="flex items-baseline gap-2">
          <span className="text-4xl font-semibold tabular-nums">
            {pct(hy)}%
          </span>
          <span className="text-sm">{t(lang, "highYieldLabel")}</span>
        </p>
        <Bar share={hy} />
        <Link href="/cards" className={`${buttonCls} mt-2 self-start`}>
          {t(lang, "cardsTitle")}
        </Link>
      </section>

      {firstTotal > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-5">
          <p className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums">
              {firstMastered}/{firstTotal}
            </span>
            <span className="text-sm">
              {tf(lang, "readFirstMeter", { b: DEFAULT_BUDGET })}
            </span>
          </p>
          <Bar
            share={firstMastered / firstTotal}
            fading={firstFading / firstTotal}
          />
          <Link href="/ncert/first" className={`${linkCls} mt-1 self-start`}>
            {t(lang, "readFirstOpen")}
          </Link>
        </section>
      )}

      <section className="flex flex-col gap-3">
        {tiers.map((x) => (
          <div key={x.tier} className="text-sm">
            <div className="flex justify-between gap-2">
              <span className="font-medium">
                {t(lang, `tier_${x.tier}` as MsgKey)}
              </span>
              <span className="tabular-nums text-zinc-600 dark:text-zinc-400">
                {tf(lang, "tierRow", {
                  m: x.mastered,
                  t: x.total,
                  f: x.fading,
                })}
              </span>
            </div>
            <Bar share={x.share} fading={x.total ? x.fading / x.total : 0} />
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "coverageChapters")}</h2>
        {GROUPS.map((g) => (
          <div key={g} className="flex flex-col gap-2">
            <h3 className="font-semibold">{t(lang, g)}</h3>
            <ul className="flex flex-col gap-2">
              {(chapters ?? [])
                .filter(
                  (c) =>
                    groupOfChapter(c.id as string) === g &&
                    (byChapter.get(c.id as string)?.highYieldTotal ?? 0) > 0,
                )
                .map((c) => {
                  const cv = byChapter.get(c.id as string)!;
                  const share = cv.highYieldMastered / cv.highYieldTotal;
                  return (
                    <li key={c.id} className="text-sm">
                      <div className="flex justify-between gap-2">
                        <span>
                          {c.ncert_class}.{c.ncert_chapter_no}{" "}
                          {(lang === "hi" && c.name_hi) || c.name_en}
                        </span>
                        <span className="flex gap-3 tabular-nums">
                          {cv.highYieldMastered}/{cv.highYieldTotal}
                          <Link
                            href={`/ncert/read/${c.id}`}
                            className={linkCls}
                          >
                            {t(lang, "readChapter")}
                          </Link>
                        </span>
                      </div>
                      <Bar
                        share={share}
                        fading={
                          cv.highYieldTotal
                            ? Math.min(cv.fading, cv.highYieldTotal) /
                              cv.highYieldTotal
                            : 0
                        }
                      />
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </section>
    </Shell>
  );
}
