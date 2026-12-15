import type { Metadata } from "next";
import { ExpensesScreen } from "./screen";

export const metadata: Metadata = { title: "Expenses & Finance" };
export const instant = false;

export default function Page() {
  return <ExpensesScreen />;
}
