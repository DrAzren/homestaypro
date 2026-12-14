import type { Metadata } from "next";
import { HousekeepingScreen } from "./screen";

export const metadata: Metadata = { title: "Housekeeping" };
export const instant = false;

export default function Page() {
  return <HousekeepingScreen />;
}
