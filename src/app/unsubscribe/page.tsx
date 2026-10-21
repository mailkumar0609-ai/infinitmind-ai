import { Suspense } from "react";
import { t, toLang } from "@/lib/i18n";
import { Shell, Loading, buttonCls } from "@/app/ui";
import { confirmUnsubscribe } from "./actions";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Public page (no sign-in): the link from a mission or parent email lands here. */
export default function UnsubscribePage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Unsubscribe searchParams={searchParams} />
    </Suspense>
  );
}

async function Unsubscribe({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const lang = toLang(one(sp.lang));
  const other = lang === "hi" ? "en" : "hi";
  const q = new URLSearchParams(Object.entries(sp).map(([k, v]) => [k, one(v)]));
  q.set("lang", other);
  const done = one(sp.done);
  const kind = one(sp.k) === "parent" ? "parent" : "student";
  return (
    <Shell title={t(lang, "unsubTitle")} lang={lang} langHref={`/unsubscribe?${q.toString()}`}>
      {done === "1" && <p role="status">{t(lang, "unsubDone")}</p>}
      {done === "0" && <p role="alert">{t(lang, "unsubBad")}</p>}
      {!done && (
        <form action={confirmUnsubscribe} className="flex flex-col gap-3">
          <p>{t(lang, kind === "parent" ? "unsubParent" : "unsubStudent")}</p>
          <input type="hidden" name="k" value={kind} />
          <input type="hidden" name="id" value={one(sp.id)} />
          <input type="hidden" name="s" value={one(sp.s)} />
          <input type="hidden" name="lang" value={lang} />
          <button type="submit" className={`${buttonCls} self-start`}>
            {t(lang, "unsubConfirm")}
          </button>
        </form>
      )}
    </Shell>
  );
}
