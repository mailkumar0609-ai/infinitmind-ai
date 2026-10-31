import { MONTH_DAYS, PLANS, REFUND_DAYS, SUPPORT_EMAIL } from "@/config/plans";

/** Shared by the legal pages. Draft text: have a lawyer review before live payments. */
export const LEGAL_VERSION = "2026-10-31";
export const BUSINESS_NAME = "InfiniteMind AI";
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
    ["Who we are", `${BUSINESS_NAME} is a study app for students preparing for NEET UG (Physics, Chemistry, Botany, Zoology). By using it you agree to these terms.`],
    ["Your account", "You must give true details and keep your password private. If you are under 18, a parent or guardian must agree before we save your progress (see the privacy notice). You are responsible for what happens in your account."],
    ["What the app gives you", "Practice questions, NCERT reading, study plans, mock tests and an AI study partner. The app suggests high-probability topics based on past papers. It does not know or promise which questions will come, and it does not promise any marks, rank or admission."],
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
    ["Support", `Email ${SUPPORT_EMAIL} for help with sign-in, payments or the app. We reply within 2 working days.`],
    ["Grievance officer", "For privacy or data complaints (DPDP Act): write to the address below. We acknowledge within 48 hours and resolve within 30 days."],
  ],
};
