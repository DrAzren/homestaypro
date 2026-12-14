import type { Metadata } from "next";
import { GuestsScreen } from "./screen";

export const metadata: Metadata = { title: "Guests" };
export const instant = false;

export default function Page() {
  return <GuestsScreen />;
}
