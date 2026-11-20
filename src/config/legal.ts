import { MONTH_DAYS, PLANS, REFUND_DAYS, SUPPORT_EMAIL } from "@/config/plans";

/** Shared by the legal pages. Draft text: have a lawyer review before live payments. */
export const LEGAL_VERSION = "2026-11-19";
export const BUSINESS_NAME = "InfiniteMind AI";
/** The company that runs the app (Certificate of Incorporation, MCA, 6 May 2025). PAN/TAN are never shown publicly. */
export const COMPANY = {
  name: "Parkease Breakthrough Venture Private Limited",
  cin: "U26523BR2025PTC075795",
  /** Registered office as printed on the certificate / MCA master data. Empty = not shown yet. */
  address: "Patna, Bihar",
};
/** "Parkease Breakthrough Venture Private Limited (CIN U26523BR2025PTC075795), registered office: …" */
/** Official social profiles, shown as "Follow us" links. Add Facebook here when its page is ready. */
export const SOCIAL_LINKS: { name: string; url: string }[] = [
  { name: "Instagram", url: "https://www.instagram.com/infinitemind.team05" },
  { name: "X", url: "https://x.com/infinitemind_ai" },
];

export const companyLine = () => `${COMPANY.name} (CIN ${COMPANY.cin})${COMPANY.address ? `, registered office: ${COMPANY.address}` : ""}`;
/** The grievance officer (DPDP Act, IT Rules): set NEXT_PUBLIC_GRIEVANCE_EMAIL; falls back to support. */
export const grievanceEmail = () => process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL || SUPPORT_EMAIL;

export interface LegalPage {
  title: string;
  sections: [string, string][];
}

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export const TERMS: LegalPage = {
  title: "Terms of use",
  sections: [
    ["Who we are", `${BUSINESS_NAME} is a study app for students preparing for NEET UG (Physics, Chemistry, Botany, Zoology). It is run by ${companyLine()}, India. By using it you agree to these terms.`],
    ["Your account", "You must give true details and keep your password private. If you are under 18, a parent or guardian must agree before we save your progress (see the privacy notice). You are responsible for what happens in your account."],
    ["What the app gives you", "Practice questions, NCERT reading, study plans, mock tests and an AI study partner. The app suggests high-probability topics based on past papers. It does not know or promise which questions will come, and it does not promise any marks, rank or admission."],
    ["Our \u201c9 in 10\u201d figure", "This is a measured past result, not a promise. We ranked the syllabus line by line using only papers from earlier years, then checked each of the NEET 2022, 2023, 2024, 2025 and 2026 papers: reading the first 75% of the syllabus in our order would have covered about 91\u201392% of the questions that we could link to a textbook line (about 80 per paper; questions on removed topics or with no clear link are not counted). Reading 75% in any other order covers about 75%. Future papers may differ, and what any student scores depends on their own study. The full method and numbers are available on request."],
    ["No guarantee of results", "We do not guarantee any marks, rank, cut-off, college seat or admission, and we never say which questions will come. Your exam result is not grounds for a refund beyond the refund page. To the extent the law allows, we are not liable for exam results or admission decisions. Nothing here limits your rights under Indian consumer law."],
    ["Not official", "NEET UG is conducted by the National Testing Agency (NTA). NCERT, CBSE, NTA and OpenStax are separate bodies. We are an independent app and are not affiliated with, approved by or endorsed by any of them. Their names are used only to describe the exam and the books we follow."],
    ["AI answers", "The AI study partner can make mistakes. Check important facts in your NCERT book. Marking of tests is done by fixed rules, not by AI."],
    ["Plans and payment", `Free, Plus (${money(PLANS.plus.monthlyInr)} for ${MONTH_DAYS} days) and Pro (${money(PLANS.pro.monthlyInr)} for ${MONTH_DAYS} days) differ in how much AI help you get each day. Payment is one-time through Razorpay; nothing renews by itself. Prices include all taxes unless shown otherwise. Refunds are described on the refund page.`],
    ["What you must not do", "Do not share your account, copy or resell our content, try to break or overload the app, or use it to cheat in a real exam."],
    ["Our content", "Questions come from official NTA/CBSE papers, NCERT text and original questions we write. Some depth material is from NCERT Exemplar and OpenStax (CC BY-NC-SA 4.0; Download for free at https://openstax.org). The app, its design and our original content belong to us."],
    ["Stopping", "You can delete your account any time from your profile. We may suspend an account that breaks these terms; if you paid and we do this without a breach on your side, we refund the unused period."],
    ["Changes and law", "We may update these terms; the date is shown at the top. Indian law applies, and courts in India have jurisdiction."],
    ["Contact", `Write to ${SUPPORT_EMAIL}.`],
  ],
};

export const REFUND: LegalPage = {
  title: "Refund and cancellation",
  sections: [
    ["Refund window", `Ask within ${REFUND_DAYS} days of paying and you get a full refund. No questions asked.`],
    ["How to ask", `Email ${SUPPORT_EMAIL} from your registered email with your username. We reply within 2 working days.`],
    ["When the money returns", "Refunds go back to the original payment method through Razorpay. Banks usually take 5 to 7 working days to show it."],
    ["After a refund", "Your plan returns to Free right away. Your progress and tests stay."],
    ["Cancellation", "Nothing renews by itself, so there is nothing to cancel. When your paid period ends you move to Free."],
    ["If a payment went through but no plan was added", `Write to ${SUPPORT_EMAIL} with the payment id from your Razorpay receipt. We add the plan or refund you.`],
  ],
};

export const CONTACT: LegalPage = {
  title: "Contact us",
  sections: [
    ["Company", `${BUSINESS_NAME} is run by ${companyLine()}.`],
    ["Support", `Email ${SUPPORT_EMAIL} for help with sign-in, payments or the app. We reply within 2 working days.`],
    ["Grievance officer", "For privacy or data complaints (DPDP Act): write to the address below. We acknowledge within 48 hours and resolve within 30 days."],
  ],
};
