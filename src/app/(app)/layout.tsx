import { AppShell } from "@/components/shell/app-shell";

/** Everything behind sign-in (or the demo): shell, navigation and shared overlays. */
// The workspace renders on the client after the session check (demo data lives in
// the browser; signed-in data is fetched under the user's own RLS-scoped session),
// so there is nothing to prerender for instant navigation.
export const instant = false;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
