import { LegalView } from "@/app/LegalView";
import { REFUND } from "@/config/legal";

export const metadata = { title: REFUND.title };

export default function Page() {
  return <LegalView page={REFUND} />;
}
