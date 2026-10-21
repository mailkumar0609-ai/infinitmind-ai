import { Suspense } from "react";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { dueCards } from "@/lib/lines/server";
import { t } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";
import { CardDeck } from "./CardDeck";

export default function CardsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Cards />
    </Suspense>
  );
}

async function Cards() {
  const { user, profile } = await requireStudent("/cards");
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
  const { cards, dueTotal } = await dueCards(user.id, 10);
  return (
    <Shell nav title={t(lang, "cardsTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "cardsHelp")}</p>
      {cards.length === 0 ? <p className="text-sm">{t(lang, "cardsNone")}</p> : <CardDeck cards={cards} dueTotal={dueTotal} lang={lang} />}
    </Shell>
  );
}
