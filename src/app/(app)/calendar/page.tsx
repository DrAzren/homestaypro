import type { Metadata } from "next";
import { CalendarScreen } from "./screen";

export const metadata: Metadata = { title: "Calendar" };
export const instant = false;

export default function Page() {
  return <CalendarScreen />;
}
