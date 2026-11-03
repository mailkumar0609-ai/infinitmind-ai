"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { attemptIdsOf } from "@/lib/offlineAttempt";

const none = () => () => {};
const ids = (): string => {
  try {
    return attemptIdsOf(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "")).join(",");
  } catch {
    return "";
  }
};

/** On the offline page: a way back into a test that was open on this device. */
export function ResumeTests() {
  const list = useSyncExternalStore(none, ids, () => "");
  if (!list) return null;
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
      <p className="font-medium">Your test is saved on this phone. · आपका टेस्ट इस फ़ोन में सेव है।</p>
      {list.split(",").map((id, i) => (
        <Link key={id} href={`/attempts/${id}`} prefetch={false} className="rounded-full bg-emerald-700 px-4 py-2 text-center font-medium text-white">
          Continue your test {i > 0 ? i + 1 : ""} · टेस्ट जारी रखें
        </Link>
      ))}
    </div>
  );
}
