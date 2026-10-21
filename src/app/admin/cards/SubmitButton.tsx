"use client";

import { useFormStatus } from "react-dom";
import { buttonCls, dangerButtonCls } from "@/app/ui";

export function SubmitButton({ label = "Approve this page (reject the ticked ones)", danger = false }: { label?: string; danger?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${danger ? dangerButtonCls : buttonCls} self-start`}>
      {pending ? "Saving…" : label}
    </button>
  );
}
