import { redirect } from "next/navigation";

/** /admin has no page of its own: the quality record is the founder's start page. */
export default function AdminHome() {
  redirect("/admin/quality");
}
