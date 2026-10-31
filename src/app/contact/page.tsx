import { LegalView } from "@/app/LegalView";
import { CONTACT } from "@/config/legal";

export const metadata = { title: CONTACT.title };

export default function Page() {
  return <LegalView page={CONTACT} showGrievance />;
}
