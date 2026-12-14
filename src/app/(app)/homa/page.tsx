import type { Metadata } from "next";
import { HomaScreen } from "./screen";

export const metadata: Metadata = { title: "Homa AI" };
export const instant = false;

export default function Page() {
  return <HomaScreen />;
}
