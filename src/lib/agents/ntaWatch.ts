/**
 * NTA updates watcher (pure, tested): reads the notices on the OFFICIAL NEET site (neet.nta.nic.in) and decides which
 * are new and which matter to students. Only links on government hosts are kept (no coaching sites, no rumours).
 * Each notice is a PDF link: <a download href=".../uploads/2026/06/20260620280669824.pdf">Title</a>; the date is the
 * first 8 digits of the file name (else the /uploads/YYYY/MM/ folder).
 */
export const NTA_SOURCE = "https://neet.nta.nic.in/";
const OFFICIAL_HOST = /(^|\.)(nta\.nic\.in|nta\.ac\.in|s3waas\.gov\.in|nic\.in|gov\.in)$/i;

export type NoticeCategory = "registration" | "correction" | "city" | "admit_card" | "exam" | "answer_key" | "result" | "syllabus" | "advisory" | "other";

export interface Notice {
  url: string;
  title: string;
  publishedOn: string | null;
  category: NoticeCategory;
  /** worth a push to every student */
  important: boolean;
}

const decode = (s: string) =>
  s
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8216;|&#8217;|&rsquo;|&lsquo;/g, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

const RULES: [NoticeCategory, RegExp][] = [
  ["correction", /correction window|correction in|correction of particulars|modif/i],
  ["registration", /registration|application form|apply online|submission of online application|last date/i],
  ["city", /examination city|exam city|city intimation|city slip/i],
  ["admit_card", /admit card/i],
  ["answer_key", /answer key|recorded response|omr/i],
  ["result", /result|score ?card|toppers|scorecard/i],
  ["syllabus", /syllabus/i],
  ["exam", /re-?exam|conduct of|date of exam|examination (on|date|schedule)|scheduled on|postpone|resched/i],
  ["advisory", /advisory|dress code|fake|instruction|caution|beware|suspicious/i],
];
const IMPORTANT: NoticeCategory[] = ["registration", "correction", "city", "admit_card", "exam", "answer_key", "result", "syllabus"];

export function classify(title: string): { category: NoticeCategory; important: boolean } {
  const category = RULES.find(([, re]) => re.test(title))?.[0] ?? "other";
  // press releases, refunds and other years' items are listed but not pushed
  const important = IMPORTANT.includes(category) && !/press release|refund|key data points/i.test(title);
  return { category, important };
}

function dateOf(url: string): string | null {
  const f = url.match(/\/(\d{4})(\d{2})(\d{2})\d*\.pdf$/i);
  if (f && +f[2] >= 1 && +f[2] <= 12 && +f[3] >= 1 && +f[3] <= 31) return `${f[1]}-${f[2]}-${f[3]}`;
  const m = url.match(/\/uploads\/(\d{4})\/(\d{2})\//);
  return m ? `${m[1]}-${m[2]}-01` : null;
}

export function parseNotices(html: string): Notice[] {
  const out: Notice[] = [];
  const seen = new Set<string>();
  const re = /<a\b[^>]*\bhref="([^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (let m; (m = re.exec(html)); ) {
    const url = m[1].trim();
    let host = "";
    try {
      host = new URL(url, NTA_SOURCE).hostname;
    } catch {
      continue;
    }
    if (!OFFICIAL_HOST.test(host)) continue;
    const title = decode(m[2]);
    if (title.length < 12 || /^information bulletin$/i.test(title) || seen.has(url)) continue;
    seen.add(url);
    out.push({ url: new URL(url, NTA_SOURCE).toString(), title: title.slice(0, 300), publishedOn: dateOf(url), ...classify(title) });
  }
  return out;
}

/** Which parsed notices are new. On the very first run everything is "known" (no flood of old alerts). */
export function newNotices(parsed: Notice[], knownUrls: Set<string>, firstRun: boolean): Notice[] {
  return firstRun ? [] : parsed.filter((n) => !knownUrls.has(n.url));
}
