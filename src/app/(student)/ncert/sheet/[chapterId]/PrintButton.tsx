"use client";

/** Opens the browser's print dialog: "Save as PDF" gives the one-page sheet to keep or print. */
export function PrintButton({ label, className }: { label: string; className: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      {label}
    </button>
  );
}
