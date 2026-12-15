import type { Metadata } from "next";
import { ReportsScreen } from "./screen";

export const metadata: Metadata = { title: "Reports & Analytics" };
export const instant = false;

export default function Page() {
  return <ReportsScreen />;
}
