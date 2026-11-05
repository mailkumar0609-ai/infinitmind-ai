import type { Metadata } from "next";
import Link from "next/link";
import { ResumeTests } from "../ResumeTests";
import { SavedLessons } from "../SavedLessons";

export const metadata: Metadata = { title: "Offline · InfiniteMind", robots: { index: false } };

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold">You are offline</h1>
      <p className="text-sm opacity-80">
        No internet right now. Your marks and progress are safe on our servers. Check your connection, then try again.
      </p>
      <p className="text-sm opacity-80">इंटरनेट नहीं है। आपके अंक और प्रोग्रेस सुरक्षित हैं। कनेक्शन जाँचकर फिर कोशिश करें।</p>
      <ResumeTests />
      <SavedLessons />
      <Link href="/today" prefetch={false} className="inline-flex min-h-11 items-center rounded-full bg-black px-5 py-2 text-sm font-medium text-white dark:bg-white dark:text-black">
        Try again
      </Link>
    </main>
  );
}
