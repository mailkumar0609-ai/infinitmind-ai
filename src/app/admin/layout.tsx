import { Suspense } from "react";
import { connection } from "next/server";
import { spendNow } from "@/lib/llmBudget";

/** Red banner on every admin page while AI calls are stopped by the budget guard (the card on /admin/business has the detail). */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <StoppedBanner />
      </Suspense>
      {children}
    </>
  );
}

async function StoppedBanner() {
  await connection(); // read this month's spend at request time, never while prerendering
  const spend = await spendNow().catch(() => null);
  if (spend?.state !== "stopped") return null;
  return (
    <div role="alert" className="bg-red-700 px-4 py-2 text-center text-sm font-medium text-white">
      AI calls are stopped: {spend.reason}. Raise the budget in Vercel to continue.
    </div>
  );
}
