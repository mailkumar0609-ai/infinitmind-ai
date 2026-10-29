/** Email templates (pure; no I/O) so they can be unit-tested. */
import { t, type Lang } from "@/lib/i18n";
import type { Email } from "@/lib/email";

/** Consent request email, in the student's language with the other language below. */
/** Sent after a parent agrees: a record of what they agreed to, and the link to withdraw (which also erases the
 * student's saved tests and progress). Both languages, the student's first. */
export function consentConfirmEmail(opts: { to: string; studentName: string | null; link: string; lang: Lang; noticeVersion: string }): Email {
  const other: Lang = opts.lang === "hi" ? "en" : "hi";
  const who = (l: Lang) => opts.studentName ?? (l === "hi" ? "एक विद्यार्थी" : "A student");
  const block = (l: Lang) =>
    [
      t(l, "parentConfirmTitle"),
      "",
      `${who(l)}: ${t(l, "parentConfirmBody")}`,
      "",
      t(l, "parentWhatWeStore"),
      "",
      `${t(l, "parentConfirmWithdraw")} ${opts.link}`,
      "",
      `${t(l, "privacyLink")}: ${l === "hi" ? "संस्करण" : "version"} ${opts.noticeVersion}`,
    ].join("\n");
  return {
    to: opts.to,
    subject: opts.lang === "hi" ? `${who("hi")} के लिए आपकी सहमति दर्ज हो गई` : `Your consent for ${who("en")} is recorded`,
    text: `${block(opts.lang)}\n\n— — —\n\n${block(other)}\n\nInfiniteMind AI`,
  };
}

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
    subject: opts.lang === "hi" ? `${who} के InfiniteMind AI अकाउंट के लिए आपकी सहमति` : `Your consent for ${who}'s InfiniteMind AI account`,
    text: `${block(opts.lang)}\n\n— — —\n\n${block(other)}\n\nInfiniteMind AI`,
  };
}
