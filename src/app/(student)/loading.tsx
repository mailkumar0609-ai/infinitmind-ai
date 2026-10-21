import { PageSkeleton } from "@/app/ui";

/** Shown instantly while a student page loads; the menu (in the layout) stays in place. */
export default function Loading() {
  return <PageSkeleton />;
}
