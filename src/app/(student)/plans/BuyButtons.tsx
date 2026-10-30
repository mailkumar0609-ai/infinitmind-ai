"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { finishCheckout, startCheckout } from "./actions";
import { t, type Lang, type MsgKey } from "@/lib/i18n";
import { buttonCls, secondaryButtonCls } from "@/app/ui";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayCtor = new (o: Record<string, unknown>) => { open(): void };

function loadCheckout(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("no Razorpay")));
    s.onerror = () => reject(new Error("checkout script failed"));
    document.body.appendChild(s);
  });
}

/** Two buy buttons for one plan: 30 days, or till NEET. */
export function BuyButtons({ lang, plan, monthLabel, neetLabel }: { lang: Lang; plan: "plus" | "pro"; monthLabel: string; neetLabel: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ key: MsgKey; good: boolean } | null>(null);

  async function buy(period: "month" | "neet") {
    setBusy(true);
    setMsg(null);
    try {
      const start = await startCheckout(plan, period);
      if (!start.ok) {
        setMsg({ key: start.error, good: false });
        setBusy(false);
        return;
      }
      const Razorpay = await loadCheckout();
      new Razorpay({
        key: start.keyId,
        order_id: start.orderId,
        amount: start.amountPaise,
        currency: "INR",
        name: "InfiniteMind AI",
        description: start.description,
        prefill: { email: start.email },
        theme: { color: "#3A5BFF" },
        handler: async (r: RazorpayResponse) => {
          const done = await finishCheckout(r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature);
          setMsg({ key: done.ok ? "payDone" : "payPending", good: done.ok });
          setBusy(false);
          router.refresh();
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch {
      setMsg({ key: "payFailed", good: false });
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" disabled={busy} onClick={() => buy("neet")} className={`${buttonCls} min-h-11 w-full disabled:opacity-60`}>
        {neetLabel}
      </button>
      <button type="button" disabled={busy} onClick={() => buy("month")} className={`${secondaryButtonCls} min-h-11 w-full disabled:opacity-60`}>
        {monthLabel}
      </button>
      {msg && (
        <p role="status" className={`text-sm ${msg.good ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}>
          {t(lang, msg.key)}
        </p>
      )}
    </div>
  );
}
