import type { Metadata } from "next";
import { PropertiesScreen } from "./screen";

export const metadata: Metadata = { title: "Properties" };
export const instant = false;

export default function Page() {
  return <PropertiesScreen />;
}
