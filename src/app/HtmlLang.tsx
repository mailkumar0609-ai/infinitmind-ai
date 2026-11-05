"use client";
import { useEffect } from "react";

/** Sets <html lang> to the student's language so screen readers pronounce Hindi pages correctly (the root layout cannot know it). */
export function HtmlLang({ lang }: { lang: string }) {
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return null;
}
