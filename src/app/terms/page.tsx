import { LegalView } from "@/app/LegalView";
import { TERMS } from "@/config/legal";

export const metadata = { title: TERMS.title };

export default function Page() {
  return <LegalView page={TERMS} />;
}
