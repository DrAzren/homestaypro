import type { Metadata } from "next";
import { PaymentsScreen } from "./screen";

export const metadata: Metadata = { title: "Payments" };
export const instant = false;

export default function Page() {
  return <PaymentsScreen />;
}
