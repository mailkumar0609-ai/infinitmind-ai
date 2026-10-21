import { Suspense } from "react";
import { toLang, type Lang } from "@/lib/i18n";
import { Shell, Loading } from "@/app/ui";

/**
 * Privacy notice (DPDP Act 2023, s.5). DRAFT — to be reviewed by a lawyer before public launch.
 * Grievance contact comes from NEXT_PUBLIC_GRIEVANCE_EMAIL.
 */
type SP = Promise<Record<string, string | string[] | undefined>>;

export default function PrivacyPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Privacy searchParams={searchParams} />
    </Suspense>
  );
}

const NOTICE: Record<Lang, { title: string; sections: [string, string][] }> = {
  en: {
    title: "Privacy notice",
    sections: [
      ["What we collect", "Your email; first name (optional); language; class; target NEET year; whether you are under 18; for under-18s, a parent or guardian's email; and, once allowed, your test answers, scores, time taken and progress by topic."],
      ["Why", "To sign you in, mark your tests (+4 / −1), and suggest what to study next. Nothing else."],
      ["Under 18", "We do not save tests or progress for students under 18 until a parent or guardian agrees through the link we email them. They can withdraw at any time."],
      ["What we never do", "We do not sell your data, show ads, or track you on other websites."],
      ["Where it is kept", "On Supabase servers (database and sign-in). Emails are sent through our email provider."],
      ["Your rights", "See and correct your profile, withdraw consent, and delete your account at any time from your profile page."],
      ["Contact", "Questions or complaints: "],
    ],
  },
  hi: {
    title: "गोपनीयता सूचना",
    sections: [
      ["हम क्या जानकारी लेते हैं", "आपका ईमेल; पहला नाम (वैकल्पिक); भाषा; कक्षा; लक्ष्य NEET वर्ष; आपकी उम्र 18 से कम है या नहीं; 18 से कम उम्र होने पर माता-पिता या अभिभावक का ईमेल; और अनुमति मिलने के बाद आपके टेस्ट के उत्तर, अंक, लिया गया समय और विषयवार प्रगति।"],
      ["क्यों", "आपको साइन इन कराने, टेस्ट जाँचने (+4 / −1) और आगे क्या पढ़ें यह सुझाने के लिए। और किसी काम के लिए नहीं।"],
      ["18 वर्ष से कम", "18 वर्ष से कम उम्र के विद्यार्थियों के टेस्ट या प्रगति हम तब तक सेव नहीं करते जब तक माता-पिता या अभिभावक ईमेल किए गए लिंक से सहमति न दें। वे कभी भी सहमति वापस ले सकते हैं।"],
      ["हम क्या कभी नहीं करते", "हम आपका डेटा नहीं बेचते, विज्ञापन नहीं दिखाते और दूसरी वेबसाइटों पर आपको ट्रैक नहीं करते।"],
      ["जानकारी कहाँ रखी जाती है", "Supabase सर्वर पर (डेटाबेस और साइन-इन)। ईमेल हमारे ईमेल प्रदाता के ज़रिए भेजे जाते हैं।"],
      ["आपके अधिकार", "अपनी प्रोफ़ाइल देखें और सुधारें, सहमति वापस लें, और कभी भी प्रोफ़ाइल पेज से अपना अकाउंट डिलीट करें।"],
      ["संपर्क", "सवाल या शिकायत: "],
    ],
  },
};

async function Privacy({ searchParams }: { searchParams: SP }) {
  const lang = toLang((await searchParams).lang);
  const n = NOTICE[lang];
  const contact = process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL ?? "—";
  return (
    <Shell title={n.title} lang={lang} langHref={`/privacy?lang=${lang === "hi" ? "en" : "hi"}`}>
      {n.sections.map(([h, body], i) => (
        <section key={h} className="flex flex-col gap-1">
          <h2 className="font-semibold">{h}</h2>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            {body}
            {i === n.sections.length - 1 ? contact : ""}
          </p>
        </section>
      ))}
    </Shell>
  );
}
