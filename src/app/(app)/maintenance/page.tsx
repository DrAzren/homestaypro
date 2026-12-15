import type { Metadata } from "next";
import { MaintenanceScreen } from "./screen";

export const metadata: Metadata = { title: "Maintenance" };
export const instant = false;

export default function Page() {
  return <MaintenanceScreen />;
}
