import { PageTransition } from "@/components/motion";

/** Re-mounted on every navigation, so each page fades and slides in. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
