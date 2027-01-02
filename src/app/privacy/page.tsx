import { Suspense } from "react";
import { toLang, type Lang } from "@/lib/i18n";
import { PRIVACY_NOTICE_VERSION } from "@/lib/consent";
import { Shell, Loading } from "@/app/ui";
import { COMPANY, companyLine } from "@/config/legal";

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
      ["Who is responsible for your data", `InfiniteMind AI is run by ${companyLine()}, India. This company decides why and how your data is used (the \u201cdata fiduciary\u201d under the Digital Personal Data Protection Act, 2023).`],
      ["What we collect", "Your email; first name (optional); language; class; target NEET year; whether you are under 18; for under-18s, a parent or guardian's email; and, once allowed, your test answers, scores, time taken and progress by topic."],
      ["Why", "To sign you in, mark your tests (+4 / −1), and suggest what to study next. Nothing else."],
      ["Under 18", "We do not save tests or progress for students under 18 until a parent or guardian agrees through the link we email them. When agreeing, the parent or guardian confirms who they are (parent or legal guardian) and their year of birth (they must be 18 or older). We keep a record of the decision: the date, this notice's version, and a scrambled (hashed) form of the IP address and browser name. The parent or guardian can withdraw at any time from the same link; we then delete the student's saved tests and progress."],
      ["Likely score and real result", "When you open the score page we keep the range it showed that day. After an exam you may type in your official score. We compare the two and publish only counts, such as how often the range was right, and only from 10 results on. You can delete a result on the same page."],
      ["Challenges", "If you share a challenge link or accept one, everyone who plays it sees your result in that round: how many you got right and which questions. Players aged 18 and over are shown with their first name; players under 18 are shown without a name. You choose whether to share or accept. A link stops taking new players after 7 days."],
      ["Operator access", "Our team can see the names, emails, study stage and days active of students aged 18 and over, on an admin page used to run the service. We never show details of students under 18. Each visit to that page is recorded (who, when, which page). We use this only to run the service and fix problems, never for marketing."],
      ["On your device", "While a test is open, your answers, review marks and time per question are also kept on your own phone or computer, and the open test page is saved there, so the test keeps working if your internet drops. This is removed when you submit the test, when you sign out, or after 7 days. It is not sent anywhere except to us when you are online. If you tap \"Save for offline\" on a lesson, that lesson page is also kept on your phone until you sign out. A photo you send with \"Ask with a photo\" is shown to the AI service that reads it, is used only to answer you, and is not saved by us."],
      ["What we never do", "We do not sell your data, show ads, or track you on other websites."],
      ["Where it is kept", "On Supabase servers (database and sign-in). Emails are sent through our email provider."],
      ["Your rights", "See and correct your profile, withdraw consent, and delete your account at any time from your profile page."],
      ["Contact", "Questions or complaints: "],
    ],
  },
  hi: {
    title: "गोपनीयता सूचना",
    sections: [
      ["आपके डेटा की ज़िम्मेदारी किसकी है", `InfiniteMind AI को ${COMPANY.name} (CIN ${COMPANY.cin})${COMPANY.address ? `, पंजीकृत कार्यालय: ${COMPANY.address}` : ""}, भारत चलाती है। आपके डेटा का उपयोग क्यों और कैसे होगा, यह यही कंपनी तय करती है (डिजिटल व्यक्तिगत डेटा संरक्षण अधिनियम, 2023 में \u201cडेटा फ़िड्यूशियरी\u201d)।`],
      ["हम क्या जानकारी लेते हैं", "आपका ईमेल; पहला नाम (वैकल्पिक); भाषा; कक्षा; लक्ष्य NEET वर्ष; आपकी उम्र 18 से कम है या नहीं; 18 से कम उम्र होने पर माता-पिता या अभिभावक का ईमेल; और अनुमति मिलने के बाद आपके टेस्ट के उत्तर, अंक, लिया गया समय और विषयवार प्रगति।"],
      ["क्यों", "आपको साइन इन कराने, टेस्ट जाँचने (+4 / −1) और आगे क्या पढ़ें यह सुझाने के लिए। और किसी काम के लिए नहीं।"],
      ["18 वर्ष से कम", "18 वर्ष से कम उम्र के विद्यार्थियों के टेस्ट या प्रगति हम तब तक सेव नहीं करते जब तक माता-पिता या अभिभावक ईमेल किए गए लिंक से सहमति न दें। सहमति देते समय माता-पिता या अभिभावक बताते हैं कि वे कौन हैं (माता-पिता या कानूनी अभिभावक) और उनका जन्म वर्ष (उम्र 18 वर्ष या अधिक होनी चाहिए)। हम इस निर्णय का रिकॉर्ड रखते हैं: तारीख, इस सूचना का संस्करण, और IP पते व ब्राउज़र के नाम का बदला हुआ (हैश) रूप। माता-पिता या अभिभावक उसी लिंक से कभी भी सहमति वापस ले सकते हैं; तब हम विद्यार्थी के सेव किए गए टेस्ट और प्रगति डिलीट कर देते हैं।"],
      ["संभावित अंक और असली नतीजा", "जब आप अंक वाला पेज खोलते हैं, तो उस दिन दिखाया गया अनुमान हम रखते हैं। परीक्षा के बाद आप चाहें तो अपने आधिकारिक अंक डाल सकते हैं। हम दोनों की तुलना करते हैं और सिर्फ़ गिनती छापते हैं, जैसे अनुमान कितनी बार सही रहा, वह भी कम से कम 10 नतीजों के बाद। उसी पेज पर आप नतीजा हटा सकते हैं।"],
      ["चुनौती", "अगर आप चुनौती का लिंक भेजते हैं या स्वीकार करते हैं, तो उसे खेलने वाले सभी लोग उस राउंड का आपका नतीजा देखते हैं: कितने सही हुए और कौन से प्रश्न। 18 वर्ष या उससे बड़े खिलाड़ी पहले नाम से दिखते हैं; 18 से कम उम्र वाले बिना नाम के। भेजना या स्वीकार करना आपकी मर्ज़ी है। 7 दिन बाद लिंक नए खिलाड़ी नहीं लेता।"],
      ["ऑपरेटर की पहुँच", "हमारी टीम 18 वर्ष या उससे अधिक आयु के विद्यार्थियों का नाम, ईमेल, अध्ययन स्तर और सक्रिय दिन उस एडमिन पेज पर देख सकती है जिससे सेवा चलाई जाती है। 18 से कम उम्र के विद्यार्थियों का विवरण हम कभी नहीं दिखाते। उस पेज की हर विज़िट दर्ज होती है (कौन, कब, कौन सा पेज)। इसका उपयोग केवल सेवा चलाने और समस्याएँ ठीक करने के लिए होता है, मार्केटिंग के लिए कभी नहीं।"],
      ["आपके डिवाइस पर", "जब कोई टेस्ट खुला होता है, आपके उत्तर, रिव्यू मार्क और हर प्रश्न पर लगा समय आपके अपने फ़ोन या कंप्यूटर में भी रखे जाते हैं, और खुला टेस्ट पेज भी वहीं सेव रहता है, ताकि इंटरनेट टूटने पर भी टेस्ट चलता रहे। टेस्ट जमा करने, साइन आउट करने या 7 दिन बाद यह हट जाता है। इंटरनेट होने पर ही यह केवल हम तक भेजा जाता है। यदि आप किसी पाठ पर \"ऑफ़लाइन के लिए सेव करें\" दबाते हैं, तो वह पाठ साइन आउट तक आपके फ़ोन में रहता है। \"फ़ोटो से पूछें\" में भेजी गई फ़ोटो उसे पढ़ने वाली AI सेवा को दिखती है, केवल आपका उत्तर देने में उपयोग होती है, और हम उसे सेव नहीं करते।"],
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
      <p className="text-xs text-zinc-500">{lang === "hi" ? "संस्करण" : "Version"} {PRIVACY_NOTICE_VERSION}</p>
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
