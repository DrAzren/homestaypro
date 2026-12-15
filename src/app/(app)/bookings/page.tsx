import type { Metadata } from "next";
import { BookingsScreen } from "./screen";

export const metadata: Metadata = { title: "Bookings" };
export const instant = false;

export default function Page() {
  return <BookingsScreen />;
}
