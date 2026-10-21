import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/dal";
import { t, toLang } from "@/lib/i18n";
import { safeNextPath } from "@/lib/validation/profile";
import { Shell, Loading } from "@/app/ui";
import { LoginForm } from "./LoginForm";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function LoginPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}

async function Login({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const lang = toLang(sp.lang);
  const next = safeNextPath(sp.next);
  if (await getSessionUser()) redirect(next);
  const other = lang === "hi" ? "en" : "hi";
  return (
    <Shell title={t(lang, "loginTitle")} lang={lang} langHref={`/login?lang=${other}&next=${encodeURIComponent(next)}`}>
      <p className="text-zinc-600 dark:text-zinc-400">{t(lang, "loginHelp")}</p>
      {sp.error === "link" && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t(lang, "errCodeWrong")}
        </p>
      )}
      <LoginForm lang={lang} next={next} />
    </Shell>
  );
}
