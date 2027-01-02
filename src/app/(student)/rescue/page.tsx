import { Suspense } from "react";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { RESCUE_SIZE, type Rescue, type RescueKind } from "@/lib/rescue";
import { getRescue } from "@/lib/rescueServer";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { ErrorText, Loading, Shell, buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { PlayButton } from "../journey/PlayButton";
import { playRescue } from "./actions";

export const metadata = { title: "Rescue my marks" };

export default function RescuePage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Page searchParams={searchParams} />
    </Suspense>
  );
}

const ERRORS = ["errNotEnough", "errBuildLimit", "errBuildFailed"] as const;

async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const [{ e }, { user, profile }] = await Promise.all([searchParams, requireStudent("/rescue")]);
  const lang = profile.preferredLanguage;
  const { tracking } = await getConsentState(profile);
  const r = tracking ? await getRescue(user.id, profile.exam) : null;
  const ids = [...new Set(r?.groups.flatMap((g) => g.chapters) ?? [])];
  const { data: ch } = ids.length ? await (await getSupabaseServer()).from("chapters").select("id, name_en, name_hi").in("id", ids) : { data: [] };
  const names = Object.fromEntries((ch ?? []).map((c) => [c.id as string, ((lang === "hi" && c.name_hi) || c.name_en) as string]));
  return (
    <Shell nav title={t(lang, "reTitle")} lang={lang}>
      <ErrorText lang={lang} error={ERRORS.find((x) => x === e)} />
      {r ? (
        <RescueView lang={lang} r={r} names={names} />
      ) : (
        <p className="text-sm">
          {t(lang, "needConsentForTests")}{" "}
          <Link href="/profile" className={linkCls}>
            {t(lang, "openProfile")}
          </Link>
        </p>
      )}
    </Shell>
  );
}

const NAME: Record<RescueKind, [MsgKey, MsgKey]> = { sure: ["reSure", "reSureHelp"], slip: ["reSlip", "reSlipHelp"], gap: ["reGap", "reGapHelp"], blank: ["reBlank", "reBlankHelp"] };

export function RescueView({ lang, r, names }: { lang: Lang; r: Rescue; names: Record<string, string> }) {
  if (r.total === 0)
    return (
      <>
        <p className="text-base leading-relaxed">{t(lang, r.rescued > 0 ? "reAllBack" : "reEmpty")}</p>
        <Link href="/journey" className={`${buttonCls} self-start`}>
          {t(lang, "joToday")}
        </Link>
      </>
    );
  // the biggest loss that can be played now gets the main button
  const best = [...r.groups].filter((g) => g.ready.length).sort((a, b) => b.marks - a.marks)[0]?.kind;
  return (
    <>
      <section className="flex flex-col gap-1 rounded-3xl bg-[#0E1440] p-6 text-white">
        <p className="text-5xl font-bold tabular-nums">{r.total}</p>
        <p className="text-base font-semibold text-[#D5DAF2]">{t(lang, "reTotal")}</p>
        {r.rescued > 0 && <p className="mt-2 text-sm">{tf(lang, "reBack", { n: r.rescued })}</p>}
      </section>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "reHelp")}</p>
      <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
        {r.groups.map((g) => (
          <li key={g.kind} className="flex flex-col gap-2 py-5 first:pt-0">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, NAME[g.kind][0])}</h2>
              <span className="shrink-0 text-lg font-bold tabular-nums">{tf(lang, "reMarks", { n: g.marks })}</span>
            </div>
            <div aria-hidden className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-full rounded-full bg-red-400" style={{ width: `${(100 * g.marks) / r.total}%` }} />
            </div>
            <p className="text-sm leading-relaxed">{t(lang, NAME[g.kind][1])}</p>
            {g.chapters.length > 0 && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {t(lang, "reMostly")}{" "}
                {g.chapters.map((c, i) => (
                  <span key={c}>
                    {i > 0 && ", "}
                    <Link href={`/journey/${c}`} className={linkCls}>
                      {names[c] ?? c}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            {g.ready.length > 0 ? (
              <form action={playRescue}>
                <input type="hidden" name="kind" value={g.kind} />
                <PlayButton className={g.kind === best ? buttonCls : secondaryButtonCls} busy={t(lang, "joBusy")}>
                  {tf(lang, "rePlay", { n: Math.min(RESCUE_SIZE, g.ready.length) })}
                </PlayButton>
              </form>
            ) : (
              <p className="text-sm font-medium">{t(lang, "reTomorrow")}</p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
