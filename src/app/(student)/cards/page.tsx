import { Suspense } from "react";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { dueCards, paragraphCards, repeatCards } from "@/lib/lines/server";
import { CHUNK_ID_RE, REPEAT_LINE_SHARE } from "@/lib/lines";
import { t, tf, type Lang } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";
import { CardDeck } from "./CardDeck";

type SP = Promise<Record<string, string | string[] | undefined>>;
type Pack = "due" | "repeat" | "paragraph";

export default function CardsPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Cards searchParams={searchParams} />
    </Suspense>
  );
}

function PackSwitch({ lang, pack }: { lang: Lang; pack: Pack }) {
  const tabs: [Pack, string, string][] = [
    ["due", "/cards", t(lang, "cardsPackDue")],
    ["repeat", "/cards?pack=repeat", t(lang, "cardsPackRepeat")],
  ];
  return (
    <nav className="flex w-fit overflow-hidden rounded-md border border-zinc-300 text-sm dark:border-zinc-700">
      {tabs.map(([id, href, label]) => (
        <Link
          key={id}
          href={href}
          aria-current={id === pack ? "page" : undefined}
          className={`px-3 py-1.5 ${id === pack ? "bg-brand-700 text-white dark:bg-brand-600" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

async function Cards({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const rawP = Array.isArray(sp.p) ? sp.p[0] : sp.p;
  const chunk = rawP && CHUNK_ID_RE.test(rawP) ? rawP : undefined;
  const { user, profile } = await requireStudent("/cards");
  const jee = profile.exam === "jee-main";
  // the other packs are about lines NEET has asked
  const pack: Pack = jee ? "due" : sp.pack === "repeat" ? "repeat" : sp.pack === "paragraph" && chunk ? "paragraph" : "due";
  const lang = profile.preferredLanguage;
  const consent = await getConsentState(profile);
  if (!consent.tracking) {
    return (
      <Shell nav title={t(lang, "cardsTitle")} lang={lang}>
        <p className="text-sm">
          {t(lang, "needConsentForTests")}{" "}
          <Link href="/profile" className={linkCls}>
            {t(lang, "openProfile")}
          </Link>
        </p>
      </Shell>
    );
  }
  const { cards, dueTotal } =
    pack === "paragraph"
      ? await paragraphCards(user.id, chunk!, 20)
      : pack === "repeat"
        ? await repeatCards(user.id, 10)
        : await dueCards(user.id, 10, jee ? ["physics", "chemistry"] : undefined);
  return (
    <Shell nav title={t(lang, "cardsTitle")} lang={lang}>
      {!jee && <PackSwitch lang={lang} pack={pack} />}
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {pack === "repeat"
          ? tf(lang, "cardsRepeatHelp", { lo: REPEAT_LINE_SHARE.low, hi: REPEAT_LINE_SHARE.high })
          : pack === "paragraph"
            ? t(lang, "cardsParagraphHelp")
            : t(lang, jee ? "jeeCardsHelp" : "cardsHelp")}
      </p>
      {cards.length === 0 ? (
        <p className="text-sm">
          {t(lang, pack === "repeat" ? "cardsRepeatNone" : pack === "paragraph" ? "cardsParagraphNone" : "cardsNone")}{" "}
          {pack === "paragraph" ? (
            <Link href="/ncert/paragraphs" className={linkCls}>
              {t(lang, "hotTitle")}
            </Link>
          ) : null}
        </p>
      ) : (
        <CardDeck key={`${pack}-${chunk ?? ""}`} cards={cards} dueTotal={dueTotal} lang={lang} />
      )}
    </Shell>
  );
}
