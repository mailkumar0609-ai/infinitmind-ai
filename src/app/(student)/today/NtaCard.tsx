import { t, type Lang } from "@/lib/i18n";

/** New OFFICIAL NTA notices (NTA updates watcher): title as published, date, and the official PDF. */
export function NtaCard({ lang, notices }: { lang: Lang; notices: { url: string; title: string; publishedOn: string | null }[] }) {
  if (!notices.length) return null;
  const date = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
  return (
    <section id="nta" className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
      <h2 className="text-base font-semibold">{t(lang, "ntaTitle")}</h2>
      <ul className="flex flex-col gap-2">
        {notices.map((n) => (
          <li key={n.url} className="flex flex-col gap-0.5 rounded-xl bg-white/70 p-3 text-sm dark:bg-zinc-900/60">
            <span className="font-medium leading-snug">{n.title}</span>
            <span className="flex flex-wrap items-center gap-x-3 text-xs">
              {n.publishedOn && <span className="opacity-80">{date(n.publishedOn)}</span>}
              <a href={n.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline-offset-2 hover:underline dark:text-brand-300">
                {t(lang, "ntaOpen")}
              </a>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs opacity-80">{t(lang, "ntaNote")}</p>
    </section>
  );
}
