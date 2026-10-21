/** Email templates (pure; no I/O) so they can be unit-tested. */
import { t, type Lang } from "@/lib/i18n";
import type { Email } from "@/lib/email";

/** Consent request email, in the student's language with the other language below. */
export function consentEmail(opts: { to: string; studentName: string | null; link: string; lang: Lang; ttlDays: number }): Email {
  const other: Lang = opts.lang === "hi" ? "en" : "hi";
  const who = opts.studentName ?? (opts.lang === "hi" ? "एक विद्यार्थी" : "A student");
  const block = (l: Lang) =>
    [
      t(l, "parentTitle"),
      "",
      `${opts.studentName ?? (l === "hi" ? "एक विद्यार्थी" : "A student")} ${t(l, "parentIntro")}`,
      "",
      t(l, "parentWhatWeStore"),
      "",
      opts.link,
      "",
      l === "hi" ? `यह लिंक ${opts.ttlDays} दिन तक मान्य है।` : `This link is valid for ${opts.ttlDays} days.`,
      t(l, "parentRights"),
    ].join("\n");
  return {
    to: opts.to,
    subject: opts.lang === "hi" ? `${who} के InfinitMind AI अकाउंट के लिए आपकी सहमति` : `Your consent for ${who}'s InfinitMind AI account`,
    text: `${block(opts.lang)}\n\n— — —\n\n${block(other)}\n\nInfinitMind AI`,
  };
}
