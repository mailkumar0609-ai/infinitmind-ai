"use client";

import { useFormStatus } from "react-dom";
import { buttonCls } from "@/app/ui";

export function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${buttonCls} self-start`}>
      {pending ? "Saving…" : "Approve this page (reject the ticked ones)"}
    </button>
  );
}
