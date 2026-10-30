/** Where Google returns inside the Android app (intent filter: mobile/scripts/add_deeplink.py). */
export const APP_CALLBACK = "com.infinitemindai.app://auth/callback";

/** The page to open for a return link, or null if the link is not ours. */
export function confirmPathFor(link: string): string | null {
  if (!link.startsWith(APP_CALLBACK)) return null;
  const code = new URL(link).searchParams.get("code");
  return code ? `/auth/confirm?code=${encodeURIComponent(code)}&next=%2Ftoday` : "/login?error=link";
}
