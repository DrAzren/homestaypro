import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsScreen } from "./screen";

export const metadata: Metadata = { title: "Settings" };
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <SettingsScreen />
    </Suspense>
  );
}
