import { Suspense } from "react";
import Link from "next/link";
import { requireStudent } from "@/lib/auth/dal";
import { t, tf } from "@/lib/i18n";
import { CATEGORY_OPTIONS, COURSE_OPTIONS, parseRank, type Category, type Course } from "@/lib/admissions/reachable";
import { collegesFor, MCC_CLOSING } from "@/lib/admissions/mccClosing";
import { NEET_STATE } from "@/lib/admissions/neetStateServer";
import { stateSeats, STATE_FIT_HELD } from "@/lib/admissions/neetState";
import { FITS } from "@/lib/admissions/otherSeats";
import { statesOf } from "@/lib/admissions/josaa";
import { JOSAA } from "@/lib/admissions/josaaServer";
import { JeeColleges } from "./JeeColleges";
import { Shell, Loading, buttonCls, inputCls, linkCls } from "@/app/ui";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function CollegesPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Colleges searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const LIMIT = 100;

async function Colleges({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { user, profile } = await requireStudent("/colleges");
  const lang = profile.preferredLanguage;
  if (profile.exam === "jee-main") {
    const [a, b] = JOSAA.years;
    return (
      <Shell nav title={t(lang, "jcoTitle")} lang={lang}>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "jcoHelp", { a: a.year, b: b.year })}</p>
        <JeeColleges lang={lang} states={statesOf(JOSAA)} years={[a.year, b.year]} userId={user.id} marks={/^\d{1,3}$/.test(one(sp.marks) ?? "") ? one(sp.marks) : undefined} />
        <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
          {tf(lang, "jcoSource", { a: a.year, ra: a.round, b: b.year, rb: b.round })}{" "}
          <a href="https://josaa.nic.in" className={linkCls} target="_blank" rel="noopener noreferrer">
            josaa.nic.in
          </a>
        </p>
      </Shell>
    );
  }
  const rank = parseRank(one(sp.rank));
  const cat = (CATEGORY_OPTIONS as readonly string[]).includes(one(sp.cat) ?? "") ? (one(sp.cat) as Category) : "General";
  const course = (COURSE_OPTIONS as readonly string[]).includes(one(sp.course) ?? "") ? (one(sp.course) as Course) : "MBBS";
  const pwd = one(sp.pwd) === "1";
  const asked = one(sp.rank) !== undefined;
  const home = NEET_STATE.sources.some((x) => x.state === one(sp.home)) ? one(sp.home)! : "";
  const girl = one(sp.girl) === "1";
  const state = rank && home && course !== "B.Sc. Nursing" ? stateSeats(NEET_STATE, { state: home, rank, category: cat, course, girl }) : null;
  const result = rank ? collegesFor(rank, cat, course, pwd) : null;

  return (
    <Shell nav title={t(lang, "collegesTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "collegesHelp")}</p>
      <form method="get" className="grid gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-900">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "collegesRank")}
          <input name="rank" type="text" inputMode="numeric" defaultValue={one(sp.rank) ?? ""} required className={inputCls} placeholder="e.g. 45000" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "collegesCategory")}
          <select name="cat" defaultValue={cat} className={inputCls}>
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "collegesCourse")}
          <select name="course" defaultValue={course} className={inputCls}>
            {COURSE_OPTIONS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "collegesHome")}
          <select name="home" defaultValue={home} className={inputCls}>
            <option value="">{t(lang, "collegesHomeOther")}</option>
            {NEET_STATE.sources.map((x) => (
              <option key={x.id} value={x.state}>{x.state}</option>
            ))}
          </select>
        </label>
        <label className="flex items-start gap-2 text-sm sm:col-span-4">
          <input type="checkbox" name="girl" value="1" defaultChecked={girl} className="mt-1 h-4 w-4" />
          <span>{t(lang, "collegesGirl")}</span>
        </label>
        <label className="flex items-start gap-2 text-sm sm:col-span-4">
          <input type="checkbox" name="pwd" value="1" defaultChecked={pwd} className="mt-1 h-4 w-4" />
          <span>
            {t(lang, "collegesPwd")}
            <span className="block text-xs text-zinc-500">{t(lang, "collegesPwdHelp")}</span>
          </span>
        </label>
        <button type="submit" className={`${buttonCls} sm:col-span-4`}>
          {t(lang, "collegesShow")}
        </button>
      </form>

      {asked && !rank && <p className="text-sm text-red-600">{t(lang, "collegesBadRank")}</p>}

      {state && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{tf(lang, "collegesStateTitle", { s: home })}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {tf(lang, "collegesStateHelp", { y: state.source.year, r: state.source.rounds })}{" "}
            <a href={state.source.url} className={linkCls} target="_blank" rel="noopener noreferrer">{new URL(state.source.url).host}</a>
          </p>
          {state.seats.length === 0 && <p className="text-sm">{t(lang, "collegesStateNone")}</p>}
          {FITS.map((f) => ({ f, seats: state.seats.filter((x) => x.fit === f) })).filter((g) => g.seats.length > 0).map(({ f, seats }) => (
            <details key={f} open={f !== "clear" || seats.length <= 12} className="rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
              <summary className="min-h-11 cursor-pointer content-center font-semibold">
                {t(lang, f === "clear" ? "collegesFitClear" : f === "inside" ? "collegesFitInside" : "collegesFitNear")} ({seats.length})
              </summary>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">{state.source.id === "bihar" ? tf(lang, "collegesStateHeld", { p: STATE_FIT_HELD[f] }) : t(lang, "jcoUntested")}</p>
              <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
                {seats.map((x) => (
                  <li key={`${x.institute}-${x.seat}`} className="flex flex-col gap-0.5 py-3">
                    <span className="break-words font-medium">{x.institute}</span>
                    <span className="text-sm text-zinc-600 dark:text-zinc-400">
                      {x.seat === "OPEN" ? t(lang, "collegesOpenSeat") : x.seat === "MGT" ? t(lang, "collegesMgt") : x.seat}
                      {x.girls && ` · ${t(lang, "collegesGirlSeat")}`}
                      {x.kind && ` · ${t(lang, x.kind === "G" ? "collegesGovt" : "collegesPrivate")}`} · {tf(lang, "collegesClosing", { n: x.closing.toLocaleString("en-IN") })}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      )}

      {result && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t(lang, "collegesMccTitle")}</h2>
          <p className="font-semibold">{tf(lang, "collegesFound", { n: result.total, r: rank!.toLocaleString("en-IN") })}</p>
          {result.total === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "collegesNone", { round: MCC_CLOSING.label })}</p>
          ) : (
            <ol className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
              {result.reached.slice(0, LIMIT).map((r) => (
                <li key={`${r.institute}-${r.quota}-${r.closingRank}`} className="flex flex-col gap-0.5 py-3">
                  <span className="font-medium">{r.institute}</span>
                  <span className="text-sm text-zinc-600 dark:text-zinc-400">
                    {r.quota} · {tf(lang, "collegesClosing", { n: r.closingRank.toLocaleString("en-IN") })}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {result.total > LIMIT && <p className="text-sm text-zinc-500">{tf(lang, "collegesMore", { n: LIMIT })}</p>}
        </section>
      )}

      <p className="text-xs leading-relaxed text-zinc-500">
        {tf(lang, "collegesSource", { src: MCC_CLOSING.source, round: MCC_CLOSING.label })}{" "}
        <a href="https://mcc.nic.in" className={linkCls} target="_blank" rel="noopener noreferrer">
          mcc.nic.in
        </a>
        . <Link href="/profile" className={linkCls}>{t(lang, "profileTitle")}</Link>
      </p>
    </Shell>
  );
}
