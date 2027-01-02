"use client";

import { useEffect } from "react";

/** Keeps the link for a day, so a friend who has to sign up first finds the challenge again on Today. */
export function Remember({ code }: { code: string }) {
  useEffect(() => {
    document.cookie = `challenge=${code}; path=/; max-age=86400; samesite=lax; secure`;
  }, [code]);
  return null;
}
