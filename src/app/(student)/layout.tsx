import { Suspense } from "react";
import { getProfile } from "@/lib/auth/dal";
import { AppNav, NavPlaceholder } from "@/app/AppNav";
import { HtmlLang } from "@/app/HtmlLang";

/**
 * Frame for every signed-in student page. The menu lives here (not in each page) so it stays on screen while the
 * next page loads, instead of disappearing and redrawing on every tap. Pages render `Shell nav` inside it.
 */
export default function StudentLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex w-full flex-1 flex-col md:pl-52 print:pl-0">
      <Suspense fallback={<NavPlaceholder />}>
        <NavWithLang />
      </Suspense>
      {children}
    </div>
  );
}

async function NavWithLang() {
  const profile = await getProfile();
  const lang = profile?.preferredLanguage ?? "en";
  return (
    <>
      <HtmlLang lang={lang} />
      <AppNav lang={lang} />
    </>
  );
}
