"use client";

import { useCallback, useEffect, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { buttonCls } from "@/app/ui";
import { removePushSubscription, savePushSubscription } from "./pushActions";

/**
 * Reminders at the right moment (outreach agent). Three cases:
 *  - the Android app (Capacitor): on-phone reminders for the next two days, replaced on every open (so a finished
 *    mission cancels them) — no account or internet needed when they fire;
 *  - a browser with Web Push: a push address saved for this student; the hourly agent sends to it;
 *  - anything else: nothing is shown.
 * Also records that a reminder was opened (?n=<id> in the link) and removes the id from the address bar.
 */

interface LocalNotificationsPlugin {
  checkPermissions(): Promise<{ display: string }>;
  requestPermissions(): Promise<{ display: string }>;
  getPending(): Promise<{ notifications: { id: number }[] }>;
  cancel(o: { notifications: { id: number }[] }): Promise<void>;
  schedule(o: { notifications: { id: number; title: string; body: string; schedule: { at: Date; allowWhileIdle?: boolean }; extra?: unknown }[] }): Promise<void>;
  addListener(event: string, fn: (e: { notification: { extra?: { url?: string } } }) => void): Promise<unknown>;
}
type CapWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { LocalNotifications?: LocalNotificationsPlugin } } };

const FIRST_ID = 4100;
const DISMISS_KEY = "im-reminders-dismissed";
const DISMISS_DAYS = 7;

function nativePlugin(): LocalNotificationsPlugin | null {
  const w = window as CapWindow;
  return w.Capacitor?.isNativePlatform?.() ? (w.Capacitor.Plugins?.LocalNotifications ?? null) : null;
}

function keyBytes(base64: string): Uint8Array {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function syncNative(p: LocalNotificationsPlugin): Promise<void> {
  const res = await fetch("/api/nudge/schedule", { cache: "no-store" });
  if (!res.ok) return;
  const { reminders } = (await res.json()) as { reminders: { title: string; body: string; at: string; url: string }[] };
  const pending = await p.getPending();
  const ours = pending.notifications.filter((n) => n.id >= FIRST_ID && n.id < FIRST_ID + 50);
  if (ours.length) await p.cancel({ notifications: ours });
  const future = reminders.filter((r) => Date.parse(r.at) > Date.now() + 60_000);
  if (future.length) {
    await p.schedule({
      notifications: future.map((r, i) => ({ id: FIRST_ID + i, title: r.title, body: r.body, schedule: { at: new Date(r.at), allowWhileIdle: true }, extra: { url: r.url } })),
    });
  }
}

export function Reminders({ lang, vapidKey }: { lang: Lang; vapidKey: string | null }) {
  const [mode, setMode] = useState<"hidden" | "ask" | "on" | "denied">("hidden");
  const [busy, setBusy] = useState(false);

  // a reminder link was opened: record it once, then clean the address
  useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get("n");
    if (!id) return;
    fetch("/api/nudge/open", { method: "POST", body: id }).catch(() => {});
    url.searchParams.delete("n");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  useEffect(() => {
    let dismissed = false;
    try {
      const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
      dismissed = Date.now() - at < DISMISS_DAYS * 86_400_000;
    } catch {
      /* storage blocked: ask again */
    }
    const native = nativePlugin();
    if (native) {
      native.addListener("localNotificationActionPerformed", (e) => {
        const to = e.notification.extra?.url;
        if (to && to.startsWith("/")) window.location.href = to;
      });
      native
        .checkPermissions()
        .then(async (p) => {
          if (p.display === "granted") {
            setMode("on");
            await syncNative(native);
          } else setMode(p.display === "denied" ? "denied" : dismissed ? "hidden" : "ask");
        })
        .catch(() => setMode("hidden"));
      return;
    }
    if (!vapidKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
    navigator.serviceWorker.ready
      .then(async (reg) => {
        if (Notification.permission === "denied") return setMode("denied");
        const sub = await reg.pushManager.getSubscription();
        if (sub && Notification.permission === "granted") {
          const j = sub.toJSON();
          await savePushSubscription({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" });
          setMode("on");
        } else setMode(dismissed ? "hidden" : "ask");
      })
      .catch(() => setMode("hidden"));
  }, [vapidKey]);

  const turnOn = useCallback(async () => {
    setBusy(true);
    try {
      const native = nativePlugin();
      if (native) {
        const p = await native.requestPermissions();
        if (p.display !== "granted") return setMode("denied");
        await syncNative(native);
        return setMode("on");
      }
      if (!vapidKey) return;
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setMode(perm === "denied" ? "denied" : "ask");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) as BufferSource }));
      const j = sub.toJSON();
      const saved = await savePushSubscription({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" });
      setMode(saved ? "on" : "ask");
    } catch {
      setMode("ask");
    } finally {
      setBusy(false);
    }
  }, [vapidKey]);

  const turnOff = useCallback(async () => {
    setBusy(true);
    try {
      const native = nativePlugin();
      if (native) {
        const pending = await native.getPending();
        const ours = pending.notifications.filter((n) => n.id >= FIRST_ID && n.id < FIRST_ID + 50);
        if (ours.length) await native.cancel({ notifications: ours });
      } else {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await removePushSubscription(sub.endpoint);
          await sub.unsubscribe();
        }
      }
      try {
        localStorage.setItem(DISMISS_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
      setMode("hidden");
    } finally {
      setBusy(false);
    }
  }, []);

  const notNow = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setMode("hidden");
  };

  if (mode === "hidden" || mode === "denied") return null;
  if (mode === "on") {
    return (
      <p className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
        <span>🔔 {t(lang, "remOn")}</span>
        <button type="button" onClick={turnOff} disabled={busy} className="font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300">
          {t(lang, "remOff")}
        </button>
      </p>
    );
  }
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-brand-200 bg-brand-50 p-4 dark:border-brand-800 dark:bg-brand-950/40">
      <p className="text-sm font-semibold text-brand-950 dark:text-white">{t(lang, "remTitle")}</p>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">{t(lang, "remHelp")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={turnOn} disabled={busy} className={buttonCls}>
          {t(lang, "remTurnOn")}
        </button>
        <button type="button" onClick={notNow} className="text-sm font-medium text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400">
          {t(lang, "remNotNow")}
        </button>
      </div>
    </section>
  );
}
