import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile, getSessionUser } from "@/lib/auth/dal";
import { challengeView, getChallenge, type ChallengeInfo, type ChallengeView } from "@/lib/challengeServer";
import { t, tf, toLang, type Lang } from "@/lib/i18n";
import { ErrorText, Loading, Shell, buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { PlayButton } from "@/app/(student)/journey/PlayButton";
import { Remember } from "../Remember";
import { ShareLink } from "../ShareLink";
import { acceptChallenge } from "../actions";

// the preview of a shared link says nothing about who sent it
export const metadata: Metadata = { title: "A friend challenges you", description: "Play the same exam questions and compare your results.", robots: { index: false } };

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ e?: string; lang?: string }> };
const SITE = "https://www.infinitemindai.live";
const ERRORS = ["errNotEnough", "errBuildLimit", "errBuildFailed", "errChallengeFull"] as const;

export default function ChallengePage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Challenge {...props} />
    </Suspense>
  );
}

async function Challenge({ params, searchParams }: Props) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const [c, user] = await Promise.all([getChallenge(code), getSessionUser()]);
  const profile = user ? await getProfile() : null;
  if (user && !profile?.onboarded) redirect("/onboarding");
  const lang = profile?.preferredLanguage ?? toLang(sp.lang);
  if (!c)
    return (
      <Shell title={t(lang, "chGone")} lang={lang}>
        <Link href="/journey" className={linkCls}>
          {t(lang, "joAll")}
        </Link>
      </Shell>
    );
  const view = user ? await challengeView(code, user.id) : null;
  return (
    <Shell title={t(lang, view?.finished ? "chResults" : "chTitle")} lang={lang} langHref={user ? undefined : `/challenge/${code}?lang=${lang === "hi" ? "en" : "hi"}`}>
      <ErrorText lang={lang} error={ERRORS.find((x) => x === sp.e)} />
      <ChallengeBody lang={lang} c={c} view={view} signedIn={!!user} sameExam={!profile || profile.exam === c.exam} />
    </Shell>
  );
}

export function ChallengeBody({ lang, c, view, signedIn, sameExam }: { lang: Lang; c: ChallengeInfo; view: ChallengeView | null; signedIn: boolean; sameExam: boolean }) {
  const what = (
    <p className="text-base leading-relaxed">
      <strong>{c.chapterName[lang]}</strong>
      <br />
      {tf(lang, "joSize", { n: c.questions })} · {c.exam === "neet" ? "NEET" : "IIT-JEE"}
    </p>
  );
  if (view?.finished)
    return (
      <>
        {what}
        <Results lang={lang} view={view} />
        {c.open && (
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "chInvite")}</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "chInviteHelp")}</p>
            <ShareLink lang={lang} url={`${SITE}/challenge/${c.code}`} text={tf(lang, "chShareText", { c: c.chapterName[lang], n: c.questions })} />
          </section>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <Link href={`/journey/${c.chapterId}`} className={secondaryButtonCls}>
            {t(lang, "joBack")}
          </Link>
          <Link href="/today" className={`${linkCls} inline-flex min-h-11 items-center`}>
            {t(lang, "navToday")}
          </Link>
        </div>
      </>
    );
  if (view?.attemptId)
    return (
      <>
        {what}
        <Link href={`/journey/play/${view.attemptId}`} className={`${buttonCls} self-start`}>
          {t(lang, "chContinue")}
        </Link>
      </>
    );
  if (!c.open) return <>{what}<p className="text-sm">{t(lang, "chClosed")}</p></>;
  if (!sameExam) return <>{what}<p className="text-sm">{tf(lang, "chOtherExam", { e: c.exam === "neet" ? "NEET" : "IIT-JEE" })}</p></>;
  return (
    <>
      {what}
      <p className="text-sm leading-relaxed">{t(lang, "chHow")}</p>
      {signedIn ? (
        <form action={acceptChallenge}>
          <input type="hidden" name="code" value={c.code} />
          <PlayButton className={buttonCls} busy={t(lang, "joBusy")}>
            {t(lang, "chAccept")}
          </PlayButton>
        </form>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Remember code={c.code} />
          <Link href={`/signup?lang=${lang}`} className={buttonCls}>
            {t(lang, "chSignup")}
          </Link>
          <Link href={`/login?lang=${lang}&next=${encodeURIComponent(`/challenge/${c.code}`)}`} className={secondaryButtonCls}>
            {t(lang, "signIn")}
          </Link>
        </div>
      )}
      <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">{t(lang, "chPrivacy")}</p>
    </>
  );
}

const DOT = { right: "bg-emerald-500", wrong: "bg-red-400", blank: "bg-zinc-300 dark:bg-zinc-700" };

function Results({ lang, view }: { lang: Lang; view: ChallengeView }) {
  const word = { right: t(lang, "chRight"), wrong: t(lang, "chWrong"), blank: t(lang, "chBlank") };
  let unnamed = 0;
  return (
    <section className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2">
        {view.players.map((p, i) => (
          <li key={i} className={`flex flex-col gap-2 rounded-2xl border p-4 ${p.me ? "border-brand-400 bg-brand-50 dark:border-brand-700 dark:bg-brand-950/40" : "border-zinc-200 dark:border-zinc-800"}`}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-semibold">
                {p.place !== null && `${p.place}. `}
                {p.me ? t(lang, "chYou") : (p.name ?? tf(lang, "chPlayer", { n: ++unnamed }))}
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{p.right === null ? t(lang, "chPlaying") : `${p.right} / ${p.marks.length}`}</span>
            </div>
            {p.right !== null && (
              <div className="flex gap-1.5" role="img" aria-label={p.marks.map((m, k) => `${k + 1}: ${word[m]}`).join(", ")}>
                {p.marks.map((m, k) => (
                  <span key={k} className={`h-2.5 flex-1 rounded-full ${DOT[m]}`} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
        {(["right", "wrong", "blank"] as const).map((m) => (
          <span key={m} className="flex items-center gap-1.5">
            <span aria-hidden className={`h-2.5 w-4 rounded-full ${DOT[m]}`} />
            {word[m]}
          </span>
        ))}
      </p>
      {view.players.length === 1 && <p className="text-sm">{t(lang, "chAlone")}</p>}
    </section>
  );
}
