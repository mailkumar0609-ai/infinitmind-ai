"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { savedLessons } from "@/lib/offlineAttempt";

const none = () => () => {};
const read = (): string => {
  try {
    return JSON.stringify(savedLessons());
  } catch {
    return "[]";
  }
};

/** On the offline page: the lessons the student saved on this phone. */
export function SavedLessons() {
  const raw = useSyncExternalStore(none, read, () => "[]");
  const list = JSON.parse(raw) as [string, string][];
  if (list.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-zinc-300 bg-white p-4 text-sm dark:border-zinc-700 dark:bg-zinc-900">
      <p className="font-medium">Lessons saved on this phone · इस फ़ोन में सेव पाठ</p>
      {list.map(([id, title]) => (
        <Link key={id} href={`/ncert/read/${id}`} prefetch={false} className="rounded-full border border-zinc-300 px-4 py-2 text-center font-medium dark:border-zinc-600">
          {title}
        </Link>
      ))}
    </div>
  );
}
