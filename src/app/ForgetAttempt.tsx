"use client";

import { useEffect } from "react";
import { forgetAttempts } from "@/lib/offlineAttempt";

/** On the report page the test is submitted, so the copy of it kept on this device is no longer needed. */
export function ForgetAttempt({ attemptId }: { attemptId: string }) {
  useEffect(() => forgetAttempts(attemptId), [attemptId]);
  return null;
}
