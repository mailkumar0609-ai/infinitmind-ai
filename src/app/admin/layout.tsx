import { spendNow } from "@/lib/llmBudget";

/** Red banner on every admin page while AI calls are stopped by the budget guard (the card on /admin/business has the detail). */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const spend = await spendNow().catch(() => null);
  return (
    <>
      {spend?.state === "stopped" && (
        <div role="alert" className="bg-red-700 px-4 py-2 text-center text-sm font-medium text-white">
          AI calls are stopped: {spend.reason}. Raise the budget in Vercel to continue.
        </div>
      )}
      {children}
    </>
  );
}
