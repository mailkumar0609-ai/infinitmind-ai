"use client";

import { useFormStatus } from "react-dom";

/** Submit button that shows it is working: making a round takes a moment on a slow phone. */
export function PlayButton({ className, children, busy }: { className: string; children: React.ReactNode; busy: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? busy : children}
    </button>
  );
}
